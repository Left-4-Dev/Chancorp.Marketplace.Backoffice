import { ChangeDetectorRef, Component, Input, OnInit } from '@angular/core';
import { ProductCardDto, ProductListQuery, ProductStatus, ProviderListItemDto } from '../../../core/models';
import {
  CategoryService,
  ProductService,
  ProviderCategoryService,
  ProviderService,
  RoleService,
  SpecialityService,
  SubCategoryService
} from '../../../core/services';
import { getErrorMessage } from '../../../core/utils/http-error';
import { percentFromRate, ProductScope, STATUS_LABELS } from './product-form';
import { TaxonCascade } from './taxon-cascade';

/** Rows requested per keyset page. */
const PAGE_LIMIT = 20;
/** Providers are loaded page by page (the API has no total); the filter list stops after this many pages. */
const MAX_PROVIDER_PAGES = 10;

/**
 * Product list shared by the admin screen (every provider's products) and the provider screen (own products):
 * server filters, keyset "Cargar más", archive, and the create/edit editor.
 */
@Component({
  selector: 'app-product-manager',
  templateUrl: './product-manager.component.html',
  styleUrls: ['./product-manager.component.scss'],
  standalone: false
})
export class ProductManagerComponent implements OnInit {
  @Input() scope: ProductScope = 'provider';

  products: ProductCardDto[] = [];
  /** Cursor of the next page; null when the last page was loaded. */
  nextCursor: string | null = null;
  loading = false;
  loadingMore = false;
  error = '';

  // Filters
  providers: ProviderListItemDto[] = [];
  loadingProviders = false;
  providerFilter: number | null = null;
  statusFilter: ProductStatus | '' = '';
  search = '';
  readonly cascade: TaxonCascade;
  readonly statusOptions = (Object.keys(STATUS_LABELS) as ProductStatus[]).map(value => ({
    value,
    label: STATUS_LABELS[value]
  }));

  // Editor
  showEditor = false;
  editingId: number | null = null;
  private listDirty = false;

  // Archive confirmation
  archiveTarget: ProductCardDto | null = null;
  archiving = false;
  archiveError = '';

  /** Guards against an older response replacing a newer search. */
  private requestId = 0;

  constructor(
    private productService: ProductService,
    private providerService: ProviderService,
    private roleService: RoleService,
    categoryService: CategoryService,
    providerCategoryService: ProviderCategoryService,
    subcategoryService: SubCategoryService,
    specialityService: SpecialityService,
    private cdr: ChangeDetectorRef
  ) {
    this.cascade = new TaxonCascade(categoryService, providerCategoryService, subcategoryService, specialityService, () =>
      this.cdr.detectChanges()
    );
  }

  get isAdmin(): boolean {
    return this.scope === 'admin';
  }

  /** Provider whose categories feed the classification selects: the caller's own, or none for an admin. */
  get ownProviderId(): number | null {
    return this.isAdmin ? null : this.roleService.providerId || null;
  }

  /** Brand names of the loaded products, offered as suggestions in the editor (the API has no brand lookup). */
  brandNames: string[] = [];

  ngOnInit(): void {
    if (this.isAdmin) this.loadProviders();
    this.cascade.loadCategories(this.ownProviderId);
    this.loadProducts();
  }

  // ======== Filters ========

  /** Admin: every provider (follows the cursor, capped) for the provider filter and the create form. */
  private loadProviders(after: string | number | null = null, page = 1): void {
    this.loadingProviders = true;
    this.providerService.list({ after, limit: 100 }).subscribe({
      next: result => {
        this.providers = after === null ? result.items : [...this.providers, ...result.items];
        if (result.nextCursor !== null && page < MAX_PROVIDER_PAGES) {
          this.loadProviders(result.nextCursor, page + 1);
          return;
        }
        this.loadingProviders = false;
        this.cdr.detectChanges();
      },
      error: err => {
        this.error = getErrorMessage(err, 'No se pudieron cargar los proveedores');
        this.loadingProviders = false;
        this.cdr.detectChanges();
      }
    });
  }

