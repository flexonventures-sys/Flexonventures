/**
 * Next tie (OWN-003 to OWN-006, ORG-047, ORG-055, OWN-015): both crests, time and court, the notice when the
 * organiser moved the tie, the countdown ring with the window in three states (opens at, open with time left,
 * closed with what stands), Pick lineup or "Your lineup" (hidden from the other team until the start), and
 * from the start both lineups with the tie's matches linking to the match centre.
 */
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, type ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { useApiMutation, useApiQuery, type OutputOf } from '@/api/hooks';
import { owner } from '@/copy/owner';
import type { Lineup, TeamRef, TeamView, TieView } from '@/contract';
import { formatTime, formatWhen } from '@/lib/format';
import { formatInr } from '@/lib/money';
import { breakpoints } from '@/theme';
import { Button, CountdownRing, Crest, Empty, Row, Screen, Tag, Text, cx } from '@/ui';

import { OwnerGate } from './OwnerShell';
import { Failed, Loading, Notice, PageTitle } from './parts';
import { nowFrom, useLiveWindow, useOwnerTeam, type LiveWindow } from './useOwner';

type NextTie = OutputOf<'teams', 'getNextTie'>;
type TieMatch = { id: string; name: string; players: number };

/** Own crest yellow, the other team's white, as on the walkthrough. */
function Side({ team, mine }: { team: TeamRef | null; mine: boolean }) {
  return (
    <View className="flex-1 items-center gap-2">
      {team ? (
        <Crest initials={team.crest.initials} name={team.name} tone={mine ? 'ball' : 'white'} />
      ) : (
        <View className="h-16 w-16 rounded-full bg-slab-3" />
      )}
      <Text variant="display-md" tone="on-slab" className="text-center text-[23px] leading-[24px]">
        {team?.name ?? owner.fixtures.tbd}
      </Text>
    </View>
  );
}

function TrackCell({
  title,
  note,
  state,
}: {
  title: string;
  note: string;
  state: 'done' | 'now' | 'next';
}) {
  return (
    <View
      role="listitem"
      className={cx(
        'min-w-0 flex-1 border-t-4 pt-2',
        state === 'done' ? 'border-ok-slab' : state === 'now' ? 'border-ball' : 'border-slab-3',
      )}
    >
      <Text
        variant="meta-strong"
        tone={state === 'now' ? 'on-slab' : 'on-slab-muted'}
        className="text-[12.5px]"
      >
        {title}
      </Text>
      <Text variant="caption" tone="on-slab-muted" className="text-[12px] leading-[16px]">
        {note}
      </Text>
    </View>
  );
}

