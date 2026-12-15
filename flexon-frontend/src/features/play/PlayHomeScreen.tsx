import { useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useApiQuery, useChannel, useFollows } from '@/api/hooks';
import { isRated } from '@/contract';
import { kit } from '@/copy/en';
import { play } from '@/copy/play';
import { useBusinesses } from '@/features/eco/businesses';
import { pairName } from '@/lib/format';
import {
  Avatar,
  Band,
  Button,
  Empty,
  FormSquares,
  Hero,
  Icon,
  OutlineNumeral,
  Rail,
  Row,
  SectionHead,
  StatTile,
  Tag,
  Text,
  TextLink,
} from '@/ui';

import { FeaturedSlideshow } from './shared/FeaturedSlideshow';
import { LiveStreams } from './shared/LiveStreams';
import { LiveMatchCard, LiveMatchRow, LiveTournamentTile, RailOrGrid } from './shared/cards';
import { firstLiveCourt, formatDate, formatDateRange, heroLines, matchHref, pickHeroTournament, placesLine, playerHref, ratingText, tournamentHref, winRate } from './shared/format';
import type { PlayerView, TournamentView } from './shared/types';
import { ErrorState, Skeleton, Wrap } from './shared/ui';

/** Refetches a list when a tournament's matches change status (a match ends, the next one starts). */
function StatusListener({ tournamentId, onChange }: { tournamentId: string; onChange: () => void }) {
  const handler = useCallback(
    (event: { type: string; status?: string }) => {
      if (event.type === 'match' || event.type === 'schedule') onChange();
    },
    [onChange],
  );
  useChannel(`tournament:${tournamentId}` as const, handler);
  return null;
}

function PlayHero({ tournaments }: { tournaments: readonly TournamentView[] }) {
  const router = useRouter();
  // The same read as "On court now" below, so it is one request.
  const live = useApiQuery('matches', 'list', { status: 'live', limit: 20 });
  const pick = pickHeroTournament(tournaments);
  if (!pick) return null;
  const t = pick.tournament;
  const court = pick.live ? firstLiveCourt(live.data?.items ?? [], t.id) : null;
  const day = t.day ? play.day.ofEvent(t.day.number, t.day.of) : formatDateRange(t.startsOn, t.endsOn);
  return (
    <Hero
      testID="play-hero"
      lines={heroLines(t.name)}
      title={t.name}
      live={pick.live}
      kicker={pick.live ? play.home.heroLiveKicker(day, t.liveMatchCount, t.courtCount) : play.home.heroUpcomingKicker(formatDateRange(t.startsOn, t.endsOn))}
      body={pick.live ? play.home.heroLiveBody(t.venue.name) : play.home.heroUpcomingBody(t.venue.name, placesLine(t) ?? '')}
      primary={pick.live ? { label: play.home.liveMatches, onPress: () => router.push('/play/matches') } : { label: play.tournament.enter, onPress: () => router.push(`/play/enter/${t.id}` as Href) }}
      secondary={{ label: play.home.tournamentPage, onPress: () => router.push(tournamentHref(t.id)) }}
      liveLink={court ? { label: kit.hero.courtLive(court.court), onPress: () => router.push(matchHref(court.id)) } : undefined}
    />
  );
}

function OnCourtNow({ liveTournamentIds }: { liveTournamentIds: readonly string[] }) {
  const router = useRouter();
  const live = useApiQuery('matches', 'list', { status: 'live', limit: 20 });
  const next = useApiQuery('matches', 'list', { status: 'scheduled', limit: 4 });
  const refetchLive = live.refetch;
  const refetchNext = next.refetch;
  const refetch = useCallback(() => {
    void refetchLive();
    void refetchNext();
  }, [refetchLive, refetchNext]);
  const liveItems = (live.data?.items ?? []).filter((m) => m.status === 'live');
  const cards = [...liveItems, ...(next.data?.items ?? []).slice(0, Math.max(1, 4 - liveItems.length))];

  return (
    <Band testID="on-court-now">
      <Wrap>
        <SectionHead title={play.home.onCourtNow} onSlab trailing={<TextLink label={play.home.allMatches} tone="on-slab" onPress={() => router.push('/play/matches')} testID="all-matches" />} />
      </Wrap>
      {live.isPending ? (
        <Wrap>
          <Skeleton rows={1} />
        </Wrap>
      ) : live.isError ? (
        <Wrap>
          <ErrorState error={live.error} onRetry={refetch} />
        </Wrap>
      ) : cards.length === 0 ? (
        <Wrap>
          <Text variant="body" tone="on-slab-muted">
            {play.home.nothingOnCourt}
          </Text>
        </Wrap>
      ) : (
        <RailOrGrid title={play.home.onCourtNow} onSlab data={cards} keyOf={(m) => m.id} itemWidth={300} render={(m) => <LiveMatchCard match={m} />} />
      )}
      {liveTournamentIds.map((id) => (
        <StatusListener key={id} tournamentId={id} onChange={refetch} />
      ))}
    </Band>
  );
}

