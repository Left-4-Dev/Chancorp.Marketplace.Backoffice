import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { EMPTY, Observable, Subscription, expand, reduce } from 'rxjs';
import { Page, ProviderOrderCardDto } from '../../core/models';
import { RoleService } from '../../core/services/role.service';
import { limaToday, OrderService } from '../../core/services/order.service';
import { ProductService } from '../../core/services/product.service';
import { ReviewService } from '../../core/services/review.service';

interface MetricCard {
  title: string;
  /** A string when the count is capped (e.g. `100+`). */
  value: number | string | null;
  icon: string;
  color: string;
  loading: boolean;
}

/** Rows per request when counting orders, and how many requests at most (a cap of `MAX_ORDER_PAGES * ORDER_PAGE_SIZE`). */
const ORDER_PAGE_SIZE = 100;
const MAX_ORDER_PAGES = 5;

/** Provider-order statuses that count as sales: the provider accepted the order and it was not cancelled or returned. */
const SALE_STATUSES = ['accepted', 'preparing', 'shipped', 'delivered'];

interface QuickAccessItem {
  label: string;
  icon: string;
  route: string;
}

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
  standalone: false
})
export class DashboardComponent implements OnInit, OnDestroy {
  displayName = '';
  isProvider = false;
  metrics: MetricCard[] = [];
  quickAccessItems: QuickAccessItem[] = [];
  loadingMetrics = false;
  metricsError = false;

  private sub!: Subscription;

  private adminQuickAccess: QuickAccessItem[] = [
    { label: 'Especialidades', icon: 'label_important', route: '/specialities' },
    { label: 'Productos', icon: 'inventory_2', route: '/products' },
    { label: 'Proveedores', icon: 'local_shipping', route: '/providers' },
    { label: 'Reviews Pendientes', icon: 'pending_actions', route: '/pending-reviews' },
    { label: 'Comentarios', icon: 'forum', route: '/reviews' }
  ];

  private providerQuickAccess: QuickAccessItem[] = [
    { label: 'Crear producto o servicio', icon: 'add_business', route: '/provider/products' },
    { label: 'Ver pedidos', icon: 'receipt_long', route: '/provider/search-orders' },
    { label: 'Configura tu empresa', icon: 'business', route: '/provider/settings/profile' },
    { label: 'Comentarios', icon: 'forum', route: '/provider/reviews' }
  ];

