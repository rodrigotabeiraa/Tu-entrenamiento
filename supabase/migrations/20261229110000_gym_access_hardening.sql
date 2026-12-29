begin;

-- Only database triggers need these functions. They were exposed to
-- anonymous/authenticated API roles through PostgreSQL's default grants.
revoke execute on function public.gym_create_profile_for_auth_user() from public,anon,authenticated;
revoke execute on function public.rls_auto_enable() from public,anon,authenticated;

-- The coach must only see the deliberately shared weight/height projection,
-- never the underlying private age/sex columns. Keep owner-only RLS on the
-- source table unchanged. A narrowly defined function in a non-exposed
-- schema is required here; adding coach SELECT to the source would broaden
-- access to all columns of other athletes' measurements.
create schema if not exists gym_security;
revoke all on schema gym_security from public,anon,authenticated;
grant usage on schema gym_security to authenticated;

create function gym_security.coach_measurement_projection()
returns table(id uuid,profile_id uuid,measured_at timestamptz,measured_on date,weight_kg numeric,height_cm numeric)
language sql stable security definer set search_path=''
as $$
  select m.id,m.profile_id,m.measured_at,m.measured_on,m.weight_kg,m.height_cm
  from public.gym_body_measurements m
  join public.gym_profiles p on p.id=m.profile_id and p.role='athlete'
  where (select auth.uid()) is not null and (select public.gym_is_coach())
$$;
revoke all on function gym_security.coach_measurement_projection() from public,anon,authenticated;
grant execute on function gym_security.coach_measurement_projection() to authenticated;

-- Preserve the existing public view name and column types for old clients;
-- the view itself no longer executes with the view owner's privileges.
create or replace view public.gym_coach_body_measurements
with (security_invoker=true,security_barrier=true) as
select id,profile_id,measured_at,measured_on,
       weight_kg::numeric(4,1) as weight_kg,height_cm::numeric(4,1) as height_cm
from gym_security.coach_measurement_projection();
revoke all on public.gym_coach_body_measurements from public,anon,authenticated;
grant select on public.gym_coach_body_measurements to authenticated;

commit;
