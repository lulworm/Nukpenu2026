-- Only the main agent (or staff) may change main_on_break.
create or replace function public.ec_centres_guard_break_toggle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  duty public.ec_centre_duty;
  role public.ec_app_role;
begin
  if new.main_on_break is not distinct from old.main_on_break then
    return new;
  end if;

  -- Service-role / system updates (no JWT) are allowed; APIs enforce main-only.
  if auth.uid() is null then
    return new;
  end if;

  role := public.ec_current_role();
  if role in ('admin', 'coordinator') then
    return new;
  end if;

  if role is distinct from 'polling_agent' then
    raise exception 'Only the main polling agent can set On break';
  end if;

  select p.centre_duty into duty
  from public.ec_profiles p
  where p.id = auth.uid()
    and p.centre_id = new.id;

  if coalesce(duty, 'main') = 'backup' then
    raise exception 'Only the main polling agent can set On break';
  end if;

  return new;
end;
$$;

drop trigger if exists centres_guard_break_toggle on public.ec_centres;
create trigger centres_guard_break_toggle
  before update on public.ec_centres
  for each row
  execute function public.ec_centres_guard_break_toggle();
