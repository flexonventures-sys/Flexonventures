/**
 * What the organiser's running tabs share: read shapes, the hydration-gated tournament read, a list read that
 * loads every page, the loading, error and notice states, and the category picker.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useApiInfiniteQuery, useApiQuery, type ApiFailure, type OutputOf } from '@/api/hooks';
import { isRated } from '@/contract';
import { run } from '@/copy/organiser-run';
import { pairName } from '@/lib/format';
import { Chip, ChipRow, Empty, Icon, Text, Toast, ToastLayer, cx, useHydrated, type ToastTone } from '@/ui';

export type TournamentView = OutputOf<'tournaments', 'get'>;
export type CategoryView = TournamentView['categories'][number];
export type EntryView = OutputOf<'entries', 'get'>;
export type DrawView = NonNullable<OutputOf<'draw', 'get'>>;
export type BracketView = OutputOf<'draw', 'getBracket'>;
export type BracketCard = BracketView['rounds'][number][number];
export type ScheduleDraft = NonNullable<OutputOf<'schedule', 'getDraft'>>;
export type DraftSlot = ScheduleDraft['slots'][number];
export type MatchView = OutputOf<'matches', 'get'>;
export type TeamView = OutputOf<'teams', 'get'>;
export type TieView = OutputOf<'teams', 'listTies'>['items'][number];
export type LeagueTable = OutputOf<'teams', 'getTable'>;
export type PlayerView = OutputOf<'players', 'get'>;
export type Round = MatchView['round'];

/** The tournament, read only once the page is hydrated (CLAUDE.md rule 11). */
export function useTournament(tournamentId: string) {
  const hydrated = useHydrated();
  const enabled = hydrated && tournamentId.length > 0;
  return useApiQuery('tournaments', 'get', { tournamentId }, { enabled });
}

/** A paged list read to its end: the tabs show whole categories, never half of one. */
export function useAll<T>(pages: { data?: { pages: { items: T[] }[] }; hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown }): T[] {
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = pages;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  return useMemo(() => pages.data?.pages.flatMap((p) => p.items) ?? [], [pages.data]);
}

/** Every rated player's Flexon rating by id, for seeding and pairing. A player not rated yet (D-28) is not in it. */
export function useRatings(enabled = true): Map<string, number> {
  const list = useApiInfiniteQuery('players', 'list', { limit: 100, sort: 'rating' }, { enabled, live: false });
  const players = useAll(list);
  return useMemo(() => new Map(players.filter(isRated).map((p) => [p.id as string, p.rating])), [players]);
}

/** Grey blocks in the shape of what is loading; announced once. */
export function Loading({ rows = 4, testID }: { rows?: number; testID?: string }) {
  return (
    <View testID={testID} role="progressbar" accessibilityLabel={run.states.loading} aria-busy className="gap-2.5 py-2">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} className="h-14 w-full bg-sunken" />
      ))}
    </View>
  );
}

/** A read that failed: what happened and a retry. */
export function Failed({ error, onRetry, testID }: { error: ApiFailure | null; onRetry: () => void; testID?: string }) {
  const forbidden = error?.code === 'forbidden' || error?.code === 'unauthenticated';
  return (
    <View testID={testID ?? 'run-error'} role="alert">
      <Empty icon="warn" message={forbidden ? run.states.forbidden : run.states.error} actionLabel={forbidden ? undefined : run.states.retry} onAction={forbidden ? undefined : onRetry} />
    </View>
  );
}

/** What a refused write says: the API's own sentence, which names the rule. */
export const reasonOf = (error: ApiFailure | null | undefined): string => error?.message ?? run.states.error;

type Notice = { message: string; tone: ToastTone; key: number };

/** A short confirmation pinned to the bottom of the window; it never replaces doing the action. */
export function useNotice(): { notice: ReactNode; show: (message: string, tone?: ToastTone) => void } {
  const [current, setCurrent] = useState<Notice | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((message: string, tone: ToastTone = 'ok') => {
    if (timer.current) clearTimeout(timer.current);
    setCurrent({ message, tone, key: Date.now() });
    timer.current = setTimeout(() => setCurrent(null), 6000);
  }, []);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const notice = current ? (
    <ToastLayer>
      <Toast key={current.key} testID="run-notice" message={current.message} tone={current.tone} onDismiss={() => setCurrent(null)} />
    </ToastLayer>
  ) : null;
  return { notice, show };
}

