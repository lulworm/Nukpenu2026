-- Users may edit their own display name (and heartbeat / password flags),
-- but must not change role, agent code, assignment, or active status.

create or replace function public.ec_profiles_guard_self_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and auth.uid() = old.id then
    if new.role is distinct from old.role
      or new.agent_code is distinct from old.agent_code
      or new.cluster_id is distinct from old.cluster_id
      or new.centre_id is distinct from old.centre_id
      or new.is_active is distinct from old.is_active
      or new.id is distinct from old.id
    then
      raise exception
        'Personal settings can only update your name. Ask an admin to change role or assignment.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_self_update on public.ec_profiles;
create trigger profiles_guard_self_update
  before update on public.ec_profiles
  for each row
  execute function public.ec_profiles_guard_self_update();
