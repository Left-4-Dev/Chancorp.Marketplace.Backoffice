import { OrderStatus, PaymentStatus, ProviderOrderAction, ProviderOrderStatus } from '../../core/models';

/** Spanish labels of the Orders API statuses. Unknown values fall back to the raw code. */
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  placed: 'Realizado',
  payment_confirmed: 'Pago confirmado',
  completed: 'Completado',
  cancelled: 'Cancelado',
  refunded: 'Reembolsado'
};

export const PROVIDER_ORDER_STATUS_LABELS: Record<ProviderOrderStatus, string> = {
  pending: 'Pendiente',
  accepted: 'Aceptado',
  preparing: 'En preparación',
  shipped: 'Enviado',
  delivered: 'Entregado',
  returned: 'Devuelto',
  rejected: 'Rechazado',
  cancelled: 'Cancelado'
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Pendiente',
  authorized: 'Autorizado',
  captured: 'Cobrado',
  failed: 'Fallido',
  refunded: 'Reembolsado'
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Efectivo',
  bank_transfer: 'Transferencia bancaria',
  card: 'Tarjeta',
  yape: 'Yape',
  plin: 'Plin',
  provider_credit: 'Crédito del proveedor'
};

export const INSTALLMENT_STATUS_LABELS: Record<string, string> = {
  pending: 'Pendiente',
  overdue: 'Vencida',
  partially_paid: 'Pago parcial',
  under_review: 'En revisión',
  paid: 'Pagada'
};

export const CREDIT_PLAN_STATUS_LABELS: Record<string, string> = {
  active: 'Vigente',
  overdue: 'Vencido',
  paid: 'Pagado',
  cancelled: 'Cancelado'
};

export const FREQUENCY_LABELS: Record<string, string> = {
  monthly: 'Mensual',
  biweekly: 'Quincenal'
};

export const PROVIDER_ORDER_STATUS_OPTIONS: { value: ProviderOrderStatus; label: string }[] = (
  Object.keys(PROVIDER_ORDER_STATUS_LABELS) as ProviderOrderStatus[]
).map(value => ({ value, label: PROVIDER_ORDER_STATUS_LABELS[value] }));

export const ORDER_STATUS_OPTIONS: { value: OrderStatus; label: string }[] = (
  Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]
).map(value => ({ value, label: ORDER_STATUS_LABELS[value] }));

export function labelOf(labels: Record<string, string>, code: string | null | undefined): string {
  if (!code) return '—';
  return labels[code] ?? code;
}

/** CSS modifier of a status badge (`state-*`). */
export function statusClass(status: string): string {
  switch (status) {
    case 'pending':
    case 'placed':
    case 'authorized':
    case 'under_review':
    case 'partially_paid':
      return 'state-pending';
    case 'accepted':
    case 'preparing':
    case 'payment_confirmed':
      return 'state-processing';
    case 'shipped':
      return 'state-shipped';
    case 'delivered':
    case 'completed':
    case 'captured':
    case 'paid':
      return 'state-delivered';
    case 'cancelled':
    case 'rejected':
    case 'failed':
    case 'overdue':
      return 'state-cancelled';
    default:
      return 'state-default';
  }
}

/** Dialog title, button label, icon and success message of each provider-order action. */
export const ACTION_TEXT: Record<ProviderOrderAction | 'confirm_payment', { title: string; button: string; icon: string; done: string }> = {
  accept: { title: 'Aceptar pedido', button: 'Aceptar', icon: 'check_circle', done: 'Pedido aceptado.' },
  reject: { title: 'Rechazar pedido', button: 'Rechazar', icon: 'block', done: 'Pedido rechazado.' },
  prepare: { title: 'Marcar en preparación', button: 'En preparación', icon: 'inventory', done: 'Pedido en preparación.' },
  ship: { title: 'Registrar envío', button: 'Enviar', icon: 'local_shipping', done: 'Envío registrado.' },
  deliver: { title: 'Marcar como entregado', button: 'Entregado', icon: 'done_all', done: 'Pedido entregado.' },
  return: { title: 'Registrar devolución', button: 'Devolución', icon: 'assignment_return', done: 'Devolución registrada.' },
  cancel: { title: 'Cancelar pedido', button: 'Cancelar', icon: 'cancel', done: 'Pedido cancelado.' },
  confirm_payment: { title: 'Confirmar pago', button: 'Confirmar pago', icon: 'payments', done: 'Pago confirmado.' }
};
