-- CANDIDATE ONLY: validate in isolated Supabase, then generate a migration.
-- Additive. No account creation, grants on existing tables, or production data changes.
begin;
create schema moti_pilot_private;
revoke all on schema moti_pilot_private from public, anon, authenticated;
grant usage on schema moti_pilot_private to authenticated;

-- Deliberately empty until the owner approves provisioning a separate Auth account.
create table moti_pilot_private.owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users(id) on delete restrict
);
create table moti_pilot_private.feedback (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid references auth.users(id) on delete set null,
  category text not null check (category in ('error','suggestion','question')),
  description text not null check (char_length(btrim(description)) between 10 and 2000),
  app_build integer not null check (app_build between 2026000000 and 2147483647),
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','reviewing','resolved')),
  response text check (response is null or char_length(btrim(response)) between 1 and 1000),
  responded_at timestamptz
);
create index moti_feedback_sender_date on moti_pilot_private.feedback(sender_id, created_at desc);
create index moti_feedback_date on moti_pilot_private.feedback(created_at desc);
create table moti_pilot_private.audit (
  id uuid primary key default gen_random_uuid(),
  actor uuid references auth.users(id) on delete set null,
  action text not null check (action in ('summary','inbox','respond')),
  report_id uuid references moti_pilot_private.feedback(id) on delete set null,
  created_at timestamptz not null default now()
);
-- No client role can access the private tables directly.
alter table moti_pilot_private.owner enable row level security;
alter table moti_pilot_private.feedback enable row level security;
alter table moti_pilot_private.audit enable row level security;
revoke all on all tables in schema moti_pilot_private from public, anon, authenticated;

create function moti_pilot_private.live_session() returns boolean
language sql stable security definer set search_path='' as $$
  select exists (select 1 from auth.users u join auth.sessions s on s.user_id=u.id
    where u.id=(select auth.uid()) and s.id::text=(select auth.jwt()->>'session_id')
      and (s.not_after is null or s.not_after > now())
      and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until <= now()))
$$;
create function moti_pilot_private.is_owner(require_mfa boolean) returns boolean
language sql stable security definer set search_path='' as $$
  select moti_pilot_private.live_session() and exists (
    select 1 from moti_pilot_private.owner o where o.user_id=(select auth.uid())
    and not exists (select 1 from public.gym_profiles p where p.id=o.user_id)
  ) and (not require_mfa or ((select auth.jwt()->>'aal')='aal2' and exists (
    select 1 from auth.sessions s join auth.mfa_factors f on f.id=s.factor_id and f.user_id=s.user_id
    where s.user_id=(select auth.uid()) and s.id::text=(select auth.jwt()->>'session_id')
      and s.aal='aal2' and f.status='verified' and f.factor_type='totp'
  )))
$$;
create function moti_pilot_private.can_report() returns boolean
language sql stable security definer set search_path='' as $$
  select moti_pilot_private.live_session() and public.gym_can_access_training() and exists (
    select 1 from public.gym_profiles p where p.id=(select auth.uid()) and p.is_active and p.role in ('athlete','coach'))
$$;
create function moti_pilot_private.reporting_ready() returns boolean
language sql stable security definer set search_path='' as $$
  select moti_pilot_private.can_report() and exists (
    select 1 from moti_pilot_private.owner o join auth.users u on u.id=o.user_id
    where u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until <= now())
      and not exists (select 1 from public.gym_profiles p where p.id=o.user_id)
      and exists (select 1 from auth.mfa_factors f where f.user_id=o.user_id and f.status='verified' and f.factor_type='totp')
  )
$$;
create function moti_pilot_private.submit_report(report_category text, report_description text, build_number integer, request_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare sender uuid := (select auth.uid()); existing uuid;
begin
  if moti_pilot_private.can_report() is not true then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
  if moti_pilot_private.reporting_ready() is not true then raise exception 'Canal de soporte aún no disponible' using errcode='55000'; end if;
  if request_id is null or report_category is null or report_category not in ('error','suggestion','question')
      or report_description is null or char_length(btrim(report_description)) not between 10 and 2000
      or build_number is null or build_number not between 2026000000 and 2147483647 then
    raise exception 'Reporte no válido' using errcode='22023'; end if;
  -- Serialize requests from this sender and make network retries idempotent.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(sender::text, 1942));
  select f.id into existing from moti_pilot_private.feedback f where f.id=request_id and f.sender_id=sender;
  if found then return existing; end if;
  if (select count(*) from moti_pilot_private.feedback f where f.sender_id=sender and f.created_at >= now()-interval '24 hours') >= 10 then
    raise exception 'Límite de reportes diario alcanzado' using errcode='22023'; end if;
  insert into moti_pilot_private.feedback(id,sender_id,category,description,app_build)
  values(request_id,sender,report_category,btrim(report_description),build_number);
  return request_id;
