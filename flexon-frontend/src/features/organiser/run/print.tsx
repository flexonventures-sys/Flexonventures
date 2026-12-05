/**
 * Printable sheets for the venue (ORG-078): the draw of every category, the schedule with one page per court,
 * and a match scoresheet. Each opens over everything as plain black on paper, with Print and Close; printing
 * leaves out the page behind and the two controls. No PIN, mobile number or money is ever shown.
 */
import { useEffect, type ReactNode } from 'react';
import { Modal, Platform, ScrollView, View } from 'react-native';

import { useApiInfiniteQuery, useApiQuery } from '@/api/hooks';
import { run } from '@/copy/organiser-run';
import { formatDate, formatTime } from '@/lib/format';
import { ThemeScope } from '@/theme';
import { Button, Text, webStyle } from '@/ui';

import { sourceText } from './Knockout';
import { Loading, groupName, roundText, useAll, type CategoryView, type MatchView, type ScheduleDraft, type TournamentView } from './shared';
import { venueDate } from './time';

const STYLE_ID = 'flexon-print-style';
const PRINT_CSS = `@media print {
  body > *:not([data-print-host]) { display: none !important; }
  [data-testid="print-toolbar"] { display: none !important; }
  [data-print-host] { position: static !important; }
}`;

/** Marks the modal's host element so print CSS keeps it and hides the page behind. */
function usePrintStyle() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = PRINT_CSS;
      document.head.appendChild(style);
    }
    const sheet = document.querySelector('[data-testid="print-view"]');
    let host: Element | null = sheet;
    while (host && host.parentElement && host.parentElement !== document.body) host = host.parentElement;
    host?.setAttribute('data-print-host', '');
    return () => host?.removeAttribute('data-print-host');
  });
}

