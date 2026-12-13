import { ProductStatus } from '../../../core/models';

/** Which Backoffice screen hosts the manager: an admin works on every provider's products, a provider on its own. */
export type ProductScope = 'admin' | 'provider';

export interface KeyValueEntry {
  key: string;
  value: string;
}

export const STATUS_LABELS: Record<ProductStatus, string> = {
  draft: 'Borrador',
  active: 'Publicado',
  paused: 'Pausado',
  archived: 'Archivado'
};

export interface StatusAction {
  status: ProductStatus;
  label: string;
  icon: string;
  danger?: boolean;
}

/**
 * Status changes the API accepts (PATCH `/api/products/{id}/status`).
 * A provider moves its products between draft, active, paused and archived (archived is final for it);
 * an admin can pause or archive any product and restore an archived one to draft.
 */
export function statusActions(scope: ProductScope, status: ProductStatus): StatusAction[] {
  const publish: StatusAction = { status: 'active', label: 'Publicar', icon: 'public' };
  const pause: StatusAction = { status: 'paused', label: 'Pausar', icon: 'pause_circle' };
  const draft: StatusAction = { status: 'draft', label: 'Pasar a borrador', icon: 'edit_note' };
  const archive: StatusAction = { status: 'archived', label: 'Archivar', icon: 'archive', danger: true };

  if (scope === 'admin') {
    if (status === 'archived') return [{ status: 'draft', label: 'Restaurar a borrador', icon: 'unarchive' }];
    return status === 'paused' ? [archive] : [pause, archive];
  }
  switch (status) {
    case 'draft': return [publish, archive];
    case 'active': return [pause, draft, archive];
    case 'paused': return [publish, draft, archive];
    default: return [];
  }
}

/** Text shown for an attribute value; objects are shown as JSON. */
export function displayValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

export function toEntries(attributes: Record<string, unknown> | null | undefined): KeyValueEntry[] {
  return Object.entries(attributes ?? {}).map(([key, value]) => ({ key, value: displayValue(value) }));
}

/**
 * Builds the `attributes` object of a request. An entry whose text did not change keeps its original value,
 * so saving does not turn numbers or nested values into strings.
 */
export function fromEntries(
  entries: KeyValueEntry[],
  original: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const entry of entries) {
    const key = entry.key.trim();
    if (!key) continue;
    const previous = original?.[key];
    result[key] = previous !== undefined && displayValue(previous) === entry.value ? previous : entry.value;
  }
  return result;
}

/** `discountRate` (0-1) as the percent (0-100) the forms edit. */
export function percentFromRate(rate: number | null | undefined): number {
  return Math.round((rate ?? 0) * 10000) / 100;
}

/** Number typed in a form field, or undefined when the field is empty. */
export function numberOrUndefined(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/** A UUID for the `Idempotency-Key` header (at most 64 characters). */
export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
