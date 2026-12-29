begin;

-- Keep existing history intact, while enforcing valid core fields on all new
-- and updated sessions, including requests made directly to the REST API.
create or replace function public.gym_session_exercises_valid(value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(value) is distinct from 'array' then false
    else not exists (
      select 1
      from jsonb_array_elements(value) as items(exercise)
      where case
        when jsonb_typeof(exercise) is distinct from 'object' then true
        when jsonb_typeof(exercise -> 'name') is distinct from 'string' then true
        when btrim(exercise ->> 'name') = '' then true
        when jsonb_typeof(exercise -> 'sets') is distinct from 'number' then true
        when (exercise ->> 'sets')::numeric not between 1 and 30 then true
        when trunc((exercise ->> 'sets')::numeric) <> (exercise ->> 'sets')::numeric then true
        when jsonb_typeof(exercise -> 'checks') is distinct from 'array' then true
        else exists (
          select 1
          from jsonb_array_elements(exercise -> 'checks') as checks(item)
          where jsonb_typeof(item) is distinct from 'boolean'
        )
      end
    )
  end;
$$;

revoke all on function public.gym_session_exercises_valid(jsonb) from public, anon;
grant execute on function public.gym_session_exercises_valid(jsonb) to authenticated, service_role;

alter table public.gym_sessions
  add constraint gym_sessions_valid_exercises
  check (public.gym_session_exercises_valid(exercises)) not valid;

-- Before validating legacy data, review any incompatible sessions:
-- select profile_id, week_start, training_day from public.gym_sessions
-- where not public.gym_session_exercises_valid(exercises);
-- alter table public.gym_sessions validate constraint gym_sessions_valid_exercises;

commit;
