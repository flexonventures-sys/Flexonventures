import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { RATING_POLICY, isRated } from '@/contract';
import { play } from '@/copy/play';
import { formatDate, pairName } from '@/lib/format';
import { Avatar, FormSquares, Icon, KV, LivePill, SectionHead, Tag, Text, useHydrated } from '@/ui';

import { matchHref, roundName, tournamentHref, winRate } from './shared/format';
import type { PlayerView } from './shared/types';
import { Crumb, ErrorState, NotFound, Skeleton, Wrap } from './shared/ui';

function OnCourtBanner({ matchId }: { matchId: string }) {
  const router = useRouter();
  const q = useApiQuery('matches', 'get', { matchId });
  if (!q.data || q.data.status !== 'live') return null;
  const m = q.data;
  return (
    <Pressable
      role="link"
      testID="on-court-banner"
      accessibilityLabel={`${play.player.onCourtNow}. ${play.player.onCourtLine(m.court, m.categoryName)}`}
      onPress={() => router.push(matchHref(m.id))}
      className="mt-4 min-h-touch flex-row items-center gap-3 rounded-tile bg-court px-4 py-3"
    >
      <LivePill />
      <View className="min-w-0 flex-1">
        <Text variant="label-strong" tone="on-court">
          {play.player.onCourtNow}
        </Text>
        <Text variant="meta" tone="on-court-muted" numberOfLines={1}>
          {`${play.player.onCourtLine(m.court, m.categoryName)}, ${m.sideNames[0] ?? ''} v ${m.sideNames[1] ?? ''}`}
        </Text>
      </View>
      <Text variant="label-strong" tone="on-court">
        {play.player.watch}
      </Text>
      <Icon name="arrow" size={18} tone="on-court" />
    </Pressable>
  );
}

function Results({ playerId }: { playerId: string }) {
  const router = useRouter();
  const q = useApiQuery('players', 'listResults', { playerId, limit: 5 });
  return (
    <View testID="player-results" className="mb-8">
      <SectionHead title={play.player.lastFive} />
      {q.isPending ? (
        <Skeleton rows={3} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <Text variant="body" tone="muted">
          {play.player.noResults}
        </Text>
      ) : (
        q.data.items.map((r) => {
          const me = r.side;
          const games = r.games.map((g) => `${g[me]}–${g[me === 0 ? 1 : 0]}`).join(', ');
          return (
            <Pressable
              key={r.matchId}
              role="link"
              testID={`result-${r.matchId}`}
              accessibilityLabel={`${r.isWin ? play.player.won : play.player.lost}, ${play.player.resultLine(pairName(r.opponentNames))}, ${games}. ${r.tournamentName}, ${r.categoryName}, ${roundName(r.round)}`}
              onPress={() => router.push(matchHref(r.matchId))}
              className="min-h-[60px] flex-row items-center gap-3 border-b border-line py-2.5"
            >
              <View className={r.isWin ? 'h-8 w-8 items-center justify-center bg-ok-fill' : 'h-8 w-8 items-center justify-center bg-sunken'}>
                <Text variant="display-sm" tone={r.isWin ? 'on-ok' : 'muted'}>
                  {r.isWin ? 'W' : 'L'}
                </Text>
              </View>
              <View className="min-w-0 flex-1">
                <Text variant="body-strong" numberOfLines={1}>
                  {play.player.resultLine(pairName(r.opponentNames))}
                </Text>
                <Text variant="meta" tone="muted" numberOfLines={1}>
                  {`${r.tournamentName}, ${r.categoryName}, ${roundName(r.round)}`}
                </Text>
              </View>
              <Text variant="display-xs" tone="muted">
                {r.isWalkover ? play.player.walkover : games}
              </Text>
            </Pressable>
          );
        })
      )}
    </View>
  );
}

function Tournaments({ playerId }: { playerId: string }) {
  const router = useRouter();
  const q = useApiQuery('players', 'listTournaments', { playerId, limit: 50 });
  return (
    <View testID="player-tournaments" className="mb-8">
      <SectionHead title={play.player.tournaments} />
      {q.isPending ? (
        <Skeleton rows={3} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <Text variant="body" tone="muted">
          {play.player.noTournaments}
        </Text>
      ) : (
        q.data.items.map((t) => {
          const reached = play.player.reached[t.roundReached] ?? t.roundReached;
          return (
            <Pressable
              key={`${t.tournamentId}-${t.categoryId}`}
              role="link"
              testID={`played-${t.tournamentId}-${t.categoryId}`}
              accessibilityLabel={`${t.tournamentName}, ${t.categoryName}: ${reached}`}
              onPress={() => router.push(tournamentHref(t.tournamentId))}
              className="min-h-[60px] flex-row items-center gap-3 border-b border-line py-2.5"
            >
              <View className="min-w-0 flex-1">
                <Text variant="body-strong" numberOfLines={1}>
                  {t.tournamentName}
                </Text>
                <Text variant="meta" tone="muted" numberOfLines={1}>
                  {`${t.categoryName}, ${formatDate(t.startsOn, { year: true })}`}
                </Text>
              </View>
              <Tag label={reached} tone={t.roundReached === 'champion' ? 'open' : t.roundReached === 'playing' ? 'live' : 'line'} />
            </Pressable>
          );
        })
      )}
    </View>
  );
}

