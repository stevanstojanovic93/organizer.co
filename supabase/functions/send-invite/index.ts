// Emails an organization invitation through Supabase Auth's own mailer (no extra email
// provider): new people get Supabase's invite email, existing accounts a sign-in link.
// Either link signs the person in and opens /invite/<token> in the app, where they accept.
//
// Body: { token: string, redirectBase: string }
// - token: the raw invite token returned once by create_invitation()
// - redirectBase: the app's base URL (e.g. http://localhost:8081/). Supabase only redirects
//   to URLs on the project's allow list, so a wrong value cannot send people elsewhere.
// Only admins of the invitation's organization may call it (checked through RLS).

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
    .select('id, email, accepted_at, expires_at')
    .eq('token_hash', await sha256Hex(token))
    .maybeSingle();
  if (!invitation) return Response.json({ error: 'not_found' }, { headers: corsHeaders, status: 404 });
  if (invitation.accepted_at || new Date(invitation.expires_at) < new Date()) {
    return Response.json({ error: 'invitation_closed' }, { headers: corsHeaders, status: 409 });
  }

  const base = redirectBase.endsWith('/') ? redirectBase : `${redirectBase}/`;
  const redirectTo = `${base}auth-callback?next=${encodeURIComponent(`/invite/${token}`)}`;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const invite = await admin.auth.admin.inviteUserByEmail(invitation.email, { redirectTo });
  if (!invite.error) return Response.json({ sent: 'invite' }, { headers: corsHeaders });

  // Already has an account: send a normal sign-in link instead.
  const alreadyRegistered = invite.error.status === 422 || /already.*registered|exists/i.test(invite.error.message);
  if (!alreadyRegistered) return Response.json({ error: invite.error.message }, { headers: corsHeaders, status: 502 });

  const otp = await admin.auth.signInWithOtp({ email: invitation.email, options: { shouldCreateUser: false, emailRedirectTo: redirectTo } });
  if (otp.error) return Response.json({ error: otp.error.message }, { headers: corsHeaders, status: 502 });
  return Response.json({ sent: 'sign_in_link' }, { headers: corsHeaders });
});
