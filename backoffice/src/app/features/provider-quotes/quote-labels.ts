import { QuotePaymentType, QuoteStatus } from '../../core/models';
import { getErrorCode, getErrorMessage, getProblemDetails } from '../../core/utils/http-error';

/** Spanish labels of the quote statuses. Unknown values fall back to the raw code. */
export const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  requested: 'Por responder',
  proposed: 'Propuesta enviada',
  accepted: 'Aceptada',
  rejected: 'Rechazada por el cliente',
  declined: 'Declinada',
  cancelled: 'Cancelada por el cliente',
  expired: 'Vencida'
};

export const QUOTE_STATUS_OPTIONS: { value: QuoteStatus; label: string }[] = (
  Object.keys(QUOTE_STATUS_LABELS) as QuoteStatus[]
).map(value => ({ value, label: QUOTE_STATUS_LABELS[value] }));

export const QUOTE_PAYMENT_LABELS: Record<QuotePaymentType, string> = {
  cash: 'Al contado',
  credit: 'En cuotas'
};

/** Statuses in which the provider may send a (new version of the) proposal or decline. */
export function canAnswer(status: string): boolean {
  return status === 'requested' || status === 'proposed';
}

/** CSS modifier of a status badge (`state-*`). */
export function quoteStatusClass(status: string): string {
  switch (status) {
    case 'requested':
      return 'state-pending';
    case 'proposed':
      return 'state-processing';
    case 'accepted':
      return 'state-delivered';
    case 'rejected':
    case 'declined':
    case 'cancelled':
      return 'state-cancelled';
    default:
      return 'state-default';
  }
}

/** Spanish message of each business rule the quote endpoints report in the ProblemDetails `code`. */
const QUOTE_ERROR_MESSAGES: Record<string, string> = {
  quote_status_change_not_allowed: 'La cotización ya no admite este cambio porque su estado cambió. Se recargó con su estado actual.',
  proposal_items_mismatch: 'Debes poner precio a todos los productos de la cotización, una sola vez cada uno.',
  provider_country_not_operating: 'El país de tu empresa no está habilitado para operar, no se puede calcular el IGV. Contacta al administrador.',
  credit_amount_too_small: 'El total es muy bajo para dividirlo en esa cantidad de cuotas. Reduce las cuotas o sube los precios.',
  proposal_total_too_large: 'El total de la propuesta supera el máximo permitido. Revisa los precios y el envío.'
};

/** Spanish message of each field the API names in a 400 `errors` object. */
const QUOTE_FIELD_MESSAGES: Record<string, string> = {
  items: 'Revisa los precios de los productos.',
  shippingTotal: 'El costo de envío no es válido.',
  validUntil: 'La fecha de validez debe ser hoy o posterior (hora de Lima).',
  paymentType: 'La forma de pago no es válida.',
  installmentsCount: 'La cantidad de cuotas debe estar entre 2 y 36.',
  frequency: 'La frecuencia de las cuotas no es válida.',
  interestRatePercent: 'El interés debe estar entre 0 y 100 por periodo.',
  firstDueDate: 'La fecha de la primera cuota debe ser posterior a hoy y no anterior a la fecha de validez.',
  message: 'El mensaje no puede superar los 1000 caracteres.',
  reason: 'El motivo no puede superar los 300 caracteres.'
};

/** Message for the user of a failed quote call: known rule codes first, then known invalid fields, then the generic one. */
export function quoteErrorMessage(error: unknown, fallback: string): string {
  const code = getErrorCode(error);
  if (code && QUOTE_ERROR_MESSAGES[code]) return QUOTE_ERROR_MESSAGES[code];

  const errors = getProblemDetails(error)?.errors;
  if (errors && typeof errors === 'object') {
    for (const key of Object.keys(errors)) {
      const field = key.replace(/\[\d+\].*$/, '').replace(/^./, c => c.toLowerCase());
      if (QUOTE_FIELD_MESSAGES[field]) return QUOTE_FIELD_MESSAGES[field];
    }
  }
  return getErrorMessage(error, fallback);
}
