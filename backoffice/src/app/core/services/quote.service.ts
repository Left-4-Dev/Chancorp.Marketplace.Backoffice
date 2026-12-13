import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Page, QuoteCardDto, QuoteListQuery, QuoteViewDto } from '../models';
import { environment } from '../../../environments/environment';

/** Orders API v2 quotes, provider side: inbox and detail. Lists are keyset pages. */
@Injectable({
  providedIn: 'root'
})
export class QuoteService {
  /** `ordersApiUrl` already ends in `/api`. */
  private readonly apiUrl = environment.ordersApiUrl;

  constructor(private http: HttpClient) {}

  /** Provider: quotes asked to the caller, newest first. */
  listMine(query: QuoteListQuery = {}): Observable<Page<QuoteCardDto>> {
    let params = new HttpParams();
    if (query.status) params = params.set('status', query.status);
    if (query.after !== undefined && query.after !== null && query.after !== '') params = params.set('after', String(query.after));
    if (query.limit) params = params.set('limit', String(query.limit));
    return this.http.get<Page<QuoteCardDto>>(`${this.apiUrl}/providers/me/quotes`, { params });
  }

  /** Its client, its provider and admins; 404 for anyone else. */
  getById(quoteId: number): Observable<QuoteViewDto> {
    return this.http.get<QuoteViewDto>(`${this.apiUrl}/quotes/${quoteId}`);
  }
}
