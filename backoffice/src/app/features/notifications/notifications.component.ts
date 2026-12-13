import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { NotificationDto } from '../../core/models';
import { NotificationService } from '../../core/services';
import { getErrorMessage } from '../../core/utils/http-error';
import { notificationIcon, notificationLink, notificationTitle } from './notification-labels';

/** Rows requested per keyset page. */
const PAGE_LIMIT = 20;

/** Notification types whose entity is the installment, even when `entityType` is missing. */
const INSTALLMENT_TYPES = ['installment_due_soon', 'installment_due_today', 'installment_overdue', 'receipt_submitted'];

/** Where a notification leads: router commands plus optional query params. */
interface NotificationTarget {
  commands: string[];
  queryParams?: Record<string, string>;
}

/** The caller's notifications: "solo no leídas" filter, keyset "Cargar más", mark one / all as read and deep links. */
@Component({
  selector: 'app-notifications',
  templateUrl: './notifications.component.html',
  styleUrls: ['./notifications.component.scss'],
  standalone: false
})
export class NotificationsComponent implements OnInit {
  notifications: NotificationDto[] = [];
  loading = false;
  loadingMore = false;
  markingAll = false;
  error = '';

  /** Cursor of the next page; null when the last page was loaded. */
  nextCursor: string | number | null = null;

  unreadOnly = false;

  readonly title = notificationTitle;
  readonly icon = notificationIcon;

  constructor(
    private notificationService: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadNotifications();
  }

  /**
   * Installment notifications open the provider installments page on that installment; everything else keeps its
   * link from `notificationLink` (quotes, reported reviews).
   */
  link(notification: NotificationDto): NotificationTarget | null {
    const hasEntity = notification.entityId !== null && notification.entityId !== undefined;
    if (hasEntity && (notification.entityType === 'credit_installment' || INSTALLMENT_TYPES.includes(notification.type))) {
      return { commands: ['/provider/installments'], queryParams: { installment: String(notification.entityId) } };
    }
    const commands = notificationLink(notification);
    return commands ? { commands } : null;
  }

  get hasUnread(): boolean {
    return this.notifications.some(n => !n.readAt);
  }

  /** Loads the first page for the current filter (replaces the loaded rows). */
  loadNotifications(): void {
    this.loading = true;
    this.error = '';
    this.nextCursor = null;

    this.notificationService.listMine({ unreadOnly: this.unreadOnly, limit: PAGE_LIMIT }).subscribe({
      next: (page) => {
        this.notifications = page.items;
        this.nextCursor = page.nextCursor;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.notifications = [];
        this.error = getErrorMessage(err, 'Error al cargar las notificaciones');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Appends the next keyset page. */
  loadMore(): void {
    if (this.nextCursor === null || this.loadingMore) return;

    this.loadingMore = true;
    this.notificationService.listMine({ unreadOnly: this.unreadOnly, limit: PAGE_LIMIT, after: this.nextCursor }).subscribe({
      next: (page) => {
        this.notifications = [...this.notifications, ...page.items];
        this.nextCursor = page.nextCursor;
        this.loadingMore = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cargar más notificaciones');
        this.loadingMore = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Marks the notification as read (when unread) and then follows its deep link, if it has one. */
  open(notification: NotificationDto): void {
    const target = this.link(notification);

    if (notification.readAt) {
      if (target) this.go(target);
      return;
    }

    this.notificationService.markRead(notification.id).subscribe({
      next: () => {
        notification.readAt = new Date().toISOString();
        if (target) this.go(target);
        this.cdr.detectChanges();
      },
      error: (err) => {
        // A failed mark must not block the navigation.
        if (target) {
          this.go(target);
          return;
        }
        this.error = getErrorMessage(err, 'No se pudo marcar la notificación como leída');
        this.cdr.detectChanges();
      }
    });
  }

  private go(target: NotificationTarget): void {
    this.router.navigate(target.commands, { queryParams: target.queryParams });
  }

  markAllRead(): void {
    if (this.markingAll) return;

    this.markingAll = true;
    this.notificationService.markAllRead().subscribe({
      next: () => {
        this.markingAll = false;
        if (this.unreadOnly) {
          this.loadNotifications();
          return;
        }
        const now = new Date().toISOString();
        this.notifications.forEach(n => (n.readAt = n.readAt ?? now));
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'No se pudieron marcar las notificaciones como leídas');
        this.markingAll = false;
        this.cdr.detectChanges();
      }
    });
  }
}
