/**
 * The match centre (PLAY-017 to PLAY-021, NEW-026, NEW-028): one scroll on phones, two panes from lg.
 * Left (the slab): crumb, scoreboard, Follow, tournament, Share, then Watch. Right: Momentum, Stats,
 * Scorecard, Rally feed. The old tabs Live, Scorecard and Watch are sections; `?tab=` scrolls to one.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';

import { useApiInfiniteQuery, useApiQuery } from '@/api/hooks';
import { matchCopy, matchWords } from '@/copy/play-match';
import { matchFormatLine, unitOf } from '@/copy/sports';
import type { FeedItem, MatchView } from '@/contract';
import { summary as resultSummary, usesServerNumber } from '@/lib/scoring';
import { breakpoints } from '@/theme';
import {
  Button,
  Empty,
  Icon,
  LiveStatus,
  MomentumStrip,
  RallyFeedRow,
  Scoreboard,
  Seg,
  Text,
  cx,
  useHydrated,
  webStyle,
  type MomentumRally,
  type RollDirection,
} from '@/ui';

import { FollowButton } from './FollowButton';
import { categoryLine, clockOf, gameOfItem, gameScore, gamesText, pointFlag, sideKey, sideNamesOf, statusLine } from './model';
import { ScorecardTable, Section, StatCompare, StickyScore, StreamBlock } from './parts';
import { BeforeMatch } from './BeforeMatch';
import { RuleEvents } from './RuleEvents';
import { ShareButton } from './ShareButton';
import { summarise, type SummaryItem } from './summary';
import { useConnection } from './useConnection';

const FEED_PAGE = 100;
const FEED_SHOWN = 12;
const MOMENTUM_LAST = 24;
const SECTION_OF_TAB: Record<string, string> = { live: 'section-momentum', card: 'section-stats', watch: 'section-watch' };

export function MatchScreen() {
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ id?: string; tab?: string }>();
  // Static export: the shared [id] shell must not render the id on the first pass (CLAUDE.md rule 11).
  const matchId = hydrated && typeof params.id === 'string' ? params.id : null;
  const tab = hydrated && typeof params.tab === 'string' ? params.tab : null;
  if (!matchId) return <Loading />;
  return <MatchCentre key={matchId} matchId={matchId} tab={tab} />;
}

function Loading() {
  return (
    <View className="flex-1 bg-bg" testID="match-loading">
      <View className="bg-slab px-4 pb-8 pt-6 md:px-6">
        <Text variant="body" tone="on-slab-muted" role="status">
          {matchCopy.loading}
        </Text>
        <View className="mt-4 h-[226px] border border-slab-line md:h-[250px]" />
      </View>
    </View>
  );
}

/** Every page of the feed, newest first. */
function useWholeFeed(matchId: string, enabled: boolean) {
  const feed = useApiInfiniteQuery('matches', 'getFeed', { matchId, limit: FEED_PAGE }, { enabled });
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  const items = useMemo(() => feed.data?.pages.flatMap((p) => p.items) ?? [], [feed.data]);
  return { items, isPending: enabled && feed.isPending };
}

