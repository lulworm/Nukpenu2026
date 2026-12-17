-- NDC 2026 collation system schema

create extension if not exists "pgcrypto";

create type public.ec_app_role as enum (
  'admin',
  'coordinator',
  'cluster_agent',
  'polling_agent',
  'monitor',
  'observer'
);

create type public.ec_submission_kind as enum (
  'opening',
  'turnout_snapshot',
  'final_count'
);

create type public.ec_submission_status as enum (
  'draft',
  'submitted',
  'returned',
  'approved',
  'locked'
);

create type public.ec_centre_status as enum (
  'not_open',
  'voting',
  'closed',
  'count_submitted',
  'approved',
  'discrepancy'
);

create type public.ec_booklet_size as enum ('100', '50', '25');

create type public.ec_incident_category as enum (
  'late_opening',
  'missing_materials',
  'agent_absent',
  'violence_intimidation',
  'over_vote_suspicion',
  'ballot_shortage',
  'device_failure',
  'other'
);

create type public.ec_incident_severity as enum (
  'low',
  'medium',
  'high',
  'critical'
);

create type public.ec_incident_status as enum (
  'open',
  'acknowledged',
  'escalated',
  'resolved'
);

create type public.ec_turnout_kind as enum (
  'male',
  'female',
  'spoilt',
  'undo_male',
  'undo_female',
  'undo_spoilt'
);

-- Profiles (authorization lives here / app_metadata, never user_metadata)
create table public.ec_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  agent_code text not null unique,
  full_name text not null,
  role public.ec_app_role not null,
  cluster_id uuid,
  centre_id uuid,
  must_change_password boolean not null default true,
  is_active boolean not null default true,
  last_heartbeat_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ec_elections (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_locked boolean not null default false,
  locked_at timestamptz,
  locked_by uuid references public.ec_profiles (id),
  created_at timestamptz not null default now()
);

create table public.ec_clusters (
  id uuid primary key default gen_random_uuid(),
  election_id uuid not null references public.ec_elections (id) on delete cascade,
  number int not null check (number between 1 and 9),
  label text not null,
  created_at timestamptz not null default now(),
  unique (election_id, number)
);

create table public.ec_centres (
  id uuid primary key default gen_random_uuid(),
  election_id uuid not null references public.ec_elections (id) on delete cascade,
  cluster_id uuid not null references public.ec_clusters (id) on delete cascade,
  code text not null,
  name text not null,
  region text not null,
  sheet_label text not null,
  constituencies text[] not null default '{}',
  constituency_count int not null default 0,
  delegate_count int not null check (delegate_count >= 0),
  spare_ballot_target int not null check (spare_ballot_target >= 0),
  booklets_100 int not null default 0 check (booklets_100 >= 0),
  booklets_50 int not null default 0 check (booklets_50 >= 0),
  booklets_25 int not null default 0 check (booklets_25 >= 0),
  ballots_to_centre int not null check (ballots_to_centre >= 0),
  status public.ec_centre_status not null default 'not_open',
  voting_started_at timestamptz,
  voting_ended_at timestamptz,
  created_at timestamptz not null default now(),
  unique (election_id, code),
  unique (election_id, name)
);

alter table public.ec_profiles
  add constraint profiles_cluster_id_fkey
  foreign key (cluster_id) references public.ec_clusters (id) on delete set null;

alter table public.ec_profiles
  add constraint profiles_centre_id_fkey
  foreign key (centre_id) references public.ec_centres (id) on delete set null;

create table public.ec_offices (
  id uuid primary key default gen_random_uuid(),
  election_id uuid not null references public.ec_elections (id) on delete cascade,
  name text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (election_id, name)
);

