import { Component, OnDestroy, OnInit } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, fromEvent, Observable, Subject, takeUntil, timer } from 'rxjs';
import { RoleService } from '../core/services/role.service';
import { NotificationService } from '../core/services/notification.service';

/** How often the bell's unread count is refreshed while the tab is visible. */
const UNREAD_POLL_MS = 60_000;

@Component({
  selector: 'app-layout',
  templateUrl: './layout.component.html',
  styleUrls: ['./layout.component.scss'],
  standalone: false
})
export class LayoutComponent implements OnInit, OnDestroy {
  readonly unreadCount$: Observable<number>;

  private readonly destroy$ = new Subject<void>();

  constructor(
    public roleService: RoleService,
    private notificationService: NotificationService,
    private router: Router
  ) {
    this.unreadCount$ = this.notificationService.unreadCount$;
  }

  ngOnInit(): void {
    // On load.
    this.notificationService.refreshUnreadCount();

    // On every navigation.
    this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd), takeUntil(this.destroy$))
      .subscribe(() => this.notificationService.refreshUnreadCount());

    // Every 60 s while the tab is visible.
    timer(UNREAD_POLL_MS, UNREAD_POLL_MS)
      .pipe(filter(() => document.visibilityState === 'visible'), takeUntil(this.destroy$))
      .subscribe(() => this.notificationService.refreshUnreadCount());

    // Catch up as soon as a hidden tab becomes visible again.
    fromEvent(document, 'visibilitychange')
      .pipe(filter(() => document.visibilityState === 'visible'), takeUntil(this.destroy$))
      .subscribe(() => this.notificationService.refreshUnreadCount());
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
