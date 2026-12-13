import { ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { Observable } from 'rxjs';
import {
  OrderAddressSnapshot,
  OrderBillingSnapshot,
  OrderDetailDto,
  ProviderListItemDto,
  ProviderOrderAction,
  ProviderOrderDto,
  CreditInstallmentDto
} from '../../../core/models';
import { OrderService } from '../../../core/services';
import { getErrorMessage } from '../../../core/utils/http-error';
import {
  ACTION_TEXT,
  CREDIT_PLAN_STATUS_LABELS,
  FREQUENCY_LABELS,
  INSTALLMENT_STATUS_LABELS,
  labelOf,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PROVIDER_ORDER_STATUS_LABELS,
  statusClass
} from '../order-labels';

export type OrderDetailScope = 'admin' | 'provider';
type ActionKind = ProviderOrderAction | 'confirm_payment';

interface PendingAction {
  part: ProviderOrderDto;
  kind: ActionKind;
}

const MAX_REASON = 300;
const MAX_CARRIER = 60;
const MAX_TRACKING = 100;
const MAX_REFERENCE = 100;

/** Actions open to the provider owner (and the admin) on each provider-order status, in display order. */
const ACTIONS_BY_STATUS: Record<string, ProviderOrderAction[]> = {
  pending: ['accept', 'reject', 'cancel'],
  accepted: ['prepare', 'cancel'],
  preparing: ['ship', 'cancel'],
  shipped: ['deliver'],
  delivered: ['return']
};

/** Statuses in which the payment of a part can be confirmed. */
const PAYMENT_CONFIRMABLE = ['accepted', 'preparing', 'shipped', 'delivered'];

/**
 * Order detail modal shared by the admin and provider lists: the order, its provider orders (items, payments,
 * credit plan) and the status changes valid for the current status. Every change answers the fresh order detail.
 */
@Component({
  selector: 'app-order-detail',
  templateUrl: './order-detail.component.html',
  styleUrls: ['./order-detail.component.scss'],
  standalone: false
})
export class OrderDetailComponent implements OnInit {
  @Input({ required: true }) orderId!: number;
  @Input() scope: OrderDetailScope = 'provider';
  /** Used by the admin view to show the provider name of each provider order. */
  @Input() providers: ProviderListItemDto[] = [];
  @Output() closed = new EventEmitter<void>();
  /** Emitted after a status change, so the list can reload when the modal closes. */
  @Output() changed = new EventEmitter<void>();

  readonly actionText = ACTION_TEXT;
  readonly maxReason = MAX_REASON;
  readonly maxCarrier = MAX_CARRIER;
  readonly maxTracking = MAX_TRACKING;
  readonly maxReference = MAX_REFERENCE;
  readonly statusClass = statusClass;

  order: OrderDetailDto | null = null;
  loading = false;
  error = '';
  notice = '';

  pending: PendingAction | null = null;
  busy = false;
  actionError = '';
  form = { reason: '', carrier: '', trackingNumber: '', estimatedDeliveryDate: '', reference: '' };

  /** Installment whose payments panel is open (one at a time). */
  expandedInstallmentId: number | null = null;

  constructor(
    private orderService: OrderService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.load();
  }

  // ======== Lectura ========

  load(): void {
    this.loading = true;
    this.error = '';
    this.orderService.getById(this.orderId).subscribe({
      next: (order) => {
        this.order = order;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'No se pudo cargar el pedido');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Re-reads the order without touching the loading state (used after a failed change, whose result is unknown). */
  private refresh(): void {
    this.orderService.getById(this.orderId).subscribe({
      next: (order) => {
        this.order = order;
        this.cdr.detectChanges();
      },
      error: () => {
        // The error of the change is already shown; keep the last known detail.
      }
    });
  }

  // ======== Cuotas ========

  toggleInstallment(installment: CreditInstallmentDto): void {
    this.expandedInstallmentId = this.expandedInstallmentId === installment.id ? null : installment.id;
  }

  /** Keeps each provider part (and the installment panel inside it, with its messages) alive across order reloads. */
  trackPart(_: number, part: ProviderOrderDto): number {
    return part.id;
  }

  /** Keeps the open panel alive when a reload replaces the installment objects. */
  trackInstallment(_: number, installment: CreditInstallmentDto): number {
    return installment.id;
  }

  /** A payment or receipt changed: reload the order so the installment statuses and paid amounts refresh. */
  onInstallmentChanged(notice: string): void {
    if (notice) this.notice = notice;
    this.changed.emit();
    this.refresh();
  }

  // ======== Etiquetas ========

  orderStatusLabel(status: string): string {
    return labelOf(ORDER_STATUS_LABELS, status);
  }

  partStatusLabel(status: string): string {
    return labelOf(PROVIDER_ORDER_STATUS_LABELS, status);
  }

  paymentStatusLabel(status: string): string {
    return labelOf(PAYMENT_STATUS_LABELS, status);
  }

  paymentMethodLabel(code: string): string {
    return labelOf(PAYMENT_METHOD_LABELS, code);
  }

  planStatusLabel(status: string): string {
    return labelOf(CREDIT_PLAN_STATUS_LABELS, status);
  }

  installmentStatusLabel(status: string): string {
    return labelOf(INSTALLMENT_STATUS_LABELS, status);
  }

  frequencyLabel(frequency: string): string {
    return labelOf(FREQUENCY_LABELS, frequency);
  }

  providerName(providerId: number): string {
    const provider = this.providers.find(p => p.id === providerId);
    return provider ? (provider.tradeName?.trim() || provider.legalName) : `Proveedor #${providerId}`;
  }

  /** Address snapshot as printable lines; empty when the order has none. */
  addressLines(address: OrderAddressSnapshot | null | undefined): string[] {
    if (!address) return [];
    return [address.recipientName, address.phone, address.line1, address.line2, address.postalCode, address.reference]
      .map(line => (typeof line === 'string' ? line.trim() : ''))
      .filter(line => line !== '');
  }

  billingLines(billing: OrderBillingSnapshot | null | undefined): string[] {
    if (!billing) return [];
    return [billing.name, billing.documentNumber, billing.address, billing.email]
      .map(line => (typeof line === 'string' ? line.trim() : ''))
      .filter(line => line !== '');
  }

  // ======== Acciones válidas ========

  isPaid(part: ProviderOrderDto): boolean {
    return part.payments.some(p => p.status === 'captured');
  }

  /** The payment can be confirmed: not paid yet, not a credit payment (paid by installments), part accepted. */
  canConfirmPayment(part: ProviderOrderDto): boolean {
    if (this.isPaid(part) || part.creditPlan) return false;
    if (!PAYMENT_CONFIRMABLE.includes(part.status)) return false;
    return part.payments.some(p => (p.status === 'pending' || p.status === 'authorized') && p.paymentMethodCode !== 'provider_credit');
  }

  /** Actions to show for a part: only the ones the API allows from its current status for this caller. */
  actionsFor(part: ProviderOrderDto): ActionKind[] {
    const actions: ActionKind[] = [...(ACTIONS_BY_STATUS[part.status] ?? [])];
    // An admin may also cancel a shipped part (its stock is not released).
    if (this.scope === 'admin' && part.status === 'shipped') actions.push('cancel');
    if (this.canConfirmPayment(part)) {
      // Payment confirmation goes before the destructive actions.
      const cancelIndex = actions.indexOf('cancel');
      actions.splice(cancelIndex === -1 ? actions.length : cancelIndex, 0, 'confirm_payment');
    }
    return actions;
  }

  isDestructive(kind: ActionKind): boolean {
    return kind === 'reject' || kind === 'cancel';
  }

  needsReason(kind: ActionKind): boolean {
    return kind === 'reject' || kind === 'cancel' || kind === 'return';
  }

  /** Short explanation shown in the confirmation dialog. */
  actionHint(kind: ActionKind): string {
    switch (kind) {
      case 'accept': return 'El pedido pasa a aceptado y el pago puede confirmarse.';
      case 'reject': return 'Se libera el stock reservado y el pago pendiente falla. No se puede deshacer.';
      case 'prepare': return 'El pedido pasa a preparación.';
      case 'ship': return 'Indica la empresa de transporte; el número de seguimiento y la fecha estimada son opcionales.';
      case 'deliver': return 'El pedido pasa a entregado.';
      case 'return': return 'La mercadería devuelta no vuelve al stock automáticamente; repón el stock desde Productos.';
      case 'cancel':
        return this.scope === 'admin' && this.pending?.part.status === 'shipped'
          ? 'El pedido ya salió: no se libera stock. No se puede deshacer.'
          : 'Se libera el stock reservado, el pago pendiente falla y uno cobrado se marca como reembolsado. No se puede deshacer.';
      case 'confirm_payment': return 'Registra que recibiste el pago de este pedido; el pago pasa a cobrado.';
    }
  }

  // ======== Ejecutar una acción ========

  openAction(part: ProviderOrderDto, kind: ActionKind): void {
    this.form = { reason: '', carrier: '', trackingNumber: '', estimatedDeliveryDate: '', reference: '' };
    this.actionError = '';
    this.pending = { part, kind };
  }

  cancelAction(): void {
    if (this.busy) return;
    this.pending = null;
  }

  private validationError(kind: ActionKind): string {
    if (this.needsReason(kind) && this.form.reason.length > MAX_REASON) {
      return `El motivo admite como máximo ${MAX_REASON} caracteres.`;
    }
    if (kind === 'ship') {
      const carrier = this.form.carrier.trim();
      if (!carrier) return 'Indica la empresa de transporte.';
      if (carrier.length > MAX_CARRIER) return `La empresa de transporte admite como máximo ${MAX_CARRIER} caracteres.`;
      if (this.form.trackingNumber.trim().length > MAX_TRACKING) {
        return `El número de seguimiento admite como máximo ${MAX_TRACKING} caracteres.`;
      }
    }
    if (kind === 'confirm_payment' && this.form.reference.trim().length > MAX_REFERENCE) {
      return `La referencia admite como máximo ${MAX_REFERENCE} caracteres.`;
    }
    return '';
  }

  private request(pending: PendingAction): Observable<OrderDetailDto> {
    const id = pending.part.id;
    const reason = this.form.reason.trim() || null;

    switch (pending.kind) {
      case 'ship':
        return this.orderService.ship(id, {
          carrier: this.form.carrier.trim(),
          trackingNumber: this.form.trackingNumber.trim() || null,
          estimatedDeliveryDate: this.form.estimatedDeliveryDate || null
        });
      case 'confirm_payment':
        return this.orderService.confirmPayment(id, { reference: this.form.reference.trim() || null });
      case 'reject':
      case 'cancel':
      case 'return':
        return this.orderService.transition(id, pending.kind, { reason });
      default:
        return this.orderService.transition(id, pending.kind);
    }
  }

  confirmAction(): void {
    if (!this.pending || this.busy) return;

    const invalid = this.validationError(this.pending.kind);
    if (invalid) {
      this.actionError = invalid;
      return;
    }

    const pending = this.pending;
    this.busy = true;
    this.actionError = '';

    this.request(pending).subscribe({
      next: (order) => {
        this.order = order;
        this.busy = false;
        this.pending = null;
        this.notice = ACTION_TEXT[pending.kind].done;
        this.changed.emit();
        this.cdr.detectChanges();
      },
      error: (err) => {
        // A timeout or 5xx leaves the result unknown, and 409/422 mean the state moved: re-read before retrying.
        this.actionError = getErrorMessage(err, 'No se pudo completar la acción');
        this.busy = false;
        this.refresh();
        this.cdr.detectChanges();
      }
    });
  }

  close(): void {
    this.closed.emit();
  }
}
