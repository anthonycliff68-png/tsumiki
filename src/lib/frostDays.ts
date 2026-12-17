/**
 * Frost counts days as whole numbers ("n") since a fixed Monday, the way the
 * washi spike did with its sample week. Here n is real: every n is one local
 * calendar date. All maths runs on the YYYY-MM-DD string in UTC, so no
 * timezone or clock change can shift a day.
 */

export const EPOCH = '2020-01-06'; // a Monday, so n % 7 is the weekday (Mon = 0)

const DAY_MS = 86_400_000;
const EPOCH_MS = Date.UTC(2020, 0, 6);

/** Whole days from EPOCH to a "YYYY-MM-DD" local date. */
export function dayNum(localDate: string): number {
  const [y = 0, m = 1, d = 1] = localDate.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - EPOCH_MS) / DAY_MS);
}

/** The "YYYY-MM-DD" for a day number. */
export function localDate(n: number): string {
  return new Date(EPOCH_MS + n * DAY_MS).toISOString().slice(0, 10);
}

/** Local midnight on day n, for display (month names, getDate). */
export function dt(n: number): Date {
  const [y = 0, m = 1, d = 1] = localDate(n).split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Mon = 0 … Sun = 6. */
export function wd(n: number): number {
  return ((n % 7) + 7) % 7;
}

/** Today's day number in a timezone (the profile's), at a given moment. */
export function todayNum(timezone: string, now: Date = new Date()): number {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  } catch {
    parts = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  }
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return dayNum(`${get('year')}-${get('month')}-${get('day')}`);
}

/** Mon-first weekday (0 = Mon) to the database's Sun-first one (0 = Sun). */
export const toDbDay = (mon0: number) => (mon0 + 1) % 7;
/** Database Sun-first weekday to Mon-first. */
export const fromDbDay = (sun0: number) => (sun0 + 6) % 7;
