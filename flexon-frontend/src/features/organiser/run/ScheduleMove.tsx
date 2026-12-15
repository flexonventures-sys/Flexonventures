/**
 * Move sheets of the Schedule tab: a slot of the unpublished draft (ORG-042: clashes are warned about and the
 * organiser decides), and a published match (ORG-043: the API's own preview names the clash and the alerts).
 */
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, useApiQuery } from '@/api/hooks';
import { run } from '@/copy/organiser-run';
import { formatDate, formatTime } from '@/lib/format';
import { Button, Chip, Sheet, Text } from '@/ui';

import { Note, reasonOf, type DraftSlot, type MatchView, type ScheduleDraft, type TournamentView } from './shared';
import { clock12, clocksFrom, datesBetween, instantAt, overlaps, venueClock, venueDate } from './time';

type Slot = { date: string; clock: string; court: number };

function SlotPicker({ tournament, value, onChange, step, first }: { tournament: TournamentView; value: Slot; onChange: (p: Slot) => void; step: number; first: string }) {
  const dates = datesBetween(tournament.startsOn, tournament.endsOn);
  const clocks = useMemo(() => {
    // The day's hours (from the first match time to the end of play), in steps of the slot length.
    const list = clocksFrom(first, step);
    return list.includes(value.clock) ? list : [...list, value.clock].sort();
  }, [first, step, value.clock]);
  return (
    <View className="gap-4">
      <View>
        <Text variant="label" className="mb-2">
          {run.move.day}
        </Text>
        <View role="radiogroup" accessibilityLabel={run.move.day} className="flex-row flex-wrap gap-2">
          {dates.map((d) => (
            <Chip key={d} label={formatDate(d)} selected={d === value.date} onPress={() => onChange({ ...value, date: d })} testID={`move-day-${d}`} />
          ))}
        </View>
      </View>
      <View>
        <Text variant="label" className="mb-2">
          {run.move.time}
        </Text>
        <View role="radiogroup" accessibilityLabel={run.move.time} className="flex-row flex-wrap gap-2">
          {clocks.map((c) => (
            <Chip key={c} label={clock12(c)} selected={c === value.clock} onPress={() => onChange({ ...value, clock: c })} testID={`move-time-${c}`} />
          ))}
        </View>
      </View>
      <View>
        <Text variant="label" className="mb-2">
          {run.move.court}
        </Text>
        <View role="radiogroup" accessibilityLabel={run.move.court} className="flex-row flex-wrap gap-2">
          {Array.from({ length: tournament.courtCount }, (_, i) => i + 1).map((n) => (
            <Chip key={n} label={run.schedule.court(n)} selected={n === value.court} onPress={() => onChange({ ...value, court: n })} testID={`move-court-${n}`} />
          ))}
        </View>
      </View>
    </View>
  );
}

const sides = (s: { sideNames: readonly [string | null, string | null] }) => `${s.sideNames[0] ?? run.schedule.tbd} ${run.league.v} ${s.sideNames[1] ?? run.schedule.tbd}`;

/** The clash a move of a draft slot would cause, in words; null when the slot is free. */
function draftClash(draft: ScheduleDraft, slot: DraftSlot, startsAt: string, court: number): string | null {
  const endsAt = new Date(Date.parse(startsAt) + draft.matchMinutes * 60_000).toISOString();
  const others = draft.slots.filter((s) => s.fixtureId !== slot.fixtureId && overlaps(startsAt, endsAt, s.startsAt, s.endsAt));
  const onCourt = others.find((s) => s.court === court);
  if (onCourt) return run.move.clashCourt(sides(onCourt));
  for (const other of others) {
    const shared = slot.participants.filter((p) => other.participants.includes(p));
    if (shared.length === 0) continue;
    const who = slot.participants.slice(0, 1).some((p) => shared.includes(p)) ? slot.sideNames[0] : slot.sideNames[1];
    const them = other.sideNames.find((n) => n !== who) ?? run.schedule.tbd;
    return run.move.clashPlayer(who ?? run.schedule.tbd, them);
  }
  return null;
}

