-- Opt-in identity on NEW support reports only. Existing reports remain unnamed.
-- Keep the four-argument submission RPC for cached clients, always without a name.
begin;
alter table moti_pilot_private.feedback
  add column share_sender_name boolean not null default false;

create function moti_pilot_private.submit_report_with_name(report_category text, report_description text, build_number integer, request_id uuid, allow_name boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare sender uuid := (select auth.uid()); existing uuid;
begin
  if moti_pilot_private.can_report() is not true then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
  if moti_pilot_private.reporting_ready() is not true then raise exception 'Canal de soporte aún no disponible' using errcode='55000'; end if;
  if allow_name is null or request_id is null or report_category is null or report_category not in ('error','suggestion','question')
      or report_description is null or char_length(btrim(report_description)) not between 10 and 2000
      or build_number is null or build_number not between 2026000000 and 2147483647 then
    raise exception 'Reporte no válido' using errcode='22023'; end if;
  -- Serialize requests from this sender and make network retries idempotent.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(sender::text, 1942));
  select f.id into existing from moti_pilot_private.feedback f where f.id=request_id and f.sender_id=sender;
  if found then return existing; end if;
  if (select count(*) from moti_pilot_private.feedback f where f.sender_id=sender and f.created_at >= now()-interval '24 hours') >= 10 then
    raise exception 'Límite de reportes diario alcanzado' using errcode='22023'; end if;
  insert into moti_pilot_private.feedback(id,sender_id,category,description,app_build,share_sender_name)
  values(request_id,sender,report_category,btrim(report_description),build_number,allow_name);
  return request_id;
end $$;

-- Existing private/public submit functions remain compatible. Only the named
-- endpoint opts in. A retry returns the original report and never changes consent.
create or replace function moti_pilot_private.submit_report(report_category text, report_description text, build_number integer, request_id uuid) returns uuid
language sql security definer set search_path='' as $$
 select moti_pilot_private.submit_report_with_name(report_category,report_description,build_number,request_id,false)
$$;

create function public.moti_pilot_submit_named(report_category text, report_description text, build_number integer, request_id uuid) returns uuid
language sql security invoker set search_path='' as $$
 select moti_pilot_private.submit_report_with_name(report_category,report_description,build_number,request_id,true)
$$;

-- No grants to tables and no exposure of private schemas. Keep the existing
-- per-sender authorization and verified-owner MFA/audit inside the functions.
revoke all on function moti_pilot_private.submit_report_with_name(text,text,integer,uuid,boolean) from public,anon,authenticated;
grant execute on function moti_pilot_private.submit_report_with_name(text,text,integer,uuid,boolean) to authenticated;
revoke all on function public.moti_pilot_submit_named(text,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.moti_pilot_submit_named(text,text,integer,uuid) to authenticated;

create or replace function moti_pilot_private.my_reports() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if moti_pilot_private.can_report() is not true then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from (
    select id,category,description,created_at,status,response,responded_at,share_sender_name from moti_pilot_private.feedback
    where sender_id=(select auth.uid()) order by created_at desc limit 50
  ) r),'[]'::jsonb);
end $$;
create or replace function moti_pilot_private.admin_inbox(page_offset integer) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if moti_pilot_private.is_owner(true) is not true then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
  if page_offset is null or page_offset<0 or page_offset>100000 then raise exception 'Página no válida' using errcode='22023'; end if;
  insert into moti_pilot_private.audit(actor,action) values((select auth.uid()),'inbox');
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id) from (
    select f.id, f.category, f.description, f.app_build, f.created_at, f.status, f.response, f.responded_at,
      coalesce(p.role,'unknown') as sender_role,
      case when f.share_sender_name then nullif(btrim(p.display_name),'') else null end as sender_name
    from moti_pilot_private.feedback f left join public.gym_profiles p on p.id=f.sender_id
    order by f.created_at desc,f.id limit 50 offset page_offset
  ) r),'[]'::jsonb);
end $$;
-- Replacing existing functions preserves their original ACLs. No table access,
-- user/profile changes, or historical identity backfill is performed.
commit;
