-- Admin console (organiser design) operations: tournament cover photos, desk check-in.

-- Cover photo for the tournament tiles and header; without one the court art is drawn.
alter table tournaments add column if not exists cover_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tournament-covers', 'tournament-covers', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Check-in at the desk on matchday: set when the entry reports, cleared if undone.
alter table entries add column if not exists checked_in_at timestamptz;
