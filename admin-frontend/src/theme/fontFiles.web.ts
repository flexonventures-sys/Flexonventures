/**
 * The five font files on the web: WOFF2 subsets of the same TTFs (Latin, the rupee sign, punctuation; tabular
 * figures kept), about 84 KB in all instead of about 400 KB. How they are made: `assets/fonts/README.md`.
 */
// Metro turns each require of a font file into an asset id; relative asset requires need the lint exception.
export const fontFiles = {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro asset require (font file).
  displayBold: require('../../assets/fonts/BigShouldersDisplay_700Bold.woff2') as number,
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro asset require (font file).
  displayBlack: require('../../assets/fonts/BigShouldersDisplay_900Black.woff2') as number,
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro asset require (font file).
  text: require('../../assets/fonts/InstrumentSans_400Regular.woff2') as number,
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro asset require (font file).
  textSemibold: require('../../assets/fonts/InstrumentSans_600SemiBold.woff2') as number,
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro asset require (font file).
  textBold: require('../../assets/fonts/InstrumentSans_700Bold.woff2') as number,
};
