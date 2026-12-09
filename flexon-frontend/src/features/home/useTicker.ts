import { useEffect } from 'react';

import { useApi, useSiteTicker } from '@/api/hooks';

import { tickerOf, type TickerItem } from './broadcast';

/**
 * The home ticker's items (D-33, D-35): what `site.getTicker` says the home shows now, in the organiser's order, read
 * again on `site:home` (the organiser changed it) and on any event but a score on the tournaments it names in
 * `watch` (a match starting or ending, an entry). Empty until the first read is in.
 */
export function useTicker(): TickerItem[] {
  return useTickerRead().items;
}

/** The ticker's items and whether the first read is still out (the home keeps the band's room until it answers). */
export function useTickerRead(): { items: TickerItem[]; pending: boolean } {
  const client = useApi();
  const ticker = useSiteTicker();
  const watched = (ticker.data?.watch ?? []).join(',');
  const { refetch } = ticker;
  useEffect(() => {
    if (!watched) return;
    const again = (event: { type: string }) => {
      if (event.type !== 'score') void refetch();
    };
    const offs = watched.split(',').map((id) => client.realtime.subscribe(`tournament:${id}`, again));
    return () => offs.forEach((off) => off());
  }, [client, watched, refetch]);
  return { items: tickerOf(ticker.data?.items ?? []), pending: ticker.isPending };
}
