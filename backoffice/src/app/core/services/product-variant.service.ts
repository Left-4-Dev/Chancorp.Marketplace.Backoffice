import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  ProductVariantDto,
  StockAdjustmentDto,
  StockAdjustmentRequest,
  VariantInput,
  VariantStatus
} from '../models';
import { environment } from '../../../environments/environment';

/** Products API v2 `/api/products/{id}/variants`: variants are nested under their product. */
@Injectable({
  providedIn: 'root'
})
export class ProductVariantService {
  constructor(private http: HttpClient) {}

  /** Every variant with its cost price for the owner/admin (inactive ones included). */
  list(productId: number): Observable<ProductVariantDto[]> {
    return this.http.get<ProductVariantDto[]>(this.url(productId));
  }

  /** Variable products with options only (422 `simple_product_variant`, `product_has_no_options`); 409 for a repeated combination. */
  create(productId: number, input: VariantInput): Observable<ProductVariantDto> {
    return this.http.post<ProductVariantDto>(this.url(productId), input);
  }

  /** 1-100 variants, all or nothing; field errors are keyed `variants[i].field`. */
  bulkCreate(productId: number, variants: VariantInput[]): Observable<ProductVariantDto[]> {
    return this.http.post<ProductVariantDto[]>(`${this.url(productId)}/bulk`, { variants });
  }

  /** Prices, discount, attributes and sku. Stock and option values do not change here (400). */
  update(productId: number, variantId: number, input: VariantInput): Observable<ProductVariantDto> {
    return this.http.put<ProductVariantDto>(`${this.url(productId)}/${variantId}`, input);
  }

  /** 422 `default_variant_required` for the default variant of a simple product. */
  setStatus(productId: number, variantId: number, status: VariantStatus): Observable<ProductVariantDto> {
    return this.http.patch<ProductVariantDto>(`${this.url(productId)}/${variantId}/status`, { status });
  }

  /** DELETE deactivates the variant (204); orders reference variants, so they are never deleted. */
  deactivate(productId: number, variantId: number): Observable<void> {
    return this.http.delete<void>(`${this.url(productId)}/${variantId}`);
  }

  /**
   * The only way to change stock. `idempotencyKey` (at most 64 characters) is sent in the `Idempotency-Key`
   * header; the API does not enforce it yet, so never retry blindly: re-read the stock after an unclear failure.
   * 422 `insufficient_stock` when the stock would go below zero.
   */
  adjustStock(
    productId: number,
    variantId: number,
    request: StockAdjustmentRequest,
    idempotencyKey: string
  ): Observable<StockAdjustmentDto> {
    const headers = new HttpHeaders({ 'Idempotency-Key': idempotencyKey });
    return this.http.post<StockAdjustmentDto>(`${this.url(productId)}/${variantId}/stock-adjustments`, request, { headers });
  }

  private url(productId: number): string {
    return `${environment.apiUrl}/products/${productId}/variants`;
  }
}
