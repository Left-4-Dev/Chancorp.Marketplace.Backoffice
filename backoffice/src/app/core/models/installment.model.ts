/** Orders API v2 installments, receipts and recorded payments (`sales` schema). Amounts are decimals; dates are `yyyy-MM-dd` or ISO instants. */

import { InstallmentStatus } from './order.model';

export type ReceiptStatus = 'submitted' | 'accepted' | 'rejected' | string;

/** Row of `GET api/providers/me/installments`: an installment of one of the provider's credit plans. */
export interface InstallmentCardDto {
  id: number;
  creditPlanId: number;
  orderId: number;
  orderNumber: string;
  number: number;
  /** `yyyy-MM-dd`. */
  dueDate: string;
  amount: number;
  paidAmount: number;
  status: InstallmentStatus;
  clientName: string;
  /** Only in the admin list (`GET api/installments`). */
  providerId?: number;
  providerName?: string | null;
}

/** Filters of `GET api/providers/me/installments`. No status means the open ones (not paid). */
export interface InstallmentListQuery {
  status?: InstallmentStatus | '';
  after?: string | number | null;
  limit?: number;
}

/** Filters of the admin list `GET api/installments` (all providers). No status means the open ones. */
export interface AdminInstallmentListQuery extends InstallmentListQuery {
  providerId?: number | null;
}

/** `GET api/installments/{id}`: the installment with the order it belongs to. */
export interface InstallmentViewDto extends InstallmentCardDto {
  providerOrderId: number;
  paidAt: string | null;
}

/** A payment receipt of an installment. Recorded payments are created `accepted`; client uploads are `submitted`. */
export interface ReceiptDto {
  id: number;
  creditInstallmentId: number;
  amount: number;
  /** `yyyy-MM-dd`. */
  paidOn: string;
  paymentMethodCode: string;
  status: ReceiptStatus;
  hasFile: boolean;
  reviewedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

/** Body of `POST api/installments/{id}/payments`: a payment seen outside the system. `reference` is optional. */
export interface RecordPaymentRequest {
  amount: number;
  /** `yyyy-MM-dd`. */
  paidOn: string;
  paymentMethodCode: string;
  reference?: string | null;
}

/** Body of `POST api/receipts/{id}/reject`: at most 300 characters. */
export interface ReceiptRejectRequest {
  reason: string;
}

/** Signed, short-lived URL of a receipt file (`GET api/receipts/{id}/file-url`). */
export interface ReceiptFileUrlDto {
  url: string;
  expiresAt: string;
}

/** Row of `GET api/payment-methods` (public). `provider_credit` is never listed. */
export interface PaymentMethodDto {
  code: string;
  name: string;
  kind: string;
  supportsInstallments: boolean;
}
