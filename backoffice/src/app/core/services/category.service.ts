import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CategoryDto, CategoryRequest, TaxonStatusRequest } from '../models';
import { environment } from '../../../environments/environment';

/** Products API v2 `/api/categories`: plain arrays, rows archived instead of deleted. */
@Injectable({
  providedIn: 'root'
})
export class CategoryService {
  private readonly apiUrl = `${environment.apiUrl}/categories`;

  constructor(private http: HttpClient) {}

  /** Categories ordered by name. `includeInactive` is honored for admins only. */
  getAll(includeInactive = false): Observable<CategoryDto[]> {
    let params = new HttpParams();
    if (includeInactive) params = params.set('includeInactive', 'true');
    return this.http.get<CategoryDto[]>(this.apiUrl, { params });
  }

  getById(id: number): Observable<CategoryDto> {
    return this.http.get<CategoryDto>(`${this.apiUrl}/${id}`);
  }

  create(category: CategoryRequest): Observable<CategoryDto> {
    return this.http.post<CategoryDto>(this.apiUrl, category);
  }

  update(id: number, category: CategoryRequest): Observable<CategoryDto> {
    return this.http.put<CategoryDto>(`${this.apiUrl}/${id}`, category);
  }

  /** Activates or deactivates (archives) the category. */
  setStatus(id: number, isActive: boolean): Observable<CategoryDto> {
    const body: TaxonStatusRequest = { isActive };
    return this.http.patch<CategoryDto>(`${this.apiUrl}/${id}/status`, body);
  }

  /** DELETE archives the row (`isActive = false`, 204). */
  archive(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