end $$;
create function moti_pilot_private.my_reports() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if moti_pilot_private.can_report() is not true then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from (
    select id,category,description,created_at,status,response,responded_at from moti_pilot_private.feedback
    where sender_id=(select auth.uid()) order by created_at desc limit 50
  ) r),'[]'::jsonb);
end $$;
create function moti_pilot_private.admin_summary() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if moti_pilot_private.is_owner(true) is not true then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
  insert into moti_pilot_private.audit(actor,action) values((select auth.uid()),'summary');
  return jsonb_build_object(
    'athletes', (select count(*) from public.gym_profiles where role='athlete' and is_active),
    'coaches', (select count(*) from public.gym_profiles where role='coach' and is_active),
    'new_accounts_7d', (select count(*) from public.gym_profiles where created_at >= now()-interval '7 days' and created_at<=now()),
    'active_7d', (select count(*) from public.gym_profiles p join auth.users u on u.id=p.id where p.is_active and
        (u.last_sign_in_at between now()-interval '7 days' and now() or exists (select 1 from public.gym_sessions s
         where s.profile_id=p.id and s.updated_at between now()-interval '7 days' and now()))),
    'routine_assignments', (select count(*) from public.gym_routines),
    'session_records_7d', (select count(*) from public.gym_sessions where trained_on between ((now() at time zone 'America/Montevideo')::date-6) and (now() at time zone 'America/Montevideo')::date),
    'open_reports', (select count(*) from moti_pilot_private.feedback where status <> 'resolved')
  );
end $$;
create function moti_pilot_private.admin_inbox(page_offset integer) returns jsonb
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
create function moti_pilot_private.admin_respond(report_id uuid, new_status text, reply text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if moti_pilot_private.is_owner(true) is not true then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
  if new_status is null or new_status not in ('pending','reviewing','resolved') or char_length(btrim(coalesce(reply,'')))>1000 then
    raise exception 'Respuesta no válida' using errcode='22023'; end if;
  update moti_pilot_private.feedback f set status=new_status,response=nullif(btrim(reply),''),responded_at=now()
  where f.id=report_id;
  if not found then raise exception 'Reporte no encontrado' using errcode='22023'; end if;
  insert into moti_pilot_private.audit(actor,action,report_id) values((select auth.uid()),'respond',report_id);
  return true;
end $$;

-- Public API wrappers are SECURITY INVOKER. Privileged implementation is non-exposed.
create function public.moti_pilot_owner_ready() returns boolean language sql security invoker set search_path='' as $$
 select moti_pilot_private.is_owner(false) $$;
create function public.moti_pilot_reporting_ready() returns boolean language sql security invoker set search_path='' as $$ select moti_pilot_private.reporting_ready() $$;
create function public.moti_pilot_submit(report_category text, report_description text, build_number integer, request_id uuid) returns uuid language sql security invoker set search_path='' as $$
 select moti_pilot_private.submit_report(report_category,report_description,build_number,request_id) $$;
create function public.moti_pilot_my_reports() returns jsonb language sql security invoker set search_path='' as $$ select moti_pilot_private.my_reports() $$;
create function public.moti_pilot_summary() returns jsonb language sql security invoker set search_path='' as $$ select moti_pilot_private.admin_summary() $$;
create function public.moti_pilot_inbox(page_offset integer) returns jsonb language sql security invoker set search_path='' as $$ select moti_pilot_private.admin_inbox(page_offset) $$;
create function public.moti_pilot_respond(report_id uuid, new_status text, reply text) returns boolean language sql security invoker set search_path='' as $$ select moti_pilot_private.admin_respond(report_id,new_status,reply) $$;

revoke execute on all functions in schema moti_pilot_private from public, anon, authenticated;
grant execute on function moti_pilot_private.reporting_ready(), moti_pilot_private.is_owner(boolean), moti_pilot_private.submit_report(text,text,integer,uuid), moti_pilot_private.my_reports(), moti_pilot_private.admin_summary(), moti_pilot_private.admin_inbox(integer), moti_pilot_private.admin_respond(uuid,text,text) to authenticated;
revoke all on function public.moti_pilot_reporting_ready(),public.moti_pilot_owner_ready(),public.moti_pilot_submit(text,text,integer,uuid),public.moti_pilot_my_reports(),public.moti_pilot_summary(),public.moti_pilot_inbox(integer),public.moti_pilot_respond(uuid,text,text) from public, anon, authenticated;
grant execute on function public.moti_pilot_reporting_ready(),public.moti_pilot_owner_ready(),public.moti_pilot_submit(text,text,integer,uuid),public.moti_pilot_my_reports(),public.moti_pilot_summary(),public.moti_pilot_inbox(integer),public.moti_pilot_respond(uuid,text,text) to authenticated;
commit;
