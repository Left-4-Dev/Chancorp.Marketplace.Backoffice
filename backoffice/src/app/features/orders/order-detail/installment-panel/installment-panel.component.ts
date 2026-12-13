import { ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnInit, Output, SimpleChanges } from '@angular/core';
import { CreditInstallmentDto, PaymentMethodDto, ReceiptDto } from '../../../../core/models';
import { InstallmentService, limaToday } from '../../../../core/services';
import { getErrorStatus } from '../../../../core/utils/http-error';
import { labelOf, PAYMENT_METHOD_LABELS, statusClass } from '../../order-labels';
import { installmentErrorMessage } from './installment-errors';

const MAX_REASON = 300;
const MAX_REFERENCE = 100;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const FILE_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];

const RECEIPT_STATUS_LABELS: Record<string, string> = {
  submitted: 'Por revisar',
  accepted: 'Aceptado',
  rejected: 'Rechazado'
};

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function newIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Payments of one installment, inside the order detail (provider owner or admin): the receipts list (accept or reject
 * the submitted ones, open or attach the file) and the "Registrar pago" form for a payment seen outside the system.
 * Every change emits `changed` with a notice so the order detail reloads the installment statuses and paid amounts.
 */
@Component({
  selector: 'app-installment-panel',
  templateUrl: './installment-panel.component.html',
  styleUrls: ['./installment-panel.component.scss'],
  standalone: false
})
export class InstallmentPanelComponent implements OnInit, OnChanges {
  @Input({ required: true }) installment!: CreditInstallmentDto;
  @Input() currencyCode = '';
  /** Emitted after the installment changed on the server; the value is the success notice. */
  @Output() changed = new EventEmitter<string>();

  readonly maxReason = MAX_REASON;
  readonly maxReference = MAX_REFERENCE;
  readonly statusClass = statusClass;

  receipts: ReceiptDto[] = [];
  loading = false;
  error = '';

  /** Receipt id with an action in flight (accept, reject, open file, attach file). */
  busyReceiptId: number | null = null;
  /** Receipt being rejected and the reason typed so far. */
  rejectingId: number | null = null;
  rejectReason = '';

  paymentMethods: PaymentMethodDto[] = [];
  formOpen = false;
  saving = false;
  formError = '';
  form = this.emptyForm();
  file: File | null = null;

  private amountTouched = false;
  private idempotencyKey = newIdempotencyKey();
  private keySignature = '';

  constructor(
    private installmentService: InstallmentService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadReceipts();
  }

  ngOnChanges(changes: SimpleChanges): void {
    // The order detail re-read the installment: the default amount follows the new balance until the user edits it.
    if (changes['installment'] && !changes['installment'].firstChange && !this.amountTouched && !this.saving) {
      this.form.amount = this.balance > 0 ? this.balance : null;
    }
  }

  // ======== Derived state ========

  get balance(): number {
    return Math.max(roundMoney(this.installment.amount - this.installment.paidAmount), 0);
  }

  /** The API accepts payments only on pending, overdue and partially paid installments. */
  get payable(): boolean {
    return ['pending', 'overdue', 'partially_paid'].includes(this.installment.status);
  }

  get payableHint(): string {
    if (this.installment.status === 'paid') return 'La cuota está pagada.';
    if (this.installment.status === 'under_review') {
      return 'Hay un comprobante por revisar: acéptalo o recházalo antes de registrar otro pago.';
    }
    return '';
  }

  receiptStatusLabel(status: string): string {
    return labelOf(RECEIPT_STATUS_LABELS, status);
  }

  methodLabel(code: string): string {
    return labelOf(PAYMENT_METHOD_LABELS, code);
  }

  trackReceipt(_: number, receipt: ReceiptDto): number {
    return receipt.id;
  }

  // ======== Receipts ========

