-- Files of the FLEXON web app (photos and promo videos): public read, written only by the API (service role).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fx-media', 'fx-media', true, 209715200, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
