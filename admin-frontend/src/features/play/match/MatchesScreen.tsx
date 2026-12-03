/**
 * Matches (PLAY-016, NEW-010): Live with its count, Upcoming and Results; grouped by tournament and, for
 * live and upcoming, by court; the matches you follow pinned first. The segment is in the URL (`?show=`).
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useApiQuery, useFollows } from '@/api/hooks';
import { matchCopy, matchesCopy } from '@/copy/play-match';
import type { MatchView, TournamentView } from '@/contract';
import {
  Button,
  Empty,
  MatchRow,
  Screen,
  Seg,
  Text,
  cx,
  useHydrated,
  type ScoreLinesProps,
} from '@/ui';

import { formatDate } from '@/lib/format';

import { categoryLine, clockOf, gameScore, sideKey, sideNamesOf } from './model';

type Show = 'live' | 'upcoming' | 'results';
const STATUS = { live: 'live', upcoming: 'scheduled', results: 'completed' } as const;
const isShow = (v: unknown): v is Show => v === 'live' || v === 'upcoming' || v === 'results';

/** What a match row draws: live score, final games or the start time. */
export function rowProps(m: MatchView): Omit<ScoreLinesProps, 'size'> {
  const [a, b] = sideNamesOf(m, matchesCopy.tbd);
  if (m.status === 'live')
    return {
      a,
      b,
      state: 'live',
      games: m.score.games.map(gameScore),
      points: gameScore(m.score.points),
      serving: m.score.matchOver ? null : sideKey(m.score.server),
    };
  if (m.status === 'completed')
    return {
      a,
      b,
      state: 'final',
      games: (m.result?.games ?? m.score.games).map(gameScore),
      points: gameScore(m.result?.gamesWon ?? m.score.gamesWon),
      winner: m.result ? sideKey(m.result.winner) : null,
    };
  return { a, b, state: 'next', nextTime: clockOf(m.scheduledAt) };
}

/** A result that was not played out says how it was decided, before the category (which may be cut short). */
function outcomeFirst(m: MatchView, category: string): string {
  const outcome = m.result?.outcome ?? (m.result?.walkover ? 'walkover' : 'played');
  const label = matchCopy.outcomeLabel[outcome];
  return label ? `${label}. ${category}` : category;
}

