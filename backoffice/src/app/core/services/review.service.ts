import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  Page,
  ProviderReviewListQuery,
  ReviewCardDto,
  ReviewListQuery,
  ReviewModerationResultDto
} from '../models';
import { environment } from '../../../environments/environment';

function setIf(params: HttpParams, name: string, value: string | number | null | undefined): HttpParams {
  return value === undefined || value === null || value === '' ? params : params.set(name, String(value));
}

/** Orders API v2 reviews: moderation queue (admin), own-product reviews and reports (provider). Lists are keyset pages. */
@Injectable({
  providedIn: 'root'
})
export class ReviewService {
  /** `ordersApiUrl` already ends in `/api`. */
  private readonly apiUrl = environment.ordersApiUrl;

  constructor(private http: HttpClient) {}

  /** Admin: reviews of any moderation status (or the one in `status`), newest first. */
  list(query: ReviewListQuery = {}): Observable<Page<ReviewCardDto>> {
    let params = new HttpParams();
    params = setIf(params, 'status', query.status);
    params = setIf(params, 'productId', query.productId);
    params = setIf(params, 'providerId', query.providerId);
    params = setIf(params, 'after', query.after);
    params = setIf(params, 'limit', query.limit);
    return this.http.get<Page<ReviewCardDto>>(`${this.apiUrl}/reviews`, { params });
  }

  /** Provider: reviews of the caller's own products only, newest first. */
  listMine(query: ProviderReviewListQuery = {}): Observable<Page<ReviewCardDto>> {
    let params = new HttpParams();
    params = setIf(params, 'status', query.status);
    params = setIf(params, 'productId', query.productId);
    params = setIf(params, 'after', query.after);
    params = setIf(params, 'limit', query.limit);
    return this.http.get<Page<ReviewCardDto>>(`${this.apiUrl}/providers/me/reviews`, { params });
  }

  /** Admin: approves or rejects (hides) a review. 404 when it does not exist. */
  moderate(id: number, status: 'approved' | 'rejected'): Observable<ReviewModerationResultDto> {
    return this.http.patch<ReviewModerationResultDto>(`${this.apiUrl}/reviews/${id}/moderation`, { status });
  }

  /**
   * Provider of the product: asks the admins to check a review (204). The review does not change.
   * 400 when the reason is empty or longer than 500 characters, 404 when the review is not of the caller's products.
   */
  report(id: number, reason: string): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/reviews/${id}/report`, { reason });
  }
}
