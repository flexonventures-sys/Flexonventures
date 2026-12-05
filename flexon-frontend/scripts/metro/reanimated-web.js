// Web only (metro.config.js): what the web app's own code imports from react-native-reanimated, without the package
// index. The index is marked as having side effects, so it bundles every export (layout-animation presets, sensors,
// screen transitions and more, unused here). The start-up below is the index's own (imports run first, in the index's order).
// When src or app import something new from react-native-reanimated, add it here: the web build fails at import
// time if it is missing.
import '../../node_modules/react-native-reanimated/lib/module/publicGlobals.js';
import { initializeReanimatedModule } from '../../node_modules/react-native-reanimated/lib/module/initializers.js';
import { ReanimatedModule } from '../../node_modules/react-native-reanimated/lib/module/ReanimatedModule/index.js';
import * as Animated from '../../node_modules/react-native-reanimated/lib/module/Animated.js';

initializeReanimatedModule(ReanimatedModule);

export default Animated;
export { createAnimatedComponent } from '../../node_modules/react-native-reanimated/lib/module/Animated.js';
export { withTiming } from '../../node_modules/react-native-reanimated/lib/module/animation/index.js';
export { cubicBezier } from '../../node_modules/react-native-reanimated/lib/module/css/index.js';
export { Easing } from '../../node_modules/react-native-reanimated/lib/module/Easing.js';
export { useAnimatedProps, useReducedMotion, useSharedValue } from '../../node_modules/react-native-reanimated/lib/module/hook/index.js';
