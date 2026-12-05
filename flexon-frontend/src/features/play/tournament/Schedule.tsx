import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useApiInfiniteQuery } from '@/api/hooks';
import { play } from '@/copy/play';
import { formatDate, formatDay } from '@/lib/format';
import { Button, Text } from '@/ui';

import { LiveMatchRow } from '../shared/cards';
import { useServerNow } from '../shared/clock';
import { middayOf, venueDateOf, venueToday } from '../shared/format';
import type { MatchView, TournamentView } from '../shared/types';
import { ErrorState, Skeleton } from '../shared/ui';
import { CategoryPicker, Message } from './shared';

/** PLAY-011: the matches of each day in time order with court and time; earlier days fold away while live. */
export function Schedule({ t, category, onCategory }: { t: TournamentView; category: string; onCategory: (id: string) => void }) {
  const published = t.schedulePublishedAt !== null;
  const q = useApiInfiniteQuery(
    'matches',
    'list',
    { tournamentId: t.id, ...(category === 'all' ? {} : { categoryId: category }), limit: 100 },
    { enabled: published },
  );
  const [showEarlier, setShowEarlier] = useState(false);
  // "Today" and "Tomorrow" go by the venue's date now, from the backend's clock, not by the tournament's dates.
  const serverNow = useServerNow(60_000, published);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const picker = <CategoryPicker categories={t.categories} value={category} onChange={onCategory} allowAll />;
  if (!published) {
    return (
      <View testID="tab-schedule">
        <Message testID="schedule-not-published" icon="cal" text={play.tournament.scheduleNotPublished} />
      </View>
    );
  }
  if (q.isPending) {
    return (
      <View testID="tab-schedule">
        {picker}
        <Skeleton rows={4} />
      </View>
    );
  }
  if (q.isError) {
    return (
      <View testID="tab-schedule">
        {picker}
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      </View>
    );
  }

  const today = venueToday(t);
  const now = serverNow !== null ? new Date(serverNow).toISOString() : today ? middayOf(today) : null;
  const matches = q.data.pages.flatMap((p) => p.items);
  const byDay = new Map<string, MatchView[]>();
  for (const m of [...matches].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt) || a.court - b.court)) {
    const day = venueDateOf(m.scheduledAt);
    byDay.set(day, [...(byDay.get(day) ?? []), m]);
  }
  const days = [...byDay.keys()].sort();
  const earlier = today ? days.filter((d) => d < today) : [];
  const shown = showEarlier ? days : days.filter((d) => !earlier.includes(d));

  return (
    <View testID="tab-schedule">
      {picker}
      {earlier.length > 0 ? (
        <View className="mb-2 flex-row">
          <Button
            testID="earlier-days"
            variant="outline"
            size="sm"
            label={showEarlier ? play.tournament.hideEarlier : play.tournament.earlierDays(earlier.length)}
            onPress={() => setShowEarlier((v) => !v)}
          />
        </View>
      ) : null}
      {shown.length === 0 ? <Message icon="cal" text={play.tournament.noMatchesDay} /> : null}
      {shown.map((day) => (
        <View key={day} testID={`schedule-day-${day}`} className="mb-6">
          <Text variant="display-sm" heading={3} className="mb-1 mt-3">
            {now ? formatDay(day, now) : formatDate(day, { year: false })}
          </Text>
          <View role="list" className="xl:flex-row xl:flex-wrap xl:gap-x-6">
            {(byDay.get(day) ?? []).map((m) => (
              <View key={m.id} role="listitem" className="xl:w-[48%]">
                <LiveMatchRow match={m} testID={`schedule-${m.id}`} />
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
