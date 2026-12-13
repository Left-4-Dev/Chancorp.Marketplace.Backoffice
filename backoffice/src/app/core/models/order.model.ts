/** Orders API v2 (`sales` schema). Amounts are decimals in the order currency; ids are numbers. */

/** Status of a whole order (derived from its provider orders). */
export type OrderStatus = 'placed' | 'payment_confirmed' | 'completed' | 'cancelled' | 'refunded';

/** Status of one provider's part of an order. */
export type ProviderOrderStatus =
  | 'pending'
  | 'accepted'
  | 'preparing'
  | 'shipped'
  | 'delivered'
  | 'returned'
  | 'rejected'
  | 'cancelled';

export type PaymentStatus = 'pending' | 'authorized' | 'captured' | 'failed' | 'refunded';

/** Provider-order status changes: `POST api/provider-orders/{id}/{action}`. */
export type ProviderOrderAction = 'accept' | 'reject' | 'prepare' | 'ship' | 'deliver' | 'return' | 'cancel';

/** Card of `GET api/orders` (admin). `itemCount` is the number of units bought. */
export interface OrderCardDto {
  id: number;
  orderNumber: string;
  status: OrderStatus;
  placedAt: string;
  grandTotal: number;
  currencyCode: string;
  providerCount: number;
  itemCount: number;
}

/**
 * Card of `GET api/providers/me/orders`: one provider order of the caller.
 * `id` is the provider order (target of the status changes); `orderId` is the order to read with `GET api/orders/{id}`.
 */
export interface ProviderOrderCardDto {
  id: number;
  orderId: number;
  orderNumber: string;
  clientName: string;
  status: ProviderOrderStatus;
  total: number;
  currencyCode: string;
  /** True when the part has a captured payment. */
  paid: boolean;
  createdAt: string;
}

/** Filters of `GET api/orders` (admin). `from` / `to` are inclusive Lima dates (`yyyy-MM-dd`). */
export interface OrderListQuery {
  status?: OrderStatus | '';
  clientId?: number | null;
  providerId?: number | null;
  from?: string;
  to?: string;
  after?: string | number | null;
  limit?: number;
}

/** Filters of `GET api/providers/me/orders`. */
export interface ProviderOrderListQuery {
  status?: ProviderOrderStatus | '';
  from?: string;
  to?: string;
  after?: string | number | null;
  limit?: number;
}

/** A bought line; what the customer paid is `lineTotal` (tax included). */
export interface OrderItemDto {
  id: number;
  variantId: number;
  productName: string;
  variantLabel: string | null;
  sku: string;
  brandName: string | null;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
}

export interface PaymentDto {
  id: number;
  paymentMethodCode: string;
  status: PaymentStatus;
  amount: number;
  currencyCode: string;
  paidAt: string | null;
}

export type InstallmentStatus = 'pending' | 'overdue' | 'partially_paid' | 'under_review' | 'paid' | string;

export interface CreditInstallmentDto {
  id: number;
  number: number;
  /** `yyyy-MM-dd`. */
  dueDate: string;
  amount: number;
  paidAmount: number;
  status: InstallmentStatus;
}

/** Provider credit of a provider order (read-only here; installments are managed in phase 2). */
export interface CreditPlanDto {
  id: number;
  creditOfferId: number | null;
  installmentsCount: number;
  frequency: 'monthly' | 'biweekly' | string;
  /** Percent per installment period. */
  interestRatePercent: number;
  financedAmount: number;
  interestAmount: number;
  totalAmount: number;
  installmentAmount: number;
  firstDueDate: string;
  status: string;
  installments: CreditInstallmentDto[];
}

export interface ProviderOrderDto {
  id: number;
  providerId: number;
  status: ProviderOrderStatus;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  shippingTotal: number;
  total: number;
  items: OrderItemDto[];
  payments: PaymentDto[];
  creditPlan: CreditPlanDto | null;
}

/**
 * Order detail (`GET api/orders/{id}` and the answer of every status change). A provider only gets its own provider
 * order, and the totals are that part's. `shippingAddress` and `billingInfo` are snapshots taken at checkout.
 */
export interface OrderDetailDto {
  id: number;
  orderNumber: string | null;
  status: OrderStatus;
  currencyCode: string;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  shippingTotal: number;
  grandTotal: number;
  shippingAddress: OrderAddressSnapshot;
  billingInfo: OrderBillingSnapshot;
  notes: string | null;
  placedAt: string;
  providerOrders: ProviderOrderDto[];
}

/** Address copied into the order at checkout (`{}` when the order has none). */
export interface OrderAddressSnapshot {
  addressId?: number;
  label?: string | null;
  recipientName?: string | null;
  phone?: string | null;
  countryId?: number;
  regionId?: number | null;
  line1?: string | null;
  line2?: string | null;
  postalCode?: string | null;
  reference?: string | null;
}

/** Optional billing data copied into the order at checkout (`{}` when none was given). */
export interface OrderBillingSnapshot {
  documentTypeId?: number;
  documentNumber?: string;
  name?: string;
  address?: string;
  email?: string;
}

/** Body of `reject`, `cancel` and the other status changes: the optional reason (at most 300 characters). */
export interface TransitionRequest {
  reason?: string | null;
}

/** Body of `ship`: `carrier` is required (at most 60 characters). */
export interface ShipRequest {
  carrier: string;
  /** At most 100 characters. */
  trackingNumber?: string | null;
  /** `yyyy-MM-dd`. */
  estimatedDeliveryDate?: string | null;
  reason?: string | null;
}

/** Body of `payment/confirm`: voucher or operation number (at most 100 characters). */
export interface PaymentConfirmRequest {
  reference?: string | null;
}
