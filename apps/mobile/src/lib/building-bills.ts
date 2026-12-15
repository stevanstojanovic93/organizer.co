const mockBills = [
  { id: 'current-maintenance', monthsAgo: 0, amount: 1850, status: 'unpaid' },
  { id: 'last-month-maintenance', monthsAgo: 1, amount: 1850, status: 'paid' },
  { id: 'earlier-maintenance', monthsAgo: 3, amount: 1700, status: 'paid' },
  { id: 'last-year-maintenance', monthsAgo: 12, amount: 1650, status: 'paid' },
] as const;

export function getBuildingBills(language: string, now = new Date()) {
  if (!__DEV__) return [];

  const locale = language === 'sr-Latn' ? 'sr-Latn-RS' : 'en-GB';
  const monthFormat = new Intl.DateTimeFormat(locale, { month: 'long' });
  const amountFormat = new Intl.NumberFormat(locale, { style: 'currency', currency: 'RSD' });
  const currentYear = now.getFullYear();

  return mockBills.map(({ id, monthsAgo, amount, status }) => {
    const period = new Date(currentYear, now.getMonth() - monthsAgo, 1);
    const year = period.getFullYear();
    const month = monthFormat.format(period);
    const monthName = month.charAt(0).toLocaleUpperCase(locale) + month.slice(1);
    const dateLabel = `${year} ${monthName}`;

    return {
      id,
      label: year === currentYear ? monthName : dateLabel,
      dateLabel,
      amount: amountFormat.format(amount),
      status,
    };
  });
}
