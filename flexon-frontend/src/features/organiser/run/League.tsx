/**
 * A league's draw and schedule (ORG-044, ORG-054): Generate ties, the ties by round with their matches and
 * results (from confirmed matches only), the league table with the official tie-break order, and the playoffs
 * made from the top four.
 */
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useApiInfiniteQuery, useApiMutation, useApiQuery } from '@/api/hooks';
import { cupName, groupName, leagueUi, planNote, playoffTitle, pointsLine, sourceLabel, zoneLegend } from '@/copy/league';
import { owner } from '@/copy/owner';
import { run } from '@/copy/organiser-run';
import { formatDate, formatTime } from '@/lib/format';
import { Button, Empty, PressScale, Tag, Text, cx } from '@/ui';

import { MoveTieSheet } from './ScheduleMove';
import { Failed, Loading, Note, TabHead, reasonOf, roundText, useAll, useNotice, type LeagueTable, type MatchView, type TieView, type TournamentView } from './shared';

const stageTitle = (tie: TieView) =>
  tie.stage === 'round_robin'
    ? run.league.round(tie.round)
    : tie.sources
      ? `${tie.cup && tie.cup !== 'main' ? `${cupName[tie.cup]}: ` : ''}${playoffTitle(tie.bracketMatchId, tie.stage)}`
      : tie.stage === 'semi_final'
        ? run.league.semi
        : tie.stage === 'final'
          ? run.league.final
          : playoffTitle(tie.bracketMatchId, tie.stage);
/** A side of a tie: the team, or who will fill it ("Winner of Qualifier 1"). */
const sideName = (tie: TieView, side: 0 | 1) => (side === 0 ? tie.teamA : tie.teamB)?.name ?? (tie.sources ? sourceLabel(tie.sources[side]) : run.league.tbd);

function useTies(tournamentId: string) {
  const q = useApiInfiniteQuery('teams', 'listTies', { tournamentId, limit: 100 });
  return { q, ties: useAll(q) };
}

type Rows = LeagueTable['rows'];
const ZONE_BORDER = { main: 'border-l-ok', gold: 'border-l-ok', silver: 'border-l-line' } as const;

function Table({ table, rows = table.rows, testID = 'league-table' }: { table: LeagueTable; rows?: Rows; testID?: string }) {
  const c = run.league.cols;
  const cols = [c.p, c.w, c.d, c.l, c.md, c.pts];
  const zones = table.zones ?? [];
  const zoneOf = (rank: number) => zones.find((z) => rank >= z.from && rank <= z.to);
  // Phones: the name is the point of the row, so P and D give way and the name may wrap to two lines.
  const phoneHidden = (i: number) => (i === 0 || i === 2 ? 'hidden md:block' : '');
  return (
    <View role="table" accessibilityLabel={run.league.table} testID={testID} className="border-t border-line">
      <View role="row" className="h-9 flex-row items-center border-b border-line pl-3">
        <Text role="columnheader" variant="meta" tone="muted" className="w-6">
          #
        </Text>
        <Text role="columnheader" variant="meta" tone="muted" className="flex-1">
          {run.teams.title}
        </Text>
        {cols.map((label, i) => (
          <Text key={label} role="columnheader" variant="meta-strong" tone="muted" accessibilityLabel={i === 4 ? run.league.diffName : undefined} className={cx('w-9 text-right md:w-12', phoneHidden(i))}>
            {label}
          </Text>
        ))}
      </View>
      {rows.map((row) => (
        <View
          key={row.id}
          role="row"
          testID={`league-row-${row.id}`}
          className={cx('min-h-touch flex-row items-center border-b border-line-soft border-l-4 pl-2', row.qualifies ? ZONE_BORDER[(rows === table.rows ? zoneOf(row.rank)?.cup : undefined) ?? 'main'] : 'border-l-transparent')}
        >
          <Text role="cell" variant="figure-xs" className="w-6">
            {row.removed ? '–' : String(row.rank)}
          </Text>
          <Text role="cell" variant="body-strong" numberOfLines={2} tone={row.removed ? 'muted' : 'default'} className="flex-1 py-1 pr-1 text-[14px]">
            {row.team.name}
            {row.removed ? `, ${run.league.removed}` : ''}
          </Text>
          {[row.played, row.won, row.drawn, row.lost, row.pointDiff > 0 ? `+${row.pointDiff}` : row.pointDiff, row.tablePoints].map((v, i) => (
            <Text key={i} role="cell" variant={i === 5 ? 'label-strong' : 'body-sm'} numeric className={cx('w-9 text-right md:w-12', phoneHidden(i))}>
              {String(v)}
            </Text>
          ))}
        </View>
      ))}
      <View className="flex-row flex-wrap items-center gap-x-4 gap-y-1 pt-2" testID="league-legend">
        {rows === table.rows && zones.some((z) => z.cup !== 'main')
          ? zones.map((z) => (
              <View key={z.cup} className="flex-row items-center gap-1.5">
                <View aria-hidden className={cx('h-3 w-1', z.cup === 'silver' ? 'bg-line' : 'bg-ok')} />
                <Text variant="meta" tone="muted">
                  {zoneLegend[z.cup](z.from, z.to)}
                </Text>
              </View>
            ))
          : rows.some((row) => row.qualifies) ? (
              <View className="flex-row items-center gap-1.5">
                <View aria-hidden className="h-3 w-1 bg-ok" />
                <Text variant="meta" tone="muted">
                  {run.league.legendPlayoffs}
                </Text>
              </View>
            ) : null}
        <Text variant="meta" tone="muted">
          {run.league.legendDiff}
        </Text>
      </View>
    </View>
  );
}

