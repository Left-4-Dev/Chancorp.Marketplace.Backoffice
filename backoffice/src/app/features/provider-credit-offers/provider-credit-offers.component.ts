import { ChangeDetectorRef, Component, Input, OnChanges, OnInit, SimpleChanges, inject } from '@angular/core';
import { AbstractControl, FormBuilder, ValidationErrors, Validators } from '@angular/forms';
import { CreditFrequency, CreditOfferDto, CreditOfferInput, ProductCardDto, ProductListQuery } from '../../core/models';
import { CreditOfferService } from '../../core/services/credit-offer.service';
import { ProductService } from '../../core/services/product.service';
import { getErrorMessage, getProblemDetails } from '../../core/utils/http-error';
import { CREDIT_FREQUENCY_LABELS, CREDIT_OFFER_LIMITS, creditFrequencyLabel } from './credit-offer-labels';

/** One line of the example schedule. */
interface ExampleInstallment {
  number: number;
  amount: number;
}

/** Example schedule for an amount, computed as the Orders API does (simple interest per installment period). */
interface ExampleSchedule {
  interest: number;
  total: number;
  installments: ExampleInstallment[];
}

const FIELDS = ['name', 'installmentsCount', 'frequency', 'interestRatePercent', 'minOrderAmount'] as const;
type OfferField = (typeof FIELDS)[number];

const EXAMPLE_AMOUNT = 1000;

/** The API accepts at most this many products per offer. */
const MAX_PRODUCTS = 200;
/** Products requested per picker page (the API allows 1-100). */
const PICKER_PAGE_LIMIT = 50;
/** Wait after the last keystroke before searching products on the server. */
const SEARCH_DEBOUNCE_MS = 300;

export type OfferScope = 'all' | 'selected';

/** The API rejects a blank name (after trimming) even when it is within the length limit. */
function notBlank(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  return typeof value === 'string' && value.length > 0 && !value.trim() ? { blank: true } : null;
}

function isWholeNumber(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  return value === null || value === '' || Number.isInteger(Number(value)) ? null : { whole: true };
}

/** Rounds to cents, half away from zero (amounts here are never negative). */
function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

@Component({
  selector: 'app-provider-credit-offers',
  templateUrl: './provider-credit-offers.component.html',
  styleUrls: ['./provider-credit-offers.component.scss'],
  standalone: false
})
export class ProviderCreditOffersComponent implements OnInit, OnChanges {
  /**
   * Admin context: when set, the component manages the offers of this provider through the admin routes
   * (`providers/{providerId}/credit-offers`) and drops the provider-only copy. Unset = the signed-in provider's own offers.
   */
  @Input() providerId: number | null = null;

  readonly limits = CREDIT_OFFER_LIMITS;
  readonly frequencies = Object.entries(CREDIT_FREQUENCY_LABELS).map(([value, label]) => ({
    value: value as CreditFrequency,
    label
  }));
  readonly frequencyLabel = creditFrequencyLabel;
  readonly exampleAmount = EXAMPLE_AMOUNT;
  readonly maxProducts = MAX_PRODUCTS;

  /** Product picker ("Aplica a" = selected products). Selection is kept by id with its name, across searches. */
  selectedProducts = new Map<number, string>();
  /** Products the API rejected on save (422 `credit_offer_product_not_available`); cleared when the selection changes. */
  invalidProductIds = new Set<number>();
  productSearch = '';
  pickerItems: ProductCardDto[] = [];
  pickerLoading = false;
  pickerLoadingMore = false;
  pickerError = '';
  private pickerCursor: string | null = null;
  private pickerRequestId = 0;
  private pickerLoaded = false;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  offers: CreditOfferDto[] = [];
  isLoading = true;
  loadError = '';

  /** Form state: closed, creating (`editingId` null) or editing an offer. */
  isFormOpen = false;
  editingId: number | null = null;
  isSaving = false;
  formError = '';
  /** Messages the API reported per field (400 `errors`, 409 name conflict); cleared when the field changes. */
  serverErrors: Partial<Record<OfferField, string>> = {};

