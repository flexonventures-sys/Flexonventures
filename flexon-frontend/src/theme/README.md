# src/theme

The design tokens and the theme runtime. `tokens.ts` is the single source of truth; `tailwind.config.js`, `ThemeProvider` and the PWA script all read it.

## Rules for anyone building views

1. **Style with semantic classes.** `bg-bg`, `bg-surface`, `bg-sunken`, `text-text`, `text-muted`, `border-line`, `border-outline`, `bg-court text-on-court`, `text-court-ink`, `bg-slab text-on-slab`, `bg-ball text-on-ball`, `text-live` (`bg-live-fill`, `text-live-slab`), `text-ok`, `text-warn`, pillar accents `text-play bg-play-tint` (also `builds`, `events`, `venues`). They flip with the theme on their own. Values are the approved Original+ style (`styles.original` in `tokens.ts`); the full list is at `/_catalogue#tokens`.
2. **Never use `dark:` variants or raw hex in classes.** If a colour is missing, add a token.
3. **JS colours** (react-native-svg, charts): `const { colors } = useTheme()` gives hex values of the scheme on screen. The static web export renders them as light and corrects them on hydration, so prefer classes wherever a class works.
4. **Fonts are one family per weight.** `font-display` (Big Shoulders Display 700), `font-display-black` (900), `font-sans` (Instrument Sans 400), `font-sans-semibold` (600), `font-sans-bold` (700). Never add `font-bold` or `fontWeight`: Android cannot synthesise weights for a custom font and the web would fake them. Numbers use tabular lining figures (display variants always; `numeric` on `Text` otherwise).
5. **Type sizes** come from the token scale: `text-2xs` to `text-xl` for text, `text-display-2xs` to `text-display-ref` for Big Shoulders Display. Use the `Text` primitive's `variant`; a size in `className` replaces the variant's size.
6. **Shape.** Pills for every control (`rounded-pill`), circles `rounded-full`; tiles, score boxes, inputs and sheets square (`rounded-tile`, `rounded-box`, `rounded-field`, all 0 in Original+).
7. **Breakpoints** are phone-first: `md:` 768, `lg:` 1024, `xl:` 1440.
8. **Motion (D-19):** only where it carries information or answers a touch, every duration 300 ms or less. Use the kit's motion primitives (`src/ui/motion`) or `useMotion()` durations; `useReducedMotion()` (device setting, or forced by `ReducedMotionContext`) makes everything instant.

## Theme switching

`useTheme()` returns `{ preference, scheme, colors, setPreference }`. `preference` is `system | light | dark` (default `system`, kept through `src/storage` under `theme/preference`: read after the first render, so the static export renders `system` and touches no storage, then restored; written on every change). On web the stylesheet follows `prefers-color-scheme` and `setPreference` only sets `data-theme` on `<html>`; on native the provider sets the CSS variables with NativeWind `vars()`.
