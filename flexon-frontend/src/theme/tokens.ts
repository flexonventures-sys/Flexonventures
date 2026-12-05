/**
 * FLEXON design tokens: the single source of truth.
 *
 * Everything visual derives from this file:
 *   - `tailwind.config.js` reads it to build the semantic colour classes
 *     (`bg-bg text-text border-line bg-court text-ball text-live` ...), the type
 *     scale, radii and breakpoints, and to write the CSS variables for web.
 *   - `ThemeProvider` reads it to set the same variables on native and to give
 *     JS access to hex values (react-native-svg, charts) through `useTheme()`.
 *   - `scripts/postexport-pwa.mjs` reads it for the manifest colours.
 *
 * Keep this file free of imports and of non-erasable TypeScript (no enums, no
 * namespaces): Node loads it directly from the Tailwind config and build scripts.
 *
 * Values are grouped by style. The approved style is `original` (Original+, D-17):
 * `docs/design/directions/v2/v2.html` CSS section 2 and the README token table.
 * To add a style: add a block to `styles` with the same shape and switch
 * `activeStyle`. Components read the flat exports below and never a style name.
 */

export type ColorScheme = 'light' | 'dark';

export type ThemePreference = 'system' | ColorScheme;

/** Every semantic colour. Light and dark must define exactly the same keys. */
export type SemanticColors = {
  /** Page background. */
  bg: string;
  /** Raised or grouped background: tiles, cards, segmented controls. */
  surface: string;
  /** One step below surface: pressed rows, wells, unfilled tracks. */
  sunken: string;
  /** Primary text. */
  text: string;
  /** Secondary text. */
  muted: string;
  /** Hairlines between sections. */
  line: string;
  /** Quieter hairlines between rows. */
  'line-soft': string;
  /** Outline of controls (chips, inputs, outlined tags): 3:1 on bg and surface. */
  outline: string;
  /** The dark slab: top bar, scoreboard, bands, court cards, referee. Dark in both themes. */
  slab: string;
  'slab-2': string;
  'slab-3': string;
  'slab-line': string;
  /** Edge of a slab card: invisible in light (same as slab), a hairline in dark. */
  'slab-edge': string;
  'on-slab': string;
  'on-slab-muted': string;
  /** Court blue as a fill. White text passes on it. */
  court: string;
  /** The hero's deep blue and the surround of court art. */
  'court-deep': string;
  /** The kitchen (non-volley zone) of court art. */
  'court-kit': string;
  'court-line': string;
  'court-net': string;
  /** The soft shadow of a ball on the court. */
  'court-shadow': string;
  /** The ball-hole texture on the hero. */
  'hero-tex': string;
  /** Court blue as text or line on bg and surface. */
  'court-ink': string;
  /** Court blue as a chart mark on bg (momentum bars, stat bars). */
  'court-mark': string;
  'on-court': string;
  'on-court-muted': string;
  /** Ball yellow. On the slab or as a fill with `on-ball` text; never as text on bg in light. */
  ball: string;
  'ball-hi': string;
  'ball-lo': string;
  'ball-hole': string;
  'on-ball': string;
  /** Live red as text or dot on bg. */
  live: string;
  /** Live red as a fill (Live pill, badges). */
  'live-fill': string;
  'on-live': string;
  /** Live red as text on the slab. */
  'live-slab': string;
  /** Positive state: won, paid, confirmed, on time. */
  ok: string;
  'ok-fill': string;
  'on-ok': string;
  'ok-slab': string;
  /** Warning: offline, needs attention. */
  warn: string;
  'warn-slab': string;
  /** Connection pill on the slab: online and offline. */
  online: string;
  'online-fill': string;
  'offline-fill': string;
  /** Team colour bars on the scoreboard. */
  'side-a': string;
  'side-b': string;
  /** Referee: the side that is not serving. */
  'zone-b': string;
  /** Referee: edge of the receiving zone, 3:1 or better on the slab so it shows in sunlight. */
  'zone-edge': string;
  /** Referee: outline of a control on the slab (3:1 or better on the slab). */
  'slab-control-edge': string;
  /** Focus ring. */
  focus: string;
  /** Pillar accents: text or icon colour on bg and on the pillar's own tint. */
  play: string;
  'play-tint': string;
  builds: string;
  'builds-tint': string;
  events: string;
  'events-tint': string;
  venues: string;
  'venues-tint': string;
};

