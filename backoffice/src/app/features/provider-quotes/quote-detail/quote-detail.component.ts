import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { QuoteItemDto, QuoteProposalDto, QuoteViewDto } from '../../../core/models';
import { QuoteService } from '../../../core/services';
import { getErrorMessage } from '../../../core/utils/http-error';
import { FREQUENCY_LABELS, labelOf } from '../../orders/order-labels';
import { QUOTE_PAYMENT_LABELS, QUOTE_STATUS_LABELS, quoteStatusClass } from '../quote-labels';

/** Quote detail (`provider/quotes/:id`): client request, requested items and the history of proposal versions. */
@Component({
  selector: 'app-quote-detail',
  templateUrl: './quote-detail.component.html',
  styleUrls: ['./quote-detail.component.scss'],
  standalone: false
})
export class QuoteDetailComponent implements OnInit, OnDestroy {
  quote: QuoteViewDto | null = null;
  loading = false;
  error = '';

  readonly statusClass = quoteStatusClass;
  private routeSub?: Subscription;

  constructor(
    private route: ActivatedRoute,
    private quoteService: QuoteService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.routeSub = this.route.paramMap.subscribe(params => {
      const id = Number(params.get('id'));
      this.quote = null;
      if (!Number.isInteger(id) || id <= 0) {
        this.error = 'El identificador de la cotización no es válido.';
        return;
      }
      this.load(id);
    });
  }

  ngOnDestroy(): void {
    this.routeSub?.unsubscribe();
  }

  load(id: number): void {
    this.loading = true;
    this.error = '';
    this.quoteService.getById(id).subscribe({
      next: (quote) => {
        this.quote = quote;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cargar la cotización');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Versions newest first; the first one is the current proposal. */
  get proposalsNewestFirst(): QuoteProposalDto[] {
    return [...(this.quote?.proposals ?? [])].sort((a, b) => b.version - a.version);
  }

  itemOf(quoteItemId: number): QuoteItemDto | undefined {
    return this.quote?.items.find(item => item.id === quoteItemId);
  }

  itemName(quoteItemId: number): string {
    const item = this.itemOf(quoteItemId);
    if (!item) return `Producto #${quoteItemId}`;
    return item.productName || `Variante #${item.variantId}`;
  }

  statusLabel(status: string): string {
    return labelOf(QUOTE_STATUS_LABELS, status);
  }

  paymentLabel(type: string): string {
    return labelOf(QUOTE_PAYMENT_LABELS, type);
  }

  frequencyLabel(frequency: string): string {
    return labelOf(FREQUENCY_LABELS, frequency);
  }
}
