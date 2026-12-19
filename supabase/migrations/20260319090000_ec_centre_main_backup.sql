-- Main + backup polling agents per centre.
-- Backup may operate only while the main agent has marked themselves on break.

do $$ begin
  create type public.ec_centre_duty as enum ('main', 'backup');
exception
  when duplicate_object then null;
end $$;

alter table public.ec_profiles
  add column if not exists centre_duty public.ec_centre_duty;

comment on column public.ec_profiles.centre_duty is
  'Polling-centre seat: main (primary) or backup. Null treated as main for legacy rows.';

alter table public.ec_centres
  add column if not exists main_on_break boolean not null default false;

comment on column public.ec_centres.main_on_break is
  'When true, the backup agent may operate the centre UI and write APIs.';

-- Backfill: sole agent → main; if two, earliest created → main, other → backup.
with ranked as (
  select
    id,
    centre_id,
    row_number() over (
      partition by centre_id
      order by created_at asc, agent_code asc
    ) as seat
  from public.ec_profiles
  where role = 'polling_agent'
    and centre_id is not null
    and centre_duty is null
)
update public.ec_profiles p
set centre_duty = case when ranked.seat = 1 then 'main'::public.ec_centre_duty else 'backup'::public.ec_centre_duty end
from ranked
where p.id = ranked.id;

-- Self-edit guard: agents cannot change their own duty/assignment.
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
      or new.centre_duty is distinct from old.centre_duty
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

-- True when the current user may write field data for this centre.
create or replace function public.ec_agent_can_operate_centre(p_centre_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    case
      when public.ec_current_role() in ('admin', 'coordinator') then true
      when public.ec_current_role() is distinct from 'polling_agent' then false
      else exists (
        select 1
        from public.ec_profiles p
        join public.ec_centres c on c.id = p_centre_id
        where p.id = auth.uid()
          and p.centre_id = p_centre_id
          and (
            coalesce(p.centre_duty, 'main') is distinct from 'backup'
            or c.main_on_break is true
          )
      )
    end;
$$;

revoke all on function public.ec_agent_can_operate_centre(uuid) from public, anon;
grant execute on function public.ec_agent_can_operate_centre(uuid) to authenticated;

-- Turnout taps
drop policy if exists turnout_insert on public.ec_turnout_events;
create policy turnout_insert on public.ec_turnout_events for insert to authenticated
  with check (
    public.ec_can_access_centre(centre_id)
    and recorded_by = auth.uid()
    and public.ec_current_role() in ('polling_agent', 'admin')
    and public.ec_agent_can_operate_centre(centre_id)
    and not public.ec_election_is_locked()
  );

-- Centre status updates (start/end voting, break flag)
drop policy if exists centres_polling_update on public.ec_centres;
create policy centres_polling_update on public.ec_centres for update to authenticated
  using (
    public.ec_current_role() = 'polling_agent'
    and id = (select centre_id from public.ec_profiles where id = auth.uid())
    and public.ec_agent_can_operate_centre(id)
  )
  with check (
    public.ec_current_role() = 'polling_agent'
    and id = (select centre_id from public.ec_profiles where id = auth.uid())
    and public.ec_agent_can_operate_centre(id)
  );

-- Allow the main agent to toggle break even while not "operating" as backup would.
-- The operate check above would block a backup from toggling, which is correct.
-- Main always passes ec_agent_can_operate_centre. Good.

-- Opening / incidental submissions from the agent client
drop policy if exists submissions_insert on public.ec_submissions;
create policy submissions_insert on public.ec_submissions for insert to authenticated
  with check (
    public.ec_can_access_centre(centre_id)
    and public.ec_current_role() in ('polling_agent', 'admin')
    and public.ec_agent_can_operate_centre(centre_id)
    and not public.ec_election_is_locked()
  );

drop policy if exists submissions_update on public.ec_submissions;
create policy submissions_update on public.ec_submissions for update to authenticated
  using (
    public.ec_can_access_centre(centre_id)
    and (
      (
        public.ec_current_role() = 'polling_agent'
        and status in ('draft', 'returned', 'submitted')
        and public.ec_agent_can_operate_centre(centre_id)
      )
      or public.ec_current_role() in ('admin', 'coordinator')
    )
  )
  with check (public.ec_can_access_centre(centre_id));

drop policy if exists count_lines_write on public.ec_count_lines;
create policy count_lines_write on public.ec_count_lines for all to authenticated
  using (
    exists (
      select 1 from public.ec_submissions s
      where s.id = submission_id
        and public.ec_can_access_centre(s.centre_id)
        and public.ec_agent_can_operate_centre(s.centre_id)
        and (
          s.status in ('draft', 'returned')
          or public.ec_current_role() in ('admin', 'coordinator')
        )
    )
    and public.ec_current_role() in ('polling_agent', 'admin', 'coordinator')
  )
  with check (
    exists (
      select 1 from public.ec_submissions s
      where s.id = submission_id
        and public.ec_can_access_centre(s.centre_id)
        and public.ec_agent_can_operate_centre(s.centre_id)
    )
  );

drop policy if exists booklets_write_agent on public.ec_booklets;
create policy booklets_write_agent on public.ec_booklets for insert to authenticated
  with check (
    public.ec_can_access_centre(centre_id)
    and public.ec_current_role() in ('polling_agent', 'admin', 'coordinator')
    and public.ec_agent_can_operate_centre(centre_id)
    and not public.ec_election_is_locked()
  );

drop policy if exists booklets_update_agent on public.ec_booklets;
create policy booklets_update_agent on public.ec_booklets for update to authenticated
  using (
    public.ec_can_access_centre(centre_id)
    and public.ec_current_role() in ('polling_agent', 'admin', 'coordinator')
    and public.ec_agent_can_operate_centre(centre_id)
    and not public.ec_election_is_locked()
  )
  with check (
    public.ec_can_access_centre(centre_id)
    and public.ec_current_role() in ('polling_agent', 'admin', 'coordinator')
    and public.ec_agent_can_operate_centre(centre_id)
  );

drop policy if exists incidents_insert on public.ec_incidents;
create policy incidents_insert on public.ec_incidents for insert to authenticated
  with check (
    public.ec_can_access_centre(centre_id)
    and reported_by = auth.uid()
    and public.ec_current_role() in ('polling_agent', 'admin', 'coordinator')
    and public.ec_agent_can_operate_centre(centre_id)
  );
