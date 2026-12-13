/** Row of `/api/subcategories`; `categoryId` is the parent category. */
export interface SubCategoryDto {
  id: number;
  categoryId: number;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
}

/** Body of POST and PUT `/api/subcategories`. The parent must exist and be active (422 `parent_not_found`). */
export interface SubCategoryRequest {
  categoryId: number;
  name: string;
  slug?: string;
  description?: string;
}
