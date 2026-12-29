begin;

alter table public.gym_routines
  add column version bigint not null default 1 check (version >= 1);

create table public.gym_routine_versions (
  profile_id uuid not null references public.gym_profiles(id) on delete cascade,
  version bigint not null check (version >= 1),
  plan jsonb not null check (jsonb_typeof(plan) = 'object'),
  published_at timestamptz not null default now(),
  published_by uuid references public.gym_profiles(id) on delete set null,
  primary key (profile_id, version)
);

-- Existing routines start at version 1; their plans are copied, not edited.
insert into public.gym_routine_versions(profile_id,version,plan,published_at,published_by)
select profile_id,version,plan,updated_at,updated_by from public.gym_routines;

alter table public.gym_routine_versions enable row level security;
revoke all on public.gym_routine_versions from public,anon,authenticated;
grant select on public.gym_routine_versions to authenticated;
create policy gym_routine_versions_read on public.gym_routine_versions
  for select to authenticated
  using ((select public.gym_is_coach()) or
    (profile_id = (select auth.uid()) and (select public.gym_can_access_training())));

-- All publishing goes through a single transaction: compare the coach's
-- base version, update the current plan, and retain an immutable snapshot.
create or replace function public.gym_publish_routine(
  target_id uuid, expected_version bigint, target_plan jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  coach_id uuid := (select auth.uid());
  current_row public.gym_routines%rowtype;
  training_day text;
  exercises jsonb;
  exercise jsonb;
  ids text[] := array[]::text[];
  exercise_id text;
begin
  if coach_id is null or not public.gym_is_coach() then
    raise exception 'Solo el profe puede publicar rutinas.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.gym_profiles p where p.id = target_id and p.role = 'athlete') then
    raise exception 'No se encontró el atleta.' using errcode = '22023';
  end if;
  if jsonb_typeof(target_plan) is distinct from 'object'
     or jsonb_typeof(target_plan -> 'name') is distinct from 'string'
     or length(btrim(target_plan ->> 'name')) not between 1 and 60
     or jsonb_typeof(target_plan -> 'days') is distinct from 'object' then
    raise exception 'Rutina no válida.' using errcode = '22023';
  end if;
  foreach training_day in array array['1','3','5'] loop
    exercises := target_plan #> array['days',training_day];
    if jsonb_typeof(exercises) is distinct from 'array' then
      raise exception 'Día de rutina no válido.' using errcode = '22023';
    end if;
    if jsonb_array_length(exercises) > 30 then
      raise exception 'Máximo 30 ejercicios por día.' using errcode = '22023';
    end if;
    for exercise in select value from jsonb_array_elements(exercises) loop
      exercise_id := exercise ->> 'id';
      if jsonb_typeof(exercise) is distinct from 'object'
         or jsonb_typeof(exercise -> 'id') is distinct from 'string'
         or exercise_id !~ '^[a-zA-Z0-9_-]{1,100}$'
         or exercise_id = any(ids)
         or jsonb_typeof(exercise -> 'name') is distinct from 'string'
         or btrim(exercise ->> 'name') = ''
         or jsonb_typeof(exercise -> 'sets') is distinct from 'number'
         or jsonb_typeof(exercise -> 'kind') is distinct from 'string'
         or jsonb_typeof(exercise -> 'steps') is distinct from 'array'
         or coalesce(jsonb_typeof(exercise -> 'reps'),'') not in ('string','number')
         or btrim(exercise ->> 'reps') = '' then
        raise exception 'Ejercicio no válido.' using errcode = '22023';
      end if;
      if (exercise ->> 'sets')::numeric not between 1 and 30
         or trunc((exercise ->> 'sets')::numeric) <> (exercise ->> 'sets')::numeric then
        raise exception 'Cantidad de series no válida.' using errcode = '22023';
      end if;
      if exists (select 1 from jsonb_array_elements(exercise -> 'steps') as steps(item)
                 where jsonb_typeof(item) is distinct from 'string') then
        raise exception 'Indicaciones no válidas.' using errcode = '22023';
      end if;
      if exercise ? 'parts' and jsonb_typeof(exercise -> 'parts') <> 'null' then
        if jsonb_typeof(exercise -> 'parts') is distinct from 'array' then
          raise exception 'Movimientos no válidos.' using errcode = '22023';
        end if;
        if exists (select 1 from jsonb_array_elements(exercise -> 'parts') as parts(item)
          where jsonb_typeof(item) is distinct from 'object'
            or jsonb_typeof(item -> 'kind') is distinct from 'string'
            or jsonb_typeof(item -> 'label') is distinct from 'string') then
          raise exception 'Movimientos no válidos.' using errcode = '22023';
        end if;
      end if;
      ids := array_append(ids,exercise_id);
    end loop;
  end loop;

  -- Serialize the existing row; concurrent first publications are handled
  -- by the primary key and ON CONFLICT DO NOTHING.
  select * into current_row from public.gym_routines
  where profile_id = target_id for update;

  if not found then
    if expected_version is not null then
      return jsonb_build_object('status','conflict','row',null);
    end if;
    insert into public.gym_routines(profile_id,plan,updated_at,updated_by,version)
    values(target_id,target_plan,clock_timestamp(),coach_id,1)
    on conflict(profile_id) do nothing returning * into current_row;
    if not found then
      select * into current_row from public.gym_routines where profile_id=target_id;
      return jsonb_build_object('status','conflict','row',to_jsonb(current_row));
    end if;
  else
    if current_row.version is distinct from expected_version then
      return jsonb_build_object('status','conflict','row',to_jsonb(current_row));
    end if;
    if current_row.plan = target_plan then
      return jsonb_build_object('status','ok','row',to_jsonb(current_row));
    end if;
    update public.gym_routines
    set plan=target_plan,version=version+1,updated_at=clock_timestamp(),updated_by=coach_id
    where profile_id=target_id returning * into current_row;
  end if;

  insert into public.gym_routine_versions(profile_id,version,plan,published_at,published_by)
  values(current_row.profile_id,current_row.version,current_row.plan,current_row.updated_at,current_row.updated_by);
  return jsonb_build_object('status','ok','row',to_jsonb(current_row));
end;
$$;

revoke all on function public.gym_publish_routine(uuid,bigint,jsonb) from public,anon;
grant execute on function public.gym_publish_routine(uuid,bigint,jsonb) to authenticated;
-- Old clients must reload to publish using the version check.
revoke insert,update,delete on public.gym_routines from authenticated,anon;

notify pgrst, 'reload schema';
commit;
