-- The gym-user-admin Edge Function needs these privileges on its server-only client.
-- Keep authenticated/anon grants and row-level security unchanged.
grant select, insert, update on table public.gym_profiles to service_role;
