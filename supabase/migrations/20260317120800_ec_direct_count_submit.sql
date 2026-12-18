-- Hierarchy change: polling agents submit final counts straight into the system.
-- No cluster-agent approval gate. Promote any in-flight submitted finals.

update public.ec_submissions
set
  status = 'approved',
  reviewed_at = coalesce(reviewed_at, submitted_at, now()),
  reviewed_by = coalesce(reviewed_by, submitted_by)
where kind = 'final_count'
  and status = 'submitted';

update public.ec_centres
set status = 'approved'
where status = 'count_submitted';

-- Allow polling agents to finalize their own centre's count lines and status.
drop policy if exists submissions_update on public.ec_submissions;
create policy submissions_update on public.ec_submissions for update to authenticated
  using (
    public.ec_can_access_centre(centre_id)
    and (
      (public.ec_current_role() = 'polling_agent' and status in ('draft', 'returned', 'submitted'))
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
        and (
          s.status in ('draft', 'returned')
          or (
            public.ec_current_role() in ('admin', 'coordinator')
          )
        )
    )
    and public.ec_current_role() in ('polling_agent', 'admin', 'coordinator')
  )
  with check (
    exists (
      select 1 from public.ec_submissions s
      where s.id = submission_id and public.ec_can_access_centre(s.centre_id)
    )
  );