function FollowedTournament({ tournamentId, categories }: { tournamentId: string; categories: 'all' | readonly string[] }) {
  const router = useRouter();
  const q = useApiQuery('tournaments', 'get', { tournamentId });
  if (!q.data) return null;
  return (
    <Row
      testID={`following-t-${tournamentId}`}
      icon="cup"
      title={q.data.name}
      meta={categories === 'all' ? play.home.wholeTournament : play.home.categoriesCount(categories.length)}
      onPress={() => router.push(tournamentHref(tournamentId))}
    />
  );
}

function FollowedMatch({ matchId }: { matchId: string }) {
  const q = useApiQuery('matches', 'get', { matchId });
  return q.data ? <LiveMatchRow match={q.data} testID={`following-m-${matchId}`} /> : null;
}

function Following() {
  const { follows, isLoading } = useFollows();
  const none = follows.matchIds.length === 0 && follows.tournaments.length === 0;
  return (
    <Wrap className="pt-9" testID="following">
      <SectionHead title={play.home.following} />
      {isLoading ? (
        <Skeleton rows={1} />
      ) : none ? (
        <Empty icon="bell" message={play.home.followingEmpty} />
      ) : (
        <View className="md:flex-row md:flex-wrap md:gap-x-6">
          {follows.matchIds.map((id) => (
            <View key={id} className="md:w-[48%]">
              <FollowedMatch matchId={id} />
            </View>
          ))}
          {follows.tournaments.map((t) => (
            <View key={t.tournamentId} className="md:w-[48%]">
              <FollowedTournament tournamentId={t.tournamentId} categories={t.categories} />
            </View>
          ))}
        </View>
      )}
    </Wrap>
  );
}

function TournamentsRail({ tournaments }: { tournaments: readonly TournamentView[] }) {
  const router = useRouter();
  // Open for entry first (C-13), then live, then upcoming; completed ones live under Champions.
  const rank = (t: TournamentView) => (t.entryPhase === 'open' ? 0 : t.status === 'live' ? 1 : 2);
  const list = tournaments.filter((t) => t.status !== 'completed' && t.status !== 'cancelled').sort((a, b) => rank(a) - rank(b) || a.startsOn.localeCompare(b.startsOn));
  return (
    <View className="pt-10" testID="tournaments-rail">
      <Wrap>
        <SectionHead title={play.home.tournaments} trailing={<TextLink label={play.home.seeAll} onPress={() => router.push('/play/tournaments')} testID="see-all-tournaments" />} />
      </Wrap>
      <RailOrGrid
        title={play.home.tournaments}
        data={list}
        keyOf={(t) => t.id}
        itemWidth={272}
        columns="md:w-1/2 lg:w-1/3"
        render={(t, _i, layout) => <LiveTournamentTile tournament={t} width={layout === 'grid' ? 'fill' : 'rail'} />}
      />
    </View>
  );
}

function ChampionCard({ t }: { t: TournamentView }) {
  const router = useRouter();
  return (
    <Pressable
      role="link"
      testID={`champions-${t.id}`}
      accessibilityLabel={t.name}
      onPress={() => router.push(tournamentHref(t.id))}
      className="h-full rounded-tile bg-surface p-4"
    >
      <View className="mb-3 flex-row items-center justify-between">
        <Tag label={formatDate(t.endsOn, { year: true }).replace(/^\d+ /, '').toUpperCase()} tone="line" />
        <View className="h-8 w-8 items-center justify-center rounded-full bg-ball">
          <Icon name="cup" size={16} tone="on-ball" />
        </View>
      </View>
      <Text variant="card" numberOfLines={1}>
        {t.name.replace(/\s+\d{4}$/, '')}
      </Text>
      <Text variant="meta" tone="muted" className="mb-3">
        {play.home.entriesCount(t.places.taken)}
      </Text>
      {t.champions.map((c) => {
        const winner = c.teamName ?? pairName(c.players.map((p) => p.name));
        return (
          <View key={c.categoryId} className="min-h-[36px] flex-row items-center justify-between gap-3 border-t border-line-soft">
            <Text variant="body-sm" numberOfLines={1} className="min-w-0 flex-shrink">
              {c.categoryName}
            </Text>
            <Text variant="label-strong" numberOfLines={1}>
              {winner}
            </Text>
          </View>
        );
      })}
    </Pressable>
  );
}

