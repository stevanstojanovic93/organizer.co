// Verifies that an organization controls an email domain by checking a DNS TXT record:
//   organizer-verification=<verification_token>
// Only org admins may call it; the caller's JWT is used to check that through RLS.

import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const url = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return new Response('unauthorized', { status: 401 });

  const { domainId } = await req.json().catch(() => ({}));
  if (typeof domainId !== 'string') return Response.json({ error: 'domainId is required' }, { status: 400 });

  // As the caller: RLS only returns the row to admins of its organization.
  const asUser = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
  const { data: domain, error } = await asUser
    .from('organization_domains')
    .select('id, domain, verification_token, verified_at')
    .eq('id', domainId)
    .maybeSingle();
  if (error || !domain) return Response.json({ error: 'not_found' }, { status: 404 });
  if (domain.verified_at) return Response.json({ verified: true });

  let records: string[][] = [];
  try {
    records = await Deno.resolveDns(domain.domain, 'TXT');
  } catch {
    return Response.json({ verified: false, reason: 'dns_lookup_failed' });
  }
  const expected = `organizer-verification=${domain.verification_token}`;
  const found = records.some((parts) => parts.join('') === expected);
  if (!found) return Response.json({ verified: false, reason: 'record_not_found' });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  await admin.from('organization_domains').update({ verified_at: new Date().toISOString() }).eq('id', domain.id);
  return Response.json({ verified: true });
});
