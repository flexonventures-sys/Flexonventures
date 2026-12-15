/**
 * The scorer of one match (REF-003 to REF-009, REF-012 to REF-018, NEW-021 to NEW-024): one screen with no
 * page scroll on a phone. Every tap goes through the rally queue (state machine 6): saved on the device
 * first, sent second; the screen shows the queue's replay, never the query's score, while the match is live.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';

import { useApiQuery, useChannel, useRallyQueue, type Tap } from '@/api/hooks';
import { scorerCopy as copy, timeoutKindText } from '@/copy/ref';
import { unitOf } from '@/copy/sports';
import { channels, type MatchView, type Session } from '@/contract';
import type { Side } from '@/contract/rules';
import { formatTime } from '@/lib/format';
import { gamesNeeded } from '@/lib/scoring';
import { breakpoints } from '@/theme';
import { Button, OfflineStrip, Sheet, SlideToConfirm, Text, cx, type RollDirection, type TextTone, type ToastTone } from '@/ui';

import { useServerNow } from '../play/shared/clock';

import { markShown, shownAtOf, useTicker, useWakeLock } from './device';
import { clockText, earlierGames, fullLine, fullNames, leaderOf, other, phaseOf, playerName, resultLine, roundText, servingText, sideName, standardUsed, timeoutClock } from './model';
import { Call, Header, Panel, SlabButton, Strip, UndoButton, Zone, Zones, slabEdge, type ZoneLayout } from './parts';
import { PinForm } from './PinForm';
import { PreMatchCheck } from './PreMatchCheck';
import { ConfirmDialog, MenuSheet, MoreSheet, PenaltySheet, RetireSheet, TimeoutSheet, UndoToSheet, type Send } from './sheets';

const TAP_GAP_MS = 300;
const TOAST_MS = 3500;
/** Feedback shows in the hint line between the zones and the controls, never over a tap zone (critique P0). */
const toastTone: Record<ToastTone, TextTone> = { default: 'on-slab', ok: 'ok-slab', live: 'live-slab' };
type SheetName = 'timeout' | 'penalty' | 'retire' | 'undoto' | 'menu' | 'confirm' | 'pin' | 'takeover' | 'more' | null;

export type ScorerProps = {
  matchId: string;
  /** The match as the court last showed it: what the scorer shows when the match cannot be read (no signal). */
  fallback: MatchView | null;
  court: number;
  session: Session;
  next: MatchView | null;
  onLogOut: () => void;
  loggingOut: boolean;
  onClose: (matchId: string) => void;
  onRetake: () => void;
};

