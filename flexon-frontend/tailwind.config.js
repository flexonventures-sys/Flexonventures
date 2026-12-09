/**
 * Tailwind / NativeWind config. Every value here is derived from
 * `src/theme/tokens.ts`: change tokens there, never here.
 *
 * Semantic colours are CSS variables (`rgb(var(--color-bg) / <alpha-value>)`), so
 * the same class flips with the theme:
 *   - web:    the plugin below writes the variables on `:root` (light), under
 *             `prefers-color-scheme: dark`, and under `:root[data-theme=...]`
 *             for the user override. No JavaScript is needed for the first paint.
 *   - native: `ThemeProvider` sets the same variables with NativeWind `vars()`.
 *
 * Do not use Tailwind's `dark:` variant; use the semantic colours instead.
 */
const plugin = require('tailwindcss/plugin');
// tokens.ts is TypeScript; jiti lets this CommonJS config load it on any Node version.
const jiti = require('jiti')(__filename);
const tokens = jiti('./src/theme/tokens.ts');

const {
  borderWidth,
  breakpoints,
  cssVariables,
  fontFallbacks,
  fonts,
  kitStyle,
  letterSpacing,
  radii,
  semanticColorNames,
  spacing,
  staticColors,
  typeScale,
} = tokens;

const px = (n) => `${n}px`;

const semanticColorClasses = Object.fromEntries(
  semanticColorNames.map((name) => [name, `rgb(var(--color-${name}) / <alpha-value>)`]),
);

const fontSize = Object.fromEntries(
  Object.entries(typeScale).map(([name, [size, lineHeight]]) => [
    name,
    [px(size), { lineHeight: px(lineHeight) }],
  ]),
);

const displayStack = (family) => [family, ...fontFallbacks.display];
const textStack = (family) => [family, ...fontFallbacks.text];
// Semibold and bold text fall back to the strong stack first when the style has one (a glyph the text face lacks).
const strongStack = (family) => [family, ...(fontFallbacks.textStrong ?? fontFallbacks.text)];

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  // Icons and drawn text pick their colour class from a token name at runtime.
  safelist: semanticColorNames.map((name) => `text-${name}`),
  theme: {
    // Replaced, not extended: only token values exist.
    screens: Object.fromEntries(Object.entries(breakpoints).map(([k, v]) => [k, px(v)])),
    borderRadius: {
      none: px(radii.none),
      DEFAULT: px(radii.none),
      tile: px(radii.tile),
      box: px(radii.box),
      field: px(radii.field),
      pill: px(radii.pill),
      full: px(radii.full),
    },
    fontSize,
    letterSpacing: Object.fromEntries(Object.entries(letterSpacing).map(([k, v]) => [k, px(v)])),
    fontFamily: {
      // One family per weight: choose the weight by choosing the family.
      display: displayStack(fonts.display),
      'display-black': displayStack(fonts.displayBlack),
      score: displayStack(fonts.score),
      sans: textStack(fonts.text),
      'sans-semibold': strongStack(fonts.textSemibold),
      'sans-bold': strongStack(fonts.textBold),
    },
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      white: '#FFFFFF',
      black: '#000000',
      ...semanticColorClasses,
      ...staticColors,
    },
    extend: {
      // Half steps snap to the 4 px grid (tokens.spacing.unit): 1.5 is 8 px, 2.5 is 12 px, 3.5 is 16 px.
      spacing: {
        1.5: px(spacing.unit * 2),
        2.5: px(spacing.unit * 3),
        3.5: px(spacing.unit * 4),
      },
      boxShadow: {
        // The style's card shadow, per scheme (`--shadow-card` below).
        card: 'var(--shadow-card)',
      },
      borderWidth: {
        control: px(borderWidth),
      },
      maxWidth: {
        content: px(spacing.maxContentWidth),
      },
      minHeight: {
        touch: px(spacing.touchTarget),
      },
      minWidth: {
        touch: px(spacing.touchTarget),
      },
      width: {
        rail: px(spacing.sideRailWidth),
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      const light = { ...cssVariables('light'), '--shadow-card': kitStyle.cardShadow.light };
      const dark = { ...cssVariables('dark'), '--shadow-card': kitStyle.cardShadow.dark };
      // Native gets its variables from ThemeProvider (`vars()`); the attribute
      // selectors below are web-only.
      const isNative =
        process.env.NATIVEWIND_OS !== undefined && process.env.NATIVEWIND_OS !== 'web';
      if (isNative) {
        addBase({ ':root': light });
        return;
      }
      addBase({
        ':root': { ...light, 'color-scheme': 'light' },
        '@media (prefers-color-scheme: dark)': {
          ':root:not([data-theme="light"])': { ...dark, 'color-scheme': 'dark' },
        },
        ':root[data-theme="dark"]': { ...dark, 'color-scheme': 'dark' },
        // A subtree can pin a scheme (ThemeScope): the catalogue's light and dark side by side.
        '[data-theme="dark"]': { ...dark, 'color-scheme': 'dark' },
        '[data-theme="light"]': { ...light, 'color-scheme': 'light' },
        'html, body': { 'background-color': 'rgb(var(--color-bg))' },
        '@media (prefers-reduced-motion: reduce)': {
          '*, *::before, *::after': {
            'animation-duration': '0.001ms !important',
            'animation-iteration-count': '1 !important',
            'transition-duration': '0.001ms !important',
            'scroll-behavior': 'auto !important',
          },
        },
      });
    }),
  ],
};
