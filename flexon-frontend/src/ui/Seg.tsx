import { Pressable, View } from 'react-native';

import { SlidingIndicator } from './motion/SlidingIndicator';
import { Text } from './Text';
import { WithInfo } from './Info';

export type SegOption<T extends string> = { value: T; label: string; accessibilityLabel?: string };

export type SegProps<T extends string> = {
  options: readonly SegOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Spoken name of the group: "Show matches". */
  accessibilityLabel: string;
  testID?: string;
};

/**
 * A segmented pill control: equal segments on a surface track, a thumb with a control outline (3:1 on the track in
 * both themes) slides to the choice. A label too long for its segment wraps at a word onto a second line; it is never
 * cut off ("Mixed pair" at 390).
 */
export function Seg<T extends string>(props: SegProps<T>) {
  return (
    <WithInfo id={props.testID} title={props.accessibilityLabel} grow>
      <SegBody {...props} />
    </WithInfo>
  );
}

function SegBody<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  testID,
}: SegProps<T>) {
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  return (
    <View
      testID={testID}
      role="radiogroup"
      accessibilityLabel={accessibilityLabel}
      className="relative flex-row rounded-pill bg-surface p-1"
    >
      <SlidingIndicator
        index={index}
        count={options.length}
        trackClassName="top-1 bottom-1 left-1 right-1"
        className="rounded-pill border-control border-seg-on-edge bg-seg-on shadow-sm"
        testID={testID ? `${testID}-thumb` : undefined}
      />
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            role="radio"
            aria-checked={selected}
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            onPress={() => {
              if (!selected) onChange(option.value);
            }}
            className="min-h-[44px] min-w-0 flex-1 items-center justify-center rounded-pill px-2 py-1"
          >
            <Text
              variant="label"
              tone={selected ? 'inherit' : 'muted'}
              className={selected ? 'text-center leading-[17px] text-on-seg-on' : 'text-center leading-[17px]'}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
