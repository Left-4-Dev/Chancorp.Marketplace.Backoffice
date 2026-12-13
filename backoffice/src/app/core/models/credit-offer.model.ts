/** How often an installment falls due: every month, or every 15 days. */
export type CreditFrequency = 'monthly' | 'biweekly';

/** Credit offer of a provider (Orders API v2). The rate is a percent per installment period (0-100, 2 decimals). */
export interface CreditOfferDto {
  id: number;
  providerId: number;
  name: string;
  installmentsCount: number;
  frequency: CreditFrequency;
  interestRatePercent: number;
  minOrderAmount: number | null;
  isActive: boolean;
}

/** Body of create and update: name (at most 80), 2-36 installments, 0-100 percent, optional minimum order amount. */
export interface CreditOfferInput {
  name: string;
  installmentsCount: number;
  frequency: CreditFrequency;
  interestRatePercent: number;
  minOrderAmount: number | null;
}
