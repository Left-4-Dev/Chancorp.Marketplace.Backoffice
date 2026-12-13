import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Users API v2 `/api/users` (admin). */
@Injectable({
  providedIn: 'root'
})
export class UserService {
  private readonly apiUrl = `${environment.usersApiUrl}/users`;

  constructor(private http: HttpClient) {}

  /**
   * DELETE archives the account: its status becomes `blocked` and the Clerk user is banned (204).
   * Nothing is deleted. 502 when Clerk fails; the status is already saved, so repeating the call retries Clerk.
   */
  archive(userId: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${userId}`);
  }
}
