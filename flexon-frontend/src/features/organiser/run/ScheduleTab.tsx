/**
 * Schedule tab (ORG-041 to ORG-043, ORG-078): build from the first match time, the match length, the courts and
 * the minimum rest; move any slot with clash warnings; publish; then the published list with Move, Live and
 * Done. Phones get a list by day; from xl a court-by-time grid. A league's schedule is its ties (ORG-044).
 */
import { useMemo, useState, type ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { useApiInfiniteQuery, useApiMutation, useApiQuery } from '@/api/hooks';
import { run } from '@/copy/organiser-run';
import { formatDate, formatTime } from '@/lib/format';
import { breakpoints } from '@/theme';
import { Button, Chip, Seg, Sheet, Tag, Text } from '@/ui';

import { LeagueTies } from './League';
import { PrintSchedule, PrintScoresheet } from './print';
import { MoveMatchSheet, MoveSlotSheet } from './ScheduleMove';
import { Failed, Loading, Note, TabHead, reasonOf, roundText, useAll, useNotice, useTournament, type DraftSlot, type MatchView, type ScheduleDraft, type TournamentView } from './shared';
import { clock12, venueDate } from './time';

type Show = (message: string, tone?: 'ok' | 'live') => void;
const FIRST = ['08:00', '08:30', '09:00', '09:30', '10:00'];
const LENGTHS = [20, 30, 40, 45];
const RESTS = [0, 10, 15, 20];

/** A row or a grid cell of the schedule: time, the two sides, court, category and round, and its controls. */
type Item = { id: string; startsAt: string; court: number; a: string; b: string; meta: string; status: MatchView['status'] | 'draft'; move?: () => void; sheet?: () => void };

function StatusTag({ status }: { status: Item['status'] }) {
  if (status === 'live') return <Tag label={run.schedule.live} tone="live" />;
  if (status === 'completed') return <Tag label={run.schedule.done} tone="ok" />;
  if (status === 'called') return <Tag label={run.schedule.called} tone="open" />;
  return null;
}

function Controls({ item }: { item: Item }) {
  const locked = item.status === 'live' || item.status === 'completed';
  return (
    <View className="flex-row items-center gap-1.5">
      <StatusTag status={item.status} />
      {item.status === 'completed' && item.sheet ? <Button label={run.schedule.scoresheet} size="sm" variant="ghost" onPress={item.sheet} testID={`sheet-${item.id}`} /> : null}
      {item.move && !locked ? <Button label={run.schedule.move} size="sm" variant="outline" accessibilityLabel={run.schedule.moveLabel(`${item.a} v ${item.b}`)} onPress={item.move} testID={`move-${item.id}`} /> : null}
    </View>
  );
}

function List({ items }: { items: Item[] }) {
  const days = useMemo(() => groupBy(items, (i) => venueDate(i.startsAt)), [items]);
  return (
    <View testID="schedule-list">
      {days.map(([day, list]) => (
        <View key={day} className="mb-6">
          <Text variant="card" heading={3} className="mb-1">
            {formatDate(day)}
          </Text>
          <View role="list">
            {list.map((item) => (
              <View key={item.id} role="listitem" testID={`slot-${item.id}`} className="min-h-[64px] flex-row flex-wrap items-center gap-x-3 gap-y-1 border-b border-line-soft py-2.5">
                <Text variant="display-sm" className="w-[68px]" testID={`slot-time-${item.id}`}>
                  {formatTime(item.startsAt)}
                </Text>
                <View className="min-w-0 flex-1">
                  <Text variant="body-strong" numberOfLines={2} testID={`slot-sides-${item.id}`}>{`${item.a} v ${item.b}`}</Text>
                  <Text variant="meta" tone="muted" numberOfLines={2} testID={`slot-meta-${item.id}`}>
                    {`${run.schedule.court(item.court)}, ${item.meta}`}
                  </Text>
                </View>
                {/* Phones: the controls go under the sides, so names and the court are never cut. */}
                <View className="w-full flex-row justify-end md:w-auto">
                  <Controls item={item} />
                </View>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

/** From xl: one day at a time, courts across, times down. */
function Grid({ items, courts }: { items: Item[]; courts: number }) {
  const days = useMemo(() => groupBy(items, (i) => venueDate(i.startsAt)), [items]);
  const [day, setDay] = useState<string | null>(null);
  // The day with a match on court opens first: on a matchday that is today.
  const liveDay = days.find(([, list]) => list.some((i) => i.status === 'live' || i.status === 'called'))?.[0];
  const current = days.find(([d]) => d === (day ?? liveDay)) ?? days[0];
  if (!current) return null;
  const times = groupBy(current[1], (i) => i.startsAt);
  return (
    <View testID="schedule-grid">
      <View role="radiogroup" accessibilityLabel={run.move.day} className="mb-3 flex-row gap-2">
        {days.map(([d]) => (
          <Chip key={d} label={formatDate(d)} selected={d === current[0]} onPress={() => setDay(d)} testID={`grid-day-${d}`} />
        ))}
      </View>
      <View role="table" className="border-t border-line">
        <View role="row" className="flex-row border-b border-line">
          <View className="w-[96px]" />
          {Array.from({ length: courts }, (_, c) => (
            <Text key={c} role="columnheader" variant="meta-strong" tone="muted" className="flex-1 px-2 py-2">
              {run.schedule.court(c + 1)}
            </Text>
          ))}
        </View>
        {times.map(([time, list]) => (
          <View key={time} role="row" className="flex-row border-b border-line-soft">
            <Text role="rowheader" variant="display-sm" className="w-[96px] py-3">
              {formatTime(time)}
            </Text>
            {Array.from({ length: courts }, (_, c) => {
              const here = list.filter((i) => i.court === c + 1);
              return (
                <View key={c} role="cell" className="flex-1 gap-1 p-1">
                  {here.length > 1 ? <Tag label={run.schedule.clashTag} tone="live" /> : null}
                  {here.map((item) => (
                    <View key={item.id} testID={`cell-${item.id}`} className="gap-1 bg-surface p-2">
                      <Text variant="label-strong" numberOfLines={2}>{`${item.a} v ${item.b}`}</Text>
                      <Text variant="meta" tone="muted" numberOfLines={1}>
                        {item.meta}
                      </Text>
                      <Controls item={item} />
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

function groupBy<T>(list: readonly T[], key: (t: T) => string): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const item of list) map.set(key(item), [...(map.get(key(item)) ?? []), item]);
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function Board({ items, courts }: { items: Item[]; courts: number }) {
  const { width } = useWindowDimensions();
  return width >= breakpoints.xl ? <Grid items={items} courts={courts} /> : <List items={items} />;
}

function Option({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="lg:flex-1">
      <Text variant="label" className="mb-2">
        {label}
      </Text>
      {children}
    </View>
  );
}

function Draft({ tournament, show }: { tournament: TournamentView; show: Show }) {
  const draftQ = useApiQuery('schedule', 'getDraft', { tournamentId: tournament.id });
  const build = useApiMutation('schedule', 'build');
  const publish = useApiMutation('schedule', 'publish');
  const [first, setFirst] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [rest, setRest] = useState<number | null>(null);
  const [moving, setMoving] = useState<DraftSlot | null>(null);
  const [asking, setAsking] = useState(false);
  const [printing, setPrinting] = useState(false);
  const draft: ScheduleDraft | null = draftQ.data ?? null;
  const drawDone = tournament.progress.steps.find((s) => s.key === 'make_draw')?.state === 'done';
  const f = first ?? draft?.firstMatchTime ?? tournament.format.firstMatchTime;
  const m = minutes ?? draft?.matchMinutes ?? tournament.format.matchMinutes;
  const r = rest ?? draft?.minRestMinutes ?? 10;
  const categoryName = (id: string) => tournament.categories.find((c) => c.id === id)?.name ?? '';

  const doBuild = (next: { f?: string; m?: number; r?: number } = {}) =>
    build.mutate(
      { tournamentId: tournament.id, firstMatchTime: next.f ?? f, matchMinutes: next.m ?? m, minRestMinutes: next.r ?? r },
      { onSuccess: (d) => show(run.schedule.summary(tournament.courtCount, d.slots.length, new Set(d.slots.map((s) => s.startsAt)).size)), onError: (e) => show(reasonOf(e), 'live') },
    );
  // With a draft on screen a changed setting builds again, so the times and the summary follow at once.
  const change = (next: { f?: string; m?: number; r?: number }) => {
    if (next.f) setFirst(next.f);
    if (next.m) setMinutes(next.m);
    if (next.r !== undefined) setRest(next.r);
    if (draft) doBuild(next);
  };

  if (!drawDone) return <Note tone="warn" testID="schedule-gate">{run.schedule.gate}</Note>;
  if (draftQ.isPending) return <Loading />;
  if (draftQ.isError) return <Failed error={draftQ.error} onRetry={() => void draftQ.refetch()} />;
  const rounds = draft ? new Set(draft.slots.map((s) => s.startsAt)).size : 0;
  const blocking = draft?.clashes.filter((c) => c.type === 'court' || c.type === 'participant') ?? [];
  const items: Item[] = (draft?.slots ?? [])
    .slice()
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.court - b.court)
    .map((s) => ({ id: s.fixtureId.replace(/[^a-z0-9-]/gi, '-'), startsAt: s.startsAt, court: s.court, a: s.sideNames[0] ?? run.schedule.tbd, b: s.sideNames[1] ?? run.schedule.tbd, meta: `${categoryName(s.categoryId)}, ${roundText(s.round)}`, status: 'draft', move: () => setMoving(s) }));

  return (
    <View testID="schedule-draft">
      <View className="gap-4 lg:flex-row">
        <Option label={run.schedule.firstMatch}>
          <View role="radiogroup" accessibilityLabel={run.schedule.firstMatch} className="flex-row flex-wrap gap-2">
            {FIRST.map((c) => (
              <Chip key={c} label={clock12(c)} selected={c === f} onPress={() => change({ f: c })} testID={`first-${c}`} />
            ))}
          </View>
        </Option>
        <Option label={run.schedule.length}>
          <Seg<string> testID="length-seg" accessibilityLabel={run.schedule.length} value={String(m)} onChange={(v) => change({ m: Number(v) })} options={LENGTHS.map((n) => ({ value: String(n), label: run.schedule.minutes(n) }))} />
        </Option>
        <Option label={run.schedule.rest}>
          <Seg<string> testID="rest-seg" accessibilityLabel={run.schedule.rest} value={String(r)} onChange={(v) => change({ r: Number(v) })} options={RESTS.map((n) => ({ value: String(n), label: run.schedule.minutes(n) }))} />
        </Option>
      </View>
      <View className="mt-4 flex-row flex-wrap gap-2">
        <Button label={draft ? run.schedule.rebuild : run.schedule.build} variant={draft ? 'outline' : 'primary'} loading={build.isPending} onPress={() => doBuild()} testID="schedule-build" />
        {draft ? <Button label={run.schedule.publish} variant="primary" onPress={() => setAsking(true)} testID="schedule-publish" /> : null}
        {draft ? <Button label={run.schedule.print} variant="ghost" onPress={() => setPrinting(true)} testID="print-schedule" /> : null}
      </View>
      {draft ? (
        <View className="mt-5 gap-2">
          <View className="flex-row flex-wrap items-center gap-2">
            <Tag label={run.schedule.draft} tone="line" />
            <Text variant="body-strong" numeric testID="schedule-summary">
              {run.schedule.summary(tournament.courtCount, draft.slots.length, rounds)}
            </Text>
          </View>
          {draft.unscheduled.length > 0 ? <Note tone="warn">{run.schedule.unscheduled(draft.unscheduled.length)}</Note> : null}
          <Text variant="label" tone={blocking.length > 0 ? 'live' : 'muted'} testID="schedule-clashes">
            {blocking.length > 0 ? run.schedule.clashes(blocking.length) : run.schedule.noClash}
          </Text>
        </View>
      ) : (
        <Note className="mt-5" testID="schedule-empty">
          {run.schedule.empty}
        </Note>
      )}
      {draft ? (
        <View className="mt-4">
          <Board items={items} courts={tournament.courtCount} />
        </View>
      ) : null}
      {moving && draft ? <MoveSlotSheet tournament={tournament} draft={draft} slot={moving} onClose={() => setMoving(null)} onDone={(msg) => show(msg)} /> : null}
      {printing ? <PrintSchedule tournament={tournament} draft={draft} onClose={() => setPrinting(false)} /> : null}
      <Sheet
        visible={asking}
        variant="dialog"
        onClose={() => setAsking(false)}
        title={run.schedule.publishTitle}
        testID="publish-sheet"
        footer={
          <Button
            label={run.schedule.publishConfirm}
            variant="primary"
            fullWidth
            loading={publish.isPending}
            testID="publish-confirm"
            onPress={() =>
              publish.mutate(
                { tournamentId: tournament.id },
                {
                  onSuccess: (p) => {
                    setAsking(false);
                    show(run.schedule.publishedCount(p.matchCount));
                  },
                  onError: (e) => {
                    setAsking(false);
                    show(reasonOf(e), 'live');
                  },
                },
              )
            }
          />
        }
      >
        <Text variant="body">{run.schedule.publishBody}</Text>
      </Sheet>
    </View>
  );
}

/** A league's schedule is its ties: once they are made, Publish puts them and the table on FLEXON PLAY. */
function LeaguePublish({ tournament, show }: { tournament: TournamentView; show: Show }) {
  const publish = useApiMutation('schedule', 'publish');
  const [asking, setAsking] = useState(false);
  const at = tournament.schedulePublishedAt;
  if (at)
    return (
      <View className="mb-4 flex-row flex-wrap items-center gap-2" testID="schedule-published">
        <Tag label={run.schedule.published} tone="ok" testID="schedule-state" />
        <Text variant="label" tone="muted" numeric>
          {run.schedule.publishedAt(`${formatDate(at)}, ${formatTime(at)}`)}
        </Text>
      </View>
    );
  return (
    <View className="mb-4 gap-3" testID="league-publish">
      <Note tone="warn">{run.league.notPublished}</Note>
      <View className="flex-row">
        <Button label={run.schedule.publish} variant="primary" size="sm" onPress={() => setAsking(true)} testID="schedule-publish" />
      </View>
      <Sheet
        visible={asking}
        variant="dialog"
        onClose={() => setAsking(false)}
        title={run.schedule.publishTitle}
        testID="publish-sheet"
        footer={
          <Button
            label={run.schedule.publishConfirm}
            variant="primary"
            fullWidth
            loading={publish.isPending}
            testID="publish-confirm"
            onPress={() =>
              publish.mutate(
                { tournamentId: tournament.id },
                {
                  onSuccess: (p) => {
                    setAsking(false);
                    show(run.schedule.publishedCount(p.matchCount));
                  },
                  onError: (e) => {
                    setAsking(false);
                    show(reasonOf(e), 'live');
                  },
                },
              )
            }
          />
        }
      >
        <Text variant="body">{run.league.publishBody}</Text>
      </Sheet>
    </View>
  );
}

function Published({ tournament, show }: { tournament: TournamentView; show: Show }) {
  const q = useApiInfiniteQuery('matches', 'list', { tournamentId: tournament.id, limit: 100 });
  const matches = useAll(q);
  const [moving, setMoving] = useState<MatchView | null>(null);
  const [sheet, setSheet] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const items: Item[] = useMemo(
    () =>
      matches
        .slice()
        .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt) || a.court - b.court)
        .map((mv) => ({ id: mv.id, startsAt: mv.scheduledAt, court: mv.court, a: mv.sideNames[0] ?? run.schedule.tbd, b: mv.sideNames[1] ?? run.schedule.tbd, meta: `${mv.categoryName}, ${roundText(mv.round)}`, status: mv.status, move: () => setMoving(mv), sheet: () => setSheet(mv.id) })),
    [matches],
  );
  return (
    <View testID="schedule-published">
      <View className="mb-4 flex-row flex-wrap items-center gap-2">
        <Tag label={run.schedule.published} tone="ok" testID="schedule-state" />
        {tournament.schedulePublishedAt ? (
          <Text variant="label" tone="muted" numeric>
            {run.schedule.publishedAt(`${formatDate(tournament.schedulePublishedAt)}, ${formatTime(tournament.schedulePublishedAt)}`)}
          </Text>
        ) : null}
        <Button label={run.schedule.print} size="sm" variant="ghost" onPress={() => setPrinting(true)} testID="print-schedule" />
      </View>
      {q.isPending ? <Loading /> : q.isError ? <Failed error={q.error} onRetry={() => void q.refetch()} /> : items.length === 0 ? <Note>{run.schedule.noMatches}</Note> : <Board items={items} courts={tournament.courtCount} />}
      {moving ? <MoveMatchSheet tournament={tournament} match={moving} onClose={() => setMoving(null)} onDone={(msg) => show(msg)} /> : null}
      {sheet ? <PrintScoresheet matchId={sheet} onClose={() => setSheet(null)} /> : null}
      {printing ? <PrintSchedule tournament={tournament} draft={null} matches={matches} onClose={() => setPrinting(false)} /> : null}
    </View>
  );
}

export default function ScheduleTab({ tournamentId }: { tournamentId: string }) {
  const t = useTournament(tournamentId);
  const { notice, show } = useNotice();
  if (t.isPending) return <Loading testID="schedule-loading" />;
  if (t.isError) return <Failed error={t.error} onRetry={() => void t.refetch()} />;
  if (t.data.type === 'league')
    return (
      <View>
        <LeagueTies tournament={t.data} head={<LeaguePublish tournament={t.data} show={show} />} />
        {notice}
      </View>
    );
  return (
    <View testID="schedule-tab">
      <TabHead title={run.schedule.title} />
      {t.data.schedulePublishedAt ? <Published tournament={t.data} show={show} /> : <Draft tournament={t.data} show={show} />}
      {notice}
    </View>
  );
}
