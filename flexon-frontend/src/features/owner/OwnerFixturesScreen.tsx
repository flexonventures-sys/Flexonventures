/**
 * Fixtures (OWN-013, OWN-014): the season's ties as cards in a rail (results, "Next up" on black, later ties
 * with date, time and court), and the league table with P, W, L and Pts, the playoff places marked and the
 * official tie-break order (D-21). Log out at the foot, as on the walkthrough.
 */
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useApiQuery, useSession } from '@/api/hooks';
import { cupName, groupName, playoffTitle, pointsLine, zoneLegend } from '@/copy/league';
import { owner } from '@/copy/owner';
import type { TieView } from '@/contract';
import { formatDate, formatWhen } from '@/lib/format';
import { Button, Empty, Rail, Screen, SectionHead, StandingsTable, Tag, Text, cx } from '@/ui';

import { OwnerGate } from './OwnerShell';
import { Failed, Loading, PageTitle } from './parts';
import { nowFrom, useOwnerTeam } from './useOwner';

type Card = { tie: TieView; isNext: boolean };

function resultOf(
  tie: TieView,
  teamId: string,
): { word: string; own: number; other: number; tone: 'ok' | 'default' } | null {
  if (tie.status !== 'completed' || !tie.result) return null;
  const side = tie.teamAId === teamId ? 0 : 1;
  const own = tie.result.matchesWon[side];
  const other = tie.result.matchesWon[side === 0 ? 1 : 0];
  const word =
    tie.result.winner === null
      ? owner.fixtures.drawn
      : tie.result.winner === side
        ? owner.fixtures.won
        : owner.fixtures.lost;
  return { word, own, other, tone: tie.result.winner === side ? 'ok' : 'default' };
}

function FixtureCard({ card, teamId, now }: { card: Card; teamId: string; now: string }) {
  const { tie, isNext } = card;
  const opponent = tie.teamAId === teamId ? tie.teamB : tie.teamA;
  const [day = '', month = ''] = formatDate(tie.startsAt, { year: false }).split(' ');
  const result = resultOf(tie, teamId);
  const stage = tie.stage === 'round_robin' ? (tie.group !== undefined && tie.group !== null ? groupName(tie.group) : null) : `${tie.cup && tie.cup !== 'main' ? `${cupName[tie.cup]}, ` : ''}${playoffTitle(tie.bracketMatchId, tie.stage)}`;
  const slab = isNext;
  return (
    <View
      testID={`fixture-${tie.id}`}
      accessible
      accessibilityLabel={[
        `${day} ${month}`,
        owner.fixtures.v(opponent?.name ?? owner.fixtures.tbd),
        result
          ? owner.fixtures.result(result.word, result.own, result.other)
          : formatWhen(tie.startsAt, now, { court: tie.court }),
        isNext ? owner.fixtures.nextUp : '',
      ]
        .filter(Boolean)
        .join(', ')}
      className={cx('min-h-[176px] rounded-tile p-4', slab ? 'bg-slab' : 'bg-surface')}
    >
      <View className="flex-row items-end gap-1.5">
        <Text
          variant="display-xl"
          tone={slab ? 'on-slab' : 'default'}
          className="font-display-black text-[40px] leading-[40px]"
        >
          {day}
        </Text>
        <Text variant="overline" tone={slab ? 'on-slab-muted' : 'muted'} className="pb-1">
          {month}
        </Text>
      </View>
      {stage ? (
        <Text variant="meta-strong" tone={slab ? 'ball' : 'court'} className="mt-1.5">
          {stage}
        </Text>
      ) : null}
      <Text
        variant="card"
        tone={slab ? 'on-slab' : 'default'}
        numberOfLines={2}
        className="mt-2 text-[22px] leading-[24px]"
      >
        {owner.fixtures.v(opponent?.name ?? owner.fixtures.tbd)}
      </Text>
      <Text
        variant="body-sm"
        tone={slab ? 'on-slab-muted' : 'muted'}
        className="mt-1"
        testID={`fixture-${tie.id}-line`}
      >
        {result
          ? owner.fixtures.result(result.word, result.own, result.other)
          : formatWhen(tie.startsAt, now, { court: tie.court })}
      </Text>
      <View className="mt-auto pt-3">
        {isNext ? (
          <Tag
            label={tie.status === 'live' ? owner.fixtures.live : owner.fixtures.nextUp}
            tone={tie.status === 'live' ? 'live' : 'open'}
            testID={`fixture-${tie.id}-next`}
          />
        ) : result ? (
          <Tag label={result.word} tone={result.tone} testID={`fixture-${tie.id}-result`} />
        ) : null}
      </View>
    </View>
  );
}

