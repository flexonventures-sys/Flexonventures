import { useRouter } from 'expo-router';
import { memo, type ReactNode } from 'react';
import { View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { MatchRow, Rail, StripCard, TournamentTile } from '@/ui';

import { enterHref, matchFooter, matchHref, roundName, scoreProps, tileProps, tournamentHref } from './format';
import type { MatchView, TournamentView } from './types';

/**
 * A match card that keeps itself current: it reads the match (seeded with the list's copy), so the
 * match's channel patches the score in place, with no reload. Memoised, so a list that re-renders for one
 * match does not re-render the other cards (the query keeps an unchanged match's object as it was).
 */
export const LiveMatchCard = memo(function LiveMatchCard({ match, testID }: { match: MatchView; testID?: string }) {
  const router = useRouter();
  const q = useApiQuery('matches', 'get', { matchId: match.id }, { initialData: match });
  const m = q.data ?? match;
  return (
    <StripCard
      testID={testID ?? `match-card-${m.id}`}
      court={m.court}
      category={m.categoryName}
      footer={matchFooter(m)}
      onPress={() => router.push(matchHref(m.id))}
      {...scoreProps(m)}
    />
  );
});

/** A match row on a light page (lists, Following, schedule), current through the match's channel. */
export const LiveMatchRow = memo(function LiveMatchRow({ match, testID }: { match: MatchView; testID?: string }) {
  const router = useRouter();
  const q = useApiQuery('matches', 'get', { matchId: match.id }, { initialData: match });
  const m = q.data ?? match;
  return (
    <MatchRow
      testID={testID ?? `match-row-${m.id}`}
      court={m.court}
      category={`${m.categoryName}, ${roundName(m.round)}`}
      onPress={() => router.push(matchHref(m.id))}
      {...scoreProps(m)}
      size="row"
    />
  );
});

/** A tournament tile that keeps its places current through the tournament's channel. */
export function LiveTournamentTile({ tournament, width = 'rail', testID }: { tournament: TournamentView; width?: 'rail' | 'fill'; testID?: string }) {
  const router = useRouter();
  const q = useApiQuery('tournaments', 'get', { tournamentId: tournament.id }, { initialData: tournament });
  const t = q.data ?? tournament;
  return (
    <TournamentTile
      testID={testID ?? `tile-${t.id}`}
      width={width}
      {...tileProps(
        t,
        () => router.push(tournamentHref(t.id)),
        () => router.push(enterHref(t.id)),
      )}
    />
  );
}

/**
 * Sideways rail on phones; from 768 px the same cards in a grid (two, three, then four across), so a
 * desktop page is never a stretched phone.
 */
export function RailOrGrid<T>({
  title,
  data,
  keyOf,
  render,
  itemWidth,
  onSlab = false,
  columns = 'md:w-1/2 lg:w-1/3 xl:w-1/4',
  testID,
}: {
  title: string;
  data: readonly T[];
  keyOf: (item: T) => string;
  render: (item: T, index: number, layout: 'rail' | 'grid') => ReactNode;
  itemWidth: number;
  onSlab?: boolean;
  columns?: string;
  testID?: string;
}) {
  return (
    <View testID={testID}>
      <View className="md:hidden">
        <Rail title={title} data={data} keyExtractor={keyOf} itemWidth={itemWidth} onSlab={onSlab} renderItem={(item, i) => <>{render(item, i, 'rail')}</>} />
      </View>
      <View className="hidden w-full max-w-content self-center px-6 md:flex lg:px-8">
        <View role="list" accessibilityLabel={title} className="-mx-1.5 flex-row flex-wrap">
          {data.map((item, i) => (
            <View key={keyOf(item)} role="listitem" className={`w-full p-1.5 ${columns}`}>
              {render(item, i, 'grid')}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}
