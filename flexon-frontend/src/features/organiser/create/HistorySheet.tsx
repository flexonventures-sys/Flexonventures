/**
 * ORG-069: the tournament's history, newest first: what, who, when and the old and new values. Filters by kind
 * and by day; a match row opens its match control. Read only: no row can be changed or deleted.
 */
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useApiInfiniteQuery, type OutputOf } from '@/api/hooks';
import type { AuditAction } from '@/contract';
import { oc } from '@/copy/organiser-create';
import { formatDate, formatTime } from '@/lib/format';
import { Button, Chip, DateField, Empty, Icon, Sheet, Text } from '@/ui';

import { Failed, Loading } from './parts';

type AuditEntry = OutputOf<'audit', 'list'>['items'][number];
type Kind = keyof typeof oc.history.kinds;

const KINDS: Record<Exclude<Kind, 'all'>, readonly AuditAction[]> = {
  money: ['refund_request', 'refund', 'payment_desk'],
  entries: [
    'entry_approve',
    'entry_reject',
    'entry_withdraw',
    'entry_edit',
    'entry_add',
    'waitlist_promote',
    'entries_close',
    'entries_reopen',
    'check_in',
  ],
  draw: ['draw_confirm', 'draw_edit', 'ties_generate', 'tie_move', 'schedule_publish'],
  matches: [
    'match_call',
    'match_start',
    'scorer_takeover',
    'undo',
    'timeout',
    'confirm',
    'correct',
    'move',
    'walkover',
    'penalty',
    'retirement',
    'forfeit',
    'match_suspend',
    'match_resume',
    'call_extend',
  ],
  setup: [
    'tournament_publish',
    'tournament_edit',
    'tournament_cancel',
    'results_publish',
    'settings_change',
    'owner_assign',
    'access_change',
    'squad_change',
    'team_edit',
    'lineup_submit',
    'lineup_reject',
    'lineup_approve',
    'pin_reset',
    'court_change',
    'announcement',
    'player_edit',
    'enquiry_read',
  ],
};

const short = (value: unknown): string => {
  if (value === null || value === undefined) return '–';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
    return String(value === true ? oc.history.saved : value);
  if (Array.isArray(value)) return value.map(short).join(', ');
  return Object.entries(value as Record<string, unknown>)
    .map(([k, v]) => `${k} ${short(v)}`)
    .join(', ');
};

/** "Courts: 4 to 3" for each value that changed; "Categories: …" when only the new value is known. */
export function changesOf(before: unknown, after: unknown): string[] {
  const label = (k: string) => oc.history.keys[k] ?? k;
  const isObj = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);
  if (isObj(after)) {
    const old = isObj(before) ? before : {};
    return Object.keys(after)
      .filter((k) => JSON.stringify(old[k]) !== JSON.stringify(after[k]))
      .map((k) =>
        k in old
          ? oc.history.change(label(k), short(old[k]), short(after[k]))
          : `${label(k)}: ${short(after[k])}`,
      );
  }
  return after === null || after === undefined ? [] : [short(after)];
}

const listOf = (value: unknown, key: string): string[] | null => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const list = (value as Record<string, unknown>)[key];
  return Array.isArray(list) && list.every((x) => typeof x === 'string')
    ? (list as string[])
    : null;
};

/** ORG-071: a seed change as "Seed 2: Sen / Mehta to Das / Roy", one line for each place that moved. */
export function seedLines(
  before: unknown,
  after: unknown,
  nameOf: (entryId: string) => string,
): string[] | null {
  const next = listOf(after, 'seeds');
  if (!next) return null;
  const old = listOf(before, 'seeds') ?? [];
  const category = (after as Record<string, unknown>).category;
  const lines = next.flatMap((id, i) =>
    old[i] === id
      ? []
      : [
          old[i]
            ? oc.history.seedMoved(i + 1, nameOf(old[i]), nameOf(id))
            : oc.history.seedSet(i + 1, nameOf(id)),
        ],
  );
  return [
    ...(typeof category === 'string' ? [oc.history.seedsOf(category)] : []),
    ...(lines.length ? lines : [oc.history.seedsSame]),
  ];
}