function Champions({ tournaments }: { tournaments: readonly TournamentView[] }) {
  const router = useRouter();
  const completed = tournaments.filter((t) => t.status === 'completed' && t.champions.length > 0);
  if (completed.length === 0) return null;
  return (
    <View className="pt-10" testID="champions">
      <Wrap>
        <SectionHead title={play.home.champions} trailing={<TextLink label={play.home.pastEvents} onPress={() => router.push('/play/tournaments?status=past' as Href)} testID="past-events" />} />
      </Wrap>
      <RailOrGrid title={play.home.champions} data={completed} keyOf={(t) => t.id} itemWidth={300} columns="md:w-1/2 lg:w-1/3" render={(t) => <ChampionCard t={t} />} />
    </View>
  );
}

function FeaturePlayer({ p }: { p: PlayerView }) {
  const router = useRouter();
  const rate = winRate(p.stats);
  return (
    <Pressable
      role="link"
      testID={`top-player-${p.id}`}
      accessibilityLabel={`1. ${p.name}${p.area ? `, ${p.area}` : ''}. ${play.home.flexonRating} ${ratingText(p)}, ${play.home.winRateLabel} ${rate}%`}
      onPress={() => router.push(playerHref(p.id))}
      className="h-full rounded-tile bg-slab p-4"
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-shrink flex-row items-center gap-3">
          <Avatar name={p.name} size="lg" />
          <View className="min-w-0 flex-shrink">
            <Text variant="card" tone="on-slab" numberOfLines={2}>
              {p.name}
            </Text>
            {p.area ? (
              <Text variant="meta" tone="on-slab-muted">
                {p.area}
              </Text>
            ) : null}
          </View>
        </View>
        <View className="items-end">
          {isRated(p) ? (
            <Text variant="score" tone="ball" className="text-[44px] leading-[44px]">
              {p.rating.toFixed(2)}
            </Text>
          ) : (
            <Text variant="label-strong" tone="ball">
              {play.player.unrated}
            </Text>
          )}
          <Text variant="caption" tone="on-slab-muted">
            {play.home.flexonRating}
          </Text>
        </View>
      </View>
      <View className="mt-4 flex-row border-y border-slab-line">
        <View className="flex-1 py-2">
          <StatTile onSlab compact label={play.home.matchesLabel} value={p.stats.played} />
        </View>
        <View className="flex-1 border-l border-slab-line py-2 pl-3">
          <StatTile onSlab compact label={play.home.wonLabel} value={p.stats.won} />
        </View>
        <View className="flex-1 border-l border-slab-line py-2 pl-3">
          <StatTile onSlab compact label={play.home.winRateLabel} value={`${rate}%`} />
        </View>
      </View>
      <View className="mt-3 flex-row items-center justify-between">
        <Text variant="meta" tone="on-slab-muted">
          {play.home.lastFive}
        </Text>
        <FormSquares onSlab results={[...p.form].reverse()} accessibilityLabel={`${play.home.lastFive}: ${[...p.form].reverse().join(' ')}`} />
      </View>
    </Pressable>
  );
}

function PlayerCard({ p, rank }: { p: PlayerView; rank: number }) {
  const router = useRouter();
  return (
    <Pressable
      role="link"
      testID={`top-player-${p.id}`}
      accessibilityLabel={`${rank}. ${p.name}. ${play.home.flexonRating} ${ratingText(p)}, ${play.home.winRateLabel} ${winRate(p.stats)}%`}
      onPress={() => router.push(playerHref(p.id))}
      className="h-full items-start rounded-tile bg-surface p-4"
    >
      <OutlineNumeral value={rank} />
      <View className="mt-2">
        <Avatar name={p.name} />
      </View>
      <Text variant="body-strong" numberOfLines={1} className="mt-2">
        {p.name}
      </Text>
      <Text variant="display-md">{`${winRate(p.stats)}%`}</Text>
      <Text variant="caption" tone="muted">
        {`${play.home.winRateLabel}, ${play.home.flexonRating} ${ratingText(p)}`}
      </Text>
    </Pressable>
  );
}

