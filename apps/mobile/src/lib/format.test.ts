import { formatChatDay, formatTime, localCalendarDay } from './format';

jest.mock('./i18n', () => ({ __esModule: true, default: { language: 'en' } }));

test('chat day headings switch to a date at seven local calendar days', () => {
  const today = localCalendarDay(new Date(2026, 10, 23, 8));

  expect(formatChatDay(new Date(2026, 10, 23, 1), today)).toBe('Monday');
  expect(formatChatDay(new Date(2026, 10, 17, 1), today)).toBe('Tuesday');
  expect(formatChatDay(new Date(2026, 10, 16, 23, 59), today)).toBe('16 Nov 2026');
});

test('chat uses local midnight to split days and keeps message timestamps time-only', () => {
  const beforeMidnight = new Date(2026, 2, 29, 23, 59);
  const afterMidnight = new Date(2026, 2, 30, 0, 1);

  expect(localCalendarDay(afterMidnight) - localCalendarDay(beforeMidnight)).toBe(1);
  expect(formatTime(afterMidnight.toISOString())).toBe('00:01');
});
