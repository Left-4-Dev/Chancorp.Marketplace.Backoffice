import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ProviderListItemDto, QuoteCardDto, QuoteStatus } from '../../core/models';
import { ProviderService, QuoteService } from '../../core/services';
import { getErrorMessage } from '../../core/utils/http-error';
import { labelOf } from '../orders/order-labels';
import { QUOTE_STATUS_LABELS, QUOTE_STATUS_OPTIONS, quoteStatusClass } from './quote-labels';

/** Rows requested per keyset page. */
const PAGE_LIMIT = 20;

/**
 * Provider quote inbox (`GET api/providers/me/quotes`): status filter and keyset "Cargar más". The detail is a routed page.
 * With route `data.scope: 'admin'` it lists the quotes of every provider (`GET api/quotes`) with a provider filter and
 * column, and its rows open the read-only detail under `/quotes`.
 */
@Component({
  selector: 'app-provider-quotes',
  templateUrl: './provider-quotes.component.html',
  styleUrls: ['./provider-quotes.component.scss'],
  standalone: false
})
export class ProviderQuotesComponent implements OnInit {
  quotes: QuoteCardDto[] = [];
  loading = false;
  loadingMore = false;
  error = '';

  /** Cursor of the next page; null when the last page was loaded. */
  nextCursor: string | number | null = null;

  statusFilter: QuoteStatus | '' = '';

  /** Admin mode: every provider's quotes, provider filter and column, read-only detail. */
  readonly admin: boolean;
  providers: ProviderListItemDto[] = [];
  loadingProviders = false;
  selectedProviderId: number | null = null;
  /** Base of the detail route. */
  readonly detailBase: string;

  readonly statusOptions = QUOTE_STATUS_OPTIONS;
  readonly statusClass = quoteStatusClass;

  constructor(
    private quoteService: QuoteService,
    private providerService: ProviderService,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {
    this.admin = this.route.snapshot.data['scope'] === 'admin';
    this.detailBase = this.admin ? '/quotes' : '/provider/quotes';
  }

  ngOnInit(): void {
    if (this.admin) this.loadProviders();
    this.loadQuotes();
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

  /** One page request for the current filters: the provider inbox, or the admin list of every provider. */
  private fetch(after?: string | number | null) {
    const base = { status: this.statusFilter, limit: PAGE_LIMIT, ...(after !== undefined ? { after } : {}) };
    return this.admin
      ? this.quoteService.listAll({ ...base, providerId: this.selectedProviderId })
      : this.quoteService.listMine(base);
  }

  /** Loads the first page for the current filter (replaces the loaded rows). */
  loadQuotes(): void {
    this.loading = true;
    this.error = '';
    this.nextCursor = null;

    this.fetch().subscribe({
      next: (page) => {
        this.quotes = page.items;
        this.nextCursor = page.nextCursor;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.quotes = [];
        this.error = getErrorMessage(err, 'Error al cargar las cotizaciones');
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
        this.quotes = [...this.quotes, ...page.items];
        this.nextCursor = page.nextCursor;
        this.loadingMore = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cargar más cotizaciones');
        this.loadingMore = false;
        this.cdr.detectChanges();
      }
    });
  }

  statusLabel(status: string): string {
    return labelOf(QUOTE_STATUS_LABELS, status);
  }
}
