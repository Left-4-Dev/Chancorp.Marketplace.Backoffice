import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  AdminInstallmentListQuery,
  InstallmentCardDto,
  InstallmentListQuery,
  InstallmentViewDto,
  Page,
  PaymentMethodDto,
  ReceiptDto,
  ReceiptFileUrlDto,
  ReceiptRejectRequest,
  RecordPaymentRequest
} from '../models';
import { environment } from '../../../environments/environment';

function setIf(params: HttpParams, name: string, value: string | number | null | undefined): HttpParams {
  return value === undefined || value === null || value === '' ? params : params.set(name, String(value));
}

/** Orders API v2 installments, receipts and recorded payments, provider and admin side. Lists are keyset pages. */
@Injectable({
  providedIn: 'root'
})
export class InstallmentService {
  /** `ordersApiUrl` already ends in `/api`. */
  private readonly apiUrl = environment.ordersApiUrl;

  constructor(private http: HttpClient) {}

  /** Provider: installments of its credit plans by due date; no status means the open ones. */
  listMine(query: InstallmentListQuery = {}): Observable<Page<InstallmentCardDto>> {
    let params = new HttpParams();
    params = setIf(params, 'status', query.status);
    params = setIf(params, 'after', query.after);
    params = setIf(params, 'limit', query.limit);
    return this.http.get<Page<InstallmentCardDto>>(`${this.apiUrl}/providers/me/installments`, { params });
  }

  /** Admin: installments of every provider by due date; no status means the open ones. */
  listAll(query: AdminInstallmentListQuery = {}): Observable<Page<InstallmentCardDto>> {
    let params = new HttpParams();
    params = setIf(params, 'status', query.status);
    params = setIf(params, 'providerId', query.providerId);
    params = setIf(params, 'after', query.after);
    params = setIf(params, 'limit', query.limit);
    return this.http.get<Page<InstallmentCardDto>>(`${this.apiUrl}/installments`, { params });
  }

  /** Client owner, provider owner and admin; 404 for anyone else. */
  getById(installmentId: number): Observable<InstallmentViewDto> {
    return this.http.get<InstallmentViewDto>(`${this.apiUrl}/installments/${installmentId}`);
  }

  listReceipts(installmentId: number): Observable<ReceiptDto[]> {
    return this.http.get<ReceiptDto[]>(`${this.apiUrl}/installments/${installmentId}/receipts`);
  }

  /**
   * Records a payment seen outside the system (provider owner or admin): answers 201 with an `accepted` receipt.
   * Send the same `idempotencyKey` when retrying the same submission: the API answers 200 with the first receipt and
   * applies nothing twice (409 `idempotency_key_conflict` when the amount, date or method differ).
   */
  recordPayment(installmentId: number, body: RecordPaymentRequest, idempotencyKey: string): Observable<ReceiptDto> {
    return this.http.post<ReceiptDto>(`${this.apiUrl}/installments/${installmentId}/payments`, body, {
      headers: new HttpHeaders({ 'Idempotency-Key': idempotencyKey })
    });
  }

  /** `submitted` -> `accepted` (provider owner or admin). */
  accept(receiptId: number): Observable<ReceiptDto> {
    return this.http.post<ReceiptDto>(`${this.apiUrl}/receipts/${receiptId}/accept`, {});
  }

  /** `submitted` -> `rejected`; `reason` is at most 300 characters. */
  reject(receiptId: number, body: ReceiptRejectRequest): Observable<ReceiptDto> {
    return this.http.post<ReceiptDto>(`${this.apiUrl}/receipts/${receiptId}/reject`, body);
  }

  /** Signed URL valid for a few minutes; open it in a new tab (the `file` route answers a 302 the browser cannot authorize). */
  getFileUrl(receiptId: number): Observable<ReceiptFileUrlDto> {
    return this.http.get<ReceiptFileUrlDto>(`${this.apiUrl}/receipts/${receiptId}/file-url`);
  }

  /** Attaches a JPG, PNG or PDF (at most 5 MB) to a receipt that has none (provider owner or admin); 409 `receipt_file_exists` otherwise. */
  attachFile(receiptId: number, file: File): Observable<ReceiptDto> {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<ReceiptDto>(`${this.apiUrl}/receipts/${receiptId}/file`, body);
  }

  /** Public list of the payment methods a payment can be recorded with (`provider_credit` is never listed). */
  listPaymentMethods(): Observable<PaymentMethodDto[]> {
    return this.http.get<PaymentMethodDto[]>(`${this.apiUrl}/payment-methods`);
  }
}
