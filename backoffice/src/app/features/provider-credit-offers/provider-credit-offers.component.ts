import { ChangeDetectorRef, Component, Input, OnChanges, OnInit, SimpleChanges, inject } from '@angular/core';
import { AbstractControl, FormBuilder, ValidationErrors, Validators } from '@angular/forms';
import { CreditFrequency, CreditOfferDto, CreditOfferInput } from '../../core/models';
import { CreditOfferService } from '../../core/services/credit-offer.service';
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
    minOrderAmount: [null as number | null, [Validators.min(0), Validators.max(CREDIT_OFFER_LIMITS.amountMax)]]
  });

  constructor(
    private creditOfferService: CreditOfferService,
    private cdr: ChangeDetectorRef
  ) {
    for (const field of FIELDS) {
      const control: AbstractControl = this.form.controls[field];
      control.valueChanges.subscribe(() => {
        if (this.serverErrors[field]) delete this.serverErrors[field];
      });
    }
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
    this.form.reset({ name: '', installmentsCount: null, frequency: 'monthly', interestRatePercent: 0, minOrderAmount: null });
    this.openForm();
  }

  openEdit(offer: CreditOfferDto): void {
    this.editingId = offer.id;
    this.form.reset({
      name: offer.name,
      installmentsCount: offer.installmentsCount,
      frequency: offer.frequency,
      interestRatePercent: offer.interestRatePercent,
      minOrderAmount: offer.minOrderAmount
    });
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
    if (this.form.invalid || this.isSaving) return;

    const raw = this.form.getRawValue();
    const input: CreditOfferInput = {
      name: (raw.name ?? '').trim(),
      installmentsCount: Number(raw.installmentsCount),
      frequency: raw.frequency as CreditFrequency,
      interestRatePercent: Number(raw.interestRatePercent),
      minOrderAmount: raw.minOrderAmount === null || (raw.minOrderAmount as unknown) === '' ? null : Number(raw.minOrderAmount)
    };

    this.isSaving = true;
    this.formError = '';
    this.serverErrors = {};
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
