/**
 * The font files on native (iOS and Android), per style: full TTFs. The web reads `fontFiles.web.ts` (WOFF2 subsets)
 * instead. Original+ comes from the font packages (no per-weight entry points: require the files directly); FlexOn
 * Ventures' faces (Saira Expanded, Saira, Oxanium) are kept in `assets/fonts/ttf`.
 */
export const fontFiles = {
  original: {
    display: require('@expo-google-fonts/big-shoulders-display/BigShouldersDisplay_700Bold.ttf') as number,
    displayBlack: require('@expo-google-fonts/big-shoulders-display/BigShouldersDisplay_900Black.ttf') as number,
    score: require('@expo-google-fonts/big-shoulders-display/BigShouldersDisplay_900Black.ttf') as number,
    text: require('@expo-google-fonts/instrument-sans/400Regular/InstrumentSans_400Regular.ttf') as number,
    textSemibold: require('@expo-google-fonts/instrument-sans/600SemiBold/InstrumentSans_600SemiBold.ttf') as number,
    textBold: require('@expo-google-fonts/instrument-sans/700Bold/InstrumentSans_700Bold.ttf') as number,
  },
  flexon: {
    display: require('../../assets/fonts/ttf/SairaExpanded_800ExtraBold.ttf') as number,
    displayBlack: require('../../assets/fonts/ttf/SairaExpanded_900Black.ttf') as number,
    score: require('../../assets/fonts/ttf/Saira_800ExtraBold.ttf') as number,
    text: require('../../assets/fonts/ttf/Oxanium_400Regular.ttf') as number,
    textSemibold: require('../../assets/fonts/ttf/Oxanium_600SemiBold.ttf') as number,
    textBold: require('../../assets/fonts/ttf/Oxanium_700Bold.ttf') as number,
  },
};
