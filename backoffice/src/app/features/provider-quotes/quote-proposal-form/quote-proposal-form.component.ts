import { ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnInit, Output, SimpleChanges } from '@angular/core';
import { QuoteFrequency, QuoteItemDto, QuotePaymentType, QuoteProposalRequest, QuoteViewDto } from '../../../core/models';
import { limaToday, ProviderService, QuoteService, ReferenceService } from '../../../core/services';
import { getErrorCode } from '../../../core/utils/http-error';
import { FREQUENCY_LABELS } from '../../orders/order-labels';
import { PreviewCredit, PreviewResult, previewCredit, previewTotals } from '../quote-calc';
import { QUOTE_PAYMENT_LABELS, quoteErrorMessage } from '../quote-labels';

const MAX_PRICE = 9_999_999_999.99;

/** What the provider types. Numbers are null while the input is empty. */
interface ProposalModel {
  prices: (number | null)[];
  pricesIncludeTax: boolean;
  shippingTotal: number | null;
  validUntil: string;
  paymentType: QuotePaymentType;
  installmentsCount: number | null;
  frequency: QuoteFrequency;
  interestRatePercent: number | null;
  firstDueDate: string;
  message: string;
}

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}

/** A money amount: 0..9,999,999,999.99 with at most 2 decimals. Returns the message or ''. */
function moneyError(value: number | null): string {
  if (isEmpty(value)) return 'Obligatorio';
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > MAX_PRICE) return 'Valor fuera de rango';
  if (Math.abs(Math.round(n * 100) - n * 100) > 1e-6) return 'Máximo 2 decimales';
  return '';
}

/**
 * Proposal form of a quote: unit price per item, tax toggle, shipping, validity and payment terms (cash or equal installments).
 * The summary is an estimate for the provider; after the submit the parent shows what the API computed.
 * Template-driven like the rest of the Backoffice (the reactive forms classes would grow the initial bundle).
 */
@Component({
  selector: 'app-quote-proposal-form',
  templateUrl: './quote-proposal-form.component.html',
  styleUrls: ['./quote-proposal-form.component.scss'],
  standalone: false
})
export class QuoteProposalFormComponent implements OnInit, OnChanges {
  @Input({ required: true }) quote!: QuoteViewDto;
  /** The API accepted the proposal: the quote with the new version. */
  @Output() sent = new EventEmitter<QuoteViewDto>();
  /** The quote can no longer take a proposal (it changed state meanwhile): reload it. The message explains why. */
  @Output() stale = new EventEmitter<string>();

  model!: ProposalModel;
  /** Field name to message; empty when the form is valid. Recomputed on every change. */
  errors: Record<string, string> = {};
  /** Set by the first submit attempt: empty required fields start showing their error. */
  showErrors = false;
  submitting = false;
  submitError = '';

  /** Tax rate as a fraction for the estimate: the last proposal's, else the provider country's. Null while unknown. */
  taxRate: number | null = null;
  preview: PreviewResult | null = null;
  creditPreview: PreviewCredit | null = null;

  readonly today = limaToday();
  readonly paymentOptions: { value: QuotePaymentType; label: string }[] = [
    { value: 'cash', label: QUOTE_PAYMENT_LABELS['cash'] },
    { value: 'credit', label: QUOTE_PAYMENT_LABELS['credit'] }
  ];
  readonly frequencyOptions: { value: QuoteFrequency; label: string }[] = [
    { value: 'monthly', label: FREQUENCY_LABELS['monthly'] },
    { value: 'biweekly', label: FREQUENCY_LABELS['biweekly'] }
  ];

  private builtFor: number | null | undefined;

  constructor(
    private quoteService: QuoteService,
    private providerService: ProviderService,
    private referenceService: ReferenceService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadTaxRate();
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Rebuild only for a new version (or the first build): a reload of the same quote must not wipe what the provider typed.
    if (changes['quote'] && this.builtFor !== this.quote.currentVersion) {
      this.resetModel();
    }
  }

  get isCredit(): boolean {
    return this.model.paymentType === 'credit';
  }

  get previousVersion(): number | null {
    return this.quote.currentVersion;
  }

  itemAt(index: number): QuoteItemDto {
    return this.quote.items[index];
  }

  /** The message of a field once the provider typed something in it or tried to send; the empty-field messages wait for the submit. */
  err(name: string): string {
    const message = this.errors[name];
    if (!message) return '';
    return this.showErrors || !message.startsWith('Obligatori') ? message : '';
  }

  /** Estimated total of one line, or null while it cannot be computed. */
  lineTotal(index: number): number | null {
    return this.preview?.lineTotals[index] ?? null;
  }

  private resetModel(): void {
    this.builtFor = this.quote.currentVersion;
    this.submitError = '';
    this.showErrors = false;

    const last = this.quote.proposals.length > 0 ? this.quote.proposals[this.quote.proposals.length - 1] : null;
    this.model = {
      prices: this.quote.items.map(item => last?.items.find(i => i.quoteItemId === item.id)?.unitPrice ?? null),
      pricesIncludeTax: false,
      shippingTotal: last?.shippingTotal ?? 0,
      // A new version needs a new validity and, for credit, a new first due date: the provider sets both.
      validUntil: '',
      paymentType: last?.paymentType ?? 'cash',
      installmentsCount: last?.credit?.installmentsCount ?? null,
      frequency: last?.credit?.frequency ?? 'monthly',
      interestRatePercent: last?.credit?.interestRatePercent ?? 0,
      firstDueDate: '',
      message: ''
    };
    this.onChange();
  }