/** The category picker: one pill for each category, with its count. Scrolls sideways, with a fade at the edge, when the pills do not fit. */
export function CategoryPicker({ categories, value, onChange, count }: { categories: readonly CategoryView[]; value: string | null; onChange: (id: string) => void; count?: (c: CategoryView) => string }) {
  return (
    <ChipRow accessibilityLabel={run.categories}>
      {categories.map((c) => (
        <Chip key={c.id} testID={`run-cat-${c.id}`} label={c.name} note={count?.(c)} selected={c.id === value} onPress={() => onChange(c.id)} />
      ))}
    </ChipRow>
  );
}

/** The chosen category: the first one until the organiser picks another. */
export function useCategory(categories: readonly CategoryView[] | undefined): [string | null, (id: string) => void] {
  const [chosen, setChosen] = useState<string | null>(null);
  const value = chosen && categories?.some((c) => c.id === chosen) ? chosen : (categories?.[0]?.id ?? null);
  return [value, setChosen];
}

/** A tab's heading row: a condensed title, an optional count and the main action. */
export function TabHead({ title, count, trailing, testID }: { title: string; count?: string; trailing?: ReactNode; testID?: string }) {
  return (
    <View className="mb-4 flex-row flex-wrap items-center justify-between gap-3">
      <View className="flex-row items-baseline gap-2">
        <Text variant="section" heading={2}>
          {title}
        </Text>
        {count ? (
          <Text variant="label" tone="muted" numeric testID={testID}>
            {count}
          </Text>
        ) : null}
      </View>
      {trailing ? <View className="flex-row flex-wrap gap-2">{trailing}</View> : null}
    </View>
  );
}

/** A muted note on a sunken block, for gates and rules of the step ("The draw opens once entries close"). */
export function Note({ children, tone = 'muted', testID, className }: { children: ReactNode; tone?: 'muted' | 'warn'; testID?: string; className?: string }) {
  return (
    <View testID={testID} role={tone === 'warn' ? 'alert' : undefined} className={cx('flex-row gap-3 bg-sunken px-4 py-3', tone === 'warn' && 'items-start', className)}>
      {tone === 'warn' ? (
        <View aria-hidden className="h-7 w-7 items-center justify-center bg-bg">
          <Icon name="warn" size={18} tone="warn" />
        </View>
      ) : null}
      <Text variant="body-sm" tone={tone === 'warn' ? 'default' : 'muted'} className="flex-1 text-[14px]">
        {children}
      </Text>
    </View>
  );
}

/** "+919830012345" as "+91 98300 12345". */
export function phoneText(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const d = phone.replace(/^\+91/, '');
  // No-break spaces keep a number on one line.
  return `+91\u00a0${d.slice(0, 5)}\u00a0${d.slice(5)}`;
}

/** Ten digits as the contract's mobile ("+91…"), or null when it is not ten digits starting 6 to 9. */
export const mobileOf = (digits: string): string | null => (/^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null);

/** "Group A", "Quarter-final 1", "Final", "Round 2". */
export function roundText(round: Round): string {
  switch (round.kind) {
    case 'group':
      return round.group === null ? 'Group' : `Group ${String.fromCharCode(65 + round.group)}`;
    case 'quarter_final':
      return round.number ? `Quarter-final ${round.number}` : 'Quarter-final';
    case 'semi_final':
      return round.number ? `Semi-final ${round.number}` : 'Semi-final';
    case 'final':
      return 'Final';
    case 'tie':
      return round.number ? `Round ${round.number}` : 'Tie';
    case 'round':
      return round.number ? `Round ${round.number}` : 'Round';
    default:
      return 'Knockout';
  }
}

export const groupName = (index: number) => `Group ${String.fromCharCode(65 + index)}`;

/** "Sen / Mehta", a team's name, or one player's name while the partner is missing. */
export const entryName = (e: Pick<EntryView, 'players' | 'teamName'>): string => e.teamName ?? (e.players.length > 0 ? pairName(e.players.map((p) => p.name)) : '');
