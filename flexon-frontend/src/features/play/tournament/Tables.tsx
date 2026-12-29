import { useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { bestPlacedLabel, cupName, groupName, playoffTitle, pointsLine, sourceLabel as leagueSource, zoneLegend } from '@/copy/league';
import { play } from '@/copy/play';
import { formatWhen, groupLabel, roundTitle } from '@/lib/format';
import { Bracket, SectionHead, StandingsTable, TextLink, type BracketEntry, type BracketRound } from '@/ui';

import { matchHref, middayOf, venueToday } from '../shared/format';
import type { BracketMatchView, MatchView, TieView, TournamentView } from '../shared/types';
import { ErrorState, Skeleton } from '../shared/ui';
import { CategoryPicker, Message, Note, TournamentRefetch } from './shared';

/** Standings and Bracket need one category: the chosen one, or the first with a draw. */
export function tableCategory(t: TournamentView, chosen: string): string | null {
  const withDraw = t.categories.filter((c) => c.hasDraw);
  if (withDraw.some((c) => c.id === chosen)) return chosen;
  return t.categories.find((c) => c.id === chosen)?.id ?? withDraw[0]?.id ?? t.categories[0]?.id ?? null;
}

function LeagueTable({ t }: { t: TournamentView }) {
  const q = useApiQuery('teams', 'getTable', { tournamentId: t.id });
  if (q.isPending) return <Skeleton rows={4} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  type Row = (typeof q.data.rows)[number];
  const toRows = (rows: readonly Row[]) =>
    rows.map((r) => ({ rank: r.rank, team: r.team.name, played: r.played, won: r.won, lost: r.lost, pointDiff: r.pointDiff, points: r.tablePoints, qualifies: r.qualifies }));
  const groups = q.data.groups ?? [];
  const zones = (q.data.zones ?? []).filter((z) => z.cup !== 'main');
  const perGroup = groups[0]?.rows.filter((r) => r.qualifies).length ?? 0;
  const tail = zones.length
    ? `${zones.map((z) => zoneLegend[z.cup](z.from, z.to)).join('. ')}.`
    : groups.length > 0
      ? perGroup > 0 ? play.tournament.leagueGroupTop(perGroup) : ''
      : q.data.playoffTeamCount > 0 ? play.tournament.leagueTop(q.data.playoffTeamCount) : '';
  const note = `${pointsLine(q.data.points, q.data.pointsPerWin)} ${tail}`.trim();
  return (
    <View testID="league-table">
      {groups.length > 0 ? (
        <View className="lg:flex-row lg:flex-wrap lg:gap-x-8">
          {groups.map((g) => (
            <View key={g.group} testID={`league-group-${g.group}`} className="mb-6 lg:w-[47%]">
              <SectionHead title={groupName(g.group)} level={3} />
              <StandingsTable title={groupName(g.group)} rows={toRows(g.rows)} />
            </View>
          ))}
        </View>
      ) : (
        <StandingsTable title={play.tournament.leagueTable} rows={toRows(q.data.rows)} />
      )}
      <Note testID="league-note">{note}</Note>
      {(q.data.secondGroups ?? []).length > 0 ? (
        <View testID="league-second-groups" className="mt-8 lg:flex-row lg:flex-wrap lg:gap-x-8">
          {(q.data.secondGroups ?? []).map((g) => {
            const title = play.tournament.secondGroup(g.cup === 'main' ? '' : cupName[g.cup], groupName(g.group));
            return (
              <View key={`${g.cup}-${g.group}`} className="mb-6 lg:w-[47%]">
                <SectionHead title={title} level={3} />
                <StandingsTable title={title} rows={toRows(g.rows)} />
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** PLAY-012: a table for each group with played, won, lost, games, points and table points; qualifiers marked. */
export function Standings({ t, category, onCategory }: { t: TournamentView; category: string; onCategory: (id: string) => void }) {
  const router = useRouter();
  const categoryId = tableCategory(t, category);
  const hasDraw = t.categories.find((c) => c.id === categoryId)?.hasDraw ?? false;
  const q = useApiQuery('draw', 'getStandings', { categoryId: categoryId ?? '' }, { enabled: t.type !== 'league' && categoryId !== null && hasDraw });
  const refetch = q.refetch;
  const onChange = useCallback(() => void refetch(), [refetch]);

  if (t.type === 'league') {
    return (
      <View testID="tab-standings">
        <LeagueTable t={t} />
      </View>
    );
  }
  return (
    <View testID="tab-standings">
      <CategoryPicker categories={t.categories} value={categoryId ?? ''} onChange={onCategory} allowAll={false} />
      {!hasDraw ? (
        <Message text={play.tournament.noDraw} />
      ) : q.isPending ? (
        <Skeleton rows={4} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={onChange} />
      ) : (
        <>
          <View className="lg:flex-row lg:flex-wrap lg:gap-x-8">
            {q.data.groups.map((g) => (
              <View key={g.group} testID={`standings-group-${g.group}`} className="mb-6 lg:w-[47%]">
                <SectionHead title={groupLabel(g.group)} level={3} />
                <StandingsTable
                  title={groupLabel(g.group)}
                  rows={g.rows.map((r) => ({
                    rank: r.rank,
                    team: r.name,
                    played: r.played,
                    won: r.won,
                    lost: r.lost,
                    pointDiff: r.pointDiff,
                    points: r.tablePoints,
                    qualifies: r.qualifies,
                  }))}
                />
              </View>
            ))}
          </View>
          <Note testID="tiebreak-note">{play.tournament.standingsNote(q.data.pointsPerWin, q.data.qualifiersPerGroup)}</Note>
          <View className="mt-2 flex-row">
            <TextLink label={play.tournament.guideLinkStandings} onPress={() => router.push('/play/rules?section=flexon' as Href)} />
          </View>
        </>
      )}
      <TournamentRefetch tournamentId={t.id} onChange={onChange} />
    </View>
  );
}

const shortRound = (id: string, total: number) => {
  const m = /^r(\d+)m(\d+)$/.exec(id);
  if (!m) return id;
  const round = Number(m[1]);
  const title = roundTitle(round, total).replace(/s$/, '');
  return round === total ? title : `${title.toLowerCase()} ${m[2]}`;
};

/** Who fills a slot that is not decided yet: "Winner of quarter-final 1", "Group A, winner". */
function sourceLabel(source: BracketMatchView['slots'][number]['source'], total: number): string {
  switch (source.type) {
    case 'winner':
      return play.tournament.winnerOf(shortRound(source.matchId, total));
    case 'loser':
      return play.tournament.loserOf(shortRound(source.matchId, total));
    case 'group':
      return play.tournament.groupPlace(groupLabel(source.group), source.position);
    case 'best':
      return bestPlacedLabel(source.position, source.rank);
    case 'seed':
      return play.tournament.seed(source.seed);
  }
}

function side(m: BracketMatchView, s: 0 | 1, total: number, live: MatchView | undefined): BracketEntry {
  const name = m.names[s] ?? sourceLabel(m.slots[s].source, total);
  if (live) {
    const games = [...live.score.games.map((g) => g[s]), live.score.points[s]];
    return { name, score: games.join(' ') };
  }
  const score = m.games.length > 0 ? m.games.map((g) => g[s]).join(' ') : undefined;
  return { name, score, won: m.winner === s };
}

/** A round's heading from its ties: "Final" for one tie, else its kinds ("Qualifier, Eliminator"). */
function planRoundName(ties: readonly TieView[]): string {
  const titles = ties.map((x) => playoffTitle(x.bracketMatchId, x.stage));
  if (titles.length === 1) return titles[0] ?? '';
  return [...new Set(titles.map((x) => x.replace(/ \d+$/, '')))].join(', ');
}

/** Production: a league's playoffs as planned (Gold and Silver cups, group knockouts, page playoffs), from its ties. */
function planRounds(ties: readonly TieView[], now: string): { cup: TieView['cup']; rounds: BracketRound[] }[] {
  const cups = [...new Set(ties.map((x) => x.cup ?? 'main'))];
  return cups.map((cup) => {
    const mine = ties.filter((x) => (x.cup ?? 'main') === cup);
    const roundNos = [...new Set(mine.map((x) => x.round))].sort((a, b) => a - b);
    return {
      cup,
      rounds: roundNos.map((no) => {
        const inRound = mine.filter((x) => x.round === no).sort((a, b) => (a.bracketMatchId ?? '').localeCompare(b.bracketMatchId ?? '', 'en', { numeric: true }));
        return {
          name: planRoundName(inRound),
          matches: inRound.map((x) => {
            const entry = (s: 0 | 1): BracketEntry => {
              const team = s === 0 ? x.teamA : x.teamB;
              const source = x.sources?.[s];
              return {
                name: team?.name ?? (source ? leagueSource(source) : '?'),
                score: x.result ? String(x.result.matchesWon[s]) : undefined,
                won: x.result?.winner === s,
              };
            };
            const when = x.status === 'scheduled' ? formatWhen(x.startsAt, now, { court: x.court }) : null;
            return { id: x.id, a: entry(0), b: entry(1), live: x.status === 'live', when: `${playoffTitle(x.bracketMatchId, x.stage)}: ${play.tournament.tieMatches(x.matchIds.length, when)}` };
          }),
        };
      }),
    };
  });
}

/** PLAY-013: the knockout of a category, live boxes marked with their score, later rounds to the side. */
export function BracketTab({ t, category, onCategory }: { t: TournamentView; category: string; onCategory: (id: string) => void }) {
  const router = useRouter();
  const categoryId = tableCategory(t, category);
  const hasDraw = t.categories.find((c) => c.id === categoryId)?.hasDraw ?? false;
  const q = useApiQuery('draw', 'getBracket', { categoryId: categoryId ?? '' }, { enabled: categoryId !== null && hasDraw });
  const live = useApiQuery('matches', 'list', { tournamentId: t.id, status: 'live', limit: 20 });
  // ORG-054: a league's playoff boxes are ties; each names its matches and the matches won.
  const isLeague = t.type === 'league';
  const ties = useApiQuery('teams', 'listTies', { tournamentId: t.id, limit: 100 }, { enabled: isLeague && hasDraw });
  const refetch = q.refetch;
  const refetchLive = live.refetch;
  const refetchTies = ties.refetch;
  const onChange = useCallback(() => {
    void refetch();
    void refetchLive();
    if (isLeague) void refetchTies();
  }, [refetch, refetchLive, refetchTies, isLeague]);
  const now = middayOf(venueToday(t) ?? t.startsOn);

  // The second group stage is shown as tables (Standings); the bracket is its knockout.
  const planTies = (ties.data?.items ?? []).filter((x) => x.sources && x.stage !== 'second_group');
  const firstMatchOf = new Map(planTies.map((x) => [x.id as string, x.matchIds[0] ?? null]));

  let body;
  if (!hasDraw) body = <Message text={play.tournament.bracketNotYet} />;
  else if (planTies.length > 0)
    body = (
      <View>
        {planRounds(planTies, now).map(({ cup, rounds }) => (
          <View key={cup ?? 'main'} testID={`bracket-${cup ?? 'main'}`} className="mb-6">
            <SectionHead title={cupName[cup ?? 'main']} level={3} />
            <Bracket
              testID={`bracket-cup-${cup ?? 'main'}`}
              rounds={rounds}
              onPressMatch={(id) => {
                const matchId = firstMatchOf.get(id);
                if (matchId) router.push(matchHref(matchId));
              }}
            />
          </View>
        ))}
      </View>
    );
  else if (q.isPending) body = <Skeleton rows={3} />;
  else if (q.isError) body = <ErrorState error={q.error} onRetry={onChange} />;
  else if (q.data.rounds.length === 0) body = <Message testID="no-knockout" text={isLeague ? play.tournament.playoffsLater : play.tournament.noKnockout} />;
  else {
    const total = q.data.rounds.length;
    const liveById = new Map((live.data?.items ?? []).map((m) => [m.id as string, m]));
    const tieById = new Map((ties.data?.items ?? []).map((x) => [x.id as string, x]));
    const rounds: BracketRound[] = q.data.rounds.map((round, r) => ({
      name: roundTitle(r + 1, total),
      matches: round.map((m) => {
        const tie = m.tieId ? tieById.get(m.tieId) : undefined;
        if (tie) {
          const entry = (s: 0 | 1): BracketEntry => ({ name: m.names[s] ?? sourceLabel(m.slots[s].source, total), score: tie.result ? String(tie.result.matchesWon[s]) : undefined, won: tie.result?.winner === s });
          const when = tie.status === 'scheduled' ? formatWhen(tie.startsAt, now, { court: tie.court }) : null;
          return { id: m.id, a: entry(0), b: entry(1), live: tie.status === 'live', when: play.tournament.tieMatches(tie.matchIds.length, when) };
        }
        const playing = m.matchId ? liveById.get(m.matchId) : undefined;
        return {
          id: m.id,
          a: side(m, 0, total, playing),
          b: side(m, 1, total, playing),
          live: m.status === 'live',
          when: m.status === 'scheduled' && m.scheduledAt ? formatWhen(m.scheduledAt, now, m.court ? { court: m.court } : {}) : undefined,
        };
      }),
    }));
    // A tie opens its first match; the match view lists the rest of the tie.
    // The third-place match sits beside the final; a consolation bracket below, with its own rounds.
    const single = (m: BracketMatchView) => ({
      id: m.id,
      a: side(m, 0, total, m.matchId ? liveById.get(m.matchId) : undefined),
      b: side(m, 1, total, m.matchId ? liveById.get(m.matchId) : undefined),
      live: m.status === 'live',
      when: m.status === 'scheduled' && m.scheduledAt ? formatWhen(m.scheduledAt, now, m.court ? { court: m.court } : {}) : undefined,
    });
    if (q.data.thirdPlace && !isLeague) rounds.push({ name: play.tournament.thirdPlaceRound, matches: [single(q.data.thirdPlace)] });
    const consolation: BracketRound[] = q.data.consolation.map((round, r, every) => ({ name: play.tournament.consolationRound(r + 1, r === every.length - 1), matches: round.filter((m) => !m.slots.some((s) => s.bye)).map(single) })).filter((r) => r.matches.length > 0);
    const matchIdOf = new Map([...q.data.rounds.flat(), ...(q.data.thirdPlace ? [q.data.thirdPlace] : []), ...q.data.consolation.flat()].map((m) => [m.id, m.matchId ?? (m.tieId ? (tieById.get(m.tieId)?.matchIds[0] ?? null) : null)]));
    const open = (id: string) => {
      const matchId = matchIdOf.get(id);
      if (matchId) router.push(matchHref(matchId));
    };
    body = (
      <View>
        <Bracket testID="bracket" rounds={rounds} onPressMatch={open} />
        {consolation.length > 0 ? (
          <View className="mt-8" testID="bracket-consolation">
            <SectionHead title={play.tournament.consolationTitle} level={3} />
            <Bracket testID="bracket-consolation-rounds" rounds={consolation} onPressMatch={open} />
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View testID="tab-bracket">
      <CategoryPicker categories={t.categories} value={categoryId ?? ''} onChange={onCategory} allowAll={false} />
      {body}
      <TournamentRefetch tournamentId={t.id} onChange={onChange} />
    </View>
  );
}
