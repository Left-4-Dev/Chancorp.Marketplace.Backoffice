import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import {
  CategoryDto,
  CountryDto,
  CreateProviderRequest,
  DocumentTypeDto,
  ProviderCategoryDto,
  ProviderInput,
  ProviderListItemDto,
  ProviderStatus,
  ProviderStatusChange
} from '../../core/models';
import {
  CategoryService,
  ProviderCategoryService,
  ProviderService,
  ReferenceService,
  UserService
} from '../../core/services';
import { getErrorMessage, getErrorStatus } from '../../core/utils/http-error';

/** Rows requested per keyset page. */
const PAGE_LIMIT = 20;

interface ProviderForm {
  email: string;
  legalName: string;
  tradeName: string;
  providerType: string;
  sector: string;
  documentTypeId: number | null;
  documentNumber: string;
  phone: string;
  countryId: number | null;
  website: string;
}

type ProviderAction = { type: 'suspend' | 'archive'; provider: ProviderListItemDto };

const STATUS_LABELS: Record<ProviderStatus, string> = {
  pending: 'Pendiente',
  approved: 'Aprobado',
  suspended: 'Suspendido'
};

@Component({
  selector: 'app-providers',
  templateUrl: './providers.component.html',
  styleUrls: ['./providers.component.scss'],
  standalone: false
})
export class ProvidersComponent implements OnInit {
  providers: ProviderListItemDto[] = [];
  loading = false;
  loadingMore = false;
  error = '';

  /** Cursor of the next page; null when the last page was loaded. */
  nextCursor: string | number | null = null;

  // Filtro por estado (solo admin; la API no devuelve totales)
  statusFilter: ProviderStatus | '' = '';
  readonly statusOptions: { value: ProviderStatus; label: string }[] = [
    { value: 'pending', label: STATUS_LABELS.pending },
    { value: 'approved', label: STATUS_LABELS.approved },
    { value: 'suspended', label: STATUS_LABELS.suspended }
  ];

  // Referencias (países y tipos de documento)
  countries: CountryDto[] = [];
  documentTypes: DocumentTypeDto[] = [];
  loadingDocumentTypes = false;

  // Modal crear/editar
  showModal = false;
  modalMode: 'create' | 'edit' = 'create';
  modalError = '';
  loadingDetail = false;
  saving = false;
  selectedProvider: ProviderListItemDto | null = null;
  formData: ProviderForm = this.emptyForm();

  // Confirmación de suspender / archivar usuario
  pendingAction: ProviderAction | null = null;
  actionBusy = false;

  // Modal Categorías
  showCategoriesModal = false;
  categoriesProvider: ProviderListItemDto | null = null;
  providerCategories: ProviderCategoryDto[] = [];
  allCategories: CategoryDto[] = [];
  loadingCategories = false;
  loadingAllCategories = false;
  savingCategory = false;
  selectedNewCategoryId: number | null = null;
  selectedIsPrimary = false;
  categoriesError = '';

  // Modal Ofertas de crédito (admin)
  creditOffersProvider: ProviderListItemDto | null = null;

  constructor(
    private providerService: ProviderService,
    private providerCategoryService: ProviderCategoryService,
    private categoryService: CategoryService,
    private referenceService: ReferenceService,
    private userService: UserService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadCountries();
    this.loadProviders();
  }

  private emptyForm(): ProviderForm {
    return {
      email: '',
      legalName: '',
      tradeName: '',
      providerType: '',
      sector: '',
      documentTypeId: null,
      documentNumber: '',
      phone: '',
      countryId: null,
      website: ''
    };
  }

  // ======== Listado ========