function TopPlayers() {
  const router = useRouter();
  const q = useApiQuery('players', 'list', { sort: 'win_rate', limit: 8 });
  const list = q.data?.items ?? [];
  // The leader gets the big card only once they have played; new accounts all show as equal cards.
  const lead = list[0] !== undefined && list[0].stats.played > 0 ? list[0] : null;
  const rest = lead ? list.slice(1) : list;
  const first = lead ? 2 : 1;
  // No listed player yet: the section stays out of the page (the players page says so itself).
  if (q.isSuccess && list.length === 0) return null;
  return (
    <View className="pt-10" testID="top-players">
      <Wrap>
        <SectionHead title={play.home.topPlayers} trailing={<TextLink label={play.home.allPlayers} onPress={() => router.push('/play/players')} testID="all-players" />} />
      </Wrap>
      {q.isPending ? (
        <Wrap>
          <Skeleton rows={1} tall />
        </Wrap>
      ) : q.isError ? (
        <Wrap>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        </Wrap>
      ) : (
        <>
          {/* Phones: the leader's card full width, the rest in a rail. */}
          <View className="md:hidden">
            {lead ? (
              <Wrap className="mb-2.5">
                <FeaturePlayer p={lead} />
              </Wrap>
            ) : null}
            <Rail title={play.home.topPlayers} data={rest} keyExtractor={(p) => p.id} itemWidth={160} renderItem={(p, i) => <PlayerCard p={p} rank={i + first} />} />
          </View>
          {/* From 768: one grid, the leader's card two columns wide. */}
          <Wrap className="hidden md:flex">
            <View role="list" accessibilityLabel={play.home.topPlayers} className="-mx-1.5 flex-row flex-wrap">
              {list.map((p, i) => (
                <View key={p.id} role="listitem" className={p === lead ? 'w-full p-1.5 lg:w-2/5' : 'w-1/3 p-1.5 lg:w-1/5'}>
                  {p === lead ? <FeaturePlayer p={p} /> : <PlayerCard p={p} rank={i + 1} />}
                </View>
              ))}
            </View>
          </Wrap>
        </>
      )}
    </View>
  );
}

/** FLEXON PLAY home: the live event, the organiser's live videos, what is on court, what you follow, tournaments, champions, top players. */
export function PlayHomeScreen() {
  const router = useRouter();
  const { all: businesses } = useBusinesses();
  const tournaments = useApiQuery('tournaments', 'list', { limit: 50 });
  // The slideshow: featured tournaments with a cover photo or promo video; without any, the live or next event's hero.
  const featured = useApiQuery('tournaments', 'list', { featured: true, limit: 12 });
  const slides = featured.data?.items ?? [];
  const list = tournaments.data?.items ?? [];
  const liveIds = list.filter((t) => t.status === 'live').map((t) => t.id);

  return (
    <ScrollView testID="play-home" className="flex-1 bg-bg" contentContainerClassName="pb-10">
      {tournaments.isPending ? (
        <View className="h-[420px] bg-court-deep" />
      ) : tournaments.isError ? (
        <Wrap className="py-8">
          <ErrorState error={tournaments.error} onRetry={() => void tournaments.refetch()} />
        </Wrap>
      ) : slides.length > 0 ? (
        <FeaturedSlideshow tournaments={slides} />
      ) : (
        <PlayHero tournaments={list} />
      )}
      <LiveStreams />
      <OnCourtNow liveTournamentIds={liveIds} />
      <Following />
      {list.length > 0 ? <TournamentsRail tournaments={list} /> : null}
      <Champions tournaments={list} />
      <TopPlayers />
      <Wrap className="items-center pt-12">
        <View className="flex-row flex-wrap items-center justify-center gap-x-1.5">
          <Text variant="body" tone="muted">
            {play.shell.roleLogin}
          </Text>
          <TextLink label={play.shell.roleLoginLink} onPress={() => router.push('/play/login')} testID="role-login" />
        </View>
      </Wrap>
      {/* Below 1024 px the side rail with the FLEXON pillars is hidden: the same links close the page. */}
      <Wrap className="pt-6 lg:hidden">
        <View role="navigation" accessibilityLabel={play.shell.pillars} testID="play-pillars" className="border-t border-line pt-5">
          <Text variant="label-strong" tone="muted" className="mb-2.5 text-center">
            {play.shell.moreFromFlexon}
          </Text>
          <View className="flex-row flex-wrap justify-center gap-2">
            <Button label={play.shell.pillarNames.home} icon="home" variant="outline" size="sm" onPress={() => router.navigate('/')} testID="play-flexon-home" />
            {(['builds', 'events', 'venues'] as const)
              .filter((key) => businesses[key].status !== 'coming_soon')
              .map((key) => (
                <Button key={key} label={businesses[key].title} variant="secondary" size="sm" onPress={() => router.navigate(`/${key}`)} />
              ))}
          </View>
        </View>
      </Wrap>
    </ScrollView>
  );
}
