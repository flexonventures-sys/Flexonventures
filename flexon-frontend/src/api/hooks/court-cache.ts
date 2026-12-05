/**
 * The referee's court, kept on the device (REF-007 step 4): the scorer opens after a reload with no signal. The
 * rally queue keeps the score; this keeps the match it belongs to (names, rules, sides), read through the API
 * and saved through the storage interface, so no view keeps its own copy.
 */
import { useEffect, useState } from 'react';

import { type MatchView, MatchViewSchema } from '../../contract';

import { useDeviceStorage } from './provider';
import { useApiQuery } from './query';

const keyOf = (court: number) => `api/court-match/${court}`;
const isOnCourt = (match: MatchView) => match.status === 'live' || match.status === 'suspended';

/**
 * `scoring.getCourt` for the referee's court, with the court's current match as last read when the backend
 * cannot be reached. `isCached` says the match comes from the device. `query` is the read itself (next match,
 * scorer lock, errors).
 */
export function useCourtMatch(court: number | null) {
  const storage = useDeviceStorage();
  const query = useApiQuery('scoring', 'getCourt', { court: court ?? 1 }, { enabled: court !== null });
  const [kept, setKept] = useState<MatchView | null>(null);
  const current = query.data?.current ?? null;

  useEffect(() => {
    if (court === null) return undefined;
    let isOpen = true;
    void storage
      .get(keyOf(court), MatchViewSchema)
      .catch(() => null)
      .then((match) => {
        if (isOpen) setKept(match && isOnCourt(match) ? match : null);
      });
    return () => {
      isOpen = false;
    };
  }, [storage, court]);

  useEffect(() => {
    if (court === null || !query.data) return;
    // The backend answered: what it says is on the court is what the device keeps, and nothing once it is free.
    void (current ? storage.set(keyOf(court), current) : storage.remove(keyOf(court))).catch(() => undefined);
  }, [storage, court, query.data, current]);

  const isCached = !query.data && kept !== null;
  return { match: query.data ? current : kept, isCached, query };
}
