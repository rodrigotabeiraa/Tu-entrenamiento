-- Review decisions are independent of routine plans and training records.
create table public.gym_radar_reviews (
 id uuid primary key,
 profile_id uuid not null references public.gym_profiles(id) on delete cascade,
 coach_id uuid not null default auth.uid() references public.gym_profiles(id) on delete cascade,
 signal_key text not null check (signal_key ~ '^[0-9a-f]{16}$'),
 kind text not null check (kind in ('record','effort','exercise','activity','trend','proposal')),
 signal_title text not null check (length(btrim(signal_title)) between 1 and 150),
 signal_text text not null check (length(btrim(signal_text)) between 1 and 650),
 source_week date not null check (extract(isodow from source_week)=1),
 training_day smallint check (training_day between 1 and 6),
 action text not null check (action in ('reviewed','accepted','edited','dismissed')),
 note text not null default '' check (length(note)<=1000),
 notify_athlete boolean not null default false,
 created_at timestamptz not null default now(),
 unique (profile_id,signal_key),
 check ((kind='proposal' and action in ('accepted','edited','dismissed')) or (kind<>'proposal' and action='reviewed')),
 check (action<>'edited' or length(btrim(note))>0),
 check (action<>'dismissed' or not notify_athlete)
);
create index gym_radar_reviews_signal on public.gym_radar_reviews(signal_key);
create index gym_radar_reviews_recent on public.gym_radar_reviews(created_at desc,id desc);
alter table public.gym_radar_reviews enable row level security;
revoke all on public.gym_radar_reviews from public,anon,authenticated,service_role;
grant select on public.gym_radar_reviews to authenticated;
grant insert(id,profile_id,signal_key,kind,signal_title,signal_text,source_week,training_day,action,note,notify_athlete)
 on public.gym_radar_reviews to authenticated;
create policy gym_radar_reviews_read on public.gym_radar_reviews for select to authenticated
 using ((select public.gym_is_coach()));
create policy gym_radar_reviews_create on public.gym_radar_reviews for insert to authenticated
 with check ((select public.gym_is_coach()) and coach_id=(select auth.uid())
 and exists(select 1 from public.gym_profiles p where p.id=gym_radar_reviews.profile_id and p.role='athlete' and p.is_active));

-- Optional notification uses the existing private message channel. The
-- insert and the message commit atomically, with the same UUID for idempotence.
-- This trigger runs as the caller and is subject to existing messaging RLS.
create function public.gym_radar_review_message() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.notify_athlete then
   insert into public.gym_coach_messages(id,profile_id,sender_role,body)
   values(new.id,new.profile_id,'coach','Seguimiento MOTI · '||new.signal_title||E'\n'
      ||case new.action when 'accepted' then 'Tu profe quiere revisar una posible progresión en la próxima sesión.'
        when 'edited' then 'Tu profe dejó una indicación para revisar.'
        else 'Tu profe revisó una observación de tu entrenamiento.' end
      ||case when length(btrim(new.note))>0 then E'\n'||new.note else '' end
      ||E'\nLa rutina no se ha modificado automáticamente.');
 end if;
 return new;
end $$;
revoke all on function public.gym_radar_review_message() from public,anon,authenticated,service_role;
create trigger gym_radar_review_notify after insert on public.gym_radar_reviews
for each row execute function public.gym_radar_review_message();
