-- Scheduled jobs and Realtime publication.

create extension if not exists pg_cron;

-- Mark finished activities as completed every 15 minutes.
select cron.schedule(
  'complete-past-activities',
  '*/15 * * * *',
  $$select public.complete_past_activities();$$
);

-- Live updates for chat, participant counts and the notification inbox.
-- RLS still applies to Realtime subscriptions.
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.participations;
alter publication supabase_realtime add table public.notifications;
