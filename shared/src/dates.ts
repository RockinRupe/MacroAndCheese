/**
 * Dates are stored as 'YYYY-MM-DD' strings in LOCAL time, never as UTC timestamps.
 *
 * A meal eaten at 9pm belongs to that day, and `new Date().toISOString()` would file it
 * under tomorrow for anyone west of UTC. Everything day-scoped in this app goes through
 * these helpers.
 */

export type DateStr = string; // 'YYYY-MM-DD'

export function todayStr(now: Date = new Date()): DateStr {
  return toDateStr(now);
}

export function toDateStr(d: Date): DateStr {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Parse 'YYYY-MM-DD' as local midnight (not UTC midnight). */
export function fromDateStr(s: DateStr): Date {
  const parts = s.split('-').map(Number);
  const [y = 1970, m = 1, d = 1] = parts;
  return new Date(y, m - 1, d);
}

export function addDays(s: DateStr, delta: number): DateStr {
  const d = fromDateStr(s);
  d.setDate(d.getDate() + delta);
  return toDateStr(d);
}

export function daysBetween(a: DateStr, b: DateStr): number {
  const ms = fromDateStr(b).getTime() - fromDateStr(a).getTime();
  return Math.round(ms / 86_400_000);
}

export function isDateStr(s: unknown): s is DateStr {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

/** The current local time as 'HH:MM', 24-hour — the shape `<input type="time">` uses. */
export function nowTimeStr(now: Date = new Date()): string {
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

/** '07:05' -> '7:05 am', '19:30' -> '7:30 pm'. */
export function friendlyTime(t: string): string {
  const [h = 0, m = 0] = t.split(':').map(Number);
  const suffix = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

const WEEKDAYS =['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Always an absolute date: 'Tue, Mar 4'. Use where a relative word would be wrong — a
 * week starting "Yesterday" reads as nonsense even when it is technically true.
 */
export function shortDate(s: DateStr, today: DateStr = todayStr()): string {
  const d = fromDateStr(s);
  const weekday = WEEKDAYS[d.getDay()] ?? '';
  const month = MONTHS[d.getMonth()] ?? '';
  const base = `${weekday.slice(0, 3)}, ${month} ${d.getDate()}`;
  return d.getFullYear() === fromDateStr(today).getFullYear()
    ? base
    : `${base}, ${d.getFullYear()}`;
}

/** 'Today' / 'Yesterday' / 'Tue, Mar 4' — what you want at the top of a day view. */
export function friendlyDate(s: DateStr, today: DateStr = todayStr()): string {
  const delta = daysBetween(s, today);
  if (delta === 0) return 'Today';
  if (delta === 1) return 'Yesterday';
  if (delta === -1) return 'Tomorrow';
  return shortDate(s, today);
}
