// Exact integer money arithmetic. All amounts are integer minor units (cents);
// rates are integer basis points. Never use floats for accounting.

export const BPS_DENOMINATOR = 10_000;

export function assertCents(value: number, label = "amount"): number {
  if (!Number.isSafeInteger(value)) throw new Error(`${label} must be an integer number of cents`);
  return value;
}

export function assertBps(value: number, label = "rate"): number {
  if (!Number.isInteger(value) || value < 0 || value > BPS_DENOMINATOR) {
    throw new Error(`${label} must be an integer between 0 and ${BPS_DENOMINATOR} basis points`);
  }
  return value;
}

/** Applies a basis-point rate to a non-negative amount, rounding half up. */
export function applyBps(amountCents: number, rateBps: number): number {
  assertCents(amountCents);
  assertBps(rateBps);
  if (amountCents < 0) throw new Error("applyBps expects a non-negative amount");
  return Math.floor((amountCents * rateBps + BPS_DENOMINATOR / 2) / BPS_DENOMINATOR);
}

/**
 * Portion of `total` attributable to `part` units out of `whole`, after `already` units
 * have been allocated. Successive calls sum exactly to `total` when all units are allocated.
 */
export function allocateProRata(total: number, whole: number, already: number, part: number): number {
  assertCents(total);
  if (!Number.isInteger(whole) || whole <= 0) throw new Error("whole must be a positive integer");
  if (already < 0 || part < 0 || already + part > whole) throw new Error("invalid allocation range");
  const before = Math.floor((total * already) / whole);
  const after = Math.floor((total * (already + part)) / whole);
  return after - before;
}

/** Splits `total` across weights so the parts sum exactly to `total` (largest remainder). */
export function splitByWeights(total: number, weights: number[]): number[] {
  assertCents(total);
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const floors = raw.map(Math.floor);
  let remainder = total - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac);
  for (const { i } of order) {
    if (remainder <= 0) break;
    floors[i] += 1;
    remainder -= 1;
  }
  return floors;
}

export function formatMoney(cents: number, currency = "USD", locale = "en-US"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);
}

/** Parses a user-entered decimal string like "19.99" into cents without float error. */
export function parseMoneyInput(input: string): number {
  const trimmed = input.trim().replace(/[$,\s]/g, "");
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) throw new Error("Enter an amount like 19.99");
  const whole = Number(match[1]);
  const frac = Number((match[2] ?? "").padEnd(2, "0"));
  return whole * 100 + frac;
}

export function bpsToPercentLabel(bps: number): string {
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  return frac === 0 ? `${whole}%` : `${whole}.${String(frac).padStart(2, "0").replace(/0$/, "")}%`;
}
