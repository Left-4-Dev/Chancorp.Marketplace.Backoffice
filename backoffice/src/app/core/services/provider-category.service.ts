import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ProviderCategoryDto, SetProviderCategoriesRequest } from '../models';
import { environment } from '../../../environments/environment';

/** Products API v2 `/api/providers/{providerId}/categories`. */
@Injectable({
  providedIn: 'root'
})
export class ProviderCategoryService {
  constructor(private http: HttpClient) {}

  /** Categories of a provider (the provider itself or an admin). */
  getCategoriesByProvider(providerId: number): Observable<ProviderCategoryDto[]> {
    return this.http.get<ProviderCategoryDto[]>(this.url(providerId));
  }

  /**
   * Replaces the provider's whole category set in one transaction (admin only) and returns the new set.
   * 422 `category_not_available` for an unknown or archived category, 400 when the primary is not in the set.
   */
  setCategories(providerId: number, request: SetProviderCategoriesRequest): Observable<ProviderCategoryDto[]> {
    return this.http.put<ProviderCategoryDto[]>(this.url(providerId), request);
  }

  private url(providerId: number): string {
    return `${environment.apiUrl}/providers/${providerId}/categories`;
  }
}