/** The ring, the state in words and the three-step track; ticks every second on the device. */
function WindowPanel({
  tie,
  live,
  hasLineup,
}: {
  tie: TieView;
  live: LiveWindow;
  hasLineup: boolean;
}) {
  const opens = formatTime(tie.window.opensAt);
  const start = formatTime(tie.window.closesAt);
  const total = Math.round(
    (Date.parse(tie.window.closesAt) - Date.parse(tie.window.opensAt)) / 1000,
  );
  const closed = live.state === 'closed';
  const seconds = live.state === 'open' ? Math.ceil(live.msLeft / 1000) : closed ? 0 : total;
  const caption =
    live.state === 'open'
      ? owner.tie.ringCaption.open
      : closed
        ? owner.tie.ringCaption.closed
        : owner.tie.ringCaption.notOpen(opens);
  const title =
    live.state === 'not_open'
      ? owner.tie.state.not_open(opens)
      : live.state === 'open'
        ? owner.tie.state.open
        : hasLineup
          ? owner.tie.state.locked
          : owner.tie.state.missing;
  const detail =
    live.state === 'not_open'
      ? owner.tie.detail.not_open(start)
      : live.state === 'open'
        ? owner.tie.detail.open(opens, start)
        : hasLineup
          ? owner.tie.detail.locked(start)
          : owner.tie.detail.missing;
  return (
    <View testID="tie-window" className="mt-5">
      <View className="flex-row items-center gap-4">
        <View testID="tie-ring">
          <CountdownRing
            secondsLeft={seconds}
            totalSeconds={total}
            caption={caption}
            accessibilityLabel={owner.tie.ringLabel}
          />
        </View>
        <View className="min-w-0 flex-1" role="status">
          <Text
            variant="body-strong"
            tone={closed && !hasLineup ? 'live-slab' : 'on-slab'}
            testID="tie-window-state"
            className="text-[15.5px]"
          >
            {title}
          </Text>
          <Text
            variant="body-sm"
            tone="on-slab-muted"
            className="mt-1 text-[13px] leading-[19px]"
            testID="tie-window-detail"
          >
            {detail}
          </Text>
        </View>
      </View>
      <View role="list" accessibilityLabel={owner.tie.lineupSide} className="mt-5 flex-row gap-1.5">
        <TrackCell
          title={live.state === 'not_open' ? owner.tie.track.opens : owner.tie.track.opened}
          note={opens}
          state={live.state === 'not_open' ? 'next' : 'done'}
        />
        <TrackCell
          title={live.state === 'open' ? owner.tie.track.openNow : closed ? owner.tie.track.wasOpen : owner.tie.track.open}
          note={live.state === 'open' ? owner.tie.track.openNowNote : owner.tie.track.span(opens, start)}
          state={live.state === 'open' ? 'now' : closed ? 'done' : 'next'}
        />
        <TrackCell
          title={closed ? owner.tie.track.closed : owner.tie.track.closes}
          note={owner.tie.track.closesNote(start)}
          state={closed ? 'done' : 'next'}
        />
      </View>
    </View>
  );
}

export function TieCard({
  tie,
  teamId,
  live,
  hasLineup,
  now,
  action,
}: {
  tie: TieView;
  teamId: string;
  live: LiveWindow;
  hasLineup: boolean;
  now: string;
  /** Phones: the one action of the window (Pick lineup, Change lineup) inside the card, above the fold. */
  action?: ReactNode;
}) {
  const mineFirst = tie.teamAId === teamId;
  const [left, right] = mineFirst ? [tie.teamA, tie.teamB] : [tie.teamB, tie.teamA];
  return (
    <View
      testID="tie-card"
      className="mt-3 rounded-tile border border-slab-edge bg-slab px-4 pb-[18px] pt-4"
    >
      <Text
        variant="body-sm"
        tone="on-slab-muted"
        className="text-center text-[13px]"
        testID="tie-when"
      >
        {formatWhen(tie.startsAt, now, { court: tie.court })}
      </Text>
      <View className="mt-3.5 flex-row items-start justify-center gap-2.5">
        <Side team={left} mine />
        <Text variant="display-sm" tone="on-slab-muted" className="leading-[64px]">
          {owner.tie.vs}
        </Text>
        <Side team={right} mine={false} />
      </View>
      <WindowPanel tie={tie} live={live} hasLineup={hasLineup} />
      {action ? <View className="mt-5">{action}</View> : null}
    </View>
  );
}

