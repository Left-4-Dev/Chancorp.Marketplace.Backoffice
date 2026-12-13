import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { QuoteCardDto, QuoteStatus } from '../../core/models';
import { QuoteService } from '../../core/services';
import { getErrorMessage } from '../../core/utils/http-error';
import { labelOf } from '../orders/order-labels';
import { QUOTE_STATUS_LABELS, QUOTE_STATUS_OPTIONS, quoteStatusClass } from './quote-labels';

/** Rows requested per keyset page. */
const PAGE_LIMIT = 20;

/** Provider quote inbox (`GET api/providers/me/quotes`): status filter and keyset "Cargar más". The detail is a routed page. */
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

  readonly statusOptions = QUOTE_STATUS_OPTIONS;
  readonly statusClass = quoteStatusClass;

  constructor(
    private quoteService: QuoteService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadQuotes();
  }

  /** Loads the first page for the current filter (replaces the loaded rows). */
  loadQuotes(): void {
    this.loading = true;
    this.error = '';
    this.nextCursor = null;

    this.quoteService.listMine({ status: this.statusFilter, limit: PAGE_LIMIT }).subscribe({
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
    this.quoteService.listMine({ status: this.statusFilter, limit: PAGE_LIMIT, after: this.nextCursor }).subscribe({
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