export type SemanticColorName = keyof SemanticColors;

type TypeStep = readonly [size: number, lineHeight: number];

type StyleTokens = {
  name: string;
  colors: Record<ColorScheme, SemanticColors>;
  /** Fills that never flip with the theme. */
  staticColors: Record<string, string>;
  /** Court-art fills per pillar (surround, play area, kitchen). */
  pillarArt: Record<
    'play' | 'builds' | 'events' | 'venues',
    { sur: string; play: string; kit: string }
  >;
  fonts: {
    display: string;
    displayBlack: string;
    text: string;
    textSemibold: string;
    textBold: string;
  };
  fontFallbacks: { display: readonly string[]; text: readonly string[] };
  typeScale: Record<string, TypeStep>;
  /** The hero headline: `clamp(min, vw, max)` at the given line height. */
  hero: {
    lineHeight: number;
    phone: { min: number; vw: number; max: number };
    wide: { min: number; vw: number; max: number };
  };
  letterSpacing: Record<string, number>;
  radii: { none: number; pill: number; full: number; tile: number; box: number; field: number };
  /** Control outline width. */
  borderWidth: number;
  motion: {
    duration: Record<'instant' | 'press' | 'fast' | 'medium' | 'roll' | 'serve', number>;
    easing: Record<'out' | 'inOut' | 'spring', readonly [number, number, number, number]>;
    pressScale: number;
  };
  /**
   * The FLEXON home as a night match broadcast (D-33, `docs/design/directions/home-v4`): the unlit arena, the
   * floodlights, and the Serve intro's timings. Fixed in both themes, like `pillarArt`.
   */
  broadcast: {
    colors: Record<'arena' | 'tile' | 'night' | 'flood' | 'hot' | 'shade' | 'bulbOff', string>;
    /** How dark a tile's picture stays once settled: lit, or a coming-soon tile with its lights off. */
    dark: { unlit: number; lit: number; soon: number };
    /** The intro, in ms from its start (the README's table). */
    intro: {
      pop: number;
      rise: number;
      bug: number;
      sweepLogo: number;
      serve: number;
      dock: number;
      docked: number;
      land: readonly [number, number, number, number];
      arena: number;
      ticker: number;
    };
    /** The ball's gravity curves (up out of a bounce, down into the next). */
    gravity: { up: readonly [number, number, number, number]; down: readonly [number, number, number, number] };
    /** The ticker's crawl, px per second. */
    crawl: number;
  };
};

// ---------------------------------------------------------------------------
// STYLE: original (Original+), the approved style
// ---------------------------------------------------------------------------

const originalLight: SemanticColors = {
  bg: '#FFFFFF',
  surface: '#F3F4F0',
  sunken: '#E7E9E3',
  text: '#111111',
  muted: '#5A5C57',
  line: '#D6D8D1',
  'line-soft': '#E8E9E4',
  outline: '#80837B',
  slab: '#0F1011',
  'slab-2': '#1C1E20',
  'slab-3': '#2A2D2F',
  'slab-line': '#34373A',
  'slab-edge': '#0F1011',
  'on-slab': '#FFFFFF',
  'on-slab-muted': '#ADB0A9',
  court: '#1F4FD1',
  'court-deep': '#15389C',
  'court-kit': '#2C60E6',
  'court-line': '#FFFFFF',
  'court-net': '#0A0F1E',
  'court-shadow': '#061B5C',
  'hero-tex': '#1B45B8',
  'court-ink': '#1F4FD1',
  'court-mark': '#1F4FD1',
  'on-court': '#FFFFFF',
  'on-court-muted': '#DDE6FF',
  ball: '#DDF33B',
  'ball-hi': '#F6FF9C',
  'ball-lo': '#9FB312',
  'ball-hole': '#7E8F0B',
  'on-ball': '#111111',
  live: '#D30005',
  'live-fill': '#D30005',
  'on-live': '#FFFFFF',
  'live-slab': '#FF6A60',
  ok: '#15724A',
  'ok-fill': '#15724A',
  'on-ok': '#FFFFFF',
  'ok-slab': '#5FD39A',
  warn: '#8A4B00',
  'warn-slab': '#FFB84D',
  online: '#7DE3A8',
  'online-fill': '#10301F',
  'offline-fill': '#3A2A08',
  'side-a': '#3C6CF0',
  'side-b': '#FFFFFF',
  'zone-b': '#2A2D2E',
  'zone-edge': '#8A8E91',
  'slab-control-edge': '#6C7074',
  focus: '#1F4FD1',
  play: '#1F4FD1',
  'play-tint': '#E6EDFD',
  builds: '#15724A',
  'builds-tint': '#E4F3EA',
  events: '#A05600',
  'events-tint': '#FDF3E6',
  venues: '#6638CC',
  'venues-tint': '#F0E9FC',
};

