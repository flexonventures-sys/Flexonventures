import { Pressable, View } from 'react-native';
import type { CSSAnimationKeyframes } from 'react-native-reanimated';

import { kit } from '@/copy/en';
import { motion, useReducedMotion } from '@/theme';

import { Icon } from './art/Icon';
import { Button } from './Button';
import { cx } from './cx';
import { AnimatedView } from './motion/animated';
import { cssEasing } from './motion/easing';
import { ScoreLines, type ScoreLinesProps } from './ScoreLines';
import { LiveStatus, Tag, type TagTone } from './Tag';
import { Text } from './Text';

const flash: CSSAnimationKeyframes = { from: { opacity: 1 }, to: { opacity: 0 } };

export type CourtCardState = 'live' | 'free' | 'problem';

export type CourtCardProps = {
  court: number;
  state: CourtCardState;
  /** "Men's doubles open, Quarter-final 1". */
  category: string;
  referee: string;
  refereeOnline?: boolean;
  /** Extra line under the referee: "Stream on, 24 of 30 min". */
  note?: string;
  /** 0 to 1: time used of the slot (a thin bar). */
  elapsed?: number;
  /** Live and problem courts. */
  score?: Omit<ScoreLinesProps, 'size' | 'onSlab'>;
  /** Problem courts: what is wrong, in words. */
  problem?: string;
  /** Free courts: the next match. */
  next?: { time: string; a: string; b: string };
  onScore?: () => void;
  onManage?: () => void;
  onStart?: () => void;
  /** The start button's words ("Start match" by default). */
  startLabel?: string;
  /** Replaces Live or Free in the card head: "Called", "Awaiting confirm". */
  statusLabel?: string;
  /** Tone of the head tag when `statusLabel` is set (free cards: `open` for a called match). */
  statusTone?: TagTone;
  /** Change to highlight the card's outline briefly (a match just started). */
  flashKey?: number;
  testID?: string;
};

/**
 * A court on the organiser's board. Live: black card with score lines, meta and
 * Score and Manage. Free: light card with the next match and Start match.
 * Problem: live card with an amber outline and the problem in words.
 */
export function CourtCard({
  court,
  state,
  category,
  referee,
  refereeOnline = true,
  note,
  elapsed,
  score,
  problem,
  next,
  onScore,
  onManage,
  onStart,
  startLabel = kit.court.startMatch,
  statusLabel,
  statusTone,
  flashKey = 0,
  testID,
}: CourtCardProps) {
  const reduced = useReducedMotion();
  const free = state === 'free';
  const title = `Court ${court}`;

  return (
    <View
      testID={testID}
      role="group"
      accessibilityLabel={`${title}, ${statusLabel ?? (free ? kit.status.free : kit.status.live)}`}
      className={cx(
        'relative min-w-0 flex-1 rounded-tile',
        free ? 'bg-surface' : 'border border-slab-edge bg-slab',
        state === 'problem' && 'border-2 border-warn-slab',
      )}
    >
      <View className="flex-row items-center justify-between gap-1.5 px-2.5 pb-1.5 pt-[11px]">
        <Text variant="card" heading={3} tone={free ? 'default' : 'on-slab'} className="text-[25px] leading-[25px] lg:text-[30px] lg:leading-[30px]">
          {title}
        </Text>
        {statusLabel ? (
          <Tag label={statusLabel} tone={statusTone ?? (free ? 'line' : 'white')} />
        ) : free ? (
          <Tag label={kit.status.free} tone="line" />
        ) : (
          <LiveStatus onSlab />
        )}
      </View>
      <View className="flex-1 px-2.5 pb-2.5">
        {free && next ? (
          <>
            <View className="mb-1.5 mt-0.5 flex-row items-baseline gap-1.5">
              <Text variant="label" tone="muted" className="text-[12px]">
                {kit.court.next}
              </Text>
              <Text variant="display-lg" className="text-[30px] leading-[30px]">
                {next.time}
              </Text>
            </View>
            <Text variant="body" className="text-[14px] leading-[20px]">
              {`${next.a}\n${next.b}`}
            </Text>
          </>
        ) : score ? (
          <ScoreLines {...score} size="board" onSlab />
        ) : null}
        <Text variant="meta" tone={free ? 'muted' : 'on-slab-muted'} className="mt-[7px] text-[12px] leading-[17px] lg:text-[13px]">
          {category}
          {'\n'}
          {kit.court.referee}{' '}
          <Text variant="meta-strong" tone={free ? 'default' : 'on-slab'} className="font-sans-semibold text-[12px] lg:text-[13px]">
            {referee}
          </Text>
          {free ? null : (
            <>
              <Text variant="meta" tone={refereeOnline ? 'ok-slab' : 'warn-slab'} className="text-[12px] lg:text-[13px]">
                {refereeOnline ? ' \u25CF\u00A0' : ' \u25CB\u00A0'}
              </Text>
              {refereeOnline ? kit.status.online.toLowerCase() : kit.status.offline.toLowerCase()}
            </>
          )}
          {note ? `\n${note}` : ''}
        </Text>
        {elapsed !== undefined && !free ? (
          <View className="mt-2 h-1 bg-slab-3" aria-hidden>
            <View className="h-full bg-on-slab-muted" style={{ width: `${Math.min(1, Math.max(0, elapsed)) * 100}%` }} />
          </View>
        ) : null}
        {state === 'problem' && problem ? (
          <View className="mt-2 flex-row items-start gap-1.5">
            <Icon name="warn" size={15} tone="warn-slab" />
            <Text variant="meta-strong" tone="warn-slab" className="min-w-0 flex-1 text-[12px] leading-[16px]">
              {problem}
            </Text>
          </View>
        ) : null}
      </View>
      {free ? (
        onStart || onManage ? (
          // Side by side when both labels fit; on a narrow card Manage wraps under Start, so no label is cut.
          <View className="flex-row flex-wrap gap-2 px-3 pb-3">
            {onStart ? (
              <View className="grow">
                <Button label={startLabel} accessibilityLabel={`${startLabel}, ${title}`} variant="yellow" size="sm" fullWidth onPress={onStart} />
              </View>
            ) : null}
            {onManage ? (
              <View className={onStart ? 'grow' : 'min-w-0 flex-1'}>
                <Button label={kit.court.manage} accessibilityLabel={`${kit.court.manage}, ${title}`} variant="outline" size="sm" fullWidth onPress={onManage} />
              </View>
            ) : null}
          </View>
        ) : null
      ) : (
        <View className="flex-row border-t border-slab-line">
          <Pressable role="button" accessibilityLabel={`${kit.court.score}, ${title}`} onPress={onScore} className="min-h-[46px] flex-1 items-center justify-center active:bg-slab-2">
            <Text variant="label-strong" tone="on-slab" className="text-[13.5px]">
              {kit.court.score}
            </Text>
          </Pressable>
          <Pressable
            role="button"
            accessibilityLabel={`${kit.court.manage}, ${title}`}
            onPress={onManage}
            className="min-h-[46px] flex-1 items-center justify-center border-l border-slab-line active:bg-slab-2"
          >
            <Text variant="label-strong" tone="on-slab" className="text-[13.5px]">
              {kit.court.manage}
            </Text>
          </Pressable>
        </View>
      )}
      {flashKey > 0 && !reduced ? (
        <AnimatedView
          key={flashKey}
          pointerEvents="none"
          aria-hidden
          className="absolute inset-0 border-[3px] border-ball"
          style={{ animationName: flash, animationDuration: motion.duration.serve, animationTimingFunction: cssEasing.out, animationFillMode: 'both' }}
        />
      ) : null}
    </View>
  );
}