function Profile({ p }: { p: PlayerView }) {
  const router = useRouter();
  const rate = winRate(p.stats);
  return (
    <ScrollView testID="player-screen" className="flex-1 bg-bg" contentContainerClassName="pb-12">
      <View className="bg-slab pb-6">
        <Wrap className="pt-2">
          <Crumb label={play.player.crumb} onSlab onPress={() => router.navigate('/play/players')} />
          <View className="mt-2 flex-row flex-wrap items-end justify-between gap-4">
            <View className="min-w-0 flex-shrink flex-row items-center gap-4">
              <Avatar name={p.name} size="xl" photoUrl={p.photoUrl} testID="player-photo" />
              <View className="min-w-0 flex-shrink">
                <Text variant="title" tone="on-slab" heading={1} testID="player-name">
                  {p.name}
                </Text>
                {p.area ? (
                  <Text variant="body" tone="on-slab-muted" testID="player-area">
                    {p.area}
                  </Text>
                ) : null}
              </View>
            </View>
            {isRated(p) ? (
              <View className="items-start md:items-end" testID="player-rating" accessible accessibilityLabel={`${play.player.rating} ${p.rating.toFixed(2)}`}>
                <Text variant="score" tone="ball" className="text-[56px] leading-[56px]">
                  {p.rating.toFixed(2)}
                </Text>
                <Text variant="meta" tone="on-slab-muted">
                  {play.player.rating}
                </Text>
              </View>
            ) : (
              <View
                className="items-start md:items-end"
                testID="player-rating"
                accessible
                accessibilityLabel={`${play.player.rating}: ${play.player.unrated}. ${play.player.unratedNote(p.stats.played, RATING_POLICY.ratedAfterMatches)}`}
              >
                <Text variant="display-md" tone="ball" testID="player-unrated">
                  {play.player.unrated}
                </Text>
                <Text variant="meta" tone="on-slab-muted">
                  {play.player.unratedNote(p.stats.played, RATING_POLICY.ratedAfterMatches)}
                </Text>
              </View>
            )}
          </View>
          {p.form.length > 0 ? (
            <View className="mt-4 flex-row items-center gap-3">
              <Text variant="meta" tone="on-slab-muted">
                {play.home.lastFive}
              </Text>
              <FormSquares onSlab results={[...p.form].reverse()} accessibilityLabel={`${play.home.lastFive}: ${[...p.form].reverse().join(' ')}`} />
            </View>
          ) : null}
          {p.liveMatchId ? <OnCourtBanner matchId={p.liveMatchId} /> : null}
        </Wrap>
      </View>
      <Wrap className="pt-6">
        <View testID="player-stats" className="mb-8">
          <KV
            items={[
              { label: play.player.stats.matches, value: String(p.stats.played) },
              { label: play.player.stats.won, value: String(p.stats.won) },
              { label: play.player.stats.winRate, value: `${rate}%` },
              { label: play.player.stats.titles, value: String(p.stats.titles) },
            ]}
          />
        </View>
        <View className="lg:flex-row lg:gap-10">
          <View className="lg:flex-1">
            <Results playerId={p.id} />
          </View>
          <View className="lg:flex-1">
            <Tournaments playerId={p.id} />
          </View>
        </View>
      </Wrap>
    </ScrollView>
  );
}

/** The public player profile (PLAY-023, PLAY-024). Never a mobile, an email or a DUPR rating (L-08). */
export function PlayPlayerScreen() {
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = hydrated && typeof params.id === 'string' ? params.id : null;
  const q = useApiQuery('players', 'get', { playerId: id ?? '' }, { enabled: id !== null });
  if (!id || q.isPending) {
    return (
      <View testID="player-loading" className="flex-1 bg-bg">
        <View className="h-40 bg-slab" />
        <Wrap className="pt-6">
          <Skeleton rows={4} />
        </Wrap>
      </View>
    );
  }
  if (q.isError) {
    if (q.error.code === 'not_found' || q.error.code === 'validation') {
      return <NotFound testID="player-not-found" message={play.player.notFound} backLabel={play.player.toPlayers} backHref="/play/players" />;
    }
    return (
      <Wrap className="py-8">
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      </Wrap>
    );
  }
  return <Profile p={q.data} />;
}
