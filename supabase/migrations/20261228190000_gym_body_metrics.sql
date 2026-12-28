create table public.gym_body_metrics (
  profile_id uuid primary key references public.gym_profiles(id) on delete cascade,
  weight_kg numeric(4,1) not null check (weight_kg between 1 and 500),
  height_cm numeric(4,1) not null check (height_cm between 30 and 300),
  age smallint check (age between 1 and 120),
  sex text check (sex in ('female', 'male', 'other')),
  updated_at timestamptz not null default now()
);

alter table public.gym_body_metrics enable row level security;

revoke all on public.gym_body_metrics from anon, authenticated;
grant select, insert, update on public.gym_body_metrics to authenticated;

create policy gym_body_metrics_read_self
  on public.gym_body_metrics for select to authenticated
  using (profile_id = (select auth.uid()));

create policy gym_body_metrics_insert_self
  on public.gym_body_metrics for insert to authenticated
  with check (profile_id = (select auth.uid()));

create policy gym_body_metrics_update_self
  on public.gym_body_metrics for update to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));
