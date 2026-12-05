import { Platform, type ViewStyle } from 'react-native';

/**
 * CSS properties that react-native-web passes to the DOM but React Native's
 * style types do not know (scroll snapping, scrollbar hiding). Empty on native.
 */
export function webStyle(css: Record<string, string | number>): ViewStyle {
  return (Platform.OS === 'web' ? css : {}) as ViewStyle;
}
