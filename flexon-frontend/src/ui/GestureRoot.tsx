/**
 * The gesture handler root on iOS and Android. The web reads `GestureRoot.web.tsx` (a plain view): nothing in the
 * web app uses a gesture-handler gesture, and the library is about 59 KB gzipped on every page's first load.
 * If a screen starts using a gesture-handler gesture on the web, delete the web file.
 */
export { GestureHandlerRootView as GestureRoot } from 'react-native-gesture-handler';