  constructor(
    private roleService: RoleService,
    private orderService: OrderService,
    private productService: ProductService,
    private reviewService: ReviewService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.sub = this.roleService.session$.subscribe(session => {
      this.displayName = session.displayName || session.email;
      this.isProvider = session.role === 'provider';
      this.quickAccessItems = this.isProvider ? this.providerQuickAccess : this.adminQuickAccess;

      if (this.isProvider && session.providerId) {
        this.loadMetrics(session.providerId);
      }
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  retryMetrics(): void {
    const providerId = this.roleService.providerId;
    if (providerId) this.loadMetrics(providerId);
  }

  private loadMetrics(providerId: number): void {
    this.loadingMetrics = true;
    this.metricsError = false;

    this.metrics = [
      { title: 'Pedidos del año', value: null, icon: 'shopping_cart', color: '#5B4B8A', loading: true },
      { title: 'Total productos', value: null, icon: 'inventory_2', color: '#7B68A6', loading: true },
      { title: 'Total comentarios', value: null, icon: 'rate_review', color: '#87CEEB', loading: true },
      { title: 'Pedidos por atender', value: null, icon: 'pending_actions', color: '#D97706', loading: true },
      { title: 'Ventas del año', value: null, icon: 'payments', color: '#059669', loading: true }
    ];

    // The orders API has no totals: count and add up the provider's orders created this year (Lima dates),
    // following the cursor up to a cap, and mark the figures with `+` when the cap was reached.
    const today = limaToday();
    this.loadOrderWindow(`${today.slice(0, 4)}-01-01`, today).subscribe({
      next: ({ items, capped }) => {
        const sales = this.salesLabel(items, capped);
        this.metrics[0] = { ...this.metrics[0], value: capped ? `${items.length}+` : items.length, loading: false };
        this.metrics[4] = { ...this.metrics[4], value: sales, loading: false };
        this.checkAllLoaded();
      },
      error: () => {
        this.metrics[0] = { ...this.metrics[0], value: 0, loading: false };
        this.metrics[4] = { ...this.metrics[4], value: 0, loading: false };
        this.checkAllLoaded();
      }
    });

    // Orders waiting for the provider's answer, whatever their date (one page; `+` when more remain).
    this.orderService.listMine({ status: 'pending', limit: ORDER_PAGE_SIZE }).subscribe({
      next: (page) => {
        const count = page.items.length;
        this.metrics[3] = { ...this.metrics[3], value: page.nextCursor === null ? count : `${count}+`, loading: false };
        this.checkAllLoaded();
      },
      error: () => {
        this.metrics[3] = { ...this.metrics[3], value: 0, loading: false };
        this.checkAllLoaded();
      }
    });

    // v2 listings are keyset paged without a total: count one page and mark it as capped when more remain.
    this.productService.listMine({ limit: 100 }).subscribe({
      next: (page) => {
        const count = page.items.length;
        this.metrics[1] = { ...this.metrics[1], value: page.nextCursor === null ? count : `${count}+`, loading: false };
        this.checkAllLoaded();
      },
      error: () => {
        this.metrics[1] = { ...this.metrics[1], value: 0, loading: false };
        this.checkAllLoaded();
      }
    });

    // The provider's own review list (any status) is keyset paged too: count one page, `+` when more remain.
    this.reviewService.listMine({ limit: 100 }).subscribe({
      next: (page) => {
        const count = page.items.length;
        this.metrics[2] = { ...this.metrics[2], value: page.nextCursor === null ? count : `${count}+`, loading: false };
        this.checkAllLoaded();
      },
      error: () => {
        this.metrics[2] = { ...this.metrics[2], value: 0, loading: false };
        this.checkAllLoaded();
      }
    });
  }

  /** Provider orders created between two Lima dates (inclusive), newest first, up to `MAX_ORDER_PAGES` pages. */
  private loadOrderWindow(from: string, to: string): Observable<{ items: ProviderOrderCardDto[]; capped: boolean }> {
    const page = (after?: string | number) => this.orderService.listMine({ from, to, after, limit: ORDER_PAGE_SIZE });

    return page().pipe(
      expand((current, index) =>
        current.nextCursor !== null && index + 1 < MAX_ORDER_PAGES ? page(current.nextCursor) : EMPTY
      ),
      reduce<Page<ProviderOrderCardDto>, { items: ProviderOrderCardDto[]; capped: boolean }>(
        (acc, current) => ({ items: acc.items.concat(current.items), capped: current.nextCursor !== null }),
        { items: [], capped: false }
      )
    );
  }

  /** Sum of the sale totals per currency, e.g. `1,250.00 PEN`; `0` when there are none. */
  private salesLabel(items: ProviderOrderCardDto[], capped: boolean): string {
    const byCurrency = new Map<string, number>();
    for (const order of items) {
      if (!SALE_STATUSES.includes(order.status)) continue;
      byCurrency.set(order.currencyCode, (byCurrency.get(order.currencyCode) ?? 0) + order.total);
    }
    if (byCurrency.size === 0) return capped ? '0+' : '0';

    const label = [...byCurrency.entries()]
      .map(([currency, total]) => `${total.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`)
      .join(' · ');
    return capped ? `${label}+` : label;
  }

  private checkAllLoaded(): void {
    const allDone = this.metrics.every(m => !m.loading);
    if (allDone) {
      this.loadingMetrics = false;
    }
    this.cdr.detectChanges();
  }
}
