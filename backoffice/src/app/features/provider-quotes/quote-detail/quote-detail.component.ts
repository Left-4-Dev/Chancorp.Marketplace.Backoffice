import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { QuoteItemDto, QuoteProposalDto, QuoteViewDto } from '../../../core/models';
import { QuoteService } from '../../../core/services';
import { getErrorCode, getErrorMessage } from '../../../core/utils/http-error';
import { FREQUENCY_LABELS, labelOf } from '../../orders/order-labels';
import { canAnswer, QUOTE_PAYMENT_LABELS, QUOTE_STATUS_LABELS, quoteErrorMessage, quoteStatusClass } from '../quote-labels';

/**
 * Quote detail (`provider/quotes/:id`): client request, requested items and the history of proposal versions.
 * With route `data.scope: 'admin'` (`quotes/:id`) it is read-only: no proposal form and no decline.
 */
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
  success = '';

  /** Decline panel (reason is optional, at most 300 characters). */
  declining = false;
  declineReason = '';
  declineSubmitting = false;

  /** Admin mode: read-only view of any provider's quote. */
  readonly admin: boolean;
  /** Where "Volver" goes and where the generated order is linked. */
  readonly listLink: string;
  readonly ordersLink: string;

  readonly statusClass = quoteStatusClass;
  private routeSub?: Subscription;

  constructor(
    private route: ActivatedRoute,
    private quoteService: QuoteService,
    private cdr: ChangeDetectorRef
  ) {
    this.admin = this.route.snapshot.data['scope'] === 'admin';
    this.listLink = this.admin ? '/quotes' : '/provider/quotes';
    this.ordersLink = this.admin ? '/orders' : '/provider/search-orders';
  }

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

  load(id: number, errorAfterLoad = ''): void {
    this.loading = true;
    this.error = '';
    this.quoteService.getById(id).subscribe({
      next: (quote) => {
        this.quote = quote;
        this.loading = false;
        this.error = errorAfterLoad;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cargar la cotización');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** The provider (never the admin) may send a (new version of the) proposal or decline while the quote is `requested` or `proposed`. */
  get canAnswer(): boolean {
    return !this.admin && !!this.quote && canAnswer(this.quote.status);
  }

  /** The form sent a proposal: show the server's quote (new version) and confirm. */
  onProposalSent(quote: QuoteViewDto): void {
    this.quote = quote;
    this.declining = false;
    this.error = '';
    this.success = `Propuesta enviada: versión ${quote.currentVersion}. El cliente fue notificado.`;
    this.cdr.detectChanges();
  }

  /** The quote changed state while the provider was answering: reload it and explain. */
  onStale(message: string): void {
    this.success = '';
    if (this.quote) this.load(this.quote.id, message);
  }

  openDecline(): void {
    this.declining = true;
    this.declineReason = '';
  }

  confirmDecline(): void {
    if (!this.quote || this.declineSubmitting) return;
    const reason = this.declineReason.trim();
    if (reason.length > 300) {
      this.error = 'El motivo no puede superar los 300 caracteres.';
      return;
    }

    this.declineSubmitting = true;
    this.error = '';
    this.quoteService.decline(this.quote.id, reason ? { reason } : {}).subscribe({
      next: (quote) => {
        this.quote = quote;
        this.declining = false;
        this.declineSubmitting = false;
        this.success = 'Cotización declinada. El cliente fue notificado.';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.declineSubmitting = false;
        const message = quoteErrorMessage(err, 'No se pudo declinar la cotización');
        if (getErrorCode(err) === 'quote_status_change_not_allowed' && this.quote) {
          this.declining = false;
          this.load(this.quote.id, message);
        } else {
          this.error = message;
        }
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
