/** In-app notification of the caller (Orders API `GET api/notifications/mine`). `readAt` is null while unread. */
export interface NotificationDto {
  id: number;
  /** Machine code, e.g. `quote_requested`. `title` and `body` come from the API in English. */
  type: string;
  title: string;
  body: string | null;
  /** Kind of the linked entity (`quote`, `installment`, ...), when there is one. */
  entityType: string | null;
  /** Id of the linked entity as the API sends it. */
  entityId: string | number | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListQuery {
  unreadOnly?: boolean;
  after?: string | number | null;
  limit?: number;
}

export interface UnreadCountDto {
  count: number;
}

export interface ReadAllResultDto {
  updated: number;
}
