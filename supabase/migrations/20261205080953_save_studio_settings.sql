create function public.save_studio_settings(p_org uuid, p_args jsonb)
returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  if p_args ? 'logo_path' then
    update public.organizations set logo_path = p_args->>'logo_path'
    where id = p_org and deleted_at is null;
    if not found then
      raise exception 'studio image unavailable';
    end if;
  end if;

  perform public.studio_change(p_org, 'settings', p_args);
end;
$$;

revoke execute on function public.save_studio_settings(uuid, jsonb) from public, anon;
grant execute on function public.save_studio_settings(uuid, jsonb) to authenticated;