function MatchCentre({ matchId, tab }: { matchId: string; tab: string | null }) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const connection = useConnection();
  const query = useApiQuery('matches', 'get', { matchId });
  const match = query.data;
  // Called to court is still before the start: the scoreboard waits for the first rally (D-22).
  const started = match !== undefined && match.status !== 'scheduled' && match.status !== 'called';
  const feed = useWholeFeed(matchId, started);
  const stats = useApiQuery('matches', 'getStats', { matchId }, { enabled: started });

  // Roll down on an undo; pop the newest game chip when a game is added.
  const prev = useRef<{ count: number; games: number } | null>(null);
  const [motion, setMotion] = useState<{ direction: RollDirection; newGame: boolean }>({ direction: 'up', newGame: false });
  useEffect(() => {
    if (!match) return;
    const now = { count: match.eventCount, games: match.score.games.length };
    if (prev.current) setMotion({ direction: now.count < prev.current.count ? 'down' : 'up', newGame: now.games > prev.current.games });
    prev.current = now;
  }, [match]);

  const [stuck, setStuck] = useState(false);
  const boardBottom = useRef(0);
  const scrolledTo = useRef(false);
  useEffect(() => {
    const target = tab ? SECTION_OF_TAB[tab] : undefined;
    if (!target || scrolledTo.current || !match || feed.isPending || Platform.OS !== 'web') return;
    scrolledTo.current = true;
    const t = setTimeout(() => document.getElementById(target)?.scrollIntoView({ block: 'start' }), 50);
    return () => clearTimeout(t);
  }, [tab, match, feed.isPending]);

  if (query.isPending) return <Loading />;
  if (!match) {
    const notFound = query.error?.code === 'not_found';
    return (
      <View className="flex-1 bg-bg px-4 pt-10 md:px-6" testID={notFound ? 'match-not-found' : 'match-error'}>
        <Empty
          icon={notFound ? 'search' : 'warn'}
          message={notFound ? matchCopy.notFound : matchCopy.error}
          actionLabel={notFound ? matchCopy.notFoundAction : matchCopy.retry}
          onAction={() => (notFound ? router.navigate('/play/matches') : void query.refetch())}
        />
      </View>
    );
  }

  const names = sideNamesOf(match, '—');
  const offline = connection === 'offline';
  const live = match.status === 'live';
  const phone = width < breakpoints.lg;
  const servingSide = live && !match.score.matchOver ? match.score.server : null;

  return (
    <View className="flex-1 bg-bg" testID="match-centre">
      <ScrollView
        scrollEventThrottle={32}
        onScroll={(e) => setStuck(phone && started && e.nativeEvent.contentOffset.y > boardBottom.current)}
        contentContainerClassName="grow"
      >
        <View className="grow lg:flex-row lg:items-stretch">
          <View className="lg:w-[42%] lg:min-w-[400px] lg:max-w-[620px] lg:bg-slab">
            <View style={webStyle({ position: 'sticky', top: 0 })}>
              <Header match={match} names={names} motion={motion} onBoardBottom={(y) => (boardBottom.current = y)} />
              {live ? (
                <View nativeID="section-watch" className="px-4 md:px-6 lg:px-8 lg:pb-8">
                  <Section title={matchCopy.watch} className="lg:pt-0" hideTitleFromLg>
                    <StreamBlock match={match} names={names} offline={offline} direction={motion.direction} />
                  </Section>
                </View>
              ) : null}
            </View>
          </View>
          {started ? (
            <View className="min-w-0 flex-1 px-4 pb-16 md:px-6 lg:px-8 lg:pt-1">
              {offline ? (
                <View role="status" className="mt-5 flex-row items-center gap-2 bg-sunken px-3 py-2.5" testID="match-offline">
                  <Icon name="nowifi" size={18} tone="muted" />
                  <Text variant="body-sm" tone="muted" className="flex-1">
                    {matchCopy.offline}
                  </Text>
                </View>
              ) : null}
              <View className="xl:flex-row xl:gap-10">
                <View nativeID="section-momentum" className="min-w-0 xl:flex-1">
                  <MomentumBlock items={feed.items} names={names} words={matchWords(match.rules)} byCount={match.rules.scoring === 'rally' && match.rules.serveEvery !== undefined} firstServer={match.firstServer} />
                </View>
                <View nativeID="section-stats" className="min-w-0 xl:flex-1">
                  <Section title={matchCopy.stats} note={matchCopy.versus(names[0], names[1])} testID="match-stats">
                    {stats.data ? (
                      <View>
                        <StatCompare label={matchWords(match.rules).pointsOnServe} a={stats.data.pointsOnServe[0]} b={stats.data.pointsOnServe[1]} testID="stat-serve" />
                        <StatCompare label={matchWords(match.rules).ralliesWon} a={stats.data.ralliesWon[0]} b={stats.data.ralliesWon[1]} testID="stat-rallies" />
                        <StatCompare label={matchWords(match.rules).longestRun} a={stats.data.longestRun[0]} b={stats.data.longestRun[1]} testID="stat-run" />
                        <StatCompare label={matchWords(match.rules).sideOuts} a={stats.data.sideOuts[0]} b={stats.data.sideOuts[1]} testID="stat-sideouts" />
                      </View>
                    ) : (
                      <Text variant="body-sm" tone="muted" testID="stats-waiting">
                        {offline ? matchCopy.backOnline : stats.isError ? matchCopy.error : matchCopy.loading}
                      </Text>
                    )}
                  </Section>
                </View>
              </View>
              <Section title={matchCopy.scorecard} testID="match-scorecard">
                <ScorecardTable match={match} names={names} />
                <View className="mt-3 flex-row flex-wrap gap-x-8 gap-y-2">
                  <Fact label={matchCopy.format} value={matchFormatLine(match.rules) ?? matchCopy.formatLine(match.rules.bestOf, match.rules.target, match.rules.scoring)} testID="match-format" />
                  <Fact label={matchCopy.referee} value={match.refereeName ?? matchCopy.noReferee} testID="match-referee" />
                  {stats.data?.durationSeconds ? <Fact label={matchCopy.duration} value={matchCopy.minutes(Math.round(stats.data.durationSeconds / 60))} /> : null}
                </View>
              </Section>
              <FeedBlock match={match} items={feed.items} names={names} isPending={feed.isPending} offline={offline} />
            </View>
          ) : (
            <BeforeMatch match={match} names={names} />
          )}
        </View>
      </ScrollView>
      {started ? <StickyScore visible={stuck} names={names} points={match.score.matchOver ? match.score.gamesWon : match.score.points} serving={servingSide} call={match.score.matchOver ? matchCopy.final : match.score.call} direction={motion.direction} /> : null}
    </View>
  );
}

