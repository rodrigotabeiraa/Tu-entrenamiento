begin;

alter table public.gym_profiles
  add column if not exists is_active boolean not null default true,
  add column if not exists legacy_key text unique check (legacy_key in ('roy','valentina'));

-- Tie the original plans and pre-app attendance to the existing accounts once.
-- Accounts created after this migration use their own profile ID.
with candidates as (
  select p.id, p.created_at, p.legacy_key,
    case
      when to_jsonb(p)->>'login_name' in ('roy','rodri') then 'roy'
      when to_jsonb(p)->>'login_name' in ('vale','valen','valentina') then 'valentina'
      when lower(btrim(p.display_name)) = 'rodrigo' or lower(btrim(p.display_name)) like 'roy%' then 'roy'
      when lower(btrim(p.display_name)) like 'vale%' then 'valentina'
    end as candidate,
    case when to_jsonb(p)->>'login_name' in ('roy','rodri','vale','valen','valentina') then 0 else 1 end as priority
  from public.gym_profiles p
  where p.role = 'athlete'
), chosen as (
  select distinct on (candidate) id, candidate
  from candidates
  where candidate is not null and legacy_key is null
  order by candidate, priority, created_at, id
)
update public.gym_profiles p set legacy_key = chosen.candidate
from chosen
where p.id = chosen.id
  and not exists (select 1 from public.gym_profiles other where other.legacy_key = chosen.candidate);

create or replace function public.gym_set_athlete_status(target_id uuid, desired_active boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.gym_is_coach() then
    raise exception 'Solo el profe puede cambiar el estado de un atleta.' using errcode = '42501';
  end if;
  if desired_active is null then
    raise exception 'Selecciona Activo o Inactivo.' using errcode = '22023';
  end if;
  update public.gym_profiles
  set is_active = desired_active
  where id = target_id and role = 'athlete';
  if not found then
    raise exception 'No se encontró esa cuenta de atleta.' using errcode = '22023';
  end if;
  return desired_active;
end;
$$;

revoke all on function public.gym_set_athlete_status(uuid, boolean) from public, anon, authenticated;
grant execute on function public.gym_set_athlete_status(uuid, boolean) to authenticated;

create or replace function public.gym_can_access_training()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.gym_profiles p
    where p.id = (select auth.uid())
      and (p.role = 'coach' or p.is_active)
  );
$$;

revoke all on function public.gym_can_access_training() from public, anon, authenticated;
grant execute on function public.gym_can_access_training() to authenticated;

-- Apply this condition in addition to the existing ownership policies.
do $$
declare
  table_name text;
begin
  foreach table_name in array array['gym_routines','gym_sessions','gym_body_metrics','gym_body_measurements'] loop
    if to_regclass('public.' || table_name) is not null then
      execute format('drop policy if exists gym_require_active_account on public.%I', table_name);
      execute format(
        'create policy gym_require_active_account on public.%I as restrictive for all to authenticated
         using ((select public.gym_can_access_training())) with check ((select public.gym_can_access_training()))',
        table_name
      );
    end if;
  end loop;
end;
$$;

notify pgrst, 'reload schema';
commit;
