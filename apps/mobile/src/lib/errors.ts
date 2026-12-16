// Maps database / API errors to translated messages. Server error texts are never shown
// to users directly: they are English and may leak internals.

type ErrorKey = 'errors:generic' | 'errors:network' | 'errors:forbidden' | 'errors:notFound' | 'errors:full' | 'errors:rateLimit' | 'errors:invalidDetails' | 'errors:organizationNameTaken'
  | 'errors:billsExist' | 'errors:laterBillsExist' | 'errors:streetNumberMissing' | 'errors:latestMonthOnly';

const billErrors: Record<string, ErrorKey> = {
  'Bills already exist for this month': 'errors:billsExist',
  'A later month already has bills': 'errors:laterBillsExist',
  'The building street needs a number': 'errors:streetNumberMissing',
  'Only the latest month can be deleted': 'errors:latestMonthOnly',
};

export function errorMessageKey(error: unknown): ErrorKey {
  const e = error as { code?: string; message?: string; status?: number } | null;
  if (!e) return 'errors:generic';
  if (e.message?.includes('Network request failed') || e.message?.includes('Failed to fetch')) return 'errors:network';
  if (e.code === '54000' || e.status === 429) return 'errors:rateLimit';
  if (e.code === '23505' && e.message === 'organization_name_taken') return 'errors:organizationNameTaken';
  const billError = e.message ? billErrors[e.message] : undefined;
  if (billError) return billError;
  if (e.code === '22023') return 'errors:invalidDetails';
  if (e.code === '42501') {
    if (e.message?.includes('full')) return 'errors:full';
    if (e.message?.includes('not found')) return 'errors:notFound';
    return 'errors:forbidden';
  }
  if (e.code === 'PGRST116') return 'errors:notFound';
  return 'errors:generic';
}
