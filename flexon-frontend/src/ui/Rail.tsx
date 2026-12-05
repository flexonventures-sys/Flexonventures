import { useState, type ReactElement } from 'react';
import { FlatList, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { kit } from '@/copy/en';
import { motion, spacing, useReducedMotion } from '@/theme';

import { cx } from './cx';
import { AnimatedView } from './motion/animated';
import { cssEasing } from './motion/easing';
import { webStyle } from './webStyle';

export type RailProps<T> = {
  data: readonly T[];
  renderItem: (item: T, index: number) => ReactElement;
  keyExtractor: (item: T, index: number) => string;
  /** Width of one card in px; the next card peeks in after it. */
  itemWidth: number;
  gap?: number;
  /** Spoken name: the section title. */
  title: string;
  /** Cards that are not controls: the rail itself takes keyboard focus so arrow keys can scroll it. */
  keyboardScroll?: boolean;
  /** Dots on the dark band: slab line and ball yellow. */
  onSlab?: boolean;
  /** Left and right padding, so the first card lines up with the page gutter. */
  inset?: number;
  testID?: string;
};

/** Which card is at the start of the rail, given the scroll offset. */
export function railIndex(offset: number, interval: number, count: number, atEnd: boolean): number {
  if (count === 0) return 0;
  if (atEnd) return count - 1;
  return Math.min(count - 1, Math.max(0, Math.round(offset / interval)));
}

/**
 * A sideways rail of cards that snaps card by card, shows a peek of the next
 * card and a row of position dots (hidden when everything fits).
 */
export function Rail<T>({
  data,
  renderItem,
  keyExtractor,
  itemWidth,
  gap = 10,
  title,
  keyboardScroll = false,
  onSlab = false,
  inset = spacing.gutter.base,
  testID,
}: RailProps<T>) {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [overflow, setOverflow] = useState(data.length > 1);
  const [viewport, setViewport] = useState(0);
  const interval = itemWidth + gap;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const max = contentSize.width - layoutMeasurement.width;
    setIndex(railIndex(contentOffset.x, interval, data.length, max > 4 && contentOffset.x >= max - 2));
  };

  return (
    <View testID={testID}>
      <FlatList
        horizontal
        data={data}
        keyExtractor={keyExtractor}
        renderItem={({ item, index: i }) => (
          <View role="listitem" style={[{ width: itemWidth, marginRight: i === data.length - 1 ? 0 : gap }, webStyle({ scrollSnapAlign: 'start' })]}>
            {renderItem(item, i)}
          </View>
        )}
        accessibilityLabel={kit.rail.swipe(title)}
        role="list"
        tabIndex={keyboardScroll ? 0 : undefined}
        showsHorizontalScrollIndicator={false}
        snapToInterval={interval}
        snapToAlignment="start"
        decelerationRate="fast"
        disableIntervalMomentum
        onScroll={onScroll}
        scrollEventThrottle={32}
        onLayout={(e) => setViewport(e.nativeEvent.layout.width)}
        onContentSizeChange={(w) => setOverflow(viewport === 0 ? data.length > 1 : w > viewport + 4)}
        contentContainerStyle={{ paddingHorizontal: inset, paddingBottom: 4 }}
        style={webStyle({ scrollSnapType: 'x mandatory', scrollPaddingLeft: inset, scrollbarWidth: 'none' })}
        testID={testID ? `${testID}-list` : undefined}
      />
      {overflow ? (
        <View aria-hidden className="h-[18px] flex-row gap-[5px] pt-3" style={{ paddingLeft: inset }}>
          {data.map((item, i) => {
            const on = i === index;
            // The width steps at once; only the fill fades (opacity), so no layout property animates.
            return (
              <View
                key={keyExtractor(item, i)}
                testID={testID ? `${testID}-dot-${i}${on ? '-on' : ''}` : undefined}
                className={cx('h-1.5 overflow-hidden rounded-pill', onSlab ? 'bg-slab-line' : 'bg-line')}
                style={{ width: on ? 18 : 6 }}
              >
                <AnimatedView
                  className={cx('h-full w-full rounded-pill', onSlab ? 'bg-ball' : 'bg-text')}
                  style={{
                    opacity: on ? 1 : 0,
                    transitionProperty: 'opacity',
                    transitionDuration: reduced ? 0 : motion.duration.medium,
                    transitionTimingFunction: cssEasing.out,
                  }}
                />
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
