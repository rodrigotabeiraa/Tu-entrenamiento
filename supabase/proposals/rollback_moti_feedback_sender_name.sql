-- Optional emergency privacy rollback. Requires explicit approval.
-- Hide identities without deleting reports, responses, consent or endpoints.
begin;
create or replace function moti_pilot_private.admin_inbox(page_offset integer) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if moti_pilot_private.is_owner(true) is not true then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
  if page_offset is null or page_offset<0 or page_offset>100000 then raise exception 'Página no válida' using errcode='22023'; end if;
  insert into moti_pilot_private.audit(actor,action) values((select auth.uid()),'inbox');
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id) from (
    select f.id, f.category, f.description, f.app_build, f.created_at, f.status, f.response, f.responded_at,
      coalesce(p.role,'unknown') as sender_role
    from moti_pilot_private.feedback f left join public.gym_profiles p on p.id=f.sender_id
    order by f.created_at desc,f.id limit 50 offset page_offset
  ) r),'[]'::jsonb);
end $$;
commit;
