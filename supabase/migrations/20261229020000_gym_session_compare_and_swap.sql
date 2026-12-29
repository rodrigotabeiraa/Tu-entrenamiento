begin;

-- Atomically update a session only if the client has the current server
-- revision. A NULL revision means the session must not exist yet.
-- Existing rows remain untouched; the caller may merge and retry.
create or replace function public.gym_sync_session(
  target_week date,
  target_day smallint,
  target_date date,
  target_exercises jsonb,
  expected_updated_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  athlete_id uuid := (select auth.uid());
  result public.gym_sessions%rowtype;
begin
  if athlete_id is null or not exists (
    select 1 from public.gym_profiles p where p.id = athlete_id
      and p.role = 'athlete' and p.is_active
  ) then
    raise exception 'No tienes acceso al entrenamiento.' using errcode = '42501';
  end if;

  if target_week is null or target_day is null or target_date is null
     or not public.gym_session_exercises_valid(target_exercises) then
    raise exception 'Sesión no válida.' using errcode = '22023';
  end if;

  if expected_updated_at is null then
    insert into public.gym_sessions
      (profile_id, week_start, training_day, trained_on, exercises, updated_at)
    values
      (athlete_id, target_week, target_day, target_date, target_exercises, clock_timestamp())
    on conflict (profile_id, week_start, training_day) do nothing
    returning * into result;
  else
    update public.gym_sessions
    set trained_on = target_date,
        exercises = target_exercises,
        updated_at = greatest(clock_timestamp(), updated_at + interval '1 microsecond')
    where profile_id = athlete_id and week_start = target_week
      and training_day = target_day and updated_at = expected_updated_at
    returning * into result;
  end if;

  if found then
    return jsonb_build_object('status', 'ok', 'row', to_jsonb(result));
  end if;

  select * into result from public.gym_sessions
  where profile_id = athlete_id and week_start = target_week and training_day = target_day;

  return jsonb_build_object('status', 'conflict',
    'row', case when found then to_jsonb(result) else null end);
end;
$$;

revoke all on function public.gym_sync_session(date, smallint, date, jsonb, timestamptz)
  from public, anon;
grant execute on function public.gym_sync_session(date, smallint, date, jsonb, timestamptz)
  to authenticated;

-- Prevent older clients from bypassing compare-and-swap. Deploy this
-- migration together with the updated website; old clients must reload.
revoke insert, update on public.gym_sessions from authenticated, anon;

notify pgrst, 'reload schema';
commit;