function LineupRows({
  lineup,
  specs,
  nameOf,
  testID,
}: {
  lineup: Lineup;
  specs: readonly TieMatch[];
  nameOf: (id: string) => string;
  testID: string;
}) {
  return (
    <View testID={testID} className="border-t border-line">
      {specs.map((spec) => {
        const picks = lineup.picks[spec.id] ?? [];
        const incomplete = picks.length < spec.players;
        return (
          <View
            key={spec.id}
            testID={`${testID}-${spec.id}`}
            className="border-b border-line-soft py-3"
          >
            <Text variant="body-strong" className="text-[15px]">
              {spec.name}
            </Text>
            <Text variant="body-sm" tone={incomplete ? 'warn' : 'muted'} className="mt-0.5">
              {incomplete
                ? [owner.tie.incomplete, ...picks.map(nameOf)].join(picks.length ? ', ' : '')
                : picks.map(nameOf).join(' and ')}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** "Your lineup", or Pick lineup while there is none: the right column from 1024 px. */
function LineupPart({
  next,
  team,
  opponent,
  specs,
  live,
  inCard,
}: {
  next: NextTie;
  team: TeamView;
  opponent: TeamView | undefined;
  specs: readonly TieMatch[];
  live: LiveWindow;
  /** The window's action is in the tie card (phones, window open): not repeated here. */
  inCard: boolean;
}) {
  const router = useRouter();
  const tie = next.tie;
  if (!tie) return null;
  const lineup = next.lineup;
  const start = formatTime(tie.startsAt);
  const open = live.state === 'open';
  const closed = live.state === 'closed';
  const names = new Map<string, string>(
    [...(opponent?.squad ?? []), ...team.squad].map((m) => [m.playerId, m.name]),
  );
  const nameOf = (id: string) => names.get(id) ?? id;
  const incomplete = lineup
    ? specs.some((s) => (lineup.picks[s.id] ?? []).length < s.players)
    : false;
  const opponentName =
    (tie.teamAId === team.id ? tie.teamB : tie.teamA)?.name ?? owner.fixtures.tbd;

  if (!lineup) {
    return (
      <View testID="tie-pick" className="mt-5 gap-2 lg:mt-0">
        <View className="flex-row items-end justify-between gap-3">
          <Text variant="section" heading={2}>
            {owner.tie.lineupSide}
          </Text>
          <Text variant="meta" tone="muted">
            {owner.tie.lineupSideNote}
          </Text>
        </View>
        {inCard ? null : (
          <Button
            label={owner.tie.pick}
            variant="primary"
            fullWidth
            disabled={!open}
            onPress={() => router.push('/owner/lineup')}
            testID="tie-pick-lineup"
          />
        )}
        <Text variant="meta" tone="muted">
          {open
            ? owner.tie.pickNote(specs.length)
            : closed
              ? owner.lineup.closed
              : owner.tie.pickWhen(formatTime(tie.window.opensAt))}
        </Text>
      </View>
    );
  }

  return (
    <View testID="tie-lineup" className="mt-5 gap-3 lg:mt-0">
      <View className="flex-row flex-wrap items-center gap-2.5">
        <Text variant="section" heading={2}>
          {owner.tie.yourLineup}
        </Text>
        <Tag
          label={owner.tie.submittedAt(formatTime(lineup.submittedAt))}
          tone="ok"
          icon="tick"
          testID="tie-submitted"
        />
        {closed ? (
          <Tag label={owner.tie.locked} tone="dark" icon="lock" testID="tie-locked" />
        ) : null}
      </View>
      {lineup.rejectedAt && lineup.rejectedReason ? (
        <Notice tone="live" icon="warn" testID="tie-rejected">
          {owner.tie.rejected(lineup.rejectedReason)}
        </Notice>
      ) : null}
      {incomplete && !closed ? (
        <Notice tone="live" icon="warn" testID="tie-incomplete">
          {owner.tie.incompleteNote}
        </Notice>
      ) : null}
      <LineupRows lineup={lineup} specs={specs} nameOf={nameOf} testID="tie-lineup-rows" />
      {!closed ? (
        <>
          <Text variant="body-sm" tone="muted">
            {owner.tie.hidden(opponentName, start)}
          </Text>
          {inCard ? null : (
            <View className="self-start">
              <Button
                label={owner.tie.change}
                variant="outline"
                disabled={!open}
                onPress={() => router.push('/owner/lineup')}
                testID="tie-change"
              />
            </View>
          )}
        </>
      ) : null}
      {closed ? (
        <Started
          next={next}
          team={team}
          opponentName={opponentName}
          specs={specs}
          nameOf={nameOf}
        />
      ) : null}
    </View>
  );
}

/** From the start: the other lineup and the tie's matches, each linking to the match centre (OWN-006). */
function Started({
  next,
  team,
  opponentName,
  specs,
  nameOf,
}: {
  next: NextTie;
  team: TeamView;
  opponentName: string;
  specs: readonly TieMatch[];
  nameOf: (id: string) => string;
}) {
  const router = useRouter();
  const tieId = next.tie?.id ?? '';
  const matches = useApiQuery('matches', 'list', { tieId, limit: 10 }, { enabled: tieId !== '' });
  return (
    <View className="mt-3 gap-3">
      <Text variant="card" heading={3}>
        {owner.tie.theirLineup(opponentName)}
      </Text>
      {next.opponentLineup ? (
        <LineupRows
          lineup={next.opponentLineup}
          specs={specs}
          nameOf={nameOf}
          testID="tie-opponent-rows"
        />
      ) : (
        <Text variant="body-sm" tone="muted" testID="tie-opponent-none">
          {owner.tie.noLineup}
        </Text>
      )}
      <Text variant="card" heading={3} className="mt-2">
        {owner.tie.matches}
      </Text>
      <View testID="tie-matches" className="border-t border-line">
        {(matches.data?.items ?? []).map((m) => {
          const spec = specs.find((s) => s.id === m.tieMatchId);
          const mine = (next.lineup?.picks[m.tieMatchId ?? ''] ?? []).map(nameOf).join(' and ');
          const theirs = (next.opponentLineup?.picks[m.tieMatchId ?? ''] ?? [])
            .map(nameOf)
            .join(' and ');
          const name = spec?.name ?? m.id;
          return (
            <Row
              key={m.id}
              icon="play"
              title={name}
              meta={`${mine || team.name} v ${theirs || opponentName}`}
              onPress={() => router.push(`/play/match/${m.id}` as Href)}
              accessibilityLabel={owner.tie.openMatch(name)}
              testID={`tie-match-${m.id}`}
            />
          );
        })}
      </View>
    </View>
  );
}

type Slot = { startsAt: string; court: number };
/** The two times of a move, with the courts when the court changed too. */
function slots(from: Slot, to: Slot): [string, string] {
  if (from.court === to.court) return [formatTime(from.startsAt), formatTime(to.startsAt)];
  return [owner.tie.slot(formatTime(from.startsAt), from.court), owner.tie.slot(formatTime(to.startsAt), to.court)];
}

export function OwnerTieScreen() {
  return (
    <OwnerGate>
      <NextTieView />
    </OwnerGate>
  );
}

function NextTieView() {
  const router = useRouter();
  const { teamId, team, tournament, next } = useOwnerTeam();
  const refetchNext = next.refetch;
  const onBoundary = useCallback(() => void refetchNext(), [refetchNext]);
  const tie = next.data?.tie ?? null;
  const live = useLiveWindow(tie?.window, next.dataUpdatedAt, onBoundary);
  const opponentId = tie ? (tie.teamAId === teamId ? tie.teamBId : tie.teamAId) : null;
  const opponent = useApiQuery(
    'teams',
    'get',
    { teamId: opponentId ?? '' },
    { enabled: opponentId !== null && live?.state === 'closed' },
  );
  const { width } = useWindowDimensions();
  // The organiser's moved-tie alert for this tie (audience owner): shown as the notice, and read once shown.
  const alerts = useApiQuery('alerts', 'list', { audience: 'owner', limit: 20 }, { enabled: teamId !== null });
  const markRead = useApiMutation('alerts', 'markRead').mutate;
  const movedAlert =
    tie === null
      ? null
      : (alerts.data?.items
          .map((a) => (a.body.kind === 'tie_moved' && a.body.tieId === tie.id ? { id: a.id, isRead: a.isRead, from: a.body.from, to: a.body.to } : null))
          .find((a) => a !== null) ?? null);
  const unreadMoved = movedAlert && !movedAlert.isRead ? movedAlert.id : null;
  useEffect(() => {
    if (unreadMoved) markRead({ alertIds: [unreadMoved] });
  }, [unreadMoved, markRead]);

  const specs: TieMatch[] = tournament.data?.league?.tieMatches ?? [];
  const fee = tournament.data?.categories[0]?.feePaise ?? 0;
  const feeState = team.data?.feeState ?? null;

  if (!teamId || team.isPending || next.isPending) {
    return (
      <Screen testID="owner-tie" keyboardScroll className="pb-16">
        <PageTitle title={owner.tie.title} />
        <Loading rows={3} tall />
      </Screen>
    );
  }
  if (team.isError || next.isError) {
    return (
      <Screen testID="owner-tie" keyboardScroll className="pb-16">
        <PageTitle title={owner.tie.title} />
        <Failed
          error={team.error ?? next.error}
          onRetry={() => void Promise.all([team.refetch(), next.refetch()])}
        />
      </Screen>
    );
  }

  const now = nowFrom(tie?.window, next.dataUpdatedAt);
  const inCard = width < breakpoints.lg && live?.state === 'open';
  const feeNotice =
    feeState === 'due' || feeState === 'overdue' ? (
      <Notice
        tone="live"
        icon="money"
        testID="tie-fee"
        action={
          <View className="self-start">
            <Button
              label={owner.tie.payFee}
              variant="outline"
              size="sm"
              onPress={() => router.push('/owner/payments')}
              testID="tie-fee-pay"
            />
          </View>
        }
      >
        {(feeState === 'due' ? owner.tie.feeDue : owner.tie.feeOverdue)(
          formatInr(fee, { wholeRupees: true }),
        )}
      </Notice>
    ) : null;

  return (
    <Screen testID="owner-tie" keyboardScroll className="pb-16">
      <PageTitle
        title={owner.tie.title}
        sub={tournament.data ? owner.tie.sub(team.data.name, tournament.data.name) : team.data.name}
        testID="tie-title"
      />
      {!tie || !live ? (
        <View className="max-w-[560px] gap-3">
          {feeNotice}
          <Empty icon="cal" message={owner.tie.none} testID="tie-none" />
        </View>
      ) : (
        <View className="lg:flex-row lg:items-start lg:gap-12">
          <View className="w-full gap-3 lg:w-[440px]">
            {feeNotice}
            {/* Once the tie has started the move no longer matters to the owner. */}
            {live.state !== 'closed' && (movedAlert || tie.movedFrom) ? (
              <Notice testID="tie-moved">
                {movedAlert
                  ? owner.tie.moved(...slots(movedAlert.from, movedAlert.to))
                  : owner.tie.moved(formatTime(tie.movedFrom?.startsAt ?? tie.startsAt), formatTime(tie.startsAt))}
              </Notice>
            ) : null}
            <TieCard
              tie={tie}
              teamId={team.data.id}
              live={live}
              hasLineup={next.data.lineup !== null}
              now={now}
              action={
                inCard ? (
                  <Button
                    label={next.data.lineup ? owner.tie.change : owner.tie.pick}
                    variant="yellow"
                    size="lg"
                    fullWidth
                    onPress={() => router.push('/owner/lineup')}
                    testID={next.data.lineup ? 'tie-change' : 'tie-pick-lineup'}
                  />
                ) : undefined
              }
            />
            <Text variant="body-sm" tone="muted" className="mt-1" testID="tie-help">
              {owner.tie.help}
            </Text>
          </View>
          <View className="min-w-0 flex-1">
            <LineupPart
              next={next.data}
              team={team.data}
              opponent={opponent.data}
              specs={specs}
              live={live}
              inCard={inCard}
            />
          </View>
        </View>
      )}
    </Screen>
  );
}
