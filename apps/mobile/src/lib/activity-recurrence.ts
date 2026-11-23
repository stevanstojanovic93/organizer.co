export const recurrenceModes = ['none', 'daily', 'weekly', 'monthly', 'weekdays'] as const;
export type RecurrenceMode = typeof recurrenceModes[number];
export const maximumOccurrences = 52;

/** Keep the local start time across daylight-saving changes. */
export function occurrenceDates(start: Date, mode: RecurrenceMode, count: number, weekdays: number[]): Date[] {
  if (mode === 'none') return [start];
  if (!Number.isInteger(count) || count < 2 || count > maximumOccurrences || (mode === 'weekdays' && !weekdays.includes(start.getDay()))) {
    throw new RangeError('Invalid recurrence');
  }
  const dates = [start];
  let offset = 0;
  while (dates.length < count) {
    const date = new Date(start);
    if (mode === 'monthly') {
      date.setDate(1);
      date.setMonth(start.getMonth() + ++offset);
      const endOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
      date.setDate(Math.min(start.getDate(), endOfMonth));
    } else {
      offset += mode === 'weekly' ? 7 : 1;
      date.setDate(start.getDate() + offset);
      if (mode === 'weekdays' && !weekdays.includes(date.getDay())) continue;
    }
    dates.push(date);
  }
  return dates;
}
