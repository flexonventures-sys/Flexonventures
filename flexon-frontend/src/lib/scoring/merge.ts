import type { MatchEvent } from '@/contract/rules';

/**
 * Merges a scoring device's offline queue into the server's log (L-12).
 *
 * - An event is identified by its `clientId`: one the server already has is
 *   dropped, so sending the same queue twice changes nothing (idempotent).
 * - The server's copy wins when the same id arrives again.
 * - The result is ordered by `seq`, then by time, then by `clientId`, so events
 *   delivered out of order land where they were played.
 */
export function mergeQueue(
  serverLog: readonly MatchEvent[],
  queue: readonly MatchEvent[],
): MatchEvent[] {
  const byId = new Map<string, MatchEvent>();
  for (const event of [...serverLog, ...queue]) {
    if (!byId.has(event.clientId)) byId.set(event.clientId, event);
  }
  return [...byId.values()].sort(
    (x, y) =>
      x.seq - y.seq ||
      Date.parse(x.at) - Date.parse(y.at) ||
      (x.clientId < y.clientId ? -1 : 1),
  );
}
