import { errorMessageKey } from './errors';

describe('errorMessageKey', () => {
  it('maps database permission errors to a translated message', () => {
    expect(errorMessageKey({ code: '42501', message: 'only hosts can decide' })).toBe('errors:forbidden');
    expect(errorMessageKey({ code: '42501', message: 'this activity is full' })).toBe('errors:full');
    expect(errorMessageKey({ code: '42501', message: 'activity not found' })).toBe('errors:notFound');
  });

  it('maps schema, rate-limit and network failures', () => {
    expect(errorMessageKey({ code: '22023' })).toBe('errors:invalidDetails');
    expect(errorMessageKey({ code: '54000' })).toBe('errors:rateLimit');
    expect(errorMessageKey({ message: 'Network request failed' })).toBe('errors:network');
  });

  it('never exposes unknown server messages', () => {
    expect(errorMessageKey({ message: 'relation "x" does not exist' })).toBe('errors:generic');
    expect(errorMessageKey(null)).toBe('errors:generic');
  });

  it('explains bill generation refusals', () => {
    expect(errorMessageKey({ code: '23505', message: 'Bills already exist for this month' })).toBe('errors:billsExist');
    expect(errorMessageKey({ code: '22023', message: 'A later month already has bills' })).toBe('errors:laterBillsExist');
    expect(errorMessageKey({ code: '22023', message: 'The building street needs a number' })).toBe('errors:streetNumberMissing');
    expect(errorMessageKey({ code: '22023', message: 'Only the latest month can be deleted' })).toBe('errors:latestMonthOnly');
  });
});