create table public.ec_candidates (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references public.ec_offices (id) on delete cascade,
  full_name text not null,
  sort_order int not null default 0,
  is_ours boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index ec_candidates_one_ours_per_office
  on public.ec_candidates (office_id)
  where is_ours = true;

create table public.ec_booklets (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.ec_centres (id) on delete cascade,
  size public.ec_booklet_size not null,
  serial_number text not null,
  confirmed_at timestamptz,
  confirmed_by uuid references public.ec_profiles (id),
  created_at timestamptz not null default now(),
  unique (serial_number)
);

create table public.ec_turnout_events (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.ec_centres (id) on delete cascade,
  kind public.ec_turnout_kind not null,
  recorded_by uuid not null references public.ec_profiles (id),
  client_id text,
  created_at timestamptz not null default now()
);

create index turnout_events_centre_created_idx
  on public.ec_turnout_events (centre_id, created_at);

create table public.ec_submissions (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.ec_centres (id) on delete cascade,
  kind public.ec_submission_kind not null,
  status public.ec_submission_status not null default 'draft',
  payload jsonb not null default '{}'::jsonb,
  submitted_by uuid references public.ec_profiles (id),
  submitted_at timestamptz,
  reviewed_by uuid references public.ec_profiles (id),
  reviewed_at timestamptz,
  return_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index submissions_centre_kind_idx on public.ec_submissions (centre_id, kind, status);

create table public.ec_count_lines (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.ec_submissions (id) on delete cascade,
  office_id uuid not null references public.ec_offices (id) on delete cascade,
  candidate_id uuid references public.ec_candidates (id) on delete cascade,
  votes int not null default 0 check (votes >= 0),
  rejected_ballots int not null default 0 check (rejected_ballots >= 0),
  unique (submission_id, office_id, candidate_id)
);

create table public.ec_incidents (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.ec_centres (id) on delete cascade,
  reported_by uuid not null references public.ec_profiles (id),
  category public.ec_incident_category not null,
  severity public.ec_incident_severity not null default 'medium',
  status public.ec_incident_status not null default 'open',
  description text not null,
  photo_path text,
  acknowledged_by uuid references public.ec_profiles (id),
  acknowledged_at timestamptz,
  resolved_by uuid references public.ec_profiles (id),
  resolved_at timestamptz,
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ec_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.ec_profiles (id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  old_value jsonb,
  new_value jsonb,
  reason text,
  created_at timestamptz not null default now()
);

create index audit_logs_created_idx on public.ec_audit_logs (created_at desc);

-- Helper functions for RLS (security invoker; read profile of caller)
create or replace function public.ec_current_profile()
returns public.ec_profiles
language sql
stable
security definer
set search_path = public
as $$
  select * from public.ec_profiles where id = auth.uid();
$$;

create or replace function public.ec_current_role()
returns public.ec_app_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.ec_profiles where id = auth.uid();
$$;

create or replace function public.ec_is_staff_reader()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select role in ('admin', 'coordinator', 'monitor', 'observer')
     from public.ec_profiles where id = auth.uid()),
    false
  );
$$;

create or replace function public.ec_current_cluster_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select cluster_id from public.ec_profiles where id = auth.uid();
$$;

create or replace function public.ec_can_manage_cluster(p_cluster_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.ec_profiles p
    where p.id = auth.uid()
      and (
        p.role in ('admin', 'coordinator')
        or (p.role = 'cluster_agent' and p.cluster_id = p_cluster_id)
      )
  );
$$;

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
        or (p.role = 'polling_agent' and p.centre_id = p_centre_id)
      )
  );
$$;

create or replace function public.ec_election_is_locked()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_locked from public.ec_elections order by created_at limit 1), false);
$$;

-- Turnout live totals view
create or replace view public.ec_centre_turnout
with (security_invoker = true)
as
select
  centre_id,
  sum(case when kind = 'male' then 1 when kind = 'undo_male' then -1 else 0 end)::int as male_count,
  sum(case when kind = 'female' then 1 when kind = 'undo_female' then -1 else 0 end)::int as female_count,
  sum(case when kind = 'spoilt' then 1 when kind = 'undo_spoilt' then -1 else 0 end)::int as spoilt_count,
  sum(
    case
      when kind in ('male', 'female') then 1
      when kind in ('undo_male', 'undo_female') then -1
      else 0
    end
  )::int as voted_count,
  max(created_at) as last_event_at