const originalDark: SemanticColors = {
  ...originalLight,
  bg: '#0C0E0F',
  surface: '#17191A',
  sunken: '#212425',
  text: '#F1F2ED',
  muted: '#A4A7A0',
  line: '#2C3031',
  'line-soft': '#1F2324',
  outline: '#777B74',
  slab: '#000000',
  'slab-2': '#151718',
  'slab-3': '#232627',
  'slab-line': '#2D3032',
  'slab-edge': '#2D3032',
  'court-ink': '#8FA8FF',
  'court-mark': '#4B78F0',
  live: '#FF5F57',
  ok: '#4CC088',
  warn: '#F0B35A',
  focus: '#8FB1FF',
  play: '#8FA8FF',
  'play-tint': '#111B38',
  builds: '#4CCB8C',
  'builds-tint': '#0E2A1D',
  events: '#F0B050',
  'events-tint': '#33230A',
  venues: '#B69CFF',
  'venues-tint': '#221A3D',
};

const original = {
  name: 'Original+',
  colors: { light: originalLight, dark: originalDark },
  staticColors: {
    paper: '#FFFFFF',
    ink: '#111111',
    /** A field's placeholder on the dark slab (the enquiry band). */
    'placeholder-slab': '#80837B',
    /** The muted court behind a dark band (`CourtPerspective muted`): play area, kitchen, lines, net. */
    'court-muted-play': '#24272A',
    'court-muted-kit': '#2E3235',
    'court-muted-line': '#6C7074',
    'court-muted-net': '#000000',
  },
  pillarArt: {
    play: { sur: '#15389C', play: '#1F4FD1', kit: '#2C60E6' },
    builds: { sur: '#0E5236', play: '#15724A', kit: '#1F8A5C' },
    events: { sur: '#7A4200', play: '#A05600', kit: '#BA6C0C' },
    venues: { sur: '#472498', play: '#6638CC', kit: '#7B50DE' },
  },
  // One family name per weight, as loaded by expo-font (src/theme/fonts.ts).
  fonts: {
    display: 'BigShouldersDisplay_700Bold',
    displayBlack: 'BigShouldersDisplay_900Black',
    text: 'InstrumentSans_400Regular',
    textSemibold: 'InstrumentSans_600SemiBold',
    textBold: 'InstrumentSans_700Bold',
  },
  fontFallbacks: {
    display: ['Arial Narrow', 'Roboto Condensed', 'Impact', 'sans-serif'],
    text: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
  },
  // [fontSize, lineHeight] in px. Text sizes are the demo's UI sizes; display
  // sizes are its Big Shoulders Display sizes (leading about 0.9 to 1).
  typeScale: {
    '2xs': [11.5, 15],
    xs: [12.5, 17],
    sm: [13.5, 19],
    base: [14.5, 20],
    md: [15, 22],
    lg: [16, 24],
    xl: [17, 21],
    'display-2xs': [15, 15],
    'display-xs': [17, 17],
    'display-sm': [19, 19],
    'display-md': [24, 24],
    /** Card titles, tile headings, stat numbers. */
    'display-card': [27, 27],
    /** Section heads (36 from md). */
    'display-section': [31, 31],
    'display-section-md': [36, 36],
    /** Score call. */
    'display-lg': [34, 34],
    /** Date stamps, player rating. */
    'display-stamp': [44, 38],
    /** View titles (60 from lg). */
    'display-title': [46, 44],
    'display-xl': [60, 57],
    /** The game-won panel. */
    'display-moment': [64, 58],
    /** The scoreboard's points. */
    'display-score': [104, 94],
    /** The referee's points. */
    'display-ref': [148, 133],
    /** The hero headline's smallest size; the Hero computes the clamp. */
    'display-hero': [86, 72],
  },
  hero: {
    lineHeight: 0.83,
    phone: { min: 86, vw: 27.6, max: 212 },
    wide: { min: 132, vw: 11.6, max: 188 },
  },
  letterSpacing: {
    tight: -0.5,
    normal: 0,
    display: 0.1,
    wide: 0.5,
    wider: 1,
    widest: 2,
  },
  // Pills for every control; tiles, score boxes, inputs and sheets square.
  radii: { none: 0, pill: 999, full: 9999, tile: 0, box: 0, field: 0 },
  borderWidth: 1.5,
  // D-19: motion only where it carries information or answers a touch, and
  // every UI duration at 300 ms or less (the demo's slow 420 and roll 380 are cut).
  motion: {
    duration: {
      instant: 0,
      /** Press feedback (scale to 0.97). */
      press: 130,
      /** Small state changes: a tick, a flag, a highlight. */
      fast: 170,
      /** Indicators, sheets, toasts, strips. */
      medium: 260,
      /** Digits rolling on a score change. */
      roll: 280,
      /** The serving ball moving to the other side on a side out. */
      serve: 280,
    },
    easing: {
      out: [0.23, 1, 0.32, 1],
      inOut: [0.77, 0, 0.175, 1],
      spring: [0.34, 1.45, 0.5, 1],
    },
    pressScale: 0.97,
  },
  broadcast: {
    colors: {
      /** The dark arena of the intro and the darkness over an unlit picture. */
      arena: '#03050A',
      /** A tile before its picture is in. */
      tile: '#070A12',
      /** The home's canvas at night (dark theme). */
      night: '#06080C',
      /** Cool LED floodlight white. */
      flood: '#F0F4FF',
      /** The hot copy of the type under a light sweep. */
      hot: '#FFFFF4',
      /** Shadows, the vignette and the coming-soon chip's glass. */
      shade: '#000000',
      /** A floodlight that is off (coming soon). */
      bulbOff: '#4B5059',
    },
    dark: { unlit: 0.96, lit: 0.12, soon: 0.46 },
    intro: {
      pop: 0,
      rise: 80,
      bug: 200,
      sweepLogo: 400,
      serve: 620,
      dock: 640,
      docked: 940,
      land: [880, 1050, 1220, 1390],
      arena: 1440,
      ticker: 1520,
    },
    gravity: { up: [0.33, 1, 0.68, 1], down: [0.32, 0, 0.67, 0] },
    crawl: 46,
  },
} as const satisfies StyleTokens;

