-- Fix infinite recursion: profiles_select queried ec_profiles under RLS.
create or replace function public.ec_current_cluster_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select cluster_id from public.ec_profiles where id = auth.uid();
$$;

revoke all on function public.ec_current_cluster_id() from public, anon;
grant execute on function public.ec_current_cluster_id() to authenticated;

drop policy if exists profiles_select on public.ec_profiles;

create policy profiles_select on public.ec_profiles for select to authenticated
  using (
    id = auth.uid()
    or public.ec_is_staff_reader()
    or (
      public.ec_current_role() = 'cluster_agent'
      and cluster_id is not null
      and cluster_id = public.ec_current_cluster_id()
    )
    or public.ec_current_role() in ('admin', 'coordinator')
  );
