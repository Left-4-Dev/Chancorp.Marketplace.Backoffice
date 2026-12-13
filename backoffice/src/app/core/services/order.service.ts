import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  OrderCardDto,
  OrderDetailDto,
  OrderListQuery,
  Page,
  PaymentConfirmRequest,
  ProviderOrderAction,
  ProviderOrderCardDto,
  ProviderOrderListQuery,
  ShipRequest,
  TransitionRequest
} from '../models';
import { environment } from '../../../environments/environment';

/** Offset of Lima (no daylight saving) in hours. The Orders API reads `from` / `to` as Lima calendar dates. */
const LIMA_UTC_OFFSET_HOURS = -5;

/** Today's date in Lima as `yyyy-MM-dd`, the format of the `from` / `to` filters. */
export function limaToday(now: Date = new Date()): string {
  return new Date(now.getTime() + LIMA_UTC_OFFSET_HOURS * 3_600_000).toISOString().slice(0, 10);
}

function setIf(params: HttpParams, name: string, value: string | number | null | undefined): HttpParams {
  return value === undefined || value === null || value === '' ? params : params.set(name, String(value));
}

/** Orders API v2: order lists, order detail and provider-order status changes. Lists are keyset pages. */
@Injectable({
  providedIn: 'root'
})
export class OrderService {
  /** `ordersApiUrl` already ends in `/api`. */
  private readonly apiUrl = environment.ordersApiUrl;

  constructor(private http: HttpClient) {}

  /** Admin: every order, newest first, filtered by status, client, provider and creation dates. */
  list(query: OrderListQuery = {}): Observable<Page<OrderCardDto>> {
    let params = new HttpParams();
    params = setIf(params, 'status', query.status);
    params = setIf(params, 'clientId', query.clientId);
    params = setIf(params, 'providerId', query.providerId);
    params = setIf(params, 'from', query.from);
    params = setIf(params, 'to', query.to);
    params = setIf(params, 'after', query.after);
    params = setIf(params, 'limit', query.limit);
    return this.http.get<Page<OrderCardDto>>(`${this.apiUrl}/orders`, { params });
  }

  /** Provider: the caller's own provider orders, newest first. */
  listMine(query: ProviderOrderListQuery = {}): Observable<Page<ProviderOrderCardDto>> {
    let params = new HttpParams();
    params = setIf(params, 'status', query.status);
    params = setIf(params, 'from', query.from);
    params = setIf(params, 'to', query.to);
    params = setIf(params, 'after', query.after);
    params = setIf(params, 'limit', query.limit);
    return this.http.get<Page<ProviderOrderCardDto>>(`${this.apiUrl}/providers/me/orders`, { params });
  }

  /** Admin: the whole order. Provider: only its own provider order, with that part's totals. 404 for anyone else. */
  getById(orderId: number): Observable<OrderDetailDto> {
    return this.http.get<OrderDetailDto>(`${this.apiUrl}/orders/${orderId}`);
  }

  /**
   * Accept, reject, prepare, deliver, return or cancel a provider order (provider owner or admin).
   * `reason` (at most 300 characters) is optional. Answers the order detail scoped to the caller.
   */
  transition(
    providerOrderId: number,
    action: Exclude<ProviderOrderAction, 'ship'>,
    body: TransitionRequest = {}
  ): Observable<OrderDetailDto> {
    return this.http.post<OrderDetailDto>(`${this.apiUrl}/provider-orders/${providerOrderId}/${action}`, body);
  }

  /** `preparing` -> `shipped`; `carrier` is required. */
  ship(providerOrderId: number, body: ShipRequest): Observable<OrderDetailDto> {
    return this.http.post<OrderDetailDto>(`${this.apiUrl}/provider-orders/${providerOrderId}/ship`, body);
  }

  /** The provider received the payment of its part: the payment becomes `captured`. */
  confirmPayment(providerOrderId: number, body: PaymentConfirmRequest = {}): Observable<OrderDetailDto> {
    return this.http.post<OrderDetailDto>(`${this.apiUrl}/provider-orders/${providerOrderId}/payment/confirm`, body);
  }
}
