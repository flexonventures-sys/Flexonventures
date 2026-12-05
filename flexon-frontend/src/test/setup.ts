// Jest setup for the component kit.
import { configure } from '@testing-library/react-native';
import { setUpTests } from 'react-native-reanimated';

// Reanimated's test mode (timers drive animations).
setUpTests();

// Decorative layers are aria-hidden; tests still need to reach them by testID.
configure({ defaultIncludeHiddenElements: true });
