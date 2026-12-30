// All money is BigInt. Local currency is in minor units (kobo, cents).
// Dollars are in micro-dollars, so 1_000_000n is $1.
export const USD = 1_000_000n;

export const usd = dollars => BigInt(Math.round(dollars * 1e6));

/** Parses text like "1,250.50" into minor units. Throws on anything unclear. */
export function parseAmount(text, decimals = 2) {
  const clean = String(text).trim();
  const match = /^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d+))?$/.exec(clean);
  if (!match) throw new RangeError("Enter an amount using numbers only.");
  const fraction = match[2] ?? "";
  if (fraction.length > decimals) throw new RangeError(`Use at most ${decimals} decimal places.`);
  const minor = BigInt(match[1].replaceAll(",", "") + fraction.padEnd(decimals, "0"));
  if (minor <= 0n) throw new RangeError("Enter an amount above zero.");
  return minor;
}

/** Local minor units to micro-dollars, rounded down. */
export const toUsd = (minor, currency) =>
  (minor * USD * USD) / (10n ** BigInt(currency.decimals) * currency.perUsd);

/** Micro-dollars to local minor units, rounded down so we never promise too much. */
export const fromUsd = (amount, currency) =>
  (amount * currency.perUsd * 10n ** BigInt(currency.decimals)) / (USD * USD);

/** A fee in basis points, rounded up. */
export const feeBps = (amount, bps) => (amount * BigInt(bps) + 9_999n) / 10_000n;

export const min = (a, b) => (a < b ? a : b);
export const max = (a, b) => (a > b ? a : b);

export function format(minor, decimals = 2) {
  const sign = minor < 0n ? "-" : "";
  const digits = (minor < 0n ? -minor : minor).toString().padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals).replace(/\B(?=(\d{3})+$)/g, ",");
  return sign + whole + (decimals ? `.${digits.slice(-decimals)}` : "");
}

/** Micro-dollars as "$1,234.56", rounded to the nearest cent. */
export function formatUsd(amount) {
  const size = amount < 0n ? -amount : amount;
  return `${amount < 0n ? "-" : ""}$${format((size + 5_000n) / 10_000n)}`;
}