export function MatchesScreen() {
  const hydrated = useHydrated();
  const router = useRouter();
  const params = useLocalSearchParams<{ show?: string }>();
  // The static page has no query string: read it after hydration (CLAUDE.md rule 11).
  const show: Show = hydrated && isShow(params.show) ? params.show : 'live';
  const tournaments = useApiQuery('tournaments', 'list', { limit: 50 });
  const { follows } = useFollows();
  const [liveCounts, setLiveCounts] = useState<Record<string, number>>({});
  const [groupCounts, setGroupCounts] = useState<Record<string, { n: number; order: number }>>({});
  const onLive = useCallback(
    (id: string, n: number) => setLiveCounts((c) => (c[id] === n ? c : { ...c, [id]: n })),
    [],
  );
  const onGroup = useCallback(
    (id: string, n: number, order: number) =>
      setGroupCounts((c) =>
        c[id]?.n === n && c[id]?.order === order ? c : { ...c, [id]: { n, order } },
      ),
    [],
  );

  const list = tournaments.data?.items ?? [];
  const liveTotal = list.reduce((sum, t) => sum + (liveCounts[t.id] ?? 0), 0);
  const followed = follows.matchIds;
  const followedSet = useMemo(() => new Set<string>(followed), [followed]);
  const shownTotal = list.reduce((sum, t) => sum + (groupCounts[`${show}:${t.id}`]?.n ?? 0), 0);
  // Tournaments in the order of their matches: soonest first for live and upcoming, latest result first.
  const ordered = [...list].sort(
    (x, y) =>
      (groupCounts[`${show}:${x.id}`]?.order ?? Infinity) -
      (groupCounts[`${show}:${y.id}`]?.order ?? Infinity),
  );
  const allCounted = list.every((t) => groupCounts[`${show}:${t.id}`] !== undefined);

  const choose = (next: Show) => router.setParams({ show: next });

  return (
    <Screen testID="matches-screen" className="pb-16 pt-6">
      <Text variant="title" heading={1}>
        {matchesCopy.title}
      </Text>
      <View className="mt-4 max-w-[460px]">
        <Seg<Show>
          options={[
            {
              value: 'live',
              label: `${matchesCopy.live} ${liveTotal}`,
              accessibilityLabel: matchesCopy.liveCount(liveTotal),
            },
            { value: 'upcoming', label: matchesCopy.upcoming },
            { value: 'results', label: matchesCopy.results },
          ]}
          value={show}
          onChange={choose}
          accessibilityLabel={matchesCopy.segLabel}
          testID="matches-seg"
        />
      </View>
      {/* Live counts for every tournament, whatever is shown (the count is on the Live segment). */}
      {list.map((t) => (
        <LiveCounter key={t.id} tournamentId={t.id} onCount={onLive} />
      ))}

      {followed.length > 0 ? (
        <View testID="group-following" className="mt-7">
          <Text variant="section" heading={2}>
            {matchesCopy.following}
          </Text>
          <Columns>
            {followed.map((id) => (
              <Cell key={id}>
                <FollowedRow matchId={id} />
              </Cell>
            ))}
          </Columns>
        </View>
      ) : null}

      {tournaments.isPending ? (
        <Text variant="body" tone="muted" role="status" className="mt-8">
          {matchesCopy.loading}
        </Text>
      ) : tournaments.isError ? (
        <View className="mt-8">
          <Empty
            icon="warn"
            message={matchesCopy.error}
            actionLabel={matchesCopy.retry}
            onAction={() => void tournaments.refetch()}
          />
        </View>
      ) : (
        <>
          {ordered.map((t) => (
            <TournamentGroup
              key={`${show}:${t.id}`}
              tournament={t}
              show={show}
              hide={followedSet}
              onCount={onGroup}
            />
          ))}
          {allCounted && shownTotal === 0 ? (
            <View className="mt-8" testID={`matches-empty-${show}`}>
              <Empty
                icon={show === 'live' ? 'today' : show === 'upcoming' ? 'cal' : 'cup'}
                message={
                  show === 'live'
                    ? matchesCopy.emptyLive
                    : show === 'upcoming'
                      ? matchesCopy.emptyUpcoming
                      : matchesCopy.emptyResults
                }
                actionLabel={show === 'live' ? matchesCopy.showUpcoming : undefined}
                onAction={show === 'live' ? () => choose('upcoming') : undefined}
              />
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

function LiveCounter({
  tournamentId,
  onCount,
}: {
  tournamentId: string;
  onCount: (id: string, n: number) => void;
}) {
  const live = useApiQuery('matches', 'list', { tournamentId, status: 'live', limit: 100 });
  const n = live.data?.items.length;
  useEffect(() => {
    if (n !== undefined) onCount(tournamentId, n);
  }, [n, tournamentId, onCount]);
  return null;
}

function FollowedRow({ matchId }: { matchId: string }) {
  const router = useRouter();
  const match = useApiQuery('matches', 'get', { matchId });
  if (!match.data) return null;
  const m = match.data;
  return (
    <MatchRow
      testID={`match-row-${m.id}`}
      court={m.court}
      category={`${m.tournamentName}. ${categoryLine(m)}`}
      onPress={() => router.push(`/play/match/${m.id}`)}
      size="row"
      {...rowProps(m)}
    />
  );
}

function TournamentGroup({
  tournament,
  show,
  hide,
  onCount,
}: {
  tournament: TournamentView;
  show: Show;
  hide: ReadonlySet<string>;
  onCount: (key: string, n: number, order: number) => void;
}) {
  const router = useRouter();
  const query = useApiQuery('matches', 'list', {
    tournamentId: tournament.id,
    status: STATUS[show],
    limit: 100,
    // Results come newest first from the API, so the first page is the latest day.
    ...(show === 'results' ? { sort: 'newest' as const } : {}),
  });
  const [more, setMore] = useState(false);
  const matches = useMemo(() => {
    const items = (query.data?.items ?? []).filter((m) => !hide.has(m.id));
    return show === 'results'
      ? [...items].sort(
          (x, y) =>
            Date.parse(y.completedAt ?? y.scheduledAt) - Date.parse(x.completedAt ?? x.scheduledAt),
        )
      : [...items].sort((x, y) => Date.parse(x.scheduledAt) - Date.parse(y.scheduledAt));
  }, [query.data, hide, show]);
  const key = `${show}:${tournament.id}`;
  const head = matches[0];
  const order = head
    ? show === 'results'
      ? -Date.parse(head.completedAt ?? head.scheduledAt)
      : Date.parse(head.scheduledAt)
    : Infinity;
  useEffect(() => {
    if (query.data) onCount(key, matches.length, order);
  }, [query.data, matches.length, key, onCount, order]);

  if (matches.length === 0) return null;
  const open = (m: MatchView) => router.push(`/play/match/${m.id}`);
  // Upcoming matches on a later day than the first one say the day too.
  const firstDay = head ? formatDate(head.scheduledAt) : '';
  const row = (m: MatchView) => {
    const props = rowProps(m);
    const later = show === 'upcoming' && formatDate(m.scheduledAt) !== firstDay;
    return (
      <MatchRow
        key={m.id}
        testID={`match-row-${m.id}`}
        court={m.court}
        category={outcomeFirst(m, categoryLine(m))}
        onPress={() => open(m)}
        size="row"
        {...props}
        nextTime={later ? `${formatDate(m.scheduledAt)}, ${props.nextTime ?? ''}` : props.nextTime}
      />
    );
  };

  let body;
  if (show === 'results') {
    // The latest day of results; earlier days wait behind "Show more".
    const lastDay = head ? formatDate(head.completedAt ?? head.scheduledAt) : '';
    const shown = more ? matches : matches.filter((m) => formatDate(m.completedAt ?? m.scheduledAt) === lastDay);
    body = (
      <>
        <Columns>
          {shown.map((m) => (
            <Cell key={m.id}>{row(m)}</Cell>
          ))}
        </Columns>
        {shown.length < matches.length ? (
          <View className="mt-3 self-start">
            <Button
              label={matchesCopy.showMore(matches.length - shown.length)}
              variant="ghost"
              size="sm"
              onPress={() => setMore(true)}
              testID={`results-more-${tournament.id}`}
            />
          </View>
        ) : null}
      </>
    );
  } else {
    // Upcoming shows the first day; later days wait behind "Show more".
    const capped = show === 'upcoming' && !more ? matches.filter((m) => formatDate(m.scheduledAt) === firstDay) : matches;
    const courts = [...new Set(capped.map((m) => m.court))].sort((x, y) => x - y);
    body = (
      <>
        <Columns>
          {courts.map((court) => (
            <View
              key={court}
              testID={`group-${tournament.id}-court-${court}`}
              className="pt-4 md:w-1/2 md:px-4 xl:w-1/3"
            >
              <Text variant="overline" tone="muted" className="pb-1">
                {matchesCopy.court(court)}
              </Text>
              {capped.filter((m) => m.court === court).map(row)}
            </View>
          ))}
        </Columns>
        {capped.length < matches.length ? (
          <View className="mt-3 self-start">
            <Button
              label={matchesCopy.showMore(matches.length - capped.length)}
              variant="ghost"
              size="sm"
              onPress={() => setMore(true)}
              testID={`upcoming-more-${tournament.id}`}
            />
          </View>
        ) : null}
      </>
    );
  }

  return (
    <View testID={`group-${tournament.id}`} className="mt-8">
      <View className={cx('flex-row items-end justify-between gap-3 border-b-2 border-text pb-2')}>
        <Text variant="section" heading={2} className="min-w-0 flex-shrink">
          {tournament.name}
        </Text>
        <Text variant="meta" tone="muted" className="pb-1">
          {show === 'live' ? matchesCopy.liveIn(matches.length) : matchesCopy.count(matches.length)}
        </Text>
      </View>
      {body}
    </View>
  );
}

/** Phone: one column. md: two. xl: three. */
function Columns({ children }: { children: ReactNode }) {
  return <View className="md:-mx-4 md:flex-row md:flex-wrap">{children}</View>;
}
function Cell({ children }: { children: ReactNode }) {
  return <View className="md:w-1/2 md:px-4 xl:w-1/3">{children}</View>;
}
