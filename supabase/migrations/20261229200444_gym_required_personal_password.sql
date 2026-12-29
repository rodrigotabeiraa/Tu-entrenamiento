begin;

-- Existing accounts without the server-owned flag retain their access.
-- Live app_metadata (not JWT claims) makes a coach reset take effect immediately.
-- Only sessions created after the personal password change may access training.
create or replace function public.gym_can_access_training()
returns boolean
language sql stable security definer set search_path=''
as $$
  select exists (
    select 1 from public.gym_profiles p
    join auth.users u on u.id=p.id
    where p.id=(select auth.uid())
      and (p.role='coach' or (
        p.is_active
        and coalesce(u.raw_app_meta_data->>'gym_password_change_required','false') <> 'true'
        and (
          nullif(u.raw_app_meta_data->>'gym_password_changed_at','') is null
          or exists (
            select 1 from auth.sessions s
            where s.user_id=p.id
              and s.id::text=(select auth.jwt()->>'session_id')
              and s.created_at >= (u.raw_app_meta_data->>'gym_password_changed_at')::timestamptz
          )
        )
      ))
  );
$$;
revoke all on function public.gym_can_access_training() from public,anon;
grant execute on function public.gym_can_access_training() to authenticated;

-- Sync is SECURITY DEFINER and must explicitly enforce exactly the same gate.
CREATE OR REPLACE FUNCTION public.gym_sync_session(target_week date, target_day smallint, target_date date, target_exercises jsonb, expected_updated_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  athlete_id uuid := (select auth.uid());
  result public.gym_sessions%rowtype;
begin
  if athlete_id is null or not public.gym_can_access_training() or not exists (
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
$function$;

commit;