from public.ec_turnout_events
group by centre_id;

-- Updated_at trigger
create or replace function public.ec_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.ec_profiles
  for each row execute function public.ec_set_updated_at();
create trigger submissions_updated_at before update on public.ec_submissions
  for each row execute function public.ec_set_updated_at();
create trigger incidents_updated_at before update on public.ec_incidents
  for each row execute function public.ec_set_updated_at();

-- RLS
alter table public.ec_profiles enable row level security;
alter table public.ec_elections enable row level security;
alter table public.ec_clusters enable row level security;
alter table public.ec_centres enable row level security;
alter table public.ec_offices enable row level security;
alter table public.ec_candidates enable row level security;
alter table public.ec_booklets enable row level security;
alter table public.ec_turnout_events enable row level security;
alter table public.ec_submissions enable row level security;
alter table public.ec_count_lines enable row level security;
alter table public.ec_incidents enable row level security;
alter table public.ec_audit_logs enable row level security;

-- Profiles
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

create policy profiles_update_self on public.ec_profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy profiles_admin_all on public.ec_profiles for all to authenticated
  using (public.ec_current_role() in ('admin', 'coordinator'))
  with check (public.ec_current_role() in ('admin', 'coordinator'));

-- Elections / clusters / centres / offices / candidates: readable by authenticated with access
create policy elections_select on public.ec_elections for select to authenticated using (true);
create policy elections_admin on public.ec_elections for all to authenticated
  using (public.ec_current_role() in ('admin', 'coordinator'))
  with check (public.ec_current_role() in ('admin', 'coordinator'));

create policy clusters_select on public.ec_clusters for select to authenticated using (true);
create policy clusters_admin on public.ec_clusters for all to authenticated
  using (public.ec_current_role() = 'admin')
  with check (public.ec_current_role() = 'admin');

create policy centres_select on public.ec_centres for select to authenticated
  using (public.ec_can_access_centre(id));
create policy centres_admin on public.ec_centres for all to authenticated
  using (public.ec_current_role() in ('admin', 'coordinator'))
  with check (public.ec_current_role() in ('admin', 'coordinator'));
create policy centres_cluster_update on public.ec_centres for update to authenticated
  using (public.ec_can_manage_cluster(cluster_id))
  with check (public.ec_can_manage_cluster(cluster_id));
create policy centres_polling_update on public.ec_centres for update to authenticated
  using (
    public.ec_current_role() = 'polling_agent'
    and id = (select centre_id from public.ec_profiles where id = auth.uid())
    and not public.ec_election_is_locked()
  )
  with check (
    public.ec_current_role() = 'polling_agent'
    and id = (select centre_id from public.ec_profiles where id = auth.uid())
  );

create policy offices_select on public.ec_offices for select to authenticated using (true);
create policy offices_admin on public.ec_offices for all to authenticated
  using (public.ec_current_role() = 'admin')
  with check (public.ec_current_role() = 'admin');

create policy candidates_select on public.ec_candidates for select to authenticated using (true);
create policy candidates_admin on public.ec_candidates for all to authenticated
  using (public.ec_current_role() = 'admin')
  with check (public.ec_current_role() = 'admin');

-- Booklets
create policy booklets_select on public.ec_booklets for select to authenticated
  using (public.ec_can_access_centre(centre_id));
create policy booklets_write_agent on public.ec_booklets for insert to authenticated
  with check (
    public.ec_can_access_centre(centre_id)
    and public.ec_current_role() in ('polling_agent', 'cluster_agent', 'admin', 'coordinator')
    and not public.ec_election_is_locked()
  );
