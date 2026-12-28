begin;

create table if not exists public.gym_body_measurements (
  id uuid primary key,
  profile_id uuid not null references public.gym_profiles(id) on delete cascade,
  measured_at timestamptz not null default now(),
  measured_on date not null,
  weight_kg numeric(4,1) not null check (weight_kg between 1 and 500),
  height_cm numeric(4,1) not null check (height_cm between 30 and 300),
  age smallint check (age between 1 and 120),
  sex text check (sex in ('female', 'male', 'other'))
);

create index if not exists gym_body_measurements_profile_time_idx
  on public.gym_body_measurements (profile_id, measured_at desc, id);

alter table public.gym_body_measurements enable row level security;
revoke all on public.gym_body_measurements from public, anon, authenticated;
grant select, insert on public.gym_body_measurements to authenticated;

drop policy if exists gym_body_measurements_read_self on public.gym_body_measurements;
create policy gym_body_measurements_read_self
  on public.gym_body_measurements for select to authenticated
  using (profile_id = (select auth.uid()));

drop policy if exists gym_body_measurements_insert_self on public.gym_body_measurements;
create policy gym_body_measurements_insert_self
  on public.gym_body_measurements for insert to authenticated
  with check (profile_id = (select auth.uid()));

-- The coach only sees measurement dates, weights and heights for athletes.
create or replace view public.gym_coach_body_measurements
  with (security_barrier = true) as
  select m.id, m.profile_id, m.measured_at, m.measured_on, m.weight_kg, m.height_cm
  from public.gym_body_measurements m
  join public.gym_profiles p on p.id = m.profile_id and p.role = 'athlete'
  where (select public.gym_is_coach());

revoke all on public.gym_coach_body_measurements from public, anon, authenticated;
grant select on public.gym_coach_body_measurements to authenticated;

insert into public.gym_body_measurements
  (id, profile_id, measured_at, measured_on, weight_kg, height_cm, age, sex)
select profile_id, profile_id, updated_at, (updated_at at time zone 'America/Montevideo')::date,
       weight_kg, height_cm, age, sex
from public.gym_body_metrics
on conflict (id) do nothing;

notify pgrst, 'reload schema';
commit;
