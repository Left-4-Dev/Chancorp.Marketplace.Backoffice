import { NotificationDto } from '../../core/models';

/** Spanish titles of the notification types a provider or an admin receives. Unknown types keep the API title. */
export const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  quote_requested: 'Nueva solicitud de cotización',
  quote_rejected: 'Cotización rechazada',
  quote_cancelled: 'Cotización cancelada',
  quote_accepted: 'Cotización aceptada',
  quote_expired: 'Cotización vencida',
  receipt_submitted: 'Comprobante de pago enviado',
  installment_due_soon: 'Cuota próxima a vencer',
  installment_due_today: 'Cuota con vencimiento hoy',
  installment_overdue: 'Cuota vencida',
  review_reported: 'Reseña reportada'
};

/** Material icon of each notification family. */
export function notificationIcon(type: string): string {
  if (type.startsWith('quote_')) return 'request_quote';
  if (type.startsWith('installment_')) return 'event';
  if (type.startsWith('receipt_')) return 'receipt_long';
  if (type === 'review_reported') return 'flag';
  return 'notifications';
}

export function notificationTitle(notification: NotificationDto): string {
  return NOTIFICATION_TYPE_LABELS[notification.type] ?? notification.title;
}

/**
 * Router commands of the screen a notification points to, or null when there is none.
 * Quotes open the provider quote detail; reported reviews open the admin review list.
 * Installment and receipt notifications open `/provider/installments?installment={id}`; that link carries a query
 * param, so `NotificationsComponent.link` builds it and falls back to this function for the other types.
 */
export function notificationLink(notification: NotificationDto): string[] | null {
  if (notification.type.startsWith('quote_') && notification.entityId !== null && notification.entityId !== undefined) {
    return ['/provider/quotes', String(notification.entityId)];
  }
  if (notification.type === 'review_reported') {
    return ['/reviews'];
  }
  return null;
}
