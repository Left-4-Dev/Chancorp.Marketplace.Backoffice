/**
 * Category tree row of the Products API v2 (`/api/categories`).
 * Categories, subcategories and specialities share this shape; rows are archived
 * (`isActive = false`), never deleted.
 */
export interface CategoryDto {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
}

/**
 * Body of POST and PUT `/api/categories`. Without `slug` the server derives it from
 * the name on create and keeps the current one on update.
 */
export interface CategoryRequest {
  name: string;
  slug?: string;
  description?: string;
}

/** Body of PATCH `/api/{categories|subcategories|specialities}/{id}/status`. */
export interface TaxonStatusRequest {
  isActive: boolean;
}
