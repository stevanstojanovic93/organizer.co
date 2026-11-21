-- Retire the four predefined groups without deleting their memberships or chat history.
update public.tribes
set status = 'archived'
where organization_id is null
  and slug in ('pikado', 'pauza', 'hrana', 'stoni-tenis')
  and status = 'active';
