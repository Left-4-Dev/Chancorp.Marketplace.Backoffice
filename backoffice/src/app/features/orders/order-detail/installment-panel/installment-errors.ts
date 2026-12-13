import { HttpErrorResponse } from '@angular/common/http';
import { getErrorCode, getErrorMessage, getErrorStatus } from '../../../../core/utils/http-error';

/** Spanish messages of the installment, receipt and recorded-payment rules of the Orders API. */
const MESSAGES: Record<string, string> = {
  installment_not_payable: 'Esta cuota ya no admite pagos.',
  payment_method_not_available: 'El método de pago elegido no está disponible para cuotas.',
  receipt_not_submitted: 'Este comprobante ya fue revisado.',
  receipt_not_reviewable: 'Este comprobante ya no se puede revisar.',
  idempotency_key_conflict: 'Ya se registró un pago con otros datos desde este formulario. Revisa la lista de pagos e inténtalo de nuevo.',
  receipt_file_exists: 'Este comprobante ya tiene un archivo adjunto.'
};

/** `balance` extension member of an `amount_exceeds_balance` error, when the API sent it. */
function balanceOf(error: unknown): number | null {
  if (error instanceof HttpErrorResponse && error.error && typeof error.error === 'object') {
    const balance = Number((error.error as { balance?: unknown }).balance);
    return Number.isFinite(balance) ? balance : null;
  }
  return null;
}

/** User-facing message of a failed installment or receipt call. */
export function installmentErrorMessage(error: unknown, fallback: string): string {
  const code = getErrorCode(error);

  if (code === 'amount_exceeds_balance') {
    const balance = balanceOf(error);
    return balance === null
      ? 'El monto supera el saldo pendiente de la cuota.'
      : `El monto supera el saldo pendiente de la cuota (saldo: ${balance.toFixed(2)}).`;
  }
  if (code && MESSAGES[code]) return MESSAGES[code];

  const status = getErrorStatus(error);
  if (status === 502) return 'No se pudo guardar el archivo en el almacenamiento. Inténtalo de nuevo.';
  if (status === 503) return 'El almacenamiento de comprobantes no está disponible por ahora. Inténtalo más tarde.';
  if (status === 413) return 'El archivo es demasiado grande (máximo 5 MB).';

  return getErrorMessage(error, fallback);
}
