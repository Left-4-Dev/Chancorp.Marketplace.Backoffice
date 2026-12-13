/** Moderation status of a review (Orders API v2). */
export type ReviewModerationStatus = 'pending' | 'approved' | 'rejected';

/**
 * Item of `GET api/reviews` (admin) and `GET api/providers/me/reviews` (provider).
 * There is no "reported" flag: a report only notifies the admins and leaves the review unchanged.
 */
export interface ReviewCardDto {
  id: number;
  productId: number;
  productName: string;
  variantId: number | null;
  rating: number;
  title: string | null;
  body: string | null;
  /** Short public name of the client, e.g. "Ana D.". */
  authorName: string;
  moderationStatus: ReviewModerationStatus | string;
  createdAt: string;
  /** Null until the review is moderated or hidden by its author. */
  moderatedAt: string | null;
}

/** Status filter of the review lists: one status, `moderated` (approved or rejected) or '' for every status. */
export type ReviewStatusFilter = ReviewModerationStatus | 'moderated' | '';

/** Filters of the admin review list. `after` is the opaque `nextCursor` of the previous page. */
export interface ReviewListQuery {
  status?: ReviewStatusFilter;
  productId?: number | null;
  providerId?: number | null;
  after?: string | number | null;
  /** 1-100, the API default is 20. */
  limit?: number;
}

/** Filters of the provider's own review list (the provider comes from the token, never from the query). */
export interface ProviderReviewListQuery {
  status?: ReviewModerationStatus | '';
  productId?: number | null;
  after?: string | number | null;
  limit?: number;
}

/** Answer of `PATCH api/reviews/{id}/moderation`. */
export interface ReviewModerationResultDto {
  id: number;
  orderItemId: number;
  productId: number;
  variantId: number | null;
  rating: number;
  title: string | null;
  body: string | null;
  moderationStatus: ReviewModerationStatus | string;
  createdAt: string;
}
