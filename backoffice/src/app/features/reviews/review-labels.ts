import { ReviewModerationStatus } from '../../core/models';

/** Spanish labels of the review moderation statuses. Unknown values fall back to the raw code. */
export const REVIEW_STATUS_LABELS: Record<ReviewModerationStatus, string> = {
  pending: 'Pendiente',
  approved: 'Aprobada',
  rejected: 'Rechazada'
};

export const REVIEW_STATUS_OPTIONS: { value: ReviewModerationStatus; label: string }[] = (
  Object.keys(REVIEW_STATUS_LABELS) as ReviewModerationStatus[]
).map(value => ({ value, label: REVIEW_STATUS_LABELS[value] }));

/** Status choices of the "Comentarios" list: only reviews already moderated (pending ones live in the queue). */
export const MODERATED_STATUS_OPTIONS: { value: 'moderated' | 'approved' | 'rejected'; label: string }[] = [
  { value: 'moderated', label: 'Todas (aprobadas y rechazadas)' },
  { value: 'approved', label: REVIEW_STATUS_LABELS.approved },
  { value: 'rejected', label: REVIEW_STATUS_LABELS.rejected }
];

export function reviewStatusLabel(status: string): string {
  return (REVIEW_STATUS_LABELS as Record<string, string>)[status] ?? status;
}

/** CSS modifier of a moderation badge (`badge-*`). */
export function reviewStatusClass(status: string): string {
  switch (status) {
    case 'approved': return 'badge-approved';
    case 'rejected': return 'badge-denied';
    case 'pending': return 'badge-pending';
    default: return 'badge-default';
  }
}

/** The report reason is required and at most 500 characters (POST api/reviews/{id}/report). */
export const REPORT_REASON_MAX_LENGTH = 500;

/** Star positions rendered for a 1-5 rating. */
export const RATING_STARS: readonly number[] = [1, 2, 3, 4, 5];
