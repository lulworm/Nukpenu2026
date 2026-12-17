-- Election display fields
alter table public.ec_elections
  add column if not exists subtitle text,
  add column if not exists description text;

-- Singleton app customization
create table if not exists public.ec_app_settings (
  id uuid primary key default gen_random_uuid(),
  singleton boolean not null default true,
  app_title text not null default 'NDC 2026 Collation',
  app_tagline text not null default 'Polling day command',
  org_name text not null default 'National Democratic Congress',
  support_contact text,
  login_help_text text not null default 'Sign in with your agent code and password.',
  monitor_headline text not null default 'Operational turnout',
  show_our_candidate_highlight boolean not null default true,
  heartbeat_minutes int not null default 15 check (heartbeat_minutes between 5 and 120),
  export_filename_prefix text not null default 'ndc2026-collation',
  updated_at timestamptz not null default now(),
  updated_by uuid references public.ec_profiles (id),
  constraint ec_app_settings_singleton check (singleton = true),
  constraint ec_app_settings_one_row unique (singleton)
);

insert into public.ec_app_settings (singleton)
values (true)
on conflict (singleton) do nothing;

alter table public.ec_app_settings enable row level security;

drop policy if exists app_settings_select on public.ec_app_settings;
create policy app_settings_select on public.ec_app_settings
  for select to authenticated
  using (true);

drop policy if exists app_settings_admin on public.ec_app_settings;
create policy app_settings_admin on public.ec_app_settings
  for all to authenticated
  using (public.ec_current_role() = 'admin')
  with check (public.ec_current_role() = 'admin');

grant select on public.ec_app_settings to anon, authenticated;
grant insert, update, delete on public.ec_app_settings to authenticated;
grant select on public.ec_elections to anon;

drop policy if exists app_settings_select_anon on public.ec_app_settings;
create policy app_settings_select_anon on public.ec_app_settings
  for select to anon
  using (true);

drop policy if exists elections_select_anon on public.ec_elections;
create policy elections_select_anon on public.ec_elections
  for select to anon
  using (true);

create or replace function public.ec_touch_app_settings()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists app_settings_updated_at on public.ec_app_settings;
create trigger app_settings_updated_at
  before update on public.ec_app_settings
  for each row execute function public.ec_touch_app_settings();
