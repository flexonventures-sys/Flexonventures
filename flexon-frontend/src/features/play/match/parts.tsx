/** Pieces of the match centre that only it uses: stream block, stats bars, scorecard table, sticky score. */
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { matchCopy, matchWords } from '@/copy/play-match';
import type { MatchView } from '@/contract';
import { motion, useReducedMotion } from '@/theme';
import { AnimatedView, CourtTopDown, Icon, RollingNumber, ScoreBox, ServeDot, Text, cssEasing, cx, type RollDirection } from '@/ui';

import { embedUrlOf } from './model';

/** A section of the one-scroll match centre: display heading with a muted note on the right. */
export function Section({ title, note, children, testID, className, hideTitleFromLg = false, noteTestID }: { title: string; note?: ReactNode; children: ReactNode; testID?: string; className?: string; hideTitleFromLg?: boolean; noteTestID?: string }) {
  return (
    <View testID={testID} className={cx('pt-7', className)}>
      <View className={cx('mb-3 flex-row items-end justify-between gap-3', hideTitleFromLg && 'lg:hidden')}>
        <Text variant="section" heading={2} className="text-display-lg leading-[30px] md:text-display-stamp md:leading-[34px]">
          {title}
        </Text>
        {typeof note === 'string' ? (
          <Text variant="meta" tone="muted" className="pb-1" testID={noteTestID}>
            {note}
          </Text>
        ) : (
          note
        )}
      </View>
      {children}
    </View>
  );
}

/** One stat: side A's number, the label, side B's number, and two bars in proportion. */
export function StatCompare({ label, a, b, testID }: { label: string; a: number; b: number; testID?: string }) {
  const total = a + b;
  const share = total === 0 ? 0.5 : a / total;
  return (
    <View testID={testID} accessible accessibilityLabel={`${label}: ${a} to ${b}`} className="border-b border-line-soft pb-3 pt-3.5">
      <View className="flex-row items-end justify-between">
        <RollingNumber value={a} variant="display-lg" textClassName="text-display-title leading-[34px]" testID={testID ? `${testID}-a` : undefined} />
        <Text variant="body-sm" tone="muted" className="mb-1 flex-1 px-2 text-center">
          {label}
        </Text>
        <RollingNumber value={b} variant="display-lg" textClassName="text-display-title leading-[34px]" testID={testID ? `${testID}-b` : undefined} />
      </View>
      <View className="mt-2 h-[5px] flex-row gap-1">
        <View className="border border-court-mark bg-side-a" style={{ flexGrow: Math.max(share, 0.02), flexBasis: 0 }} />
        <View className="bg-text" style={{ flexGrow: Math.max(1 - share, 0.02), flexBasis: 0 }} />
      </View>
    </View>
  );
}

