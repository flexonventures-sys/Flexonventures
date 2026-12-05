/**
 * Draw tab (ORG-037 to ORG-040, ORG-063): groups and how many go through, Generate and Generate again, tap two
 * entries to swap, Confirm draw; the knockout from the groups, editable by hand; knockout-only categories with
 * byes; third place per category. A league's draw is its ties, table and playoffs (ORG-044, ORG-054).
 */
import { useMemo, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';

import { ApiFailure, useApiInfiniteQuery, useApiMutation, useApiQuery } from '@/api/hooks';
import { run } from '@/copy/organiser-run';
import { breakpoints } from '@/theme';
import { Button, Seg, Tag, Text, cx } from '@/ui';

import { KnockoutBoard, type SlotRef } from './Knockout';
import { LeagueDraw } from './League';
import { PrintDraw } from './print';
import { CategoryPicker, Failed, Loading, Note, TabHead, groupName, reasonOf, useAll, useCategory, useNotice, useTournament, type CategoryView, type DrawView, type TournamentView } from './shared';

type Count = 1 | 2 | 4;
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
  const ko = tournament.format.stage === 'ko';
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
  if (t.data.type === 'league') return <LeagueDraw tournament={t.data} />;
  return <CategoryDraws tournament={t.data} />;
}

function CategoryDraws({ tournament }: { tournament: TournamentView }) {
  const [categoryId, setCategoryId] = useCategory(tournament.categories);
  const category = tournament.categories.find((c) => c.id === categoryId) ?? null;
  const close = useApiMutation('tournaments', 'setEntriesClosed');
  const { notice, show } = useNotice();
  const [printing, setPrinting] = useState(false);
  const open = tournament.entryPhase !== 'closed';

  return (
    <View testID="draw-tab">
      <TabHead title={run.draw.title} trailing={<Button label={run.draw.print} size="sm" variant="outline" onPress={() => setPrinting(true)} testID="print-draw" />} />
      {open ? (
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
        </View>
      ) : null}
      <CategoryPicker categories={tournament.categories} value={categoryId} onChange={setCategoryId} count={(c) => String(c.places.taken)} />
      {category ? <CategoryDraw key={category.id} tournament={tournament} category={category} locked={open} show={show} /> : null}
      {printing ? <PrintDraw tournament={tournament} onClose={() => setPrinting(false)} /> : null}
      {notice}
    </View>
  );
}

function CategoryDraw({ tournament, category, locked, show }: { tournament: TournamentView; category: CategoryView; locked: boolean; show: Show }) {
  const drawQ = useApiQuery('draw', 'get', { categoryId: category.id });
  const entries = useAll(useApiInfiniteQuery('entries', 'list', { tournamentId: tournament.id, categoryId: category.id, status: 'confirmed', limit: 100 }));
  const seeds = useMemo(() => new Map(entries.flatMap((e) => (e.seed ? [[e.id as string, e.seed] as const] : []))), [entries]);
  const generate = useApiMutation('draw', 'generate');
  const swap = useApiMutation('draw', 'swap');
  const confirm = useApiMutation('draw', 'confirm');
  const ko = tournament.format.stage === 'ko';
  const draw = drawQ.data ?? null;
  const [groups, setGroups] = useState<Count | null>(null);
  const [through, setThrough] = useState<Count | null>(null);
  const [third, setThird] = useState<Third | null>(null);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Cell | null>(null);
  const [swapped, setSwapped] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (drawQ.isPending) return <Loading rows={3} />;
  if (drawQ.isError) return <Failed error={drawQ.error} onRetry={() => void drawQ.refetch()} />;
  const confirmed = draw?.status === 'confirmed';
  const g: Count = groups ?? (draw?.groupCount as Count | undefined) ?? (tournament.format.groupCount as Count);
  const q: Count = through ?? (draw?.qualifiersPerGroup as Count | undefined) ?? (tournament.format.qualifiersPerGroup === 4 ? 2 : (tournament.format.qualifiersPerGroup as Count));
  const tp: Third = third ?? draw?.thirdPlace ?? 'none';

  const doGenerate = () => {
    setError(null);
    setEditing(false);
    setSelected(null);
    setSwapped([]);
    generate.mutate(
      { categoryId: category.id, groupCount: ko ? 1 : g, qualifiersPerGroup: ko ? 1 : q, thirdPlace: tp },
      { onSuccess: (d) => show(run.draw.generated(ko ? run.draw.knockout : run.draw.groupsN(d.groupCount))), onError: (e) => setError(reasonOf(e)) },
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
      </View>
      {confirmed ? null : (
        <View className="gap-4 lg:flex-row">
          {ko ? null : (
            <>
              <View className="lg:flex-1">
                <Text variant="label" className="mb-2">
                  {run.draw.groups}
                </Text>
                <Seg<string> testID="draw-groups-seg" accessibilityLabel={run.draw.groups} value={String(g)} onChange={(v) => setGroups(Number(v) as Count)} options={[1, 2, 4].map((n) => ({ value: String(n), label: run.draw.groupsN(n) }))} />
              </View>
              <View className="lg:flex-1">
                <Text variant="label" className="mb-2">
                  {run.draw.through}
                </Text>
                <Seg<string> testID="draw-through-seg" accessibilityLabel={run.draw.through} value={String(q)} onChange={(v) => setThrough(Number(v) as Count)} options={[1, 2].map((n) => ({ value: String(n), label: run.draw.top(n) }))} />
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
          ko ? null : (
            <Groups draw={draw} seeds={seeds} through={confirmed ? 0 : draw.qualifiersPerGroup} editing={editing} selected={selected} swapped={swapped} onPick={pick} />
          )
        ) : (
          <Note testID="draw-empty">{ko ? run.draw.notYetKo : run.draw.notYet}</Note>
        )}
      </View>
      {draw ? <Knockout tournament={tournament} category={category} draw={draw} koEditing={editing} show={show} /> : null}
    </View>
  );
}
