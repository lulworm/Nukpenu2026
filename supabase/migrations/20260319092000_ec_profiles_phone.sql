alter table public.ec_profiles
  add column if not exists phone text;

comment on column public.ec_profiles.phone is
  'Optional phone from field roster / Excel import.';
