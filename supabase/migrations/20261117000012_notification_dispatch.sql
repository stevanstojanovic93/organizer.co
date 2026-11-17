-- Push delivery: every new in-app notification is posted to the send-notification Edge
-- Function through pg_net. The function URL and shared secret are read from Supabase
-- Vault (set per environment by the deploy pipeline), so no URL or secret is in code.
-- Delivery failures never block the action that created the notification.

create extension if not exists pg_net with schema extensions;

create or replace function private.dispatch_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_url text;
  secret text;
begin
  select decrypted_secret into base_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'notification_webhook_secret';
  if base_url is null or secret is null then
    return new;
  end if;
  perform net.http_post(
    url := base_url || '/functions/v1/send-notification',
    body := jsonb_build_object('record', to_jsonb(new)),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', secret),
    timeout_milliseconds := 5000
  );
  return new;
exception when others then
  raise warning 'notification dispatch failed: %', sqlerrm;
  return new;
end;
$$;

create trigger notifications_dispatch
  after insert on public.notifications
  for each row execute function private.dispatch_notification();
