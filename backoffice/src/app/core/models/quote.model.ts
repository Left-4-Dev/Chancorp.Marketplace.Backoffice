/** Orders API v2 quotes (`sales` schema). Amounts are decimals in the quote currency; dates are `yyyy-MM-dd` or ISO instants. */

export type QuoteStatus = 'requested' | 'proposed' | 'accepted' | 'rejected' | 'declined' | 'cancelled' | 'expired';

export type QuotePaymentType = 'cash' | 'credit';

export type QuoteFrequency = 'monthly' | 'biweekly';

/** Card of `GET api/providers/me/quotes`. The last three fields come from the current proposal (null while nothing was proposed). */
export interface QuoteCardDto {
  id: number;
  quoteNumber: string | null;
  status: QuoteStatus;
  clientId: number;
  clientName: string;
  providerId: number;
  currencyCode: string;
  /** Number of requested lines (variants). */
  itemCount: number;
  currentVersion: number | null;
  currentTotal: number | null;
  validUntil: string | null;
  createdAt: string;
}

/** Filters of `GET api/providers/me/quotes`. */
export interface QuoteListQuery {
  status?: QuoteStatus | '';
  after?: string | number | null;
  limit?: number;
}

/** A requested line with the current catalog data of its variant. */
export interface QuoteItemDto {
  id: number;
  variantId: number;
  productId: number | null;
  productName: string | null;
  variantLabel: string | null;
  sku: string | null;
  imageUrl: string | null;
  quantity: number;
}

/** A priced line of a proposal. `unitPrice` is tax-excluded; `taxRate` is a fraction (`0.1800` = 18%). */
export interface QuoteProposalItemDto {
  quoteItemId: number;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
}

export interface QuoteInstallmentDto {
  number: number;
  dueDate: string;
  amount: number;
}

/** Custom installment terms of a proposal and the schedule the client would pay. `interestRatePercent` is per installment period. */
export interface QuoteCreditDto {
  installmentsCount: number;
  frequency: QuoteFrequency;
  interestRatePercent: number;
  firstDueDate: string;
  financed: number;
  interest: number;
  totalWithInterest: number;
  installmentAmount: number;
  installments: QuoteInstallmentDto[];
}

/** One provider answer (a version). `total = subtotal + taxTotal + shippingTotal`; `credit` is null for cash. */
export interface QuoteProposalDto {
  id: number;
  version: number;
  providerMessage: string | null;
  subtotal: number;
  taxTotal: number;
  shippingTotal: number;
  total: number;
  validUntil: string;
  paymentType: QuotePaymentType;
  credit: QuoteCreditDto | null;
  createdAt: string;
  items: QuoteProposalItemDto[];
}

/** `GET api/quotes/{id}` and the answer of every quote action. `proposals` lists every version, oldest first. */
export interface QuoteViewDto {
  id: number;
  quoteNumber: string | null;
  status: QuoteStatus;
  clientId: number;
  clientName: string;
  providerId: number;
  currencyCode: string;
  clientMessage: string | null;
  closeReason: string | null;
  acceptedProposalId: number | null;
  orderId: number | null;
  currentVersion: number | null;
  createdAt: string;
  closedAt: string | null;
  items: QuoteItemDto[];
  proposals: QuoteProposalDto[];
}
