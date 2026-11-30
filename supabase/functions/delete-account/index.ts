import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.119.2/cors';

import type { Database } from '../../../packages/schemas/src/database.types.ts';

const admin = createClient<Database>(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (req) => {
  const respond = (body: object, status = 200) => Response.json(body, { status, headers: corsHeaders });
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return respond({ error: 'method_not_allowed' }, 405);

  const token = req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return respond({ error: 'unauthorized' }, 401);
  const { data: { user }, error: authError } = await admin.auth.getUser(token);
  if (authError || !user) return respond({ error: 'unauthorized' }, 401);

  const body = await req.json().catch(() => null);
  if (body?.accountId !== user.id) return respond({ error: 'account_changed' }, 400);

  // Bound the work per invocation. Retries resume with whatever is still present.
  for (let batch = 0; batch < 20; batch++) {
    const { data, error } = await admin.rpc('account_deletion_objects', { p_user: user.id });
    if (error?.message === 'account_deletion_requires_owner') {
      return respond({ deleted: false, reason: 'requires_owner' });
    }
    if (error || !data) return respond({ error: 'storage_lookup_failed' }, 500);

    if (data.length === 0) {
      const { error: deletionError } = await admin.auth.admin.deleteUser(user.id);
      if (deletionError && deletionError.code !== 'user_not_found') {
        return respond({ error: 'account_deletion_failed' }, 500);
      }
      return respond({ deleted: true });
    }

    const byBucket = Map.groupBy(data, (object) => object.bucket_id);
    for (const [bucket, files] of byBucket) {
      const { error: removalError } = await admin.storage.from(bucket).remove(files.map((file) => file.name));
      if (removalError) return respond({ error: 'storage_removal_failed' }, 500);
    }
  }

  return respond({ deleted: false, reason: 'retry' });
});
