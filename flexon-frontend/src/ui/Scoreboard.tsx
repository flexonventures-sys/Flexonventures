import { useState } from 'react';
import { View } from 'react-native';
import type { CSSAnimationKeyframes } from 'react-native-reanimated';

import { kit } from '@/copy/en';
import { kitStyle, motion, typeScale, useReducedMotion } from '@/theme';

import { Ball } from './art/Ball';
import { cx } from './cx';
import { AnimatedView } from './motion/animated';
import { cssEasing } from './motion/easing';
import { RollingNumber, type RollDirection } from './motion/RollingNumber';
import { scoreBoxWidth } from './ScoreBox';
import type { GameScore, Side } from './ScoreLines';
import { Text } from './Text';

export type ScoreboardTeam = {
  /** Player names, one per line. */
  players: readonly string[];
  /** Short name for calls and flags: "Sen / Mehta". */
  short: string;
};

export type ScoreboardProps = {
  a: ScoreboardTeam;
  b: ScoreboardTeam;
  /** Finished games, oldest first. */
  games: readonly GameScore[];
  /** Current game points; games won when final. */
  points: GameScore;
  serving: Side | null;
  /** 1 = first server, 2 = second server, 0 = singles or none. */
  server?: 0 | 1 | 2;
  /** Score call shown big under the board: "6-6-2". */
  call: string;
  /** Status line: "Game 2. Sen / Mehta serving, second server". */
  status: string;
  /** Side on game point (or match point); `both` at a golden point under rally scoring. */
  gamePoint?: Side | 'both' | null;
  matchPoint?: boolean;
  /** Set when the match is over. */
  winner?: Side | null;
  /** The newest game chip appears with a short highlight. */
  newGame?: boolean;
  /**
   * A static ball-yellow line on the board after a game or the match is won:
   * "Game 2 to Sen / Mehta, 11-8". The screen clears it on the next rally.
   */
  result?: string | null;
  /** Undo rolls numbers down. */
  direction?: RollDirection;
  testID?: string;
};

const chipIn: CSSAnimationKeyframes = {
  from: { transform: [{ scale: 0.8 }], opacity: 0 },
  to: { transform: [{ scale: 1 }], opacity: 1 },
};
const flagIn: CSSAnimationKeyframes = { from: { opacity: 0 }, to: { opacity: 1 } };

/** With the logo mark, each side's points sit in a full-height board (serving or resting); else they float. */
const boards = kitStyle.mark === 'logo';
const boardWidth = scoreBoxWidth(typeScale['display-score']?.[0] ?? 96, 'score', 4);
const chipWidth = scoreBoxWidth(typeScale['display-2xs']?.[0] ?? 14, 'figure', 8);

/** The game-point flag: a slanted yellow label. It fades in once (170 ms); nothing else moves. */
export function GamePointFlag({ match = false }: { match?: boolean }) {
  const reduced = useReducedMotion();
  return (
    <AnimatedView
      className="h-[22px] justify-center bg-ball pl-2 pr-3"
      style={[
        { transform: [{ skewX: '-12deg' }] },
        reduced ? null : { animationName: flagIn, animationDuration: motion.duration.fast, animationTimingFunction: cssEasing.out },
      ]}
    >
      <View style={{ transform: [{ skewX: '12deg' }] }}>
        <Text variant="display-2xs" tone="on-ball" className="uppercase tracking-[0.84px] text-display-xs leading-[14px]">
          {match ? kit.score.matchPoint : kit.score.gamePoint}
        </Text>
      </View>
    </AnimatedView>
  );
}

/**
 * The match centre scoreboard on the dark slab: team bars, game chips, huge
 * rolling points, the serving ball that slides to the other side on a side out,
 * the score call, the game-point flag with a yellow outline, and a static
 * result line when a game or the match is won. Motion only where it tells
 * something (D-19).
 */
