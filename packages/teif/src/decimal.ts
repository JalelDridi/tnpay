/** Amounts in a file carry up to 5 decimals: read them as integers of 0.00001. */
export const SCALE = 100_000n;

export function parseDecimal(text: string): bigint | undefined {
  const match = /^(-?)([0-9]{1,15})(?:\.([0-9]{1,5}))?$/.exec(text);
  if (!match) return undefined;
  const units =
    BigInt(match[2]!) * SCALE + BigInt((match[3] ?? "").padEnd(5, "0"));
  return match[1] ? -units : units;
}

/** Rounds half away from zero. The divisor must be positive. */
export function divideRounded(value: bigint, divisor: bigint): bigint {
  const abs = value < 0n ? -value : value;
  const rounded = (abs * 2n + divisor) / (divisor * 2n);
  return value < 0n ? -rounded : rounded;
}

/** 1964500n → "1964.500" */
export function formatMillimes(millimes: bigint): string {
  const abs = millimes < 0n ? -millimes : millimes;
  return `${millimes < 0n ? "-" : ""}${abs / 1000n}.${String(abs % 1000n).padStart(3, "0")}`;
}

/** A file amount shown with three decimals, as people write dinars. */
export const formatUnits = (units: bigint) =>
  formatMillimes(divideRounded(units, 100n));
