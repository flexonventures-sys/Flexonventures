/**
 * The font files on the web, per style: WOFF2 subsets of the same TTFs (Latin, the rupee sign, punctuation; tabular
 * figures kept), about 10 to 20 KB each. How they are made: `assets/fonts/README.md`.
 */
// Metro turns each require of a font file into an asset id; relative asset requires need the lint exception.
/* eslint-disable @typescript-eslint/no-require-imports -- Metro asset requires (font files). */
export const fontFiles = {
  original: {
    display: require('../../assets/fonts/BigShouldersDisplay_700Bold.woff2') as number,
    displayBlack: require('../../assets/fonts/BigShouldersDisplay_900Black.woff2') as number,
    score: require('../../assets/fonts/BigShouldersDisplay_900Black.woff2') as number,
    text: require('../../assets/fonts/InstrumentSans_400Regular.woff2') as number,
    textSemibold: require('../../assets/fonts/InstrumentSans_600SemiBold.woff2') as number,
    textBold: require('../../assets/fonts/InstrumentSans_700Bold.woff2') as number,
  },
  flexon: {
    display: require('../../assets/fonts/SairaExpanded_800ExtraBold.woff2') as number,
    displayBlack: require('../../assets/fonts/SairaExpanded_900Black.woff2') as number,
    score: require('../../assets/fonts/Saira_800ExtraBold.woff2') as number,
    text: require('../../assets/fonts/Oxanium_400Regular.woff2') as number,
    textSemibold: require('../../assets/fonts/Oxanium_600SemiBold.woff2') as number,
    textBold: require('../../assets/fonts/Oxanium_700Bold.woff2') as number,
  },
};
/* eslint-enable @typescript-eslint/no-require-imports */