export function Scoreboard({
  a,
  b,
  games,
  points,
  serving,
  server = 0,
  call,
  status,
  gamePoint = null,
  matchPoint = false,
  winner = null,
  newGame = false,
  result = null,
  direction,
  testID,
}: ScoreboardProps) {
  const reduced = useReducedMotion();
  const [bigWidths, setBigWidths] = useState({ a: 56, b: 56 });
  const bigWidth = Math.max(bigWidths.a, bigWidths.b);
  const done = winner !== null;
  const live = !done && serving !== null;

  const side = (s: Side) => {
    const team = s === 'a' ? a : b;
    const value = s === 'a' ? points.a : points.b;
    const lost = done && winner !== s;
    const serves = live && serving === s;
    return (
      <View className={cx('relative h-[112px] flex-row items-center gap-3 overflow-hidden pl-4 md:h-[124px]', boards ? 'pr-0' : 'pr-4', s === 'b' && 'border-t border-slab-line')}>
        <View className={cx('my-4 w-1 self-stretch', s === 'a' ? 'bg-side-a' : 'bg-side-b')} />
        <View className="min-w-0 flex-1">
          <Text variant="body-strong" tone={lost ? 'on-slab-muted' : 'on-slab'} className="text-xl">
            {team.players.join('\n')}
          </Text>
          <View className="mt-2 min-h-[24px] flex-row gap-1.5">
            {games.map((g, i) => {
              const mine = s === 'a' ? g.a : g.b;
              const theirs = s === 'a' ? g.b : g.a;
              const won = mine > theirs;
              const pop = newGame && i === games.length - 1 && !reduced;
              return (
                <AnimatedView
                  key={i}
                  className={cx('h-6 items-center justify-center rounded-box pt-px', won ? 'bg-paper' : 'bg-slab-2')}
                  style={[{ width: chipWidth }, pop ? { animationName: chipIn, animationDuration: motion.duration.fast, animationTimingFunction: cssEasing.out } : undefined]}
                >
                  <Text variant="figure-2xs" tone={won ? 'ink' : 'on-slab-muted'}>
                    {mine}
                  </Text>
                </AnimatedView>
              );
            })}
          </View>
        </View>
        <View
          onLayout={(e) => {
            const w = Math.max(40, Math.round(e.nativeEvent.layout.width));
            setBigWidths((prev) => (prev[s] === w ? prev : { ...prev, [s]: w }));
          }}
          className={cx(boards ? 'items-center justify-center self-stretch' : 'items-end pr-0.5', serves ? 'bg-board-serve' : 'bg-board-rest')}
          style={boards ? { width: boardWidth } : undefined}
        >
          <RollingNumber
            value={value}
            direction={direction}
            variant="score"
            tone="inherit"
            textClassName={cx('tracking-normal', done && lost ? 'text-on-slab-muted' : serves ? 'text-on-board-serve' : 'text-on-board-rest')}
            clipPad={8}
            testID={testID ? `${testID}-points-${s}` : undefined}
          />
        </View>
      </View>
    );
  };

  return (
    <View testID={testID}>
      <View className={cx('relative overflow-hidden border-slab-line', gamePoint && !done ? 'border-2 border-ball' : 'border')}>
        {side('a')}
        {side('b')}
        {live ? (
          <AnimatedView
            aria-hidden
            pointerEvents="none"
            testID={testID ? `${testID}-serve-${serving}` : undefined}
            className="absolute top-0 h-[112px] w-[26px] items-center justify-center gap-1.5 md:h-[124px]"
            style={{
              right: (boards ? 0 : 16) + bigWidth + 14,
              transform: [{ translateY: serving === 'b' ? '100%' : '0%' }],
              transitionProperty: 'transform',
              transitionDuration: reduced ? 0 : motion.duration.serve,
              transitionTimingFunction: cssEasing.out,
            }}
          >
            <AnimatedView
              style={{
                transform: [{ rotate: serving === 'b' ? '210deg' : '0deg' }],
                transitionProperty: 'transform',
                transitionDuration: reduced ? 0 : motion.duration.serve,
                transitionTimingFunction: cssEasing.out,
              }}
            >
              <Ball size={24} />
            </AnimatedView>
            <View className={cx('flex-row gap-1', server === 0 && 'opacity-0')}>
              {[1, 2].map((n) => (
                <View
                  key={n}
                  className={cx('h-[7px] w-[7px] rounded-full', server >= n ? 'bg-ball' : 'border-[1.5px] border-on-slab-muted')}
                />
              ))}
            </View>
          </AnimatedView>
        ) : null}
        {result ? (
          <View testID={testID ? `${testID}-result` : undefined} className="flex-row items-center gap-2.5 bg-ball px-3.5 py-2.5">
            <Ball size={20} />
            <Text variant="display-md" tone="on-ball" className="min-w-0 flex-1 text-display-card leading-[22px]">
              {result}
            </Text>
          </View>
        ) : null}
      </View>
      <View className="mt-3 min-h-[36px] flex-row items-center justify-between gap-2.5">
        <View className="min-w-0 flex-1 flex-row flex-wrap items-center gap-x-2 gap-y-1.5">
          <Text variant="body-sm" tone="on-slab-muted">
            {status}
          </Text>
          {gamePoint && !done ? <GamePointFlag match={matchPoint} /> : null}
        </View>
        <RollingNumber value={call} direction={direction} variant="num-lg" tone="on-slab" textClassName="text-display-call tracking-[0.7px]" accessibilityLabel={call} />
      </View>
      <Text role="status" aria-live="polite" className="absolute h-px w-px overflow-hidden opacity-0" tone="inherit">
        {`${kit.score.summary(a.short, points.a, b.short, points.b)}. ${status}`}
      </Text>
    </View>
  );
}
