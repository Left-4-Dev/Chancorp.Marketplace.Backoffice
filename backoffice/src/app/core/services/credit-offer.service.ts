import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CreditOfferDto, CreditOfferInput } from '../models';
import { environment } from '../../../environments/environment';

/**
 * Orders API v2: the signed-in provider's credit offers (`providers/me/credit-offers`). Offers are never deleted,
 * only deactivated. Errors: 400 field errors in `errors`, 409 `unique_violation` (field `name`) for a repeated name,
 * 404 for an offer of another provider.
 *
 * The admin variants (`*ForProvider`) use `providers/{providerId}/credit-offers` with the same request and view
 * shapes and the same errors.
 */
@Injectable({
  providedIn: 'root'
})
export class CreditOfferService {
  /** `ordersApiUrl` already ends in `/api`. */
  private readonly providersUrl = `${environment.ordersApiUrl}/providers`;
  private readonly baseUrl = `${this.providersUrl}/me/credit-offers`;

  constructor(private http: HttpClient) {}

  /** Every offer of the caller, active and inactive (not paged). */
  listMine(): Observable<CreditOfferDto[]> {
    return this.http.get<CreditOfferDto[]>(this.baseUrl);
  }

  create(input: CreditOfferInput): Observable<CreditOfferDto> {
    return this.http.post<CreditOfferDto>(this.baseUrl, input);
  }

  update(offerId: number, input: CreditOfferInput): Observable<CreditOfferDto> {
    return this.http.put<CreditOfferDto>(`${this.baseUrl}/${offerId}`, input);
  }

  setStatus(offerId: number, isActive: boolean): Observable<CreditOfferDto> {
    return this.http.patch<CreditOfferDto>(`${this.baseUrl}/${offerId}/status`, { isActive });
  }

  // ======== Admin: offers of any provider ========

  /** Admin only: every offer of the provider, active and inactive (the public route lists active offers only). */
  listForProvider(providerId: number): Observable<CreditOfferDto[]> {
    return this.http.get<CreditOfferDto[]>(this.providerUrl(providerId), { params: { includeInactive: 'true' } });
  }

  createForProvider(providerId: number, input: CreditOfferInput): Observable<CreditOfferDto> {
    return this.http.post<CreditOfferDto>(this.providerUrl(providerId), input);
  }

  updateForProvider(providerId: number, offerId: number, input: CreditOfferInput): Observable<CreditOfferDto> {
    return this.http.put<CreditOfferDto>(`${this.providerUrl(providerId)}/${offerId}`, input);
  }

  setStatusForProvider(providerId: number, offerId: number, isActive: boolean): Observable<CreditOfferDto> {
    return this.http.patch<CreditOfferDto>(`${this.providerUrl(providerId)}/${offerId}/status`, { isActive });
  }

  private providerUrl(providerId: number): string {
    return `${this.providersUrl}/${providerId}/credit-offers`;
  }
}