/** Every registered style. Add a block with the same shape to add a style. */
export const styles = { original } as const;

export type StyleName = keyof typeof styles;

/** The style on screen. */
export const activeStyle: StyleName = 'original';

const active = styles[activeStyle];

// ---------------------------------------------------------------------------
// Flat exports of the active style: components and Tailwind read these
// ---------------------------------------------------------------------------

export const colors: Record<ColorScheme, SemanticColors> = active.colors;

export const semanticColorNames = Object.keys(colors.light) as SemanticColorName[];

/** Colours that stay the same in both themes: `bg-paper text-ink` (white pill, white tag). */
export const staticColors = active.staticColors;

export const pillarArt = active.pillarArt;

/** The FLEXON home's night broadcast: arena colours, floodlights, intro timings (D-33). */
export const broadcast = active.broadcast;

export type PillarName = keyof typeof pillarArt;

export const pillarNames = Object.keys(pillarArt) as PillarName[];

/** Brand constants that never change with the theme (PWA manifest, icons). */
export const brand = {
  nearBlack: '#111111',
  court: colors.light.court,
  ball: colors.light.ball,
  white: '#FFFFFF',
} as const;

/**
 * Font family names as loaded by expo-font. One family per weight, because
 * Android cannot synthesise weights for a custom font. Pick the weight by
 * picking the family: never combine these with `font-bold`.
 */
