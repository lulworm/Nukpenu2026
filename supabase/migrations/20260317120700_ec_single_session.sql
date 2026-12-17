-- One active login per account: newer sign-in replaces the previous session id.
alter table public.ec_profiles
  add column if not exists active_session_id text;

comment on column public.ec_profiles.active_session_id is
  'Opaque id for the sole allowed browser session; rotated on each successful login.';
