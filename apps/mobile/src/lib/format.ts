import i18n from '@/lib/i18n';

const wholeAmountFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function formatWholeAmount(amount: number, currency: string) {
  return `${wholeAmountFormat.format(amount)} ${currency}`;
}

function locale() {
  return i18n.language === 'sr-Latn' ? 'sr-Latn-RS' : 'en-GB';
}

/** "Fri 21 Nov, 16:00" in the user's language. */
export function formatDateTime(iso: string | Date) {
  return new Intl.DateTimeFormat(locale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(typeof iso === 'string' ? new Date(iso) : iso);
}

export function formatTime(iso: string) {
  return new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function formatDate(iso: string) {
  return new Intl.DateTimeFormat(locale(), { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso));
}

export function formatActivityTitle(title: string, startsAt: string | null) {
  if (!startsAt) return title;
  const timeSuffix = ` at ${formatTime(startsAt)}`;
  return title.endsWith(timeSuffix) && title.length > timeSuffix.length
    ? title.slice(0, -timeSuffix.length)
    : title;
}

/** A local calendar day expressed in UTC so adjacent days stay one day apart across DST. */
export function localCalendarDay(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
}

export function formatChatDay(date: Date, today: number) {
  const age = today - localCalendarDay(date);
  const options: Intl.DateTimeFormatOptions = age >= 0 && age <= 6
    ? { weekday: 'long' }
    : { day: 'numeric', month: 'short', year: 'numeric' };
  return new Intl.DateTimeFormat(locale(), options).format(date);
}

/** "2026-11-21 16:00" in local time, the format the date field accepts. */
export function toLocalInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Parses "YYYY-MM-DD HH:MM" (or the web input's "YYYY-MM-DDTHH:MM") as local time. */
export function parseLocalInput(text: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number) as [number, number, number, number, number, number];
  const date = new Date(y, mo - 1, d, h, mi);
  return date.getMonth() === mo - 1 && date.getDate() === d ? date : null;
}
