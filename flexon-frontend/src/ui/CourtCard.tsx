import { Pressable, View } from 'react-native';
import type { CSSAnimationKeyframes } from 'react-native-reanimated';

import { kit } from '@/copy/en';
import { motion, useReducedMotion } from '@/theme';

import { Icon } from './art/Icon';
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

const looks = {
  lead: { box: 'bg-ball active:opacity-80', text: 'text-on-ball', line: '' },
  page: { box: 'active:bg-sunken', text: 'text-text', line: 'border-line' },
  slab: { box: 'active:bg-slab-2', text: 'text-on-slab', line: 'border-slab-line' },
} as const;

/** One cell of a court card's action bar. */
function CardAction({ label, spoken, look, divided = false, onPress }: { label: string; spoken: string; look: keyof typeof looks; divided?: boolean; onPress?: () => void }) {
  const l = looks[look];
  return (
    <Pressable
      role="button"
      accessibilityLabel={spoken}
      onPress={onPress}
      className={cx('focus-inset min-h-[48px] flex-1 items-center justify-center px-2', l.box, divided && cx('border-l', l.line))}
    >
      <Text variant="label-strong" tone="inherit" className={cx('text-center', l.text)}>
        {label}
      </Text>
    </Pressable>
  );
}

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
        free ? 'bg-surface shadow-card' : 'border border-slab-edge bg-slab',
        state === 'problem' && 'border-2 border-warn-slab',
      )}
    >
      <View className="items-start gap-y-1 px-2.5 pb-1.5 pt-3 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-x-2">
        <Text variant="card" heading={3} tone={free ? 'default' : 'on-slab'} className="text-display-court lg:text-display-court-lg">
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
              <Text variant="label" tone="muted" className="text-2xs">
                {kit.court.next}
              </Text>
              <Text variant="num-lg" className="text-display-court-lg">
                {next.time}
              </Text>
            </View>
            <Text variant="body" className="text-base">
              {`${next.a}\n${next.b}`}
            </Text>
          </>
        ) : score ? (
          <ScoreLines {...score} size="board" onSlab />
        ) : null}
        <Text variant="meta" tone={free ? 'muted' : 'on-slab-muted'} className="mt-2 text-2xs leading-[17px] lg:text-xs">
          {category}
          {'\n'}
          {kit.court.referee}{' '}
          <Text variant="meta-strong" tone={free ? 'default' : 'on-slab'} className="font-sans-semibold text-2xs lg:text-xs">
            {referee}
          </Text>
          {free ? null : (
            <>
              <Text variant="meta" tone={refereeOnline ? 'ok-slab' : 'warn-slab'} className="text-2xs lg:text-xs">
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
            <Text variant="meta-strong" tone="warn-slab" className="min-w-0 flex-1 text-2xs">
              {problem}
            </Text>
          </View>
        ) : null}
      </View>
      {free ? (
        onStart || onManage ? (
          // The card's foot is its action bar: Start on the lead colour, Manage beside it. Labels wrap, never cut.
          <View className="flex-row border-t border-line">
            {onStart ? <CardAction label={startLabel} spoken={`${startLabel}, ${title}`} look="lead" onPress={onStart} /> : null}
            {onManage ? <CardAction label={kit.court.manage} spoken={`${kit.court.manage}, ${title}`} look="page" divided={Boolean(onStart)} onPress={onManage} /> : null}
          </View>
        ) : null
      ) : (
        <View className="flex-row border-t border-slab-line">
          <CardAction label={kit.court.score} spoken={`${kit.court.score}, ${title}`} look="slab" onPress={onScore} />
          <CardAction label={kit.court.manage} spoken={`${kit.court.manage}, ${title}`} look="slab" divided onPress={onManage} />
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
