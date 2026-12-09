import type { ReactNode } from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { keepTogether } from '@/lib/format';
import { kitStyle, numericFontVariant } from '@/theme';

import { cx } from './cx';
import { useFitWords } from './useFitWords';
import { webStyle } from './webStyle';

/** Display type in capitals when the style says so. */
const caps = kitStyle.displayCase === 'uppercase' ? ' uppercase' : '';
/** The face of big numbers: the score face, or the display face. */
const numeral = kitStyle.numerals === 'score' ? 'font-score' : 'font-display';
const numeralBlack = kitStyle.numerals === 'score' ? 'font-score' : 'font-display-black';

/**
 * Each variant fixes family (which is also the weight), size and leading.
 * Display variants use the display face (capitals in FlexOn Ventures) and always use tabular lining figures.
 */
const variants = {
  /** The hero headline at its phone size; `Hero` sets the fluid size. */
  hero: 'font-display-black uppercase',
  /** View titles: display-title, display-xl from lg. */
  title: `font-display text-display-title lg:text-display-xl${caps}`,
  /** A view title on a band that shares the row with a panel: display-xl only from xl. */
  'title-band': `font-display text-display-title xl:text-display-xl${caps}`,
  /** Section heads: display-section, display-section-md from md. */
  section: `font-display text-display-section md:text-display-section-md${caps}`,
  /** Card and tile headings. */
  card: `font-display text-display-card${caps}`,
  'display-xl': `font-display text-display-xl${caps}`,
  'display-lg': `font-display text-display-lg${caps}`,
  'display-md': `font-display text-display-md${caps}`,
  'display-sm': `font-display text-display-sm${caps}`,
  'display-xs': `font-display text-display-xs${caps}`,
  'display-2xs': `font-display text-display-2xs${caps}`,
  stamp: `${numeralBlack} text-display-stamp`,
  score: `${numeralBlack} text-display-score`,
  /** Big numbers (stat tiles, counts, ratings) in the numerals face, never in capitals. */
  'num-lg': `${numeral} text-display-lg`,
  'num-card': `${numeral} text-display-card`,
  'num-md': `${numeral} text-display-md`,
  'num-sm': `${numeral} text-display-sm`,
  /**
   * Small figures (scores in game columns, table cells, ranks) at the display-2xs to display-sm sizes, in the text
   * face, bold and tabular: a condensed display face's "11" reads as "II" that small.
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
  'title-band',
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
  'num-lg',
  'num-card',
  'num-md',
  'num-sm',
  'figure-sm',
  'figure-xs',
  'figure-2xs',
]);

/** Display variants whose words shrink to fit their box on the web rather than break mid-word. */
const fitVariants = new Set<TextVariant>([
  'hero',
  'title',
  'title-band',
  'section',
  'card',
  'num-card',
  'display-xl',
  'display-lg',
  'display-md',
  'display-sm',
  'display-xs',
  'display-2xs',
]);

const tones = {
  default: 'text-text',
  /** Headline ink: what a display variant uses by default. */
  head: 'text-head',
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
  /** On the web, shrink (to the caption size at most) rather than break a word that is wider than its box. Display variants always do. */
  fit?: boolean;
  className?: string;
};

const numericStyle = { fontVariant: [...numericFontVariant] };

const sizeClass = /^text-(?:\[\d|2xs$|xs$|sm$|base$|md$|lg$|[23]?xl$|display-)/;

/** A score or a run of scores ("11–9", "11–9, 4–11"). */
const scoreRun = /(\d+(?:\u2013\d+)+)/;
/** Text that is only a score line, give or take a bracket or two. */
const onlyScores = /^\D{0,2}\d+(?:[\u2013,]\d+)+\D{0,2}$/;
const nowrap = webStyle({ whiteSpace: 'nowrap' });
/** "Oct 2026": the month stays with its year. */
const monthYear = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (?=\d{4}\b)/g;

/** Keeps values on one line: numbers with their units, and every score unbroken. */
function together(text: string): ReactNode {
  const parts = keepTogether(text).replace(monthYear, '$1\u00a0').split(scoreRun);
  if (parts.length === 1 || onlyScores.test(text)) return parts.join('');
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <RNText key={index} style={nowrap}>
        {part}
      </RNText>
    ) : (
      part
    ),
  );
}

function prepare(children: ReactNode): ReactNode {
  if (typeof children === 'string') return together(children);
  if (Array.isArray(children)) {
    if (children.every((child) => typeof child === 'string' || typeof child === 'number')) {
      return together(children.join(''));
    }
    return children.map((child: ReactNode) => (typeof child === 'string' ? together(child) : child));
  }
  return children;
}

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
  fit: fitAlways = false,
  className,
  style,
  children,
  ...rest
}: TextProps) {
  const fit = useFitWords(
    (fitAlways || fitVariants.has(variant)) && rest.numberOfLines === undefined,
    children,
    `${variant} ${className ?? ''}`,
  );
  const tabular = numeric || displayVariants.has(variant);
  const scoresOnly = typeof children === 'string' && onlyScores.test(children);
  const ink = tone === 'default' && displayVariants.has(variant) && !variant.startsWith('figure') ? tones.head : tones[tone];
  return (
    <RNText
      role={heading ? 'heading' : undefined}
      aria-level={heading}
      className={cx(variantClasses(variant, className), ink, className)}
      style={scoresOnly ? [nowrap, tabular ? numericStyle : undefined, style] : tabular ? [numericStyle, style] : style}
      ref={fit}
      {...rest}
    >
      {prepare(children)}
    </RNText>
  );
}
