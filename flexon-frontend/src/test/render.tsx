import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { ReducedMotionContext, ThemeProvider } from '@/theme';

/** Render inside the theme, optionally with reduced motion forced on. */
export function renderKit(ui: ReactElement, { reduced = false }: { reduced?: boolean } = {}) {
  return render(
    <ThemeProvider>
      <ReducedMotionContext.Provider value={reduced}>{ui}</ReducedMotionContext.Provider>
    </ThemeProvider>,
  );
}
