import { View } from 'react-native';

import { kit } from '@/copy/en';
import { motion, useReducedMotion } from '@/theme';

import { ServeDot } from './art/Ball';
import { cx } from './cx';
import { AnimatedView } from './motion/animated';
import { cssEasing } from './motion/easing';
import { RollingNumber, type RollDirection } from './motion/RollingNumber';
import { Text } from './Text';

export type Side = 'a' | 'b';

export type GameScore = { a: number; b: number };

export type ScoreState = 'live' | 'final' | 'next';

/** Size of score lines: rail card, match list row, organiser court board. */
export type ScoreLinesSize = 'card' | 'row' | 'board';

const sizes: Record<ScoreLinesSize, { row: string; pad: string; name: string; games: string; gap: string; box: string; num: string; dot: string; dotPx: number }> = {
  card: {
    row: 'h-[27px]',
    pad: 'pl-[19px]',
    name: 'text-[14.5px]',
    games: 'text-[17px] leading-[17px]',
    gap: 'gap-[7px]',
    box: 'h-[23px] min-w-[30px] px-1',
    num: 'text-[19px] leading-[19px]',
    dot: 'w-[11px]',
    dotPx: 11,
  },
  row: {
    row: 'h-[34px]',
    pad: 'pl-[19px]',
    name: 'text-[16px]',
    games: 'text-[21px] leading-[21px]',
    gap: 'gap-3',
    box: 'h-7 min-w-[34px] px-1',
    num: 'text-[22px] leading-[22px]',
    dot: 'w-[11px]',
    dotPx: 11,
  },
  board: {
    row: 'h-[26px] lg:h-[32px]',
    pad: 'pl-[15px] lg:pl-[19px]',
    name: 'text-[13.5px] lg:text-[16px]',
    games: 'text-[16px] leading-[16px] lg:text-[20px] lg:leading-[20px]',
    gap: 'gap-[5px] lg:gap-2',
    box: 'h-[23px] min-w-[26px] px-0.5 lg:h-[27px] lg:min-w-[34px]',
    num: 'text-[19px] leading-[19px] lg:text-[22px] lg:leading-[22px]',
    dot: 'w-[9px] lg:w-[11px]',
    dotPx: 10,
  },
};

export type ScoreLinesProps = {
  a: string;
  b: string;
  /** Finished games, oldest first. */
  games?: readonly GameScore[];
  /** Points in the current game (live) or games won (final). */
  points?: GameScore;
  serving?: Side | null;
  state?: ScoreState;
  /** The winner, when final. */
  winner?: Side | null;
  /** Start time for a match that is next: "12:30 PM". */
  nextTime?: string;
  size?: ScoreLinesSize;
  onSlab?: boolean;
  /** Undo rolls the points down. */
  direction?: RollDirection;
  testID?: string;
};

/** One spoken line for the whole score. */
export function scoreSummary({ a, b, points, serving, state, winner }: ScoreLinesProps): string {
  if (state === 'next' || !points) return `${a} v ${b}`;
  const base = kit.score.summary(a, points.a, b, points.b);
  if (state === 'final' && winner) return `${kit.status.final}. ${base}`;
  return serving ? `${base}. ${kit.score.serving(serving === 'a' ? a : b, '')}` : base;
}

/**
 * Two score lines with a serving dot in a fixed lane before the names: earlier
 * games as grey numerals (the winner's brighter) and the current points in a
 * yellow box that rolls. On a side out the one dot slides to the other line.
 */
export function ScoreLines(props: ScoreLinesProps) {
  const { a, b, games = [], points = { a: 0, b: 0 }, serving = null, state = 'live', winner = null, nextTime, size = 'card', onSlab = false, direction, testID } = props;
  const s = sizes[size];
  const reduced = useReducedMotion();
  const next = state === 'next';
  const showDot = serving !== null && state === 'live';

  const line = (side: Side) => {
    const name = side === 'a' ? a : b;
    const lost = state === 'final' && winner !== null && winner !== side;
    const won = state === 'final' && winner === side;
    return (
      <View className={cx('flex-row items-center', size === 'board' ? 'gap-1.5 lg:gap-2' : 'gap-2', s.row, showDot ? s.pad : undefined)}>
        <Text
          variant="body"
          tone={lost ? (onSlab ? 'on-slab-muted' : 'muted') : onSlab ? 'on-slab' : 'default'}
          numberOfLines={1}
          className={cx('min-w-0 flex-1', s.name, won ? 'font-sans-bold' : undefined)}
        >
          {name}
        </Text>
        {next ? (
          side === 'a' && nextTime ? (
            <Text variant="figure-sm" tone={onSlab ? 'on-slab' : 'default'}>
              {nextTime}
            </Text>
          ) : null
        ) : (
          <>
            <View className={cx('flex-row', s.gap)}>
              {games.map((g, i) => {
                const mine = side === 'a' ? g.a : g.b;
                const theirs = side === 'a' ? g.b : g.a;
                return (
                  <Text
                    key={i}
                    variant="figure-xs"
                    tone={mine > theirs ? (onSlab ? 'on-slab' : 'default') : onSlab ? 'on-slab-muted' : 'muted'}
                    className={cx('min-w-[13px] text-right', s.games)}
                  >
                    {mine}
                  </Text>
                );
              })}
            </View>
            <RollingNumber
              value={side === 'a' ? points.a : points.b}
              direction={direction}
              variant="figure-sm"
              tone="on-ball"
              textClassName={s.num}
              className={cx('items-center justify-center rounded-box bg-ball', s.box)}
            />
          </>
        )}
      </View>
    );
  };

  return (
    <View testID={testID} accessible accessibilityLabel={scoreSummary(props)} className="relative">
      {showDot ? (
        <View aria-hidden className={cx('absolute bottom-0 left-0 top-0', s.dot)}>
          <AnimatedView
            testID={testID ? `${testID}-serve-${serving}` : undefined}
            className="h-1/2 items-center justify-center"
            style={{
              transform: [{ translateY: serving === 'b' ? '100%' : '0%' }],
              transitionProperty: 'transform',
              transitionDuration: reduced ? 0 : motion.duration.serve,
              transitionTimingFunction: cssEasing.out,
            }}
          >
            <ServeDot size={s.dotPx} />
          </AnimatedView>
        </View>
      ) : null}
      {line('a')}
      {line('b')}
    </View>
  );
}
