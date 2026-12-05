import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { cx } from './cx';
import { webStyle } from './webStyle';

export type ChipRowProps = {
  /** Spoken name of the group: "Category". */
  accessibilityLabel: string;
  children: ReactNode;
  /** Below md the row runs to the screen edges (the page gutter becomes its padding). */
  bleed?: boolean;
  className?: string;
  testID?: string;
};

/**
 * One row of filter chips that scrolls sideways when they do not fit, with a fade at the edge while there is
 * more to see, so a long list of choices never takes three rows above the content it filters.
 */
export function ChipRow({ accessibilityLabel, children, bleed = true, className, testID }: ChipRowProps) {
  const [viewport, setViewport] = useState(0);
  const [content, setContent] = useState(0);
  const [offset, setOffset] = useState(0);
  const more = content > viewport + 2 && offset < content - viewport - 2;
  return (
    <View className={cx('relative', bleed && '-mx-4 md:mx-0', className)}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        onScroll={(e) => setOffset(e.nativeEvent.contentOffset.x)}
        scrollEventThrottle={32}
        onLayout={(e) => setViewport(e.nativeEvent.layout.width)}
        onContentSizeChange={(w) => setContent(w)}
        style={webStyle({ scrollbarWidth: 'none' })}
      >
        <View role="group" accessibilityLabel={accessibilityLabel} testID={testID} className={cx('flex-row gap-2', bleed && 'px-4 md:px-0')}>
          {children}
        </View>
      </ScrollView>
      {more ? (
        <View
          aria-hidden
          pointerEvents="none"
          testID={testID ? `${testID}-fade` : undefined}
          className="absolute bottom-0 right-0 top-0 w-10"
          style={webStyle({ backgroundImage: 'linear-gradient(to right, transparent, rgb(var(--color-bg)))' })}
        />
      ) : null}
    </View>
  );
}
