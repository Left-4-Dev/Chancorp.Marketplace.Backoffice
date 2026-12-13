import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { OrderCardDto, OrderStatus, ProviderListItemDto } from '../../core/models';
import { OrderService, ProviderService } from '../../core/services';
import { getErrorMessage } from '../../core/utils/http-error';
import { labelOf, ORDER_STATUS_LABELS, ORDER_STATUS_OPTIONS, statusClass } from './order-labels';

/** Rows requested per keyset page. */
const PAGE_LIMIT = 20;

/** Admin order list (`GET api/orders`): filters, keyset "Cargar más" and the order detail with status changes. */
@Component({
  selector: 'app-orders',
  templateUrl: './orders.component.html',
  styleUrls: ['./orders.component.scss'],
  standalone: false
})
export class OrdersComponent implements OnInit {
  orders: OrderCardDto[] = [];
  loading = false;
  loadingMore = false;
  error = '';

  /** Cursor of the next page; null when the last page was loaded. */
  nextCursor: string | number | null = null;

  // Filtros (todos opcionales; la API no devuelve totales)
  providers: ProviderListItemDto[] = [];
  loadingProviders = false;
  selectedProviderId: number | null = null;
  statusFilter: OrderStatus | '' = '';
  startDate = '';
  endDate = '';

  readonly statusOptions = ORDER_STATUS_OPTIONS;
  readonly statusClass = statusClass;

  /** Order opened in the detail modal. */
  detailOrderId: number | null = null;
  /** A status change happened while the detail was open: reload the list when it closes. */
  private listStale = false;

  constructor(
    private orderService: OrderService,
    private providerService: ProviderService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadProviders();
    this.loadOrders();
  }

  loadProviders(): void {
    this.loadingProviders = true;
    this.providerService.list({ limit: 100 }).subscribe({
      next: (page) => {
        this.providers = page.items;
        this.loadingProviders = false;
        this.cdr.detectChanges();
      },
      error: () => {
        // The provider filter is optional; the list still works without it.
        this.loadingProviders = false;
        this.cdr.detectChanges();
      }
    });
  }

  private query() {
    return {
      status: this.statusFilter,
      providerId: this.selectedProviderId,
      from: this.startDate,
      to: this.endDate,
      limit: PAGE_LIMIT
    };
  }

  /** `from` after `to` is a 400 on the API; catch it before the request. */
  private rangeError(): string {
    if (this.startDate && this.endDate && this.startDate > this.endDate) {
      return 'La fecha de inicio no puede ser posterior a la fecha de fin.';
    }
    return '';
  }

  searchOrders(): void {
    const invalid = this.rangeError();
    if (invalid) {
      this.error = invalid;
      return;
    }
    this.loadOrders();
  }

  clearFilters(): void {
    this.statusFilter = '';
    this.selectedProviderId = null;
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

    this.orderService.list(this.query()).subscribe({
      next: (page) => {
        this.orders = page.items;
        this.nextCursor = page.nextCursor;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.orders = [];
        this.error = getErrorMessage(err, 'Error al cargar órdenes');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Appends the next keyset page. */
  loadMore(): void {
    if (this.nextCursor === null || this.loadingMore) return;

    this.loadingMore = true;
    this.orderService.list({ ...this.query(), after: this.nextCursor }).subscribe({
      next: (page) => {
        this.orders = [...this.orders, ...page.items];
        this.nextCursor = page.nextCursor;
        this.loadingMore = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cargar más órdenes');
        this.loadingMore = false;
        this.cdr.detectChanges();
      }
    });
  }

  openDetail(order: OrderCardDto): void {
    this.detailOrderId = order.id;
  }

  onDetailChanged(): void {
    this.listStale = true;
  }

  closeDetail(): void {
    this.detailOrderId = null;
    if (this.listStale) this.loadOrders();
  }

  statusLabel(status: string): string {
    return labelOf(ORDER_STATUS_LABELS, status);
  }
}
