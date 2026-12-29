-- r13: expand stable session IDs without rewriting existing routines, training
-- data, versions, or application permissions. The first three IDs are 1,3,5.
begin;
alter table public.gym_sessions drop constraint gym_sessions_training_day_check,
  add constraint gym_sessions_training_day_check check (training_day between 1 and 6);
alter table public.gym_alternative_requests drop constraint gym_alternative_requests_training_day_check,
  add constraint gym_alternative_requests_training_day_check check (training_day between 1 and 6);
alter table public.gym_routine_templates
  add column session_count smallint not null default 3 check(session_count between 1 and 6);
grant insert(session_count) on public.gym_routine_templates to authenticated;
alter table public.gym_routine_templates drop constraint gym_routine_templates_days_check,
  add constraint gym_routine_templates_days_check check (
    jsonb_typeof(days) = 'object'
    and (days - array['1','3','5','2','4','6']) = '{}'::jsonb
    and jsonb_typeof(days->'1') is not distinct from 'array'
    and jsonb_typeof(days->'3') is not distinct from 'array'
    and jsonb_typeof(days->'5') is not distinct from 'array'
    and (session_count>=2 or days->'3'='[]'::jsonb)
    and (session_count>=3 or days->'5'='[]'::jsonb)
    and ((session_count>=4 and jsonb_typeof(days->'2') is not distinct from 'array') or (session_count<4 and (not (days?'2') or days->'2'='[]'::jsonb)))
    and ((session_count>=5 and jsonb_typeof(days->'4') is not distinct from 'array') or (session_count<5 and (not (days?'4') or days->'4'='[]'::jsonb)))
    and ((session_count>=6 and jsonb_typeof(days->'6') is not distinct from 'array') or (session_count<6 and (not (days?'6') or days->'6'='[]'::jsonb)))
    and octet_length(days::text) <= 120000
  );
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
  slot_order text[] := array['1','3','5','2','4','6'];
  session_count integer := 3;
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
  -- Explicit counts use the six stable slots. Legacy three-slot plans keep
  -- their original JSON and slot identifiers.
  if target_plan ? 'sessionCount' then
    if jsonb_typeof(target_plan->'sessionCount') is distinct from 'number'
       or (target_plan->>'sessionCount')::numeric not between 1 and 6
       or trunc((target_plan->>'sessionCount')::numeric) <> (target_plan->>'sessionCount')::numeric then
      raise exception 'Cantidad de sesiones no válida.' using errcode = '22023';
    end if;
    session_count := (target_plan->>'sessionCount')::numeric::integer;
  end if;
  if ((target_plan->'days') - slot_order) <> '{}'::jsonb then
    raise exception 'Identificador de sesión no válido.' using errcode = '22023';
  end if;
  foreach training_day in array slot_order loop
    exercises := target_plan #> array['days',training_day];
    if exercises is null and not (target_plan ? 'sessionCount')
       and array_position(slot_order,training_day)>3 then
      continue;
    end if;
    if jsonb_typeof(exercises) is distinct from 'array' then
      raise exception 'Sesión de rutina no válida.' using errcode = '22023';
    end if;
    if array_position(slot_order,training_day)>session_count and jsonb_array_length(exercises)>0 then
      raise exception 'Una sesión fuera de la cantidad asignada contiene ejercicios.' using errcode = '22023';
    end if;
    if jsonb_array_length(exercises) > 30 then
      raise exception 'Máximo 30 ejercicios por sesión.' using errcode = '22023';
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
    if current_row.plan ? 'sessionCount' and not (target_plan ? 'sessionCount') then
      raise exception 'Actualiza GYM MOTI para publicar esta rutina con sesiones flexibles.' using errcode = '22023';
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

-- Existing RPC permissions remain unchanged.
revoke all on function public.gym_publish_routine(uuid,bigint,jsonb) from public,anon;
grant execute on function public.gym_publish_routine(uuid,bigint,jsonb) to authenticated;
commit;
