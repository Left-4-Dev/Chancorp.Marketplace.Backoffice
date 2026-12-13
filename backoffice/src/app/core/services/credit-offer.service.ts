import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CreditOfferDto, CreditOfferInput } from '../models';
import { environment } from '../../../environments/environment';

/**
 * Orders API v2: the signed-in provider's credit offers (`providers/me/credit-offers`). Offers are never deleted,
 * only deactivated. Errors: 400 field errors in `errors`, 409 `unique_violation` (field `name`) for a repeated name,
 * 404 for an offer of another provider.
 */
@Injectable({
  providedIn: 'root'
})
export class CreditOfferService {
  /** `ordersApiUrl` already ends in `/api`. */
  private readonly baseUrl = `${environment.ordersApiUrl}/providers/me/credit-offers`;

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
}