export function MoveSlotSheet({ tournament, draft, slot, onClose, onDone }: { tournament: TournamentView; draft: ScheduleDraft; slot: DraftSlot; onClose: () => void; onDone: (m: string) => void }) {
  const [pick, setPick] = useState<Slot>({ date: venueDate(slot.startsAt), clock: venueClock(slot.startsAt), court: slot.court });
  const [asked, setAsked] = useState<string | null>(null);
  const move = useApiMutation('schedule', 'moveSlot');
  const startsAt = instantAt(pick.date, pick.clock);
  const clash = draftClash(draft, slot, startsAt, pick.court);
  const same = startsAt === slot.startsAt && pick.court === slot.court;
  const go = () => {
    if (same) return onDone(run.move.nothing);
    if (clash && asked !== `${startsAt}-${pick.court}`) return setAsked(`${startsAt}-${pick.court}`);
    move.mutate(
      { tournamentId: tournament.id, fixtureId: slot.fixtureId, startsAt, court: pick.court },
      {
        onSuccess: () => {
          onDone(run.move.moved(sides(slot), `${formatDate(startsAt)}, ${formatTime(startsAt)}, ${run.schedule.court(pick.court)}`));
          onClose();
        },
        onError: (e) => onDone(reasonOf(e)),
      },
    );
  };
  const confirming = clash !== null && asked === `${startsAt}-${pick.court}`;
  return (
    <Sheet
      visible
      onClose={onClose}
      title={run.move.title}
      testID="move-slot-sheet"
      footer={<Button label={confirming ? run.move.anyway : run.move.submit} variant={confirming ? 'danger' : 'primary'} fullWidth loading={move.isPending} onPress={go} testID="move-submit" />}
    >
      <Text variant="body-strong" className="mb-1">
        {sides(slot)}
      </Text>
      <Text variant="meta" tone="muted" className="mb-4" numeric>
        {`${formatDate(slot.startsAt)}, ${formatTime(slot.startsAt)}, ${run.schedule.court(slot.court)}`}
      </Text>
      <SlotPicker tournament={tournament} value={pick} onChange={(p) => (setPick(p), setAsked(null))} step={draft.matchMinutes} first={draft.firstMatchTime} />
      {clash ? (
        <Note tone="warn" className="mt-4" testID="move-clash">
          {confirming ? `${clash} ${run.move.ask}` : clash}
        </Note>
      ) : null}
      <Text variant="meta" tone="muted" className="mt-3">
        {run.move.noAlerts}
      </Text>
    </Sheet>
  );
}

