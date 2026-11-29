create table if not exists public.site_businesses (
  key text primary key check (key in ('play', 'builds', 'events', 'venues')),
  position integer not null,
  title text not null,
  line text not null,
  status text not null check (status in ('active', 'enquire', 'coming_soon')),
  action_label text not null default '',
  updated_by text,
  updated_at timestamptz not null default now(),
  constraint play_always_active check (key <> 'play' or status = 'active')
);

insert into public.site_businesses (key, position, title, line, status, action_label)
values
  ('play', 1, 'FLEXON Play', 'Tournaments, live court scores, draws and player ratings.', 'active', 'Open Play Hub'),
  ('builds', 2, 'FLEXON Builds', 'Turnkey pickleball & padel court construction, surfaces, lighting and fencing.', 'enquire', 'Request a Build Quote'),
  ('events', 3, 'FLEXON Events', 'Corporate leagues, club championships, brand activations and community playdays.', 'enquire', 'Plan an Event'),
  ('venues', 4, 'FLEXON Venues', 'Court booking, coaching academies and partner club network.', 'coming_soon', 'Coming soon')
on conflict (key) do nothing;

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  business_key text not null references public.site_businesses(key),
  name text not null,
  phone text not null,
  email text,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists enquiries_created_idx on public.enquiries (created_at desc);
create index if not exists enquiries_business_idx on public.enquiries (business_key, read_at);

alter table public.site_businesses enable row level security;
alter table public.enquiries enable row level security;

drop policy if exists "site_businesses_public_read" on public.site_businesses;
create policy "site_businesses_public_read" on public.site_businesses
  for select using (true);
