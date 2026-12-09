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
 * Values are grouped by style. `original` (Original+, D-17) is `docs/design/directions/v2/v2.html`;
 * `flexon` (FlexOn Ventures, the active style) is the brand redesign: forest green, lime and warm paper.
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
  /** Referee: the serving side's zone, and what sits on it. */
  'zone-a': string;
  'on-zone-a': string;
  'on-zone-a-muted': string;
  'zone-a-line': string;
  'zone-a-edge': string;
  'zone-a-ball': string;
  'zone-a-ball-lo': string;
  /** Inner ring of the focus outline (a halo on any fill). */
  'focus-inner': string;
  /** Focus ring on a lime (ball) fill, and its inner halo. */
  'focus-on-lime': string;
  'focus-on-lime-inner': string;
  /** Headline ink: view titles and section heads. */
  head: string;
  /** The top app bar, its hairline and its ink. */
  bar: string;
  'bar-line': string;
  'on-bar': string;
  'on-bar-muted': string;
  /** Switch track when on, and its knob. */
  'switch-on': string;
  'switch-knob': string;
  /** Scoreboard points box: serving side and the other side. */
  'pts-serve': string;
  'on-pts-serve': string;
  'pts-rest': string;
  'on-pts-rest': string;
  /** Scoreboard name strip: serving side and the other side. */
  'board-serve': string;
  'on-board-serve': string;
  'board-rest': string;
  'on-board-rest': string;
  /** A dark band across the page, and a card on it. */
  band: string;
  'band-card': string;
  /** Phone tab bar and side rail, their hairline, and the active indicator. */
  nav: string;
  'nav-line': string;
  'tab-on': string;
  /** Primary action fill and its text. */
  primary: string;
  'on-primary': string;
  /** Selected chip fill and its text. */
  'chip-bg': string;
  'chip-fg': string;
  /** Count badge. */
  'badge-bg': string;
  'badge-fg': string;
  /** Live dot, live text on the page and on the slab. */
  'live-dot': string;
  'live-ink': string;
  'live-ink-slab': string;
  /** Live pill on the page: fill, text and dot. */
  'live-pill': string;
  'on-live-pill': string;
  'live-pill-dot': string;
  /** Segmented control: the selected segment, its edge and its text. */
  'seg-on': string;
  'seg-on-edge': string;
  'on-seg-on': string;
  /** Icons, the brand mark and the brand patterns. */
  'icon-ink': string;
  'logo-ink': string;
  'pat-ink': string;
};

export type SemanticColorName = keyof SemanticColors;

type TypeStep = readonly [size: number, lineHeight: number];

/** How the component kit draws itself in a style. Components read `kitStyle`, never a style name. */
export type KitStyle = {
  /** The brand mark in bars and the home: the ball, or the FLEXON logo and its symbol. */
  mark: 'ball' | 'logo';
  /** The hero's art: the court, or a photograph. */
  hero: 'court' | 'photo';
  /** Display type as written, or in capitals. */
  displayCase: 'none' | 'uppercase';
  /** The slant of cut corners on buttons, tabs and bars (horizontal run per unit of height; 0 is square). */
  slant: number;
  /** The stepped top edge of bands and heroes, in px (0 is straight). */
  step: { phone: number; wide: number };
  /** Thickness of the active indicator in tabs, the tab bar and the side rail, in px. */
  indicator: number;
  /** Card shadow per scheme (a CSS box-shadow; `none` for flat cards). */
  cardShadow: { light: string; dark: string };
  /** Opacity of the brand pattern on the page and on the slab (0 is none). */
  pattern: { light: number; dark: number; slab: number };
  /** How live shows on the page: red text with a dot, or a filled pill. */
  liveOnPage: 'text' | 'pill';
  /** The face of big numbers: the display face or the score face. */
  numerals: 'display' | 'score';
  /** Width of one numeral of the numerals face, in ems (fits scores in their boxes). */
  numeralAdvance: number;
  /** Width of one tabular figure of the text face, in ems. */
  figureAdvance: number;
  /** Primary actions on the slab: a slab-coloured fill, or lime. */
  slabActions: 'slab' | 'lime';
  /** Avatar colours: hashed from the name, or the brand's green and lime. */
  avatars: 'hash' | 'brand';
};