create policy booklets_update_agent on public.ec_booklets for update to authenticated
  using (
    public.ec_can_access_centre(centre_id)
    and public.ec_current_role() in ('polling_agent', 'cluster_agent', 'admin', 'coordinator')
    and not public.ec_election_is_locked()
  )
  with check (
    public.ec_can_access_centre(centre_id)
    and public.ec_current_role() in ('polling_agent', 'cluster_agent', 'admin', 'coordinator')
  );

-- Turnout
create policy turnout_select on public.ec_turnout_events for select to authenticated
  using (public.ec_can_access_centre(centre_id));
create policy turnout_insert on public.ec_turnout_events for insert to authenticated
  with check (
    public.ec_can_access_centre(centre_id)
    and recorded_by = auth.uid()
    and public.ec_current_role() in ('polling_agent', 'admin')
    and not public.ec_election_is_locked()
  );

-- Submissions
create policy submissions_select on public.ec_submissions for select to authenticated
  using (public.ec_can_access_centre(centre_id));
create policy submissions_insert on public.ec_submissions for insert to authenticated
  with check (
    public.ec_can_access_centre(centre_id)
    and public.ec_current_role() in ('polling_agent', 'admin')
    and not public.ec_election_is_locked()
  );
create policy submissions_update on public.ec_submissions for update to authenticated
  using (
    public.ec_can_access_centre(centre_id)
    and (
      (public.ec_current_role() = 'polling_agent' and status in ('draft', 'returned'))
      or public.ec_current_role() in ('cluster_agent', 'admin', 'coordinator')
    )
  )
  with check (public.ec_can_access_centre(centre_id));

create policy count_lines_select on public.ec_count_lines for select to authenticated
  using (
    exists (
      select 1 from public.ec_submissions s
      where s.id = submission_id and public.ec_can_access_centre(s.centre_id)
    )
  );
create policy count_lines_write on public.ec_count_lines for all to authenticated
  using (
    exists (
      select 1 from public.ec_submissions s
      where s.id = submission_id
        and public.ec_can_access_centre(s.centre_id)
        and s.status in ('draft', 'returned')
    )
    and public.ec_current_role() in ('polling_agent', 'admin')
  )
  with check (
    exists (
      select 1 from public.ec_submissions s
      where s.id = submission_id and public.ec_can_access_centre(s.centre_id)
    )
  );

-- Incidents
create policy incidents_select on public.ec_incidents for select to authenticated
  using (public.ec_can_access_centre(centre_id));
create policy incidents_insert on public.ec_incidents for insert to authenticated
  with check (
    public.ec_can_access_centre(centre_id)
    and reported_by = auth.uid()
    and public.ec_current_role() in ('polling_agent', 'cluster_agent', 'admin', 'coordinator')
  );
create policy incidents_update on public.ec_incidents for update to authenticated
  using (
    public.ec_can_access_centre(centre_id)
    and public.ec_current_role() in ('cluster_agent', 'coordinator', 'admin')
  )
  with check (public.ec_can_access_centre(centre_id));

-- Audit
create policy audit_select on public.ec_audit_logs for select to authenticated
  using (public.ec_current_role() in ('admin', 'coordinator', 'monitor'));
create policy audit_insert on public.ec_audit_logs for insert to authenticated
  with check (actor_id = auth.uid() or public.ec_current_role() in ('admin', 'coordinator'));

-- Grants for Data API (ec_ tables only — do not broaden access to other public tables)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on
  public.ec_profiles,
  public.ec_elections,
  public.ec_clusters,
  public.ec_centres,
  public.ec_offices,
  public.ec_candidates,
  public.ec_booklets,
  public.ec_turnout_events,
  public.ec_submissions,
  public.ec_count_lines,
  public.ec_incidents,
  public.ec_audit_logs
to authenticated;
grant select on public.ec_centre_turnout to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Realtime (ignore if already added)
do $$
begin
  alter publication supabase_realtime add table public.ec_turnout_events;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.ec_submissions;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.ec_incidents;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.ec_centres;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.ec_profiles;
exception when duplicate_object then null;
end $$;
