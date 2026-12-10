import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useApiInfiniteQuery } from '@/api/hooks';
import { isRated } from '@/contract';
import { play } from '@/copy/play';
import { Avatar, Empty, Field, Icon, Text, cx } from '@/ui';

import { playerHref, ratingText, winRate } from './shared/format';
import type { PlayerView } from './shared/types';
import { ErrorState, PageTitle, Skeleton, Wrap } from './shared/ui';

/** Waits until typing pauses, so each keystroke is not a request. */
function useSettled(value: string, ms = 200): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

function PlayerRow({ p, rank }: { p: PlayerView; rank: number }) {
  const router = useRouter();
  const rate = winRate(p.stats);
  const rated = isRated(p);
  return (
    <Pressable
      role="link"
      testID={`player-${p.id}`}
      accessibilityLabel={play.players.row(rank, p.name, p.area, ratingText(p), rate, p.stats.titles)}
      onPress={() => router.push(playerHref(p.id))}
      className="min-h-[64px] flex-row items-center gap-3 border-b border-line py-2.5"
    >
      <Text variant="display-sm" tone="muted" className="w-7 text-right">
        {rank}
      </Text>
      <Avatar name={p.name} />
      <View className="min-w-0 flex-1">
        <Text variant="body-strong" numberOfLines={1}>
          {p.name}
        </Text>
        {/* Only the words may be cut; the numbers have their own columns (never truncate a number). */}
        <Text variant="meta" tone="muted" numberOfLines={1}>
          {rated ? null : <Text variant="meta" tone="muted" className="md:hidden">{`${play.player.unrated}${p.area ? ', ' : ''}`}</Text>}
          {`${p.area}`}
          {rated ? <Text variant="meta" tone="muted" className="md:hidden">{`${p.area ? ', ' : ''}${play.players.titles(p.stats.titles)}`}</Text> : null}
        </Text>
      </View>
      <View className="w-12 items-end md:w-24">
        {/* Not rated yet (D-28): on phones the words are in the line under the name and a dash keeps the column. */}
        {rated ? (
          <Text variant="display-sm">{p.rating.toFixed(2)}</Text>
        ) : (
          <>
            <Text variant="display-sm" aria-hidden className="md:hidden">
              –
            </Text>
            <Text variant="label-strong" className="hidden text-right md:flex" testID={`player-unrated-${p.id}`}>
              {play.player.unrated}
            </Text>
          </>
        )}
        <Text variant="caption" tone="muted" className="md:hidden">
          {play.players.ratingShort}
        </Text>
        <Text variant="caption" tone="muted" className="hidden md:flex">
          {play.players.rating}
        </Text>
      </View>
      <View className="hidden w-20 items-end md:flex">
        <Text variant="display-sm">{p.stats.titles}</Text>
        <Text variant="caption" tone="muted">
          {play.players.titles(p.stats.titles).replace(/^\d+ /, '')}
        </Text>
      </View>
      <View className="w-14 items-end md:w-16">
        <Text variant="display-md">{`${rate}%`}</Text>
        <Text variant="caption" tone="muted">
          {play.players.winRate}
        </Text>
      </View>
      <Icon name="chev" size={18} tone="muted" />
    </Pressable>
  );
}

/** PLAY-022: every public player by win rate, searchable by name or area. */
export function PlayPlayersScreen() {
  const [query, setQuery] = useState('');
  const settled = useSettled(query.trim());
  const q = useApiInfiniteQuery('players', 'list', { sort: 'win_rate', limit: 100, ...(settled ? { query: settled } : {}) });
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  const players = q.data?.pages.flatMap((p) => p.items) ?? [];
  const total = q.data?.pages[0]?.total ?? 0;

  return (
    <ScrollView testID="players-screen" className="flex-1 bg-bg" contentContainerClassName="pb-12" keyboardShouldPersistTaps="handled">
      <Wrap>
        <PageTitle title={play.players.title} sub={play.players.sub} />
        <View className="mb-4 md:max-w-[480px]">
          <Field
            testID="players-search"
            label={play.players.search}
            placeholder={play.players.searchPlaceholder}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
        {q.isPending ? (
          <Skeleton rows={6} />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        ) : players.length === 0 ? (
          <View testID="players-empty">
            <Empty icon="search" message={play.players.noMatch(settled)} actionLabel={play.players.clear} onAction={() => setQuery('')} />
          </View>
        ) : (
          <>
            <Text testID="players-count" variant="meta" tone="muted" role="status" className="mb-1">
              {play.players.count(total)}
            </Text>
            <View role="list" accessibilityLabel={play.players.title} className={cx('border-t border-line', 'xl:flex-row xl:flex-wrap xl:gap-x-8 xl:border-t-0')}>
              {players.map((p, i) => (
                <View key={p.id} role="listitem" className="xl:w-[48%]">
                  <PlayerRow p={p} rank={i + 1} />
                </View>
              ))}
            </View>
          </>
        )}
      </Wrap>
    </ScrollView>
  );
}
