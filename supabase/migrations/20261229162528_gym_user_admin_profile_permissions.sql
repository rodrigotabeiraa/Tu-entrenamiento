-- Restore the minimum backend privileges used by gym-user-admin.
-- Only the server-held service_role receives these grants; athlete and
-- coach client roles retain their existing permissions and RLS policies.
grant select (id, role, display_name),
      insert (id, role, display_name),
      update (id, role, display_name)
on table public.gym_profiles to service_role;