  providerName(providerId: number): string {
    const provider = this.providers.find(p => p.id === providerId);
    return provider ? provider.tradeName?.trim() || provider.legalName : `#${providerId}`;
  }

  clearFilters(): void {
    this.providerFilter = null;
    this.statusFilter = '';
    this.search = '';
    this.cascade.reset();
    this.loadProducts();
  }

  // ======== List ========

  private buildQuery(after: string | null): ProductListQuery {
    const { categoryId, subcategoryId, specialityId } = this.cascade;
    return {
      providerId: this.isAdmin ? this.providerFilter : null,
      // The most specific taxon is enough: the others follow from it.
      specialityId,
      subcategoryId: specialityId ? null : subcategoryId,
      categoryId: specialityId || subcategoryId ? null : categoryId,
      q: this.search,
      status: this.statusFilter,
      after,
      limit: PAGE_LIMIT
    };
  }

  private fetch(after: string | null) {
    const query = this.buildQuery(after);
    return this.isAdmin ? this.productService.list(query) : this.productService.listMine(query);
  }

  /** Loads the first page for the current filters (replaces the loaded rows). */
  loadProducts(): void {
    const request = ++this.requestId;
    this.loading = true;
    this.error = '';
    this.nextCursor = null;

    this.fetch(null).subscribe({
      next: page => {
        if (request !== this.requestId) return;
        this.products = page.items;
        this.updateBrandNames();
        this.nextCursor = page.nextCursor === null ? null : String(page.nextCursor);
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: err => {
        if (request !== this.requestId) return;
        this.products = [];
        this.error = getErrorMessage(err, 'Error al cargar productos');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Appends the next keyset page. */
  loadMore(): void {
    if (this.nextCursor === null || this.loadingMore) return;
    const request = this.requestId;
    this.loadingMore = true;

    this.fetch(this.nextCursor).subscribe({
      next: page => {
        if (request !== this.requestId) return;
        this.products = [...this.products, ...page.items];
        this.updateBrandNames();
        this.nextCursor = page.nextCursor === null ? null : String(page.nextCursor);
        this.loadingMore = false;
        this.cdr.detectChanges();
      },
      error: err => {
        if (request !== this.requestId) return;
        this.error = getErrorMessage(err, 'Error al cargar más productos');
        this.loadingMore = false;
        this.cdr.detectChanges();
      }
    });
  }

  private updateBrandNames(): void {
    this.brandNames = [...new Set(this.products.map(p => p.brand?.name).filter((name): name is string => !!name))];
  }

  statusLabel(status: ProductStatus | ''): string {
    return status ? STATUS_LABELS[status] : '';
  }

  discountPercent(product: ProductCardDto): number {
    return percentFromRate(product.discountRate);
  }

  // ======== Editor ========

  openCreate(): void {
    this.editingId = null;
    this.showEditor = true;
  }

  openEdit(product: ProductCardDto): void {
    this.editingId = product.id;
    this.showEditor = true;
  }

  onEditorChanged(): void {
    this.listDirty = true;
  }

  onEditorClosed(): void {
    this.showEditor = false;
    this.editingId = null;
    if (this.listDirty) {
      this.listDirty = false;
      this.loadProducts();
    }
  }

  // ======== Archive ========

  confirmArchive(product: ProductCardDto): void {
    this.archiveTarget = product;
    this.archiveError = '';
  }

  cancelArchive(): void {
    this.archiveTarget = null;
    this.archiveError = '';
  }

  archiveProduct(): void {
    if (!this.archiveTarget || this.archiving) return;

    this.archiving = true;
    this.archiveError = '';
    this.productService.archive(this.archiveTarget.id).subscribe({
      next: () => {
        this.archiving = false;
        this.archiveTarget = null;
        this.loadProducts();
      },
      error: err => {
        this.archiveError = getErrorMessage(err, 'No se pudo archivar el producto');
        this.archiving = false;
        this.cdr.detectChanges();
      }
    });
  }
}
