-- GYM MOTI: perfiles, rutinas y sesiones sincronizadas.
-- Las cuentas se crean con Supabase Auth. Cada cuenta nueva empieza como atleta.

create table if not exists public.gym_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null default 'athlete'
    check (role in ('athlete', 'coach')),
  created_at timestamptz not null default now()
);

create table if not exists public.gym_routines (
  profile_id uuid primary key references public.gym_profiles(id) on delete cascade,
  plan jsonb not null default '{}'::jsonb
    check (jsonb_typeof(plan) = 'object'),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.gym_profiles(id) on delete set null
);

create table if not exists public.gym_sessions (
  profile_id uuid not null references public.gym_profiles(id) on delete cascade,
  week_start date not null
    check (extract(isodow from week_start) = 1),
  training_day smallint not null check (training_day in (1, 3, 5)),
  trained_on date not null default current_date,
  exercises jsonb not null default '[]'::jsonb
    check (jsonb_typeof(exercises) = 'array'),
  updated_at timestamptz not null default now(),
  primary key (profile_id, week_start, training_day)
);

create index if not exists gym_sessions_week_idx
  on public.gym_sessions (week_start desc, profile_id);

create or replace function public.gym_is_coach()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.gym_profiles p
    where p.id = (select auth.uid())
      and p.role = 'coach'
  );
$$;

revoke all on function public.gym_is_coach() from public;
grant execute on function public.gym_is_coach() to authenticated;

create or replace function public.gym_create_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  desired_name text;
begin
  desired_name := nullif(btrim(new.raw_user_meta_data ->> 'display_name'), '');
  if desired_name is null then
    desired_name := nullif(split_part(coalesce(new.email, ''), '@', 1), '');
  end if;

  insert into public.gym_profiles (id, display_name, role)
  values (new.id, coalesce(desired_name, 'Usuario'), 'athlete')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists gym_auth_user_profile on auth.users;
create trigger gym_auth_user_profile
  after insert on auth.users
  for each row execute function public.gym_create_profile_for_auth_user();

alter table public.gym_profiles enable row level security;
alter table public.gym_routines enable row level security;
alter table public.gym_sessions enable row level security;

revoke all on public.gym_profiles from anon, authenticated;
revoke all on public.gym_routines from anon, authenticated;
revoke all on public.gym_sessions from anon, authenticated;

grant select on public.gym_profiles to authenticated;
grant select, insert, update, delete on public.gym_routines to authenticated;
grant select, insert, update, delete on public.gym_sessions to authenticated;

drop policy if exists gym_profiles_read_self_or_coach on public.gym_profiles;
create policy gym_profiles_read_self_or_coach
  on public.gym_profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.gym_is_coach()));

drop policy if exists gym_routines_read_self_or_coach on public.gym_routines;
create policy gym_routines_read_self_or_coach
  on public.gym_routines for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.gym_is_coach()));

drop policy if exists gym_routines_coach_insert on public.gym_routines;
create policy gym_routines_coach_insert
  on public.gym_routines for insert to authenticated
  with check ((select public.gym_is_coach()));

drop policy if exists gym_routines_coach_update on public.gym_routines;
create policy gym_routines_coach_update
  on public.gym_routines for update to authenticated
  using ((select public.gym_is_coach()))
  with check ((select public.gym_is_coach()));

drop policy if exists gym_routines_coach_delete on public.gym_routines;
create policy gym_routines_coach_delete
  on public.gym_routines for delete to authenticated
  using ((select public.gym_is_coach()));

drop policy if exists gym_sessions_read_self_or_coach on public.gym_sessions;
create policy gym_sessions_read_self_or_coach
  on public.gym_sessions for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.gym_is_coach()));

drop policy if exists gym_sessions_insert_self on public.gym_sessions;
create policy gym_sessions_insert_self
  on public.gym_sessions for insert to authenticated
  with check (profile_id = (select auth.uid()));

drop policy if exists gym_sessions_update_self on public.gym_sessions;
create policy gym_sessions_update_self
  on public.gym_sessions for update to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));

drop policy if exists gym_sessions_delete_self on public.gym_sessions;
create policy gym_sessions_delete_self
  on public.gym_sessions for delete to authenticated
  using (profile_id = (select auth.uid()));

