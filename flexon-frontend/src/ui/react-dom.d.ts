// react-dom has no types in this install (no @types/react-dom): the one function `ToastLayer.web.tsx` uses.
declare module 'react-dom' {
  import type { ReactNode, ReactPortal } from 'react';

  export function createPortal(children: ReactNode, container: Element): ReactPortal;
}
