-- WhatsApp Cloud API OTP verification, integration settings, team pool groups, and manual override support.

alter table players add column if not exists phone_verified_at timestamptz;

alter table ties add column if not exists group_id uuid references groups(id) on delete set null;
create index if not exists ties_stage_idx on ties(stage_id);
create index if not exists groups_stage_idx on groups(stage_id, sort);

-- Allow different stages in the same category to reuse pool names like "Pool A"
alter table groups drop constraint if exists groups_category_id_name_key;
create unique index if not exists groups_stage_name_uq on groups(stage_id, name) where stage_id is not null;

-- Self-contained WhatsApp OTP store (code is HMAC-SHA256 hashed; never stored in plaintext)
create table if not exists whatsapp_otps (
  id              uuid primary key default gen_random_uuid(),
  phone           text not null,
  purpose         text not null default 'login' check (purpose in ('login', 'register', 'verify_phone', 'team_owner')),
  code_hash       text not null,
  expires_at      timestamptz not null,
  attempts        int not null default 0,
  verified_at     timestamptz,
  meta_message_id text,
  delivery_status text not null default 'queued',
  delivery_error  text,
  profile_id      uuid references profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists whatsapp_otps_phone_idx on whatsapp_otps(phone, created_at desc);
create index if not exists whatsapp_otps_msg_idx on whatsapp_otps(meta_message_id) where meta_message_id is not null;

-- Admin-managed integration credentials/settings (e.g. Meta WhatsApp Cloud API)
create table if not exists integration_settings (
  key        text primary key,
  value      jsonb not null default '{}',
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table whatsapp_otps enable row level security;
alter table integration_settings enable row level security;

drop policy if exists staff_all on whatsapp_otps;
create policy staff_all on whatsapp_otps for all using (is_staff()) with check (is_staff());

drop policy if exists staff_all on integration_settings;
create policy staff_all on integration_settings for all using (is_staff()) with check (is_staff());
