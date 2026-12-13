import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import {
  NotificationDto,
  NotificationListQuery,
  Page,
  ReadAllResultDto,
  UnreadCountDto
} from '../models';
import { environment } from '../../../environments/environment';

/** Orders API v2: the caller's in-app notifications (admin and provider alike). */
@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  /** `ordersApiUrl` already ends in `/api`. */
  private readonly apiUrl = environment.ordersApiUrl;

  private readonly unreadCountSubject = new BehaviorSubject<number>(0);

  /** Unread count shown by the bell; kept current by `refreshUnreadCount` and by the read calls below. */
  readonly unreadCount$ = this.unreadCountSubject.asObservable();

  constructor(private http: HttpClient) {}

  /** Newest first, keyset paged. */
  listMine(query: NotificationListQuery = {}): Observable<Page<NotificationDto>> {
    let params = new HttpParams();
    if (query.unreadOnly) params = params.set('unreadOnly', 'true');
    if (query.after !== undefined && query.after !== null && query.after !== '') {
      params = params.set('after', String(query.after));
    }
    if (query.limit !== undefined) params = params.set('limit', String(query.limit));
    return this.http.get<Page<NotificationDto>>(`${this.apiUrl}/notifications/mine`, { params });
  }

  getUnreadCount(): Observable<UnreadCountDto> {
    return this.http.get<UnreadCountDto>(`${this.apiUrl}/notifications/mine/unread-count`);
  }

  /** Reloads the unread count into `unreadCount$`. A failure keeps the previous value. */
  refreshUnreadCount(): void {
    this.getUnreadCount().subscribe({
      next: (result) => this.unreadCountSubject.next(result.count),
      error: () => {
        // The bell is informative; the next refresh tries again.
      }
    });
  }

  /** Sets `readAt` once (204). Others' notifications answer 404. */
  markRead(id: number): Observable<void> {
    return this.http
      .post<void>(`${this.apiUrl}/notifications/${id}/read`, {})
      .pipe(tap(() => this.refreshUnreadCount()));
  }

  markAllRead(): Observable<ReadAllResultDto> {
    return this.http
      .post<ReadAllResultDto>(`${this.apiUrl}/notifications/mine/read-all`, {})
      .pipe(tap(() => this.unreadCountSubject.next(0)));
  }
}
