/**
 * Font files for expo-font. Each weight is its own family name (see `fonts` in
 * tokens.ts). The active style's files come from `fontFiles` (WOFF2 subsets on the web, the
 * package TTFs on native), so only that style's files are loaded.
 *
 * FlexOn Ventures (the active style): display type is Saira Expanded 800 and
 * 900, scores are Saira 800, text is Oxanium. Original+: Big Shoulders Display
 * and Instrument Sans.
 *
 * On web, `useFonts` from expo-font (not the one re-exported by
 * @expo-google-fonts) is statically optimised: the export writes the
 * `@font-face` rules and `<link rel="preload">` tags into every HTML file.
 * `display: swap` means text is never invisible while a font loads.
 */
import { FontDisplay, type FontSource } from 'expo-font';

import { fontFiles } from './fontFiles';
import { activeStyle, fonts } from './tokens';

const swap = (file: number): FontSource => ({ uri: file, display: FontDisplay.SWAP });

/**
 * The review artifact (D-27, `scripts/build-artifact.mjs`) inlines the active style's files as base64 `@font-face` rules
 * under these family names and cannot fetch a font file, so expo-font loads nothing there.
 */
export const fontMap: Record<string, FontSource> =
  process.env.EXPO_PUBLIC_FLEXON_ARTIFACT === '1'
    ? {}
    : {
        [fonts.display]: swap(fontFiles[activeStyle].display),
        [fonts.displayBlack]: swap(fontFiles[activeStyle].displayBlack),
        [fonts.score]: swap(fontFiles[activeStyle].score),
        [fonts.text]: swap(fontFiles[activeStyle].text),
        [fonts.textSemibold]: swap(fontFiles[activeStyle].textSemibold),
        [fonts.textBold]: swap(fontFiles[activeStyle].textBold),
      };
