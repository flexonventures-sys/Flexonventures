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

/** "Live  Court 1  Men's doubles open": the head of a match card or row. */
/** The state, the court and the category; only the category is ever cut short. */
export function MatchHead({ state = 'live', court, category, onSlab = false, strongCourt = false }: MatchHeadProps) {
  const muted = onSlab ? 'on-slab-muted' : 'muted';
  return (
    <View className="flex-row items-center gap-2 overflow-hidden">
      {state === 'live' ? (
        <LiveStatus onSlab={onSlab} />
      ) : (
        <Text variant="meta-strong" tone={onSlab ? 'on-slab' : 'default'} className="shrink-0 text-[12.5px]">
          {state === 'final' ? kit.status.final : kit.status.next}
        </Text>
      )}
      <Text variant="meta" tone={strongCourt ? (onSlab ? 'on-slab' : 'default') : muted} className={cx('shrink-0 text-[12.5px]', strongCourt && 'font-sans-bold')} numberOfLines={1}>
        {typeof court === 'number' ? `Court ${court}` : court}
      </Text>
      <Text variant="meta" tone={muted} className="min-w-0 flex-shrink text-[12.5px]" numberOfLines={1}>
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
      className="w-full overflow-hidden rounded-tile border border-slab-line bg-slab-2 px-3 pb-[11px] pt-3"
    >
      <View className="mb-2">
        <MatchHead state={score.state} court={court} category={category} onSlab />
      </View>
      <ScoreLines {...score} size="card" onSlab />
      <Text variant="meta" tone="on-slab-muted" numberOfLines={1} className="mt-2 text-[12.5px]">
        {footer}
      </Text>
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
