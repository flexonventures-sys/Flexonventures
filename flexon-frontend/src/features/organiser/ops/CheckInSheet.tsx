/**
 * Match-day check-in (ORG-070): today's entries of a tournament with a Present switch and a search. Marking
 * an entry present changes no result and starts no clock; taking it back is logged by the API.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { useApiInfiniteQuery, useApiMutation, useApiQuery, type ApiFailure } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { Button, Empty, Field, Sheet, Switch, Text } from '@/ui';

import type { EntryView } from './model';
import { Loadable } from './parts';

const entryName = (e: EntryView) => e.teamName ?? e.players.map((p) => p.name).join(' and ');

function CheckInRow({ e }: { e: EntryView }) {
  const checkIn = useApiMutation('entries', 'checkIn');
  const [error, setError] = useState<string | null>(null);
  const [value, setValue] = useState(e.isCheckedIn);
  const change = async (isPresent: boolean) => {
    setValue(isPresent);
    setError(null);
    try {
      const after = await checkIn.mutateAsync({ entryId: e.id, isPresent });
      setValue(after.isCheckedIn);
    } catch (err) {
      setValue(!isPresent);
      setError((err as ApiFailure).message);
    }
  };
  return (
    <View role="listitem" className="border-b border-line py-1" testID={`checkin-${e.id}`}>
      <Switch label={entryName(e)} detail={`${e.categoryName}, ${value ? orgOps.checkIn.present : orgOps.checkIn.absent}`} value={value} onChange={(v) => void change(v)} disabled={checkIn.isPending} testID={`checkin-switch-${e.id}`} />
      {error ? (
        <Text variant="label" tone="live" role="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function CheckInSheet({ tournamentId, date, visible, onClose }: { tournamentId: string; date?: string; visible: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const clock = useApiQuery('system', 'now', undefined, { enabled: visible && !date, live: false });
  const matchDay = date ?? clock.data?.venueDate;
  const q = query.trim();
  const list = useApiInfiniteQuery('entries', 'list', { tournamentId, matchDay, limit: 50, ...(q ? { query: q } : {}) }, { enabled: visible && Boolean(matchDay) });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const here = items.filter((e) => e.isCheckedIn).length;
  return (
    <Sheet visible={visible} onClose={onClose} title={orgOps.checkIn.title} testID="checkin-sheet">
      <View className="gap-4">
        <Text variant="body" tone="muted">
          {orgOps.checkIn.lead}
        </Text>
        <Field label={orgOps.checkIn.search} value={query} onChangeText={setQuery} placeholder={orgOps.checkIn.placeholder} testID="checkin-search" />
        <Loadable isPending={list.isPending} error={list.error} onRetry={() => void list.refetch()} loading={orgOps.checkIn.loading} failed={orgOps.checkIn.error} testID="checkin">
          {items.length === 0 ? (
            <Empty icon="users" message={q ? orgOps.checkIn.noMatch : orgOps.checkIn.empty} />
          ) : (
            <>
              <Text variant="label-strong" role="status" testID="checkin-count">
                {orgOps.checkIn.count(here, items.length)}
              </Text>
              <View role="list" className="border-t border-line">
                {items.map((e) => (
                  <CheckInRow key={e.id} e={e} />
                ))}
              </View>
              {list.hasNextPage ? <Button label={orgOps.checkIn.more} variant="outline" size="sm" loading={list.isFetchingNextPage} onPress={() => void list.fetchNextPage()} testID="checkin-more" /> : null}
            </>
          )}
        </Loadable>
      </View>
    </Sheet>
  );
}
