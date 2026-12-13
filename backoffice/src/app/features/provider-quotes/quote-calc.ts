import { QuoteFrequency, QuoteInstallmentDto } from '../../core/models';

/**
 * Display-only preview of a proposal. The Orders API is the source of truth for taxes, totals and
 * installments: these helpers mirror its rules (rates as fractions, half away from zero, simple interest
 * per period, the last installment absorbs the residue) so the provider sees an estimate while typing.
 */

/** Rounds to 2 decimals, half away from zero. */
export function round2(value: number): number {
  const rounded = Math.round((Math.abs(value) + 1e-9) * 100) / 100;
  return value < 0 ? -rounded : rounded;
}

export interface PreviewLine {
  quantity: number;
  /** Price as typed by the provider (net or gross depending on `pricesIncludeTax`). */
  price: number;
}

export interface PreviewResult {
  subtotal: number;
  taxTotal: number;
  total: number;
  /** Estimated line totals, in line order. */
  lineTotals: number[];
}

/** Subtotal, tax and total of the typed prices. `taxRate` is a fraction (`0.18`). */
export function previewTotals(lines: PreviewLine[], taxRate: number, shipping: number, pricesIncludeTax: boolean): PreviewResult {
  let subtotal = 0;
  let taxTotal = 0;
  const lineTotals: number[] = [];

  for (const line of lines) {
    if (pricesIncludeTax) {
      const unit = round2(line.price / (1 + taxRate));
      const lineTotal = round2(line.quantity * line.price);
      const net = round2(line.quantity * unit);
      subtotal += net;
      taxTotal += round2(lineTotal - net);
      lineTotals.push(lineTotal);
    } else {
      const net = round2(line.quantity * line.price);
      const tax = round2(line.quantity * line.price * taxRate);
      subtotal += net;
      taxTotal += tax;
      lineTotals.push(round2(net + tax));
    }
  }

  subtotal = round2(subtotal);
  taxTotal = round2(taxTotal);
  return { subtotal, taxTotal, total: round2(subtotal + taxTotal + shipping), lineTotals };
}

export interface PreviewCredit {
  interest: number;
  totalWithInterest: number;
  installmentAmount: number;
  installments: QuoteInstallmentDto[];
}

/** Adds `periods` months or fortnights to a `yyyy-MM-dd` date, anchored to the first date (31 Dec + 2 months = 28 Feb). */
function addPeriods(firstDate: string, frequency: QuoteFrequency, periods: number): string {
  const [year, month, day] = firstDate.split('-').map(Number);
  if (frequency === 'biweekly') {
    return new Date(Date.UTC(year, month - 1, day + 14 * periods)).toISOString().slice(0, 10);
  }
  const target = new Date(Date.UTC(year, month - 1 + periods, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

/** Equal installments of `total` with simple interest per period (`interestPercent` per installment period). */
export function previewCredit(
  total: number,
  count: number,
  frequency: QuoteFrequency,
  interestPercent: number,
  firstDueDate: string
): PreviewCredit {
  const interest = round2(total * (interestPercent / 100) * count);
  const totalWithInterest = round2(total + interest);
  const installmentAmount = round2(totalWithInterest / count);
  const installments: QuoteInstallmentDto[] = [];
  let paid = 0;

  for (let k = 1; k <= count; k++) {
    const amount = k === count ? round2(totalWithInterest - paid) : installmentAmount;
    paid = round2(paid + amount);
    installments.push({ number: k, dueDate: addPeriods(firstDueDate, frequency, k - 1), amount });
  }
  return { interest, totalWithInterest, installmentAmount, installments };
}
