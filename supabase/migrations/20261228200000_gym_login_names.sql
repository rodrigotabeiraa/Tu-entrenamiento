begin;

alter table public.gym_profiles add column if not exists login_name text
  unique check (login_name ~ '^[a-z0-9][a-z0-9._-]{2,31}$');

-- Keep Auth IDs and emails unchanged when assigning an alias to an existing account.
with candidates as (
  select id, lower(btrim(display_name)) as alias,
         count(*) over (partition by lower(btrim(display_name))) as matches
  from public.gym_profiles
  where role = 'athlete' and lower(btrim(display_name)) in ('roy', 'valentina')
)
update public.gym_profiles p set login_name = c.alias
from candidates c
where c.id = p.id and c.matches = 1 and p.login_name is null
  and not exists (select 1 from public.gym_profiles other where other.login_name = c.alias);

create or replace function public.gym_set_login_name(target_id uuid, desired_login text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized text := lower(btrim(coalesce(desired_login, '')));
begin
  if not public.gym_is_coach() then
    raise exception 'Solo el profe puede asignar nombres de usuario.' using errcode = '42501';
  end if;
  if normalized !~ '^[a-z0-9][a-z0-9._-]{2,31}$' then
    raise exception 'Usa de 3 a 32 caracteres: letras sin tildes, números, puntos, guiones o guiones bajos.'
      using errcode = '22023';
  end if;
  update public.gym_profiles
  set login_name = normalized
  where id = target_id and (role = 'athlete' or id = (select auth.uid()));
  if not found then
    raise exception 'No se encontró esa cuenta.' using errcode = '22023';
  end if;
  return normalized;
exception
  when unique_violation then
    raise exception 'Ese nombre de usuario ya está en uso.' using errcode = '23505';
end;
$$;

revoke all on function public.gym_set_login_name(uuid, text) from public, anon, authenticated;
grant execute on function public.gym_set_login_name(uuid, text) to authenticated;

create or replace function public.gym_login_email(requested_login text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.email
  from public.gym_profiles p
  join auth.users u on u.id = p.id
  where p.login_name = lower(btrim(requested_login));
$$;

revoke all on function public.gym_login_email(text) from public, anon, authenticated;
grant execute on function public.gym_login_email(text) to service_role;

notify pgrst, 'reload schema';
commit;
