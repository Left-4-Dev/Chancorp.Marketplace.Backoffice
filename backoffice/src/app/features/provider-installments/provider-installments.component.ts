import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { InstallmentCardDto, ProviderListItemDto } from '../../core/models';
import { InstallmentService, ProviderService } from '../../core/services';
import { getErrorMessage } from '../../core/utils/http-error';
import { INSTALLMENT_STATUS_LABELS, labelOf, statusClass } from '../orders/order-labels';

/** Rows requested per keyset page. */
const PAGE_LIMIT = 20;

interface InstallmentTab {
  /** API status; empty means the open installments (the API default). */
  status: string;
  label: string;
}

const TABS: InstallmentTab[] = [
  { status: '', label: 'Abiertas' },
  { status: 'overdue', label: 'Vencidas' },
  { status: 'under_review', label: 'En revisión' },
  { status: 'paid', label: 'Pagadas' }
];

/**
 * Provider installments across its orders (`GET api/providers/me/installments`): status tabs and keyset "Cargar más".
 * A row (or the `?installment={id}` deep link of a notification) opens the shared order detail, where the payments
 * and receipts of the installment are managed.
 * With route `data.scope: 'admin'` it lists the installments of every provider (`GET api/installments`) with a provider
 * filter and column, and opens the order detail with the admin scope.
 */
@Component({
  selector: 'app-provider-installments',
  templateUrl: './provider-installments.component.html',
  styleUrls: ['./provider-installments.component.scss'],
  standalone: false
})
export class ProviderInstallmentsComponent implements OnInit, OnDestroy {
  installments: InstallmentCardDto[] = [];
  loading = false;
  loadingMore = false;
  error = '';

  /** Cursor of the next page; null when the last page was loaded. */
  nextCursor: string | number | null = null;

  readonly tabs = TABS;
  activeStatus = '';

  /** Admin mode: every provider's installments, provider filter and column. */
  readonly admin: boolean;
  providers: ProviderListItemDto[] = [];
  loadingProviders = false;
  selectedProviderId: number | null = null;

  readonly statusClass = statusClass;

  /** Order opened in the detail modal. */
  detailOrderId: number | null = null;
  /** A change happened while the detail was open: reload the list when it closes. */
  private listStale = false;
  /** Last `?installment` value handled, so a reload of the same query does not reopen the modal. */
  private handledParam: string | null = null;
  private querySub?: Subscription;

  constructor(
    private installmentService: InstallmentService,
    private providerService: ProviderService,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.admin = this.route.snapshot.data['scope'] === 'admin';
  }

  ngOnInit(): void {
    if (this.admin) this.loadProviders();
    this.loadInstallments();
    this.querySub = this.route.queryParamMap.subscribe(params => this.openFromParam(params.get('installment')));
  }

  ngOnDestroy(): void {
    this.querySub?.unsubscribe();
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

  /** One page request for the active tab: the provider's own installments, or the admin list of every provider. */
  private fetch(after?: string | number | null) {
    const base = { status: this.activeStatus, limit: PAGE_LIMIT, ...(after !== undefined ? { after } : {}) };
    return this.admin
      ? this.installmentService.listAll({ ...base, providerId: this.selectedProviderId })
      : this.installmentService.listMine(base);
  }

  selectTab(status: string): void {
    if (status === this.activeStatus && !this.error) return;
    this.activeStatus = status;
    this.loadInstallments();
  }

  /** Loads the first page for the active tab (replaces the loaded rows). */
  loadInstallments(): void {
    this.loading = true;
    this.error = '';
    this.nextCursor = null;
    this.listStale = false;

    this.fetch().subscribe({
      next: (page) => {
        this.installments = page.items;
        this.nextCursor = page.nextCursor;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.installments = [];
        this.error = getErrorMessage(err, 'Error al cargar las cuotas');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Appends the next keyset page. */
  loadMore(): void {
    if (this.nextCursor === null || this.loadingMore) return;

    this.loadingMore = true;
    this.fetch(this.nextCursor).subscribe({
      next: (page) => {
        this.installments = [...this.installments, ...page.items];
        this.nextCursor = page.nextCursor;
        this.loadingMore = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cargar más cuotas');
        this.loadingMore = false;
        this.cdr.detectChanges();
      }
    });
  }

  openDetail(installment: InstallmentCardDto): void {
    this.detailOrderId = installment.orderId;
  }

  onDetailChanged(): void {
    this.listStale = true;
  }

  closeDetail(): void {
    this.detailOrderId = null;
    if (this.handledParam !== null) {
      // Drop the deep link so a refresh does not reopen the order.
      this.handledParam = null;
      this.router.navigate([], { queryParams: { installment: null }, queryParamsHandling: 'merge', replaceUrl: true });
    }
    if (this.listStale) this.loadInstallments();
  }

  /** Notification deep link: resolves the installment to its order and opens the order detail. */
  private openFromParam(value: string | null): void {
    if (value === null || value === this.handledParam) return;
    this.handledParam = value;

    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) {
      this.error = 'El enlace de la cuota no es válido.';
      this.cdr.detectChanges();
      return;
    }

    this.installmentService.getById(id).subscribe({
      next: (installment) => {
        this.detailOrderId = installment.orderId;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.handledParam = null;
        this.error = getErrorMessage(err, 'No se pudo abrir la cuota');
        this.cdr.detectChanges();
      }
    });
  }

  statusLabel(status: string): string {
    return labelOf(INSTALLMENT_STATUS_LABELS, status);
  }
}