export function MoveMatchSheet({ tournament, match, onClose, onDone }: { tournament: TournamentView; match: MatchView; onClose: () => void; onDone: (m: string) => void }) {
  const [pick, setPick] = useState<Slot>({ date: venueDate(match.scheduledAt), clock: venueClock(match.scheduledAt), court: match.court });
  const scheduledAt = instantAt(pick.date, pick.clock);
  const input = { matchId: match.id, scheduledAt, court: pick.court };
  const preview = useApiQuery('matches', 'previewMove', input, { live: false });
  const move = useApiMutation('matches', 'move');
  const clash = preview.data?.clash ?? null;
  const other = useApiQuery('matches', 'get', { matchId: clash?.matchId ?? '' }, { enabled: clash !== null, live: false });
  const otherName = other.data ? sides(other.data) : (clash?.matchId ?? '');
  const go = () =>
    move.mutate(input, {
      onSuccess: (m) => {
        onDone(run.move.moved(sides(m), `${formatDate(m.scheduledAt)}, ${formatTime(m.scheduledAt)}, ${run.schedule.court(m.court)}`));
        onClose();
      },
      onError: (e) => onDone(reasonOf(e)),
    });
  return (
    <Sheet
      visible
      onClose={onClose}
      title={run.move.title}
      testID="move-match-sheet"
      footer={<Button label={run.move.submit} variant="primary" fullWidth loading={move.isPending} disabled={clash !== null || preview.data?.isChange === false || preview.isError} onPress={go} testID="move-submit" />}
    >
      <Text variant="body-strong" className="mb-1">
        {sides(match)}
      </Text>
      <Text variant="meta" tone="muted" className="mb-4" numeric>
        {`${match.categoryName}, ${formatDate(match.scheduledAt)}, ${formatTime(match.scheduledAt)}, ${run.schedule.court(match.court)}`}
      </Text>
      <SlotPicker tournament={tournament} value={pick} onChange={setPick} step={tournament.format.matchMinutes} first={tournament.format.firstMatchTime} />
      <View className="mt-4" role="status">
        {preview.isError ? (
          <Note tone="warn" testID="move-clash">
            {preview.error.code === 'match_locked' || preview.error.code === 'invalid_state' ? run.move.locked : reasonOf(preview.error)}
          </Note>
        ) : clash ? (
          <Note tone="warn" testID="move-clash">
            {clash.reason === 'court' ? run.move.clashCourt(otherName) : run.move.clashPlayer(sides(match), otherName)}
          </Note>
        ) : preview.data && !preview.data.isChange ? (
          <Text variant="meta" tone="muted">
            {run.move.nothing}
          </Text>
        ) : preview.data ? (
          <Text variant="meta" tone="muted" testID="move-alerts">
            {run.move.alerts(preview.data.alertCount)}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

/** A league tie (production): its matches and lineup window move with it, and both owners are alerted. */
export function MoveTieSheet({ tournament, tie, title, onClose, onDone }: { tournament: TournamentView; tie: { id: string; startsAt: string; court: number }; title: string; onClose: () => void; onDone: (m: string) => void }) {
  const [pick, setPick] = useState<Slot>({ date: venueDate(tie.startsAt), clock: venueClock(tie.startsAt), court: tie.court });
  const startsAt = instantAt(pick.date, pick.clock);
  const move = useApiMutation('teams', 'moveTie');
  const same = startsAt === tie.startsAt && pick.court === tie.court;
  const [error, setError] = useState<string | null>(null);
  const go = () =>
    move.mutate(
      { tieId: tie.id, startsAt, court: pick.court },
      {
        onSuccess: (t) => {
          onDone(run.move.moved(title, `${formatDate(t.startsAt)}, ${formatTime(t.startsAt)}, ${run.schedule.court(t.court)}`));
          onClose();
        },
        onError: (e) => setError(e.code === 'schedule_clash' ? run.move.tieClash : reasonOf(e)),
      },
    );
  return (
    <Sheet
      visible
      onClose={onClose}
      title={run.move.tieTitle}
      testID="move-tie-sheet"
      footer={<Button label={run.move.submit} variant="primary" fullWidth loading={move.isPending} disabled={same} onPress={go} testID="move-tie-submit" />}
    >
      <Text variant="body-strong" className="mb-1">
        {title}
      </Text>
      <Text variant="meta" tone="muted" className="mb-4" numeric>
        {`${formatDate(tie.startsAt)}, ${formatTime(tie.startsAt)}, ${run.schedule.court(tie.court)}`}
      </Text>
      <SlotPicker tournament={tournament} value={pick} onChange={(p) => (setPick(p), setError(null))} step={tournament.format.matchMinutes} first={tournament.format.firstMatchTime} />
      <View className="mt-4" role="status">
        {error ? (
          <Note tone="warn" testID="move-tie-error">
            {error}
          </Note>
        ) : same ? (
          <Text variant="meta" tone="muted">
            {run.move.nothing}
          </Text>
        ) : (
          <Text variant="meta" tone="muted">
            {run.move.tieAlerts}
          </Text>
        )}
      </View>
    </Sheet>
  );
}
