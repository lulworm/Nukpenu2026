-- Policies and helpers for backup_agent (enum value already committed).

create or replace function public.ec_can_access_centre(p_centre_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.ec_profiles p
    left join public.ec_centres c on c.id = p_centre_id
    where p.id = auth.uid()
      and (
        p.role in ('admin', 'coordinator', 'monitor', 'observer')
        or (p.role = 'cluster_agent' and p.cluster_id = c.cluster_id)
        or (
          p.role in ('polling_agent', 'backup_agent')
          and p.centre_id = p_centre_id
        )
      )
  );
$$;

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
      when public.ec_current_role() not in ('polling_agent', 'backup_agent') then false
      else exists (
        select 1
        from public.ec_profiles p
        join public.ec_centres c on c.id = p_centre_id
        where p.id = auth.uid()
          and p.centre_id = p_centre_id
          and (
            (
              p.role is distinct from 'backup_agent'
              and coalesce(p.centre_duty, 'main') is distinct from 'backup'
            )
            or c.main_on_break is true
          )
      )
    end;
$$;

drop policy if exists turnout_insert on public.ec_turnout_events;
create policy turnout_insert on public.ec_turnout_events for insert to authenticated
  with check (
    public.ec_can_access_centre(centre_id)
    and recorded_by = auth.uid()
    and public.ec_current_role() in ('polling_agent', 'backup_agent', 'admin')
    and public.ec_agent_can_operate_centre(centre_id)
    and not public.ec_election_is_locked()
  );

drop policy if exists centres_polling_update on public.ec_centres;
create policy centres_polling_update on public.ec_centres for update to authenticated
  using (
    public.ec_current_role() in ('polling_agent', 'backup_agent')
    and id = (select centre_id from public.ec_profiles where id = auth.uid())
    and public.ec_agent_can_operate_centre(id)
  )
  with check (
    public.ec_current_role() in ('polling_agent', 'backup_agent')
    and id = (select centre_id from public.ec_profiles where id = auth.uid())
    and public.ec_agent_can_operate_centre(id)
  );

drop policy if exists submissions_insert on public.ec_submissions;
create policy submissions_insert on public.ec_submissions for insert to authenticated
  with check (
    public.ec_can_access_centre(centre_id)
    and public.ec_current_role() in ('polling_agent', 'backup_agent', 'admin')
    and public.ec_agent_can_operate_centre(centre_id)
    and not public.ec_election_is_locked()
  );

drop policy if exists submissions_update on public.ec_submissions;
create policy submissions_update on public.ec_submissions for update to authenticated
  using (
    public.ec_can_access_centre(centre_id)
    and (
      (
        public.ec_current_role() in ('polling_agent', 'backup_agent')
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
    and public.ec_current_role() in ('polling_agent', 'backup_agent', 'admin', 'coordinator')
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
    and public.ec_current_role() in ('polling_agent', 'backup_agent', 'admin', 'coordinator')
    and public.ec_agent_can_operate_centre(centre_id)
    and not public.ec_election_is_locked()
  );

drop policy if exists booklets_update_agent on public.ec_booklets;
create policy booklets_update_agent on public.ec_booklets for update to authenticated
  using (
    public.ec_can_access_centre(centre_id)
    and public.ec_current_role() in ('polling_agent', 'backup_agent', 'admin', 'coordinator')
    and public.ec_agent_can_operate_centre(centre_id)
    and not public.ec_election_is_locked()
  )
  with check (
    public.ec_can_access_centre(centre_id)
    and public.ec_current_role() in ('polling_agent', 'backup_agent', 'admin', 'coordinator')
    and public.ec_agent_can_operate_centre(centre_id)
  );

drop policy if exists incidents_insert on public.ec_incidents;
create policy incidents_insert on public.ec_incidents for insert to authenticated
  with check (
    public.ec_can_access_centre(centre_id)
    and reported_by = auth.uid()
    and public.ec_current_role() in ('polling_agent', 'backup_agent', 'admin', 'coordinator')
    and public.ec_agent_can_operate_centre(centre_id)
  );

create or replace function public.ec_centres_guard_break_toggle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_role public.ec_app_role;
begin
  if new.main_on_break is not distinct from old.main_on_break then
    return new;
  end if;

  if auth.uid() is null then
    return new;
  end if;

  actor_role := public.ec_current_role();
  if actor_role in ('admin', 'coordinator') then
    return new;
  end if;

  if actor_role is distinct from 'polling_agent' then
    raise exception 'Only the main polling agent can set On break';
  end if;

  if not exists (
    select 1
    from public.ec_profiles p
    where p.id = auth.uid()
      and p.centre_id = new.id
      and p.role = 'polling_agent'
  ) then
    raise exception 'Only the main polling agent can set On break';
  end if;

  return new;
end;
$$;

update public.ec_profiles
set role = 'backup_agent'
where role = 'polling_agent'
  and centre_duty = 'backup';
