import { View } from 'react-native';

import { kit } from '@/copy/en';

import { cx } from './cx';
import { Text } from './Text';

export type Step = { title: string; detail?: string };

export type StepsProps = {
  steps: readonly Step[];
  /** Index of the current step; earlier steps are done. Use steps.length when all are done. */
  current: number;
  /** On the dark slab (the lineup window card). */
  onSlab?: boolean;
  testID?: string;
};

/**
 * A wizard or window progress: one bar per step, green done, blue now (yellow on the slab), grey to come. With more
 * than four steps a phone shows the bars only, so no title breaks mid-word in a narrow cell ("Categori / es"); the
 * screen names the current step and "Step n of N" itself (the wizard, the entry flow). Titles show from 768 px.
 */
export function Steps({ steps, current, onSlab = false, testID }: StepsProps) {
  const compact = steps.length > 4;
  return (
    <View
      testID={testID}
      role="list"
      accessibilityLabel={kit.steps.progress(Math.min(current + 1, steps.length), steps.length)}
      className="flex-row gap-1.5"
    >
      {steps.map((step, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'todo';
        const bar =
          state === 'done'
            ? onSlab
              ? 'border-ok-slab'
              : 'border-ok-fill'
            : state === 'current'
              ? onSlab
                ? 'border-ball'
                : 'border-court-ink'
              : onSlab
                ? 'border-slab-3'
                : 'border-line';
        return (
          <View
            key={step.title}
            role="listitem"
            accessibilityLabel={`${step.title}, ${kit.steps[state]}${step.detail ? `. ${step.detail}` : ''}`}
            className={cx('min-w-0 flex-1 border-t-4', compact ? 'md:pt-2' : 'pt-2', bar)}
          >
            <View className={compact ? 'hidden md:flex' : undefined}>
              <Text
                variant="meta-strong"
                className="text-2xs md:text-xs"
                // A long word in a narrow cell ("Registration") shrinks to fit rather than break mid-letter.
                fit
                tone={
                  onSlab
                    ? state === 'current'
                      ? 'on-slab'
                      : 'on-slab-muted'
                    : state === 'todo'
                      ? 'muted'
                      : 'default'
                }
              >
                {step.title}
              </Text>
              {step.detail ? (
                <Text
                  variant="caption"
                  tone={onSlab ? 'on-slab-muted' : 'muted'}
                  className="leading-[16px]"
                >
                  {step.detail}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
