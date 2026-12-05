/**
 * NEW-019: the court board for a venue screen. Read-only and full-screen: every court with the names and
 * live score, or who is called, and the next match. Built from public reads only, so it shows no entry,
 * money or PIN data, works on a screen nobody is logged in on, and offers no organiser action.
 * Sized to be read across a hall: scores grow with the screen (96 px at 1440, more on wider screens).
 * The board is dark in both themes, like a scoreboard.
 */
import Head from 'expo-router/head';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { formatTime } from '@/lib/format';
import { Ball, LiveStatus, Tag, Text, useHydrated } from '@/ui';

import { categoryLine, sideNames, versus, type MatchView } from './model';

const POLL = 30_000;

/** Type sizes of the board from the screen width: score, names, court title, small lines. */
function useBoardScale() {
  const { width } = useWindowDimensions();
  const w = useHydrated() ? width : 390;
  const clamp = (min: number, v: number, max: number) => Math.round(Math.min(max, Math.max(min, v)));
  return {
    score: clamp(48, w * 0.0667, 200),
    name: clamp(20, w * 0.0215, 64),
    title: clamp(30, w * 0.0278, 80),
    line: clamp(15, w * 0.0167, 48),
  };
}
type Scale = ReturnType<typeof useBoardScale>;

function SideRow({ name, prev, points, serving, won, scale, testID }: { name: string; prev: number[]; points: number; serving: boolean; won: boolean; scale: Scale; testID?: string }) {
  const box = scale.score;
  return (
    <View className="flex-row items-center gap-3" testID={testID}>
      <View style={{ width: scale.name * 0.6 }} className="items-center">
        {serving ? <Ball size={Math.round(scale.name * 0.6)} /> : null}
      </View>
      <Text variant="body-strong" tone="on-slab" numberOfLines={2} className="min-w-0 flex-1 font-sans-semibold" style={{ fontSize: scale.name, lineHeight: Math.round(scale.name * 1.15) }}>
        {name}
      </Text>
      {prev.map((g, i) => (
        <Text key={i} variant="score" tone="on-slab-muted" numeric style={{ fontSize: Math.round(scale.score * 0.5), lineHeight: Math.round(scale.score * 0.5) }}>
          {String(g)}
        </Text>
      ))}
      <View className={won ? 'items-center justify-center bg-on-slab' : 'items-center justify-center bg-ball'} style={{ minWidth: box, height: box, paddingHorizontal: 8 }}>
        <Text variant="score" tone="on-ball" numeric style={{ fontSize: scale.score, lineHeight: scale.score }}>
          {String(points)}
        </Text>
      </View>
    </View>
  );
}

function LiveScore({ m, scale, court }: { m: MatchView; scale: Scale; court: number }) {
  const [a, b] = sideNames(m);
  const over = m.score.matchOver;
  const done = m.score.games;
  return (
    <View className="gap-2" testID={`board-score-${court}`} role="group" accessibilityLabel={`${a} ${over ? m.score.gamesWon[0] : m.score.points[0]}, ${b} ${over ? m.score.gamesWon[1] : m.score.points[1]}`}>
      {([0, 1] as const).map((side) => (
        <SideRow
          key={side}
          name={side === 0 ? a : b}
          prev={done.map((g) => g[side])}
          points={over ? m.score.gamesWon[side] : m.score.points[side]}
          serving={!over && m.score.server === side}
          won={over && m.score.winner === side}
          scale={scale}
        />
      ))}
    </View>
  );
}

