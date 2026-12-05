import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toastLift } from './Toast';
import { webStyle } from './webStyle';

/**
 * Web: the layer is fixed to the window and rendered into `body`. A screen's ScrollView carries a transform
 * (react-native-web's `translateZ(0)`), which makes it the box a fixed child is placed in: a toast rendered inside
 * one landed mid-page over the filter chips. `--toast-lift` is extra room a floating control (the Demo dock) asks for.
 */
export function ToastLayer({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const layer = (
    <View
      pointerEvents="box-none"
      className="absolute left-4 right-4 z-50 items-center"
      style={webStyle({ position: 'fixed', bottom: `calc(${insets.bottom + toastLift(width)}px + var(--toast-lift, 0px))` })}
    >
      {children}
    </View>
  );
  return typeof document === 'undefined' ? layer : createPortal(layer, document.body);
}
