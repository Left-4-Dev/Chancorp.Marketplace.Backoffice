import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { SubCategoryDto, SubCategoryRequest, TaxonStatusRequest } from '../models';
import { environment } from '../../../environments/environment';

/** Products API v2 `/api/subcategories`: plain arrays, rows archived instead of deleted. */
@Injectable({
  providedIn: 'root'
})
export class SubCategoryService {
  private readonly apiUrl = `${environment.apiUrl}/subcategories`;

  constructor(private http: HttpClient) {}

  /** Subcategories of every category, or of one when `categoryId` is given. `includeInactive` is honored for admins only. */
  getAll(options: { categoryId?: number; includeInactive?: boolean } = {}): Observable<SubCategoryDto[]> {
    let params = new HttpParams();
    if (options.categoryId) params = params.set('categoryId', options.categoryId);
    if (options.includeInactive) params = params.set('includeInactive', 'true');
    return this.http.get<SubCategoryDto[]>(this.apiUrl, { params });
  }

  getById(id: number): Observable<SubCategoryDto> {
    return this.http.get<SubCategoryDto>(`${this.apiUrl}/${id}`);
  }

  getByCategoryId(categoryId: number, includeInactive = false): Observable<SubCategoryDto[]> {
    return this.getAll({ categoryId, includeInactive });
  }

  create(subCategory: SubCategoryRequest): Observable<SubCategoryDto> {
    return this.http.post<SubCategoryDto>(this.apiUrl, subCategory);
  }

  update(id: number, subCategory: SubCategoryRequest): Observable<SubCategoryDto> {
    return this.http.put<SubCategoryDto>(`${this.apiUrl}/${id}`, subCategory);
  }

  /** Activates or deactivates (archives) the subcategory. */
  setStatus(id: number, isActive: boolean): Observable<SubCategoryDto> {
    const body: TaxonStatusRequest = { isActive };
    return this.http.patch<SubCategoryDto>(`${this.apiUrl}/${id}/status`, body);
  }

  /** DELETE archives the row (`isActive = false`, 204). */
  archive(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