  loadReceipts(): void {
    this.loading = true;
    this.error = '';
    this.installmentService.listReceipts(this.installment.id).subscribe({
      next: (receipts) => {
        this.receipts = receipts;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = installmentErrorMessage(err, 'No se pudieron cargar los comprobantes');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Re-reads the receipts without the loading state (after a change, or a failure whose result is unknown). */
  private reloadReceipts(): void {
    this.installmentService.listReceipts(this.installment.id).subscribe({
      next: (receipts) => {
        this.receipts = receipts;
        this.cdr.detectChanges();
      },
      error: () => {
        // The error of the change is already shown; keep the last known list.
      }
    });
  }

  accept(receipt: ReceiptDto): void {
    if (this.busyReceiptId !== null) return;
    this.busyReceiptId = receipt.id;
    this.error = '';

    this.installmentService.accept(receipt.id).subscribe({
      next: () => this.afterReceiptChange('Comprobante aceptado.'),
      error: (err) => this.afterReceiptFailure(err, 'No se pudo aceptar el comprobante')
    });
  }

  startReject(receipt: ReceiptDto): void {
    if (this.busyReceiptId !== null) return;
    this.rejectingId = receipt.id;
    this.rejectReason = '';
    this.error = '';
  }

  cancelReject(): void {
    if (this.busyReceiptId !== null) return;
    this.rejectingId = null;
  }

  confirmReject(receipt: ReceiptDto): void {
    if (this.busyReceiptId !== null) return;
    const reason = this.rejectReason.trim();
    if (!reason) {
      this.error = 'Indica el motivo del rechazo.';
      return;
    }
    if (reason.length > MAX_REASON) {
      this.error = `El motivo admite como máximo ${MAX_REASON} caracteres.`;
      return;
    }

    this.busyReceiptId = receipt.id;
    this.error = '';
    this.installmentService.reject(receipt.id, { reason }).subscribe({
      next: () => {
        this.rejectingId = null;
        this.afterReceiptChange('Comprobante rechazado.');
      },
      error: (err) => this.afterReceiptFailure(err, 'No se pudo rechazar el comprobante')
    });
  }

  /** Opens the signed URL in a new tab. The tab is opened first so the popup blocker does not eat the async open. */
  openFile(receipt: ReceiptDto): void {
    if (this.busyReceiptId !== null) return;
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    this.busyReceiptId = receipt.id;
    this.error = '';

    this.installmentService.getFileUrl(receipt.id).subscribe({
      next: (result) => {
        if (tab) tab.location.href = result.url;
        else window.open(result.url, '_blank');
        this.busyReceiptId = null;
        this.cdr.detectChanges();
      },
      error: (err) => {
        tab?.close();
        this.error = installmentErrorMessage(err, 'No se pudo abrir el comprobante');
        this.busyReceiptId = null;
        this.cdr.detectChanges();
      }
    });
  }

  /** Attaches the chosen file to a receipt that has none (for example a recorded payment). */
  attachFile(receipt: ReceiptDto, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file || this.busyReceiptId !== null) return;

    const invalid = this.fileError(file);
    if (invalid) {
      this.error = invalid;
      return;
    }

    this.busyReceiptId = receipt.id;
    this.error = '';
    this.installmentService.attachFile(receipt.id, file).subscribe({
      next: () => this.afterReceiptChange('Comprobante adjuntado.'),
      error: (err) => this.afterReceiptFailure(err, 'No se pudo adjuntar el archivo')
    });
  }

  private afterReceiptChange(notice: string): void {
    this.busyReceiptId = null;
    this.reloadReceipts();
    this.changed.emit(notice);
    this.cdr.detectChanges();
  }

  /** A 409/422 means the state moved and a timeout or 5xx leaves the result unknown: re-read the receipts. */
  private afterReceiptFailure(err: unknown, fallback: string): void {
    this.error = installmentErrorMessage(err, fallback);
    this.busyReceiptId = null;
    this.reloadReceipts();
    if (getErrorStatus(err) === 409 || getErrorStatus(err) === 422) this.changed.emit('');
    this.cdr.detectChanges();
  }

  // ======== Record payment ========

  openForm(): void {
    this.formOpen = true;
    this.formError = '';
    if (!this.amountTouched) this.form.amount = this.balance > 0 ? this.balance : null;
    if (this.paymentMethods.length === 0) this.loadPaymentMethods();
  }

  closeForm(): void {
    if (this.saving) return;
    this.formOpen = false;
  }

  private loadPaymentMethods(): void {
    this.installmentService.listPaymentMethods().subscribe({
      next: (methods) => {
        // `provider_credit` is only the plan itself, never the way an installment is paid.
        this.paymentMethods = methods.filter(m => m.code !== 'provider_credit');
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.formError = installmentErrorMessage(err, 'No se pudieron cargar los métodos de pago');
        this.cdr.detectChanges();
      }
    });
  }

  private emptyForm(): { amount: number | null; paidOn: string; paymentMethodCode: string; reference: string } {
    return { amount: null, paidOn: limaToday(), paymentMethodCode: '', reference: '' };
  }

  /** Default of the amount field: the whole balance. */
  fillBalance(): void {
    this.form.amount = this.balance;
    this.amountTouched = false;
  }

  onAmountInput(): void {
    this.amountTouched = true;
  }

  onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) {
      this.file = null;
      return;
    }
    const invalid = this.fileError(file);
    if (invalid) {
      this.formError = invalid;
      input.value = '';
      this.file = null;
      return;
    }
    this.formError = '';
    this.file = file;
  }

  clearFile(input: HTMLInputElement): void {
    input.value = '';
    this.file = null;
  }

  private fileError(file: File): string {
    if (!FILE_TYPES.includes(file.type)) return 'El comprobante debe ser una imagen JPG, PNG o un PDF.';
    if (file.size > MAX_FILE_BYTES) return 'El comprobante no puede superar los 5 MB.';
    return '';
  }

  private formValidation(): string {
    const amount = this.form.amount;
    if (amount === null || !Number.isFinite(Number(amount)) || Number(amount) <= 0) return 'Indica un monto mayor a cero.';
    if (Math.abs(Number(amount) * 100 - Math.round(Number(amount) * 100)) > 1e-6) return 'El monto admite como máximo 2 decimales.';
    if (roundMoney(Number(amount)) > this.balance) return `El monto supera el saldo pendiente (${this.balance.toFixed(2)}).`;
    if (!this.form.paidOn) return 'Indica la fecha del pago.';
    if (!this.form.paymentMethodCode) return 'Elige el método de pago.';
    if (this.form.reference.trim().length > MAX_REFERENCE) return `La referencia admite como máximo ${MAX_REFERENCE} caracteres.`;
    return '';
  }

  /**
   * Records the payment and then uploads the optional file. One Idempotency-Key per submission: a retry of the same
   * data (for example after a timeout) reuses it, so the payment is never applied twice; changed data gets a new one.
   */
  submitPayment(): void {
    if (this.saving) return;
    const invalid = this.formValidation();
    if (invalid) {
      this.formError = invalid;
      return;
    }

    const amount = roundMoney(Number(this.form.amount));
    const signature = `${amount}|${this.form.paidOn}|${this.form.paymentMethodCode}|${this.form.reference.trim()}`;
    if (signature !== this.keySignature) {
      this.idempotencyKey = newIdempotencyKey();
      this.keySignature = signature;
    }

    this.saving = true;
    this.formError = '';
    const file = this.file;

    this.installmentService
      .recordPayment(
        this.installment.id,
        {
          amount,
          paidOn: this.form.paidOn,
          paymentMethodCode: this.form.paymentMethodCode,
          reference: this.form.reference.trim() || null
        },
        this.idempotencyKey
      )
      .subscribe({
        next: (receipt) => {
          if (file && !receipt.hasFile) this.uploadAfterPayment(receipt, file);
          else this.finishPayment('Pago registrado.');
        },
        error: (err) => {
          this.formError = installmentErrorMessage(err, 'No se pudo registrar el pago');
          this.saving = false;
          // A timeout or 5xx leaves the result unknown; a definite rule error means the state may have moved.
          const status = getErrorStatus(err);
          if (status === 0 || status === null || status >= 500 || status === 409 || status === 422) {
            this.reloadReceipts();
            if (status !== 0 && status !== null && status < 500) this.changed.emit('');
          }
          this.cdr.detectChanges();
        }
      });
  }

  private uploadAfterPayment(receipt: ReceiptDto, file: File): void {
    this.installmentService.attachFile(receipt.id, file).subscribe({
      next: () => this.finishPayment('Pago registrado con su comprobante.'),
      error: (err) => {
        // The payment is already saved: say so and let the user attach the file from the list.
        const reason = installmentErrorMessage(err, 'No se pudo adjuntar el archivo');
        this.finishPayment('Pago registrado.', `El pago se registró, pero el comprobante no se adjuntó: ${reason} Adjúntalo desde la lista de pagos.`);
      }
    });
  }

  private finishPayment(notice: string, warning = ''): void {
    const paid = roundMoney(Number(this.form.amount));
    this.saving = false;
    this.formOpen = false;
    this.error = warning;
    this.file = null;
    this.form = this.emptyForm();
    this.form.amount = Math.max(roundMoney(this.balance - paid), 0) || null;
    this.amountTouched = false;
    this.idempotencyKey = newIdempotencyKey();
    this.keySignature = '';
    this.reloadReceipts();
    this.changed.emit(notice);
    this.cdr.detectChanges();
  }
}