export function Scorer({ matchId, fallback, court, session, next, onLogOut, loggingOut, onClose, onRetake }: ScorerProps) {
  const isReferee = session.role === 'referee';
  const matchQ = useApiQuery('matches', 'get', { matchId });
  const q = useRallyQueue({ matchId, court: isReferee ? court : undefined });
  const { width, height } = useWindowDimensions();

  const [direction, setDirection] = useState<RollDirection>('up');
  const [toast, setToast] = useState<{ text: string; tone: ToastTone; id: number } | null>(null);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [wakeDismissed, setWakeDismissed] = useState(false);
  const [laterKey, setLaterKey] = useState<string | null>(null);
  /** The rallies of the game when the referee chose Later on an end change: the reminder turns yellow 2 rallies on. */
  const [laterAt, setLaterAt] = useState<number | null>(null);
  const [nextServers, setNextServers] = useState<[number, number] | null>(null);
  const guard = useRef({ last: 0, busy: false });

  const say = useCallback((text: string, tone: ToastTone = 'default') => setToast({ text, tone, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  /** A rally to `winner`. A second tap inside 300 ms, or while the first is being saved, counts once (REF-004). */
  const rally = useCallback(
    async (winner: Side) => {
      const t = Date.now();
      if (t - guard.current.last < TAP_GAP_MS || guard.current.busy) return;
      guard.current = { last: t, busy: true };
      const r = await q.tap({ type: 'rally', winner });
      guard.current = { last: guard.current.last, busy: false };
      if (!r.ok) return say(r.error.message, 'live');
      setDirection('up');
    },
    [q, say],
  );

  // The device that held the scorer let it go: take it up (REF-012 step 4).
  const onMatchEvent = useCallback(
    (event: { type: string; lockedBy?: string | null }) => {
      if (event.type === 'scorer' && event.lockedBy === null && q.isReadOnly) onRetake();
    },
    [q.isReadOnly, onRetake],
  );
  useChannel(channels.match(matchId), onMatchEvent);

  const match = matchQ.data ?? fallback ?? undefined;
  const completed = confirmed || match?.status === 'completed';
  const wake = useWakeLock(q.isReady && !completed && !q.isReadOnly && match?.status === 'live');
  const score = match?.status === 'completed' ? match.score : q.score;
  const active = score?.activeTimeout ?? null;
  const phase = score ? phaseOf(score) : 'play';
  const stepKey = score && (phase === 'between_games' || phase === 'end_change') ? `${matchId}:${phase}:${score.gameNumber}:${score.gameRallies}` : null;
  const now = useTicker(Boolean(active && !score?.matchOver) || stepKey !== null);
  // A time-out is stamped on the backend's clock (D-C41): its clock counts on that clock too (read when the scorer
  // opens, so it is there before a time-out starts; the device's until then). It ticks only while a time-out runs.
  const backendNow = useServerNow(active && !score?.matchOver ? 1000 : 0);
  useEffect(() => markShown(stepKey), [stepKey]);
  const shownAt = shownAtOf(stepKey);

  // The zones swap when the ends change; the first ends seen do not animate.
  const [ends, setEnds] = useState<{ side: Side | null; gen: number }>({ side: null, gen: 0 });
  if (score && ends.side !== score.ends) setEnds({ side: score.ends, gen: ends.side === null ? 0 : ends.gen + 1 });

  if (!match || (!score && !q.isReady)) {
    return (
      <View className="flex-1 bg-slab" testID="ref-loading">
        <Text variant="body" tone="on-slab-muted" role="status" className="p-6">
          {copy.loading}
        </Text>
      </View>
    );
  }

  const rules = match.rules;
  const names: [string, string] = [sideName(match, 0), sideName(match, 1)];
  const title = copy.title(court, match.categoryName);
  const sub = copy.sub(roundText(match.round), score ? earlierGames(score) : null, unitOf(match.rules));
  const status = completed && q.status !== 'conflict' ? null : q.status;
  const headerWith = (extra?: React.ReactNode) => (
    <Header title={title} sub={sub} status={status} onMenu={() => setSheet('menu')} menuLabel={isReferee ? copy.close : copy.closeOrganiser} extra={extra} />
  );
  const header = headerWith();

  const send: Send = async (tap: Tap) => {
    const r = await q.tap(tap);
    return r.ok ? null : r.error.message;
  };

  if (!score) {
    return (
      <View className="flex-1 bg-slab">
        {header}
        <Text variant="body" tone="on-slab" role="status" className="p-6" testID="ref-no-signal">
          {copy.noSignal}
        </Text>
      </View>
    );
  }

  const wide = width >= breakpoints.md;
  const landscape = width > height && height < 560;
  const layout: ZoneLayout = wide || landscape ? 'row' : 'stack';
  const compact = landscape;

  // NEW-023: before the first event of the match, the check comes before any tap area.
  if (score.note === null && !completed && !q.isReadOnly && match.status === 'live' && q.status !== 'conflict') {
    return (
      <View className="flex-1 bg-slab">
        {header}
        <PreMatchCheck match={match} court={court} status={q.status} send={send} />
        {menu()}
      </View>
    );
  }

  const over = score.matchOver;
  const locked = completed;
  const canTap = !locked && !over && !q.isReadOnly && q.status !== 'conflict' && q.isReady;
  const line = resultLine(score, rules, names);
  // D-E26: Undo takes back the last event of any kind, named by the queue (queued ones too, offline).
  // The toss belongs to the pre-match check, so a match with only the toss has nothing to undo here.
  const last = q.describeUndo(names);
  const undo = last && last.event.type !== 'setup' ? { text: last.text, enabled: true } : { text: copy.undoNone, enabled: false };

  const doUndo = async () => {
    const what = last;
    const r = await q.undo();
    if (!r.ok) return say(r.error.message, 'live');
    setDirection('down');
    const call = r.data.score?.call ?? '';
    say(what && what.event.type !== 'rally' ? copy.undoneEvent(what.text.replace(/^Undo: /, ''), call) : copy.undone(call), 'ok');
  };
  const doUndoTo = async (from: string) => {
    const count = q.describeUndoTo(from)?.removedCount ?? 0;
    const r = await q.undoTo(from);
    if (!r.ok) return r.error.message;
    setDirection('down');
    say(copy.undoToDone(count), 'ok');
    return null;
  };
  const doConfirm = async () => {
    if (confirming) return;
    setConfirming(true);
    const r = await q.confirm();
    setConfirming(false);
    if (!r.ok) return say(r.error.code === 'invalid_state' ? r.error.message : copy.confirmFailed, 'live');
    setSheet(null);
    setConfirmed(true);
    say(copy.confirmed(line ?? ''), 'ok');
  };
  /** Throws the refusal, so the PIN form can show it (`pin_invalid` with the lock to come, `too_many_attempts`). */
  const claimHere = async (pin?: string) => {
    const r = await q.takeOver(pin);
    if (!r.ok) throw r.error;
    setSheet(null);
    say(copy.takeOverDone, 'ok');
  };
  const takeOver = async (pin?: string) => {
    try {
      await claimHere(pin);
    } catch (e) {
      say((e as { code?: string }).code === 'invalid_state' ? copy.takeOverTab : copy.takeOverFailed, 'live');
    }
  };
  const endChange = async () => {
    const refused = await send({ type: 'end_change' });
    if (refused) say(refused, 'live');
  };
  const startNextGame = async () => {
    if (nextServers && rules.format === 'doubles') {
      const [a, b] = nextServers;
      if (a !== score.startingServers[0] || b !== score.startingServers[1]) {
        const refused = await send({ type: 'game_setup', startingServers: [a === 1 ? 1 : 0, b === 1 ? 1 : 0] });
        if (refused) return say(refused, 'live');
      }
    }
    setNextServers(null);
    await endChange();
  };

  function menu() {
    return (
      <MenuSheet
        visible={sheet === 'menu'}
        onClose={() => setSheet(null)}
        savedCount={q.savedCount}
        isOrganiser={!isReferee}
        onLogOut={onLogOut}
        onCloseScorer={() => onClose(matchId)}
        busy={loggingOut}
      />
    );
  }

  // ---- the strips under the header ----
  const strips: React.ReactNode[] = [];
  if (q.status === 'conflict')
    strips.push(
      <Strip key="conflict" tone="live" icon="warn" text={q.setAsideCount > 0 ? copy.conflict(q.setAsideCount) : copy.conflictNone} testID="ref-conflict">
        {match.status === 'completed' && line ? (
          <Text variant="label-strong" tone="on-live" className="text-[13.5px]" testID="ref-conflict-result">
            {copy.organiserResult(line)}
          </Text>
        ) : null}
      </Strip>,
    );
  // Another device holds the scorer: "Score on this phone instead" takes it, with the court PIN for a referee.
  // Another tab of this browser: take it up once that tab closes.
  const otherDevice = q.error?.code === 'scorer_locked';
  if (q.isReadOnly)
    strips.push(
      <Strip
        key="ro"
        tone="ball"
        icon="lock"
        text={otherDevice ? copy.readOnly : copy.readOnlyTab}
        action={otherDevice ? copy.takeOver : copy.takeUp}
        onAction={otherDevice ? (isReferee ? () => setSheet('takeover') : () => void takeOver()) : onRetake}
        testID="ref-readonly"
      />,
    );
  if (q.error?.code === 'unauthenticated') strips.push(<Strip key="pin" tone="ball" icon="lock" text={copy.pinAgain} action={copy.pinAgainAction} onAction={() => setSheet('pin')} testID="ref-pin-again" />);
  if (q.error?.code === 'idempotency_mismatch') strips.push(<Strip key="idem" tone="live" icon="warn" text={copy.reportError} testID="ref-report" />);
  if (!q.isDurable && !locked) strips.push(<Strip key="durable" tone="ball" icon="warn" text={copy.notDurable} testID="ref-not-durable" />);
  if (q.status === 'offline' && q.isReady && !locked) strips.push(<OfflineStrip key="off" state="offline" count={q.savedCount} testID="ref-offline" />);
  if (q.status === 'synced' && q.sentCount > 0) strips.push(<OfflineStrip key="sent" state="sent" count={q.sentCount} testID="ref-sent" />);
  if ((wake === 'refused' || wake === 'unsupported') && !wakeDismissed && !locked)
    strips.push(<Strip key="wake" tone="slab" icon="info" text={copy.wakeAdvice} onDismiss={() => setWakeDismissed(true)} testID="ref-wake" />);
  const dueLater = phase !== 'play' && phase !== 'over' && laterKey === stepKey;
  const endsDue = score.endChangeDue && !locked && (dueLater || phase === 'play');
  // A deferred change of ends turns yellow 2 rallies after "Later", so it is not missed.
  const endsLate = laterAt !== null && score.gameRallies - laterAt >= 2;
  // A phone on its side has no height for a strip: the reminder is a pill in the header instead.
  if (endsDue && !compact)
    strips.push(<Strip key="ends" tone={endsLate ? 'ball' : 'slab'} icon="arrow" text={copy.changeEndsDue} action={copy.changeEndsNow} onAction={() => void endChange()} testID="ref-ends-due" />);

  // ---- the time-out bar ----
  let timeoutBar: React.ReactNode = null;
  if (active && !over && !locked) {
    const clock = timeoutClock(active, backendNow ?? now);
    const kind = timeoutKindText[active.kind];
    const who = active.kind === 'medical' ? playerName(match, active.side, active.player) : sideName(match, active.side);
    const used = standardUsed(score, rules, active.side);
    const count = active.kind === 'standard' ? copy.timeoutUsedShort(used.used, used.of) : null;
    const shown = clock.phase === 'time_in' ? copy.timeIn : clock.phase === 'open' ? copy.asNeeded(clockText(clock.seconds)) : clock.phase === 'warning' ? `${copy.fifteen} · ${clockText(clock.seconds)}` : clockText(clock.seconds);
    timeoutBar = (
      <View className="mx-4 mb-1.5 min-h-[44px] flex-row items-center gap-3 border border-slab-line bg-slab-2 px-3 md:mx-6" testID="ref-timeout" role="timer" accessibilityLabel={`${copy.activeTimeout(kind, who, count)}. ${shown}`}>
        <Text variant="label" tone="on-slab" className="min-w-0 flex-1 text-[13.5px]" numberOfLines={2}>
          {copy.activeTimeout(kind, who, count)}
        </Text>
        <Text variant="display-sm" tone={clock.phase === 'time_in' ? 'ok-slab' : 'ball'} testID="ref-timeout-clock">
          {shown}
        </Text>
      </View>
    );
  }

  // ---- the main area: zones, or the step that replaces them ----
  const zone = (side: Side, position: 0 | 1) => {
    const serving = !over && score.server === side;
    const status = servingText(score, rules, side);
    const gameCount = score.gamesWon[side];
    return (
      <Zone
        key={side}
        position={position}
        layout={layout}
        names={fullNames(match, side)}
        label={copy.zoneLabel(fullLine(match, side))}
        detail={copy.zoneDetail(score.points[side], status, gameCount)}
        points={score.points[side]}
        status={status}
        gamesWon={gameCount}
        gamesNeeded={gamesNeeded(rules)}
        serving={serving}
        servingPlayer={serving && rules.format === 'doubles' ? score.servingPlayer : null}
        offCourt={score.offCourt[side]}
        result={over || locked ? (score.winner === side ? 'won' : 'lost') : null}
        disabled={!canTap}
        readOnly={q.isReadOnly}
        direction={direction}
        onPress={() => void rally(side)}
        testID={`ref-zone-${side}`}
      />
    );
  };
  const left = score.ends;
  const zonesMain = (
    <Zones layout={layout} swapKey={ends.gen === 0 ? 'start' : String(ends.gen)}>
      {[zone(left, 0), zone(other(left), 1)]}
    </Zones>
  );
  let main: React.ReactNode = zonesMain;
  const later = () => {
    setLaterKey(stepKey);
    setLaterAt(score.gameRallies);
  };
  const stepClock = (seconds: number) => {
    const elapsed = shownAt === null ? 0 : Math.max(0, Math.floor((now - shownAt) / 1000));
    const leftS = Math.max(0, seconds - elapsed);
    return leftS > 0 ? copy.clockLeft(clockText(leftS)) : copy.clockOver;
  };
  if (!locked && canTap && phase === 'end_change' && laterKey !== stepKey) {
    main = (
      <Panel title={copy.changeEnds} body={copy.changeEndsBody(sideName(match, leaderOf(score)), score.endChangeAt ?? Math.max(...score.points))} clock={stepClock(60)} testID="ref-change-ends">
        <View className="flex-row flex-wrap gap-3">
          <Button label={copy.endsChanged} variant="yellow" size="lg" onPress={() => void endChange()} testID="ref-ends-changed" />
          <Button label={copy.later} variant="slab" size="lg" className={slabEdge()} onPress={() => later()} testID="ref-ends-later" />
        </View>
      </Panel>
    );
  }
  if (!locked && canTap && phase === 'between_games' && laterKey !== stepKey) {
    const lastGame = score.games[score.games.length - 1];
    const winner: Side = lastGame && lastGame[1] > lastGame[0] ? 1 : 0;
    const chosen = nextServers ?? [score.startingServers[0], score.startingServers[1]];
    main = (
      <Panel
        title={copy.betweenGames(score.gameNumber)}
        body={lastGame ? `${copy.gameTo(score.gameNumber - 1, sideName(match, winner), copy.pair(lastGame[winner], lastGame[other(winner)]), unitOf(match.rules))}. ${copy.betweenEnds}` : copy.betweenEnds}
        clock={stepClock(120)}
        testID="ref-between"
      >
        {rules.format === 'doubles'
          ? ([0, 1] as Side[]).map((s) => (
              <View key={s} className="gap-1.5" testID={`ref-between-servers-${s}`}>
                <Text variant="label-strong" tone="on-slab" className="text-[13px]">
                  {`${copy.startingServerFor(score.gameNumber, unitOf(match.rules))}, ${sideName(match, s)}`}
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {fullNames(match, s).map((name, i) => (
                    <Button
                      key={name}
                      label={name}
                      variant="slab"
                      size="sm"
                      selected={chosen[s] === i}
                      className={slabEdge(chosen[s] === i)}
                      onPress={() => setNextServers(s === 0 ? [i, chosen[1]] : [chosen[0], i])}
                      testID={`ref-between-server-${s}-${i}`}
                    />
                  ))}
                </View>
              </View>
            ))
          : null}
        <Text variant="meta" tone="on-slab-muted">
          {copy.startingServerUnchanged}
        </Text>
        <View className="flex-row flex-wrap gap-3">
          <Button label={copy.startGame(score.gameNumber, unitOf(match.rules))} variant="yellow" size="lg" onPress={() => void startNextGame()} testID="ref-start-game" />
          <Button label={copy.later} variant="slab" size="lg" className={slabEdge()} onPress={() => later()} testID="ref-between-later" />
        </View>
      </Panel>
    );
  }

  // ---- the call ----
  const serverName = playerName(match, score.server, rules.format === 'doubles' ? score.servingPlayer : 0);
  const receiverName = playerName(match, other(score.server), rules.format === 'doubles' ? score.receivingPlayer : 0);
  const callSub = locked || over ? (line ?? copy.final) : `${copy.callSub(score.gameNumber, unitOf(match.rules))}. ${copy.serves(serverName, receiverName)}`;
  const callText = over || locked ? copy.final : score.call;

  // ---- the controls ----
  const oneRow = layout === 'row';
  const stepShown = main !== zonesMain;
  // A message from play ("Only confirm once the match is over") must not linger on the Final screen.
  const shownToast = toast && !(over && toast.text === copy.confirmTooEarly) ? toast : null;
  const hint = q.isReadOnly ? copy.hintReadOnly : locked ? copy.hintLocked : over ? copy.hintOver : stepShown ? '' : copy.hint;
  const undoButton = (iconOnly: boolean) => (
    <UndoButton
      label={iconOnly ? copy.undo : undo.text}
      iconOnly={iconOnly}
      className={iconOnly ? undefined : 'flex-[2.2]'}
      disabled={!undo.enabled || locked || q.isReadOnly || q.status === 'conflict' || !q.isReady}
      onPress={() => void doUndo()}
      accessibilityLabel={undo.text}
      testID="ref-undo"
    />
  );
  const undoToButton = (
    <SlabButton label={copy.undoTo} tall={oneRow} onPress={() => setSheet('undoto')} disabled={locked || q.isReadOnly || q.status === 'conflict' || !undo.enabled} testID="ref-undoto" />
  );
  // Below 380 px the clock icon would cut "Time-out" short: the label alone.
  const timeoutButton = <SlabButton label={copy.timeout} icon={width < 380 ? undefined : 'time'} tall={oneRow} onPress={() => setSheet('timeout')} disabled={!canTap} testID="ref-timeout-open" />;
  const moreItems = [
    { label: copy.penalty, onPress: () => setSheet('penalty'), disabled: !canTap, testID: 'ref-penalty' },
    { label: copy.retire, onPress: () => setSheet('retire'), disabled: !canTap, testID: 'ref-retire' },
    {
      label: copy.confirmResult,
      note: copy.confirmTooEarly,
      onPress: () => {
        setSheet(null);
        say(copy.confirmTooEarly);
      },
      disabled: locked,
      testID: 'ref-confirm-early',
    },
  ];
  let controls: React.ReactNode;
  if (locked) {
    controls = (
      <View className="gap-2">
        <SlideToConfirm label={copy.slide} lockedLabel={copy.locked} locked onConfirm={() => undefined} testID="ref-locked" />
        <View className="gap-0.5 border border-slab-line bg-slab-2 px-3 py-2" testID="ref-next">
          <Text variant="meta-strong" tone="on-slab-muted">
            {copy.next}
          </Text>
          {next ? (
            <>
              <Text variant="body-strong" tone="on-slab" numberOfLines={1}>
                {copy.versus(sideName(next, 0), sideName(next, 1))}
              </Text>
              <Text variant="meta" tone="on-slab-muted" numberOfLines={2}>
                {`${next.categoryName}. ${copy.nextLine(formatTime(next.scheduledAt))}`}
              </Text>
            </>
          ) : (
            <Text variant="body" tone="on-slab">
              {copy.nothingNext}
            </Text>
          )}
        </View>
      </View>
    );
  } else if (over) {
    controls = (
      <View className="gap-2">
        <View className="flex-row items-center gap-2">
          {undoButton(true)}
          <SlideToConfirm
            label={copy.slide}
            onConfirm={() => void doConfirm()}
            onKeyboardConfirm={() => q.canConfirm && setSheet('confirm')}
            disabled={!q.canConfirm || confirming}
            testID="ref-slide"
          />
        </View>
        {!q.canConfirm ? (
          <Text variant="meta" tone="on-slab-muted" className="text-center" role="status" testID="ref-slide-wait">
            {copy.slideWait}
          </Text>
        ) : null}
        <View className="flex-row gap-2">{undoToButton}</View>
      </View>
    );
  } else if (compact) {
    // A phone on its side: Undo at the far right, away from the serving zone on the left, as an icon pill
    // with its full name spoken; Penalty, Retire and Confirm under More.
    controls = (
      <View className="flex-row gap-2">
        {timeoutButton}
        {undoToButton}
        <SlabButton label={copy.more} tall onPress={() => setSheet('more')} disabled={q.isReadOnly || locked} testID="ref-more" />
        {undoButton(true)}
      </View>
    );
  } else if (oneRow) {
    // Every control in one row on big screens; a tablet keeps Penalty, Retire and Confirm under More.
    const all = width >= breakpoints.lg;
    controls = (
      <View className="flex-row gap-2">
        {undoButton(false)}
        {timeoutButton}
        {undoToButton}
        {all ? (
          moreItems.map((item) => <SlabButton key={item.testID} label={item.label} onPress={item.onPress} disabled={item.disabled} tall testID={item.testID} />)
        ) : (
          <SlabButton label={copy.more} tall onPress={() => setSheet('more')} disabled={q.isReadOnly || locked} testID="ref-more" />
        )}
      </View>
    );
  } else {
    controls = (
      <View className="gap-2">
        <View className="flex-row">{undoButton(false)}</View>
        <View className="flex-row gap-2">
          {timeoutButton}
          {undoToButton}
          <SlabButton label={copy.more} flex="none" onPress={() => setSheet('more')} disabled={q.isReadOnly || locked} testID="ref-more" />
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-slab" testID="ref-scorer" style={Platform.OS === 'web' ? ({ height: '100%', overflow: 'hidden' } as object) : undefined}>
      {compact && endsDue ? headerWith(<Button label={copy.changeEndsPill} icon="arrow" variant="yellow" size="sm" onPress={() => void endChange()} testID="ref-ends-due" />) : header}
      {strips}
      <Call call={callText} sub={callSub} direction={direction} compact={compact} label={locked || over ? `${copy.final}. ${line ?? ''}` : copy.callLabel(score.call, score.gameNumber, unitOf(match.rules))} />
      {timeoutBar}
      {main}
      {/* The hint line is also where every message shows: it never covers a tap zone, and it keeps at least
          24 px between the zones and the controls, in landscape too. */}
      <View className={cx('items-center justify-center px-4', compact ? 'h-8' : 'h-11')} testID="ref-hint-slot">
        {shownToast ? (
          <Text key={shownToast.id} variant="label-strong" tone={toastTone[shownToast.tone]} role="status" aria-live="polite" numberOfLines={compact ? 1 : 2} className="text-center text-[13px] leading-[17px]" testID="ref-toast">
            {shownToast.text}
          </Text>
        ) : (
          <Text variant="body-sm" tone="on-slab-muted" numberOfLines={compact ? 1 : 2} className="text-center text-[13px] leading-[17px]" testID="ref-hint">
            {hint}
          </Text>
        )}
      </View>
      <View className={cx('w-full self-center px-4 pb-3 md:px-6', wide && 'max-w-[1240px]')}>{controls}</View>
      {menu()}
      <TimeoutSheet visible={sheet === 'timeout'} onClose={() => setSheet(null)} match={match} score={score} rules={rules} send={async (tap) => {
        const refused = await send(tap);
        if (!refused && tap.type === 'timeout') say(copy.timeoutStarted(`${timeoutKindText[tap.kind ?? 'standard']} time-out, ${sideName(match, tap.side)}`), 'ok');
        return refused;
      }} />
      <PenaltySheet visible={sheet === 'penalty'} onClose={() => setSheet(null)} match={match} score={score} preview={q.preview} send={send} onDone={(t) => say(t, 'live')} />
      <RetireSheet visible={sheet === 'retire'} onClose={() => setSheet(null)} match={match} send={send} onDone={(t) => say(t)} />
      <UndoToSheet visible={sheet === 'undoto'} onClose={() => setSheet(null)} match={match} log={q.log} savedCount={q.savedCount} describe={q.describeUndoTo} undoTo={doUndoTo} />
      <MoreSheet visible={sheet === 'more'} onClose={() => setSheet(null)} items={moreItems} />
      <ConfirmDialog visible={sheet === 'confirm'} onClose={() => setSheet(null)} line={line ?? ''} onConfirm={() => void doConfirm()} busy={confirming} />
      <Sheet visible={sheet === 'takeover'} onClose={() => setSheet(null)} title={copy.takeOver} variant="dialog" testID="ref-takeover-sheet">
        <View className="gap-4">
          <Text variant="body" tone="muted">
            {copy.takeOverLead(court)}
          </Text>
          <PinForm court={court} check={(pin) => claimHere(pin)} submitLabel={copy.takeOverStart} />
        </View>
      </Sheet>
      <Sheet visible={sheet === 'pin'} onClose={() => setSheet(null)} title={copy.pinAgainAction} variant="dialog" testID="ref-pin-sheet">
        <PinForm
          court={court}
          onLoggedIn={() => {
            setSheet(null);
            void q.retry();
          }}
        />
      </Sheet>
    </View>
  );
}
