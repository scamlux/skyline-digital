/** Tashkent calendar days (UTC+5, no DST). All IG days are Tashkent days. */
const OFFSET_MS = 5 * 3600_000;

/** YYYY-MM-DD of the Tashkent day containing `ms`. */
export function tashkentDay(ms: number): string {
  return new Date(ms + OFFSET_MS).toISOString().slice(0, 10);
}

/** Unix seconds of 00:00 Tashkent on `day`. */
export function dayStartUnix(day: string): number {
  return Math.floor((Date.parse(`${day}T00:00:00Z`) - OFFSET_MS) / 1000);
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Whole days from a to b (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}
