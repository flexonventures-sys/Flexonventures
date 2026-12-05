import {
  activeStyle,
  breakpoints,
  colors,
  contrastRatio,
  cssVariables,
  cubicBezier,
  heroFontSize,
  hexToChannels,
  motion,
  radii,
  semanticColorNames,
  styles,
  type SemanticColorName,
} from './tokens';

const schemes = ['light', 'dark'] as const;
const hexColour = /^#[0-9A-F]{6}$/;

describe('theme tokens', () => {
  it('groups every value under a style, with original active', () => {
    expect(activeStyle).toBe('original');
    expect(Object.keys(styles)).toContain('original');
    expect(styles.original.colors).toBe(colors);
  });

  it('defines every semantic colour in both schemes, as 6-digit hex', () => {
    expect(Object.keys(colors.dark).sort()).toEqual(Object.keys(colors.light).sort());
    expect(semanticColorNames.length).toBeGreaterThan(40);
    for (const scheme of schemes) {
      for (const name of semanticColorNames) {
        expect(colors[scheme][name]).toMatch(hexColour);
      }
    }
  });

  it('keeps the approved Original+ values', () => {
    expect(colors.light.court).toBe('#1F4FD1');
    expect(colors.light['court-deep']).toBe('#15389C');
    expect(colors.light.ball).toBe('#DDF33B');
    expect(colors.dark.ball).toBe('#DDF33B');
    expect(colors.light.slab).toBe('#0F1011');
    expect(colors.dark.slab).toBe('#000000');
    expect(colors.dark['court-ink']).toBe('#8FA8FF');
    expect(colors.light.live).toBe('#D30005');
    expect(colors.dark.live).toBe('#FF5F57');
  });

  // Foreground on background pairs that carry text. All must reach WCAG AA (4.5:1).
  const textPairs: [SemanticColorName, SemanticColorName][] = [
    ['text', 'bg'],
    ['text', 'surface'],
    ['text', 'sunken'],
    ['muted', 'bg'],
    ['muted', 'surface'],
    ['on-slab', 'slab'],
    ['on-slab', 'slab-2'],
    ['on-slab', 'slab-3'],
    ['on-slab-muted', 'slab'],
    ['on-slab-muted', 'slab-2'],
    ['ball', 'slab'],
    ['ball', 'slab-2'],
    ['ball', 'offline-fill'],
    ['on-ball', 'ball'],
    ['on-ball', 'ball-hi'],
    ['on-court', 'court'],
    ['on-court', 'court-deep'],
    ['on-court-muted', 'court-deep'],
    ['court-ink', 'bg'],
    ['court-ink', 'surface'],
    ['live', 'bg'],
    ['live', 'surface'],
    ['on-live', 'live-fill'],
    ['live-slab', 'slab'],
    ['live-slab', 'slab-2'],
    ['ok', 'bg'],
    ['ok', 'surface'],
    ['on-ok', 'ok-fill'],
    ['ok-slab', 'slab'],
    ['warn', 'bg'],
    ['warn', 'surface'],
    ['warn-slab', 'slab'],
    ['online', 'online-fill'],
    ['bg', 'text'],
    ['play', 'bg'],
    ['play', 'play-tint'],
    ['builds', 'bg'],
    ['builds', 'builds-tint'],
    ['events', 'bg'],
    ['events', 'events-tint'],
    ['venues', 'bg'],
    ['venues', 'venues-tint'],
    ['text', 'play-tint'],
    ['text', 'builds-tint'],
    ['text', 'events-tint'],
    ['text', 'venues-tint'],
  ];

  it.each(schemes)('has at least 4.5:1 contrast for every text pair in %s', (scheme) => {
    const palette = colors[scheme];
    const failures = textPairs
      .map(([fg, bg]) => ({
        pair: `${fg} on ${bg}`,
        ratio: Math.round(contrastRatio(palette[fg], palette[bg]) * 100) / 100,
      }))
      .filter(({ ratio }) => ratio < 4.5);
    expect(failures).toEqual([]);
  });

  // Control outlines, chart marks and focus rings: 3:1 (WCAG 1.4.11).
  const uiPairs: [SemanticColorName, SemanticColorName][] = [
    ['outline', 'bg'],
    ['outline', 'surface'],
    ['court-mark', 'bg'],
    ['focus', 'bg'],
    ['focus', 'surface'],
    ['ball', 'court-deep'],
  ];

  it.each(schemes)('has at least 3:1 contrast for control outlines in %s', (scheme) => {
    const palette = colors[scheme];
    const failures = uiPairs
      .map(([fg, bg]) => ({
        pair: `${fg} on ${bg}`,
        ratio: contrastRatio(palette[fg], palette[bg]),
      }))
      .filter(({ ratio }) => ratio < 3);
    expect(failures).toEqual([]);
  });

  it('exposes one CSS variable per semantic colour, as RGB channels', () => {
    for (const scheme of schemes) {
      const variables = cssVariables(scheme);
      expect(Object.keys(variables)).toHaveLength(semanticColorNames.length);
      expect(variables['--color-bg']).toBe(hexToChannels(colors[scheme].bg));
    }
    expect(cssVariables('light')['--color-court']).toBe('31 79 209');
  });

  it('has square tiles, pill controls and phone-first breakpoints', () => {
    expect(radii.tile).toBe(0);
    expect(radii.box).toBe(0);
    expect(radii.pill).toBeGreaterThan(100);
    expect(breakpoints).toEqual({ md: 768, lg: 1024, xl: 1440 });
  });

  it('keeps the approved motion tokens', () => {
    expect(motion.duration.press).toBe(130);
    expect(motion.duration.fast).toBe(170);
    expect(motion.duration.medium).toBe(260);
    expect(motion.pressScale).toBe(0.97);
    expect(cubicBezier('out')).toBe('cubic-bezier(0.23,1,0.32,1)');
    expect(cubicBezier('spring')).toBe('cubic-bezier(0.34,1.45,0.5,1)');
  });

  it('keeps every UI duration at 300 ms or less (D-19)', () => {
    for (const ms of Object.values(motion.duration)) {
      expect(ms).toBeLessThanOrEqual(300);
    }
  });

  it('clamps the hero headline like the demo', () => {
    expect(heroFontSize(320)).toBe(88);
    expect(heroFontSize(300)).toBe(86);
    expect(heroFontSize(390)).toBe(108);
    expect(heroFontSize(900)).toBe(212);
    expect(heroFontSize(1440)).toBe(167);
    expect(heroFontSize(2400)).toBe(188);
  });

  it('computes contrast like WCAG', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBe(1);
  });
});
