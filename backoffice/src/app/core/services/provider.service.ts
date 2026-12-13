import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  CreateProviderRequest,
  Page,
  ProviderDto,
  ProviderInput,
  ProviderListItemDto,
  ProviderListQuery,
  ProviderStatusChange,
  ProviderStatusRequest
} from '../models';
import { environment } from '../../../environments/environment';

/** Users API v2 `/api/providers`. */
@Injectable({
  providedIn: 'root'
})
export class ProviderService {
  private readonly apiUrl = `${environment.usersApiUrl}/providers`;

  constructor(private http: HttpClient) {}

  /**
   * Keyset page of providers. An admin sees every status (or filters with `status`);
   * anyone else only gets approved providers.
   */
  list(query: ProviderListQuery = {}): Observable<Page<ProviderListItemDto>> {
    let params = new HttpParams();
    if (query.status) params = params.set('status', query.status);
    if (query.after !== undefined && query.after !== null) params = params.set('after', String(query.after));
    if (query.limit) params = params.set('limit', query.limit);
    return this.http.get<Page<ProviderListItemDto>>(this.apiUrl, { params });
  }

  /** Full provider; the caller must be an admin or the owner (anyone else gets the listing card). */
  getById(id: number): Observable<ProviderDto> {
    return this.http.get<ProviderDto>(`${this.apiUrl}/${id}`);
  }

  /** Caller's own provider profile (provider role). */
  getMine(): Observable<ProviderDto> {
    return this.http.get<ProviderDto>(`${this.apiUrl}/me`);
  }

  /**
   * Admin: creates the account (reusing or creating the Clerk user by email) and the provider, already `approved`.
   * 409 `admin_role_exclusive` / `unique_violation`, 422 `country_not_operating`, 502 when Clerk fails.
   */
  create(provider: CreateProviderRequest): Observable<ProviderDto> {
    return this.http.post<ProviderDto>(this.apiUrl, provider);
  }

  /** Admin (or the owner): replaces every field. The account email is not editable here. */
  update(id: number, provider: ProviderInput): Observable<ProviderDto> {
    return this.http.put<ProviderDto>(`${this.apiUrl}/${id}`, provider);
  }

  /** Provider role: replaces every field of the caller's own profile. */
  updateMine(provider: ProviderInput): Observable<ProviderDto> {
    return this.http.put<ProviderDto>(`${this.apiUrl}/me`, provider);
  }

  /** Admin: approve or suspend a provider. */
  setStatus(id: number, status: ProviderStatusChange): Observable<ProviderDto> {
    const body: ProviderStatusRequest = { status };
    return this.http.patch<ProviderDto>(`${this.apiUrl}/${id}/status`, body);
  }
}