/** The scorecard: each side's score by game, the game in play marked. */
export function ScorecardTable({ match, names }: { match: MatchView; names: readonly [string, string] }) {
  const { score, status } = match;
  const live = status === 'live' && !score.matchOver;
  const games = live ? [...score.games, score.points] : score.games;
  const cols = Array.from({ length: Math.max(match.rules.bestOf, games.length) }, (_, i) => i);
  return (
    <View testID="scorecard-table" role="table" accessibilityLabel={matchCopy.scorecard} className="border border-line">
      <View role="row" className="flex-row border-b border-line bg-surface">
        <View className="min-w-0 flex-1 px-3 py-2" />
        {cols.map((i) => (
          <View key={i} role="columnheader" className="w-10 items-center py-2 md:w-[64px] lg:w-12 xl:w-[64px]">
            <Text variant="meta-strong" tone="muted">
              {matchWords(match.rules).gameShort(i + 1)}
            </Text>
          </View>
        ))}
        <View role="columnheader" className="w-10 items-center py-2 md:w-[64px] lg:w-12 xl:w-[64px]">
          <Text variant="meta-strong" tone="muted">
            {matchWords(match.rules).total}
          </Text>
        </View>
      </View>
      {([0, 1] as const).map((s) => (
        <View key={s} role="row" className={cx('flex-row items-center', s === 0 && 'border-b border-line-soft')}>
          <View className="min-w-0 flex-1 flex-row items-center gap-2 px-3 py-2.5">
            <View className={cx('h-5 w-1', s === 0 ? 'bg-side-a' : 'bg-side-b')} />
            <Text variant="label" numberOfLines={1} className="min-w-0 flex-1">
              {names[s]}
            </Text>
          </View>
          {cols.map((i) => {
            const g = games[i];
            const inPlay = live && i === games.length - 1;
            const won = g !== undefined && !inPlay && g[s] > g[s === 0 ? 1 : 0];
            const serving = score.server === s;
            return (
              <View key={i} role="cell" className={cx('h-11 w-10 items-center justify-center md:w-[64px] lg:w-12 xl:w-[64px]', inPlay && (serving ? 'bg-pts-serve' : 'bg-pts-rest'))} testID={`scorecard-${s}-${i}`}>
                <Text variant="figure-sm" tone={inPlay ? 'inherit' : won ? 'default' : 'muted'} className={inPlay ? (serving ? 'text-on-pts-serve' : 'text-on-pts-rest') : undefined}>
                  {g === undefined ? '' : String(g[s])}
                </Text>
              </View>
            );
          })}
          <View role="cell" className="h-11 w-10 items-center justify-center md:w-[64px] lg:w-12 xl:w-[64px]">
            <Text variant="figure-sm">{String(score.gamesWon[s])}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * The court's stream: a poster that loads the YouTube player on a press (no request before), with the score
 * as a bar under it, never over the video (C-38). With no link, or offline, a message takes its place.
 */
export function StreamBlock({ match, names, offline, direction }: { match: MatchView; names: readonly [string, string]; offline: boolean; direction?: RollDirection }) {
  const [playing, setPlaying] = useState(false);
  const embed = match.streamUrl ? embedUrlOf(match.streamUrl) : null;
  const points = match.score.points;
  // The serving side's point box is lit, as on the scoreboard; no side is lit once the match is over.
  const server = match.status !== 'live' || match.score.matchOver ? null : match.score.server;
  const box = (side: 0 | 1) => (server === side ? { box: 'bg-pts-serve', text: 'text-on-pts-serve' } : { box: 'bg-pts-rest', text: 'text-on-pts-rest' });

  let player: ReactNode;
  if (offline) {
    player = <Message icon="nowifi" text={matchCopy.offlineStream} testID="stream-offline" />;
  } else if (!match.streamUrl || !embed) {
    player = <Message icon="x" text={matchCopy.noStream(match.court)} testID="stream-none" />;
  } else if (playing && Platform.OS === 'web') {
    player = (
      <View testID="stream-player" className="aspect-video w-full bg-ink">
        <iframe title={matchCopy.streamLabel(match.court)} src={embed} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen style={{ border: 0, width: '100%', height: '100%' }} />
      </View>
    );
  } else {
    player = (
      <Pressable
        testID="stream-player"
        role="button"
        accessibilityLabel={`${matchCopy.playStream}: ${matchCopy.streamLive(match.court)}`}
        onPress={() => setPlaying(true)}
        className="relative aspect-video w-full overflow-hidden bg-court"
      >
        <View className="absolute inset-0">
          <CourtTopDown margin={5} />
        </View>
        <View className="absolute left-2.5 top-2.5 rounded-pill bg-ink px-2.5 py-1.5">
          <Text variant="meta-strong" tone="paper">
            {matchCopy.streamLive(match.court)}
          </Text>
        </View>
        <View className="absolute inset-0 items-center justify-center">
          <View className="h-16 w-16 items-center justify-center rounded-full bg-paper">
            <Icon name="play" filled size={26} tone="on-ball" />
          </View>
        </View>
      </Pressable>
    );
  }

  return (
    <View testID="stream-block">
      {player}
      <View testID="stream-score" accessible accessibilityLabel={`${names[0]} ${points[0]}, ${names[1]} ${points[1]}`} className="flex-row items-stretch bg-slab lg:bg-slab-2">
        <Text variant="label-strong" tone="on-slab" numberOfLines={1} className="min-w-0 flex-1 px-3 py-2.5">
          {names[0]}
        </Text>
        <ScoreBox fontSize={23} className={box(0).box}>
          <RollingNumber value={points[0]} direction={direction} variant="display-md" tone="inherit" textClassName={cx('text-[23px] leading-[26px]', box(0).text)} />
        </ScoreBox>
        <ScoreBox fontSize={23} className={cx('ml-px', box(1).box)}>
          <RollingNumber value={points[1]} direction={direction} variant="display-md" tone="inherit" textClassName={cx('text-[23px] leading-[26px]', box(1).text)} />
        </ScoreBox>
        <Text variant="label-strong" tone="on-slab" numberOfLines={1} className="min-w-0 flex-1 px-3 py-2.5 text-right">
          {names[1]}
        </Text>
      </View>
      <Text variant="body-sm" tone="muted" className="mt-2.5 max-w-[60ch] lg:text-on-slab-muted">
        {matchCopy.streamCaption}
      </Text>
    </View>
  );
}

function Message({ icon, text, testID }: { icon: 'nowifi' | 'x'; text: string; testID: string }) {
  return (
    <View testID={testID} role="status" className="aspect-video w-full items-center justify-center gap-3 bg-sunken px-6 lg:bg-slab-2">
      <Icon name={icon} size={28} tone="muted" />
      <Text variant="body" tone="muted" className="max-w-[36ch] text-center lg:text-on-slab-muted">
        {text}
      </Text>
    </View>
  );
}

/** The compact scoreboard that slides in under the top of the page once the big one has scrolled away (phones). */
export function StickyScore({ visible, names, points, serving, call, direction }: { visible: boolean; names: readonly [string, string]; points: readonly [number, number]; serving: 0 | 1 | null; call: string; direction?: RollDirection }) {
  const reduced = useReducedMotion();
  return (
    <AnimatedView
      testID="sticky-score"
      aria-hidden={!visible}
      pointerEvents="none"
      className="absolute left-0 right-0 top-0 z-10 border-t border-slab-line bg-slab lg:hidden"
      style={{
        transform: [{ translateY: visible ? 0 : -72 }],
        opacity: visible ? 1 : 0,
        transitionProperty: ['transform', 'opacity'],
        transitionDuration: reduced ? 0 : motion.duration.medium,
        transitionTimingFunction: cssEasing.out,
      }}
    >
      <View className="flex-row items-center gap-4 px-4 py-1">
        <View className="min-w-0 flex-1 gap-1">
          {([0, 1] as const).map((side) => (
            <View key={side} className="flex-row items-center gap-2">
              <View className={serving === side ? 'opacity-100' : 'opacity-0'}>
                <ServeDot />
              </View>
              <Text variant="label-strong" tone="on-slab" numberOfLines={1} className="min-w-0 flex-1">
                {names[side]}
              </Text>
              <View className={cx('h-6 w-8 items-center justify-center', serving === side ? 'bg-pts-serve' : 'bg-pts-rest')}>
                <RollingNumber value={points[side]} direction={direction} variant="figure-sm" tone="inherit" textClassName={serving === side ? 'text-on-pts-serve' : 'text-on-pts-rest'} />
              </View>
            </View>
          ))}
        </View>
        <RollingNumber value={call} direction={direction} variant="figure-sm" tone="on-slab-muted" textClassName="text-2xl tracking-[0.8px]" />
      </View>
    </AnimatedView>
  );
}
