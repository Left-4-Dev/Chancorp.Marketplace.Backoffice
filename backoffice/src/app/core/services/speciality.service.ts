import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { Page, SpecialityDto, SpecialityRequest, TaxonStatusRequest } from '../models';
import { environment } from '../../../environments/environment';

export interface SpecialityListQuery {
  subcategoryId?: number | null;
  /** Honored for admins only. */
  includeInactive?: boolean;
  /** Cursor of the previous page (`nextCursor`). */
  after?: string | number | null;
  /** 1-100, the API default is 20. */
  limit?: number;
}

/** Products API v2 `/api/specialities`: keyset paged (`after` / `limit`), no total count. */
@Injectable({
  providedIn: 'root'
})
export class SpecialityService {
  private readonly apiUrl = `${environment.apiUrl}/specialities`;

  constructor(private http: HttpClient) {}

  list(query: SpecialityListQuery = {}): Observable<Page<SpecialityDto>> {
    let params = new HttpParams();
    if (query.subcategoryId) params = params.set('subcategoryId', query.subcategoryId);
    if (query.includeInactive) params = params.set('includeInactive', 'true');
    if (query.after !== undefined && query.after !== null) params = params.set('after', String(query.after));
    if (query.limit) params = params.set('limit', query.limit);
    return this.http.get<Page<SpecialityDto>>(this.apiUrl, { params });
  }

  /**
   * Active specialities of one subcategory for filter dropdowns: the first page of up to 100
   * (the API maximum), without following the cursor.
   */
  getBySubCategoryId(subCategoryId: number): Observable<SpecialityDto[]> {
    return this.list({ subcategoryId: subCategoryId, limit: 100 }).pipe(map(page => page.items));
  }

  getById(id: number): Observable<SpecialityDto> {
    return this.http.get<SpecialityDto>(`${this.apiUrl}/${id}`);
  }

  create(speciality: SpecialityRequest): Observable<SpecialityDto> {
    return this.http.post<SpecialityDto>(this.apiUrl, speciality);
  }

  update(id: number, speciality: SpecialityRequest): Observable<SpecialityDto> {
    return this.http.put<SpecialityDto>(`${this.apiUrl}/${id}`, speciality);
  }

  /** Activates or deactivates (archives) the speciality. */
  setStatus(id: number, isActive: boolean): Observable<SpecialityDto> {
    const body: TaxonStatusRequest = { isActive };
    return this.http.patch<SpecialityDto>(`${this.apiUrl}/${id}/status`, body);
  }

  /** DELETE archives the row (`isActive = false`, 204). */
  archive(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
