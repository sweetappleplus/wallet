import { Prisma } from '../generated/prisma/client.js';

/** Exact decimal used for every amount, balance and statistic. */
export const Decimal = Prisma.Decimal;
export type Decimal = Prisma.Decimal;

/** Number of fractional digits every amount is stored and returned with. */
export const MONEY_SCALE = 2;

// Non-negative, up to 16 integer digits (DECIMAL(18,2)) and 2 fractional ones.
const MONEY_PATTERN = /^\d{1,16}(?:\.\d{1,2})?$/;

/**
 * Parses user-supplied money. Returns `null` for anything that is not a
 * non-negative decimal with at most two fractional digits.
 */
export function parseMoney(value: string | number): Decimal | null {
  const text = typeof value === 'number' ? String(value) : value.trim();
  if (!MONEY_PATTERN.test(text)) {
    return null;
  }
  return new Decimal(text);
}

/** Converts a database value (Decimal, numeric string or number) to Decimal. */
export function toDecimal(value: unknown): Decimal {
  if (Decimal.isDecimal(value)) {
    return value;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return new Decimal(value);
  }
  throw new TypeError(`Cannot convert ${typeof value} to Decimal`);
}

/** Renders money with exactly two fractional digits, e.g. "2500.10". */
export function formatMoney(value: unknown): string {
  return toDecimal(value).toFixed(MONEY_SCALE);
}
