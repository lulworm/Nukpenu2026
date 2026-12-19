-- Live tap counting is disabled for this election. Collation happens after voting ends.
drop policy if exists turnout_insert on public.ec_turnout_events;
