import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';

import { kitStyle, motion, useReducedMotion } from '@/theme';

import { cx } from './cx';
import { AnimatedView } from './motion/animated';
import { cssEasing } from './motion/easing';
import { SlidingIndicator } from './motion/SlidingIndicator';
import { slantEnds } from './slant';
import { Text } from './Text';
import { webStyle } from './webStyle';

export type TabItem<T extends string> = { value: T; label: string; accessibilityLabel?: string };

export type TabsProps<T extends string> = {
  items: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
  /** On the dark slab the underline is ball yellow. */
  onSlab?: boolean;
  testID?: string;
};

/**
 * In-page tabs. From md the tabs share the width equally and an underline slides to the chosen one.
 * Below md each tab keeps its own width and the row scrolls sideways, with a fade at the edge while there
 * is more to see, so no label is cut; the chosen tab is scrolled into view.
 */
export function Tabs<T extends string>({ items, value, onChange, accessibilityLabel, onSlab = false, testID }: TabsProps<T>) {
  const reduced = useReducedMotion();
  const found = items.findIndex((i) => i.value === value);
  const index = Math.max(0, found);
  const scroller = useRef<ScrollViewInstance>(null);
  const offsets = useRef<Record<string, { x: number; width: number }>>({});
  const [viewport, setViewport] = useState(0);
  const [content, setContent] = useState(0);
  const [offset, setOffset] = useState(0);
  const more = content > viewport + 2 && offset < content - viewport - 2;

  useEffect(() => {
    const at = offsets.current[value];
    if (!at || viewport === 0) return;
    if (at.x < offset || at.x + at.width > offset + viewport) {
      scroller.current?.scrollTo({ x: Math.max(0, at.x - 16), animated: !reduced });
    }
    // Only when the choice changes: scrolling by hand must not snap back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, viewport]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setOffset(e.nativeEvent.contentOffset.x);
  const bar = onSlab ? 'bg-ball' : 'bg-tab-on';
  const thick = kitStyle.indicator > 3 ? 'h-[4px]' : 'h-[3px]';

  return (
    <View testID={testID} className={cx('relative border-b', onSlab ? 'border-slab-line' : 'border-line')}>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={32}
        onLayout={(e) => setViewport(e.nativeEvent.layout.width)}
        onContentSizeChange={(w) => setContent(w)}
        contentContainerStyle={{ flexGrow: 1 }}
        style={webStyle({ scrollbarWidth: 'none' })}
      >
        <View role="tablist" accessibilityLabel={accessibilityLabel} className="relative min-w-full flex-row">
          {items.map((item) => {
            const selected = item.value === value;
            return (
              <Pressable
                key={item.value}
                role="tab"
                aria-selected={selected}
                accessibilityLabel={item.accessibilityLabel ?? item.label}
                onPress={() => onChange(item.value)}
                onLayout={(e) => {
                  offsets.current[item.value] = { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width };
                }}
                className="focus-inset min-h-[48px] shrink-0 grow items-center justify-center px-4 md:flex-1 md:px-2"
              >
                <Text
                  variant="label"
                  tone={onSlab ? (selected ? 'on-slab' : 'on-slab-muted') : selected ? 'default' : 'muted'}
                  className={cx('text-base', selected ? 'font-sans-bold' : undefined)}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
                {/* Below md: each tab carries its own underline, which fades in when chosen. */}
                <AnimatedView
                  aria-hidden
                  pointerEvents="none"
                  className={cx('absolute -bottom-px left-3 right-3 md:hidden', thick, bar)}
                  style={[
                    slantEnds(),
                    {
                      opacity: selected ? 1 : 0,
                      transitionProperty: 'opacity',
                      transitionDuration: reduced ? 0 : motion.duration.medium,
                      transitionTimingFunction: cssEasing.out,
                    },
                  ]}
                />
              </Pressable>
            );
          })}
          <SlidingIndicator
            index={index}
            count={items.length}
            trackClassName={cx('left-0 right-0 -bottom-px hidden md:flex', thick)}
            innerClassName={cx('mx-3', bar)}
            innerStyle={slantEnds()}
          />
        </View>
      </ScrollView>
      {more ? (
        <View
          aria-hidden
          pointerEvents="none"
          testID={testID ? `${testID}-fade` : undefined}
          className="absolute bottom-0 right-0 top-0 w-10 md:hidden"
          style={webStyle({
            backgroundImage: `linear-gradient(to right, transparent, rgb(var(--color-${onSlab ? 'slab' : 'bg'})))`,
          })}
        />
      ) : null}
    </View>
  );
}
