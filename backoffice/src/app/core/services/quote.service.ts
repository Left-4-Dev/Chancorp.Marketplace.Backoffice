import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AdminQuoteListQuery, Page, QuoteCardDto, QuoteDeclineRequest, QuoteListQuery, QuoteProposalRequest, QuoteViewDto } from '../models';
import { environment } from '../../../environments/environment';

/** Orders API v2 quotes, provider side: inbox, detail, proposals and decline. Lists are keyset pages. */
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

  /** Admin: quotes of every provider, newest first; filters by status, provider and client. */
  listAll(query: AdminQuoteListQuery = {}): Observable<Page<QuoteCardDto>> {
    let params = new HttpParams();
    if (query.status) params = params.set('status', query.status);
    if (query.providerId) params = params.set('providerId', String(query.providerId));
    if (query.clientId) params = params.set('clientId', String(query.clientId));
    if (query.after !== undefined && query.after !== null && query.after !== '') params = params.set('after', String(query.after));
    if (query.limit) params = params.set('limit', String(query.limit));
    return this.http.get<Page<QuoteCardDto>>(`${this.apiUrl}/quotes`, { params });
  }

  /** Its client, its provider and admins; 404 for anyone else. */
  getById(quoteId: number): Observable<QuoteViewDto> {
    return this.http.get<QuoteViewDto>(`${this.apiUrl}/quotes/${quoteId}`);
  }

  /**
   * Sends the first proposal or a new version (quote `requested` or `proposed`). Answers 201 with the quote;
   * the server computes taxes, totals and the installment schedule.
   */
  propose(quoteId: number, body: QuoteProposalRequest): Observable<QuoteViewDto> {
    return this.http.post<QuoteViewDto>(`${this.apiUrl}/quotes/${quoteId}/proposals`, body);
  }

  /** The provider declines the quote (`requested` or `proposed` -> `declined`); `reason` is optional, at most 300 characters. */
  decline(quoteId: number, body: QuoteDeclineRequest = {}): Observable<QuoteViewDto> {
    return this.http.post<QuoteViewDto>(`${this.apiUrl}/quotes/${quoteId}/decline`, body);
  }
}
