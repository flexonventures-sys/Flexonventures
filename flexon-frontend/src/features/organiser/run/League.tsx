/**
 * A league's draw and schedule (ORG-044, ORG-054): Generate ties, the ties by round with their matches and
 * results (from confirmed matches only), the league table with the official tie-break order, and the playoffs
 * made from the top four.
 */
import { useRouter, type Href } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { useApiInfiniteQuery, useApiMutation, useApiQuery } from '@/api/hooks';
import { run } from '@/copy/organiser-run';
import { formatDate, formatTime } from '@/lib/format';
import { Button, Empty, PressScale, Tag, Text, cx } from '@/ui';

import { Failed, Loading, Note, TabHead, reasonOf, roundText, useAll, useNotice, type LeagueTable, type MatchView, type TieView, type TournamentView } from './shared';

const stageTitle = (tie: TieView) => (tie.stage === 'semi_final' ? run.league.semi : tie.stage === 'final' ? run.league.final : run.league.round(tie.round));

function useTies(tournamentId: string) {
  const q = useApiInfiniteQuery('teams', 'listTies', { tournamentId, limit: 100 });
  return { q, ties: useAll(q) };
}

function Table({ table }: { table: LeagueTable }) {
  const c = run.league.cols;
  const cols = [c.p, c.w, c.d, c.l, c.md, c.pts];
  // Phones: the name is the point of the row, so P and D give way and the name may wrap to two lines.
  const phoneHidden = (i: number) => (i === 0 || i === 2 ? 'hidden md:flex' : '');
  return (
    <View role="table" accessibilityLabel={run.league.table} testID="league-table" className="border-t border-line">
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
      {table.rows.map((row) => (
        <View key={row.id} role="row" testID={`league-row-${row.id}`} className={cx('min-h-touch flex-row items-center border-b border-line-soft border-l-4 pl-2', row.qualifies ? 'border-l-ok' : 'border-l-transparent')}>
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
        {table.rows.some((row) => row.qualifies) ? (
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

/** The league's Draw tab: Generate ties, the table and the playoffs. */
export function LeagueDraw({ tournament }: { tournament: TournamentView }) {
  const { q, ties } = useTies(tournament.id);
  const table = useApiQuery('teams', 'getTable', { tournamentId: tournament.id });
  const generate = useApiMutation('teams', 'generateTies');
  const playoffs = useApiMutation('teams', 'generatePlayoffs');
  const { notice, show } = useNotice();
  const rr = ties.filter((t) => t.stage === 'round_robin');
  const po = ties.filter((t) => t.stage !== 'round_robin');
  const left = rr.filter((t) => t.status !== 'completed').length;

  return (
    <View testID="league-draw">
      <TabHead
        title={run.league.title}
        trailing={
          ties.length === 0 && !q.isPending ? (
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
      {q.isPending ? <Loading rows={2} /> : q.isError ? <Failed error={q.error} onRetry={() => void q.refetch()} /> : ties.length === 0 ? <Note testID="ties-empty">{run.league.noTies}</Note> : null}

      <View className="mt-4 gap-8 lg:flex-row">
        <View className="lg:flex-[3]">
          <Text variant="card" heading={3} className="mb-2">
            {run.league.table}
          </Text>
          {table.isPending ? <Loading rows={3} /> : table.isError ? <Failed error={table.error} onRetry={() => void table.refetch()} /> : <Table table={table.data} />}
          <Text variant="meta" tone="muted" className="mt-2 max-w-[70ch]" testID="tie-break-order">
            {run.league.tieBreaks}
          </Text>
        </View>
        <View className="lg:flex-[2]" testID="playoffs">
          <Text variant="card" heading={3} className="mb-2">
            {run.league.playoffs}
          </Text>
          <Text variant="body-sm" tone="muted" className="mb-3">
            {run.league.playoffsNote}
          </Text>
          {po.length > 0 ? (
            <View className="gap-2">
              {po.map((tie) => (
                <View key={tie.id} className="bg-surface p-3" testID={`playoff-${tie.bracketMatchId ?? tie.id}`}>
                  <Text variant="meta-strong" tone="muted">
                    {stageTitle(tie)}
                  </Text>
                  <Text variant="body-strong">{`${tie.teamA?.name ?? run.league.tbd} ${run.league.v} ${tie.teamB?.name ?? run.league.tbd}`}</Text>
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

function TieCard({ tie, matches, names }: { tie: TieView; matches: MatchView[]; names: Map<string, string> }) {
  const router = useRouter();
  const result = tie.result;
  return (
    <View testID={`tie-${tie.id}`} role="listitem" className="bg-surface">
      <View className="flex-row flex-wrap items-start justify-between gap-2 px-3 pt-3">
        <View className="min-w-0 flex-1">
          <Text variant="body-strong" testID={`tie-teams-${tie.id}`}>{`${tie.teamA?.name ?? run.league.tbd} ${run.league.v} ${tie.teamB?.name ?? run.league.tbd}`}</Text>
          <Text variant="meta" tone="muted" numeric>{`${formatDate(tie.startsAt)}, ${formatTime(tie.startsAt)}, ${run.schedule.court(tie.court)}`}</Text>
        </View>
        {tie.status === 'completed' && result ? (
          <Tag label={run.league.completedAt(result.matchesWon[0], result.matchesWon[1])} tone="ok" testID={`tie-result-${tie.id}`} />
        ) : tie.status === 'live' ? (
          <Tag label={run.schedule.live} tone="live" />
        ) : result ? (
          <Tag label={`${result.matchesWon[0]}–${result.matchesWon[1]}`} tone="line" testID={`tie-result-${tie.id}`} />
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
export function LeagueTies({ tournament }: { tournament: TournamentView }) {
  const { q, ties } = useTies(tournament.id);
  const matches = useAll(useApiInfiniteQuery('matches', 'list', { tournamentId: tournament.id, limit: 100 }));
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
                <TieCard key={tie.id} tie={tie} matches={byTie.get(tie.id) ?? []} names={tieNames} />
              ))}
            </View>
          </View>
        ))
      )}
    </View>
  );
}
