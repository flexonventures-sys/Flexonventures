import { Platform, type ViewStyle } from 'react-native';

/**
 * CSS properties that react-native-web passes to the DOM but React Native's
 * style types do not know (scroll snapping, scrollbar hiding). Empty on native.
 */
export function webStyle(css: Record<string, string | number>): ViewStyle {
  return (Platform.OS === 'web' ? css : {}) as ViewStyle;
}

/** Scrolls a control that takes keyboard focus into view inside a row that scrolls sideways. */
export function revealFocused(event: { target?: unknown }): void {
  const target = event.target as { scrollIntoView?: (options: ScrollIntoViewOptions) => void } | null | undefined;
  target?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}
