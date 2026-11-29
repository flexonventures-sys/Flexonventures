-- Real vs test data, and team logos.

-- Test/demo tournaments (format verification runs etc.) stay usable but are hidden from the
-- captain-creation and registration pickers. The verify-formats runs create codes starting "vf".
alter table tournaments add column if not exists is_test boolean not null default false;
update tournaments set is_test = true where code like 'vf%' and is_test = false;

-- Team logos (optional), shown wherever the team appears. Uploaded by staff through the API only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('team-logos', 'team-logos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
