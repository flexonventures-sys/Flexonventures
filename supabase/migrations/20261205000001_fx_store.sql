-- The FLEXON web app's backend store (flexon-frontend, handover part 2). The app's handlers run on the server
-- (lib/fx) over one relational store in the contract's shapes, kept here as cells: one row per table, per match
-- log, per photo and per session. Every change bumps the revision; realtime events are kept in order.
-- Only the service role reads or writes these tables (RLS on, no policies): the API checks every role.

create table if not exists fx_meta (
  id        smallint primary key default 1 check (id = 1),
  rev       bigint not null default 0,
  updated_at timestamptz not null default now()
);
insert into fx_meta (id, rev) values (1, 0) on conflict (id) do nothing;

create table if not exists fx_cells (
  key        text primary key,
  value      jsonb not null,
  rev        bigint not null,
  updated_at timestamptz not null default now()
);
create index if not exists fx_cells_rev on fx_cells (rev);

create table if not exists fx_events (
  seq     bigserial primary key,
  channel text not null,
  event   jsonb not null,
  at      timestamptz not null default now()
);
create index if not exists fx_events_at on fx_events (at);

alter table fx_meta enable row level security;
alter table fx_cells enable row level security;
alter table fx_events enable row level security;

-- One atomic commit of a call: the cells it changed, the cells it removed and its realtime events, applied only
-- if nobody committed since the revision the call read (optimistic concurrency; the API re-runs the call on a
-- conflict). Answers the new revision, or -1 on a conflict.
create or replace function fx_commit(p_expected bigint, p_set jsonb, p_del text[], p_events jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  cur bigint;
  nxt bigint;
begin
  select rev into cur from fx_meta where id = 1 for update;
  if cur <> p_expected then
    return -1;
  end if;
  nxt := cur + 1;
  insert into fx_cells (key, value, rev, updated_at)
    select k, v, nxt, now() from jsonb_each(coalesce(p_set, '{}'::jsonb)) as s(k, v)
  on conflict (key) do update set value = excluded.value, rev = excluded.rev, updated_at = excluded.updated_at;
  delete from fx_cells where key in (select '~' || k from jsonb_object_keys(coalesce(p_set, '{}'::jsonb)) as k);
  if p_del is not null and array_length(p_del, 1) > 0 then
    delete from fx_cells where key = any(p_del);
    -- A removed cell leaves a marker so other servers drop it too.
    insert into fx_cells (key, value, rev, updated_at)
      select '~' || d, 'null'::jsonb, nxt, now() from unnest(p_del) as d
    on conflict (key) do update set rev = excluded.rev, updated_at = excluded.updated_at;
  end if;
  insert into fx_events (channel, event)
    select e->>'channel', e->'event' from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) as e;
  update fx_meta set rev = nxt, updated_at = now() where id = 1;
  return nxt;
end $$;
revoke all on function fx_commit(bigint, jsonb, text[], jsonb) from public, anon, authenticated;
grant execute on function fx_commit(bigint, jsonb, text[], jsonb) to service_role;
