create or replace function private.notify_membership(
  recipient uuid, org uuid, notification_type text, subject_id uuid,
  subject_key text, subject_name text, actor_id uuid, actor_name text
)
returns void
language sql
set search_path = ''
as $$
  insert into public.notifications as n (user_id, organization_id, type, payload, created_at)
  select recipient, org, notification_type, jsonb_build_object(
    subject_key, subject_id, 'membership_subject_id', subject_id, 'subject_name', subject_name,
    'actor_id', actor_id, 'actor_name', actor_name, 'actors', jsonb_build_object(actor_id::text, actor_name)
  ), clock_timestamp()
  where recipient <> actor_id and not exists (
    select 1 from public.notification_preferences np
    where np.user_id = recipient and np.trigger = notification_type and np.channel = 'in_app' and not np.enabled
  )
  on conflict (user_id, type, (payload ->> 'membership_subject_id')) where payload ? 'membership_subject_id'
  do update set
    payload = excluded.payload || jsonb_build_object('actors', (n.payload -> 'actors') || (excluded.payload -> 'actors')),
    read_at = null,
    created_at = clock_timestamp();
$$;

-- Updating the grouped notification normally only refreshes the inbox. A returning
-- applicant needs a new push even when that applicant is already in the group.
create trigger notifications_dispatch_repeated_activity_join_request
  after update of created_at on public.notifications
  for each row when (
    new.type = 'activity_join_request' and new.read_at is null
    and old.created_at is distinct from new.created_at
    and (old.payload->'actors') ? (new.payload->>'actor_id')
  )
  execute function private.dispatch_notification();
