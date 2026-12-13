import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ProviderListItemDto, ReviewCardDto, ReviewStatusFilter } from '../../core/models';
import { ProviderService, ReviewService } from '../../core/services';
import { getErrorMessage } from '../../core/utils/http-error';
import { MODERATED_STATUS_OPTIONS, RATING_STARS, REVIEW_STATUS_OPTIONS, reviewStatusClass, reviewStatusLabel } from './review-labels';

/** Rows requested per keyset page. */
const PAGE_LIMIT = 20;

/**
 * Admin review moderation (`GET api/reviews`): one screen for the pending queue and the full list.
 * The route data `initialStatus` picks the starting status filter: `pending` for the queue; otherwise "Comentarios" lists only
 * moderated reviews (`moderated` = approved or rejected), so a pending review shows only in the queue.
 */
@Component({
  selector: 'app-reviews',
  templateUrl: './reviews.component.html',
  styleUrls: ['./reviews.component.scss'],
  standalone: false
})
export class ReviewsComponent implements OnInit {
  reviews: ReviewCardDto[] = [];
  loading = false;
  loadingMore = false;
  error = '';

  /** Cursor of the next page; null when the last page was loaded. */
  nextCursor: string | number | null = null;

  // Filtros (todos opcionales; la API no devuelve totales)
  providers: ProviderListItemDto[] = [];
  loadingProviders = false;
  selectedProviderId: number | null = null;
  productIdFilter: number | null = null;
  statusFilter: ReviewStatusFilter = '';

  readonly stars = RATING_STARS;
  readonly statusClass = reviewStatusClass;
  readonly statusLabel = reviewStatusLabel;

  /** Review being approved or rejected. */
  processingId: number | null = null;

  /** Status the screen starts with and "Limpiar" goes back to. */
  private initialStatus: ReviewStatusFilter = 'moderated';
  /** Ignores the answers of requests that a newer search already replaced. */
  private generation = 0;

  constructor(
    private reviewService: ReviewService,
    private providerService: ProviderService,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  get isQueue(): boolean {
    return this.initialStatus === 'pending';
  }

  /** The queue offers every status (and "Todos"); "Comentarios" offers only moderated ones. */
  get statusOptions(): { value: string; label: string }[] {
    return this.isQueue ? REVIEW_STATUS_OPTIONS : MODERATED_STATUS_OPTIONS;
  }

  ngOnInit(): void {
    // `data` of the lazy parent route is inherited by the module's empty-path route; read the whole chain to be safe.
    const fromRoute = this.route.snapshot.pathFromRoot
      .map(snapshot => snapshot.data['initialStatus'])
      .filter(value => value !== undefined)
      .pop();
    this.initialStatus = fromRoute === 'pending' ? 'pending' : 'moderated';
    this.statusFilter = this.initialStatus;

    this.loadProviders();
    this.loadReviews();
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
      productId: this.productIdFilter,
      limit: PAGE_LIMIT
    };
  }

  /** The product filter is a numeric id; catch an invalid one before the request. */
  private filterError(): string {
    const id = this.productIdFilter;
    if (id !== null && (!Number.isInteger(id) || id <= 0)) {
      return 'El ID de producto debe ser un número entero positivo.';
    }
    return '';
  }

  search(): void {
    const invalid = this.filterError();
    if (invalid) {
      this.error = invalid;
      return;
    }
    this.loadReviews();
  }

  clearFilters(): void {
    this.statusFilter = this.initialStatus;
    this.selectedProviderId = null;
    this.productIdFilter = null;
    this.loadReviews();
  }

  /** Loads the first page for the current filters (replaces the loaded rows). */
  loadReviews(): void {
    const generation = ++this.generation;
    this.loading = true;
    this.error = '';
    this.nextCursor = null;

    this.reviewService.list(this.query()).subscribe({
      next: (page) => {
        if (generation !== this.generation) return;
        this.reviews = page.items;
        this.nextCursor = page.nextCursor;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        if (generation !== this.generation) return;
        this.reviews = [];
        this.error = getErrorMessage(err, 'Error al cargar reviews');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Appends the next keyset page. */
  loadMore(): void {
    if (this.nextCursor === null || this.loadingMore) return;

    const generation = this.generation;
    this.loadingMore = true;
    this.reviewService.list({ ...this.query(), after: this.nextCursor }).subscribe({
      next: (page) => {
        if (generation !== this.generation) return;
        this.reviews = [...this.reviews, ...page.items];
        this.nextCursor = page.nextCursor;
        this.loadingMore = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        if (generation !== this.generation) return;
        this.error = getErrorMessage(err, 'Error al cargar más reviews');
        this.loadingMore = false;
        this.cdr.detectChanges();
      }
    });
  }

  approve(review: ReviewCardDto): void {
    this.moderate(review, 'approved');
  }

  reject(review: ReviewCardDto): void {
    this.moderate(review, 'rejected');
  }

  /**
   * PATCH moderation. The row is updated in place (or dropped when it no longer matches the status filter),
   * so the keyset position of the list is kept.
   */
  private moderate(review: ReviewCardDto, status: 'approved' | 'rejected'): void {
    if (this.processingId !== null) return;

    this.processingId = review.id;
    this.error = '';
    this.reviewService.moderate(review.id, status).subscribe({
      next: (result) => {
        this.processingId = null;
        const moderatedAt = new Date().toISOString();
        const matchesFilter = !this.statusFilter
          || (this.statusFilter === 'moderated' ? result.moderationStatus !== 'pending' : result.moderationStatus === this.statusFilter);
        this.reviews = matchesFilter
          ? this.reviews.map(item =>
              item.id === review.id ? { ...item, moderationStatus: result.moderationStatus, moderatedAt } : item)
          : this.reviews.filter(item => item.id !== review.id);

        // Dropping the last loaded row must not leave an empty list while more pages exist.
        if (this.reviews.length === 0 && this.nextCursor !== null) {
          this.loadMore();
        } else {
          this.cdr.detectChanges();
        }
      },
      error: (err) => {
        this.processingId = null;
        this.error = getErrorMessage(err, 'Error al actualizar la review');
        this.cdr.detectChanges();
      }
    });
  }
}