function PrintView({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  usePrintStyle();
  return (
    <Modal visible animationType="none" onRequestClose={onClose}>
      {/* Paper is light whatever the theme: the toolbar and the page both read the light scheme. */}
      <ThemeScope scheme="light" className="flex-1">
        <View testID="print-view" role="document" accessibilityLabel={title} className="flex-1 bg-paper">
          <View testID="print-toolbar" className="flex-row items-center justify-between gap-2 border-b border-ink/20 bg-paper px-4 py-2">
            <Text variant="label" tone="ink">
              {run.print.title}
            </Text>
            <View className="flex-row gap-2">
              <Button label={run.print.print} size="sm" variant="primary" onPress={() => (Platform.OS === 'web' ? window.print() : undefined)} testID="print-now" />
              <Button label={run.print.close} size="sm" variant="outline" onPress={onClose} testID="print-close" />
            </View>
          </View>
          <ScrollView contentContainerClassName="mx-auto w-full max-w-[860px] px-6 py-6">
            <Text variant="title" tone="ink" heading={1} className="mb-4">
              {title}
            </Text>
            {children}
          </ScrollView>
        </View>
      </ThemeScope>
    </Modal>
  );
}

function Line({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return (
    <Text variant={strong ? 'label-strong' : 'body-sm'} tone="ink" numeric className="py-0.5">
      {children}
    </Text>
  );
}

function CategoryDraw({ category }: { category: CategoryView }) {
  const draw = useApiQuery('draw', 'get', { categoryId: category.id });
  const bracket = useApiQuery('draw', 'getBracket', { categoryId: category.id });
  if (draw.isPending || bracket.isPending) return <Loading rows={1} />;
  const d = draw.data ?? null;
  const names = (d?.names ?? {}) as Record<string, string>;
  const all = bracket.data ? [...bracket.data.rounds.flat(), ...(bracket.data.thirdPlace ? [bracket.data.thirdPlace] : [])] : [];
  return (
    <View className="mb-6 border-t border-ink/40 pt-3" testID={`print-cat-${category.id}`} style={webStyle({ breakInside: 'avoid' })}>
      <Text variant="card" tone="ink" heading={2} className="mb-2">
        {category.name}
      </Text>
      {d === null ? <Line>{run.draw.notYet}</Line> : null}
      {d && d.groups.length > 1 ? (
        <View className="flex-row flex-wrap gap-x-8 gap-y-3">
          {d.groups.map((ids, g) => (
            <View key={g} className="min-w-[180px]">
              <Line strong>{groupName(g)}</Line>
              {ids.map((id, i) => (
                <Line key={id}>{`${i + 1}. ${names[id] ?? id}`}</Line>
              ))}
            </View>
          ))}
        </View>
      ) : null}
      {all.length > 0 ? (
        <View className="mt-3">
          <Line strong>{run.draw.knockout}</Line>
          {all.map((c) => (
            <Line key={c.id}>{`${roundText(c.matchRound)}: ${c.names[0] ?? sourceText(c, 0, all)} v ${c.names[1] ?? sourceText(c, 1, all)}${c.games.length > 0 ? `  ${c.games.map((g) => `${g[0]}–${g[1]}`).join(', ')}` : ''}`}</Line>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function PrintDraw({ tournament, onClose }: { tournament: TournamentView; onClose: () => void }) {
  return (
    <PrintView title={run.print.drawTitle(tournament.name)} onClose={onClose}>
      {tournament.categories.map((c) => (
        <CategoryDraw key={c.id} category={c} />
      ))}
    </PrintView>
  );
}

type Row = { key: string; startsAt: string; court: number; text: string; meta: string };

export function PrintSchedule({ tournament, draft, matches, onClose }: { tournament: TournamentView; draft: ScheduleDraft | null; matches?: MatchView[]; onClose: () => void }) {
  const catName = (id: string) => tournament.categories.find((c) => c.id === id)?.name ?? '';
  const rows: Row[] = matches
    ? matches.map((m) => ({ key: m.id, startsAt: m.scheduledAt, court: m.court, text: `${m.sideNames[0] ?? run.schedule.tbd} v ${m.sideNames[1] ?? run.schedule.tbd}`, meta: `${m.categoryName}, ${roundText(m.round)}` }))
    : (draft?.slots ?? []).map((s) => ({ key: s.fixtureId, startsAt: s.startsAt, court: s.court, text: `${s.sideNames[0] ?? run.schedule.tbd} v ${s.sideNames[1] ?? run.schedule.tbd}`, meta: `${catName(s.categoryId)}, ${roundText(s.round)}` }));
  const courts = Array.from({ length: tournament.courtCount }, (_, i) => i + 1);
  return (
    <PrintView title={run.print.scheduleTitle(tournament.name)} onClose={onClose}>
      {courts.map((court) => {
        const list = rows.filter((r) => r.court === court).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
        return (
          <View key={court} testID={`print-court-${court}`} className="mb-8" style={webStyle({ breakAfter: 'page' })}>
            <Text variant="section" tone="ink" heading={2} className="mb-2">
              {run.schedule.court(court)}
            </Text>
            {list.map((r, i) => (
              <View key={r.key} className="flex-row gap-3 border-b border-ink/20 py-1.5">
                <Text variant="label-strong" tone="ink" numeric className="w-[150px]">
                  {`${i === 0 || venueDate(list[i - 1]?.startsAt ?? '') !== venueDate(r.startsAt) ? `${formatDate(r.startsAt)}, ` : ''}${formatTime(r.startsAt)}`}
                </Text>
                <View className="flex-1">
                  <Text variant="body-sm" tone="ink">
                    {r.text}
                  </Text>
                  <Text variant="meta" tone="ink">
                    {r.meta}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        );
      })}
    </PrintView>
  );
}

/** The scoresheet of one match: games, the first server of each game, time-outs, the referee and the confirm time. */
export function PrintScoresheet({ matchId, onClose }: { matchId: string; onClose: () => void }) {
  const match = useApiQuery('matches', 'get', { matchId });
  const feed = useAll(useApiInfiniteQuery('matches', 'getFeed', { matchId, limit: 100 }, { live: false }));
  const m = match.data;
  const firstServer = new Map<number, 0 | 1>();
  for (const item of [...feed].reverse()) if (!firstServer.has(item.state.gameNumber)) firstServer.set(item.state.gameNumber, item.state.gameFirstServer);
  const names: [string, string] = [m?.sideNames[0] ?? run.print.sideA, m?.sideNames[1] ?? run.print.sideB];
  const games = m?.result?.games ?? m?.score.games ?? [];
  const timeouts = m?.score.timeouts ?? [];
  return (
    <PrintView title={run.print.scoresheetTitle} onClose={onClose}>
      {!m ? (
        <Loading rows={3} />
      ) : (
        <View testID="scoresheet">
          <Line strong>{`${m.tournamentName}, ${m.categoryName}, ${roundText(m.round)}`}</Line>
          <Line>{`${formatDate(m.scheduledAt)}, ${formatTime(m.scheduledAt)}, ${run.schedule.court(m.court)}`}</Line>
          <Text variant="card" tone="ink" className="mb-2 mt-4">{`${names[0]} v ${names[1]}`}</Text>
          <View role="table" className="border-t border-ink/40">
            {games.map((g, i) => {
              const server = firstServer.get(i + 1);
              return (
                <View key={i} role="row" className="flex-row gap-3 border-b border-ink/20 py-1.5" testID={`scoresheet-game-${i + 1}`}>
                  <Text variant="label-strong" tone="ink" className="w-[80px]">
                    {run.print.game(i + 1)}
                  </Text>
                  <Text variant="display-xs" tone="ink" className="w-[80px]">{`${g[0]}–${g[1]}`}</Text>
                  <Text variant="body-sm" tone="ink" className="flex-1">{`${run.print.server}: ${server === undefined ? run.print.none : names[server]}`}</Text>
                </View>
              );
            })}
          </View>
          <View className="mt-4">
            <Line strong>{run.print.timeouts}</Line>
            {timeouts.length === 0 ? <Line>{run.print.none}</Line> : timeouts.map((t, i) => <Line key={i}>{`${run.print.game(t.game)}: ${names[t.side]}, ${t.kind.replace(/_/g, ' ')}, ${formatTime(t.at)}`}</Line>)}
          </View>
          <View className="mt-4">
            <Line>{`${run.print.referee}: ${m.refereeName ?? m.result?.confirmedBy ?? run.print.none}`}</Line>
            <Line>{`${run.print.confirmedAt}: ${m.result ? `${formatDate(m.result.confirmedAt)}, ${formatTime(m.result.confirmedAt)}` : run.print.notConfirmed}`}</Line>
          </View>
        </View>
      )}
    </PrintView>
  );
}