  /** Loads the first page for the current status filter (replaces the loaded rows). */
  loadProviders(): void {
    this.loading = true;
    this.error = '';
    this.nextCursor = null;

    this.providerService.list({ status: this.statusFilter, limit: PAGE_LIMIT }).subscribe({
      next: (page) => {
        this.providers = page.items;
        this.nextCursor = page.nextCursor;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cargar proveedores');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Appends the next keyset page. */
  loadMore(): void {
    if (this.nextCursor === null || this.loadingMore) return;

    this.loadingMore = true;
    this.providerService.list({ status: this.statusFilter, after: this.nextCursor, limit: PAGE_LIMIT }).subscribe({
      next: (page) => {
        this.providers = [...this.providers, ...page.items];
        this.nextCursor = page.nextCursor;
        this.loadingMore = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cargar más proveedores');
        this.loadingMore = false;
        this.cdr.detectChanges();
      }
    });
  }

  onFilterStatus(): void {
    this.loadProviders();
  }

  displayName(provider: ProviderListItemDto): string {
    return provider.tradeName?.trim() || provider.legalName;
  }

  statusLabel(status: ProviderStatus): string {
    return STATUS_LABELS[status] ?? status;
  }

  countryLabel(countryId: number): string {
    return this.countries.find(c => c.id === countryId)?.iso2 ?? `#${countryId}`;
  }

  // ======== Referencias ========

  loadCountries(): void {
    this.referenceService.getOperatingCountries().subscribe({
      next: (countries) => {
        this.countries = countries;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error loading countries:', err);
      }
    });
  }

  private loadDocumentTypes(countryId: number | null): void {
    this.documentTypes = [];
    if (!countryId) return;

    this.loadingDocumentTypes = true;
    this.referenceService.getDocumentTypes(countryId).subscribe({
      next: (types) => {
        this.documentTypes = types;
        this.loadingDocumentTypes = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.modalError = getErrorMessage(err, 'No se pudieron cargar los tipos de documento');
        this.loadingDocumentTypes = false;
        this.cdr.detectChanges();
      }
    });
  }

  onCountryChange(): void {
    this.formData.documentTypeId = null;
    this.loadDocumentTypes(this.formData.countryId);
  }

  // ======== Crear / editar ========

  openCreateModal(): void {
    this.modalMode = 'create';
    this.selectedProvider = null;
    this.formData = this.emptyForm();
    this.documentTypes = [];
    this.modalError = '';
    this.showModal = true;
  }

  /** The list only carries the card, so the full provider (document, phone, email) is read first. */
  openEditModal(provider: ProviderListItemDto): void {
    this.modalMode = 'edit';
    this.selectedProvider = provider;
    this.formData = this.emptyForm();
    this.documentTypes = [];
    this.modalError = '';
    this.loadingDetail = true;
    this.showModal = true;

    this.providerService.getById(provider.id).subscribe({
      next: (detail) => {
        this.formData = {
          email: detail.email,
          legalName: detail.legalName,
          tradeName: detail.tradeName ?? '',
          providerType: detail.providerType ?? '',
          sector: detail.sector ?? '',
          documentTypeId: detail.documentTypeId,
          documentNumber: detail.documentNumber,
          phone: detail.phone ?? '',
          countryId: detail.countryId,
          website: detail.website ?? ''
        };
        this.loadingDetail = false;
        this.loadDocumentTypes(detail.countryId);
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.modalError = getErrorMessage(err, 'No se pudo cargar el proveedor');
        this.loadingDetail = false;
        this.cdr.detectChanges();
      }
    });
  }

  closeModal(): void {
    this.showModal = false;
    this.selectedProvider = null;
    this.modalError = '';
    this.formData = this.emptyForm();
  }

  canSave(): boolean {
    const f = this.formData;
    const emailOk = this.modalMode === 'edit' || !!f.email.trim();
    return emailOk && !!f.legalName.trim() && !!f.countryId && !!f.documentTypeId && !!f.documentNumber.trim();
  }

  private buildInput(): ProviderInput {
    const f = this.formData;
    const optional = (value: string) => value.trim() || null;
    return {
      legalName: f.legalName.trim(),
      tradeName: optional(f.tradeName),
      providerType: optional(f.providerType),
      sector: optional(f.sector),
      documentTypeId: f.documentTypeId!,
      documentNumber: f.documentNumber.trim(),
      phone: optional(f.phone),
      countryId: f.countryId!,
      website: optional(f.website)
    };
  }

  saveProvider(): void {
    if (!this.canSave() || this.saving) return;

    this.saving = true;
    this.modalError = '';

    if (this.modalMode === 'create') {
      const request: CreateProviderRequest = { ...this.buildInput(), email: this.formData.email.trim() };

      this.providerService.create(request).subscribe({
        next: () => this.onSaved(),
        error: (err) => {
          // 502: the API could not create or find the Clerk user for this email.
          const message = getErrorStatus(err) === 502
            ? 'No se pudo crear la cuenta en el servicio de autenticación. Inténtalo de nuevo.'
            : getErrorMessage(err, 'Error al crear proveedor');
          this.onSaveError(message);
        }
      });
    } else if (this.selectedProvider) {
      this.providerService.update(this.selectedProvider.id, this.buildInput()).subscribe({
        next: () => this.onSaved(),
        error: (err) => this.onSaveError(getErrorMessage(err, 'Error al actualizar proveedor'))
      });
    }
  }

  private onSaved(): void {
    this.saving = false;
    this.closeModal();
    this.loadProviders();
  }

  private onSaveError(message: string): void {
    this.saving = false;
    this.modalError = message;
    this.cdr.detectChanges();
  }

  // ======== Estado (aprobar / suspender) y archivado del usuario ========

  /** PATCH /api/providers/{id}/status; the row is updated in place from the response. */
  setStatus(provider: ProviderListItemDto, status: ProviderStatusChange): void {
    this.error = '';
    this.actionBusy = true;
    this.providerService.setStatus(provider.id, status).subscribe({
      next: (updated) => {
        provider.status = updated.status;
        this.actionBusy = false;
        this.pendingAction = null;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cambiar el estado del proveedor');
        this.actionBusy = false;
        this.pendingAction = null;
        this.cdr.detectChanges();
      }
    });
  }

  approve(provider: ProviderListItemDto): void {
    this.setStatus(provider, 'approved');
  }

  confirmSuspend(provider: ProviderListItemDto): void {
    this.pendingAction = { type: 'suspend', provider };
  }

  confirmArchive(provider: ProviderListItemDto): void {
    this.pendingAction = { type: 'archive', provider };
  }

  cancelAction(): void {
    this.pendingAction = null;
  }

  runAction(): void {
    const action = this.pendingAction;
    if (!action || this.actionBusy) return;

    if (action.type === 'suspend') {
      this.setStatus(action.provider, 'suspended');
      return;
    }

    // Archiving blocks the whole account: the provider's user id comes from the full provider.
    this.error = '';
    this.actionBusy = true;
    this.providerService.getById(action.provider.id).subscribe({
      next: (detail) => {
        this.userService.archive(detail.userId).subscribe({
          next: () => {
            this.actionBusy = false;
            this.pendingAction = null;
            this.loadProviders();
          },
          error: (err) => this.onActionError(err, 'Error al archivar el usuario del proveedor')
        });
      },
      error: (err) => this.onActionError(err, 'No se pudo cargar el proveedor')
    });
  }

  private onActionError(err: unknown, fallback: string): void {
    this.error = getErrorMessage(err, fallback);
    this.actionBusy = false;
    this.pendingAction = null;
    this.cdr.detectChanges();
  }

  // ======== Modal Ofertas de crédito del Proveedor ========

  openCreditOffersModal(provider: ProviderListItemDto): void {
    this.creditOffersProvider = provider;
  }

  closeCreditOffersModal(): void {
    this.creditOffersProvider = null;
  }

  // ======== Modal Categorías del Proveedor (PUT del conjunto completo) ========

  openCategoriesModal(provider: ProviderListItemDto): void {
    this.categoriesProvider = provider;
    this.providerCategories = [];
    this.categoriesError = '';
    this.selectedNewCategoryId = null;
    this.selectedIsPrimary = false;
    this.showCategoriesModal = true;
    this.loadProviderCategories(provider.id);
    this.loadAllCategories();
  }

  closeCategoriesModal(): void {
    this.showCategoriesModal = false;
    this.categoriesProvider = null;
    this.providerCategories = [];
    this.categoriesError = '';
  }

  loadProviderCategories(providerId: number): void {
    this.loadingCategories = true;
    this.providerCategoryService.getCategoriesByProvider(providerId).subscribe({
      next: (categories) => {
        this.providerCategories = categories;
        this.loadingCategories = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.categoriesError = getErrorMessage(err, 'Error al cargar las categorías del proveedor');
        this.loadingCategories = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Active categories only: the API rejects archived ones (422 `category_not_available`). */
  loadAllCategories(): void {
    this.loadingAllCategories = true;
    this.categoryService.getAll().subscribe({
      next: (categories) => {
        this.allCategories = categories;
        this.loadingAllCategories = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.categoriesError = getErrorMessage(err, 'Error al cargar las categorías');
        this.loadingAllCategories = false;
        this.cdr.detectChanges();
      }
    });
  }

  getAvailableCategories(): CategoryDto[] {
    const assignedIds = this.providerCategories.map(pc => pc.categoryId);
    return this.allCategories.filter(c => !assignedIds.includes(c.id));
  }

  /** Sends the whole set: the API replaces the provider's categories in one transaction. */
  private saveCategorySet(categoryIds: number[], primaryCategoryId: number | null, onDone?: () => void): void {
    if (!this.categoriesProvider) return;

    this.savingCategory = true;
    this.categoriesError = '';

    this.providerCategoryService
      .setCategories(this.categoriesProvider.id, { categoryIds, primaryCategoryId })
      .subscribe({
        next: (categories) => {
          this.providerCategories = categories;
          this.savingCategory = false;
          onDone?.();
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.categoriesError = getErrorMessage(err, 'Error al guardar las categorías');
          this.savingCategory = false;
          this.cdr.detectChanges();
        }
      });
  }

  private currentPrimaryId(): number | null {
    return this.providerCategories.find(pc => pc.isPrimary)?.categoryId ?? null;
  }

  assignCategory(): void {
    if (!this.selectedNewCategoryId) return;

    const newId = this.selectedNewCategoryId;
    const ids = [...this.providerCategories.map(pc => pc.categoryId), newId];
    const primary = this.selectedIsPrimary ? newId : this.currentPrimaryId();

    this.saveCategorySet(ids, primary, () => {
      this.selectedNewCategoryId = null;
      this.selectedIsPrimary = false;
    });
  }

  makePrimary(pc: ProviderCategoryDto): void {
    this.saveCategorySet(this.providerCategories.map(c => c.categoryId), pc.categoryId);
  }

  removeProviderCategory(pc: ProviderCategoryDto): void {
    const ids = this.providerCategories.map(c => c.categoryId).filter(id => id !== pc.categoryId);
    // The primary stays only when it is not the removed category.
    const primary = pc.isPrimary ? null : this.currentPrimaryId();
    this.saveCategorySet(ids, primary);
  }
}