type Span = { at: number; d: number };

/** The home's arrival with the logo mark (D-33 successor), in ms. */
export type HomeIntro = {
  mark: {
    travel: number;
    upper: Span;
    lower: Span;
    fall: number;
    drop: Span;
    land: Span;
    ring: Span;
    done: number;
  };
  arrive: {
    dock: Span;
    veil: Span;
    skip: Span;
    word: Span;
    tiles: Span & { step: number; dist: number };
    content: Span & { step: number };
    ticker: Span;
  };
  reveal: Span;
  late: {
    panel: Span & { rise: number };
    content: Span & { step: number };
    tiles: Span & { step: number; dist: number };
    ticker: Span;
  };
  /** How long the arrival waits for the tiles' pictures before going on without them. */
  waitForPictures: number;
};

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
    /** Scores, stat numbers and other big figures. */
    score: string;
    text: string;
    textSemibold: string;
    textBold: string;
  };
  /** `textStrong` backs the semibold and bold text weights (a style whose text face lacks a glyph, e.g. the rupee). */
  fontFallbacks: { display: readonly string[]; text: readonly string[]; textStrong?: readonly string[] };
  typeScale: Record<string, TypeStep>;
  /** The hero headline: `clamp(min, vw, max)` at the given line height. */
  hero: {
    lineHeight: number;
    phone: { min: number; vw: number; max: number };
    wide: { min: number; vw: number; max: number };
  };
  letterSpacing: Record<string, number>;
  /** How the kit draws itself in this style: the brand mark, the hero, corners, shadows and patterns. */
  kit: KitStyle;
  radii: { none: number; pill: number; full: number; tile: number; box: number; field: number };
  /** Control outline width. */
  borderWidth: number;
  motion: {
    duration: Record<'instant' | 'press' | 'fast' | 'medium' | 'roll' | 'serve', number>;
    easing: Record<'out' | 'inOut' | 'spring', readonly [number, number, number, number]>;
    pressScale: number;
    /** The home's arrival (the logo mark's intro), in ms from its start. */
    intro?: HomeIntro;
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
  'zone-a': '#1F4FD1',
  'on-zone-a': '#FFFFFF',
  'on-zone-a-muted': '#DDE6FF',
  'zone-a-line': '#FFFFFF',
  'zone-a-edge': '#DDF33B',
  'zone-a-ball': '#DDF33B',
  'zone-a-ball-lo': '#9FB312',
  'focus-inner': '#FFFFFF',
  'focus-on-lime': '#1F4FD1',
  'focus-on-lime-inner': '#FFFFFF',
  head: '#111111',
  bar: '#0F1011',
  'bar-line': '#0F1011',
  'on-bar': '#FFFFFF',
  'on-bar-muted': '#ADB0A9',
  'switch-on': '#1F4FD1',
  'switch-knob': '#FFFFFF',
  'pts-serve': '#DDF33B',
  'on-pts-serve': '#111111',
  'pts-rest': '#DDF33B',
  'on-pts-rest': '#111111',
  'board-serve': '#0F1011',
  'on-board-serve': '#DDF33B',
  'board-rest': '#0F1011',
  'on-board-rest': '#DDF33B',
  band: '#0F1011',
  'band-card': '#1C1E20',
  nav: '#FFFFFF',
  'nav-line': '#D6D8D1',
  'tab-on': '#111111',
  primary: '#111111',
  'on-primary': '#FFFFFF',
  'chip-bg': '#F3F4F0',
  'chip-fg': '#111111',
  'badge-bg': '#D30005',
  'badge-fg': '#FFFFFF',
  'live-dot': '#D30005',
  'live-ink': '#D30005',
  'live-ink-slab': '#FF6A60',
  'live-pill': '#D30005',
  'on-live-pill': '#FFFFFF',
  'live-pill-dot': '#FFFFFF',
  'seg-on': '#FFFFFF',
  'seg-on-edge': '#80837B',
  'on-seg-on': '#111111',
  'icon-ink': '#111111',
  'logo-ink': '#FFFFFF',
  'pat-ink': '#111111',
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
  'focus-inner': '#0C0E0F',
  'focus-on-lime': '#8FB1FF',
  'focus-on-lime-inner': '#0C0E0F',
  head: '#F1F2ED',
  bar: '#000000',
  'bar-line': '#000000',
  'board-serve': '#000000',
  'board-rest': '#000000',
  band: '#000000',
  'band-card': '#151718',
  nav: '#0C0E0F',
  'nav-line': '#2C3031',
  'tab-on': '#F1F2ED',
  primary: '#F1F2ED',
  'on-primary': '#0C0E0F',
  'chip-bg': '#17191A',
  'chip-fg': '#F1F2ED',
  'live-dot': '#FF5F57',
  'live-ink': '#FF5F57',
  'seg-on': '#0C0E0F',
  'seg-on-edge': '#777B74',
  'on-seg-on': '#F1F2ED',
  'icon-ink': '#F1F2ED',
  'pat-ink': '#F1F2ED',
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
    /** The pattern's blocks on the slab (styles with a brand pattern). */
    'pat-block-slab': '#2A2D2F',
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
    score: 'BigShouldersDisplay_900Black',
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
    '2xs': [12, 16],
    xs: [13, 17],
    sm: [14, 19],
    base: [15, 20],
    md: [15, 22],
    lg: [16, 24],
    xl: [17, 21],
    '2xl': [19, 19],
    '3xl': [22, 22],
    'display-2xs': [15, 15],
    'display-xs': [17, 17],
    'display-sm': [19, 19],
    'display-md': [24, 24],
    'display-card': [27, 27],
    'display-section': [31, 31],
    'display-section-md': [36, 36],
    'display-lg': [34, 34],
    'display-stamp': [44, 38],
    'display-title': [46, 44],
    'display-xl': [60, 57],
    'display-moment': [64, 58],
    'display-score': [104, 94],
    'display-ref': [148, 133],
    'display-hero': [86, 72],
    'display-court': [25, 25],
    'display-court-lg': [30, 30],
    'display-kv': [34, 34],
    'display-call': [34, 34],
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
  kit: {
    mark: 'ball',
    hero: 'court',
    displayCase: 'none',
    slant: 0,
    step: { phone: 0, wide: 0 },
    indicator: 3,
    cardShadow: { light: 'none', dark: 'none' },
    pattern: { light: 0, dark: 0, slab: 0 },
    liveOnPage: 'text',
    numerals: 'display',
    numeralAdvance: 0.52,
    figureAdvance: 0.6,
    slabActions: 'slab',
    avatars: 'hash',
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


// ---------------------------------------------------------------------------
// STYLE: flexon (FlexOn Ventures): forest green, lime, warm paper; Saira Expanded and Oxanium
// ---------------------------------------------------------------------------

const flexonLight: SemanticColors = {
  bg: '#F9F1E8',
  surface: '#FFFFFF',
  sunken: '#F2E8DB',
  text: '#10261B',
  muted: '#4D5F55',
  line: '#E4D9CA',
  'line-soft': '#EFE7DC',
  outline: '#6F8077',
  slab: '#145A3A',
  'slab-2': '#0F4A30',
  'slab-3': '#1B6743',
  'slab-line': '#2B7552',
  'slab-edge': '#145A3A',
  'on-slab': '#FFFFFF',
  'on-slab-muted': '#CBE6C2',
  court: '#145A3A',
  'court-deep': '#0F4A30',
  'court-kit': '#1B6743',
  'court-line': '#FFFFFF',
  'court-net': '#082A1C',
  'court-shadow': '#082A1C',
  'hero-tex': '#1B6743',
  'court-ink': '#145A3A',
  'court-mark': '#145A3A',
  'on-court': '#FFFFFF',
  'on-court-muted': '#CBE6C2',
  ball: '#9EDF1B',
  'ball-hi': '#B5EC45',
  'ball-lo': '#8AC814',
  'ball-hole': '#D8F53B',
  'on-ball': '#0E4229',
  live: '#B3261E',
  'live-fill': '#B3261E',
  'on-live': '#FFFFFF',
  'live-slab': '#FFB4AB',
  ok: '#145A3A',
  'ok-fill': '#145A3A',
  'on-ok': '#FFFFFF',
  'ok-slab': '#9EDF1B',
  warn: '#8A4B00',
  'warn-slab': '#FFC46B',
  online: '#9EDF1B',
  'online-fill': '#0F4A30',
  'offline-fill': '#3A2A08',
  'side-a': '#9EDF1B',
  'side-b': '#FFFFFF',
  'zone-a': '#9EDF1B',
  'on-zone-a': '#0E4229',
  'on-zone-a-muted': '#0E4229',
  'zone-a-line': '#0E4229',
  'zone-a-edge': '#9EDF1B',
  'zone-a-ball': '#0E4229',
  'zone-a-ball-lo': '#0E4229',
  'zone-b': '#145A3A',
  'zone-edge': '#2B7552',
  'slab-control-edge': '#8FB5A0',
  focus: '#145A3A',
  'focus-inner': '#D8F53B',
  'focus-on-lime': '#D8F53B',
  'focus-on-lime-inner': '#145A3A',
  play: '#145A3A',
  'play-tint': '#E9F3E1',
  builds: '#145A3A',
  'builds-tint': '#E9F3E1',
  events: '#145A3A',
  'events-tint': '#E9F3E1',
  venues: '#145A3A',
  'venues-tint': '#E9F3E1',
  head: '#145A3A',
  bar: '#FFFFFF',
  'bar-line': '#E4D9CA',
  'on-bar': '#145A3A',
  'on-bar-muted': '#4D5F55',
  'switch-on': '#145A3A',
  'switch-knob': '#9EDF1B',
  'pts-serve': '#D8F53B',
  'on-pts-serve': '#0E4229',
  'pts-rest': '#1B6743',
  'on-pts-rest': '#FFFFFF',
  'board-serve': '#D8F53B',
  'on-board-serve': '#0E4229',
  'board-rest': '#0F4A30',
  'on-board-rest': '#FFFFFF',
  band: '#0F4A30',
  'band-card': '#145A3A',
  nav: '#FFFFFF',
  'nav-line': '#E4D9CA',
  'tab-on': '#145A3A',
  primary: '#145A3A',
  'on-primary': '#FFFFFF',
  'chip-bg': '#E9F3E1',
  'chip-fg': '#145A3A',
  'badge-bg': '#145A3A',
  'badge-fg': '#FFFFFF',
  'live-dot': '#9EDF1B',
  'live-ink': '#145A3A',
  'live-ink-slab': '#9EDF1B',
  'live-pill': '#145A3A',
  'on-live-pill': '#FFFFFF',
  'live-pill-dot': '#9EDF1B',
  'seg-on': '#145A3A',
  'seg-on-edge': '#145A3A',
  'on-seg-on': '#FFFFFF',
  'icon-ink': '#145A3A',
  'logo-ink': '#145A3A',
  'pat-ink': '#145A3A',
};

const flexonDark: SemanticColors = {
  ...flexonLight,
  bg: '#0B3322',
  surface: '#114431',
  sunken: '#082A1C',
  text: '#F3F7F1',
  muted: '#B9CCBF',
  line: '#245A43',
  'line-soft': '#1A4B36',
  outline: '#6E9A82',
  'slab-line': '#2E7B57',
  'slab-edge': '#2E7B57',
  'court-ink': '#9EDF1B',
  'court-mark': '#9EDF1B',
  live: '#FF8A80',
  ok: '#9EDF1B',
  warn: '#FFC46B',
  'zone-edge': '#2E7B57',
  focus: '#D8F53B',
  'focus-inner': '#082A1C',
  'focus-on-lime-inner': '#082A1C',
  play: '#F3F7F1',
  'play-tint': '#0F4A30',
  builds: '#F3F7F1',
  'builds-tint': '#0F4A30',
  events: '#F3F7F1',
  'events-tint': '#0F4A30',
  venues: '#F3F7F1',
  'venues-tint': '#0F4A30',
  head: '#F3F7F1',
  bar: '#082A1C',
  'bar-line': '#1A4B36',
  'on-bar': '#F3F7F1',
  'on-bar-muted': '#B9CCBF',
  'switch-on': '#9EDF1B',
  'switch-knob': '#145A3A',
  nav: '#082A1C',
  'nav-line': '#1A4B36',
  'tab-on': '#9EDF1B',
  primary: '#9EDF1B',
  'on-primary': '#0E4229',
  'chip-bg': '#0F4A30',
  'chip-fg': '#C9F07A',
  'badge-bg': '#9EDF1B',
  'badge-fg': '#0E4229',
  'live-ink': '#9EDF1B',
  'live-pill': '#1B6743',
  'seg-on': '#9EDF1B',
  'seg-on-edge': '#9EDF1B',
  'on-seg-on': '#0E4229',
  'icon-ink': '#F3F7F1',
  'logo-ink': '#FFFFFF',
  'pat-ink': '#9EDF1B',
};

const flexon = {
  name: 'FlexOn Ventures',
  colors: { light: flexonLight, dark: flexonDark },
  staticColors: {
    paper: '#FFFFFF',
    ink: '#10261B',
    'placeholder-slab': '#8FB5A0',
    'court-muted-play': '#0F4A30',
    'court-muted-kit': '#1B6743',
    'court-muted-line': '#2B7552',
    'court-muted-net': '#082A1C',
    'pat-block-slab': '#2A7A55',
  },
  pillarArt: {
    play: { sur: '#0F4A30', play: '#145A3A', kit: '#1B6743' },
    builds: { sur: '#0F4A30', play: '#145A3A', kit: '#1B6743' },
    events: { sur: '#0F4A30', play: '#145A3A', kit: '#1B6743' },
    venues: { sur: '#0F4A30', play: '#145A3A', kit: '#1B6743' },
  },
  fonts: {
    display: 'SairaExpanded_800ExtraBold',
    displayBlack: 'SairaExpanded_900Black',
    score: 'Saira_800ExtraBold',
    text: 'Oxanium_400Regular',
    textSemibold: 'Oxanium_600SemiBold',
    textBold: 'Oxanium_700Bold',
  },
  fontFallbacks: {
    display: ['Arial Black', 'Arial', 'sans-serif'],
    text: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
    textStrong: ['Saira_800ExtraBold', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
  },
  typeScale: {
    '2xs': [12, 16],
    xs: [13, 17],
    sm: [14, 19],
    base: [15, 20],
    md: [15, 22],
    lg: [16, 24],
    xl: [17, 21],
    '2xl': [19, 19],
    '3xl': [22, 22],
    'display-2xs': [12, 14],
    'display-xs': [14, 15],
    'display-sm': [15, 17],
    'display-md': [18, 20],
    'display-card': [19, 21],
    'display-section': [21, 24],
    'display-section-md': [25, 28],
    'display-lg': [26, 28],
    'display-stamp': [30, 28],
    'display-title': [32, 34],
    'display-xl': [44, 44],
    'display-moment': [46, 46],
    'display-score': [72, 68],
    'display-ref': [148, 120],
    'display-hero': [40, 36],
    'display-court': [18, 19],
    'display-court-lg': [21, 22],
    'display-kv': [28, 28],
    'display-call': [48, 44],
  },
  hero: {
    lineHeight: 0.9,
    phone: { min: 40, vw: 11.8, max: 64 },
    wide: { min: 58, vw: 4.6, max: 80 },
  },
  letterSpacing: { tight: -0.5, normal: 0, display: 0, wide: 0.5, wider: 1, widest: 2 },
  kit: {
    mark: 'logo',
    hero: 'photo',
    displayCase: 'uppercase',
    slant: 0.832,
    step: { phone: 26, wide: 40 },
    indicator: 4,
    cardShadow: {
      light: '0 1px 0 rgb(20 40 30 / 0.06), 0 8px 24px -12px rgb(20 40 30 / 0.18)',
      dark: '0 0 0 1px #1E5A40',
    },
    pattern: { light: 0.07, dark: 0.08, slab: 0.14 },
    liveOnPage: 'pill',
    numerals: 'score',
    numeralAdvance: 0.68,
    figureAdvance: 0.578,
    slabActions: 'lime',
    avatars: 'brand',
  },
  radii: { none: 0, pill: 999, full: 9999, tile: 0, box: 0, field: 0 },
  borderWidth: 1.5,
  motion: {
    ...original.motion,
    intro: {
      mark: {
        travel: 58,
        upper: { at: 0, d: 400 },
        lower: { at: 70, d: 400 },
        fall: 66,
        drop: { at: 300, d: 280 },
        land: { at: 580, d: 180 },
        ring: { at: 580, d: 440 },
        done: 760,
      },
      arrive: {
        dock: { at: 0, d: 420 },
        veil: { at: 40, d: 480 },
        skip: { at: 40, d: 160 },
        word: { at: 280, d: 240 },
        tiles: { at: 100, step: 60, d: 420, dist: 36 },
        content: { at: 220, step: 40, d: 280 },
        ticker: { at: 360, d: 300 },
      },
      reveal: { at: 1150, d: 440 },
      late: {
        panel: { at: 0, d: 380, rise: 40 },
        content: { at: 120, step: 40, d: 260 },
        tiles: { at: 60, step: 60, d: 360, dist: 24 },
        ticker: { at: 200, d: 300 },
      },
      waitForPictures: 900,
    },
  },
  broadcast: {
    colors: {
      arena: '#082A1C',
      tile: '#0F4A30',
      night: '#0B3322',
      flood: '#F3F7F1',
      hot: '#FFFFFF',
      shade: '#000000',
      bulbOff: '#4D5F55',
    },
    dark: original.broadcast.dark,
    intro: original.broadcast.intro,
    gravity: original.broadcast.gravity,
    crawl: 46,
  },
} as const satisfies StyleTokens;

/** Every registered style. Add a block with the same shape to add a style. */
export const styles = { original, flexon } as const;

export type StyleName = keyof typeof styles;

/** The style on screen. */
export const activeStyle: StyleName = 'flexon';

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
  nearBlack: staticColors.ink,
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

/** How the kit draws itself in the active style (brand mark, hero, slant, shadows, patterns). */
export const kitStyle: KitStyle = active.kit;

/** Spacing follows a 4 px grid; Tailwind's default scale (`p-4` = 16 px) is kept. */
export const spacing = {
  unit: 4,
  steps: [8, 12, 16, 24, 40],
  /** Horizontal page gutter per breakpoint. */
  gutter: { base: 16, md: 24, lg: 32 },
  /** Smallest comfortable touch target. */
  touchTarget: 44,
  /** Width at which side-by-side items wrap onto their own row. */
  wrapBasis: 240,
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

/** The home's arrival timings (the logo mark's intro); a style without its own uses FlexOn Ventures'. */
export const homeIntro: HomeIntro = 'intro' in active.motion ? active.motion.intro : flexon.motion.intro;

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