export const fonts = active.fonts;

export const fontFallbacks = active.fontFallbacks;

/** Tabular lining figures for every number. */
export const numericFontVariant = ['tabular-nums', 'lining-nums'] as const;

export const typeScale = active.typeScale;

export type TypeSize = keyof typeof typeScale;

export const hero = active.hero;

/** The hero headline size for a viewport width: CSS `clamp(min, vw, max)`. */
export function heroFontSize(
  viewportWidth: number,
  wide = viewportWidth >= breakpoints.lg,
): number {
  const step = wide ? hero.wide : hero.phone;
  return Math.round(Math.min(step.max, Math.max(step.min, (viewportWidth * step.vw) / 100)));
}

export const letterSpacing = active.letterSpacing;

/** Spacing follows a 4 px grid; Tailwind's default scale (`p-4` = 16 px) is kept. */
export const spacing = {
  unit: 4,
  steps: [8, 12, 16, 24, 40],
  /** Horizontal page gutter per breakpoint. */
  gutter: { base: 16, md: 24, lg: 32 },
  /** Smallest comfortable touch target. */
  touchTarget: 44,
  /** Control heights: small pill, pill, slide to confirm. */
  controlHeight: { sm: 44, md: 48, lg: 60 },
  /** Top bar height (60 from lg) and phone tab bar height. */
  barHeight: { base: 56, lg: 60 },
  tabBarHeight: 60,
  /** Side rail width from lg. */
  sideRailWidth: 216,
  /** Readable maximum content width on wide screens. */
  maxContentWidth: 1160,
} as const;

/** Square corners for tiles, boxes and fields; pills for controls; circles. */
export const radii = active.radii;

export const borderWidth = active.borderWidth;

/** Phone-first breakpoints (min-width, px). */
export const breakpoints = {
  md: 768,
  lg: 1024,
  xl: 1440,
} as const;

export type Breakpoint = keyof typeof breakpoints;

/** Motion: durations in ms and cubic-bezier easings. All of it collapses under "reduce motion". */
export const motion = active.motion;

export type DurationName = keyof typeof motion.duration;

export type EasingName = keyof typeof motion.easing;

// ---------------------------------------------------------------------------
// Helpers (pure, dependency-free)
// ---------------------------------------------------------------------------

/** `#1F4FD1` -> `[31, 79, 209]`. Accepts 3 or 6 digit hex. */
export function hexToRgb(hex: string): [number, number, number] {
  const raw = hex.replace('#', '');
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    throw new Error(`Not a hex colour: ${hex}`);
  }
  const n = Number.parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `#1F4FD1` -> `31 79 209`, the channel form Tailwind needs for opacity modifiers. */
export function hexToChannels(hex: string): string {
  return hexToRgb(hex).join(' ');
}

/** CSS variable name of a semantic colour: `bg` -> `--color-bg`. */
export function colorVarName(name: SemanticColorName): `--color-${SemanticColorName}` {
  return `--color-${name}`;
}

/** The full variable map of one scheme: `{ '--color-bg': '255 255 255', ... }`. */
export function cssVariables(scheme: ColorScheme): Record<string, string> {
  const palette = colors[scheme];
  const out: Record<string, string> = {};
  for (const name of semanticColorNames) {
    out[colorVarName(name)] = hexToChannels(palette[name]);
  }
  return out;
}

/** CSS `cubic-bezier(...)` string of an easing token (web transitions). */
export function cubicBezier(name: EasingName): string {
  return `cubic-bezier(${motion.easing[name].join(',')})`;
}

/** WCAG 2 relative luminance of a hex colour. */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio between two hex colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}
