/**
 * Draw tab (ORG-037 to ORG-040, ORG-063): groups and how many go through, Generate and Generate again, tap two
 * entries to swap, Confirm draw; the knockout from the groups, editable by hand; knockout-only categories with
 * byes; third place per category. A league's draw is its ties, table and playoffs (ORG-044, ORG-054).
 */
import { useMemo, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';

import { ApiFailure, useApiInfiniteQuery, useApiMutation, useApiQuery } from '@/api/hooks';
import { categoryStage, categoryStructure, formatInfo } from '@/contract';
import { builder } from '@/copy/builder';
import { formatCopy, formatsUi } from '@/copy/formats';
import { run } from '@/copy/organiser-run';
import { breakpoints } from '@/theme';
import { Button, Seg, StandingsTable, Tag, Text, cx } from '@/ui';

import { TypedNumber } from '../create/TypedNumber';
import { KnockoutBoard, type SlotRef } from './Knockout';
import { LeagueDraw } from './League';
import { PrintDraw } from './print';
import { SecondChance } from './SecondChance';
import { CategoryPicker, Failed, Loading, Note, TabHead, groupName, reasonOf, useAll, useCategory, useNotice, useTournament, type CategoryView, type DrawView, type TournamentView } from './shared';

type Third = 'none' | 'match' | 'consolation';
type Cell = { group: number; index: number };
type Show = (message: string, tone?: 'ok' | 'live') => void;

const nameIn = (draw: DrawView, id: string): string => (draw.names as Record<string, string>)[id] ?? id;

function Groups({ draw, seeds, through, editing, selected, swapped, onPick }: { draw: DrawView; seeds: Map<string, number>; through: number; editing: boolean; selected: Cell | null; swapped: string[]; onPick: (cell: Cell) => void }) {
  const { width } = useWindowDimensions();
  const cols = width >= breakpoints.xl ? Math.min(draw.groups.length, 4) : width >= breakpoints.md ? Math.min(draw.groups.length, 3) : Math.min(draw.groups.length, 2);
  return (
    <View testID="draw-groups" className="-mx-1 flex-row flex-wrap">
      {draw.groups.map((ids, g) => (
        <View key={g} style={{ width: `${100 / cols}%` }} className="p-1">
          <View role="list" accessibilityLabel={groupName(g)} testID={`draw-group-${g}`} className="bg-surface">
            <Text variant="card" heading={3} className="px-3 pb-1 pt-2.5">
              {groupName(g)}
            </Text>
            {ids.map((id, index) => {
              const name = nameIn(draw, id);
              const seed = seeds.get(id);
              const goes = index < through;
              const isSel = selected?.group === g && selected.index === index;
              const isSwapped = swapped.includes(id);
              const row = (
                <View className={cx('min-h-touch flex-row items-center gap-2 border-l-4 px-2.5', goes ? 'border-ok' : 'border-transparent', isSel ? 'bg-ball' : isSwapped ? 'bg-sunken' : 'bg-bg', 'mx-1.5 mb-1.5')}>
                  <Text variant="body" numberOfLines={1} tone={isSel ? 'on-ball' : 'default'} className="min-w-0 flex-1 text-[14px]" testID={`draw-cell-${g}-${index}`}>
                    {name}
                  </Text>
                  {seed ? (
                    <Text variant="meta-strong" tone={isSel ? 'on-ball' : 'muted'} numeric>
                      {String(seed)}
                    </Text>
                  ) : null}
                </View>
              );
              const label = `${groupName(g)}, ${name}${seed ? `, ${run.draw.seed(seed)}` : ''}${goes ? `, ${run.draw.going}` : ''}`;
              return editing ? (
                <Pressable key={id} role="button" aria-pressed={isSel} accessibilityLabel={label} onPress={() => onPick({ group: g, index })} testID={`draw-pick-${g}-${index}`}>
                  {row}
                </Pressable>
              ) : (
                <View key={id} role="listitem" accessibilityLabel={label} testID={goes ? `draw-going-${g}-${index}` : undefined}>
                  {row}
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

/** `koEditing`: a knockout-only draft is edited from the Edit matchups control above the board. */
function Knockout({ tournament, category, draw, koEditing, show }: { tournament: TournamentView; category: CategoryView; draw: DrawView; koEditing: boolean; show: Show }) {
  const bracket = useApiQuery('draw', 'getBracket', { categoryId: category.id });
  const swap = useApiMutation('draw', 'swap');
  const setSide = useApiMutation('draw', 'setKnockoutSide');
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<SlotRef | null>(null);
  const ko = categoryStage(tournament.format.stage, category.formatId) === 'ko';
  const confirmed = draw.status === 'confirmed';
  if (bracket.isPending) return <Loading rows={2} />;
  if (bracket.isError) return <Failed error={bracket.error} onRetry={() => void bracket.refetch()} />;
  if (bracket.data.rounds.length === 0) return null;
  const hasMatches = bracket.data.rounds.flat().some((c) => c.matchId !== null);
  const canEdit = ko ? !confirmed : confirmed && hasMatches;

  const pick = async (ref: SlotRef) => {
    if (!selected) return setSelected(ref);
    setSelected(null);
    if (selected.card.id === ref.card.id && selected.side === ref.side) return show(run.draw.same, 'live');
    const a = selected.card.slots[selected.side].entryId;
    const b = ref.card.slots[ref.side].entryId;
    const names = [selected.card.names[selected.side] ?? '', ref.card.names[ref.side] ?? ''] as const;
    try {
      if (ko) {
        // A knockout-only draft is one list in seeding order: swapping two sides swaps their places in it.
        const order: readonly string[] = draw.groups[0] ?? [];
        const [i, j] = [order.indexOf(a ?? ''), order.indexOf(b ?? '')];
        if (i < 0 || j < 0) return show(run.draw.knockoutLocked, 'live');
        await swap.mutateAsync({ categoryId: category.id, a: { group: 0, index: i }, b: { group: 0, index: j } });
      } else {
        if (!a || !b) return show(run.draw.knockoutLocked, 'live');
        await setSide.mutateAsync({ categoryId: category.id, bracketMatchId: selected.card.id, side: selected.side, entryId: b });
        await setSide.mutateAsync({ categoryId: category.id, bracketMatchId: ref.card.id, side: ref.side, entryId: a });
      }
      show(run.draw.swapped(names[0], names[1]));
    } catch (error) {
      show(reasonOf(error instanceof ApiFailure ? error : null), 'live');
    }
  };

  return (
    <View className="mt-8" testID="knockout-section">
      <View className="mb-1 flex-row flex-wrap items-center justify-between gap-2">
        <Text variant="section" heading={3}>
          {run.draw.knockout}
        </Text>
        {canEdit && !ko ? <Button label={editing ? run.draw.doneKnockout : run.draw.editKnockout} size="sm" variant={editing ? 'yellow' : 'outline'} onPress={() => (setEditing(!editing), setSelected(null))} testID="knockout-edit" /> : null}
      </View>
      <Text variant="body-sm" tone="muted" className="mb-3">
        {ko ? run.draw.knockoutOnly : run.draw.knockoutNote}
      </Text>
      {!ko && confirmed && !hasMatches ? <Note className="mb-3">{run.draw.knockoutNeedsSchedule}</Note> : null}
      {editing && !ko ? <Note className="mb-3">{run.draw.knockoutHint}</Note> : null}
      <KnockoutBoard view={bracket.data} editing={ko ? !confirmed && koEditing : editing} selected={selected} onPick={(r) => void pick(r)} />
    </View>
  );
}

export default function DrawTab({ tournamentId }: { tournamentId: string }) {
  const t = useTournament(tournamentId);
  if (t.isPending) return <Loading testID="draw-loading" />;
  if (t.isError) return <Failed error={t.error} onRetry={() => void t.refetch()} />;
  if (t.data.type === 'league') return <LeagueDraw tournament={t.data} gate={<EntriesGate tournament={t.data} />} />;
  return <CategoryDraws tournament={t.data} />;
}

/** While entries are open nothing can be drawn: the note and the Close entries button (null once closed). */
function EntriesGate({ tournament }: { tournament: TournamentView }) {
  const close = useApiMutation('tournaments', 'setEntriesClosed');
  const { notice, show } = useNotice();
  if (tournament.entryPhase === 'closed') return notice;
  return (
    <View testID="draw-gate" className="mb-4 gap-3">
      <Note tone="warn">{run.draw.closedGate}</Note>
      <View className="flex-row">
        <Button
          label={run.draw.closeEntries}
          variant="primary"
          size="sm"
          loading={close.isPending}
          onPress={() => close.mutate({ tournamentId: tournament.id, isClosed: true }, { onSuccess: () => show(run.draw.closed), onError: (e) => show(reasonOf(e), 'live') })}
          testID="close-entries"
        />
      </View>
      {notice}
    </View>
  );
}

function CategoryDraws({ tournament }: { tournament: TournamentView }) {
  const [categoryId, setCategoryId] = useCategory(tournament.categories);
  const category = tournament.categories.find((c) => c.id === categoryId) ?? null;
  const { notice, show } = useNotice();
  const [printing, setPrinting] = useState(false);
  const open = tournament.entryPhase !== 'closed';

  return (
    <View testID="draw-tab">
      <TabHead title={run.draw.title} trailing={<Button label={run.draw.print} size="sm" variant="outline" onPress={() => setPrinting(true)} testID="print-draw" />} />
      <EntriesGate tournament={tournament} />
      <CategoryPicker categories={tournament.categories} value={categoryId} onChange={setCategoryId} count={(c) => String(c.places.taken)} />
      {category ? <CategoryDraw key={category.id} tournament={tournament} category={category} locked={open} show={show} onPick={setCategoryId} /> : null}
      {printing ? <PrintDraw tournament={tournament} onClose={() => setPrinting(false)} /> : null}
      {notice}
    </View>
  );
}

function CategoryDraw({ tournament, category, locked, show, onPick }: { tournament: TournamentView; category: CategoryView; locked: boolean; show: Show; onPick: (categoryId: string) => void }) {
  const drawQ = useApiQuery('draw', 'get', { categoryId: category.id });
  const entries = useAll(useApiInfiniteQuery('entries', 'list', { tournamentId: tournament.id, categoryId: category.id, status: 'confirmed', limit: 100 }));
  const seeds = useMemo(() => new Map(entries.flatMap((e) => (e.seed ? [[e.id as string, e.seed] as const] : []))), [entries]);
  const generate = useApiMutation('draw', 'generate');
  const swap = useApiMutation('draw', 'swap');
  const confirm = useApiMutation('draw', 'confirm');
  const stage = categoryStage(tournament.format.stage, category.formatId);
  const ko = stage === 'ko';
  const rounds = stage === 'rounds';
  const draw = drawQ.data ?? null;
  const [groups, setGroups] = useState<number | null>(null);
  const [through, setThrough] = useState<number | null>(null);
  const [extra, setExtra] = useState<number | null>(null);
  const [third, setThird] = useState<Third | null>(null);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Cell | null>(null);
  const [swapped, setSwapped] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (drawQ.isPending) return <Loading rows={3} />;
  if (drawQ.isError) return <Failed error={drawQ.error} onRetry={() => void drawQ.refetch()} />;
  const confirmed = draw?.status === 'confirmed';
  // What the builder set: the category's own numbers, else its format's, else step 4's.
  const set = categoryStructure(tournament.format, category);
  const g = groups ?? draw?.groupCount ?? set.groupCount;
  const q = through ?? draw?.qualifiersPerGroup ?? set.qualifiersPerGroup;
  const w = Math.min(g, extra ?? (draw ? (draw.wildcards ?? 0) : set.wildcards));
  const tp: Third = third ?? draw?.thirdPlace ?? set.thirdPlace;
  const short = category.minEntries && entries.length < category.minEntries ? category.minEntries : null;

  const doGenerate = () => {
    setError(null);
    setEditing(false);
    setSelected(null);
    setSwapped([]);
    generate.mutate(
      { categoryId: category.id, groupCount: ko || rounds ? 1 : g, qualifiersPerGroup: ko || rounds ? 1 : q, ...(ko || rounds ? {} : { wildcards: w }), thirdPlace: tp },
      { onSuccess: (d) => show(run.draw.generated(ko ? run.draw.knockout : rounds ? formatsUi.seedOrder : run.draw.groupsN(d.groupCount))), onError: (e) => setError(reasonOf(e)) },
    );
  };
  const pick = (cell: Cell) => {
    if (!draw) return;
    if (!selected) return setSelected(cell);
    setSelected(null);
    if (selected.group === cell.group && selected.index === cell.index) return show(run.draw.same, 'live');
    const a: string = draw.groups[selected.group]?.[selected.index] ?? '';
    const b: string = draw.groups[cell.group]?.[cell.index] ?? '';
    swap.mutate(
      { categoryId: category.id, a: selected, b: cell },
      { onSuccess: () => (setSwapped([a, b]), show(run.draw.swapped(nameIn(draw, a), nameIn(draw, b)))), onError: (e) => show(reasonOf(e), 'live') },
    );
  };

  return (
    <View className="mt-5" testID={`draw-${category.id}`}>
      <View className="mb-4 flex-row flex-wrap items-center gap-2">
        <Tag label={confirmed ? run.draw.confirmed : draw ? run.draw.draft : run.draw.notGenerated} tone={confirmed ? 'ok' : 'line'} testID="draw-status" />
        {category.formatId ? <Tag label={formatCopy[category.formatId].name} tone="line" testID="draw-format" /> : null}
      </View>
      {category.formatId ? (
        <Text variant="body-sm" tone="muted" className="mb-4 max-w-[72ch]">
          {formatCopy[category.formatId].detail}
        </Text>
      ) : null}
      {short && !confirmed ? (
        <Note className="mb-4" testID="draw-short">
          {run.draw.short(entries.length, short)}
        </Note>
      ) : null}
      {confirmed || rounds ? null : (
        <View className="gap-4 lg:flex-row">
          {ko ? null : (
            <>
              <View className="flex-row lg:flex-1">
                <TypedNumber testID="draw-groups" label={run.draw.groups} value={g} picks={[1, 2, 4, 8]} min={1} max={32} onChange={setGroups} />
              </View>
              <View className="flex-row lg:flex-1">
                <TypedNumber testID="draw-through" label={run.draw.through} value={q} picks={[1, 2, 4]} min={1} max={16} onChange={setThrough} />
              </View>
              <View className="flex-row lg:flex-1">
                <TypedNumber testID="draw-wildcards" label={builder.draw.wildcards} value={w} picks={[0, 2]} min={0} max={32} onChange={setExtra} />
              </View>
            </>
          )}
          <View className="lg:flex-1">
            <Text variant="label" className="mb-2">
              {run.draw.thirdPlace}
            </Text>
            <Seg<Third>
              testID="draw-third-seg"
              accessibilityLabel={run.draw.thirdPlace}
              value={tp}
              onChange={setThird}
              options={[
                { value: 'none', label: run.draw.thirdNone },
                { value: 'match', label: run.draw.thirdMatch },
                { value: 'consolation', label: run.draw.thirdConsolation },
              ]}
            />
          </View>
        </View>
      )}
      {confirmed ? null : (
        <View className="mt-4 flex-row flex-wrap gap-2">
          <Button label={draw ? run.draw.again : run.draw.generate} variant="primary" loading={generate.isPending} disabled={locked} onPress={doGenerate} testID="draw-generate" />
          {draw ? <Button label={editing ? run.draw.doneEditing : run.draw.edit} variant={editing ? 'yellow' : 'outline'} onPress={() => (setEditing(!editing), setSelected(null))} testID="draw-edit" /> : null}
          {draw && !editing ? (
            <Button
              label={run.draw.confirm}
              variant="outline"
              loading={confirm.isPending}
              disabled={locked}
              onPress={() => confirm.mutate({ categoryId: category.id }, { onSuccess: () => show(run.draw.confirmedDraw(category.name)), onError: (e) => setError(reasonOf(e)) })}
              testID="draw-confirm"
            />
          ) : null}
        </View>
      )}
      {error ? (
        <Text role="alert" variant="label" tone="live" className="mt-3" testID="draw-error">
          {error}
        </Text>
      ) : null}
      {editing ? (
        <Note className="mt-4" testID="draw-swap-hint">
          {selected && draw ? run.draw.selected(nameIn(draw, draw.groups[selected.group]?.[selected.index] ?? '')) : run.draw.tapHint}
        </Note>
      ) : null}
      <View className="mt-4">
        {draw ? (
          ko || (rounds && confirmed) ? null : (
            <Groups draw={draw} seeds={seeds} through={confirmed ? 0 : draw.qualifiersPerGroup} editing={editing} selected={selected} swapped={swapped} onPick={pick} />
          )
        ) : (
          <Note testID="draw-empty">{ko ? run.draw.notYetKo : run.draw.notYet}</Note>
        )}
      </View>
      {draw && !rounds ? <Knockout tournament={tournament} category={category} draw={draw} koEditing={editing} show={show} /> : null}
      {confirmed && category.reEntry && stage === 'groups' ? <SecondChance category={category} onMade={(id, message) => (show(message), onPick(id))} /> : null}
      {draw && rounds && confirmed ? <RoundsPanel tournament={tournament} category={category} show={show} /> : null}
    </View>
  );
}

/** A round-by-round format after its draw: the rounds so far, Make round N, and the table. */
function RoundsPanel({ tournament, category, show }: { tournament: TournamentView; category: CategoryView; show: Show }) {
  const matches = useAll(useApiInfiniteQuery('matches', 'list', { tournamentId: tournament.id, categoryId: category.id, limit: 100 }));
  const standings = useApiQuery('draw', 'getStandings', { categoryId: category.id });
  const next = useApiMutation('draw', 'nextRound');
  const [sitting, setSitting] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const made = Math.max(0, ...matches.map((m) => (m.round.kind === 'round' ? (m.round.number ?? 0) : 0)));
  const total = category.formatRounds ?? (category.formatId ? formatInfo(category.formatId).rounds : null) ?? null;
  const open = matches.filter((m) => m.round.kind === 'round' && m.status !== 'completed').length;
  const published = tournament.schedulePublishedAt !== null;
  const rows = standings.data?.groups[0]?.rows ?? [];
  return (
    <View className="mt-6" testID="rounds-panel">
      <View className="mb-1 flex-row flex-wrap items-center justify-between gap-2">
        <Text variant="section" heading={3}>
          {formatsUi.roundsTitle}
        </Text>
        {made > 0 ? <Tag label={formatsUi.roundOf(made, total)} tone="line" testID="rounds-made" /> : null}
      </View>
      <Text variant="body-sm" tone="muted" className="mb-3 max-w-[72ch]">
        {formatsUi.roundsIntro}
      </Text>
      {!published ? <Note className="mb-3">{formatsUi.needsSchedule}</Note> : made === 0 ? <Note className="mb-3">{formatsUi.none}</Note> : null}
      <View className="flex-row flex-wrap gap-2">
        <Button
          label={formatsUi.makeRound(made + 1)}
          variant="primary"
          loading={next.isPending}
          disabled={!published || open > 0 || (total !== null && made >= total)}
          onPress={() => {
            setError(null);
            next.mutate(
              { categoryId: category.id },
              { onSuccess: (r) => (setSitting(r.byes), show(formatsUi.made(r.round, r.matchCount))), onError: (e) => setError(reasonOf(e)) },
            );
          }}
          testID="rounds-next"
        />
      </View>
      {sitting.length > 0 ? <Note className="mt-3">{formatsUi.sitting(sitting.join(', '))}</Note> : null}
      {error ? (
        <Text role="alert" variant="label" tone="live" className="mt-3" testID="rounds-error">
          {error}
        </Text>
      ) : null}
      {rows.length > 0 ? (
        <View className="mt-5">
          <StandingsTable
            title={formatsUi.table}
            testID="rounds-table"
            rows={rows.map((r) => ({ rank: r.rank, team: r.name, played: r.played, won: r.won, lost: r.lost, pointDiff: r.pointDiff, points: r.tablePoints }))}
          />
        </View>
      ) : null}
    </View>
  );
}
