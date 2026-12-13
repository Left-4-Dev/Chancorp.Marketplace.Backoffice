import { CreditFrequency } from '../../core/models';

/** Spanish labels of the offer frequencies. Unknown values fall back to the raw code. */
export const CREDIT_FREQUENCY_LABELS: Record<CreditFrequency, string> = {
  monthly: 'Mensual',
  biweekly: 'Quincenal'
};

export function creditFrequencyLabel(frequency: string): string {
  return CREDIT_FREQUENCY_LABELS[frequency as CreditFrequency] ?? frequency;
}

/** Same limits as the Orders API validation. */
export const CREDIT_OFFER_LIMITS = {
  nameMax: 80,
  installmentsMin: 2,
  installmentsMax: 36,
  rateMin: 0,
  rateMax: 100,
  amountMax: 9_999_999_999.99
} as const;
