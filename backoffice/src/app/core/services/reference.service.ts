import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import { CountryDto, DocumentTypeDto } from '../models';
import { environment } from '../../../environments/environment';

/** Anonymous read-only lookups of the Users API v2 (`/api/reference/*`), returned as plain arrays. */
@Injectable({
  providedIn: 'root'
})
export class ReferenceService {
  private readonly apiUrl = `${environment.usersApiUrl}/reference`;
  private operatingCountries$?: Observable<CountryDto[]>;

  constructor(private http: HttpClient) {}

  /** Countries the marketplace operates in (PE, US, MX), ordered by name. The list is fetched once. */
  getOperatingCountries(): Observable<CountryDto[]> {
    if (!this.operatingCountries$) {
      const params = new HttpParams().set('operating', 'true');
      this.operatingCountries$ = this.http
        .get<CountryDto[]>(`${this.apiUrl}/countries`, { params })
        .pipe(shareReplay({ bufferSize: 1, refCount: false }));
    }
    return this.operatingCountries$;
  }

  /** Active document types, optionally of one country. */
  getDocumentTypes(countryId?: number | null): Observable<DocumentTypeDto[]> {
    let params = new HttpParams();
    if (countryId) params = params.set('countryId', countryId);
    return this.http.get<DocumentTypeDto[]>(`${this.apiUrl}/document-types`, { params });
  }
}
