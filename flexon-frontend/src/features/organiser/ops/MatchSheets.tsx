/**
 * The sheets of match control: start with the first server (ORG-006), move with the clash check, the alert
 * count and the lineup window (ORG-007), late-arrival forfeits counted from the call (ORG-008, ORG-066) and
 * correcting a completed result with a reason (ORG-009). Every one calls the API; nothing is decided here.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, useApiQuery, type ApiFailure } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { formatTime } from '@/lib/format';
import { Button, Chip, Field, Select, Seg, Sheet, Text } from '@/ui';

import { useFormErrors } from '../errors';

import { moveSlots, sideNames, versus, type MatchView } from './model';

type SheetBase = { match: MatchView; visible: boolean; onClose: () => void };

function ErrorLine({ text, testID }: { text: string | null; testID?: string }) {
  if (!text) return null;
  return (
    <Text variant="label" tone="live" role="alert" aria-live="assertive" testID={testID}>
      {text}
    </Text>
  );
}

function SidePicker({ match, value, onChange, label, error, testID }: { match: MatchView; value: 0 | 1 | null; onChange: (side: 0 | 1) => void; label: string; error?: string; testID?: string }) {
  const [a, b] = sideNames(match);
  return (
    <View className="gap-1.5">
      <Text variant="label-strong" className="text-[13px]">
        {label}
      </Text>
      <View role="radiogroup" accessibilityLabel={label} className="flex-row flex-wrap gap-2" testID={testID}>
        {([0, 1] as const).map((side) => (
          <Chip key={side} label={side === 0 ? a : b} selected={value === side} onPress={() => onChange(side)} testID={testID ? `${testID}-${side}` : undefined} />
        ))}
      </View>
      {error ? (
        <Text variant="label" tone="live" role="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function StartSheet({ match, visible, onClose, onStarted }: SheetBase & { onStarted: (m: MatchView) => void }) {
  const [a, b] = sideNames(match);
  const [server, setServer] = useState<'0' | '1'>('0');
  const [error, setError] = useState<string | null>(null);
  const start = useApiMutation('matches', 'start');
  const go = async () => {
    setError(null);
    try {
      onStarted(await start.mutateAsync({ matchId: match.id, firstServer: server === '0' ? 0 : 1 }));
    } catch (e) {
      const f = e as ApiFailure;
      setError(f.code === 'conflict' ? orgOps.start.busy : f.message);
    }
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={orgOps.start.title}
      testID="start-sheet"
      footer={<Button label={orgOps.start.confirm} variant="yellow" fullWidth loading={start.isPending} onPress={() => void go()} testID="start-confirm" />}
    >
      <View className="gap-4">
        <Text variant="body">{orgOps.start.lead(match.court)}</Text>
        <View className="gap-1.5">
          <Text variant="label-strong" className="text-[13px]">
            {orgOps.start.serves}
          </Text>
          <Seg<'0' | '1'> options={[{ value: '0', label: a }, { value: '1', label: b }]} value={server} onChange={setServer} accessibilityLabel={orgOps.start.serves} testID="start-server" />
        </View>
        <ErrorLine text={error} testID="start-error" />
      </View>
    </Sheet>
  );
}

export function MoveSheet({ match, visible, onClose, onMoved }: SheetBase & { onMoved: (m: MatchView) => void }) {
  const [at, setAt] = useState<string>(new Date(match.scheduledAt).toISOString());
  const [court, setCourt] = useState<string>(String(match.court));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const courts = useApiQuery('matches', 'listCourts', undefined, { enabled: visible, live: false });
  const changed = at !== new Date(match.scheduledAt).toISOString() || Number(court) !== match.court;
  const input = { matchId: match.id, scheduledAt: at, court: Number(court) };
  const preview = useApiQuery('matches', 'previewMove', input, { enabled: visible && changed, live: false });
  const clashId = preview.data?.clash?.matchId ?? null;
  const clash = useApiQuery('matches', 'get', { matchId: clashId ?? '' }, { enabled: Boolean(clashId), live: false });
  const move = useApiMutation('matches', 'move');

  const confirm = async () => {
    setError(null);
    try {
      onMoved(await move.mutateAsync({ ...input, ...(reason.trim() ? { reason: reason.trim() } : {}) }));
    } catch (e) {
      setError((e as ApiFailure).message);
    }
  };

  const p = preview.data;
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={orgOps.move.title}
      testID="move-sheet"
      footer={<Button label={orgOps.move.confirm} fullWidth loading={move.isPending} disabled={!changed || !p || Boolean(p.clash) || preview.isFetching} onPress={() => void confirm()} testID="move-confirm" />}
    >
      <View className="gap-4">
        <Text variant="body-strong" testID="move-current">
          {orgOps.move.current(formatTime(match.scheduledAt), match.court)}
        </Text>
        <Select
          label={orgOps.move.time}
          options={moveSlots(match.scheduledAt)}
          value={at}
          onChange={(v) => {
            setAt(v);
            setError(null);
          }}
          testID="move-time"
        />
        <Select
          label={orgOps.move.court}
          options={(courts.data ?? [{ number: match.court }]).map((c) => ({ value: String(c.number), label: orgOps.move.courtOption(c.number) }))}
          value={court}
          onChange={(v) => {
            setCourt(v);
            setError(null);
          }}
          testID="move-court"
        />
        <View testID="move-preview" aria-live="polite">
          {!changed ? (
            <Text variant="body-sm" tone="muted">
              {orgOps.move.same}
            </Text>
          ) : preview.isFetching ? (
            <Text variant="body-sm" tone="muted">
              {orgOps.move.checking}
            </Text>
          ) : preview.error ? (
            <ErrorLine text={preview.error.message} />
          ) : p?.clash ? (
            <Text variant="label" tone="live" role="alert" testID="move-clash">
              {orgOps.move.clash(p.clash.reason, clash.data ? `${clash.data.id}, ${versus(clash.data)}, Court ${clash.data.court}` : p.clash.matchId, clash.data ? formatTime(clash.data.scheduledAt) : '')}
            </Text>
          ) : p ? (
            <View className="gap-1">
              {p.tie ? (
                <>
                  <Text variant="body-sm" testID="move-window">
                    {orgOps.move.window(formatTime(p.tie.window.opensAt), formatTime(p.tie.window.closesAt))}
                  </Text>
                  <Text variant="body-sm" tone="muted">
                    {orgOps.move.tieAlert}
                  </Text>
                </>
              ) : (
                <Text variant="body-sm" testID="move-alerts">
                  {orgOps.move.alerts(p.alertCount)}
                </Text>
              )}
            </View>
          ) : null}
        </View>
        <Field label={orgOps.move.reason} value={reason} onChangeText={setReason} maxLength={200} testID="move-reason" />
        <ErrorLine text={error} testID="move-error" />
      </View>
    </Sheet>
  );
}

export function ForfeitSheet({ match, visible, onClose, onDone }: SheetBase & { onDone: (m: MatchView) => void }) {
  const f = match.status === 'called' ? match.forfeit : null;
  const live = match.status === 'live';
  const oneGame = match.rules.bestOf === 1;
  const offered: ('game' | 'match')[] = live ? ['match'] : !f || f.available === 'none' ? [] : f.available === 'match_forfeit' ? (oneGame ? ['match'] : ['match', 'game']) : ['game'];
  const [kind, setKind] = useState<'game' | 'match' | null>(null);
  const chosenKind = kind && offered.includes(kind) ? kind : (offered[0] ?? null);
  const [winner, setWinner] = useState<0 | 1 | null>(null);
  const [reason, setReason] = useState('');
  const [errors, setErrors, clearError] = useFormErrors<'winner' | 'reason' | 'form'>();
  const game = useApiMutation('matches', 'awardGameForfeit');
  const whole = useApiMutation('matches', 'awardMatchForfeit');
  const walkover = useApiMutation('matches', 'awardWalkover');
  const busy = game.isPending || whole.isPending || walkover.isPending;

  const award = async () => {
    const next = { winner: winner === null ? orgOps.forfeit.winnerError : undefined, reason: reason.trim().length < 3 ? orgOps.forfeit.reasonError : undefined };
    setErrors(next);
    if (next.winner || next.reason || winner === null || !chosenKind) return;
    const absent = winner === 0 ? 1 : 0;
    try {
      const m = live
        ? await walkover.mutateAsync({ matchId: match.id, winner, reason: reason.trim() })
        : chosenKind === 'game'
          ? await game.mutateAsync({ matchId: match.id, side: absent, reason: reason.trim() })
          : await whole.mutateAsync({ matchId: match.id, side: absent, reason: reason.trim() });
      onDone(m);
    } catch (e) {
      setErrors({ form: (e as ApiFailure).message });
    }
  };

  const lead = live ? orgOps.forfeit.liveLead : chosenKind === 'game' ? orgOps.forfeit.gameLead : orgOps.forfeit.matchLead;
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={orgOps.forfeit.title}
      testID="forfeit-sheet"
      footer={offered.length ? <Button label={orgOps.forfeit.confirm} variant="danger" fullWidth loading={busy} onPress={() => void award()} testID="forfeit-confirm" /> : undefined}
    >
      {offered.length === 0 ? (
        <Text variant="body" testID="forfeit-unavailable">
          {match.status === 'scheduled' || !f ? orgOps.forfeit.notCalled : orgOps.forfeit.notYet(formatTime(f.gameForfeitAt ?? f.matchForfeitAt))}
        </Text>
      ) : (
        <View className="gap-4">
          <Text variant="body">{lead}</Text>
          {offered.length > 1 && chosenKind ? (
            <View className="gap-1.5">
              <Text variant="label-strong" className="text-[13px]">
                {orgOps.forfeit.kind}
              </Text>
              <Seg<'game' | 'match'>
                options={offered.map((k) => ({ value: k, label: k === 'game' ? orgOps.forfeit.game : orgOps.forfeit.match }))}
                value={chosenKind}
                onChange={setKind}
                accessibilityLabel={orgOps.forfeit.kind}
                testID="forfeit-kind"
              />
            </View>
          ) : null}
          <SidePicker
            match={match}
            value={winner}
            onChange={(side) => {
              setWinner(side);
              clearError('winner', 'form');
            }}
            label={orgOps.forfeit.winner} error={errors.winner} testID="forfeit-winner" />
          <Field
            label={orgOps.forfeit.reason}
            value={reason}
            onChangeText={(v) => {
              setReason(v);
              clearError('reason', 'form');
            }}
            error={errors.reason} maxLength={200} testID="forfeit-reason" />
          <ErrorLine text={errors.form ?? null} testID="forfeit-error" />
        </View>
      )}
    </Sheet>
  );
}

export function CorrectSheet({ match, visible, onClose, onDone }: SheetBase & { onDone: (m: MatchView) => void }) {
  const [a, b] = sideNames(match);
  const start = (match.result?.games ?? match.score.games).map(([x, y]) => [String(x), String(y)] as [string, string]);
  const [rows, setRows] = useState<[string, string][]>(start.length ? start : [['', '']]);
  const [reason, setReason] = useState('');
  const [errors, setErrors, clearError] = useFormErrors<'reason' | 'form'>();
  const correct = useApiMutation('matches', 'correctResult');

  const set = (i: number, side: 0 | 1, v: string) => {
    clearError('form');
    setRows((r) => r.map((row, j) => (j === i ? ((side === 0 ? [v.replace(/\D/g, ''), row[1]] : [row[0], v.replace(/\D/g, '')]) as [string, string]) : row)));
  };
  const save = async () => {
    const next = { reason: reason.trim().length < 3 ? orgOps.correct.reasonError : undefined };
    const gamesIn = rows.map(([x, y]) => [Number(x), Number(y)] as [number, number]);
    const bad = rows.some(([x, y]) => x === '' || y === '');
    setErrors({ ...next, form: bad ? orgOps.correct.invalid : undefined });
    if (next.reason || bad) return;
    try {
      onDone(await correct.mutateAsync({ matchId: match.id, games: gamesIn, reason: reason.trim() }));
    } catch (e) {
      const f = e as ApiFailure;
      setErrors({ form: f.code === 'validation' && f.field !== 'reason' ? orgOps.correct.invalid : f.message });
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={orgOps.correct.title}
      testID="correct-sheet"
      footer={<Button label={orgOps.correct.save} fullWidth loading={correct.isPending} onPress={() => void save()} testID="correct-save" />}
    >
      <View className="gap-4">
        <Text variant="body" tone="muted">
          {orgOps.correct.lead}
        </Text>
        {rows.map((row, i) => (
          <View key={i} className="gap-1.5" testID={`correct-game-${i + 1}`}>
            <Text variant="label-strong" className="text-[13px]">
              {orgOps.correct.game(i + 1)}
            </Text>
            <View className="flex-row gap-3">
              {([0, 1] as const).map((side) => (
                <View key={side} className="min-w-0 flex-1">
                  <Field
                    label={orgOps.correct.side(side === 0 ? a : b, i + 1)}
                    value={row[side]}
                    onChangeText={(v) => set(i, side, v)}
                    inputMode="numeric"
                    keyboardType="number-pad"
                    maxLength={2}
                    testID={`correct-${i + 1}-${side}`}
                  />
                </View>
              ))}
            </View>
          </View>
        ))}
        <View className="flex-row flex-wrap gap-2">
          {rows.length < match.rules.bestOf ? <Button label={orgOps.correct.addGame} variant="outline" size="sm" icon="plus" onPress={() => setRows((r) => [...r, ['', '']])} testID="correct-add" /> : null}
          {rows.length > 1 ? <Button label={orgOps.correct.removeGame} variant="ghost" size="sm" onPress={() => setRows((r) => r.slice(0, -1))} testID="correct-remove" /> : null}
        </View>
        <Field
          label={orgOps.correct.reason}
          value={reason}
          onChangeText={(v) => {
            setReason(v);
            clearError('reason', 'form');
          }}
          error={errors.reason} maxLength={200} testID="correct-reason" />
        <ErrorLine text={errors.form ?? null} testID="correct-error" />
      </View>
    </Sheet>
  );
}

/** ORG-075: stops play on a live match with a reason; the score, server and time-outs are kept. */
export function SuspendSheet({ match, visible, onClose, onDone }: SheetBase & { onDone: (m: MatchView) => void }) {
  const [reason, setReason] = useState('');
  const [errors, setErrors, clearError] = useFormErrors<'reason' | 'form'>();
  const suspend = useApiMutation('matches', 'suspend');
  const change = (v: string) => {
    setReason(v);
    clearError('reason', 'form');
  };
  const go = async () => {
    if (reason.trim().length < 3) return setErrors({ reason: orgOps.suspend.reasonError });
    try {
      onDone(await suspend.mutateAsync({ matchId: match.id, reason: reason.trim() }));
    } catch (e) {
      setErrors({ form: (e as ApiFailure).message });
    }
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={orgOps.suspend.title}
      testID="suspend-sheet"
      footer={<Button label={orgOps.suspend.confirm} variant="danger" fullWidth loading={suspend.isPending} onPress={() => void go()} testID="suspend-confirm" />}
    >
      <View className="gap-4">
        <Text variant="body">{orgOps.suspend.lead}</Text>
        <View role="radiogroup" accessibilityLabel={orgOps.suspend.quick} className="flex-row flex-wrap gap-2" testID="suspend-quick">
          {orgOps.suspend.reasons.map((r) => (
            <Chip key={r} label={r} selected={reason === r} onPress={() => change(r)} />
          ))}
        </View>
        <Field label={orgOps.suspend.reason} value={reason} onChangeText={change} error={errors.reason} maxLength={200} testID="suspend-reason" />
        <ErrorLine text={errors.form ?? null} testID="suspend-error" />
      </View>
    </Sheet>
  );
}

