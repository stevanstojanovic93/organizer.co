-- Keep type definitions for saved activities and stop offering these platform types.
update public.activity_types
set status = 'archived'
where organization_id is null
  and key in ('lunch_out', 'night_out', 'gaming', 'celebration')
  and status = 'active';
