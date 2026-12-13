import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { ProviderOrderCardDto, ProviderOrderStatus } from '../../core/models';
import { OrderService } from '../../core/services';
import { getErrorMessage } from '../../core/utils/http-error';
import { labelOf, PROVIDER_ORDER_STATUS_LABELS, PROVIDER_ORDER_STATUS_OPTIONS, statusClass } from '../orders/order-labels';

/** Rows requested per keyset page. */
const PAGE_LIMIT = 20;

/**
 * The provider's orders (`GET api/providers/me/orders`): filters, keyset "Cargar más" and the order detail with
 * the provider-order status changes (accept, reject, prepare, ship, deliver, return, cancel, confirm payment).
 */
@Component({
  selector: 'app-provider-search-orders',
  templateUrl: './provider-search-orders.component.html',
  styleUrls: ['./provider-search-orders.component.scss'],
  standalone: false
})
export class ProviderSearchOrdersComponent implements OnInit {
  orders: ProviderOrderCardDto[] = [];
  loading = false;
  loadingMore = false;
  error = '';

  /** Cursor of the next page; null when the last page was loaded. */
  nextCursor: string | number | null = null;

  // Filtros (todos opcionales; la API no devuelve totales)
  statusFilter: ProviderOrderStatus | '' = '';
  startDate = '';
  endDate = '';

  readonly statusOptions = PROVIDER_ORDER_STATUS_OPTIONS;
  readonly statusClass = statusClass;

  /** Order opened in the detail modal (the provider only sees its own part of it). */
  detailOrderId: number | null = null;
  /** A status change happened while the detail was open: reload the list when it closes. */
  private listStale = false;

  constructor(
    private orderService: OrderService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadOrders();
  }

  private query() {
    return { status: this.statusFilter, from: this.startDate, to: this.endDate, limit: PAGE_LIMIT };
  }

  searchOrders(): void {
    // `from` after `to` is a 400 on the API; catch it before the request.
    if (this.startDate && this.endDate && this.startDate > this.endDate) {
      this.error = 'La fecha de inicio no puede ser posterior a la fecha de fin.';
      return;
    }
    this.loadOrders();
  }

  clearFilters(): void {
    this.statusFilter = '';
    this.startDate = '';
    this.endDate = '';
    this.loadOrders();
  }

  /** Loads the first page for the current filters (replaces the loaded rows). */
  loadOrders(): void {
    this.loading = true;
    this.error = '';
    this.nextCursor = null;
    this.listStale = false;

    this.orderService.listMine(this.query()).subscribe({
      next: (page) => {
        this.orders = page.items;
        this.nextCursor = page.nextCursor;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.orders = [];
        this.error = getErrorMessage(err, 'Error al cargar pedidos');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Appends the next keyset page. */
  loadMore(): void {
    if (this.nextCursor === null || this.loadingMore) return;

    this.loadingMore = true;
    this.orderService.listMine({ ...this.query(), after: this.nextCursor }).subscribe({
      next: (page) => {
        this.orders = [...this.orders, ...page.items];
        this.nextCursor = page.nextCursor;
        this.loadingMore = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cargar más pedidos');
        this.loadingMore = false;
        this.cdr.detectChanges();
      }
    });
  }

  openDetail(order: ProviderOrderCardDto): void {
    this.detailOrderId = order.orderId;
  }

  onDetailChanged(): void {
    this.listStale = true;
  }

  closeDetail(): void {
    this.detailOrderId = null;
    if (this.listStale) this.loadOrders();
  }

  statusLabel(status: string): string {
    return labelOf(PROVIDER_ORDER_STATUS_LABELS, status);
  }
}