const EXTEND_OPTIONS = [5, 10, 15, 20] as const;
const plusMinutes = (instant: string, minutes: number) => new Date(Date.parse(instant) + minutes * 60_000).toISOString();

/** ORG-066 step 5, D-22, 16.M: gives a called side more time; both forfeit steps move by the extension. */
export function ExtendSheet({ match, visible, onClose, onDone }: SheetBase & { onDone: (m: MatchView) => void }) {
  const f = match.forfeit;
  const current = match.callExtendedMinutes;
  const [minutes, setMinutes] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [errors, setErrors, clearError] = useFormErrors<'minutes' | 'form'>();
  const extend = useApiMutation('matches', 'extendCall');
  // The first forfeit step without any extension: the time the API answers less what is already given.
  const baseAt = f ? plusMinutes(f.gameForfeitAt ?? f.matchForfeitAt, -current) : null;
  const go = async () => {
    if (minutes === null) return setErrors({ minutes: orgOps.extend.pickError });
    try {
      onDone(await extend.mutateAsync({ matchId: match.id, extendedMinutes: minutes, ...(reason.trim() ? { reason: reason.trim() } : {}) }));
    } catch (e) {
      setErrors({ form: (e as ApiFailure).message });
    }
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={orgOps.extend.title}
      testID="extend-sheet"
      footer={<Button label={orgOps.extend.confirm} fullWidth loading={extend.isPending} onPress={() => void go()} testID="extend-confirm" />}
    >
      <View className="gap-4">
        <Text variant="body">{current > 0 ? orgOps.extend.leadExtended(current) : orgOps.extend.lead}</Text>
        <View className="gap-1.5">
          <Text variant="label-strong" className="text-[13px]">
            {orgOps.extend.newTime}
          </Text>
          <View role="radiogroup" accessibilityLabel={orgOps.extend.newTime} className="flex-row flex-wrap gap-2" testID="extend-options">
            {EXTEND_OPTIONS.map((n) => (
              <Chip
                key={n}
                label={baseAt ? orgOps.extend.option(formatTime(plusMinutes(baseAt, n)), n) : orgOps.extend.minutes(n)}
                selected={minutes === n}
                onPress={() => {
                  setMinutes(n);
                  clearError('minutes', 'form');
                }}
                testID={`extend-${n}`}
              />
            ))}
          </View>
          {errors.minutes ? (
            <Text variant="label" tone="live" role="alert">
              {errors.minutes}
            </Text>
          ) : null}
        </View>
        <Field label={orgOps.extend.reason} value={reason} onChangeText={setReason} maxLength={200} testID="extend-reason" />
        <ErrorLine text={errors.form ?? null} testID="extend-error" />
      </View>
    </Sheet>
  );
}
