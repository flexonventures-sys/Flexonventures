import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toastLift } from './Toast';

/**
 * Where every toast sits: the bottom of the window, clear of the phone tab bar and the safe area, centred, with taps
 * passing through around it. Native: absolute over the screen it is rendered in. The web reads `ToastLayer.web.tsx`.
 */
export function ToastLayer({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" className="absolute left-4 right-4 z-50 items-center" style={{ bottom: insets.bottom + toastLift(width) }}>
      {children}
    </View>
  );
}
