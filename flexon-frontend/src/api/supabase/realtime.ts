import type { RealtimeApi } from '../client';

import { NotImplemented } from './not-implemented';

/**
 * Supabase Realtime. Who may listen to which channel, and what feeds it, is `channelCatalogue` in
 * `src/contract/realtime.ts`; every payload is checked against `channelEventSchemas` before it reaches a handler.
 *
 * SEC-05: public channels are read-only for clients. Every channel, public or not, is joined as a private
 * channel (`supabase.channel(name, { config: { private: true } })`) and Realtime Authorization decides: RLS on
 * `realtime.messages` has `select` policies by topic (`match:%`, `court:%`, `tournament:%`, `site:home` for `anon` and
 * `authenticated`; `alerts:<auth.uid()>`; `team:%` for the team's owner and organisers; `organiser:%` for the
 * organiser role) and no `insert` policy for any client role, so a client's `send()` is refused on every topic.
 * Events come only from the database (`postgres_changes`, triggers calling `realtime.broadcast_changes`) and from
 * Edge Functions with the service role (`realtime.send`). Presence is not used for anything the web app trusts.
 */
export const realtime: RealtimeApi = {
  /**
   * Realtime: `supabase.channel(name, { config: { private: true } })`; broadcast for `match`, `court`, `tournament`,
   * `team` and `organiser`, Postgres changes for `alerts`; the client only listens, never sends. Access: Realtime authorization
   * (`realtime.messages` RLS) by channel prefix; a refused join reports `forbidden` to `onError`. Until it is
   * written this delivers nothing and reports `not_implemented` to `onError`: it never throws into a view.
   */
  subscribe: (_channel, _handler, onError) => {
    const result = new NotImplemented('realtime.subscribe').toResult();
    if (!result.ok) onError?.(result.error);
    return () => {};
  },
  /**
   * Realtime: the socket's `onOpen`, `onClose` and `onError`, plus the browser's online and offline events.
   * Access: anyone. Until it is written the status is always `offline`.
   */
  onStatus: (handler) => {
    handler('offline');
    return () => {};
  },
};
