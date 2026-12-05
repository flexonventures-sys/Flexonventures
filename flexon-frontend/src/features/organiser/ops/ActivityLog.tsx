/**
 * NEW-016: the day's activity log: every start, move, forfeit and correction with what, who and when,
 * newest first. The latest rows sit on Today; the whole log opens as a drawer (a side panel from 1024 px,
 * a bottom sheet on phones) with a filter. Read-only. A row with a match opens its control.
 */
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useApiInfiniteQuery, useApiQuery } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { Button, Chip, SectionHead, Sheet, TextLink } from '@/ui';

import { LOG_FILTERS, type AuditEntry, type LogFilter } from './model';
import { AuditRows, Loadable } from './parts';

export function ActivityLogSection({ day }: { day: string | undefined }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const latest = useApiQuery('audit', 'list', { day, limit: 5 }, { enabled: Boolean(day) });
  const openMatch = (e: AuditEntry) => router.navigate(`/organiser/match/${e.matchId}` as Href);
  return (
    <View testID="activity-log" className="mt-8">
      <SectionHead title={orgOps.log.title} trailing={<TextLink label={orgOps.log.open} onPress={() => setOpen(true)} testID="activity-open" />} />
      <Loadable isPending={latest.isPending} error={latest.error} onRetry={() => void latest.refetch()} loading={orgOps.today.loading} failed={orgOps.today.error}>
        <AuditRows items={latest.data?.items ?? []} onOpen={openMatch} empty={orgOps.log.empty} testID="activity-latest" />
      </Loadable>
      <ActivityDrawer
        day={day}
        visible={open}
        onClose={() => setOpen(false)}
        onOpen={(e) => {
          setOpen(false);
          openMatch(e);
        }}
      />
    </View>
  );
}

function ActivityDrawer({ day, visible, onClose, onOpen }: { day: string | undefined; visible: boolean; onClose: () => void; onOpen: (e: AuditEntry) => void }) {
  const [filter, setFilter] = useState<LogFilter>('all');
  const action = LOG_FILTERS[filter];
  const log = useApiInfiniteQuery('audit', 'list', { day, limit: 30, ...(action ? { action } : {}) }, { enabled: visible && Boolean(day) });
  const items = log.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Sheet visible={visible} onClose={onClose} title={orgOps.log.title} testID="activity-drawer">
      <View className="gap-3">
        <View role="group" accessibilityLabel={orgOps.log.filter} className="flex-row flex-wrap gap-2" testID="activity-filter">
          {(Object.keys(LOG_FILTERS) as LogFilter[]).map((key) => (
            <Chip key={key} label={orgOps.log[key]} selected={filter === key} onPress={() => setFilter(key)} testID={`activity-filter-${key}`} />
          ))}
        </View>
        <Loadable isPending={log.isPending} error={log.error} onRetry={() => void log.refetch()} loading={orgOps.today.loading} failed={orgOps.today.error}>
          <AuditRows items={items} onOpen={onOpen} empty={orgOps.log.empty} testID="activity-rows" />
        </Loadable>
        {log.hasNextPage ? <Button label={orgOps.entries.loadMore} variant="outline" size="sm" loading={log.isFetchingNextPage} onPress={() => void log.fetchNextPage()} /> : null}
      </View>
    </Sheet>
  );
}
