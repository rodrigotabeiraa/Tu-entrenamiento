begin;

-- Reusable prescriptions only, independent of athlete plans and training logs.
create table public.gym_routine_templates (
  id uuid primary key,
  coach_id uuid not null default auth.uid() references public.gym_profiles(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 80),
  days jsonb not null check (jsonb_typeof(days) = 'object'
    and jsonb_typeof(days->'1') is not distinct from 'array'
    and jsonb_typeof(days->'3') is not distinct from 'array'
    and jsonb_typeof(days->'5') is not distinct from 'array'
    and octet_length(days::text) <= 120000),
  created_at timestamptz not null default now()
);
create index gym_routine_templates_coach_created on public.gym_routine_templates(coach_id,created_at desc);
alter table public.gym_routine_templates enable row level security;
revoke all on public.gym_routine_templates from public, anon, authenticated;
grant select, delete on public.gym_routine_templates to authenticated;
grant insert(id,title,days) on public.gym_routine_templates to authenticated;
create policy gym_templates_read_own on public.gym_routine_templates for select to authenticated
  using ((select public.gym_is_coach()) and coach_id=(select auth.uid()));
create policy gym_templates_insert_own on public.gym_routine_templates for insert to authenticated
  with check ((select public.gym_is_coach()) and coach_id=(select auth.uid()));
create policy gym_templates_delete_own on public.gym_routine_templates for delete to authenticated
  using ((select public.gym_is_coach()) and coach_id=(select auth.uid()));

-- Immutable messages: no user can alter the sender, creation time or role.
-- All authorized coaches (the app's existing coach role) can read/reply.
create table public.gym_coach_messages (
  id uuid primary key,
  profile_id uuid not null references public.gym_profiles(id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.gym_profiles(id) on delete cascade,
  sender_role text not null check (sender_role in ('athlete','coach')),
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index gym_coach_messages_profile_created on public.gym_coach_messages(profile_id,created_at desc,id);
alter table public.gym_coach_messages enable row level security;
revoke all on public.gym_coach_messages from public,anon,authenticated;
grant select on public.gym_coach_messages to authenticated;
grant insert(id,profile_id,sender_role,body) on public.gym_coach_messages to authenticated;
create policy gym_coach_messages_read on public.gym_coach_messages for select to authenticated
  using ((select public.gym_is_coach()) or (profile_id=(select auth.uid()) and (select public.gym_can_access_training())));
create policy gym_coach_messages_send on public.gym_coach_messages for insert to authenticated
  with check (
    sender_id=(select auth.uid()) and
    ((sender_role='coach' and (select public.gym_is_coach()) and
      exists(select 1 from public.gym_profiles p where p.id=gym_coach_messages.profile_id and p.role='athlete' and p.is_active))
     or (sender_role='athlete' and profile_id=(select auth.uid()) and
      (select public.gym_can_access_training()) and not (select public.gym_is_coach())))
  );

-- Approval pertains only to the exact athlete, routine version, training
-- slot, original movement, proposed movement and prescription.
create table public.gym_alternative_requests (
  id uuid primary key,
  profile_id uuid not null default auth.uid() references public.gym_profiles(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start)=1),
  training_day smallint not null check (training_day in (1,3,5)),
  routine_version bigint not null check (routine_version>=1),
  original_id text not null check (original_id ~ '^[a-zA-Z0-9_-]{1,100}$'),
  original_name text not null check (length(btrim(original_name)) between 1 and 150),
  original_kind text not null check (length(btrim(original_kind)) between 1 and 100),
  candidate_name text not null check (length(btrim(candidate_name)) between 1 and 150),
  candidate_kind text not null check (length(btrim(candidate_kind)) between 1 and 100),
  sets smallint not null check (sets between 1 and 30),
  reps smallint not null check (reps between 1 and 100),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decision_note text not null default '' check (length(decision_note)<=1000),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.gym_profiles(id) on delete set null,
  unique(profile_id,week_start,training_day,routine_version,original_id,candidate_name,candidate_kind,sets,reps)
);
create index gym_alternative_requests_profile_created on public.gym_alternative_requests(profile_id,created_at desc);
create index gym_alternative_requests_pending on public.gym_alternative_requests(created_at) where status='pending';
alter table public.gym_alternative_requests enable row level security;
revoke all on public.gym_alternative_requests from public,anon,authenticated;
grant select on public.gym_alternative_requests to authenticated;
grant insert(id,week_start,training_day,routine_version,original_id,original_name,original_kind,candidate_name,candidate_kind,sets,reps) on public.gym_alternative_requests to authenticated;
grant update(status,decision_note) on public.gym_alternative_requests to authenticated;
create policy gym_alternative_requests_read on public.gym_alternative_requests for select to authenticated
  using ((select public.gym_is_coach()) or (profile_id=(select auth.uid()) and (select public.gym_can_access_training())));
create policy gym_alternative_requests_send on public.gym_alternative_requests for insert to authenticated
  with check (profile_id=(select auth.uid()) and (select public.gym_can_access_training()) and not (select public.gym_is_coach())
     and status='pending' and decided_at is null and decided_by is null
     and exists (
       select 1 from public.gym_routines r
       cross join lateral jsonb_array_elements(r.plan #> array['days',gym_alternative_requests.training_day::text]) as e(item)
       where r.profile_id=gym_alternative_requests.profile_id and r.version=gym_alternative_requests.routine_version
         and e.item->>'id'=gym_alternative_requests.original_id
         and e.item->>'name'=gym_alternative_requests.original_name
         and e.item->>'kind'=gym_alternative_requests.original_kind
     ));
create policy gym_alternative_requests_decide on public.gym_alternative_requests for update to authenticated
  using ((select public.gym_is_coach()) and status='pending')
  with check ((select public.gym_is_coach()) and status in ('approved','rejected')
    and (status='rejected' or exists(
      select 1 from public.gym_routines r where r.profile_id=gym_alternative_requests.profile_id and r.version=gym_alternative_requests.routine_version
    )));

-- SECURITY INVOKER, not an exposed privileged endpoint. Trigger supplies
-- authentic decision attribution; direct clients cannot write these columns.
create function public.gym_stamp_alternative_decision() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if not public.gym_is_coach() or old.status <> 'pending' or new.status not in ('approved','rejected') then
    raise exception 'No se puede cambiar esta decisión.' using errcode='42501';
  end if;
  new.decided_at := now();
  new.decided_by := auth.uid();
  return new;
end
$$;
revoke all on function public.gym_stamp_alternative_decision() from public,anon,authenticated;
create trigger gym_alternative_decision_stamp before update on public.gym_alternative_requests
for each row execute function public.gym_stamp_alternative_decision();

commit;