function Fact({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View testID={testID}>
      <Text variant="meta" tone="muted">
        {label}
      </Text>
      <Text variant="label">{value}</Text>
    </View>
  );
}

function Header({ match, names, motion, onBoardBottom }: { match: MatchView; names: readonly [string, string]; motion: { direction: RollDirection; newGame: boolean }; onBoardBottom: (y: number) => void }) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  // Phones stack the actions full width under the board; the narrow desktop slab keeps them in one row.
  const stack = !(useHydrated() && width >= breakpoints.lg);
  const { score, status } = match;
  const live = status === 'live';
  const done = status === 'completed';
  const players = match.players.map((side, i) => (side.length > 0 ? side.map((p) => p.name) : [names[i] ?? '—']));
  const flag = live ? pointFlag(score, match.rules) : { gamePoint: null, matchPoint: false };
  const result = match.result;
  const summaryLine = result ? resultSummary(result, names) : null;
  // The engine's line names walkovers, forfeits, retirements and withdrawals; a game forfeit is added here.
  const finalLine = summaryLine && result?.outcome === 'game_forfeit' ? `${summaryLine}, ${matchCopy.outcomeLabel.game_forfeit?.toLowerCase()}` : summaryLine;
  const gameLine = live && score.gameEnded ? matchCopy.gameTo(score.gameEnded.number, names[score.gameEnded.winner], Math.max(...score.gameEnded.score), Math.min(...score.gameEnded.score), unitOf(match.rules)) : null;
  const url = () => (Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}/play/match/${match.id}` : `/play/match/${match.id}`);

  return (
    <View className="bg-slab px-4 pb-6 pt-4 md:px-6 lg:px-8 lg:pt-6" testID="match-header">
      <Pressable role="link" accessibilityLabel={matchCopy.backLabel} onPress={() => router.navigate('/play/matches')} className="-ml-1 min-h-[44px] flex-row items-center gap-1 self-start pr-3" testID="match-back">
        <Icon name="back" size={18} tone="on-slab" />
        <Text variant="label-strong" tone="on-slab">
          {matchCopy.back}
        </Text>
      </Pressable>
      <View className="mb-3 mt-1 flex-row flex-wrap items-center gap-x-3 gap-y-1">
        {live ? <LiveStatus onSlab /> : <Text variant="meta-strong" tone="on-slab-muted">{done ? matchCopy.final : matchCopy.next}</Text>}
        <Text variant="meta" tone="on-slab-muted" className="text-[12.5px]">
          {matchCopy.court(match.court)}
        </Text>
        <Text variant="meta" tone="on-slab-muted" className="min-w-0 flex-shrink text-[12.5px]">
          {categoryLine(match)}
        </Text>
      </View>

      {status === 'scheduled' || status === 'called' ? (
        <Upcoming match={match} players={players} />
      ) : (
        <View onLayout={(e) => onBoardBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
          <Scoreboard
            testID="scoreboard"
            a={{ players: players[0] ?? [], short: names[0] }}
            b={{ players: players[1] ?? [], short: names[1] }}
            games={score.games.map(gameScore)}
            points={done || score.matchOver ? gameScore(score.gamesWon) : gameScore(score.points)}
            serving={live && !score.matchOver ? sideKey(score.server) : null}
            server={usesServerNumber(match.rules) ? score.serverNumber : 0}
            call={done || score.matchOver ? matchCopy.final : score.call}
            status={done ? (finalLine ?? matchCopy.final) : statusLine(match, names)}
            gamePoint={flag.gamePoint}
            matchPoint={flag.matchPoint}
            winner={result ? sideKey(result.winner) : score.winner === null ? null : sideKey(score.winner)}
            newGame={motion.newGame}
            result={gameLine}
            direction={motion.direction}
          />
          <RuleEvents match={match} names={names} />
        </View>
      )}

      <View className={cx('mt-4 gap-2.5', !stack && 'flex-row flex-wrap items-start')}>
        <FollowButton matchId={match.id} variant="slab-lead" fullWidth={stack} />
        <View className="flex-row items-start gap-2.5">
          <View className={cx('min-w-0', stack && 'flex-1')}>
            <Button label={match.tournamentName} variant="slab-line" size="sm" fullWidth={stack} accessibilityLabel={matchCopy.tournamentLabel(match.tournamentName)} onPress={() => router.push(`/play/t/${match.tournamentId}`)} testID="match-tournament" />
          </View>
          {status !== 'scheduled' && status !== 'called' ? (
          <View className={cx('min-w-0', stack && 'flex-1')}>
          <ShareButton
            variant="slab-line"
            fullWidth={stack}
            testID="match-share"
            payload={() => ({
              title: matchCopy.shareTitle(names[0], names[1]),
              text: done ? matchCopy.shareText(names[0], names[1], gamesText(score.games), match.tournamentName) : matchCopy.shareLive(names[0], names[1], score.call, match.tournamentName),
              url: url(),
              fileName: `flexon-${match.id}.png`,
              card: {
                kicker: match.tournamentName,
                lines: [names[0], 'v', names[1]],
                highlight: done ? gamesText(score.games) : `${score.points[0]}–${score.points[1]}`,
                footer: `${categoryLine(match)}. ${matchCopy.cardFooter}`,
              },
            })}
          />
          </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function Upcoming({ match, players }: { match: MatchView; players: string[][] }) {
  const time = clockOf(match.scheduledAt);
  return (
    <View testID="match-upcoming" className="border border-slab-line px-4 py-5">
      {players.map((side, i) => (
        <View key={i} className={cx('flex-row items-center gap-3 py-3', i === 1 && 'border-t border-slab-line')}>
          <View className={cx('w-1 self-stretch', i === 0 ? 'bg-side-a' : 'bg-side-b')} />
          <Text variant="body-strong" tone={match.sideNames[i] ? 'on-slab' : 'on-slab-muted'} className="text-[17px] leading-[21px]">
            {match.sideNames[i] ? side.join('\n') : matchCopy.sidesTbd}
          </Text>
        </View>
      ))}
      {match.status === 'called' ? (
        <View role="status" testID="match-called" className="mt-4 flex-row items-center gap-2.5 bg-ball px-3 py-2.5">
          <Icon name="whistle" size={20} tone="on-ball" />
          <Text variant="label-strong" tone="on-ball" className="min-w-0 flex-1">
            {matchCopy.rules.called(match.court)}
          </Text>
        </View>
      ) : null}
      <Text variant="display-md" tone="ball" className="mt-4" testID="match-starts">
        {matchCopy.startsAt(time, match.court)}
      </Text>
      {match.movedFrom ? (
        <Text variant="meta" tone="on-slab-muted" className="mt-1">
          {matchCopy.movedFrom(clockOf(match.movedFrom.scheduledAt), match.movedFrom.court)}
        </Text>
      ) : null}
      <Text variant="body-sm" tone="on-slab-muted" className="mt-3 max-w-[48ch]">
        {matchCopy.startsNote}
      </Text>
    </View>
  );
}

type Scope = 'last' | `g${number}`;

function MomentumBlock({ items, names, words, byCount, firstServer }: { items: readonly FeedItem[]; names: readonly [string, string]; words: typeof matchCopy; byCount: boolean; firstServer: 0 | 1 }) {
  const rallies = useMemo(() => [...items].reverse().filter((i) => i.event.type === 'rally' && i.state.note !== 'ignored'), [items]);
  // Where the serve passes on a count, a tall bar is a rally won by the side that served it (the server before it).
  const servedBy = useMemo(() => {
    const ordered = [...items].reverse();
    return new Map(ordered.map((it, i) => [it.event.clientId, ordered[i - 1]?.state.server ?? firstServer]));
  }, [items, firstServer]);
  const gameCount = Math.max(1, ...rallies.map(gameOfItem));
  const [scope, setScope] = useState<Scope>('last');
  // The newest bar grows in only when a rally arrived (previous value kept in state, React's pattern).
  const [count, setCount] = useState({ n: rallies.length, grew: false });
  if (count.n !== rallies.length) setCount({ n: rallies.length, grew: rallies.length > count.n });
  const grew = count.grew;

  const shown = scope === 'last' ? rallies.slice(-MOMENTUM_LAST) : rallies.filter((i) => `g${gameOfItem(i)}` === scope);
  const strip: MomentumRally[] = shown.map((i) => ({ winner: sideKey(i.event.type === 'rally' ? i.event.winner : 0), point: byCount ? i.event.type === 'rally' && servedBy.get(i.event.clientId) === i.event.winner : i.state.note === 'point' || i.state.note === 'side_out_point' }));
  const options = [{ value: 'last' as Scope, label: matchCopy.momentumLast }, ...Array.from({ length: gameCount }, (_, g) => ({ value: `g${g + 1}` as Scope, label: words.momentumGame(g + 1) }))];

  return (
    <Section title={matchCopy.momentum} noteTestID="momentum-note" note={scope === 'last' ? words.lastN(Math.min(MOMENTUM_LAST, rallies.length)) : words.wholeGame(Number(scope.slice(1)), shown.length)} testID="match-momentum">
      {options.length > 1 ? (
        <View className="mb-3 max-w-[420px]">
          <Seg options={options} value={scope} onChange={setScope} accessibilityLabel={matchCopy.momentumScope} testID="momentum-scope" />
        </View>
      ) : null}
      {strip.length > 0 ? (
        <View testID="momentum-strip">
          <MomentumStrip rallies={strip} a={names[0]} b={names[1]} animateLast={grew && scope === 'last'} legend={words === matchCopy ? undefined : words.momentumNote} />
        </View>
      ) : (
        <Text variant="body-sm" tone="muted">
          {words.feedEmpty}
        </Text>
      )}
    </Section>
  );
}

type Line = { key: string; kind: 'rally' | 'game'; call: string; text: string; outcome?: string; time: string };

function FeedBlock({ match, items, names, isPending, offline }: { match: MatchView; items: readonly FeedItem[]; names: readonly [string, string]; isPending: boolean; offline: boolean }) {
  const [all, setAll] = useState(false);
  const words = matchWords(match.rules);
  const oldestFirst = useMemo(() => [...items].reverse(), [items]);
  const summaryItems = useMemo(() => summarise(oldestFirst.map((i) => i.event), match.rules, names, { firstServer: match.firstServer }), [oldestFirst, match.rules, match.firstServer, names]);

  // Newest first: the summary lines that follow a rally sit above it.
  const lines = useMemo(() => {
    const after = new Map<number, SummaryItem[]>();
    summaryItems.forEach((s) => after.set(s.afterIndex, [...(after.get(s.afterIndex) ?? []), s]));
    const out: { line: Line; rally: number }[] = [];
    for (let i = oldestFirst.length - 1; i >= 0; i -= 1) {
      const item = oldestFirst[i];
      if (!item) continue;
      const time = clockOf(item.event.at);
      (after.get(i) ?? []).slice().reverse().forEach((s) =>
        out.push({ rally: oldestFirst.length - 1 - i, line: { key: `${item.event.clientId}-${s.kind}`, kind: 'game', call: s.kind === 'match' ? matchCopy.final : summaryCall(s), text: s.text, time } }),
      );
      const before = oldestFirst[i - 1]?.state.points ?? ([0, 0] as const);
      out.push({ rally: oldestFirst.length - 1 - i, line: feedLine(item, before, names, time, words) });
    }
    return out;
  }, [oldestFirst, summaryItems, names, words]);

  // A row is new when it arrives after the first paint (previous keys kept in state, React's pattern).
  const keys = lines.map((l) => l.line.key).join('|');
  const [track, setTrack] = useState<{ keys: string; known: ReadonlySet<string> | null; fresh: ReadonlySet<string> }>({ keys: '', known: null, fresh: new Set() });
  if (!isPending && track.keys !== keys) {
    const next = new Set(lines.map((l) => l.line.key));
    const known = track.known;
    setTrack({ keys, known: next, fresh: known ? new Set([...next].filter((k) => !known.has(k))) : new Set() });
  }
  const fresh = track.fresh;

  const shown = all ? lines : lines.filter((l) => l.rally < FEED_SHOWN);
  const rallyCount = oldestFirst.length;

  return (
    <Section title={words.feed} note={matchCopy.newestFirst} testID="match-feed">
      {isPending ? (
        <Text variant="body-sm" tone="muted" role="status" testID="feed-waiting">
          {offline ? matchCopy.backOnline : matchCopy.loading}
        </Text>
      ) : lines.length === 0 ? (
        <Text variant="body-sm" tone="muted">
          {words.feedEmpty}
        </Text>
      ) : (
        <View testID="feed-rows" className="border-t border-line">
          {shown.map(({ line }) => (
            <RallyFeedRow key={line.key} testID={line.kind === 'game' ? 'feed-summary' : 'feed-rally'} call={line.call} text={line.text} outcome={line.outcome} time={line.time} kind={line.kind} isNew={fresh.has(line.key)} />
          ))}
        </View>
      )}
      {rallyCount > FEED_SHOWN ? (
        <View className="mt-3 self-start">
          <Button label={all ? matchCopy.showFewer : words.showAll(rallyCount)} variant="ghost" size="sm" onPress={() => setAll((v) => !v)} testID="feed-show-all" />
        </View>
      ) : null}
    </Section>
  );
}

/** One feed row for one event of the log: rallies, time-outs with their kind, penalties with the point change. */
function feedLine(item: FeedItem, before: readonly [number, number], names: readonly [string, string], time: string, words: typeof matchCopy = matchCopy): Line {
  const { event, state } = item;
  const base = { key: event.clientId, kind: 'rally' as const, call: state.call, time };
  switch (event.type) {
    case 'rally':
      return { ...base, text: words.rallyTo(names[event.winner]), outcome: state.note ? (matchCopy.outcome as Record<string, string>)[state.note] : undefined };
    case 'timeout': {
      const kind = matchCopy.rules.timeoutKind[event.kind ?? 'standard'] ?? matchCopy.timeoutBy(names[event.side]);
      return { ...base, text: matchCopy.timeoutOf(kind, names[event.side]), outcome: state.note === 'timeout_refused' ? matchCopy.outcome.timeout_refused : undefined };
    }
    case 'penalty': {
      const applied = state.penalties[state.penalties.length - 1]?.applied ?? event.level;
      const label = matchCopy.rules.penalty[applied] ?? matchCopy.otherEvent.penalty ?? '';
      const [a, b] = state.points;
      const changed = a !== before[0] || b !== before[1];
      const gainer = a > before[0] ? 0 : b > before[1] ? 1 : null;
      return {
        ...base,
        text: matchCopy.penaltyBy(label, names[event.side], event.reason),
        outcome: changed ? (gainer === null ? matchCopy.rules.scoreChange(a, b) : matchCopy.rules.pointChange(names[gainer], a, b)) : undefined,
      };
    }
    case 'retirement':
      return { ...base, text: matchCopy.retiredBy(names[event.side]) };
    case 'game_forfeit':
      return { ...base, text: matchCopy.forfeitBy('game', names[event.side]) };
    case 'match_forfeit':
      return { ...base, text: matchCopy.forfeitBy('match', names[event.side]) };
    default:
      return { ...base, text: matchCopy.otherEvent[event.type] ?? matchCopy.refereeEntry };
  }
}

/** The score a summary line shows in the call column, its side's points first. */
function summaryCall(s: SummaryItem): string {
  if (s.kind === 'match') return matchCopy.final;
  const side = s.kind === 'game' ? s.winner : s.side;
  return `${s.score[side]}–${s.score[side === 0 ? 1 : 0]}`;
}
