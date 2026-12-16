import { addDays, previousMonth, shiftMonth, STANDARD_SERVICES } from './bill-model';

test('the default billing month is the previous calendar month', () => {
  expect(previousMonth(new Date(2026, 11, 16))).toBe('2026-11-01');
  expect(previousMonth(new Date(2027, 0, 3))).toBe('2026-12-01');
});

test('months shift across year boundaries', () => {
  expect(shiftMonth('2026-12-01', 1)).toBe('2027-01-01');
  expect(shiftMonth('2027-01-01', -1)).toBe('2026-12-01');
});

test('due dates add calendar days to the issue date', () => {
  expect(addDays('2026-11-27', 11)).toBe('2026-12-08');
});

test('six standard services in printed order', () => {
  expect(STANDARD_SERVICES.map((service) => service.label)).toEqual([
    'Investiciono održavanje',
    'Tekuće održavanje',
    'Naknada za upravljanje',
    'Garaža - tekuće održavanje',
    'Garaža - investiciono održavanje',
    'Zajednička potrošnja',
  ]);
});