function CourtTile({ court, scale }: { court: number; scale: Scale }) {
  const live = useApiQuery('matches', 'list', { court, status: 'live', limit: 1 }, { refetchInterval: POLL });
  const called = useApiQuery('matches', 'list', { court, status: 'called', limit: 1 }, { refetchInterval: POLL });
  const queue = useApiQuery('matches', 'list', { court, status: 'scheduled', limit: 1 }, { refetchInterval: POLL });
  const paused = useApiQuery('matches', 'list', { court, status: 'suspended', limit: 1 }, { refetchInterval: POLL });
  const now = live.data?.items[0] ?? paused.data?.items[0] ?? called.data?.items[0] ?? null;
  const next = queue.data?.items[0] ?? null;
  const over = now?.status === 'live' && now.score.matchOver;
  const [a, b] = now ? sideNames(now) : ['', ''];
  const small = { fontSize: scale.line, lineHeight: Math.round(scale.line * 1.25) };

  return (
    <View testID={`board-court-${court}`} role="group" accessibilityLabel={`Court ${court}`} className="min-h-[220px] min-w-0 flex-1 justify-between border border-slab-line bg-slab-2 p-5 lg:px-7 lg:py-5">
      <View className="flex-1 gap-3">
        <View className="flex-row items-center justify-between gap-2">
          <Text variant="display-xl" tone="on-slab" style={{ fontSize: scale.title, lineHeight: scale.title }}>
            {`Court ${court}`}
          </Text>
          {now?.status === 'suspended' ? <Tag label={orgOps.board.suspended} tone="open" /> : now?.status === 'live' && !over ? <LiveStatus onSlab /> : over ? <Tag label={orgOps.board.final} tone="white" /> : now ? <Tag label={orgOps.board.called} tone="open" /> : <Tag label={orgOps.board.free} tone="white" />}
        </View>
        {now ? (
          <View className="flex-1 justify-center gap-3">
            {now.status === 'live' || now.status === 'suspended' ? (
              <LiveScore m={now} scale={scale} court={court} />
            ) : (
              <Text variant="body-strong" tone="on-slab" className="font-sans-semibold" style={{ fontSize: scale.name, lineHeight: Math.round(scale.name * 1.2) }}>
                {`${a}\n${b}`}
              </Text>
            )}
            <Text variant="body" tone="on-slab-muted" style={small}>
              {categoryLine(now)}
            </Text>
          </View>
        ) : next ? (
          <View className="flex-1 justify-center gap-2">
            <Text variant="body" tone="on-slab-muted" style={small}>
              {orgOps.board.next}
            </Text>
            <Text variant="score" tone="ball" numeric style={{ fontSize: scale.score, lineHeight: scale.score }} testID={`board-free-time-${court}`}>
              {formatTime(next.scheduledAt)}
            </Text>
            <Text variant="body-strong" tone="on-slab" className="font-sans-semibold" numberOfLines={2} style={{ fontSize: scale.name, lineHeight: Math.round(scale.name * 1.2) }}>
              {versus(next)}
            </Text>
          </View>
        ) : (
          <Text variant="body" tone="on-slab-muted" style={small}>
            {orgOps.board.nothing}
          </Text>
        )}
      </View>
      {/* The next match: under a match on court; a free court shows it in its body. */}
      <View className={now ? 'mt-3 border-t border-slab-line pt-3' : 'hidden'} testID={`board-next-${court}`}>
        {next && now ? (
          <Text variant="body" tone="on-slab" numberOfLines={2} style={small}>
            <Text variant="body-strong" tone="ball" style={small}>{`${orgOps.board.next} ${formatTime(next.scheduledAt)}  `}</Text>
            {versus(next)}
          </Text>
        ) : (
          <Text variant="body" tone="on-slab-muted" style={small}>
            {next ? `${orgOps.board.next} ${formatTime(next.scheduledAt)}` : orgOps.board.nothing}
          </Text>
        )}
      </View>
    </View>
  );
}

export function BoardScreen() {
  const scale = useBoardScale();
  const courts = useApiQuery('matches', 'listCourts', undefined, { refetchInterval: POLL });
  const numbers = (courts.data ?? []).map((c) => c.number);
  const rows: number[][] = [];
  for (let i = 0; i < numbers.length; i += 2) rows.push(numbers.slice(i, i + 2));
  return (
    <View testID="venue-board" className="flex-1 bg-slab">
      <Head>
        <title>{`${orgOps.board.title}, FLEXON`}</title>
      </Head>
      <View className="flex-row items-center gap-3 px-5 py-4 lg:px-10 lg:py-4">
        <Ball size={34} />
        <Text variant="display-lg" tone="on-slab" className="font-display-black text-[34px] leading-[34px]">
          FLEXON
        </Text>
        <Text variant="display-md" tone="ball" heading={1} className="text-[28px] leading-[34px]">
          {orgOps.board.title}
        </Text>
      </View>
      <ScrollView tabIndex={0} className="flex-1" contentContainerClassName="grow gap-3 px-5 pb-5 lg:gap-4 lg:px-10 lg:pb-6">
        {courts.error ? (
          <Text variant="body" tone="on-slab-muted" role="alert">
            {orgOps.board.error}
          </Text>
        ) : courts.isPending ? (
          <Text variant="body" tone="on-slab-muted" role="status">
            {orgOps.board.loading}
          </Text>
        ) : (
          rows.map((row) => (
            <View key={row.join('-')} className="flex-1 gap-3 md:flex-row lg:gap-4">
              {row.map((n) => (
                <CourtTile key={n} court={n} scale={scale} />
              ))}
              {row.length === 1 ? <View className="hidden min-w-0 flex-1 md:flex" /> : null}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
