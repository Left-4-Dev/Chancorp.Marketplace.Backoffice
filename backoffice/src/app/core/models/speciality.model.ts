/** Row of `/api/specialities`; `subcategoryId` is the parent subcategory. */
export interface SpecialityDto {
  id: number;
  subcategoryId: number;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
}

/** Body of POST and PUT `/api/specialities`. The parent must exist and be active (422 `parent_not_found`). */
export interface SpecialityRequest {
  subcategoryId: number;
  name: string;
  slug?: string;
  description?: string;
}
