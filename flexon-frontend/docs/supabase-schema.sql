-- =============================================================================
-- FLEXON: draft Postgres schema for Supabase
-- =============================================================================
--
-- A starting point for the backend engineer, not a migration that has been run.
-- Derived from the Zod schemas in src/contract/** (the source of truth), the
-- method list in src/api/client.ts (apiSpec) and the JSDoc of every method in
-- src/api/supabase/** (which names the tables, RPCs and Edge Functions).
--
-- Conventions
-- - Table and column names are snake_case versions of the contract's camelCase
--   fields (Match.scheduledAt -> matches.scheduled_at). The adapter maps them.
-- - Ids of FLEXON entities are text (the contract's branded strings, 1 to 80
--   characters; the seed uses ids such as 'm101'). User ids are Supabase Auth
--   uuids (auth.users.id).
-- - Money is integer paise (bigint). Instants are timestamptz (UTC on the wire,
--   shown in the venue's time zone). Venue dates are date, wall-clock times time.
-- - Enums are text with a check constraint, so a new value is one ALTER.
-- - Derived numbers (places, standings, league table, entry phase, windows,
--   the score) are never stored, except matches.score_cache, which only the
--   submit-score Edge Function writes (C-13, C-15, C-30, D-E08).
-- - Rules maths lives in src/lib and runs in the Edge Functions; the database
--   only guards shape and the invariants it can see.
-- - Writes from the web app go through RPCs (security definer functions) and
--   Edge Functions, which also write audit_log. Table policies below are mostly
--   for reads; the few direct client writes are listed with their policy.
--
-- Anything uncertain is marked "TODO(engineer):".
-- Checked with the pglast parser (libpg_query, the Postgres grammar): it
-- parses. It has not been run against a database.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Domains
-- -----------------------------------------------------------------------------

-- src/contract/ids.ts: every branded id is a string of 1 to 80 characters.
create domain app_id as text check (char_length(value) between 1 and 80);
-- src/contract/common.ts PaiseSchema: integer paise, never negative.
create domain paise as bigint check (value >= 0);
-- PhoneSchema: +91 and ten digits starting 6 to 9.
create domain in_mobile as text check (value ~ '^\+91[6-9][0-9]{9}$');
-- CourtNumberSchema: courts are numbered 1 to 99 at the venue (L-07: one venue).
create domain court_no as smallint check (value between 1 and 99);
-- SideSchema: 0 is side A, 1 is side B.
create domain side_ix as smallint check (value in (0, 1));
-- PlayerSchema.rating: Flexon rating 2.00 to 6.00 (L-08, questions-log 11).
create domain flexon_rating as numeric(3, 2) check (value between 2.00 and 6.00);

-- -----------------------------------------------------------------------------
-- Sequences for numbers people read
-- -----------------------------------------------------------------------------

-- Entry numbers "FX-2471" (EntrySchema.number: FX- and 4 to 6 digits).
-- TODO(engineer): start after the highest number already issued.
create sequence entry_number_seq start 1000;
-- Receipt and GST invoice numbers (PaymentSchema). TODO(engineer): the format
-- is not in any source. GST invoices need a consecutive series per financial
-- year; agree the exact format with Flexon's accountant before going live.
create sequence receipt_number_seq;
create sequence invoice_number_seq;

-- -----------------------------------------------------------------------------
-- Shared trigger function
-- -----------------------------------------------------------------------------

create function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- Used by append-only tables (match_events, audit_log).
create function forbid_change() returns trigger
language plpgsql as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = 'P0001';
end
$$;

-- =============================================================================
-- People and access
-- =============================================================================

-- UserSchema. One row per Supabase Auth user. `roles` in the contract is
-- derived: player (a players row), owner (a team with owner_user_id or a
-- registered owner_mobile), organiser (an organisers row).
create table users (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  mobile in_mobile unique,
  email text check (email is null or char_length(email) <= 254),
  -- auth.switchRole: the role the session acts in. TODO(engineer): copy it
  -- into the JWT with a Custom Access Token hook so RLS can read it.
  active_role text not null default 'player' check (active_role in ('player', 'owner', 'organiser')),
  -- alerts.follow answers isFirstFollow from this (questions-log 12).
  first_followed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index users_email_key on users (lower(email));

-- OrganiserAccountSchema: the organiser allow-list (L-07, L-11; audit question 34).
-- Keyed by email because setup.addOrganiser takes a name and an email before
-- the person has ever logged in.
-- TODO(engineer): the contract's OrganiserAccount.userId is not nullable;
-- either create the auth user when the organiser is added (admin API) or make
-- userId nullable in the contract.
create table organisers (
  email text primary key check (email = lower(email) and char_length(email) <= 254),
  user_id uuid unique references users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  added_by uuid references users (id) on delete set null,
  added_at timestamptz not null default now()
);

-- Key-value settings: LoginCodeSettings (key 'login_codes'), PaymentsSetup
-- (key 'payments'), the venue time zone (key 'venue'), the GST supplier
-- (key 'supplier': name, gstin; GstInvoice.supplier).
-- TODO(engineer): the stub for system.now reads `app_settings.time_zone`; every
-- other stub says `settings`. One table is enough: this one.
create table settings (
  key text primary key check (key in ('login_codes', 'payments', 'venue', 'supplier')),
  value jsonb not null check (jsonb_typeof(value) = 'object'),
  updated_by uuid references users (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- SportSchema: six fixed rows (L-09).
create table sports (
  key text primary key check (key in ('pickleball', 'padel', 'badminton', 'tennis', 'table_tennis', 'squash')),
  name text not null,
  is_live boolean not null default false,
  position smallint not null
);

-- PlayerSchema: the public profile. Nothing private lives here.
create table players (
  id app_id primary key default gen_random_uuid()::text,
  -- Null for a player added by an organiser or an owner who has not logged in yet.
  user_id uuid unique references users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  area text not null default '' check (char_length(area) <= 60),
  gender text not null check (gender in ('M', 'F')),
  -- TODO(engineer): the starting rating of a new player is in no source.
  rating flexon_rating not null,
  -- L-08: free text, never fetched from or sent to DUPR.
  dupr_id text check (char_length(dupr_id) <= 40),
  photo_url text check (char_length(photo_url) <= 500),
  -- A squad_photo of the player's team (D-C20); wins over photo_url. FK below.
  photo_media_id app_id,
  -- PlayerStatsSchema: career counters kept by confirm-result.
  played integer not null default 0 check (played >= 0),
  won integer not null default 0 check (won >= 0 and won <= played),
  titles integer not null default 0 check (titles >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index players_name_idx on players (lower(name));

-- PlayerContactSchema: readable by the player and by organisers only.
-- PlayerSchema.isMobileVerified is mobile_verified_at is not null.
create table player_contacts (
  player_id app_id primary key references players (id) on delete cascade,
  -- Null for a player who has only logged in by email (L-11).
  mobile in_mobile unique,
  mobile_verified_at timestamptz,
  email text check (email is null or char_length(email) <= 254),
  email_verified_at timestamptz,
  -- Needed for age groups (D-C26); null is `date_of_birth_missing`.
  date_of_birth date,
  tshirt_size text check (tshirt_size in ('S', 'M', 'L', 'XL')),
  club text check (char_length(club) <= 80),
  emergency_contact text check (char_length(emergency_contact) <= 120),
  updated_at timestamptz not null default now()
);

-- =============================================================================
-- Photos (D-25, D-C20)
-- =============================================================================

-- MediaSchema. The bytes live in Supabase Storage (buckets at the end of this
-- file); this row says what the photo is, whose it is and where it lives.
create table media (
  id app_id primary key default gen_random_uuid()::text,
  purpose text not null check (purpose in ('tournament_cover', 'tournament_gallery', 'entry_photo', 'squad_photo', 'site_photo')),
  -- A tournament id (or the wizard draft's clientId before publishing), a
  -- player id (entry_photo), a team id (squad_photo) or a FLEXON home business
  -- key (site_photo, D-31). Not a foreign key: it points at one of four tables.
  owner_id text not null check (char_length(owner_id) between 1 and 80),
  bucket text not null check (bucket in ('tournament-media', 'squad-photos', 'entry-photos', 'site-media')),
  path text not null unique,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  -- MEDIA_MAX_BYTES: 8 MB.
  bytes integer not null check (bytes between 1 and 8388608),
  width integer not null check (width between 1 and 10000),
  height integer not null check (height between 1 and 10000),
  created_by uuid not null references users (id),
  created_at timestamptz not null default now(),
  check (
    (purpose in ('tournament_cover', 'tournament_gallery') and bucket = 'tournament-media')
    or (purpose = 'squad_photo' and bucket = 'squad-photos')
    or (purpose = 'entry_photo' and bucket = 'entry-photos')
    or (purpose = 'site_photo' and bucket = 'site-media')
  )
);
create index media_owner_idx on media (owner_id, purpose, created_at desc);

alter table players
  add constraint players_photo_media_fk foreign key (photo_media_id) references media (id) on delete set null;

-- =============================================================================
-- Tournaments, categories, registration form
-- =============================================================================

-- TournamentSchema with FormatSchema flattened into columns.
create table tournaments (
  id app_id primary key default gen_random_uuid()::text,
  -- TournamentDraft.clientId: publishing the same draft twice gives one tournament.
  client_id text not null unique check (char_length(client_id) between 8 and 80),
  name text not null check (char_length(name) between 1 and 80),
  sport text not null references sports (key),
  type text not null check (type in ('singles', 'doubles', 'league')),
  status text not null default 'upcoming' check (status in ('upcoming', 'live', 'completed', 'cancelled')),
  venue_name text not null check (char_length(venue_name) between 1 and 120),
  venue_time_zone text not null default 'Asia/Kolkata' check (char_length(venue_time_zone) between 3 and 64),
  court_count smallint not null check (court_count between 1 and 24),
  starts_on date not null,
  ends_on date not null,
  -- FormatSchema
  stage text not null check (stage in ('rr', 'ko', 'groups', 'rr_playoffs')),
  group_count smallint not null check (group_count in (1, 2, 4)),
  qualifiers_per_group smallint not null check (qualifiers_per_group in (1, 2, 4)),
  match_minutes smallint not null check (match_minutes between 10 and 120),
  points_per_win smallint not null check (points_per_win between 1 and 3),
  first_match_time time not null,
  walkover_after_minutes smallint not null check (walkover_after_minutes between 0 and 60),
  third_place text check (third_place in ('none', 'match', 'consolation')),
  min_rest_minutes smallint check (min_rest_minutes between 0 and 60),
  -- [{ label (<= 40), text (<= 200) }]
  extra_rules jsonb not null default '[]' check (jsonb_typeof(extra_rules) = 'array'),
  cover_photo_id app_id references media (id) on delete set null,
  published_at timestamptz,
  schedule_published_at timestamptz,
  results_published_at timestamptz,
  -- Not in the contract: tournaments.cancel takes a reason (also kept in audit_log).
  cancelled_reason text check (char_length(cancelled_reason) between 3 and 200),
  created_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index tournaments_listing_idx on tournaments (status, starts_on desc) where published_at is not null;

-- LeagueSettingsSchema (TournamentSchema.league), one row per league.
create table league_settings (
  tournament_id app_id primary key references tournaments (id) on delete cascade,
  team_count smallint not null check (team_count between 2 and 32),
  squad_min smallint not null check (squad_min between 1 and 30),
  squad_max smallint not null check (squad_max between 1 and 30),
  lineup_window_minutes smallint not null default 30 check (lineup_window_minutes between 5 and 240),
  playoff_team_count smallint not null check (playoff_team_count between 0 and 8),
  check (squad_min <= squad_max)
);

-- LeagueTieMatchSchema: the matches of every tie (men's doubles, mixed ...), in order.
create table league_tie_matches (
  tournament_id app_id not null references league_settings (tournament_id) on delete cascade,
  id text not null check (char_length(id) between 1 and 40),
  position smallint not null check (position between 0 and 6),
  name text not null check (char_length(name) between 1 and 60),
  category text not null check (category in ('mens', 'womens', 'mixed')),
  players smallint not null check (players in (1, 2)),
  primary key (tournament_id, id),
  unique (tournament_id, position)
);

-- CategorySchema. Rules belong to the category (C-17). Counts are never stored (C-13).
create table categories (
  id app_id primary key default gen_random_uuid()::text,
  tournament_id app_id not null references tournaments (id) on delete cascade,
  position smallint not null default 0,
  name text not null check (char_length(name) between 1 and 80),
  discipline text not null check (discipline in ('singles', 'doubles', 'mixed', 'team')),
  eligibility text not null check (eligibility in ('men', 'women', 'mixed', 'open')),
  max_entries integer not null check (max_entries between 1 and 512),
  fee_paise paise not null,
  fee_unit text not null check (fee_unit in ('player', 'pair', 'team')),
  is_offered boolean not null default true,
  -- ScoringRulesSchema as JSON (src/contract/rules.ts), read by the engines.
  -- Kept as JSON because `endChangeAt` has three states (absent, null, a number).
  rules jsonb not null check (
    rules ->> 'scoring' in ('sideout', 'rally')
    and rules ->> 'format' in ('singles', 'doubles')
    and (rules ->> 'target')::integer >= 1
    and (rules ->> 'bestOf')::integer % 2 = 1
  ),
  -- G-22, D-C26: the higher-rated player's ceiling; null is no ceiling.
  rating_ceiling flexon_rating,
  -- AgeGroupSchema: full years on 1 January of the start year, both inclusive.
  age_min smallint check (age_min between 5 and 99),
  age_max smallint check (age_max between 5 and 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, id),
  check (age_min is null or age_max is null or age_min <= age_max)
);
create index categories_tournament_idx on categories (tournament_id, position);

-- RegistrationFormSchema with EntryControlsSchema flattened (C-34, C-36).
create table registration_forms (
  tournament_id app_id primary key references tournaments (id) on delete cascade,
  -- [FormField]: { key, state: required | optional | off, isLocked }
  fields jsonb not null check (jsonb_typeof(fields) = 'array'),
  -- [OwnQuestion]: { id, label, answerType: short | list, options, isRequired }
  questions jsonb not null default '[]' check (jsonb_typeof(questions) = 'array'),
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  closed_by_organiser_at timestamptz,
  approval text not null check (approval in ('auto', 'manual')),
  when_full text not null check (when_full in ('waitlist', 'close')),
  collects_fee boolean not null,
  refund_policy text not null check (refund_policy in ('until_close', 'organiser_decides', 'none')),
  allows_partner_requests boolean not null,
  partner_hold_hours smallint not null default 48 check (partner_hold_hours between 1 and 168),
  updated_at timestamptz not null default now(),
  check (closes_at > opens_at)
);

-- TournamentSchema.galleryIds, in order (GALLERY_MAX = 12).
create table tournament_photos (
  tournament_id app_id not null references tournaments (id) on delete cascade,
  media_id app_id not null references media (id) on delete cascade,
  position smallint not null check (position between 0 and 11),
  primary key (tournament_id, media_id),
  -- Deferred so update_tournament can reorder the whole gallery in one transaction.
  unique (tournament_id, position) deferrable initially deferred
);

-- =============================================================================
-- Entries, partners, league teams
-- =============================================================================

-- EntrySchema. One entry of one category: one player, a pair, or a league team.
create table entries (
  id app_id primary key default gen_random_uuid()::text,
  number text not null unique default ('FX-' || lpad(nextval('entry_number_seq')::text, 4, '0'))
    check (number ~ '^FX-[0-9]{4,6}$'),
  tournament_id app_id not null,
  category_id app_id not null,
  -- League entries: the team. FK added after `teams`.
  team_id app_id,
  -- TODO(engineer): not in the contract. A public team entry (C-37) gives a
  -- team name before the organiser approves it and the `teams` row exists
  -- (decide_entries creates it). Drop this if the team row is made at once.
  team_name text check (char_length(team_name) between 2 and 60),
  seed smallint check (seed >= 1),
  -- EntryStateSchema: the engine's six statuses plus pending_payment.
  status text not null check (status in (
    'pending_partner', 'pending_review', 'confirmed', 'waitlist', 'withdrawn', 'rejected', 'pending_payment'
  )),
  wants_partner boolean not null default false,
  -- Keyed by form field key or own question id; answers.photo is a media id.
  answers jsonb not null default '{}' check (jsonb_typeof(answers) = 'object'),
  accepted_rules_at timestamptz,
  -- The verified payment. FK added after `payments`.
  payment_id app_id,
  -- Orders the waitlist (D-E10).
  paid_at timestamptz,
  is_paid_at_desk boolean not null default false,
  -- ORG-070; counts only on its own venue day (D-C28).
  checked_in_at timestamptz,
  -- Not in the contract: withdraw and reject reasons (also in audit_log).
  withdrawn_reason text check (char_length(withdrawn_reason) <= 200),
  created_by uuid not null references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A category with entries cannot be deleted (saveCategories stub).
  foreign key (tournament_id, category_id) references categories (tournament_id, id) on delete restrict
);
create index entries_category_status_idx on entries (category_id, status);
create index entries_tournament_status_idx on entries (tournament_id, status);
create index entries_created_by_idx on entries (created_by);
create index entries_waitlist_idx on entries (category_id, paid_at, created_at, id) where status = 'waitlist';
create index entries_checked_in_idx on entries (tournament_id, checked_in_at) where checked_in_at is not null;

-- EntrySchema.playerIds, in order. One pair has one row until the partner confirms.
create table entry_players (
  entry_id app_id not null references entries (id) on delete cascade,
  player_id app_id not null references players (id) on delete restrict,
  position smallint not null check (position in (0, 1)),
  -- Copied from the entry by the trigger below, for the unique index.
  category_id app_id not null,
  -- False once the entry is withdrawn or rejected (trigger below).
  is_active boolean not null default true,
  primary key (entry_id, player_id),
  unique (entry_id, position)
);
-- C-16, `duplicate_entry`: a player holds at most one live entry in a category.
create unique index entry_players_one_per_category on entry_players (category_id, player_id) where is_active;
create index entry_players_player_idx on entry_players (player_id);

-- PartnerInviteSchema (C-22). Only the hash of the link token is stored.
create table partner_invites (
  entry_id app_id primary key references entries (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  mobile in_mobile not null,
  token_hash text not null unique,
  hold_until timestamptz not null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
create index partner_invites_mobile_idx on partner_invites (mobile) where confirmed_at is null;

-- TeamSchema (league teams). TeamOwnerSchema is flattened into owner_*.
create table teams (
  id app_id primary key default gen_random_uuid()::text,
  tournament_id app_id not null references tournaments (id) on delete cascade,
  -- The team's place in the league: fee, approval and waitlist live on this entry.
  entry_id app_id not null unique references entries (id) deferrable initially deferred,
  name text not null check (char_length(name) between 2 and 60),
  crest_initials text not null check (char_length(crest_initials) between 1 and 3),
  crest_tone text not null check (crest_tone in ('ball', 'white', 'play', 'builds', 'events', 'venues')),
  -- Null until the owner's first login (L-11: the owner logs in with owner_mobile).
  owner_user_id uuid references users (id) on delete set null,
  owner_name text check (char_length(owner_name) between 1 and 80),
  owner_mobile in_mobile,
  -- The organiser's access switch: off pauses the owner's login and reads.
  is_access_on boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((owner_name is null) = (owner_mobile is null)),
  check (owner_user_id is null or owner_mobile is not null)
);
-- teams.create and teams.update answer `conflict` on a name taken in the league.
create unique index teams_name_key on teams (tournament_id, lower(name));
create index teams_owner_user_idx on teams (owner_user_id) where owner_user_id is not null;
create index teams_owner_mobile_idx on teams (owner_mobile) where owner_mobile is not null;

alter table entries
  add constraint entries_team_fk foreign key (team_id) references teams (id) deferrable initially deferred;

-- SquadMemberSchema. The player confirms on WhatsApp (squad invite link).
create table squad_members (
  team_id app_id not null references teams (id) on delete cascade,
  player_id app_id not null references players (id) on delete restrict,
  plays_in text not null check (plays_in in ('mens', 'womens')),
  invite_status text not null default 'sent' check (invite_status in ('sent', 'confirmed')),
  invite_token_hash text unique,
  invited_at timestamptz not null default now(),
  confirmed_at timestamptz,
  primary key (team_id, player_id),
  check ((invite_status = 'confirmed') = (confirmed_at is not null))
);
create index squad_members_player_idx on squad_members (player_id);

-- ChampionSchema (TournamentSchema.champions), set by publish_results.
create table champions (
  tournament_id app_id not null references tournaments (id) on delete cascade,
  category_id app_id not null references categories (id) on delete cascade,
  entry_id app_id not null references entries (id),
  team_id app_id references teams (id),
  primary key (tournament_id, category_id)
);

-- =============================================================================
-- Courts and referees
-- =============================================================================

-- CourtSchema. referee_mobile is private (organisers only): the public reads
-- the view courts_public (number, stream_url).
create table courts (
  number court_no primary key,
  referee_name text not null check (char_length(referee_name) between 1 and 80),
  referee_mobile in_mobile,
  -- StreamUrlSchema: YouTube links only (C-38).
  stream_url text check (
    char_length(stream_url) <= 500 and stream_url ~ '^https://((www|m)\.)?(youtube\.com|youtu\.be)/'
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- The PIN only as a pgcrypto hash (crypt(pin, gen_salt('bf'))). No client
-- role may read this table; only the set-court-pin and referee-login Edge
-- Functions (service role) touch it.
create table court_pins (
  court court_no primary key references courts (number) on delete cascade,
  pin_hash text not null,
  pin_set_at timestamptz not null default now(),
  set_by uuid references users (id) on delete set null
);

-- Five wrong PINs lock a court's login for five minutes (CODE_POLICY).
create table court_pin_attempts (
  court court_no primary key references courts (number) on delete cascade,
  failed smallint not null default 0 check (failed >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

-- A referee's session: court + PIN, for the venue day (C-33, D-C16).
-- TODO(engineer): the stub signs a JWT with a `court` claim in referee-login.
-- Alternative: an anonymous Supabase sign-in per referee with this row keyed
-- by auth_user_id, so RLS and Realtime work without custom signing. Either way
-- a new PIN must end the court's sessions at once (D-C16): compare
-- pin_set_at here with court_pins.pin_set_at.
create table referee_sessions (
  id uuid primary key default gen_random_uuid(),
  court court_no not null references courts (number) on delete cascade,
  auth_user_id uuid unique references auth.users (id) on delete cascade,
  pin_set_at timestamptz not null,
  venue_date date not null,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ended_at timestamptz
);
create index referee_sessions_court_idx on referee_sessions (court) where ended_at is null;

-- =============================================================================
-- League ties and lineups
-- =============================================================================

-- TieSchema. TieSchema.matchIds is matches where tie_id = id, ordered by
-- league_tie_matches.position. A playoff tie may have no teams yet (C-19).
create table ties (
  id app_id primary key default gen_random_uuid()::text,
  tournament_id app_id not null references tournaments (id) on delete cascade,
  round smallint not null check (round >= 1),
  stage text not null check (stage in ('round_robin', 'semi_final', 'final')),
  bracket_match_id text check (char_length(bracket_match_id) <= 20),
  team_a_id app_id references teams (id),
  team_b_id app_id references teams (id),
  starts_at timestamptz not null,
  -- Not a foreign key: setup.removeCourt may remove a court that only has
  -- completed matches, and their history keeps the number.
  court court_no not null,
  -- TieStatusSchema is MatchStatusSchema; a tie is never set to suspended (D-C24).
  status text not null default 'scheduled' check (status in ('scheduled', 'called', 'live', 'completed')),
  moved_from_starts_at timestamptz,
  moved_from_court court_no,
  moved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (team_a_id is null or team_b_id is null or team_a_id <> team_b_id),
  check ((moved_at is null) = (moved_from_starts_at is null))
);
create index ties_tournament_idx on ties (tournament_id, starts_at);
create index ties_team_a_idx on ties (team_a_id, starts_at);
create index ties_team_b_idx on ties (team_b_id, starts_at);
create index ties_court_idx on ties (court, starts_at);

-- LineupSchema. C-25: valid at once, editable until the start; hidden from the
-- other team until the tie starts (L-13).
create table lineups (
  tie_id app_id not null references ties (id) on delete cascade,
  team_id app_id not null references teams (id) on delete cascade,
  -- LineupPicksSchema: tie match id to the player ids picked.
  picks jsonb not null check (jsonb_typeof(picks) = 'object'),
  submitted_at timestamptz not null,
  submitted_by uuid not null references users (id),
  rejected_at timestamptz,
  rejected_reason text check (char_length(rejected_reason) <= 200),
  approved_at timestamptz,
  approved_by uuid references users (id),
  -- Picks taken out because the player left the squad (audit question 32).
  cleared_match_ids text[] not null default '{}',
  primary key (tie_id, team_id),
  check ((approved_at is null) = (approved_by is null))
);

-- =============================================================================
-- Draws and the schedule draft
-- =============================================================================

-- DrawSchema: one draw per category.
create table draws (
  category_id app_id primary key,
  tournament_id app_id not null,
  group_count smallint not null check (group_count in (1, 2, 4)),
  qualifiers_per_group smallint not null check (qualifiers_per_group in (1, 2, 4)),
  -- Entry ids by group, as the draw engine makes them: groups[0] is Group A.
  groups jsonb not null check (jsonb_typeof(groups) = 'array'),
  manual_order text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'confirmed')),
  third_place text check (third_place in ('none', 'match', 'consolation')),
  generated_at timestamptz not null,
  confirmed_at timestamptz,
  foreign key (tournament_id, category_id) references categories (tournament_id, id) on delete cascade,
  check ((status = 'confirmed') = (confirmed_at is not null))
);

-- ScheduleDraftSchema: one draft per tournament, slots as JSON (stub: schedule.getDraft).
create table schedule_drafts (
  tournament_id app_id primary key references tournaments (id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'published')),
  first_match_time time not null,
  match_minutes smallint not null check (match_minutes between 10 and 120),
  min_rest_minutes smallint not null default 10 check (min_rest_minutes between 0 and 60),
  slots jsonb not null check (jsonb_typeof(slots) = 'array'),
  unscheduled jsonb not null default '[]' check (jsonb_typeof(unscheduled) = 'array'),
  clashes jsonb not null default '[]' check (jsonb_typeof(clashes) = 'array'),
  updated_at timestamptz not null default now()
);

-- =============================================================================
-- Matches and the match log
-- =============================================================================

-- MatchSchema. The score is not stored: it is the scoring engine's replay of
-- match_events. score_cache holds the last replay (MatchState) for fast reads
-- and is written only by the submit-score Edge Function.
create table matches (
  id app_id primary key default gen_random_uuid()::text,
  tournament_id app_id not null,
  category_id app_id not null,
  -- The schedule draft's fixture id: publish_schedule inserts one row per slot.
  fixture_id text,
  tie_id app_id references ties (id) on delete cascade,
  tie_match_id text check (char_length(tie_match_id) <= 40),
  -- RoundSchema
  round_kind text not null check (round_kind in ('group', 'knockout', 'quarter_final', 'semi_final', 'final', 'tie')),
  round_group smallint check (round_group >= 0),
  round_number smallint check (round_number >= 1),
  bracket_match_id text check (char_length(bracket_match_id) <= 20),
  -- Not a foreign key, as for ties.court.
  court court_no not null,
  scheduled_at timestamptz not null,
  -- MatchStatusSchema
  status text not null default 'scheduled' check (status in ('scheduled', 'called', 'live', 'suspended', 'completed')),
  -- MatchSideSchema x 2: the entry (null until decided), the people on court
  -- (the entry's players, or the lineup's picks from the tie's start), and the
  -- draw engine's SlotSource while the side is not decided.
  side_a_entry_id app_id references entries (id),
  side_b_entry_id app_id references entries (id),
  side_a_player_ids text[] not null default '{}' check (cardinality(side_a_player_ids) <= 2),
  side_b_player_ids text[] not null default '{}' check (cardinality(side_b_player_ids) <= 2),
  side_a_source jsonb,
  side_b_source jsonb,
  -- ScoringRulesSchema, copied from the category when the match is made.
  rules jsonb not null check (
    rules ->> 'scoring' in ('sideout', 'rally')
    and rules ->> 'format' in ('singles', 'doubles')
    and (rules ->> 'target')::integer >= 1
    and (rules ->> 'bestOf')::integer % 2 = 1
  ),
  first_server side_ix not null default 0,
  -- D-22: the late-arrival clock runs from the call.
  called_at timestamptz,
  call_extended_minutes smallint not null default 0 check (call_extended_minutes between 0 and 120),
  -- SuspensionSchema (D-C24)
  suspended_at timestamptz,
  suspended_reason text check (char_length(suspended_reason) between 3 and 200),
  started_at timestamptz,
  completed_at timestamptz,
  -- ConfirmedResultSchema: winner, games, gamesWon, walkover, outcome, reason,
  -- walkoverReason, confirmedAt, confirmedBy. Stored once by confirm-result,
  -- award-forfeit or award-walkover; changed only by correct-result.
  result jsonb check (result is null or (result ? 'winner' and result ? 'games' and result ? 'confirmedAt')),
  moved_from_scheduled_at timestamptz,
  moved_from_court court_no,
  moved_at timestamptz,
  score_cache jsonb,
  -- The seq of the last event in match_events (ScorerState.lastSeq).
  last_seq integer check (last_seq >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (tournament_id, category_id) references categories (tournament_id, id),
  unique (tournament_id, fixture_id),
  check ((tie_id is null) = (tie_match_id is null)),
  check ((status = 'suspended') = (suspended_at is not null)),
  check ((suspended_at is null) = (suspended_reason is null)),
  -- L-12: a completed match has its result; nothing else has one.
  check ((status = 'completed') = (result is not null)),
  check (status <> 'called' or called_at is not null),
  check ((moved_at is null) = (moved_from_scheduled_at is null)),
  check (side_a_entry_id is null or side_b_entry_id is null or side_a_entry_id <> side_b_entry_id)
);
-- Hot reads: the court board and the referee's court (by court and status),
-- the Matches list and the day board (by tournament, status and time).
create index matches_court_status_idx on matches (court, status, scheduled_at);
create index matches_tournament_status_idx on matches (tournament_id, status, scheduled_at);
create index matches_category_idx on matches (category_id, round_kind, round_number);
create index matches_day_idx on matches (scheduled_at);
create index matches_tie_idx on matches (tie_id) where tie_id is not null;
create index matches_side_a_entry_idx on matches (side_a_entry_id) where side_a_entry_id is not null;
create index matches_side_b_entry_idx on matches (side_b_entry_id) where side_b_entry_id is not null;
-- A player's matches (players.listResults, the player clash check).
create index matches_side_a_players_idx on matches using gin (side_a_player_ids);
create index matches_side_b_players_idx on matches using gin (side_b_player_ids);
-- State machine 2, invariant 1: a court has at most one live match. A
-- suspended match keeps its court (D-C24).
create unique index matches_one_live_per_court on matches (court) where status in ('live', 'suspended');

-- CorrectionSchema (Match.corrections): only organisers correct a result,
-- and every correction is kept (L-12).
create table match_corrections (
  id bigint generated always as identity primary key,
  match_id app_id not null references matches (id) on delete cascade,
  at timestamptz not null default now(),
  by_user_id uuid not null references users (id),
  by_name text not null,
  reason text not null check (char_length(reason) between 3 and 200),
  before jsonb not null,
  after jsonb not null
);
create index match_corrections_match_idx on match_corrections (match_id, at);

-- The match log (ScoreEventSchema): every event of the scoring engine's log
-- plus undo and undo_to. Append-only: an undo is a new event, never a delete
-- (D-C17). clientId is made once on the scoring device and is the idempotency
-- key; seq orders the events of a match from 0 (D-C10).
-- submit-score: lock the match row (select ... for update), drop events whose
-- (match_id, client_id) is already stored with the same body_hash, answer
-- idempotency_mismatch for the same client_id with another hash, then insert.
create table match_events (
  match_id app_id not null references matches (id) on delete restrict,
  seq integer not null check (seq >= 0),
  -- docs/security-review.md SEC-20: cap at 120 characters, and the prefix must
  -- match the session that holds the scorer lock.
  client_id text not null check (char_length(client_id) between 1 and 120),
  type text not null check (type in (
    'rally', 'timeout', 'setup', 'game_setup', 'end_change', 'penalty',
    'retirement', 'game_forfeit', 'match_forfeit', 'undo', 'undo_to'
  )),
  -- The device's time of the tap (eventBase.at).
  at timestamptz not null,
  -- The whole event as sent, for the engine's replay.
  body jsonb not null,
  -- sha-256 of the canonical body.
  body_hash text not null,
  -- The scoring device (DeviceId); null for events the backend writes
  -- itself (award-forfeit's game_forfeit and match_forfeit).
  device_id app_id,
  received_at timestamptz not null default now(),
  primary key (match_id, seq),
  unique (match_id, client_id),
  check (body ->> 'type' = type),
  check (body ->> 'clientId' = client_id),
  check ((body ->> 'seq')::integer = seq)
);

create trigger match_events_no_update
  before update or delete on match_events
  for each row execute function forbid_change();
create trigger match_events_no_truncate
  before truncate on match_events
  for each statement execute function forbid_change();

-- `sequence_gap` (D-C17): the next event of a match is the last seq plus one.
create function check_event_seq() returns trigger
language plpgsql as $$
declare
  last_seq integer;
begin
  select max(e.seq) into last_seq from match_events e where e.match_id = new.match_id;
  if new.seq <> coalesce(last_seq, -1) + 1 then
    raise exception 'sequence_gap'
      using errcode = 'P0001', detail = json_build_object('lastSeq', last_seq)::text;
  end if;
  return new;
end
$$;
create trigger match_events_seq
  before insert on match_events
  for each row execute function check_event_seq();

-- REF-012: the one device that may score a match. docs/security-review.md
-- SEC-04: the lock belongs to the server session (the referee session or the
-- organiser's auth session), not to the deviceId the client sends; deviceId is
-- a label only and is never broadcast raw.
create table scorer_locks (
  match_id app_id primary key references matches (id) on delete cascade,
  -- referee_sessions.id, or the organiser's auth session id.
  -- TODO(engineer): settle which id once the referee login design is chosen.
  session_id uuid not null,
  device_id app_id not null,
  court court_no not null,
  locked_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- The last heartbeat of each court's scoring device (RefereeConnection). The
-- stub mirrors it from Realtime presence; with SEC-05 (no client sends on
-- realtime) scoring.heartbeat writes it directly (see the Realtime section).
create table referee_presence (
  court court_no primary key,
  device_id app_id not null,
  last_seen_at timestamptz not null,
  queued_count integer not null default 0 check (queued_count >= 0)
);

-- =============================================================================
-- Follows, alerts, push, outbox
-- =============================================================================

-- FollowsSchema as rows: a match, or a tournament (all categories or chosen ones).
create table follows (
  id bigint generated always as identity primary key,
  user_id uuid not null references users (id) on delete cascade,
  match_id app_id references matches (id) on delete cascade,
  tournament_id app_id references tournaments (id) on delete cascade,
  -- Null is 'all' (TournamentFollowSchema.categories).
  category_ids text[],
  created_at timestamptz not null default now(),
  check ((match_id is null) <> (tournament_id is null)),
  check (match_id is null or category_ids is null),
  check (category_ids is null or cardinality(category_ids) >= 1)
);
create unique index follows_user_match_key on follows (user_id, match_id) where match_id is not null;
create unique index follows_user_tournament_key on follows (user_id, tournament_id) where tournament_id is not null;
create index follows_match_idx on follows (match_id) where match_id is not null;
create index follows_tournament_idx on follows (tournament_id) where tournament_id is not null;

-- AlertSchema. Every alert is caused by a real event (C-14). The view writes
-- the sentence from `body` (src/copy), so no English is stored.
create table alerts (
  id app_id primary key default gen_random_uuid()::text,
  -- TODO(engineer): D-C30 sends owner alerts to the account of the registered
  -- mobile. When no account exists for that mobile yet, either create the
  -- users row then or hold the alert by mobile until the first login.
  user_id uuid not null references users (id) on delete cascade,
  audience text not null check (audience in ('player', 'owner')),
  tournament_id app_id references tournaments (id) on delete set null,
  -- Names as they were when the alert was made.
  tournament_name text,
  category_name text,
  -- AlertKindSchema (AlertBodySchema.kind)
  kind text not null check (kind in (
    'schedule_change', 'court_change', 'entries_closing', 'match_starting', 'game_won', 'result',
    'schedule_published', 'entry_update', 'tie_moved', 'lineup_window', 'lineup_rejected',
    'lineup_incomplete', 'refund_update', 'results_published', 'announcement', 'tournament_dates'
  )),
  body jsonb not null check (body ->> 'kind' = kind),
  -- AlertLinkSchema
  link jsonb check (link is null or link ->> 'type' in ('match', 'tournament', 'entry', 'tie')),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index alerts_user_idx on alerts (user_id, audience, created_at desc);
create index alerts_user_unread_idx on alerts (user_id) where not is_read;

-- PushSubscriptionInputSchema (Push API). One row per browser.
create table push_subscriptions (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  user_id uuid not null references users (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on push_subscriptions (user_id);

-- OutboxMessageSchema plus what the sender needs (C-22: transactional
-- messages only; schedule and score alerts never go here). No client role may
-- read this table; organisers read the view outbox_public.
-- docs/security-review.md (must do 6): the outbox keeps no secret. A login
-- code, a court PIN or a link token is handed to the provider by the Edge
-- Function that makes it and is never written here; `params` holds only the
-- other template variables (names, amounts, entry numbers).
-- TODO(engineer): the alerts.listOutbox stub still says "without the body
-- column"; it means this table's params.
create table outbox (
  id app_id primary key default gen_random_uuid()::text,
  kind text not null check (kind in (
    'login_code', 'court_pin', 'receipt', 'invoice', 'entry_confirmation', 'entry_received',
    'partner_link', 'owner_invite', 'player_invite', 'refund'
  )),
  channel text not null check (channel in ('whatsapp', 'sms', 'email')),
  destination text not null,
  -- Masked: "+91 •••••• 2345" (OutboxMessage.sentTo).
  sent_to text not null,
  -- The provider's template id.
  template text not null,
  -- Template variables, never a code, PIN or token.
  params jsonb not null default '{}' check (jsonb_typeof(params) = 'object'),
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  attempts smallint not null default 0 check (attempts >= 0),
  provider_message_id text,
  last_error text,
  entry_id app_id references entries (id) on delete set null,
  payment_id app_id,
  team_id app_id references teams (id) on delete set null,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index outbox_queue_idx on outbox (created_at) where status = 'queued';
create index outbox_entry_idx on outbox (entry_id) where entry_id is not null;

-- CodeRequestSchema as the backend keeps it (rate limits, attempts, resends;
-- CODE_POLICY: 6 digits, 300 s, 5 attempts, 3 resends, 30 s between sends).
-- Service role only.
create table code_requests (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('whatsapp', 'sms', 'email')),
  -- The login the person chose, or the one the backend resolved (role is optional in RequestCodeInput).
  role text check (role in ('player', 'owner', 'organiser')),
  -- The full mobile or email.
  destination text not null,
  -- TODO(engineer): null when Supabase Auth holds the code (signInWithOtp);
  -- a crypt() hash when FLEXON makes and sends the code itself (WhatsApp).
  code_hash text,
  expires_at timestamptz not null,
  resend_available_at timestamptz not null,
  attempts_left smallint not null default 5 check (attempts_left between 0 and 5),
  resends_left smallint not null default 3 check (resends_left between 0 and 3),
  is_new_account boolean not null default false,
  is_used boolean not null default false,
  -- A hash of the caller's IP address, for rate limiting.
  ip_hash text,
  created_at timestamptz not null default now()
);
create index code_requests_destination_idx on code_requests (destination, created_at desc);

-- =============================================================================
-- Money: orders, payments, refunds (state machine 5)
-- =============================================================================

-- OrderSchema: one attempt to pay an entry's fee.
create table orders (
  id app_id primary key default gen_random_uuid()::text,
  entry_id app_id not null references entries (id),
  amount_paise paise not null,
  currency text not null default 'INR' check (currency = 'INR'),
  status text not null default 'created' check (status in ('created', 'paid', 'failed', 'cancelled')),
  -- Razorpay's order id. No key or secret is ever stored here.
  gateway_order_id text unique,
  created_by uuid not null references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- payments.createOrder stub: one open order per entry.
create unique index orders_one_open_per_entry on orders (entry_id) where status = 'created';

-- PaymentSchema: a verified payment. Inserted once by the razorpay-webhook
-- Edge Function (the source of truth) or by record_desk_payment.
create table payments (
  id app_id primary key default gen_random_uuid()::text,
  order_id app_id references orders (id),
  entry_id app_id not null references entries (id),
  tournament_id app_id not null references tournaments (id),
  amount_paise paise not null,
  -- What the gateway kept: 2% plus GST on the fee (D-E09); 0 at the desk.
  gateway_fee_paise paise not null default 0,
  refunded_paise paise not null default 0,
  method text not null check (method in ('upi', 'card', 'netbanking', 'desk')),
  status text not null default 'paid' check (status in ('paid', 'refund_pending', 'refunded')),
  gateway_payment_id text unique,
  receipt_number text not null unique,
  invoice_number text not null unique,
  paid_by uuid not null references users (id),
  paid_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (refunded_paise <= amount_paise),
  check ((method = 'desk') = (gateway_payment_id is null)),
  check (method <> 'desk' or gateway_fee_paise = 0)
);
-- State machine 5, invariant 3: an entry has at most one paid payment.
create unique index payments_one_live_per_entry on payments (entry_id) where status in ('paid', 'refund_pending');
create index payments_tournament_idx on payments (tournament_id, paid_at desc);
create index payments_paid_by_idx on payments (paid_by);

alter table entries
  add constraint entries_payment_fk foreign key (payment_id) references payments (id) deferrable initially deferred;
alter table outbox
  add constraint outbox_payment_fk foreign key (payment_id) references payments (id) on delete set null;

-- RefundSchema.
create table refunds (
  id app_id primary key default gen_random_uuid()::text,
  payment_id app_id not null references payments (id),
  entry_id app_id not null references entries (id),
  tournament_id app_id not null references tournaments (id),
  amount_paise paise not null,
  reason text not null check (char_length(reason) <= 200),
  status text not null default 'requested' check (status in ('requested', 'processed', 'declined')),
  requested_by uuid not null references users (id),
  requested_at timestamptz not null default now(),
  processed_at timestamptz,
  -- Razorpay's refund id; process-refund uses the refund id as its idempotency key.
  gateway_refund_id text unique,
  -- Not in the contract: payments.declineRefund takes a reason (also in audit_log).
  declined_reason text check (char_length(declined_reason) between 3 and 200),
  check ((status = 'processed') = (processed_at is not null))
);
create index refunds_tournament_idx on refunds (tournament_id, status);
create index refunds_payment_idx on refunds (payment_id);
create index refunds_requested_by_idx on refunds (requested_by);

-- Not in the contract: every Razorpay webhook delivery, keyed by the
-- x-razorpay-event-id header, so a repeated delivery has no second effect.
-- Service role only.
create table razorpay_events (
  event_id text primary key,
  event text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);

-- =============================================================================
-- Audit log and enquiries
-- =============================================================================

-- AuditEntrySchema: the append-only activity log (proposal §14: every score
-- change, move and refund logged). Written by RPCs, triggers and Edge
-- Functions; never a PIN or a code in before/after. No foreign keys: the log
-- outlives what it names.
create table audit_log (
  id app_id primary key default gen_random_uuid()::text,
  -- Stable order for cursor paging.
  seq bigint generated always as identity unique,
  at timestamptz not null default now(),
  -- ActorSchema
  actor_role text not null check (actor_role in ('player', 'owner', 'organiser', 'referee', 'system')),
  actor_user_id uuid,
  actor_name text not null,
  actor_court court_no,
  -- AuditActionSchema
  action text not null check (action in (
    'match_call', 'match_start', 'scorer_takeover', 'undo', 'timeout', 'confirm', 'correct', 'move',
    'walkover', 'penalty', 'retirement', 'forfeit', 'entry_approve', 'entry_reject', 'entry_withdraw',
    'entry_edit', 'entry_add', 'waitlist_promote', 'refund_request', 'refund', 'payment_desk',
    'pin_reset', 'court_change', 'access_change', 'owner_assign', 'squad_change', 'team_edit',
    'lineup_submit', 'lineup_reject', 'tournament_publish', 'tournament_edit', 'tournament_cancel',
    'entries_close', 'entries_reopen', 'draw_confirm', 'draw_edit', 'ties_generate', 'tie_move',
    'schedule_publish', 'results_publish', 'settings_change', 'announcement', 'match_suspend',
    'match_resume', 'call_extend', 'check_in', 'lineup_approve', 'player_edit', 'enquiry_read',
    'site_edit', 'ticker_edit'
  )),
  tournament_id app_id,
  match_id app_id,
  tie_id app_id,
  entry_id app_id,
  team_id app_id,
  payment_id app_id,
  reason text,
  before jsonb,
  after jsonb
);
-- Hot reads: History on match control and the tournament, the day's activity log.
create index audit_log_tournament_idx on audit_log (tournament_id, at desc) where tournament_id is not null;
create index audit_log_match_idx on audit_log (match_id, at desc) where match_id is not null;
create index audit_log_entry_idx on audit_log (entry_id, at desc) where entry_id is not null;
create index audit_log_team_idx on audit_log (team_id, at desc) where team_id is not null;
create index audit_log_tie_idx on audit_log (tie_id, at desc) where tie_id is not null;
create index audit_log_payment_idx on audit_log (payment_id) where payment_id is not null;
create index audit_log_at_idx on audit_log (at desc);
create index audit_log_action_idx on audit_log (action, at desc);

create trigger audit_log_no_update
  before update or delete on audit_log
  for each row execute function forbid_change();
create trigger audit_log_no_truncate
  before truncate on audit_log
  for each statement execute function forbid_change();

-- EnquirySchema (FLEXON BUILDS, EVENTS, VENUES). isNew is read_at is null.
create table enquiries (
  id app_id primary key default gen_random_uuid()::text,
  client_id text not null unique check (char_length(client_id) between 8 and 80),
  name text not null check (char_length(name) between 2 and 80),
  mobile in_mobile not null,
  email text not null check (char_length(email) <= 254),
  message text not null check (char_length(message) between 10 and 2000),
  pillar text not null check (pillar in ('builds', 'events', 'venues')),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  read_by uuid references users (id) on delete set null,
  -- create-enquiry rate limits by device and IP.
  ip_hash text
);
create index enquiries_pillar_idx on enquiries (pillar, created_at desc);
create index enquiries_new_idx on enquiries (created_at desc) where read_at is null;

-- BusinessSchema (D-31): the FLEXON home's four businesses, in `position`
-- order. Edited by an organiser through update_site_business and
-- reorder_site_businesses (security definer, both write audit_log site_edit).
-- Seeded with the four of reference/docs/ecosystem.jpg; their pictures are
-- site_photo rows in the site-media bucket.
create table site_businesses (
  key text primary key check (key in ('play', 'builds', 'events', 'venues')),
  -- Deferred, so a reorder swaps positions in one statement.
  position smallint not null check (position between 1 and 4) unique deferrable initially deferred,
  title text not null check (char_length(title) between 2 and 40),
  -- One sentence: BUSINESS_LINE_MAX.
  line text not null check (char_length(line) between 10 and 140),
  status text not null check (status in ('active', 'enquire', 'coming_soon')),
  photo_media_id app_id references media (id) on delete set null,
  action_label text check (action_label is null or char_length(action_label) between 2 and 30),
  updated_at timestamptz not null default now(),
  updated_by uuid references users (id) on delete set null,
  -- FLEXON PLAY is the live product (play_status_locked).
  check (key <> 'play' or status = 'active')
);
create trigger site_businesses_updated_at before update on site_businesses for each row execute function set_updated_at();
-- TODO(engineer): an AFTER trigger broadcasts `home` on the site:home topic
-- (realtime.broadcast_changes or realtime.send), as for matches.

-- TickerSlotSchema (D-35): the home's sliding text, in `position` order: one
-- row per automatic fact (each of the four once) and one per organiser
-- message. Saved whole by update_site_ticker(items jsonb) (security definer:
-- checks the order, replaces the rows in one statement, writes audit_log
-- ticker_edit with before and after when anything changed). Organisers read
-- the rows (site.getTickerSettings); anyone reads what the home shows through
-- site_ticker() (security definer, stable; site.getTicker), which keeps the
-- messages that are on and inside starts_at and ends_at by now(), expands each
-- fact that is on from published tournaments, and drops a tournament link
-- while that tournament is not published.
create table site_ticker_items (
  -- A fact's row is 'fact-<fact>'; a message's id is made by the editor.
  id text primary key check (id ~ '^[a-z0-9_-]{4,60}$'),
  -- Four facts and at most TICKER_MESSAGES_MAX (20) messages. Deferred, so a
  -- reorder rewrites positions in one statement.
  position smallint not null check (position between 1 and 24) unique deferrable initially deferred,
  kind text not null check (kind in ('fact', 'message')),
  fact text unique check (fact in ('live_courts', 'matches_today', 'upcoming', 'entries_open')),
  -- TICKER_TEXT_MAX.
  body text check (char_length(btrim(body)) between 1 and 120),
  link_type text check (link_type in ('route', 'tournament')),
  -- TickerRouteSchema: public views only.
  link_path text check (link_path in ('/play', '/play/tournaments', '/play/matches', '/play/players', '/play/rules', '/builds', '/events', '/venues')),
  link_tournament_id app_id references tournaments (id) on delete set null,
  enabled boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references users (id) on delete set null,
  check ((kind = 'fact') = (fact is not null)),
  check ((kind = 'message') = (body is not null)),
  check (kind = 'message' or (link_type is null and starts_at is null and ends_at is null)),
  check (
    (link_type is null and link_path is null and link_tournament_id is null)
    or (link_type = 'route' and link_path is not null and link_tournament_id is null)
    or (link_type = 'tournament' and link_path is null)
  ),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create trigger site_ticker_items_updated_at before update on site_ticker_items for each row execute function set_updated_at();
-- The four facts, all on (D-35). The seed's own message (the day Diwali
-- Doubles Bash 2026's entries close) is demo data, not part of the schema.
insert into site_ticker_items (id, position, kind, fact) values
  ('fact-live_courts', 1, 'fact', 'live_courts'),
  ('fact-matches_today', 2, 'fact', 'matches_today'),
  ('fact-upcoming', 3, 'fact', 'upcoming'),
  ('fact-entries_open', 4, 'fact', 'entries_open');
-- TODO(engineer): an AFTER statement trigger on site_ticker_items broadcasts
-- `ticker` on the site:home topic, as site_businesses does `home`; write
-- update_site_ticker(items jsonb) and site_ticker() as the stub describes, and
-- grant execute on site_ticker() to anon and authenticated.

-- =============================================================================
-- Keeping derived columns in step
-- =============================================================================

-- entry_players.category_id and is_active follow their entry.
create function sync_entry_players() returns trigger
language plpgsql as $$
begin
  update entry_players ep
     set category_id = new.category_id,
         is_active = new.status not in ('withdrawn', 'rejected')
   where ep.entry_id = new.id;
  return new;
end
$$;
create trigger entries_sync_players
  after update of status, category_id on entries
  for each row execute function sync_entry_players();

-- EntrySchema refine: an entry is either a team or one or two players.
-- Checked at commit, because the entry and its players are written together.
create function check_entry_shape() returns trigger
language plpgsql as $$
declare
  has_players boolean;
begin
  select exists (select 1 from entry_players ep where ep.entry_id = new.id) into has_players;
  if (new.team_id is not null or new.team_name is not null) = has_players then
    raise exception 'An entry is either a team or one or two players' using errcode = '23514';
  end if;
  return null;
end
$$;
create constraint trigger entries_shape
  after insert or update on entries
  deferrable initially deferred
  for each row execute function check_entry_shape();

create trigger users_updated_at before update on users for each row execute function set_updated_at();
create trigger settings_updated_at before update on settings for each row execute function set_updated_at();
create trigger players_updated_at before update on players for each row execute function set_updated_at();
create trigger player_contacts_updated_at before update on player_contacts for each row execute function set_updated_at();
create trigger tournaments_updated_at before update on tournaments for each row execute function set_updated_at();
create trigger categories_updated_at before update on categories for each row execute function set_updated_at();
create trigger registration_forms_updated_at before update on registration_forms for each row execute function set_updated_at();
create trigger entries_updated_at before update on entries for each row execute function set_updated_at();
create trigger teams_updated_at before update on teams for each row execute function set_updated_at();
create trigger courts_updated_at before update on courts for each row execute function set_updated_at();
create trigger court_pin_attempts_updated_at before update on court_pin_attempts for each row execute function set_updated_at();
create trigger ties_updated_at before update on ties for each row execute function set_updated_at();
create trigger schedule_drafts_updated_at before update on schedule_drafts for each row execute function set_updated_at();
create trigger matches_updated_at before update on matches for each row execute function set_updated_at();
create trigger push_subscriptions_updated_at before update on push_subscriptions for each row execute function set_updated_at();
create trigger orders_updated_at before update on orders for each row execute function set_updated_at();

-- =============================================================================
-- Fixed rows
-- =============================================================================

-- L-09: pickleball is live; the others show "Coming soon".
insert into sports (key, name, is_live, position) values
  ('pickleball', 'Pickleball', true, 0),
  ('padel', 'Padel', false, 1),
  ('badminton', 'Badminton', false, 2),
  ('tennis', 'Tennis', false, 3),
  ('table_tennis', 'Table tennis', false, 4),
  ('squash', 'Squash', false, 5);

-- C-21: player login channels, as the mock seeds them. Costs are paise per
-- code from proposal §18 (WhatsApp about ₹0.12, SMS ₹0.15 to ₹0.25, email free tier).
insert into settings (key, value) values
  ('login_codes', '{"channels": [
    {"channel": "email", "isOn": true, "costMinPaise": 0, "costMaxPaise": 0, "requirement": "none"},
    {"channel": "whatsapp", "isOn": true, "costMinPaise": 12, "costMaxPaise": 12, "requirement": "meta_business_verification"},
    {"channel": "sms", "isOn": false, "costMinPaise": 15, "costMaxPaise": 25, "requirement": "dlt_registration"}
  ]}'),
  -- TODO(engineer): mode 'test' until Razorpay live keys and KYC are done.
  ('payments', '{"gateway": "razorpay", "mode": "test", "isConnected": false, "accountName": "Flexon Ventures",
    "feeBasisPoints": 200, "feeGstBasisPoints": 1800, "invoiceChannels": ["email", "whatsapp"]}'),
  ('venue', '{"timeZone": "Asia/Kolkata"}'),
  -- TODO(engineer): GSTIN is null until Flexon supplies it (GstInvoice.supplier).
  ('supplier', '{"name": "Flexon Ventures", "gstin": null}');

-- =============================================================================
-- Access helpers (used by RLS, RPCs, Storage and Realtime policies)
-- =============================================================================

-- On the organiser allow-list (L-07).
-- TODO(engineer): also require the acting role (users.active_role, or a JWT
-- claim set by a Custom Access Token hook) to be 'organiser', so a person who
-- is both an organiser and a player sees player views as a player (D-C14).
create function is_organiser() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from organisers o where o.user_id = auth.uid());
$$;

-- The caller's player id, or null.
create function my_player_id() returns text
language sql stable security definer set search_path = public as $$
  select p.id::text from players p where p.user_id = auth.uid();
$$;

-- The caller owns this team and its access is on (owner role; L-13, proposal §12).
create function owns_team(p_team_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from teams t
     where t.id = p_team_id and t.owner_user_id = auth.uid() and t.is_access_on
  );
$$;

-- The court a referee session may score (L-11), or null.
-- TODO(engineer): reads the `court` claim the referee-login Edge Function
-- signs; with anonymous sign-ins, read referee_sessions by auth_user_id instead.
create function referee_court() returns smallint
language sql stable as $$
  select nullif(auth.jwt() ->> 'court', '')::smallint;
$$;

-- The caller entered this entry, or plays in it.
create function in_entry(p_entry_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from entries e where e.id = p_entry_id and e.created_by = auth.uid())
      or exists (select 1 from entry_players ep where ep.entry_id = p_entry_id and ep.player_id = my_player_id());
$$;

-- The tournament is published (public reads; drafts are organiser only).
create function is_published(p_tournament_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tournaments t where t.id = p_tournament_id and t.published_at is not null);
$$;

-- =============================================================================
-- Views named by the stub (the rest are RPCs; see src/api/supabase/**)
-- =============================================================================
-- These views run with their owner's rights (the Postgres default), so they
-- show the public columns of tables whose own policies are stricter. Grant
-- select on them to anon and authenticated.
-- TODO(engineer): still to write, as the stub names them: player_views,
-- player_results, player_tournaments, player_directory, team_views, tie_views,
-- review_items, receipts, refund_views, courts_setup, format_counts, and the
-- RPCs tournament_views, entry_views, match_views, court_scorer, next_tie.

-- What everyone may see of a court: the referee login picker and the Watch tab.
create view courts_public as
  select c.number, c.stream_url from courts c;

-- What the player login shows: only the channels that are on (C-21).
create view player_login_channels as
  select ch ->> 'channel' as channel
    from settings s, jsonb_array_elements(s.value -> 'channels') as ch
   where s.key = 'login_codes' and (ch ->> 'isOn')::boolean;

-- alerts.listOutbox: the outbox without destination, template and params.
create view outbox_public as
  select o.id, o.kind, o.channel, o.sent_to, o.status, o.entry_id, o.payment_id, o.team_id, o.created_at
    from outbox o
   where is_organiser();

-- "Partners wanted" on the tournament page: no contact fields.
create view partner_requests as
  select e.id as entry_id, e.tournament_id, e.category_id, c.name as category_name,
         p.id as player_id, p.name as player_name, p.photo_url, p.rating, p.area,
         e.created_at as asked_at
    from entries e
    join categories c on c.id = e.category_id
    join registration_forms f on f.tournament_id = e.tournament_id
    join entry_players ep on ep.entry_id = e.id and ep.position = 0
    join players p on p.id = ep.player_id
   where e.wants_partner and e.status = 'pending_partner' and f.allows_partner_requests;

-- =============================================================================
-- Row-level security
-- =============================================================================
-- Roles (apiSpec `access` plus the row rule in each method's comment; the mock
-- enforces the same, see src/api/mock/__tests__/roles.test.ts and the role
-- matrix in docs/api-contract.md):
--   public    anon, and any signed-in role: published tournaments and
--             everything public about them (categories, form, matches, the
--             match log, draws once confirmed, ties, teams without mobiles,
--             players without contact details, courts_public).
--   player    own users row, own player and contact rows, own entries
--             (created_by or a player of the entry), own orders, payments,
--             refunds, alerts, follows, push subscriptions, own entry photos.
--   owner     own teams while access is on (owns_team), their entries,
--             squad, lineups (the other team's only from the tie's start, L-13),
--             team fee payments, owner alerts, squad photos.
--   referee   the live match on their own court only (referee_court()):
--             through court_scorer, claim_scorer and the submit-score and
--             confirm-result Edge Functions; no table write policies.
--   organiser everything (is_organiser()); writes through RPCs that log.
-- service_role (Edge Functions) bypasses RLS.

alter table users enable row level security;
alter table organisers enable row level security;
alter table settings enable row level security;
alter table sports enable row level security;
alter table players enable row level security;
alter table player_contacts enable row level security;
alter table media enable row level security;
alter table tournaments enable row level security;
alter table league_settings enable row level security;
alter table league_tie_matches enable row level security;
alter table categories enable row level security;
alter table registration_forms enable row level security;
alter table tournament_photos enable row level security;
alter table entries enable row level security;
alter table entry_players enable row level security;
alter table partner_invites enable row level security;
alter table teams enable row level security;
alter table squad_members enable row level security;
alter table champions enable row level security;
alter table courts enable row level security;
alter table court_pins enable row level security;
alter table court_pin_attempts enable row level security;
alter table referee_sessions enable row level security;
alter table ties enable row level security;
alter table lineups enable row level security;
alter table draws enable row level security;
alter table schedule_drafts enable row level security;
alter table matches enable row level security;
alter table match_corrections enable row level security;
alter table match_events enable row level security;
alter table scorer_locks enable row level security;
alter table referee_presence enable row level security;
alter table follows enable row level security;
alter table alerts enable row level security;
alter table push_subscriptions enable row level security;
alter table outbox enable row level security;
alter table code_requests enable row level security;
alter table orders enable row level security;
alter table payments enable row level security;
alter table refunds enable row level security;
alter table razorpay_events enable row level security;
alter table audit_log enable row level security;
alter table enquiries enable row level security;
alter table site_businesses enable row level security;
alter table site_ticker_items enable row level security;

-- Service-role-only tables get no policy at all, so no client role can read
-- or write them: court_pins, court_pin_attempts, referee_sessions,
-- code_requests, razorpay_events, outbox (organisers read outbox_public).

-- Columns no client may read, whatever the row policy says.
revoke select on teams from anon, authenticated;
grant select (id, tournament_id, entry_id, name, crest_initials, crest_tone, owner_user_id, owner_name,
              is_access_on, created_at, updated_at)
  on teams to anon, authenticated;
revoke select on squad_members from anon, authenticated;
grant select (team_id, player_id, plays_in, invite_status, invited_at, confirmed_at)
  on squad_members to anon, authenticated;
-- The mobile is the login: players.updateMe cannot change it (players.changeMobile can).
revoke update (mobile, mobile_verified_at) on player_contacts from anon, authenticated;

-- ---------- public reads ----------

create policy sports_read on sports for select to anon, authenticated using (true);
create policy players_read on players for select to anon, authenticated using (true);

create policy tournaments_read on tournaments for select to anon, authenticated
  using (published_at is not null or is_organiser());
create policy league_settings_read on league_settings for select to anon, authenticated
  using (is_published(tournament_id) or is_organiser());
create policy league_tie_matches_read on league_tie_matches for select to anon, authenticated
  using (is_published(tournament_id) or is_organiser());
create policy categories_read on categories for select to anon, authenticated
  using (is_published(tournament_id) or is_organiser());
create policy registration_forms_read on registration_forms for select to anon, authenticated
  using (is_published(tournament_id) or is_organiser());
create policy tournament_photos_read on tournament_photos for select to anon, authenticated
  using (is_published(tournament_id) or is_organiser());
create policy champions_read on champions for select to anon, authenticated
  using (is_published(tournament_id) or is_organiser());

create policy matches_read on matches for select to anon, authenticated
  using (is_published(tournament_id) or is_organiser());
-- matches.getFeed is public; the log holds no secret.
create policy match_events_read on match_events for select to anon, authenticated using (true);
create policy match_corrections_read on match_corrections for select to anon, authenticated using (true);

create policy draws_read on draws for select to anon, authenticated
  using (status = 'confirmed' or is_organiser());
create policy ties_read on ties for select to anon, authenticated using (true);
create policy teams_read on teams for select to anon, authenticated using (true);
create policy squad_members_read on squad_members for select to anon, authenticated using (true);

-- ---------- own rows ----------

create policy users_own on users for select to authenticated
  using (id = auth.uid() or is_organiser());
create policy player_contacts_own on player_contacts for select to authenticated
  using (player_id = my_player_id() or is_organiser());
-- players.updateMe: the caller's own profile and contact rows.
create policy players_update_own on players for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy player_contacts_update_own on player_contacts for update to authenticated
  using (player_id = my_player_id()) with check (player_id = my_player_id());

create policy entries_read on entries for select to authenticated
  using (created_by = auth.uid() or in_entry(id) or (team_id is not null and owns_team(team_id)) or is_organiser());
create policy entry_players_read on entry_players for select to authenticated
  using (in_entry(entry_id) or is_organiser());
create policy partner_invites_read on partner_invites for select to authenticated
  using (in_entry(entry_id) or is_organiser());

create policy lineups_read on lineups for select to anon, authenticated
  using (
    owns_team(team_id)
    or is_organiser()
    or exists (select 1 from ties t where t.id = tie_id and t.starts_at <= now())
  );

create policy follows_own on follows for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy alerts_read_own on alerts for select to authenticated using (user_id = auth.uid());
-- alerts.markRead. TODO(engineer): limit the update to is_read with a column
-- grant (revoke update on alerts; grant update (is_read) on alerts to authenticated).
create policy alerts_mark_read_own on alerts for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_subscriptions_own on push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy orders_read on orders for select to authenticated
  using (created_by = auth.uid() or is_organiser());
-- payments.cancelOrder: own open order only.
create policy orders_cancel_own on orders for update to authenticated
  using (created_by = auth.uid() and status = 'created')
  with check (created_by = auth.uid() and status = 'cancelled');
create policy payments_read on payments for select to authenticated
  using (paid_by = auth.uid() or in_entry(entry_id) or is_organiser());
create policy refunds_read on refunds for select to authenticated
  using (requested_by = auth.uid() or in_entry(entry_id) or is_organiser());

create policy media_read on media for select to anon, authenticated
  using (
    (purpose in ('tournament_cover', 'tournament_gallery') and (is_published(owner_id) or is_organiser()))
    or purpose = 'squad_photo'
    or (purpose = 'entry_photo' and (owner_id = my_player_id() or is_organiser()))
    or purpose = 'site_photo'
  );

-- The FLEXON home (D-31): anyone reads it, only organisers change it.
create policy site_businesses_read on site_businesses for select to anon, authenticated using (true);
create policy site_businesses_write on site_businesses for update to authenticated
  using (is_organiser()) with check (is_organiser());
-- D-35: the rows are the organiser's (messages switched off or not started yet
-- stay private); the public reads only the resolved list through site_ticker().
create policy site_ticker_items_read on site_ticker_items for select to authenticated using (is_organiser());
create policy site_ticker_items_write on site_ticker_items for all to authenticated
  using (is_organiser()) with check (is_organiser());

-- ---------- organiser only ----------

create policy organisers_read on organisers for select to authenticated using (is_organiser());
create policy settings_read on settings for select to authenticated using (is_organiser());
create policy courts_read on courts for select to authenticated using (is_organiser());
create policy schedule_drafts_read on schedule_drafts for select to authenticated using (is_organiser());
create policy referee_presence_read on referee_presence for select to authenticated using (is_organiser());
create policy audit_log_read on audit_log for select to authenticated using (is_organiser());
create policy enquiries_read on enquiries for select to authenticated using (is_organiser());
-- enquiries.markRead. TODO(engineer): it also writes audit_log
-- (enquiry_read); an RPC may be simpler than this policy.
create policy enquiries_mark_read on enquiries for update to authenticated
  using (is_organiser()) with check (is_organiser());

-- ---------- referee ----------

-- The scorer lock of the match on the referee's own court (court_scorer reads it).
create policy scorer_locks_read on scorer_locks for select to authenticated
  using (court = referee_court() or is_organiser());

-- TODO(engineer): no other write policy is drafted on purpose. Every other
-- write is an RPC (security definer, checks the role, writes audit_log) or an
-- Edge Function (service role), as each method's comment in
-- src/api/supabase/** names it.

-- =============================================================================
-- Storage buckets (D-25, D-C20; src/api/supabase/media.ts)
-- =============================================================================
-- Storage refuses what the contract refuses: other types (415 is
-- unsupported_type) and files over 8 MB (413 is too_large). The media-upload
-- Edge Function also checks the first bytes against the type.
-- TODO(engineer): the stub wants tournament photos readable "when the
-- tournament's published_at is set", but a public bucket serves every object
-- by URL whatever the policy. Either keep the bucket public (draft photo paths
-- hold an unguessable media id) or make it private and serve signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('tournament-media', 'tournament-media', true, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
  ('squad-photos', 'squad-photos', true, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
  ('entry-photos', 'entry-photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
  ('site-media', 'site-media', true, 8388608, array['image/jpeg', 'image/png', 'image/webp']);

-- Paths: tournaments/{tournamentId or draft clientId}/{mediaId}.{ext},
--        teams/{teamId}/{mediaId}.{ext}, players/{playerId}/{mediaId}.{ext}.
-- Uploads go through media-upload (service role); these policies are the
-- second line, for any direct use of the Storage API.
create policy tournament_media_write on storage.objects for insert to authenticated
  with check (bucket_id = 'tournament-media' and is_organiser());
-- site/{business key}/{mediaId}.{ext}: the FLEXON home's pictures (D-31).
create policy site_media_write on storage.objects for insert to authenticated
  with check (bucket_id = 'site-media' and is_organiser());
create policy site_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'site-media' and is_organiser());
create policy tournament_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'tournament-media' and is_organiser());
create policy squad_photos_write on storage.objects for insert to authenticated
  with check (
    bucket_id = 'squad-photos'
    and (storage.foldername(name))[1] = 'teams'
    and (owns_team((storage.foldername(name))[2]) or is_organiser())
  );
create policy squad_photos_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'squad-photos'
    and (owns_team((storage.foldername(name))[2]) or is_organiser())
  );
create policy entry_photos_own on storage.objects for all to authenticated
  using (
    bucket_id = 'entry-photos'
    and ((storage.foldername(name))[2] = my_player_id() or is_organiser())
  )
  with check (
    bucket_id = 'entry-photos'
    and ((storage.foldername(name))[2] = my_player_id() or is_organiser())
  );

-- =============================================================================
-- Realtime (src/contract/realtime.ts channelCatalogue)
-- =============================================================================
-- docs/security-review.md SEC-05 (must do 12): every channel is private
-- (`config: { private: true }` in the adapter); realtime.messages allows
-- select by topic as channelCatalogue says and gives no client role insert.
-- Events are sent only server-side: by the Edge Functions (submit-score,
-- confirm-result, move-match ...) and by AFTER triggers on matches, entries
-- and draws.
-- TODO(engineer): send from the database with realtime.send(...) or
-- realtime.broadcast_changes(...); check the current Supabase Realtime API.
-- match:{matchId}, court:{n}, tournament:{tournamentId}, site:home: anyone may listen.
-- alerts:{userId}: that user only.
-- team:{teamId}: the owner and organisers. organiser:*: organisers.
-- Referee connection (scoring.heartbeat): with no client insert, the
--   heartbeat is an Edge Function call that upserts referee_presence and
--   sends the organiser:today `referee` event; the stub's "Realtime presence"
--   plan needs presence inserts, which SEC-05 rules out.
-- TODO(engineer): alerts may also be Postgres changes on `alerts` (RLS keeps
--   them to own rows), as the stub says; then keep the publication line.

alter publication supabase_realtime add table alerts;

-- Public topics: anyone may listen, nobody may send.
create policy realtime_public_topics on realtime.messages for select to anon, authenticated
  using (
    realtime.topic() like 'match:%'
    or realtime.topic() like 'court:%'
    or realtime.topic() like 'tournament:%'
    or realtime.topic() = 'site:home'
  );
create policy realtime_alerts_channel on realtime.messages for select to authenticated
  using (realtime.topic() = 'alerts:' || auth.uid()::text);
create policy realtime_team_channel on realtime.messages for select to authenticated
  using (
    realtime.topic() like 'team:%'
    and (owns_team(substr(realtime.topic(), 6)) or is_organiser())
  );
create policy realtime_organiser_channels on realtime.messages for select to authenticated
  using (realtime.topic() in ('organiser:today', 'organiser:entries') and is_organiser());
-- No insert policy on realtime.messages: clients never send (SEC-05).
