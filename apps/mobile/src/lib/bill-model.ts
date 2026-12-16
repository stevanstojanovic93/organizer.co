import type { Tables } from '@organizer/schemas';

export type BuildingApartment = Tables<'building_apartments'>;
export type BuildingBill = Tables<'building_bills'>;
export type BillLine = { label: string; quantity: number; unit: string; price: number; amount: number };
export type ServiceBasis = 'one' | 'area' | 'parking' | 'parking_one';
export type ServiceInput = { label: string; unit: string; price: number; basis: ServiceBasis; apartmentIds: string[] | null };

/** The six monthly services, in the order they print on the invoice. */
export const STANDARD_SERVICES: readonly Omit<ServiceInput, 'price' | 'apartmentIds'>[] = [
  { label: 'Investiciono održavanje', unit: 'M2', basis: 'area' },
  { label: 'Tekuće održavanje', unit: 'KOM', basis: 'one' },
  { label: 'Naknada za upravljanje', unit: 'KOM', basis: 'one' },
  { label: 'Garaža - tekuće održavanje', unit: 'KOM', basis: 'parking_one' },
  { label: 'Garaža - investiciono održavanje', unit: 'KOM', basis: 'parking' },
  { label: 'Zajednička potrošnja', unit: 'KOM', basis: 'one' },
];

const pad = (value: number) => String(value).padStart(2, '0');
const isoDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const parseDate = (value: string) => {
  const [year = 1970, month = 1, day = 1] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};

/** First day of the month before `now`, as YYYY-MM-01. */
export function previousMonth(now = new Date()) {
  return isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1));
}

export function shiftMonth(period: string, months: number) {
  const date = parseDate(period);
  return isoDate(new Date(date.getFullYear(), date.getMonth() + months, 1));
}

export function addDays(date: string, days: number) {
  const value = parseDate(date);
  return isoDate(new Date(value.getFullYear(), value.getMonth(), value.getDate() + days));
}

export function today(now = new Date()) {
  return isoDate(now);
}

export function billLines(bill: Pick<BuildingBill, 'lines'>): BillLine[] {
  return Array.isArray(bill.lines) ? (bill.lines as BillLine[]) : [];
}

export function displayDate(date: string) {
  return date.split('-').reverse().join('.');
}

/** Parses DD.MM.YYYY (day and month may be one digit) to YYYY-MM-DD, or null when it is not a real date. */
export function parseDisplayDate(value: string) {
  const match = value.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match.map(Number) as [number, number, number, number];
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return isoDate(date);
}
