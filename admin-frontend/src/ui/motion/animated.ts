import { cssInterop } from 'nativewind';
import { Pressable, Text } from 'react-native';
import Animated from 'react-native-reanimated';

/**
 * Reanimated components that also take NativeWind `className`. Use these when a
 * view needs both token classes and an animated or transitioned style.
 */
export const AnimatedView = Animated.View;
export const AnimatedText = Animated.createAnimatedComponent(Text);
export const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

cssInterop(AnimatedView, { className: 'style' });
cssInterop(AnimatedText, { className: 'style' });
cssInterop(AnimatedPressable, { className: 'style' });
