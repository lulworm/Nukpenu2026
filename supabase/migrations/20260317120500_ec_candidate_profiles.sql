-- Candidate profiling fields
alter table public.ec_candidates
  add column if not exists region text,
  add column if not exists constituency text,
  add column if not exists previous_position text,
  add column if not exists previous_position_from_year int
    check (
      previous_position_from_year is null
      or previous_position_from_year between 1950 and 2100
    ),
  add column if not exists previous_position_to_year int
    check (
      previous_position_to_year is null
      or previous_position_to_year between 1950 and 2100
    ),
  add column if not exists photo_path text,
  add column if not exists bio text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.ec_candidates
  drop constraint if exists ec_candidates_prev_years_order;

alter table public.ec_candidates
  add constraint ec_candidates_prev_years_order
  check (
    previous_position_from_year is null
    or previous_position_to_year is null
    or previous_position_to_year >= previous_position_from_year
  );

create or replace function public.ec_touch_candidates()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists candidates_updated_at on public.ec_candidates;
create trigger candidates_updated_at
  before update on public.ec_candidates
  for each row execute function public.ec_touch_candidates();

-- Public-read candidate photo bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ec-candidate-photos',
  'ec-candidate-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists ec_candidate_photos_public_read on storage.objects;
create policy ec_candidate_photos_public_read
  on storage.objects for select
  to public
  using (bucket_id = 'ec-candidate-photos');

drop policy if exists ec_candidate_photos_admin_write on storage.objects;
create policy ec_candidate_photos_admin_write
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'ec-candidate-photos'
    and public.ec_current_role() = 'admin'
  );

drop policy if exists ec_candidate_photos_admin_update on storage.objects;
create policy ec_candidate_photos_admin_update
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'ec-candidate-photos'
    and public.ec_current_role() = 'admin'
  )
  with check (
    bucket_id = 'ec-candidate-photos'
    and public.ec_current_role() = 'admin'
  );

drop policy if exists ec_candidate_photos_admin_delete on storage.objects;
create policy ec_candidate_photos_admin_delete
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'ec-candidate-photos'
    and public.ec_current_role() = 'admin'
  );