function HistoryRow({ entry, nameOf }: { entry: AuditEntry; nameOf: (id: string) => string }) {
  const router = useRouter();
  const when = `${formatDate(entry.at)}, ${formatTime(entry.at)}`;
  const lines = [
    ...(seedLines(entry.before, entry.after, nameOf) ?? changesOf(entry.before, entry.after)),
    ...(entry.reason ? [entry.reason] : []),
  ];
  const body = (
    <View className="min-w-0 flex-1">
      <Text variant="label-strong">{oc.history.actions[entry.action]}</Text>
      <Text variant="meta" tone="muted">
        {oc.history.by(entry.actor.name, when)}
      </Text>
      {lines.map((line, i) => (
        <Text key={i} variant="body-sm" className="mt-0.5">
          {line}
        </Text>
      ))}
    </View>
  );
  if (entry.matchId) {
    const matchId = entry.matchId;
    return (
      <Pressable
        role="link"
        testID={`history-${entry.id}`}
        accessibilityLabel={`${oc.history.actions[entry.action]}. ${oc.history.openMatch}`}
        onPress={() => router.push(`/organiser/match/${matchId}` as Href)}
        className="min-h-touch flex-row items-center gap-3 border-b border-line py-3"
      >
        {body}
        <Icon name="chev" size={18} tone="muted" />
      </Pressable>
    );
  }
  return (
    <View testID={`history-${entry.id}`} className="flex-row gap-3 border-b border-line py-3">
      {body}
    </View>
  );
}

function HistoryList({ tournamentId }: { tournamentId: string }) {
  const [kind, setKind] = useState<Kind>('all');
  const [day, setDay] = useState('');
  const q = useApiInfiniteQuery('audit', 'list', {
    tournamentId,
    limit: 50,
    ...(day ? { day } : {}),
  });
  const all = q.data?.pages.flatMap((p) => p.items) ?? [];
  const rows = kind === 'all' ? all : all.filter((e) => KINDS[kind].includes(e.action));
  const hasSeeds = all.some((e) => listOf(e.after, 'seeds'));
  const entries = useApiInfiniteQuery(
    'entries',
    'list',
    { tournamentId, limit: 100 },
    { enabled: hasSeeds, live: false },
  );
  const names = new Map(
    (entries.data?.pages.flatMap((p) => p.items) ?? []).map((e) => [
      e.id as string,
      e.teamName ?? e.players.map((p) => p.name.split(' ').slice(-1)[0]).join(' / '),
    ]),
  );
  const nameOf = (id: string) => names.get(id) ?? oc.history.anEntry;
  return (
    <View testID="history">
      <Text variant="body-sm" tone="muted" className="mb-3">
        {oc.history.intro}
      </Text>
      <View
        role="group"
        accessibilityLabel={oc.history.filter}
        className="mb-3 flex-row flex-wrap gap-2"
      >
        {(Object.keys(oc.history.kinds) as Kind[]).map((k) => (
          <Chip
            key={k}
            testID={`history-kind-${k}`}
            label={oc.history.kinds[k]}
            selected={kind === k}
            onPress={() => setKind(k)}
          />
        ))}
      </View>
      <View className="mb-2 flex-row items-end gap-2.5">
        <View className="flex-1">
          <DateField testID="history-day" label={oc.history.day} value={day} onChange={setDay} />
        </View>
        {day ? (
          <Button
            label={oc.history.clearDay}
            variant="secondary"
            size="sm"
            onPress={() => setDay('')}
          />
        ) : null}
      </View>
      {q.isPending ? <Loading rows={4} /> : null}
      {q.isError ? <Failed error={q.error} onRetry={() => void q.refetch()} /> : null}
      {q.isSuccess && rows.length === 0 ? <Empty icon="list" message={oc.history.empty} /> : null}
      <View role="list" testID="history-rows">
        {rows.map((e) => (
          <View key={e.id} role="listitem">
            <HistoryRow entry={e} nameOf={nameOf} />
          </View>
        ))}
      </View>
      {q.hasNextPage ? (
        <View className="mt-3 flex-row">
          <Button
            label={oc.history.more}
            variant="secondary"
            loading={q.isFetchingNextPage}
            onPress={() => void q.fetchNextPage()}
          />
        </View>
      ) : null}
    </View>
  );
}

export function HistorySheet({
  tournamentId,
  visible,
  onClose,
}: {
  tournamentId: string;
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={oc.history.title} testID="history-sheet">
      {visible ? <HistoryList tournamentId={tournamentId} /> : null}
    </Sheet>
  );
}
