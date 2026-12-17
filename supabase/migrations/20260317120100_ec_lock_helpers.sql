-- Restrict SECURITY DEFINER helpers: anon/public cannot call via RPC
revoke all on function public.ec_current_profile() from public, anon;
revoke all on function public.ec_current_role() from public, anon;
revoke all on function public.ec_is_staff_reader() from public, anon;
revoke all on function public.ec_can_manage_cluster(uuid) from public, anon;
revoke all on function public.ec_can_access_centre(uuid) from public, anon;
revoke all on function public.ec_election_is_locked() from public, anon;

alter function public.ec_set_updated_at() set search_path = public;

grant execute on function public.ec_current_profile() to authenticated, service_role;
grant execute on function public.ec_current_role() to authenticated, service_role;
grant execute on function public.ec_current_cluster_id() to authenticated, service_role;
grant execute on function public.ec_is_staff_reader() to authenticated, service_role;
grant execute on function public.ec_can_manage_cluster(uuid) to authenticated, service_role;
grant execute on function public.ec_can_access_centre(uuid) to authenticated, service_role;
grant execute on function public.ec_election_is_locked() to authenticated, service_role;
