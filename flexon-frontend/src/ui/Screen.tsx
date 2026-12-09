import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cx } from './cx';

export type ScreenProps = {
  children: ReactNode;
  /** Scrolls by default. Set false for views that manage their own scrolling. */
  scroll?: boolean;
  /** The page can hold no control (a read-only state): the scroller takes keyboard focus so arrow keys can scroll it. */
  keyboardScroll?: boolean;
  /** Extra classes for the content container (not the page background). */
  className?: string;
  testID?: string;
};

/**
 * Page shell for every view: theme background, safe-area padding, the
 * responsive page gutter and a centred maximum content width.
 */
export function Screen({ children, scroll = true, keyboardScroll = false, className, testID }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const content = (
    <View className={cx('w-full max-w-content flex-1 self-center px-4 md:px-6 lg:px-8', className)}>
      {children}
    </View>
  );

  return (
    <View
      testID={testID}
      className="flex-1 bg-bg"
      style={{
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      {scroll ? (
        <ScrollView
          tabIndex={keyboardScroll ? 0 : undefined}
          className={keyboardScroll ? 'focus-inset-narrow' : undefined}
          contentContainerClassName="grow" keyboardShouldPersistTaps="handled">
          {content}
        </ScrollView>
      ) : (
        content
      )}
    </View>
  );
}