  /** Offer whose status is being changed, to disable its toggle. */
  togglingId: number | null = null;
  actionMessage = '';
  actionError = '';

  private readonly fb = inject(FormBuilder);

  form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(CREDIT_OFFER_LIMITS.nameMax), notBlank]],
    installmentsCount: [
      null as number | null,
      [Validators.required, Validators.min(CREDIT_OFFER_LIMITS.installmentsMin), Validators.max(CREDIT_OFFER_LIMITS.installmentsMax), isWholeNumber]
    ],
    frequency: ['monthly' as CreditFrequency, [Validators.required]],
    interestRatePercent: [
      0 as number | null,
      [Validators.required, Validators.min(CREDIT_OFFER_LIMITS.rateMin), Validators.max(CREDIT_OFFER_LIMITS.rateMax)]
    ],
    minOrderAmount: [null as number | null, [Validators.min(0), Validators.max(CREDIT_OFFER_LIMITS.amountMax)]],
    appliesTo: ['all' as OfferScope]
  });

  constructor(
    private creditOfferService: CreditOfferService,
    private productService: ProductService,
    private cdr: ChangeDetectorRef
  ) {
    for (const field of FIELDS) {
      const control: AbstractControl = this.form.controls[field];
      control.valueChanges.subscribe(() => {
        if (this.serverErrors[field]) delete this.serverErrors[field];
      });
    }
    this.form.controls.appliesTo.valueChanges.subscribe(scope => {
      if (scope === 'selected') this.ensurePickerLoaded();
    });
  }

  ngOnInit(): void {
    this.load();
  }

  /** Another provider selected while the component stays alive: start over with its offers. */
  ngOnChanges(changes: SimpleChanges): void {
    const change = changes['providerId'];
    if (change && !change.firstChange) {
      this.isFormOpen = false;
      this.editingId = null;
      this.offers = [];
      this.resetPicker();
      this.actionMessage = '';
      this.actionError = '';
      this.load();
    }
  }

  get isAdminContext(): boolean {
    return this.providerId !== null;
  }

  get activeCount(): number {
    return this.offers.filter(o => o.isActive).length;
  }

  load(): void {
    this.isLoading = true;
    this.loadError = '';
    const request = this.providerId !== null
      ? this.creditOfferService.listForProvider(this.providerId)
      : this.creditOfferService.listMine();
    request.subscribe({
      next: (offers) => {
        this.offers = offers;
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loadError = getErrorMessage(err, 'No se pudieron cargar las ofertas de crédito.');
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  openCreate(): void {
    this.editingId = null;
    this.form.reset({ name: '', installmentsCount: null, frequency: 'monthly', interestRatePercent: 0, minOrderAmount: null, appliesTo: 'all' });
    this.resetPicker();
    this.openForm();
  }

  openEdit(offer: CreditOfferDto): void {
    this.editingId = offer.id;
    this.form.reset({
      name: offer.name,
      installmentsCount: offer.installmentsCount,
      frequency: offer.frequency,
      interestRatePercent: offer.interestRatePercent,
      minOrderAmount: offer.minOrderAmount,
      appliesTo: offer.products.length > 0 ? 'selected' : 'all'
    });
    this.resetPicker();
    this.selectedProducts = new Map((offer.products ?? []).map(p => [p.id, p.name] as [number, string]));
    if (this.selectedProducts.size > 0) this.ensurePickerLoaded();
    this.openForm();
  }

  private openForm(): void {
    this.serverErrors = {};
    this.formError = '';
    this.actionMessage = '';
    this.actionError = '';
    this.isFormOpen = true;
  }

  closeForm(): void {
    if (this.isSaving) return;
    this.isFormOpen = false;
    this.editingId = null;
    this.resetPicker();
  }

  // ======== Product picker ========

  get appliesToSelected(): boolean {
    return this.form.controls.appliesTo.value === 'selected';
  }

  get selectedList(): { id: number; name: string }[] {
    return [...this.selectedProducts].map(([id, name]) => ({ id, name }));
  }

  /** "Productos seleccionados" needs at least one product to be saved. */
  get missingProducts(): boolean {
    return this.appliesToSelected && this.selectedProducts.size === 0;
  }

  get canLoadMoreProducts(): boolean {
    return this.pickerCursor !== null;
  }

  isProductSelected(id: number): boolean {
    return this.selectedProducts.has(id);
  }

  /** Selecting beyond the API maximum is blocked; unselecting is always possible. */
  isProductDisabled(id: number): boolean {
    return !this.selectedProducts.has(id) && this.selectedProducts.size >= MAX_PRODUCTS;
  }

  toggleProduct(product: { id: number; name: string }): void {
    if (this.selectedProducts.has(product.id)) {
      this.selectedProducts.delete(product.id);
    } else if (this.selectedProducts.size < MAX_PRODUCTS) {
      this.selectedProducts.set(product.id, product.name);
    }
    this.invalidProductIds = new Set();
    this.formError = '';
  }

  clearSelection(): void {
    this.selectedProducts = new Map();
    this.invalidProductIds = new Set();
  }

  onProductSearchChange(): void {
    if (this.searchTimer !== null) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      this.loadPickerPage(null);
    }, SEARCH_DEBOUNCE_MS);
  }

  loadMoreProducts(): void {
    if (this.pickerCursor !== null && !this.pickerLoadingMore) this.loadPickerPage(this.pickerCursor);
  }

  retryProducts(): void {
    this.loadPickerPage(null);
  }

  private ensurePickerLoaded(): void {
    if (!this.pickerLoaded) this.loadPickerPage(null);
  }

  private resetPicker(): void {
    if (this.searchTimer !== null) clearTimeout(this.searchTimer);
    this.searchTimer = null;
    this.pickerRequestId++;
    this.selectedProducts = new Map();
    this.invalidProductIds = new Set();
    this.productSearch = '';
    this.pickerItems = [];
    this.pickerCursor = null;
    this.pickerLoaded = false;
    this.pickerLoading = false;
    this.pickerLoadingMore = false;
    this.pickerError = '';
  }

  /**
   * Loads one page of the products that can use credit: the provider's own products (`listMine`) or, in the admin
   * context, those of the managed provider (`list` with `providerId`). Only `active` products are requested (the
   * list card carries no status) and the ones without a visible price are dropped from the page (`showPrice`).
   * Paging is by keyset cursor with a server-side name search (`q`).
   */
  private loadPickerPage(after: string | null): void {
    const request = ++this.pickerRequestId;
    const append = after !== null;
    if (append) this.pickerLoadingMore = true;
    else {
      this.pickerLoading = true;
      this.pickerCursor = null;
    }
    this.pickerError = '';
    this.pickerLoaded = true;

    const query: ProductListQuery = {
      q: this.productSearch.trim().slice(0, 100),
      status: 'active',
      after,
      limit: PICKER_PAGE_LIMIT
    };
    const page$ = this.providerId !== null
      ? this.productService.list({ ...query, providerId: this.providerId })
      : this.productService.listMine(query);

    page$.subscribe({
      next: page => {
        if (request !== this.pickerRequestId) return;
        const items = page.items.filter(p => p.showPrice);
        this.pickerItems = append ? [...this.pickerItems, ...items] : items;
        this.pickerCursor = page.nextCursor === null ? null : String(page.nextCursor);
        this.pickerLoading = false;
        this.pickerLoadingMore = false;
        this.cdr.detectChanges();
      },
      error: err => {
        if (request !== this.pickerRequestId) return;
        this.pickerError = getErrorMessage(err, 'No se pudieron cargar los productos.');
        this.pickerLoading = false;
        this.pickerLoadingMore = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Short text for the list: "Todos los productos" or "N productos". */
  scopeLabel(offer: CreditOfferDto): string {
    const count = offer.products?.length ?? 0;
    if (count === 0) return 'Todos los productos';
    return count === 1 ? '1 producto' : `${count} productos`;
  }

  /** Product names as a tooltip, one per line. */
  scopeTitle(offer: CreditOfferDto): string {
    const products = offer.products ?? [];
    return products.length === 0 ? 'Todos los productos con precio visible' : products.map(p => p.name).join('\n');
  }

  /** First names of the offer's products for the list, with "y N más" for the rest. */
  scopePreview(offer: CreditOfferDto): string {
    const names = (offer.products ?? []).map(p => p.name);
    if (names.length === 0) return '';
    const shown = names.slice(0, 2).join(', ');
    return names.length > 2 ? `${shown} y ${names.length - 2} más` : shown;
  }

  /** First message to show under a field: the server's, else the one for the failing client validator. */
  fieldError(field: OfferField): string {
    const server = this.serverErrors[field];
    if (server) return server;
    const control = this.form.controls[field];
    if (!control.touched && !control.dirty) return '';
    const errors = control.errors;
    if (!errors) return '';
    const l = CREDIT_OFFER_LIMITS;
    switch (field) {
      case 'name':
        if (errors['required'] || errors['blank']) return 'El nombre es obligatorio.';
        return `El nombre admite como máximo ${l.nameMax} caracteres.`;
      case 'installmentsCount':
        if (errors['required']) return 'Indica la cantidad de cuotas.';
        if (errors['whole']) return 'La cantidad de cuotas debe ser un número entero.';
        return `Las cuotas deben estar entre ${l.installmentsMin} y ${l.installmentsMax}.`;
      case 'frequency':
        return 'Selecciona la frecuencia.';
      case 'interestRatePercent':
        if (errors['required']) return 'Indica el interés (0 si no cobras interés).';
        return `El interés debe estar entre ${l.rateMin} y ${l.rateMax} %.`;
      case 'minOrderAmount':
        return 'El monto mínimo no puede ser negativo ni exceder el máximo permitido.';
    }
  }

  save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.missingProducts || this.isSaving) return;

    const raw = this.form.getRawValue();
    const input: CreditOfferInput = {
      name: (raw.name ?? '').trim(),
      installmentsCount: Number(raw.installmentsCount),
      frequency: raw.frequency as CreditFrequency,
      interestRatePercent: Number(raw.interestRatePercent),
      minOrderAmount: raw.minOrderAmount === null || (raw.minOrderAmount as unknown) === '' ? null : Number(raw.minOrderAmount),
      // PUT replaces the whole set: [] = every product with a visible price.
      productIds: raw.appliesTo === 'selected' ? [...this.selectedProducts.keys()] : []
    };

    this.isSaving = true;
    this.formError = '';
    this.serverErrors = {};
    this.invalidProductIds = new Set();
    const editing = this.editingId !== null;
    const providerId = this.providerId;
    const offerId = this.editingId as number;
    const request = providerId !== null
      ? (editing
        ? this.creditOfferService.updateForProvider(providerId, offerId, input)
        : this.creditOfferService.createForProvider(providerId, input))
      : (editing
        ? this.creditOfferService.update(offerId, input)
        : this.creditOfferService.create(input));

    request.subscribe({
      next: (saved) => {
        this.offers = editing
          ? this.offers.map(o => (o.id === saved.id ? saved : o))
          : [...this.offers, saved];
        this.isSaving = false;
        this.isFormOpen = false;
        this.editingId = null;
        this.resetPicker();
        this.actionMessage = editing ? 'Oferta actualizada.' : 'Oferta creada.';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isSaving = false;
        this.applyServerError(err);
        this.cdr.detectChanges();
      }
    });
  }

  private applyServerError(err: unknown): void {
    const problem = getProblemDetails(err);

    if (problem?.code === 'unique_violation' && problem.field?.toLowerCase() === 'name') {
      this.serverErrors = {
        name: this.isAdminContext
          ? 'Este proveedor ya tiene una oferta con este nombre. Usa otro nombre.'
          : 'Ya tienes una oferta con este nombre. Usa otro nombre.'
      };
      return;
    }

    if (problem?.code === 'credit_offer_product_not_available') {
      const ids = ((problem as { productIds?: unknown }).productIds);
      this.invalidProductIds = new Set(Array.isArray(ids) ? ids.map(Number).filter(Number.isFinite) : []);
      const names = [...this.invalidProductIds].map(id => this.selectedProducts.get(id)).filter((n): n is string => !!n);
      this.formError = names.length > 0
        ? `Estos productos no pueden usar crédito (están archivados, son solo por cotización o no son del proveedor): ${names.join(', ')}. Quítalos de la selección.`
        : 'Algún producto elegido no puede usar crédito (está archivado, es solo por cotización o no es del proveedor). Revisa la selección.';
      return;
    }

    const mapped: Partial<Record<OfferField, string>> = {};
    if (problem?.errors && typeof problem.errors === 'object') {
      for (const [key, value] of Object.entries(problem.errors)) {
        const field = FIELDS.find(f => f.toLowerCase() === key.toLowerCase());
        const message = Array.isArray(value) ? value[0] : value;
        if (field && typeof message === 'string' && message.trim()) mapped[field] = message.trim();
      }
    }
    if (Object.keys(mapped).length > 0) {
      this.serverErrors = mapped;
      return;
    }

    this.formError = getErrorMessage(err, 'No se pudo guardar la oferta.');
  }

  toggleActive(offer: CreditOfferDto): void {
    if (this.togglingId !== null) return;
    this.togglingId = offer.id;
    this.actionMessage = '';
    this.actionError = '';
    const status = this.providerId !== null
      ? this.creditOfferService.setStatusForProvider(this.providerId, offer.id, !offer.isActive)
      : this.creditOfferService.setStatus(offer.id, !offer.isActive);
    status.subscribe({
      next: (saved) => {
        this.offers = this.offers.map(o => (o.id === saved.id ? saved : o));
        this.togglingId = null;
        this.actionMessage = saved.isActive
          ? `La oferta "${saved.name}" está activa: los clientes ya pueden elegirla.`
          : `La oferta "${saved.name}" se desactivó: los clientes ya no pueden elegirla.`;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.togglingId = null;
        this.actionError = getErrorMessage(err, 'No se pudo cambiar el estado de la oferta.');
        this.cdr.detectChanges();
      }
    });
  }

  /**
   * Example for the form values with an amount of {@link exampleAmount}: interest = amount x rate x installments,
   * equal installments rounded to cents and the last one absorbing the difference (as the API does).
   * Null while the installments or the rate are not valid.
   */
  get example(): ExampleSchedule | null {
    const { installmentsCount, interestRatePercent } = this.form.getRawValue();
    const n = Number(installmentsCount);
    const rate = Number(interestRatePercent);
    const l = CREDIT_OFFER_LIMITS;
    if (installmentsCount === null || !Number.isInteger(n) || n < l.installmentsMin || n > l.installmentsMax) return null;
    if (interestRatePercent === null || !(rate >= l.rateMin && rate <= l.rateMax)) return null;

    const interest = round2(EXAMPLE_AMOUNT * (rate / 100) * n);
    const total = EXAMPLE_AMOUNT + interest;
    const each = round2(total / n);
    const installments: ExampleInstallment[] = [];
    for (let k = 1; k <= n; k++) {
      installments.push({ number: k, amount: k < n ? each : round2(total - each * (n - 1)) });
    }
    return { interest, total, installments };
  }

  trackById(_: number, offer: CreditOfferDto): number {
    return offer.id;
  }
}
