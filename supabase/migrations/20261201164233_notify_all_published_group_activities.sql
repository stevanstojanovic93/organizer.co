-- Publish announcements depend on visibility. The join policy governs participation.
drop trigger activities_notify_tribe_on_publish on public.activities;

create trigger activities_notify_tribe_on_publish
  after insert or update of status on public.activities
  for each row
  when (
    new.status = 'published' and new.tribe_id is not null
    and new.visibility in ('tribe', 'organization') and new.deleted_at is null
  )
  execute function private.notify_tribe_open_activity();