function LeagueTable({ tournamentId, teamId }: { tournamentId: string; teamId: string }) {
  const table = useApiQuery('teams', 'getTable', { tournamentId });
  if (table.isPending) return <Loading rows={5} />;
  if (table.isError) return <Failed error={table.error} onRetry={() => void table.refetch()} />;
  const t = table.data;
  // Production: in a league kept by group, the owner's own group is their table.
  const own = (t.groups ?? []).find((g) => g.rows.some((r) => r.team.id === teamId));
  const rows = own ? own.rows : t.rows;
  const decided = rows.filter((r) => r.decidedBy !== null);
  return (
    <View className="lg:flex-row lg:items-start lg:gap-12">
      <View className="min-w-0 flex-1" testID="owner-table">
        <StandingsTable
          title={own ? `${owner.fixtures.table}, ${groupName(own.group)}` : owner.fixtures.table}
          rows={rows.map((r) => ({
            rank: r.rank,
            team: r.team.name,
            played: r.played,
            won: r.won,
            lost: r.lost,
            pointDiff: r.pointDiff,
            points: r.tablePoints,
            qualifies: r.qualifies,
            mine: r.team.id === teamId,
          }))}
        />
        <Text variant="meta" tone="muted" className="mt-2.5" testID="owner-table-note">
          {t.points || (t.zones ?? []).length > 1 || own
            ? [pointsLine(t.points, t.pointsPerWin), ...(t.zones ?? []).map((z) => zoneLegend[z.cup](z.from, z.to))].join(' ')
            : owner.fixtures.note(t.playoffTeamCount, t.pointsPerWin)}
        </Text>
      </View>
      <View className="mt-6 lg:mt-0 lg:w-[320px]" testID="owner-tiebreaks">
        <Text variant="card" heading={3}>
          {owner.fixtures.tieBreakTitle}
        </Text>
        <Text variant="body-sm" tone="muted" className="mt-1">
          {owner.fixtures.tieBreakIntro}
        </Text>
        <View role="list" className="mt-2 gap-1">
          {t.tieBreakOrder.map((rule, i) => (
            <Text key={rule} role="listitem" variant="body-sm" numeric>
              {`${i + 1}. ${owner.fixtures.tieBreaks[rule]}`}
            </Text>
          ))}
        </View>
        {decided.map((r) => (
          <Text
            key={r.id}
            variant="meta"
            tone="muted"
            className="mt-2"
            testID={`owner-decided-${r.team.id}`}
          >
            {owner.fixtures.decided(
              r.team.name,
              owner.fixtures.tieBreaks[r.decidedBy ?? 'unresolved'],
            )}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function OwnerFixturesScreen() {
  return (
    <OwnerGate>
      <FixturesView />
    </OwnerGate>
  );
}

function FixturesView() {
  const router = useRouter();
  const { logout } = useSession();
  const { teamId, team, next } = useOwnerTeam();
  const ties = useApiQuery(
    'teams',
    'listTies',
    { teamId: teamId ?? '', limit: 50 },
    { enabled: teamId !== null },
  );

  const out = async () => {
    await logout.mutateAsync().catch(() => undefined);
    router.replace('/owner');
  };

  if (!teamId || team.isPending || ties.isPending) {
    return (
      <Screen testID="owner-fixtures" className="pb-16">
        <PageTitle title={owner.fixtures.title} />
        <Loading rows={4} />
      </Screen>
    );
  }
  if (team.isError || ties.isError) {
    return (
      <Screen testID="owner-fixtures" className="pb-16">
        <PageTitle title={owner.fixtures.title} />
        <Failed
          error={team.error ?? ties.error}
          onRetry={() => void Promise.all([team.refetch(), ties.refetch()])}
        />
      </Screen>
    );
  }

  const list = ties.data.items;
  const nextId = list.find((t) => t.status !== 'completed')?.id ?? null;
  const cards: Card[] = list.map((tie) => ({ tie, isNext: tie.id === nextId }));
  // "Today" is the venue's day as the API last told it: a window that has not closed carries the time of the read.
  const open = list.find((t) => t.window.state !== 'closed');
  const now = open
    ? nowFrom(open.window, ties.dataUpdatedAt)
    : nowFrom(next.data?.tie?.window, next.dataUpdatedAt);

  return (
    <Screen testID="owner-fixtures" className="pb-16">
      <PageTitle title={owner.fixtures.title} sub={owner.fixtures.sub} />
      {cards.length === 0 ? (
        <Empty icon="cal" message={owner.fixtures.none} testID="fixtures-none" />
      ) : (
        <Rail
          testID="fixtures-rail"
          title={owner.fixtures.season}
          keyboardScroll
          data={cards}
          keyExtractor={(c) => c.tie.id}
          itemWidth={220}
          inset={0}
          renderItem={(c) => <FixtureCard card={c} teamId={teamId} now={now} />}
        />
      )}
      <View className="mt-8">
        <SectionHead title={owner.fixtures.table} />
        <LeagueTable tournamentId={team.data.tournamentId} teamId={teamId} />
      </View>
      <View className="mt-10 self-start md:hidden">
        <Button
          label={owner.logOut}
          variant="secondary"
          loading={logout.isPending}
          onPress={() => void out()}
          testID="fixtures-logout"
        />
      </View>
    </Screen>
  );
}
