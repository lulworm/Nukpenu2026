alter table public.ec_candidates
  add column if not exists is_ours boolean not null default false;

create unique index if not exists ec_candidates_one_ours_per_office
  on public.ec_candidates (office_id)
  where is_ours = true;
