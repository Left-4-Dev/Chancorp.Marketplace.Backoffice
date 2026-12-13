/** Item of GET `/api/providers/{providerId}/categories`. */
export interface ProviderCategoryDto {
  categoryId: number;
  name: string;
  slug: string;
  isPrimary: boolean;
}

/**
 * Body of PUT `/api/providers/{providerId}/categories` (admin): replaces the whole set.
 * Omitting `primaryCategoryId` leaves the provider without a primary category, so send
 * the current primary again whenever it stays in the set. It must be one of `categoryIds`.
 */
export interface SetProviderCategoriesRequest {
  categoryIds: number[];
  primaryCategoryId?: number | null;
}
