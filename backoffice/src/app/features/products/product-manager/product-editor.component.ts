import { ChangeDetectorRef, Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { Observable, concatMap, from, tap } from 'rxjs';
import {
  CountryDto,
  FILE_LIMITS,
  OptionInput,
  ProductDto,
  ProductInput,
  ProductMediaDto,
  ProductStatus,
  ProductType,
  ProductVariantDto,
  ProviderListItemDto,
  StockAdjustmentReason,
  VariantInput
} from '../../../core/models';
import {
  CategoryService,
  ProductService,
  ProductVariantService,
  ProviderCategoryService,
  SpecialityService,
  SubCategoryService
} from '../../../core/services';
import { getErrorMessage, getErrorStatus } from '../../../core/utils/http-error';
import {
  fromEntries,
  KeyValueEntry,
  newIdempotencyKey,
  numberOrUndefined,
  percentFromRate,
  ProductScope,
  StatusAction,
  statusActions,
  STATUS_LABELS,
  toEntries
} from './product-form';
import { TaxonCascade } from './taxon-cascade';

/** Most variants one bulk request accepts. */
const BULK_MAX = 100;
const MAX_STOCK_DELTA = 1_000_000;

interface ProductForm {
  providerId: number | null;
  productType: ProductType;
  name: string;
  slug: string;
  description: string;
  brandName: string;
  countryOriginId: number | null;
  warrantyMonths: number | null;
  isNew: boolean;
  isUniqueOffer: boolean;
  showPrice: boolean;
  /** Default variant of a simple product. `sku` and `stock` can only be set on create. */
  sku: string;
  priceSale: number | null;
  priceCost: number | null;
  discountPercent: number | null;
  currencyCode: string;
  stock: number | null;
}

interface OptionDraft {
  name: string;
  values: string[];
}

interface VariantForm {
  sku: string;
  priceSale: number | null;
  priceCost: number | null;
  discountPercent: number | null;
  currencyCode: string;
  stock: number | null;
  /** Option id -> chosen value id (create only). */
  selection: Record<number, number | null>;
}

interface BulkForm {
  priceSale: number | null;
  priceCost: number | null;
  discountPercent: number | null;
  currencyCode: string;
  stock: number | null;
}

function emptyForm(): ProductForm {
  return {
    providerId: null,
    productType: 'simple',
    name: '',
    slug: '',
    description: '',
    brandName: '',
    countryOriginId: null,
    warrantyMonths: null,
    isNew: true,
    isUniqueOffer: false,
    showPrice: true,
    sku: '',
    priceSale: null,
    priceCost: null,
    discountPercent: 0,
    currencyCode: 'PEN',
    stock: 0
  };
}

/**
 * Create/edit modal of one product on the v2 Products API. Creating makes a `draft` and the modal stays open in
 * edit mode, because options, variants, stock and media all need the product id. Each section talks to its own
 * endpoint and reports its own errors (ProblemDetails messages).
 */
@Component({
  selector: 'app-product-editor',
  templateUrl: './product-editor.component.html',
  styleUrls: ['./product-editor.component.scss'],
  standalone: false
})
export class ProductEditorComponent implements OnInit, OnDestroy {
  @Input() scope: ProductScope = 'provider';
  /** Product to edit; null creates a new one. */
  @Input() productId: number | null = null;
  /** The caller's provider id (provider scope); null for an admin. */
  @Input() ownProviderId: number | null = null;
  /** Providers an admin can create products for. */
  @Input() providers: ProviderListItemDto[] = [];
  /** Brand names already seen in the list, offered as suggestions (the API has no brand lookup). */
  @Input() brandSuggestions: string[] = [];
  @Output() closed = new EventEmitter<void>();
  /** Emitted after anything that changes the product, so the list reloads when the editor closes. */
  @Output() changed = new EventEmitter<void>();

  readonly limits = FILE_LIMITS;
  readonly cascade: TaxonCascade;
  readonly statusLabels = STATUS_LABELS;
  /** Fraction (0-1) as the percent the forms show. */
  readonly percent = percentFromRate;

  product: ProductDto | null = null;
  countries: CountryDto[] = [];
  loading = false;
  saving = false;
  error = '';
  notice = '';

  form: ProductForm = emptyForm();
  specEntries: KeyValueEntry[] = [];

  // Status
  statusBusy = false;
  pendingStatus: StatusAction | null = null;

  // Options
  optionDrafts: OptionDraft[] = [];
  savingOptions = false;
  optionsError = '';

  // Variants
  variantsError = '';
  loadingVariants = false;
  showVariantModal = false;
  variantModalMode: 'create' | 'edit' = 'create';
  editingVariant: ProductVariantDto | null = null;
  variantForm: VariantForm = this.emptyVariantForm();
  variantAttrs: KeyValueEntry[] = [];
  variantError = '';
  savingVariant = false;
  variantToDeactivate: ProductVariantDto | null = null;
  variantBusy = false;

  // Bulk generation
  showBulkModal = false;
  bulkForm: BulkForm = { priceSale: null, priceCost: null, discountPercent: 0, currencyCode: 'PEN', stock: 0 };
  bulkCombos: number[][] = [];
  bulkMissing = 0;
  bulkError = '';
  savingBulk = false;

  // Stock adjustment
  stockVariant: ProductVariantDto | null = null;
  stockDelta: number | null = null;
  stockReason: StockAdjustmentReason = 'restock';
  stockError = '';
  savingStock = false;
  /** Sent as `Idempotency-Key`; kept while the same submission is retried, renewed when its values change. */
  private stockKey = '';

  // Media
  mediaVariantId: number | null = null;
  mediaError = '';
  uploadStatus = '';
  dragOverMedia = false;
  pendingMediaDelete: number | null = null;
  mediaBusy = false;
  uploadingPdf = false;

  private destroyed = false;
  private actionsFor: ProductStatus | null = null;
  private actionsCache: StatusAction[] = [];

  constructor(
    private productService: ProductService,
    private variantService: ProductVariantService,
    categoryService: CategoryService,
    providerCategoryService: ProviderCategoryService,
    subcategoryService: SubCategoryService,
    specialityService: SpecialityService,
    private cdr: ChangeDetectorRef
  ) {
    this.cascade = new TaxonCascade(categoryService, providerCategoryService, subcategoryService, specialityService, () =>
      this.refresh()
    );
  }

  get isAdmin(): boolean {
    return this.scope === 'admin';
  }

  get isEditing(): boolean {
    return this.product !== null;
  }

  get isSimple(): boolean {
    return (this.product?.productType ?? this.form.productType) === 'simple';
  }

  /** Status changes available now. Memoized: a template binding must not get a new array on every check. */
  get actions(): StatusAction[] {
    const status = this.product?.status ?? null;
    if (this.actionsFor !== status) {
      this.actionsFor = status;
      this.actionsCache = status ? statusActions(this.scope, status) : [];
    }
    return this.actionsCache;
  }

  /** The default variant of a simple product: its stock is adjusted from the product form. */
  get defaultVariant(): ProductVariantDto | null {
    return this.product?.variants.find(v => v.isDefault) ?? null;
  }

  ngOnInit(): void {
    this.productService.getOriginCountries().subscribe({
      next: countries => {
        this.countries = countries;
        this.refresh();
      },
      error: () => {
        // The origin country is optional: the form still works without the list.
      }
    });

    if (this.productId) {
      this.loadProduct(this.productId);
    } else {
      this.form = { ...emptyForm(), providerId: this.isAdmin ? null : this.ownProviderId };
      this.cascade.loadCategories(this.categoryProviderId());
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  private refresh(): void {
    if (!this.destroyed) this.cdr.detectChanges();
  }

  /** Provider whose categories are offered: the chosen one for an admin, the caller for a provider. */
  private categoryProviderId(): number | null {
    return this.isAdmin ? (this.product?.providerId ?? this.form.providerId) : this.ownProviderId;
  }

  close(): void {
    this.closed.emit();
  }

  // ======== Load / fill ========

  private loadProduct(id: number): void {
    this.loading = true;
    this.error = '';
    this.productService.getManage(id).subscribe({
      next: product => {
        this.applyProduct(product);
        this.loading = false;
        this.refresh();
      },
      error: err => {
        this.error = getErrorMessage(err, 'No se pudo cargar el producto');
        this.loading = false;
        this.refresh();
      }
    });
  }

  /** Fills every section from a manage view (after load, create or update). */
  private applyProduct(product: ProductDto): void {
    this.product = product;
    this.productId = product.id;
    const variant = product.variants.find(v => v.isDefault) ?? null;
    this.form = {
      providerId: product.providerId,
      productType: product.productType,
      name: product.name,
      slug: product.slug,
      description: product.description ?? '',
      brandName: product.brand?.name ?? '',
      countryOriginId: product.countryOrigin?.id ?? null,
      warrantyMonths: product.warrantyMonths,
      isNew: product.isNew,
      isUniqueOffer: product.isUniqueOffer,
      showPrice: product.showPrice,
      sku: variant?.sku ?? '',
      priceSale: variant?.priceSale ?? null,
      priceCost: variant?.priceCost ?? null,
      discountPercent: percentFromRate(variant?.discountRate),
      currencyCode: variant?.currencyCode ?? 'PEN',
      stock: variant?.stock ?? null
    };
    this.specEntries = toEntries(product.attributes);
    this.resetOptionDrafts();
    this.cascade.preselect(this.categoryProviderId(), product.category, product.subcategory, product.speciality);
  }

  onProviderChange(): void {
    this.cascade.reset();
    this.cascade.loadCategories(this.form.providerId);
  }

  addSpec(): void {
    this.specEntries.push({ key: '', value: '' });
  }

  removeSpec(index: number): void {
    this.specEntries.splice(index, 1);
  }

  trackByIndex(index: number): number {
    return index;
  }

  // ======== Save product ========

  canSave(): boolean {
    const f = this.form;
    if (!f.name.trim() || !this.cascade.specialityId) return false;
    if (!this.isEditing && this.isAdmin && !f.providerId) return false;
    if (this.isSimple) {
      const price = numberOrUndefined(f.priceSale);
      if (price === undefined || price < 0) return false;
    }
    return true;
  }

  private buildInput(): ProductInput {
    const f = this.form;
    const input: ProductInput = {
      name: f.name.trim(),
      specialityId: this.cascade.specialityId!,
      attributes: fromEntries(this.specEntries, this.product?.attributes),
      isNew: f.isNew,
      isUniqueOffer: f.isUniqueOffer,
      showPrice: f.showPrice
    };

    const slug = f.slug.trim();
    if (slug) input.slug = slug;
    const description = f.description.trim();
    if (description) input.description = description;

    // An unchanged brand is sent by id; a new name reuses or creates the brand by slug.
    const brand = f.brandName.trim();
    if (brand) {
      if (this.product?.brand && brand === this.product.brand.name) input.brandId = this.product.brand.id;
      else input.brandName = brand;
    }
    if (f.countryOriginId) input.countryOriginId = f.countryOriginId;
    const warranty = numberOrUndefined(f.warrantyMonths);
    if (warranty !== undefined) input.warrantyMonths = warranty;
    // PUT replaces every field: send the current PDF back or it is cleared.
    if (this.product?.catalogPdfUrl) input.catalogPdfUrl = this.product.catalogPdfUrl;

    if (!this.isEditing) {
      input.productType = f.productType;
      if (this.isAdmin && f.providerId) input.providerId = f.providerId;
    }

    if (this.isSimple) {
      input.priceSale = numberOrUndefined(f.priceSale);
      const cost = numberOrUndefined(f.priceCost);
      if (cost !== undefined) input.priceCost = cost;
      input.discountPercent = numberOrUndefined(f.discountPercent) ?? 0;
      input.currencyCode = f.currencyCode.trim().toUpperCase() || 'PEN';
      if (!this.isEditing) {
        const sku = f.sku.trim();
        if (sku) input.sku = sku;
        const stock = numberOrUndefined(f.stock);
        if (stock !== undefined) input.stock = stock;
      }
    }
    return input;
  }

  saveProduct(): void {
    if (!this.canSave() || this.saving) return;

    const creating = !this.product;
    const input = this.buildInput();
    this.saving = true;
    this.error = '';
    this.notice = '';

    const request$ = this.product
      ? this.productService.update(this.product.id, input)
      : this.productService.create(input);

    request$.subscribe({
      next: product => {
        this.saving = false;
        this.applyProduct(product);
        this.notice = creating
          ? 'Borrador creado. Ahora puedes agregar opciones, variantes, imágenes y publicarlo.'
          : 'Cambios guardados.';
        this.changed.emit();
        this.refresh();
      },
      error: err => {
        this.error = getErrorMessage(err, 'Error al guardar el producto');
        this.saving = false;
        this.refresh();
      }
    });
  }

  // ======== Status ========

  requestStatus(action: StatusAction): void {
    if (action.danger) this.pendingStatus = action;
    else this.changeStatus(action);
  }

  cancelStatus(): void {
    this.pendingStatus = null;
  }

  changeStatus(action: StatusAction): void {
    if (!this.product || this.statusBusy) return;

    this.statusBusy = true;
    this.pendingStatus = null;
    this.error = '';
    this.notice = '';
    this.productService.setStatus(this.product.id, action.status).subscribe({
      next: product => {
        // Only the status changes here: keep any unsaved edits of the form.
        this.product = product;
        this.notice = `Estado: ${STATUS_LABELS[product.status]}.`;
        this.statusBusy = false;
        this.changed.emit();
        this.refresh();
      },
      error: err => {
        this.error = getErrorMessage(err, 'No se pudo cambiar el estado del producto');
        this.statusBusy = false;
        this.refresh();
      }
    });
  }

  // ======== Options (variable products) ========

  private resetOptionDrafts(): void {
    this.optionDrafts = (this.product?.options ?? []).map(o => ({ name: o.name, values: o.values.map(v => v.value) }));
  }

  addOption(): void {
    this.optionDrafts.push({ name: '', values: [''] });
  }

  removeOption(index: number): void {
    this.optionDrafts.splice(index, 1);
  }

  addOptionValue(optionIndex: number): void {
    this.optionDrafts[optionIndex].values.push('');
  }

  removeOptionValue(optionIndex: number, valueIndex: number): void {
    this.optionDrafts[optionIndex].values.splice(valueIndex, 1);
  }

  private cleanOptions(): OptionInput[] {
    return this.optionDrafts
      .map(o => ({ name: o.name.trim(), values: o.values.map(v => v.trim()).filter(v => v) }))
      .filter(o => o.name || o.values.length > 0);
  }

  canSaveOptions(): boolean {
    return this.cleanOptions().every(o => o.name && o.values.length > 0);
  }

  saveOptions(): void {
    if (!this.product || this.savingOptions || !this.canSaveOptions()) return;

    this.savingOptions = true;
    this.optionsError = '';
    this.productService.replaceOptions(this.product.id, this.cleanOptions()).subscribe({
      next: options => {
        if (this.product) this.product = { ...this.product, options };
        this.resetOptionDrafts();
        this.savingOptions = false;
        this.changed.emit();
        this.reloadVariants();
        this.refresh();
      },
      error: err => {
        this.optionsError = getErrorMessage(err, 'No se pudieron guardar las opciones');
        this.savingOptions = false;
        this.refresh();
      }
    });
  }

  // ======== Variants ========

  private emptyVariantForm(): VariantForm {
    return { sku: '', priceSale: null, priceCost: null, discountPercent: 0, currencyCode: 'PEN', stock: 0, selection: {} };
  }

  /** Re-reads the variants (with cost and stock) of the product. */
  reloadVariants(onDone?: () => void): void {
    if (!this.product) return;
    const productId = this.product.id;
    this.loadingVariants = true;
    this.variantService.list(productId).subscribe({
      next: variants => {
        if (this.product?.id === productId) this.product = { ...this.product, variants };
        this.loadingVariants = false;
        onDone?.();
        this.refresh();
      },
      error: err => {
        this.variantsError = getErrorMessage(err, 'No se pudieron cargar las variantes');
        this.loadingVariants = false;
        this.refresh();
      }
    });
  }

  /** "Talla: M · Color: Rojo" for the option values of a variant. */
  variantLabel(variant: ProductVariantDto): string {
    return this.valuesLabel(variant.optionValueIds) || 'Variante única';
  }

  private valuesLabel(valueIds: number[]): string {
    const options = this.product?.options ?? [];
    return valueIds
      .map(id => {
        const option = options.find(o => o.values.some(v => v.id === id));
        return option ? `${option.name}: ${option.values.find(v => v.id === id)!.value}` : '';
      })
      .filter(label => label)
      .join(' · ');
  }

  canAddVariants(): boolean {
    const options = this.product?.options ?? [];
    return options.length > 0 && options.every(o => o.values.length > 0);
  }

  openVariantModal(mode: 'create' | 'edit', variant?: ProductVariantDto): void {
    this.variantModalMode = mode;
    this.editingVariant = variant ?? null;
    this.variantError = '';
    this.variantsError = '';

    if (variant) {
      this.variantForm = {
        sku: variant.sku,
        priceSale: variant.priceSale,
        priceCost: variant.priceCost ?? null,
        discountPercent: percentFromRate(variant.discountRate),
        currencyCode: variant.currencyCode,
        stock: variant.stock,
        selection: {}
      };
      this.variantAttrs = toEntries(variant.attributes);
    } else {
      this.variantForm = this.emptyVariantForm();
      this.variantAttrs = [];
    }
    this.showVariantModal = true;
  }

  closeVariantModal(): void {
    this.showVariantModal = false;
    this.editingVariant = null;
  }

  addVariantAttr(): void {
    this.variantAttrs.push({ key: '', value: '' });
  }

  removeVariantAttr(index: number): void {
    this.variantAttrs.splice(index, 1);
  }

  canSaveVariant(): boolean {
    const price = numberOrUndefined(this.variantForm.priceSale);
    if (price === undefined || price < 0) return false;
    if (this.variantModalMode === 'edit') return true;
    return (this.product?.options ?? []).every(o => !!this.variantForm.selection[o.id]);
  }

  saveVariant(): void {
    if (!this.product || this.savingVariant || !this.canSaveVariant()) return;

    const f = this.variantForm;
    const input: VariantInput = {
      priceSale: numberOrUndefined(f.priceSale)!,
      discountPercent: numberOrUndefined(f.discountPercent) ?? 0,
      currencyCode: f.currencyCode.trim().toUpperCase() || 'PEN',
      attributes: fromEntries(this.variantAttrs, this.editingVariant?.attributes)
    };
    const cost = numberOrUndefined(f.priceCost);
    if (cost !== undefined) input.priceCost = cost;
    const sku = f.sku.trim();
    if (sku) input.sku = sku;

    const productId = this.product.id;
    let request$: Observable<ProductVariantDto>;
    if (this.editingVariant) {
      request$ = this.variantService.update(productId, this.editingVariant.id, input);
    } else {
      input.optionValueIds = this.product.options.map(o => f.selection[o.id]!);
      const stock = numberOrUndefined(f.stock);
      if (stock !== undefined) input.stock = stock;
      request$ = this.variantService.create(productId, input);
    }

    this.savingVariant = true;
    this.variantError = '';
    request$.subscribe({
      next: () => {
        this.savingVariant = false;
        this.showVariantModal = false;
        this.changed.emit();
        this.reloadVariants();
        this.refresh();
      },
      error: err => {
        this.variantError = getErrorMessage(err, 'No se pudo guardar la variante');
        this.savingVariant = false;
        this.refresh();
      }
    });
  }

  activateVariant(variant: ProductVariantDto): void {
    if (!this.product || this.variantBusy) return;

    this.variantBusy = true;
    this.variantsError = '';
    this.variantService.setStatus(this.product.id, variant.id, 'active').subscribe({
      next: () => {
        this.variantBusy = false;
        this.changed.emit();
        this.reloadVariants();
        this.refresh();
      },
      error: err => {
        this.variantsError = getErrorMessage(err, 'No se pudo activar la variante');
        this.variantBusy = false;
        this.refresh();
      }
    });
  }

  confirmDeactivate(variant: ProductVariantDto): void {
    this.variantToDeactivate = variant;
    this.variantsError = '';
  }

  cancelDeactivate(): void {
    this.variantToDeactivate = null;
  }

  deactivateVariant(): void {
    if (!this.product || !this.variantToDeactivate || this.variantBusy) return;

    this.variantBusy = true;
    this.variantService.deactivate(this.product.id, this.variantToDeactivate.id).subscribe({
      next: () => {
        this.variantBusy = false;
        this.variantToDeactivate = null;
        this.changed.emit();
        this.reloadVariants();
        this.refresh();
      },
      error: err => {
        this.variantsError = getErrorMessage(err, 'No se pudo desactivar la variante');
        this.variantBusy = false;
        this.variantToDeactivate = null;
        this.refresh();
      }
    });
  }

  // ======== Bulk generation of combinations ========

  /** Option value combinations (one value of each option) that no variant uses yet, inactive variants included. */
  private missingCombinations(): number[][] {
    const options = this.product?.options ?? [];
    if (!this.canAddVariants()) return [];

    let combos: number[][] = [[]];
    for (const option of options) {
      combos = combos.flatMap(combo => option.values.map(value => [...combo, value.id]));
    }
    const used = new Set((this.product?.variants ?? []).map(v => [...v.optionValueIds].sort((a, b) => a - b).join(',')));
    return combos.filter(combo => !used.has([...combo].sort((a, b) => a - b).join(',')));
  }

  openBulkModal(): void {
    const missing = this.missingCombinations();
    if (missing.length === 0) {
      this.variantsError = 'Ya existe una variante para cada combinación de opciones.';
      return;
    }
    this.bulkMissing = missing.length;
    this.bulkCombos = missing.slice(0, BULK_MAX);
    this.bulkForm = { priceSale: null, priceCost: null, discountPercent: 0, currencyCode: 'PEN', stock: 0 };
    this.bulkError = '';
    this.variantsError = '';
    this.showBulkModal = true;
  }

  comboLabel(combo: number[]): string {
    return this.valuesLabel(combo);
  }

  canSaveBulk(): boolean {
    const price = numberOrUndefined(this.bulkForm.priceSale);
    return price !== undefined && price >= 0;
  }

  saveBulk(): void {
    if (!this.product || this.savingBulk || !this.canSaveBulk()) return;

    const f = this.bulkForm;
    const variants: VariantInput[] = this.bulkCombos.map(combo => {
      const variant: VariantInput = {
        optionValueIds: combo,
        priceSale: numberOrUndefined(f.priceSale)!,
        discountPercent: numberOrUndefined(f.discountPercent) ?? 0,
        currencyCode: f.currencyCode.trim().toUpperCase() || 'PEN'
      };
      const cost = numberOrUndefined(f.priceCost);
      if (cost !== undefined) variant.priceCost = cost;
      const stock = numberOrUndefined(f.stock);
      if (stock !== undefined) variant.stock = stock;
      return variant;
    });

    this.savingBulk = true;
    this.bulkError = '';
    this.variantService.bulkCreate(this.product.id, variants).subscribe({
      next: () => {
        this.savingBulk = false;
        this.showBulkModal = false;
        this.changed.emit();
        this.reloadVariants();
        this.refresh();
      },
      error: err => {
        this.bulkError = getErrorMessage(err, 'No se pudieron crear las variantes');
        this.savingBulk = false;
        this.refresh();
      }
    });
  }

  // ======== Stock adjustments ========

  openStockModal(variant: ProductVariantDto): void {
    this.stockVariant = variant;
    this.stockDelta = null;
    this.stockReason = 'restock';
    this.stockError = '';
    this.stockKey = newIdempotencyKey();
  }

  closeStockModal(): void {
    this.stockVariant = null;
  }

  /** A different delta or reason is a different submission, so it gets a new idempotency key. */
  onStockInputChange(): void {
    this.stockKey = newIdempotencyKey();
    this.stockError = '';
  }

  canAdjustStock(): boolean {
    const delta = this.stockDelta;
    if (delta === null || !Number.isInteger(delta) || delta === 0 || Math.abs(delta) > MAX_STOCK_DELTA) return false;
    return this.stockReason !== 'restock' || delta > 0;
  }

  submitStock(): void {
    if (!this.product || !this.stockVariant || this.savingStock || !this.canAdjustStock()) return;

    const variant = this.stockVariant;
    this.savingStock = true;
    this.stockError = '';
    this.variantService
      .adjustStock(this.product.id, variant.id, { delta: this.stockDelta!, reason: this.stockReason }, this.stockKey)
      .subscribe({
        next: result => {
          if (this.product) {
            this.product = {
              ...this.product,
              variants: this.product.variants.map(v => (v.id === result.variantId ? { ...v, stock: result.stock } : v))
            };
          }
          this.savingStock = false;
          this.stockVariant = null;
          this.changed.emit();
          this.refresh();
        },
        error: err => {
          const status = getErrorStatus(err);
          const message = getErrorMessage(err, 'No se pudo ajustar el stock');
          this.savingStock = false;
          if (status === null || status === 0 || status >= 500) {
            // The adjustment may have been applied: the API does not enforce the key yet, so never resend blindly.
            this.stockError = `${message} No se pudo confirmar si el ajuste se aplicó; se recargó el stock actual. Verifica antes de reintentar.`;
            this.reloadVariants(() => {
              this.stockVariant = this.product?.variants.find(v => v.id === variant.id) ?? this.stockVariant;
            });
          } else {
            this.stockError = message;
          }
          this.refresh();
        }
      });
  }

  // ======== Media ========

  private uploadMessage(err: unknown, fallback: string): string {
    return getErrorStatus(err) === 502
      ? 'El servicio de archivos no respondió. Inténtalo de nuevo en unos minutos.'
      : getErrorMessage(err, fallback);
  }

  private fileExtension(file: File): string {
    return '.' + (file.name.split('.').pop() ?? '').toLowerCase();
  }

  onMediaSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files) this.uploadMedia(Array.from(input.files));
    input.value = '';
  }

  onMediaDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOverMedia = false;
    if (event.dataTransfer?.files) this.uploadMedia(Array.from(event.dataTransfer.files));
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOverMedia = true;
  }

  /** Client-side check of the media limits; the API still validates type and content. */
  private checkMediaFile(file: File): string | null {
    const ext = this.fileExtension(file);
    if (FILE_LIMITS.IMAGE_ACCEPTED.split(',').includes(ext)) {
      return file.size > FILE_LIMITS.IMAGE_MAX_SIZE ? `${file.name} excede el límite de 5 MB` : null;
    }
    if (FILE_LIMITS.VIDEO_ACCEPTED.split(',').includes(ext)) {
      return file.size > FILE_LIMITS.VIDEO_MAX_SIZE ? `${file.name} excede el límite de 50 MB` : null;
    }
    return `Formato no permitido: ${file.name}. Usa ${FILE_LIMITS.IMAGE_ACCEPTED} o ${FILE_LIMITS.VIDEO_ACCEPTED}`;
  }

  /** Uploads the files one request at a time; the first failure stops the rest. */
  private uploadMedia(files: File[]): void {
    if (!this.product || this.mediaBusy || files.length === 0) return;

    this.mediaError = '';
    for (const file of files) {
      const problem = this.checkMediaFile(file);
      if (problem) {
        this.mediaError = problem;
        return;
      }
    }

    const productId = this.product.id;
    this.mediaBusy = true;
    let done = 0;
    this.uploadStatus = `Subiendo 1 de ${files.length}...`;
    from(files)
      .pipe(
        concatMap(file =>
          this.productService.uploadMedia(productId, file, this.mediaVariantId).pipe(
            tap(media => {
              if (this.product) this.product = { ...this.product, media: [...this.product.media, media] };
              done++;
              this.uploadStatus = done < files.length ? `Subiendo ${done + 1} de ${files.length}...` : '';
              this.refresh();
            })
          )
        )
      )
      .subscribe({
        complete: () => {
          this.mediaBusy = false;
          this.uploadStatus = '';
          this.changed.emit();
          this.refresh();
        },
        error: err => {
          this.mediaError = this.uploadMessage(err, 'No se pudo subir el archivo');
          this.mediaBusy = false;
          this.uploadStatus = '';
          if (done > 0) this.changed.emit();
          this.refresh();
        }
      });
  }

  /** Moves a gallery item one place and saves the whole new order. */
  moveMedia(index: number, direction: -1 | 1): void {
    if (!this.product || this.mediaBusy) return;
    const target = index + direction;
    const media = [...this.product.media];
    if (target < 0 || target >= media.length) return;
    [media[index], media[target]] = [media[target], media[index]];

    this.mediaBusy = true;
    this.mediaError = '';
    this.productService.reorderMedia(this.product.id, media.map(m => m.id)).subscribe({
      next: ordered => {
        if (this.product) this.product = { ...this.product, media: ordered };
        this.mediaBusy = false;
        this.changed.emit();
        this.refresh();
      },
      error: err => {
        this.mediaError = getErrorMessage(err, 'No se pudo cambiar el orden');
        this.mediaBusy = false;
        this.refresh();
      }
    });
  }

  confirmMediaDelete(media: ProductMediaDto): void {
    this.pendingMediaDelete = media.id;
  }

  cancelMediaDelete(): void {
    this.pendingMediaDelete = null;
  }

  deleteMedia(media: ProductMediaDto): void {
    if (!this.product || this.mediaBusy) return;

    this.mediaBusy = true;
    this.mediaError = '';
    this.pendingMediaDelete = null;
    this.productService.deleteMedia(this.product.id, media.id).subscribe({
      next: () => {
        if (this.product) this.product = { ...this.product, media: this.product.media.filter(m => m.id !== media.id) };
        this.mediaBusy = false;
        this.changed.emit();
        this.refresh();
      },
      error: err => {
        this.mediaError = getErrorMessage(err, 'No se pudo eliminar el archivo');
        this.mediaBusy = false;
        this.refresh();
      }
    });
  }

  /** SKU of the variant a media item belongs to (for the badge on the thumbnail). */
  mediaVariantSku(media: ProductMediaDto): string {
    return this.product?.variants.find(v => v.id === media.variantId)?.sku ?? '';
  }

  // ======== Catalog PDF ========

  onCatalogSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.product || this.uploadingPdf) return;

    this.mediaError = '';
    if (this.fileExtension(file) !== '.pdf') {
      this.mediaError = 'El catálogo debe ser un archivo PDF';
      return;
    }
    if (file.size > FILE_LIMITS.CATALOG_MAX_SIZE) {
      this.mediaError = 'El catálogo excede el límite de 10 MB';
      return;
    }

    this.uploadingPdf = true;
    this.productService.setCatalogPdf(this.product.id, file).subscribe({
      next: result => {
        if (this.product) this.product = { ...this.product, catalogPdfUrl: result.catalogPdfUrl };
        this.uploadingPdf = false;
        this.changed.emit();
        this.refresh();
      },
      error: err => {
        this.mediaError = this.uploadMessage(err, 'No se pudo subir el catálogo');
        this.uploadingPdf = false;
        this.refresh();
      }
    });
  }

  removeCatalog(): void {
    if (!this.product || this.uploadingPdf) return;

    this.uploadingPdf = true;
    this.mediaError = '';
    this.productService.removeCatalogPdf(this.product.id).subscribe({
      next: () => {
        if (this.product) this.product = { ...this.product, catalogPdfUrl: null };
        this.uploadingPdf = false;
        this.changed.emit();
        this.refresh();
      },
      error: err => {
        this.mediaError = getErrorMessage(err, 'No se pudo quitar el catálogo');
        this.uploadingPdf = false;
        this.refresh();
      }
    });
  }

}