  /** Revalidates and recomputes the estimate. Called on every edit. */
  onChange(): void {
    this.errors = this.validate();
    this.recalculate();
  }

  private validate(): Record<string, string> {
    const m = this.model;
    const errors: Record<string, string> = {};

    m.prices.forEach((price, i) => {
      const message = moneyError(price);
      if (message) errors['price' + i] = message;
    });
    const shipping = moneyError(m.shippingTotal);
    if (shipping) errors['shippingTotal'] = shipping;

    if (!m.validUntil) errors['validUntil'] = 'Obligatorio';
    else if (m.validUntil < this.today) errors['validUntil'] = 'Debe ser hoy o una fecha posterior.';

    if (m.message.length > 1000) errors['message'] = 'El mensaje no puede superar los 1000 caracteres.';

    if (m.paymentType === 'credit') {
      const count = Number(m.installmentsCount);
      if (isEmpty(m.installmentsCount)) errors['installmentsCount'] = 'Obligatorio';
      else if (!Number.isInteger(count) || count < 2 || count > 36) errors['installmentsCount'] = 'Indica un número entero entre 2 y 36.';

      const rate = Number(m.interestRatePercent);
      if (isEmpty(m.interestRatePercent)) errors['interestRatePercent'] = 'Obligatorio';
      else if (!Number.isFinite(rate) || rate < 0 || rate > 100) errors['interestRatePercent'] = 'Indica un valor entre 0 y 100.';

      if (!m.firstDueDate) errors['firstDueDate'] = 'Obligatoria';
      else if (m.firstDueDate <= this.today) errors['firstDueDate'] = 'Debe ser posterior a hoy.';
      else if (m.validUntil && m.firstDueDate < m.validUntil) {
        errors['firstDueDate'] = 'No puede ser anterior a la fecha de validez: el cliente podría aceptar con la primera cuota ya vencida.';
      }
    }
    return errors;
  }

  private loadTaxRate(): void {
    const last = this.quote.proposals.length > 0 ? this.quote.proposals[this.quote.proposals.length - 1] : null;
    if (last && last.items.length > 0) {
      this.taxRate = last.items[0].taxRate;
      this.recalculate();
      return;
    }

    // First proposal: the provider country's default rate (the API applies the same rate). Best effort; the estimate is optional.
    this.providerService.getMine().subscribe({
      next: (provider) => {
        this.referenceService.getOperatingCountries().subscribe({
          next: (countries) => {
            this.taxRate = countries.find(c => c.id === provider.countryId)?.defaultTaxRate ?? null;
            this.recalculate();
            this.cdr.detectChanges();
          },
          error: () => this.cdr.detectChanges()
        });
      },
      error: () => this.cdr.detectChanges()
    });
  }

  /** Display-only estimate of totals and installments from the typed values. */
  private recalculate(): void {
    this.preview = null;
    this.creditPreview = null;
    const m = this.model;
    if (this.taxRate === null || !m) return;
    if (m.prices.some((_, i) => this.errors['price' + i]) || this.errors['shippingTotal']) return;

    const lines = m.prices.map((price, i) => ({ quantity: this.quote.items[i].quantity, price: Number(price) }));
    this.preview = previewTotals(lines, this.taxRate, Number(m.shippingTotal), m.pricesIncludeTax);

    if (m.paymentType === 'credit' && !this.errors['installmentsCount'] && !this.errors['interestRatePercent'] && m.firstDueDate) {
      this.creditPreview = previewCredit(this.preview.total, Number(m.installmentsCount), m.frequency, Number(m.interestRatePercent), m.firstDueDate);
    }
  }

  submit(): void {
    this.showErrors = true;
    this.onChange();
    if (Object.keys(this.errors).length > 0 || this.submitting) return;

    const m = this.model;
    const body: QuoteProposalRequest = {
      items: m.prices.map((price, i) => ({ quoteItemId: this.quote.items[i].id, unitPrice: Number(price) })),
      shippingTotal: Number(m.shippingTotal),
      validUntil: m.validUntil,
      paymentType: m.paymentType,
      pricesIncludeTax: m.pricesIncludeTax
    };
    if (m.paymentType === 'credit') {
      body.installmentsCount = Number(m.installmentsCount);
      body.frequency = m.frequency;
      body.interestRatePercent = Number(m.interestRatePercent);
      body.firstDueDate = m.firstDueDate;
    }
    const message = m.message.trim();
    if (message) body.message = message;

    this.submitting = true;
    this.submitError = '';
    this.quoteService.propose(this.quote.id, body).subscribe({
      next: (quote) => {
        this.submitting = false;
        this.sent.emit(quote);
      },
      error: (err) => {
        this.submitting = false;
        const text = quoteErrorMessage(err, 'No se pudo enviar la propuesta');
        if (getErrorCode(err) === 'quote_status_change_not_allowed') {
          this.stale.emit(text);
        } else {
          this.submitError = text;
        }
        this.cdr.detectChanges();
      }
    });
  }
}
