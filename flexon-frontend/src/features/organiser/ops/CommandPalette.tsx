/**
 * NEW-017: the command palette (Ctrl K, Cmd K on macOS): jump to a match, a court, a tournament or an entry,
 * or run a common action. Only organiser destinations are offered. Escape closes it and focus goes back.
 */
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { formatTime } from '@/lib/format';
import { Field, Row, Sheet, Text } from '@/ui';

import { versus } from './model';

type Hit = { key: string; group: string; title: string; meta?: string; href: Href };

function useDebounced(value: string, ms = 150): string {
  const [out, setOut] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setOut(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return out;
}

export function CommandPalette({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const router = useRouter();
  const [text, setText] = useState('');
  const query = useDebounced(text.trim());
  const has = visible && query.length > 0;

  const matches = useApiQuery('matches', 'list', { query, limit: 5 }, { enabled: has, live: false });
  const entries = useApiQuery('entries', 'list', { query, limit: 5 }, { enabled: has, live: false });
  const tournaments = useApiQuery('tournaments', 'list', {}, { enabled: visible, live: false });
  const board = useApiQuery('organiser', 'getDayBoard', {}, { enabled: visible, live: false });

  const hits = useMemo<Hit[]>(() => {
    if (!query) return [];
    const q = query.toLowerCase();
    const out: Hit[] = [];
    const court = /^court\s*(\d+)$/i.exec(query)?.[1];
    for (const c of board.data?.courts ?? []) {
      if (court ? Number(court) !== c.court : !`court ${c.court}`.includes(q)) continue;
      const m = c.match ?? c.next;
      out.push({
        key: `court-${c.court}`,
        group: orgOps.palette.courts,
        title: c.match ? orgOps.palette.courtLive(c.court, versus(c.match)) : orgOps.palette.courtFree(c.court),
        meta: m ? `${m.id}, ${formatTime(m.scheduledAt)}` : undefined,
        href: m ? (`/organiser/match/${m.id}` as Href) : '/organiser/today',
      });
    }
    for (const m of matches.data?.items ?? []) {
      out.push({ key: `m-${m.id}`, group: orgOps.palette.matches, title: versus(m), meta: `${m.id}, ${m.categoryName}, ${formatTime(m.scheduledAt)}, Court ${m.court}`, href: `/organiser/match/${m.id}` as Href });
    }
    for (const t of tournaments.data?.items ?? []) {
      if (!t.name.toLowerCase().includes(q)) continue;
      out.push({ key: `t-${t.id}`, group: orgOps.palette.tournaments, title: t.name, href: `/organiser/t/${t.id}` as Href });
    }
    for (const e of entries.data?.items ?? []) {
      out.push({ key: `e-${e.id}`, group: orgOps.palette.entries, title: e.teamName ?? e.players.map((p) => p.name).join(' / '), meta: `#${e.number}, ${e.tournamentName}, ${e.categoryName}`, href: '/organiser/entries' });
    }
    const actions: [string, Href][] = [
      [orgOps.palette.goToday, '/organiser/today'],
      [orgOps.palette.goEntries, '/organiser/entries'],
      [orgOps.palette.goRefunds, '/organiser/entries?tab=refunds'],
      [orgOps.palette.goSetup, '/organiser/setup'],
      [orgOps.palette.goBoard, '/organiser/board' as Href],
    ];
    for (const [title, href] of actions) if (title.toLowerCase().includes(q)) out.push({ key: `a-${title}`, group: orgOps.palette.actions, title, href });
    return out;
  }, [query, board.data, matches.data, tournaments.data, entries.data]);

  const close = () => {
    setText('');
    onClose();
  };
  const open = (hit: Hit | undefined) => {
    if (!hit) return;
    close();
    router.navigate(hit.href);
  };

  return (
    <Sheet visible={visible} onClose={close} title={orgOps.palette.title} variant="dialog" testID="palette">
      <View className="gap-3 pt-1">
        <Field
          label={orgOps.palette.field}
          value={text}
          onChangeText={setText}
          placeholder={orgOps.palette.placeholder}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          onSubmitEditing={() => open(hits[0])}
          testID="palette-field"
        />
        <View role="list" accessibilityLabel={orgOps.palette.title}>
          {query && hits.length === 0 && !matches.isFetching && !entries.isFetching ? (
            <Text variant="body-sm" tone="muted" role="status">
              {orgOps.palette.none}
            </Text>
          ) : null}
          {hits.map((hit, i) => {
            const head = hits[i - 1]?.group !== hit.group ? hit.group : null;
            return (
              <View key={hit.key} role="listitem">
                {head ? (
                  <Text variant="meta-strong" tone="muted" className="mt-2">
                    {head}
                  </Text>
                ) : null}
                <Row title={hit.title} meta={hit.meta} onPress={() => open(hit)} testID={`palette-${hit.key}`} />
              </View>
            );
          })}
        </View>
      </View>
    </Sheet>
  );
}
