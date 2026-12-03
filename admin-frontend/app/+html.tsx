import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

/**
 * The HTML shell of every statically exported page (web only, rendered in Node
 * at export time).
 *
 * `headNodes` and `bodyNodes` are Expo's own tags: the stylesheet, the script
 * bundles, and expo-font's `@font-face` rules and preloads. They must be
 * rendered or the page ships without styles and scripts.
 *
 * Theme colours: the stylesheet follows `prefers-color-scheme` on its own; a
 * saved light or dark choice is applied by `applySavedTheme` before the first
 * paint (the ThemeProvider mirrors it to localStorage as `flexon/theme`), so a
 * reload never shows the other theme first. `scripts/postexport-pwa.mjs` adds the manifest, theme-color and
 * touch icon links after the export.
 */

// Production only: the service worker is written by the post-export step.
const registerServiceWorker = `
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function () {});
  });
}`;

// Keep the key in step with THEME_LOCAL_KEY in src/theme/ThemeProvider.tsx.
const applySavedTheme = `
try {
  var t = window.localStorage.getItem('flexon/theme');
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
} catch (e) {}`;

// The FLEXON home's intro (D-33) plays once per visit: until the script decides, a first visit's home keeps the
// mark, the plates and the ticker hidden, so the static page does not flash the settled screen before the intro.
// Keep the key in step with INTRO_KEY in src/features/home/Broadcast.web.tsx.
const holdHomeIntro = `
try {
  if (location.pathname === '/' && window.sessionStorage.getItem('flexon/home-intro') !== '1' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    document.documentElement.setAttribute('data-fx-intro', 'pending');
} catch (e) {}`;

export default function Root({ children }: PropsWithChildren) {
  const { htmlAttributes, bodyAttributes, headNodes, bodyNodes } = useServerDocumentContext();
  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />
        <meta name="color-scheme" content="light dark" />
        <meta
          name="description"
          content="FLEXON, the sports ecosystem: live scores, tournaments, entries, courts, events and venues."
        />
        <title>FLEXON</title>
        <script dangerouslySetInnerHTML={{ __html: applySavedTheme }} />
        <script dangerouslySetInnerHTML={{ __html: holdHomeIntro }} />
        <ScrollViewStyleReset />
        {process.env.NODE_ENV === 'production' ? (
          <script dangerouslySetInnerHTML={{ __html: registerServiceWorker }} />
        ) : null}
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
