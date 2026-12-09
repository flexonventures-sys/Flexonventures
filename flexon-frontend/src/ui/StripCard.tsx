import { View } from 'react-native';

import { kit } from '@/copy/en';

import { cx } from './cx';
import { PressScale } from './motion/PressScale';
import { ScoreLines, scoreSummary, type ScoreLinesProps } from './ScoreLines';
import { LiveStatus } from './Tag';
import { Text } from './Text';

export type MatchHeadProps = {
  state: ScoreLinesProps['state'];
  court: number | string;
  category: string;
  onSlab?: boolean;
  /** Court in bold (match rows). */
  strongCourt?: boolean;
};

/** "Live  Court 1  Men's doubles open": the head of a match card or row. The category wraps under on a narrow card. */
export function MatchHead({ state = 'live', court, category, onSlab = false, strongCourt = false }: MatchHeadProps) {
  const muted = onSlab ? 'on-slab-muted' : 'muted';
  return (
    <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
      {state === 'live' ? (
        <LiveStatus onSlab={onSlab} />
      ) : (
        <Text variant="meta-strong" tone={onSlab ? 'on-slab' : 'default'} className="shrink-0">
          {state === 'final' ? kit.status.final : kit.status.next}
        </Text>
      )}
      <Text variant="meta" tone={strongCourt ? (onSlab ? 'on-slab' : 'default') : muted} className={cx('shrink-0', strongCourt && 'font-sans-bold')} numberOfLines={1}>
        {typeof court === 'number' ? `Court ${court}` : court}
      </Text>
      <Text variant="meta" tone={muted} className="min-w-0 shrink">
        {category}
      </Text>
    </View>
  );
}

export type StripCardProps = ScoreLinesProps & {
  court: number | string;
  category: string;
  /** Status line under the score: "Game 2. Sen / Mehta serving, second server". */
  footer: string;
  onPress?: () => void;
};

/** The live-match card on the dark "On court now" rail. */
export function StripCard({ court, category, footer, onPress, testID, ...score }: StripCardProps) {
  return (
    <PressScale
      testID={testID}
      role="link"
      accessibilityLabel={`Court ${court}, ${category}. ${scoreSummary(score)}. ${footer}`}
      onPress={onPress}
      scaleTo={0.975}
      className="w-full flex-1 overflow-hidden rounded-tile border border-slab-line bg-band-card px-3 pb-3 pt-3"
    >
      <View className="mb-2">
        <MatchHead state={score.state} court={court} category={category} onSlab />
      </View>
      <ScoreLines {...score} size="card" onSlab />
      <View className="flex-1" />
      <View className="pt-2">
        <Text variant="meta" tone="on-slab-muted" testID={testID ? `${testID}-footer` : undefined}>
          {footer}
        </Text>
      </View>
    </PressScale>
  );
}

export type MatchRowProps = ScoreLinesProps & {
  court: number | string;
  /** "Men's doubles open, Quarter-final 1". */
  category: string;
  onPress?: () => void;
};

/** A match in a list (Matches tab): head line, then large score lines. */
export function MatchRow({ court, category, onPress, testID, ...score }: MatchRowProps) {
  return (
    <PressScale
      testID={testID}
      role="link"
      accessibilityLabel={`Court ${court}, ${category}. ${scoreSummary(score)}`}
      onPress={onPress}
      scaleTo={0.985}
      disabled={!onPress}
      className="border-b border-line-soft pb-3 pt-3.5"
    >
      <View className="mb-1.5">
        <MatchHead state={score.state} court={court} category={category} strongCourt />
      </View>
      <ScoreLines {...score} size="row" />
    </PressScale>
  );
}
