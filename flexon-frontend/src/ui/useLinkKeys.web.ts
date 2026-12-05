import { useEffect } from 'react';

/**
 * Enter opens a link, as it does in every browser. React Native Web renders a Pressable with `role="link"` (and no
 * `href`) as a div and leaves Enter to the browser, which only acts on a real `<a href>`; so without this the
 * web app's card and row links did nothing from the keyboard. Capture phase, before Pressable's own key handler
 * stops the event; the click reaches the Pressable's `onPress` the same way a mouse click does. Mounted once, in
 * the root layout.
 */
export function useLinkKeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target;
      if (!(t instanceof HTMLElement) || t.tagName === 'A' || t.getAttribute('role') !== 'link' || t.getAttribute('aria-disabled') === 'true') return;
      e.preventDefault();
      t.click();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}
