/**
 * The five font files on native (iOS and Android): the full TTFs from the font packages. The web reads
 * `fontFiles.web.ts` (WOFF2 subsets) instead. The package has no per-weight entry points; require the files directly.
 */
export const fontFiles = {
  displayBold: require('@expo-google-fonts/big-shoulders-display/BigShouldersDisplay_700Bold.ttf') as number,
  displayBlack: require('@expo-google-fonts/big-shoulders-display/BigShouldersDisplay_900Black.ttf') as number,
  text: require('@expo-google-fonts/instrument-sans/400Regular/InstrumentSans_400Regular.ttf') as number,
  textSemibold: require('@expo-google-fonts/instrument-sans/600SemiBold/InstrumentSans_600SemiBold.ttf') as number,
  textBold: require('@expo-google-fonts/instrument-sans/700Bold/InstrumentSans_700Bold.ttf') as number,
};