/** Shuffles a list (the console's spin: randomness belongs to the screen, the API takes the draw). */
function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}
const deal = (ids: readonly string[], groups: number) => Array.from({ length: groups }, (_, g) => ids.filter((_, i) => i % groups === g));

/**
 * Production: the group draw before the ties are made. Spin deals the teams into the groups at random, a few
 * times over so the organiser sees the wheel turn; tap two teams to swap them; Make the ties sends the draw.
 */
function GroupDraw({ tournament, groupCount, onMade }: { tournament: TournamentView; groupCount: number; onMade: (n: number) => void }) {
  const list = useAll(useApiInfiniteQuery('teams', 'list', { tournamentId: tournament.id, limit: 100 }));
  const generate = useApiMutation('teams', 'generateTies');
  const [groups, setGroups] = useState<string[][] | null>(null);
  const [spins, setSpins] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const names = useMemo(() => new Map(list.map((t) => [t.id as string, t.name])), [list]);
  const ids = useMemo(() => list.map((t) => t.id as string), [list]);
  useEffect(() => {
    if (spins <= 0) return;
    const timer = setTimeout(() => {
      setGroups(deal(shuffled(ids), groupCount));
      setSpins((n) => n - 1);
    }, 90);
    return () => clearTimeout(timer);
  }, [spins, ids, groupCount]);
  const tap = (id: string) => {
    if (!groups || spins > 0) return;
    if (picked === null || picked === id) return setPicked(picked === id ? null : id);
    setGroups(groups.map((g) => g.map((x) => (x === id ? picked : x === picked ? id : x))));
    setPicked(null);
  };
  return (
    <View className="mt-2 bg-surface p-4" testID="group-draw">
      <Text variant="card" heading={3}>
        {leagueUi.drawTitle}
      </Text>
      <Text variant="body-sm" tone="muted" className="mt-1">
        {leagueUi.drawIntro(groupCount)}
      </Text>
      <View className="mt-3 flex-row flex-wrap gap-2">
        <Button label={groups ? leagueUi.spinAgain : leagueUi.spin} size="sm" variant={groups ? 'outline' : 'primary'} loading={spins > 0} disabled={ids.length < groupCount * 2} onPress={() => setSpins(12)} testID="draw-spin" />
        {groups && spins === 0 ? (
          <Button
            label={leagueUi.makeTies}
            size="sm"
            variant="primary"
            loading={generate.isPending}
            onPress={() => {
              setError(null);
              generate.mutate({ tournamentId: tournament.id, groups }, { onSuccess: (made) => onMade(made.length), onError: (e) => setError(reasonOf(e)) });
            }}
            testID="draw-make"
          />
        ) : null}
      </View>
      {groups ? (
        <View className="mt-4 gap-3 md:flex-row md:flex-wrap" testID="draw-groups">
          {groups.map((members, g) => (
            <View key={g} className="min-w-[160px] flex-1 border-t border-line pt-2" testID={`draw-group-${g}`}>
              <Text variant="meta-strong" tone="muted" className="mb-1">
                {groupName(g)}
              </Text>
              {members.map((id) => (
                <PressScale key={id} role="button" accessibilityLabel={names.get(id) ?? id} accessibilityHint={leagueUi.swapHint} onPress={() => tap(id)} scaleTo={0.98} testID={`draw-team-${id}`} className={cx('min-h-touch justify-center px-2', picked === id && 'bg-sunken')}>
                  <Text variant={picked === id ? 'body-strong' : 'body-sm'}>{names.get(id) ?? id}</Text>
                </PressScale>
              ))}
            </View>
          ))}
        </View>
      ) : null}
      {picked ? (
        <Text variant="meta" tone="muted" className="mt-2">
          {leagueUi.swapHint}
        </Text>
      ) : null}
      {error ? (
        <Text role="alert" variant="body-sm" tone="live" className="mt-2" testID="draw-error">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** The league's Draw tab: Generate ties, the table and the playoffs. */
export function LeagueDraw({ tournament, gate }: { tournament: TournamentView; gate?: ReactNode }) {
  const { q, ties } = useTies(tournament.id);
  const table = useApiQuery('teams', 'getTable', { tournamentId: tournament.id });
  const generate = useApiMutation('teams', 'generateTies');
  const playoffs = useApiMutation('teams', 'generatePlayoffs');
  const { notice, show } = useNotice();
  const rr = ties.filter((t) => t.stage === 'round_robin');
  const po = ties.filter((t) => t.stage !== 'round_robin');
  const left = rr.filter((t) => t.status !== 'completed').length;
  const league = tournament.league;
  const groupCount = league?.groupCount ?? 1;
  const plan = league?.playoffPlan;
  const cups = useMemo(() => {
    const map = new Map<string, TieView[]>();
    for (const tie of po) map.set(tie.cup ?? 'main', [...(map.get(tie.cup ?? 'main') ?? []), tie]);
    return [...map.entries()];
  }, [po]);
  const tieBreakText = table.data && table.data.tieBreakOrder[0] !== 'head_to_head' ? `${table.data.tieBreakOrder.map((r) => owner.fixtures.tieBreaks[r]).join(', then ')}.` : run.league.tieBreaks;

  return (
    <View testID="league-draw">
      <TabHead
        title={run.league.title}
        trailing={
          ties.length === 0 && !q.isPending && groupCount <= 1 ? (
            <Button
              label={run.league.generate}
              size="sm"
              variant="primary"
              loading={generate.isPending}
              onPress={() => generate.mutate({ tournamentId: tournament.id }, { onSuccess: (made) => show(run.league.generated(made.length)), onError: (e) => show(reasonOf(e), 'live') })}
              testID="ties-generate"
            />
          ) : undefined
        }
      />
      {ties.length === 0 ? gate : null}
      {q.isPending ? <Loading rows={2} /> : q.isError ? <Failed error={q.error} onRetry={() => void q.refetch()} /> : ties.length === 0 ? <Note testID="ties-empty">{run.league.noTies}</Note> : null}
      {ties.length === 0 && !q.isPending && groupCount > 1 ? <GroupDraw tournament={tournament} groupCount={groupCount} onMade={(n) => show(run.league.generated(n))} /> : null}

      <View className="mt-4 gap-8 lg:flex-row">
        <View className="lg:flex-[3]">
          <Text variant="card" heading={3} className="mb-2">
            {run.league.table}
          </Text>
          {table.isPending ? (
            <Loading rows={3} />
          ) : table.isError ? (
            <Failed error={table.error} onRetry={() => void table.refetch()} />
          ) : (table.data.groups ?? []).length > 0 ? (
            <View className="gap-5">
              {(table.data.groups ?? []).map((g) => (
                <View key={g.group} testID={`league-group-${g.group}`}>
                  <Text variant="meta-strong" tone="muted" className="mb-1">
                    {groupName(g.group)}
                  </Text>
                  <Table table={table.data} rows={g.rows} testID={`league-table-${g.group}`} />
                </View>
              ))}
            </View>
          ) : (
            <Table table={table.data} />
          )}
          {(table.data?.secondGroups ?? []).map((g) =>
            table.data ? (
              <View key={`${g.cup}-${g.group}`} className="mt-5" testID={`league-second-${g.cup}-${g.group}`}>
                <Text variant="meta-strong" tone="muted" className="mb-1">
                  {`${g.cup === 'main' ? run.league.secondStage : cupName[g.cup]}, ${groupName(g.group)}`}
                </Text>
                <Table table={table.data} rows={g.rows} testID={`league-second-table-${g.cup}-${g.group}`} />
              </View>
            ) : null,
          )}
          {table.data ? (
            <Text variant="meta" tone="muted" className="mt-2 max-w-[70ch]" testID="league-points">
              {pointsLine(table.data.points, table.data.pointsPerWin)}
            </Text>
          ) : null}
          <Text variant="meta" tone="muted" className="mt-2 max-w-[70ch]" testID="tie-break-order">
            {tieBreakText}
          </Text>
        </View>
        <View className="lg:flex-[2]" testID="playoffs">
          <Text variant="card" heading={3} className="mb-2">
            {run.league.playoffs}
          </Text>
          <Text variant="body-sm" tone="muted" className="mb-3">
            {plan ? planNote[plan] : run.league.playoffsNote}
          </Text>
          {po.length > 0 ? (
            <View className="gap-4">
              {cups.map(([cup, list]) => (
                <View key={cup} className="gap-2" testID={`cup-${cup}`}>
                  {cups.length > 1 ? (
                    <Text variant="meta-strong" tone="muted">
                      {cupName[cup as keyof typeof cupName]}
                    </Text>
                  ) : null}
                  {list.map((tie) => (
                    <View key={tie.id} className="bg-surface p-3" testID={`playoff-${tie.bracketMatchId ?? tie.id}`}>
                      <View className="flex-row items-center justify-between gap-2">
                        <Text variant="meta-strong" tone="muted">
                          {tie.sources ? playoffTitle(tie.bracketMatchId, tie.stage) : stageTitle(tie)}
                        </Text>
                        {tie.status === 'completed' && tie.result ? <Tag label={run.league.completedAt(tie.result.matchesWon[0], tie.result.matchesWon[1])} tone="ok" /> : null}
                      </View>
                      <Text variant="body-strong">{`${sideName(tie, 0)} ${run.league.v} ${sideName(tie, 1)}`}</Text>
                      <Text variant="meta" tone="muted" numeric>{`${formatDate(tie.startsAt)}, ${formatTime(tie.startsAt)}, ${run.schedule.court(tie.court)}`}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          ) : rr.length > 0 ? (
            <View className="gap-3">
              {left > 0 ? <Note testID="playoffs-wait">{run.league.playoffsWait(left)}</Note> : null}
              <View className="flex-row">
                <Button
                  label={run.league.makePlayoffs}
                  size="sm"
                  variant={left > 0 ? 'outline' : 'primary'}
                  disabled={left > 0}
                  loading={playoffs.isPending}
                  onPress={() => playoffs.mutate({ tournamentId: tournament.id }, { onSuccess: () => show(run.league.playoffsMade), onError: (e) => show(reasonOf(e), 'live') })}
                  testID="playoffs-make"
                />
              </View>
            </View>
          ) : null}
        </View>
      </View>
      {notice}
    </View>
  );
}

function TieCard({ tie, matches, names, onMove }: { tie: TieView; matches: MatchView[]; names: Map<string, string>; onMove?: () => void }) {
  const router = useRouter();
  const result = tie.result;
  const teams = `${sideName(tie, 0)} ${run.league.v} ${sideName(tie, 1)}`;
  return (
    <View testID={`tie-${tie.id}`} role="listitem" className="bg-surface">
      <View className="flex-row flex-wrap items-start justify-between gap-2 px-3 pt-3">
        <View className="min-w-0 flex-1">
          <Text variant="body-strong" testID={`tie-teams-${tie.id}`}>{`${sideName(tie, 0)} ${run.league.v} ${sideName(tie, 1)}`}</Text>
          {tie.group !== undefined && tie.group !== null ? (
            <Text variant="meta-strong" tone="muted" testID={`tie-group-${tie.id}`}>
              {groupName(tie.group)}
            </Text>
          ) : null}
          <Text variant="meta" tone="muted" numeric>{`${formatDate(tie.startsAt)}, ${formatTime(tie.startsAt)}, ${run.schedule.court(tie.court)}`}</Text>
        </View>
        {tie.status === 'completed' && result ? (
          <Tag label={run.league.completedAt(result.matchesWon[0], result.matchesWon[1])} tone="ok" testID={`tie-result-${tie.id}`} />
        ) : tie.status === 'live' ? (
          <Tag label={run.schedule.live} tone="live" />
        ) : result ? (
          <Tag label={`${result.matchesWon[0]}–${result.matchesWon[1]}`} tone="line" testID={`tie-result-${tie.id}`} />
        ) : tie.status === 'scheduled' && onMove ? (
          <Button label={run.move.tieMove} size="sm" variant="outline" accessibilityLabel={run.move.tieMoveLabel(teams)} onPress={onMove} testID={`tie-move-${tie.id}`} />
        ) : null}
      </View>
      <View role="list" className="mt-2">
        {matches.map((m) => (
          <PressScale
            key={m.id}
            role="link"
            accessibilityLabel={run.league.openMatch(names.get(m.tieMatchId ?? '') ?? m.categoryName)}
            onPress={() => router.push(`/organiser/match/${m.id}` as Href)}
            scaleTo={0.98}
            testID={`tie-match-${m.id}`}
            className="min-h-touch flex-row items-center gap-2 border-t border-line-soft px-3"
          >
            <Text variant="body-sm" className="min-w-0 flex-1" numberOfLines={1}>
              {names.get(m.tieMatchId ?? '') ?? m.categoryName}
            </Text>
            <Text variant="meta-strong" tone={m.status === 'live' ? 'live' : 'muted'} numeric>
              {m.status === 'completed' && m.result ? m.result.games.map((g) => `${g[0]}–${g[1]}`).join(', ') : m.status === 'live' ? run.schedule.live : roundText(m.round)}
            </Text>
          </PressScale>
        ))}
      </View>
    </View>
  );
}

/** The league's Schedule tab: the ties by round, each with its matches. */
export function LeagueTies({ tournament, head }: { tournament: TournamentView; head?: ReactNode }) {
  const { q, ties } = useTies(tournament.id);
  const matches = useAll(useApiInfiniteQuery('matches', 'list', { tournamentId: tournament.id, limit: 100 }));
  const [moving, setMoving] = useState<TieView | null>(null);
  const { notice, show } = useNotice();
  const byTie = useMemo(() => {
    const map = new Map<string, MatchView[]>();
    for (const m of matches) if (m.tieId) map.set(m.tieId, [...(map.get(m.tieId) ?? []), m]);
    return map;
  }, [matches]);
  const tieNames = useMemo(() => new Map((tournament.league?.tieMatches ?? []).map((m) => [m.id as string, m.name])), [tournament.league]);
  const rounds = useMemo(() => {
    const map = new Map<string, TieView[]>();
    for (const tie of [...ties].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
      const key = stageTitle(tie);
      map.set(key, [...(map.get(key) ?? []), tie]);
    }
    return [...map.entries()];
  }, [ties]);

  return (
    <View testID="league-ties">
      <TabHead title={run.schedule.title} />
      {ties.length > 0 ? head : null}
      <Text variant="body-sm" tone="muted" className="mb-4">
        {run.league.resultNote}
      </Text>
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <Failed error={q.error} onRetry={() => void q.refetch()} />
      ) : ties.length === 0 ? (
        <Empty icon="cal" message={run.league.noTies} />
      ) : (
        rounds.map(([title, list]) => (
          <View key={title} className="mb-6" testID={`ties-${title}`}>
            <Text variant="card" heading={3} className="mb-2">
              {title}
            </Text>
            <View role="list" className="gap-3 md:grid md:grid-cols-2 xl:grid-cols-3">
              {list.map((tie) => (
                <TieCard key={tie.id} tie={tie} matches={byTie.get(tie.id) ?? []} names={tieNames} onMove={() => setMoving(tie)} />
              ))}
            </View>
          </View>
        ))
      )}
      {notice}
      {moving ? (
        <MoveTieSheet
          tournament={tournament}
          tie={moving}
          title={`${sideName(moving, 0)} ${run.league.v} ${sideName(moving, 1)}`}
          onClose={() => setMoving(null)}
          onDone={(m) => {
            show(m);
            void q.refetch();
          }}
        />
      ) : null}
    </View>
  );
}
