import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.119.2/cors';

const url = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

async function sha256Hex(text: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return new Response('method not allowed', { headers: corsHeaders, status: 405 });
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return new Response('unauthorized', { headers: corsHeaders, status: 401 });

  const { token, redirectBase } = await req.json().catch(() => ({}));
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token) || typeof redirectBase !== 'string') {
    return Response.json({ error: 'token and redirectBase are required' }, { headers: corsHeaders, status: 400 });
  }

  // As the caller: RLS only returns invitations to admins of their organization.
  const asUser = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
  const { data: invitation } = await asUser
    .from('invitations')
    .select('id, email, accepted_at, expires_at, invited_by, organization_id')
    .eq('token_hash', await sha256Hex(token))
    .maybeSingle();
  if (!invitation) return Response.json({ error: 'not_found' }, { headers: corsHeaders, status: 404 });
  if (invitation.accepted_at || new Date(invitation.expires_at) < new Date()) {
    return Response.json({ error: 'invitation_closed' }, { headers: corsHeaders, status: 409 });
  }

  const base = redirectBase.endsWith('/') ? redirectBase : `${redirectBase}/`;
  const redirectTo = `${base}auth-callback?next=${encodeURIComponent(`/invite/${token}`)}`;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const notify = () => admin.rpc('notify_existing_invitee', { p_token: token });
  const existing = await notify();
  if (existing.error) return Response.json({ error: 'delivery_failed' }, { headers: corsHeaders, status: 502 });
  if (existing.data) return Response.json({ sent: 'notification' }, { headers: corsHeaders });

  const [inviter, organization] = await Promise.all([
    admin.from('profiles').select('display_name, locale').eq('id', invitation.invited_by).single(),
    admin.from('organizations').select('name').eq('id', invitation.organization_id).single(),
  ]);
  if (!inviter.data || !organization.data) return Response.json({ error: 'inviter_unavailable' }, { headers: corsHeaders, status: 502 });
  const invite = await admin.auth.admin.inviteUserByEmail(invitation.email, {
    redirectTo,
    data: { inviter_name: inviter.data.display_name, organization_name: organization.data.name, invite_english: inviter.data.locale === 'en' },
  });
  if (!invite.error) return Response.json({ sent: 'invite' }, { headers: corsHeaders });
  if (invite.error.status === 422 && (await notify()).data) {
    return Response.json({ sent: 'notification' }, { headers: corsHeaders });
  }
  return Response.json({ error: invite.error.message }, { headers: corsHeaders, status: 502 });
});
