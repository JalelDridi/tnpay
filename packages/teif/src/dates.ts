/** Whether the day exists in the calendar. */
export function isRealDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** "2026-12-23" → "231226", or undefined when it is not a real date. */
export function isoToTeif(text: string): string | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return undefined;
  const [, y, m, d] = match as unknown as [string, string, string, string];
  return isRealDate(+y, +m, +d) ? `${d}${m}${y.slice(2)}` : undefined;
}
