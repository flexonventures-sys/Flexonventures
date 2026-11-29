-- Player self-registration profile fields, temporary team-captain access, and profile photos.

-- Player profile: age, separate DUPR singles/doubles levels, one DUPR ID, photo (all but age/sex optional)
alter table players add column if not exists age smallint check (age between 5 and 100);
alter table players add column if not exists dupr_singles numeric(4,3) check (dupr_singles between 1 and 8);
alter table players add column if not exists dupr_doubles numeric(4,3) check (dupr_doubles between 1 and 8);
alter table players add column if not exists dupr_id text check (char_length(dupr_id) <= 20);
alter table players add column if not exists photo_url text;

-- Team captain access is per tournament (teams belong to one tournament). The organiser can pause it
-- (owner_access) or let it lapse automatically (owner_until). Null owner_until = until revoked.
alter table teams add column if not exists owner_until timestamptz;

-- Public bucket for profile photos; uploads go through the API with the service role only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
