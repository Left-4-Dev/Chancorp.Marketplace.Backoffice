import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import {
  CatalogPdfDto,
  CountryDto,
  OptionInput,
  Page,
  ProductCardDto,
  ProductDto,
  ProductInput,
  ProductListQuery,
  ProductMediaDto,
  ProductOptionDto,
  ProductStatus
} from '../models';
import { environment } from '../../../environments/environment';

/** Products API v2 `/api/products`: JSON writes, keyset paged listings, media as one multipart file per request. */
@Injectable({
  providedIn: 'root'
})
export class ProductService {
  private readonly apiUrl = `${environment.apiUrl}/products`;
  private originCountries$?: Observable<CountryDto[]>;

  constructor(private http: HttpClient) {}

  /** Admin listing (any provider, any status via `status`). Newest first, opaque string cursor. */
  list(query: ProductListQuery = {}): Observable<Page<ProductCardDto>> {
    return this.http.get<Page<ProductCardDto>>(this.apiUrl, { params: this.toParams(query) });
  }

  /** The calling provider's own products in any status (`status` optional). */
  listMine(query: ProductListQuery = {}): Observable<Page<ProductCardDto>> {
    return this.http.get<Page<ProductCardDto>>(`${environment.apiUrl}/providers/me/products`, {
      params: this.toParams(query)
    });
  }

  /** Owner/admin product page: cost prices, inactive variants, options and media. */
  getManage(id: number): Observable<ProductDto> {
    const params = new HttpParams().set('view', 'manage');
    return this.http.get<ProductDto>(`${this.apiUrl}/${id}`, { params });
  }

  /** Creates a `draft` (201) and answers the manage view. 422 `provider_not_approved` for unapproved providers. */
  create(input: ProductInput): Observable<ProductDto> {
    return this.http.post<ProductDto>(this.apiUrl, input);
  }

  /** Replaces the editable fields. 422 `product_archived` once archived. */
  update(id: number, input: ProductInput): Observable<ProductDto> {
    return this.http.put<ProductDto>(`${this.apiUrl}/${id}`, input);
  }

  /** 422 `product_not_sellable`, `provider_not_approved`, `product_archived`, `status_change_not_allowed`. */
  setStatus(id: number, status: ProductStatus): Observable<ProductDto> {
    return this.http.patch<ProductDto>(`${this.apiUrl}/${id}/status`, { status });
  }

  /** DELETE archives the product (204); products are never deleted. */
  archive(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  /** Replaces the whole option set of a variable product (order = position); `[]` clears it. */
  replaceOptions(id: number, options: OptionInput[]): Observable<ProductOptionDto[]> {
    return this.http.put<ProductOptionDto[]>(`${this.apiUrl}/${id}/options`, { options });
  }

  /** Uploads one image or video (201). A Cloudinary failure is a 502. */
  uploadMedia(id: number, file: File, variantId?: number | null): Observable<ProductMediaDto> {
    const body = new FormData();
    body.append('file', file);
    if (variantId) body.append('variantId', String(variantId));
    return this.http.post<ProductMediaDto>(`${this.apiUrl}/${id}/media`, body);
  }

  /** `mediaIds` must be exactly the product's media, in the new gallery order. */
  reorderMedia(id: number, mediaIds: number[]): Observable<ProductMediaDto[]> {
    return this.http.put<ProductMediaDto[]>(`${this.apiUrl}/${id}/media/order`, { mediaIds });
  }

  deleteMedia(id: number, mediaId: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}/media/${mediaId}`);
  }

  /** Replaces the catalog PDF (multipart `file`, PDF up to 10 MB). */
  setCatalogPdf(id: number, file: File): Observable<CatalogPdfDto> {
    const body = new FormData();
    body.append('file', file);
    return this.http.put<CatalogPdfDto>(`${this.apiUrl}/${id}/catalog-pdf`, body);
  }

  removeCatalogPdf(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}/catalog-pdf`);
  }

  /**
   * Every country (Users API `/api/reference/countries`, no `operating` filter), for the origin of a product.
   * Fetched once. ReferenceService only exposes the operating countries.
   */
  getOriginCountries(): Observable<CountryDto[]> {
    if (!this.originCountries$) {
      this.originCountries$ = this.http
        .get<CountryDto[]>(`${environment.usersApiUrl}/reference/countries`)
        .pipe(shareReplay({ bufferSize: 1, refCount: false }));
    }
    return this.originCountries$;
  }

  private toParams(query: ProductListQuery): HttpParams {
    let params = new HttpParams();
    const numeric: [string, number | null | undefined][] = [
      ['providerId', query.providerId],
      ['specialityId', query.specialityId],
      ['subcategoryId', query.subcategoryId],
      ['categoryId', query.categoryId],
      ['brandId', query.brandId],
      ['limit', query.limit]
    ];
    for (const [key, value] of numeric) {
      if (value) params = params.set(key, value);
    }
    if (query.q?.trim()) params = params.set('q', query.q.trim());
    if (query.status) params = params.set('status', query.status);
    if (query.after !== undefined && query.after !== null) params = params.set('after', String(query.after));
    return params;
  }
}
