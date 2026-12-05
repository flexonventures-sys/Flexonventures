/**
 * Font files for expo-font. Each weight is its own family name (see `fonts` in
 * tokens.ts). The files come from `fontFiles` (WOFF2 subsets on the web, the
 * package TTFs on native), so only these five files are bundled.
 *
 * Display type is Big Shoulders Display (the cut the approved demo loads), not
 * the newer "Big Shoulders" family. Text is Instrument Sans.
 *
 * On web, `useFonts` from expo-font (not the one re-exported by
 * @expo-google-fonts) is statically optimised: the export writes the
 * `@font-face` rules and `<link rel="preload">` tags into every HTML file.
 * `display: swap` means text is never invisible while a font loads.
 */
import { FontDisplay, type FontSource } from 'expo-font';

import { fontFiles } from './fontFiles';
import { fonts } from './tokens';

const swap = (file: number): FontSource => ({ uri: file, display: FontDisplay.SWAP });

/**
 * The review artifact (D-27, `scripts/build-artifact.mjs`) inlines the same five files as base64 `@font-face` rules
 * under these family names and cannot fetch a font file, so expo-font loads nothing there.
 */
export const fontMap: Record<string, FontSource> =
  process.env.EXPO_PUBLIC_FLEXON_ARTIFACT === '1'
    ? {}
    : {
        [fonts.display]: swap(fontFiles.displayBold),
        [fonts.displayBlack]: swap(fontFiles.displayBlack),
        [fonts.text]: swap(fontFiles.text),
        [fonts.textSemibold]: swap(fontFiles.textSemibold),
        [fonts.textBold]: swap(fontFiles.textBold),
      };
