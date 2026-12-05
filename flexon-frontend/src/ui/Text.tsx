import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { numericFontVariant } from '@/theme';

import { cx } from './cx';

/**
 * Each variant fixes family (which is also the weight), size and leading.
 * Display variants are Big Shoulders Display and always use tabular lining figures.
 */
const variants = {
  /** The hero headline at its phone size; `Hero` sets the fluid size. */
  hero: 'font-display-black uppercase',
  /** View titles: 46, 60 from lg. */
  title: 'font-display text-display-title lg:text-display-xl',
  /** Section heads: 31, 36 from md. */
  section: 'font-display text-display-section md:text-display-section-md',
  /** Card and tile headings. */
  card: 'font-display text-display-card',
  'display-xl': 'font-display text-display-xl',
  'display-lg': 'font-display text-display-lg',
  'display-md': 'font-display text-display-md',
  'display-sm': 'font-display text-display-sm',
  'display-xs': 'font-display text-display-xs',
  'display-2xs': 'font-display text-display-2xs',
  stamp: 'font-display-black text-display-stamp',
  score: 'font-display-black text-display-score',
  /**
   * Small figures (scores in game columns, table cells, ranks) at the display-2xs to display-sm sizes, in the text
   * face: under 24 px Big Shoulders' "11" reads as "II", so figures that small are Instrument Sans 700, tabular.
   */
  'figure-sm': 'font-sans-bold text-display-sm',
  'figure-xs': 'font-sans-bold text-display-xs',
  'figure-2xs': 'font-sans-bold text-display-2xs',
  'body-lg': 'font-sans text-lg',
  body: 'font-sans text-md',
  'body-sm': 'font-sans text-sm',
  'body-strong': 'font-sans-bold text-md',
  label: 'font-sans-semibold text-sm',
  'label-strong': 'font-sans-bold text-sm',
  meta: 'font-sans text-xs',
  'meta-strong': 'font-sans-bold text-xs',
  caption: 'font-sans text-2xs',
  overline: 'font-sans-bold text-2xs uppercase tracking-wider',
} as const;

const displayVariants = new Set<TextVariant>([
  'hero',
  'title',
  'section',
  'card',
  'display-xl',
  'display-lg',
  'display-md',
  'display-sm',
  'display-xs',
  'display-2xs',
  'stamp',
  'score',
  'figure-sm',
  'figure-xs',
  'figure-2xs',
]);

const tones = {
  default: 'text-text',
  muted: 'text-muted',
  court: 'text-court-ink',
  /** Alias of `court`: blue as text on the page. */
  accent: 'text-court-ink',
  live: 'text-live',
  ok: 'text-ok',
  warn: 'text-warn',
  ball: 'text-ball',
  'on-slab': 'text-on-slab',
  'on-slab-muted': 'text-on-slab-muted',
  'live-slab': 'text-live-slab',
  'ok-slab': 'text-ok-slab',
  'warn-slab': 'text-warn-slab',
  'on-court': 'text-on-court',
  'on-court-muted': 'text-on-court-muted',
  'on-ball': 'text-on-ball',
  'on-live': 'text-on-live',
  'on-ok': 'text-on-ok',
  /** Page colour as text, on a solid text-colour fill. */
  bg: 'text-bg',
  ink: 'text-ink',
  paper: 'text-paper',
  inherit: '',
  play: 'text-play',
  builds: 'text-builds',
  events: 'text-events',
  venues: 'text-venues',
} as const;

export type TextVariant = keyof typeof variants;
export type TextTone = keyof typeof tones;

export type TextProps = RNTextProps & {
  variant?: TextVariant;
  tone?: TextTone;
  /** Marks the text as a heading for assistive technology (h1-h6 on web). */
  heading?: 1 | 2 | 3 | 4 | 5 | 6;
  /** Tabular lining figures for a text variant that shows numbers. Display variants always have them. */
  numeric?: boolean;
  className?: string;
};

const numericStyle = { fontVariant: [...numericFontVariant] };

const sizeClass = /^text-(?:\[\d|2xs$|xs$|sm$|base$|md$|lg$|xl$|display-)/;

/**
 * Variant classes, minus the variant's own size when `className` sets an
 * unprefixed size: in the generated CSS the variant's size would otherwise win.
 */
export function variantClasses(variant: TextVariant, className: string | undefined): string {
  const base = variants[variant];
  if (!className || !className.split(/\s+/).some((c) => sizeClass.test(c))) return base;
  return base
    .split(' ')
    .filter((c) => !sizeClass.test(c))
    .join(' ');
}

/**
 * The only Text the web app uses: it guarantees a token font, size and colour.
 * Pass `className` for layout (margins, alignment); add a variant or tone rather
 * than overriding size or colour by class.
 */
export function Text({
  variant = 'body',
  tone = 'default',
  heading,
  numeric,
  className,
  style,
  ...rest
}: TextProps) {
  const tabular = numeric || displayVariants.has(variant);
  return (
    <RNText
      role={heading ? 'heading' : undefined}
      aria-level={heading}
      className={cx(variantClasses(variant, className), tones[tone], className)}
      style={tabular ? [numericStyle, style] : style}
      {...rest}
    />
  );
}
