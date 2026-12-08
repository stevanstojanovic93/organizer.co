create function public.save_studio_member_and_package(p_org uuid, p_args jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_args->>'client' is null then
    raise exception 'Studio member is required' using errcode = '22023';
  end if;

  perform public.studio_change(p_org, 'client', p_args);
  perform public.studio_change(p_org, 'price', p_args);
end;
$$;

revoke execute on function public.save_studio_member_and_package(uuid, jsonb) from public, anon;
grant execute on function public.save_studio_member_and_package(uuid, jsonb) to authenticated;
