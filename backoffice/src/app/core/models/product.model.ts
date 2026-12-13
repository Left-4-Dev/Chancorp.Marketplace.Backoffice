/**
 * Products API v2 catalog contract (`/api/products`, `/api/providers/me/products`).
 * Ids are numbers, money is a decimal in `currencyCode`, discounts go in as a percent
 * (`discountPercent`, 0-100) and come out as a fraction (`discountRate`, 0-1).
 */

export type ProductStatus = 'draft' | 'active' | 'paused' | 'archived';
export type ProductType = 'simple' | 'variable';
export type VariantStatus = 'active' | 'inactive';
export type MediaType = 'image' | 'video';
export type StockAdjustmentReason = 'restock' | 'adjustment';

export interface BrandRefDto {
  id: number;
  name: string;
}

/** Slim listing card. The card carries no status, type, sku or stock; read the product for those. */
export interface ProductCardDto {
  id: number;
  slug: string;
  name: string;
  providerId: number;
  brand: BrandRefDto | null;
  /** Price of the cheapest active variant; null when the product has no active variant. */
  minPriceSale: number | null;
  currencyCode: string | null;
  /** Fraction (0-1) of the cheapest active variant. */
  discountRate: number | null;
  thumbnailUrl: string | null;
  ratingAvg: number;
  ratingCount: number;
  isNew: boolean;
  /** False for quote-only products (the storefront asks for a quote). */
  showPrice: boolean;
}

export interface TaxonRefDto {
  id: number;
  name: string;
  slug: string;
}

export interface CountryRefDto {
  id: number;
  iso2: string;
  name: string;
}

export interface ProductOptionValueDto {
  id: number;
  value: string;
}

export interface ProductOptionDto {
  id: number;
  name: string;
  values: ProductOptionValueDto[];
}

export interface ProductMediaDto {
  id: number;
  mediaType: MediaType;
  url: string;
  variantId: number | null;
  /** Gallery order. */
  position: number;
}

export interface ProductVariantDto {
  id: number;
  sku: string;
  /** One value id of each option of the product; empty for the default variant of a simple product. */
  optionValueIds: number[];
  priceSale: number | null;
  /** Fraction (0-1). */
  discountRate: number | null;
  currencyCode: string;
  stock: number;
  attributes: Record<string, unknown>;
  isDefault: boolean;
  status: VariantStatus;
  /** Cost price; only the owner and admins receive it. */
  priceCost?: number | null;
}

/** Product page, manage view (`GET /api/products/{id}?view=manage`): owner/admin only. */
export interface ProductDto {
  id: number;
  providerId: number;
  slug: string;
  name: string;
  description: string | null;
  productType: ProductType;
  status: ProductStatus;
  attributes: Record<string, unknown>;
  brand: BrandRefDto | null;
  speciality: TaxonRefDto | null;
  subcategory: TaxonRefDto | null;
  category: TaxonRefDto | null;
  countryOrigin: CountryRefDto | null;
  warrantyMonths: number | null;
  isNew: boolean;
  isUniqueOffer: boolean;
  showPrice: boolean;
  catalogPdfUrl: string | null;
  ratingAvg: number;
  ratingCount: number;
  options: ProductOptionDto[];
  variants: ProductVariantDto[];
  media: ProductMediaDto[];
}

/**
 * Body of POST (create) and PUT (replace) `/api/products`. PUT replaces every editable field, so an
 * omitted `catalogPdfUrl` clears the catalog PDF: send the current one back.
 * `brandId` picks a brand, `brandName` reuses or creates one by slug (never both).
 * Price fields only apply to simple products (they price the default variant);
 * `sku` and `stock` are accepted on create only.
 */
export interface ProductInput {
  /** Admin only, on create. A provider always creates for itself. */
  providerId?: number;
  /** Create only; the type never changes. */
  productType?: ProductType;
  name: string;
  slug?: string;
  description?: string;
  specialityId: number;
  brandId?: number;
  brandName?: string;
  countryOriginId?: number;
  attributes?: Record<string, unknown>;
  warrantyMonths?: number;
  isNew?: boolean;
  isUniqueOffer?: boolean;
  showPrice?: boolean;
  catalogPdfUrl?: string;
  priceSale?: number;
  priceCost?: number;
  /** 0-100. */
  discountPercent?: number;
  currencyCode?: string;
  sku?: string;
  stock?: number;
}

/** Query of the product listings (`GET /api/products`, `GET /api/providers/me/products`). */
export interface ProductListQuery {
  providerId?: number | null;
  specialityId?: number | null;
  subcategoryId?: number | null;
  categoryId?: number | null;
  brandId?: number | null;
  /** Name contains, at most 100 characters. */
  q?: string;
  /** Admins and `providers/me/products` only. */
  status?: ProductStatus | '';
  /** Opaque `nextCursor` of the previous page. */
  after?: string | number | null;
  /** 1-100, the API default is 20. */
  limit?: number;
}

/** One option of PUT `/api/products/{id}/options`: the values in display order. */
export interface OptionInput {
  name: string;
  values: string[];
}

/** Body of POST `/api/products/{id}/variants[/bulk]` and PUT `.../variants/{variantId}`. */
export interface VariantInput {
  /** One value id of each option. Create only: a variant's options never change. */
  optionValueIds?: number[];
  sku?: string;
  priceSale: number;
  priceCost?: number;
  /** 0-100. */
  discountPercent?: number;
  currencyCode?: string;
  attributes?: Record<string, unknown>;
  /** Create only: later changes go through stock adjustments. */
  stock?: number;
}

/** Body of POST `.../variants/{variantId}/stock-adjustments`. `restock` needs a positive delta. */
export interface StockAdjustmentRequest {
  /** Non-zero integer, at most +-1,000,000. */
  delta: number;
  reason: StockAdjustmentReason;
}

export interface StockAdjustmentDto {
  variantId: number;
  delta: number;
  reason: StockAdjustmentReason;
  /** Stock after the adjustment. */
  stock: number;
}

export interface CatalogPdfDto {
  catalogPdfUrl: string;
}

/** Limits of the media endpoints (`POST /media`, `PUT /catalog-pdf`). */
export const FILE_LIMITS = {
  IMAGE_ACCEPTED: '.jpg,.jpeg,.png,.webp',
  IMAGE_MAX_SIZE: 5 * 1024 * 1024,
  VIDEO_ACCEPTED: '.mp4,.webm',
  VIDEO_MAX_SIZE: 50 * 1024 * 1024,
  CATALOG_ACCEPTED: '.pdf',
  CATALOG_MAX_SIZE: 10 * 1024 * 1024
};
