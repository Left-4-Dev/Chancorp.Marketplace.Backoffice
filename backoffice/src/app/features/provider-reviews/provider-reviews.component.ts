import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { ProductCardDto, ReviewCardDto, ReviewModerationStatus } from '../../core/models';
import { ProductService, ReviewService } from '../../core/services';
import { getErrorMessage } from '../../core/utils/http-error';
import {
  RATING_STARS,
  REPORT_REASON_MAX_LENGTH,
  REVIEW_STATUS_OPTIONS,
  reviewStatusClass,
  reviewStatusLabel
} from '../reviews/review-labels';

/** Rows requested per keyset page. */
const PAGE_LIMIT = 20;

/**
 * Provider view of the reviews of its own products (`GET api/providers/me/reviews`).
 * Providers cannot moderate: they can only report a review with a reason (`POST api/reviews/{id}/report`),
 * which notifies the admins and leaves the review unchanged.
 */
@Component({
  selector: 'app-provider-reviews',
  templateUrl: './provider-reviews.component.html',
  styleUrls: ['../reviews/reviews.component.scss', './provider-reviews.component.scss'],
  standalone: false
})
export class ProviderReviewsComponent implements OnInit {
  reviews: ReviewCardDto[] = [];
  loading = false;
  loadingMore = false;
  error = '';
  notice = '';

  /** Cursor of the next page; null when the last page was loaded. */
  nextCursor: string | number | null = null;

  // Filtros (el proveedor sale del token, no se envía)
  statusFilter: ReviewModerationStatus | '' = '';
  productIdFilter: number | null = null;
  products: ProductCardDto[] = [];
  loadingProducts = false;

  readonly statusOptions = REVIEW_STATUS_OPTIONS;
  readonly stars = RATING_STARS;
  readonly statusClass = reviewStatusClass;
  readonly statusLabel = reviewStatusLabel;
  readonly maxReason = REPORT_REASON_MAX_LENGTH;

  /** Review whose report dialog is open. */
  reporting: ReviewCardDto | null = null;
  reason = '';
  reportBusy = false;
  reportError = '';
  /** Reviews reported in this session: the API has no "reported" flag, so only this session can tell. */
  private reportedIds = new Set<number>();

  /** Ignores the answers of requests that a newer search already replaced. */
  private generation = 0;

  constructor(
    private reviewService: ReviewService,
    private productService: ProductService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadProducts();
    this.loadReviews();
  }

  loadProducts(): void {
    this.loadingProducts = true;
    this.productService.listMine({ limit: 100 }).subscribe({
      next: (page) => {
        this.products = page.items;
        this.loadingProducts = false;
        this.cdr.detectChanges();
      },
      error: () => {
        // The product filter is optional; the list still works without it.
        this.loadingProducts = false;
        this.cdr.detectChanges();
      }
    });
  }

  private query() {
    return { status: this.statusFilter, productId: this.productIdFilter, limit: PAGE_LIMIT };
  }

  clearFilters(): void {
    this.statusFilter = '';
    this.productIdFilter = null;
    this.loadReviews();
  }

  /** Loads the first page for the current filters (replaces the loaded rows). */
  loadReviews(): void {
    const generation = ++this.generation;
    this.loading = true;
    this.error = '';
    this.nextCursor = null;

    this.reviewService.listMine(this.query()).subscribe({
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
        this.error = getErrorMessage(err, 'Error al cargar comentarios');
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
    this.reviewService.listMine({ ...this.query(), after: this.nextCursor }).subscribe({
      next: (page) => {
        if (generation !== this.generation) return;
        this.reviews = [...this.reviews, ...page.items];
        this.nextCursor = page.nextCursor;
        this.loadingMore = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        if (generation !== this.generation) return;
        this.error = getErrorMessage(err, 'Error al cargar más comentarios');
        this.loadingMore = false;
        this.cdr.detectChanges();
      }
    });
  }

  wasReported(review: ReviewCardDto): boolean {
    return this.reportedIds.has(review.id);
  }

  openReport(review: ReviewCardDto): void {
    this.reporting = review;
    this.reason = '';
    this.reportError = '';
    this.reportBusy = false;
  }

  closeReport(): void {
    if (this.reportBusy) return;
    this.reporting = null;
  }

  get canSubmitReport(): boolean {
    return !this.reportBusy && this.reason.trim().length > 0 && this.reason.trim().length <= this.maxReason;
  }

  /** Confirms the report dialog: sends the reason and shows the API result. */
  submitReport(): void {
    const review = this.reporting;
    if (!review || !this.canSubmitReport) return;

    this.reportBusy = true;
    this.reportError = '';
    this.reviewService.report(review.id, this.reason.trim()).subscribe({
      next: () => {
        this.reportedIds.add(review.id);
        this.reportBusy = false;
        this.reporting = null;
        this.notice = 'Reporte enviado. Los administradores revisarán la review; mientras tanto no cambia.';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.reportBusy = false;
        this.reportError = getErrorMessage(err, 'No se pudo enviar el reporte');
        this.cdr.detectChanges();
      }
    });
  }
}
