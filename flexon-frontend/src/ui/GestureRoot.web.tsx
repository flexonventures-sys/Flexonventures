import { View, type ViewProps } from 'react-native';

/** Web: no gesture-handler gestures, so the root is a plain view (see `GestureRoot.tsx`). */
export function GestureRoot(props: ViewProps) {
  return <View {...props} />;
}
