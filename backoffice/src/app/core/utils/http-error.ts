import { HttpErrorResponse } from '@angular/common/http';
import { ProblemDetails } from '../models/problem-details.model';

const DEFAULT_MESSAGE = 'Ocurrió un error inesperado. Inténtalo de nuevo.';

/** Returns the ProblemDetails body of an HTTP error, or null when the body is not a JSON object. */
export function getProblemDetails(error: unknown): ProblemDetails | null {
  if (error instanceof HttpErrorResponse && error.error && typeof error.error === 'object') {
    return error.error as ProblemDetails;
  }
  return null;
}

/** Rule name (`code`) reported by the API, e.g. `account_link_conflict`. */
export function getErrorCode(error: unknown): string | null {
  return getProblemDetails(error)?.code ?? null;
}

/** HTTP status of an error, or null when it is not an HttpErrorResponse. */
export function getErrorStatus(error: unknown): number | null {
  return error instanceof HttpErrorResponse ? error.status : null;
}

function firstValidationMessage(errors: ProblemDetails['errors']): string | null {
  if (!errors || typeof errors !== 'object') return null;
  for (const value of Object.values(errors)) {
    const message = Array.isArray(value) ? value[0] : value;
    if (typeof message === 'string' && message.trim()) return message.trim();
  }
  return null;
}

function messageForStatus(status: number): string | null {
  if (status === 0) return 'No se pudo conectar con el servidor. Verifica tu conexión e inténtalo de nuevo.';
  if (status === 400) return 'Los datos enviados no son válidos.';
  if (status === 401) return 'Tu sesión ha expirado. Inicia sesión nuevamente.';
  if (status === 403) return 'No tienes permisos para realizar esta acción.';
  if (status === 404) return 'No se encontró el recurso solicitado.';
  if (status === 409) return 'La operación entra en conflicto con el estado actual de los datos.';
  if (status === 422) return 'Los datos enviados no cumplen las reglas del sistema.';
  if (status >= 500) return 'Error del servidor. Inténtalo de nuevo en unos minutos.';
  return null;
}

/**
 * Turns an HTTP error into a message for the user.
 * Order: ProblemDetails `detail`, then the first entry of `errors`, then a generic
 * message for the status (0/network, 400, 401, 403, 404, 409, 422, 5xx), then `fallback`.
 */
export function getErrorMessage(error: unknown, fallback?: string): string {
  const problem = getProblemDetails(error);

  const detail = typeof problem?.detail === 'string' ? problem.detail.trim() : '';
  if (detail) return detail;

  const validation = firstValidationMessage(problem?.errors);
  if (validation) return validation;

  const status = getErrorStatus(error);
  if (status !== null) {
    const byStatus = messageForStatus(status);
    if (byStatus) return byStatus;
  }

  return fallback ?? DEFAULT_MESSAGE;
}
