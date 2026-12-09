import {
  activeStyle,
  breakpoints,
  colors,
  contrastRatio,
  cssVariables,
  cubicBezier,
  fonts,
  heroFontSize,
  hexToChannels,
  kitStyle,
  motion,
  radii,
  semanticColorNames,
  styles,
  type SemanticColorName,
} from './tokens';

const schemes = ['light', 'dark'] as const;
const hexColour = /^#[0-9A-F]{6}$/;

describe('theme tokens', () => {
  it('groups every value under a style, with FlexOn Ventures active', () => {
    expect(activeStyle).toBe('flexon');
    expect(Object.keys(styles)).toEqual(['original', 'flexon']);
    expect(styles.flexon.colors).toBe(colors);
    expect(kitStyle).toBe(styles.flexon.kit);
  });

  it('gives every style the same colour roles', () => {
    for (const style of Object.values(styles)) {
      for (const scheme of schemes) {
        expect(Object.keys(style.colors[scheme]).sort()).toEqual([...semanticColorNames].sort());
      }
    }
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
    const original = styles.original.colors;
    expect(original.light.court).toBe('#1F4FD1');
    expect(original.light['court-deep']).toBe('#15389C');
    expect(original.light.ball).toBe('#DDF33B');
    expect(original.dark.ball).toBe('#DDF33B');
    expect(original.light.slab).toBe('#0F1011');
    expect(original.dark.slab).toBe('#000000');
    expect(original.dark['court-ink']).toBe('#8FA8FF');
    expect(original.light.live).toBe('#D30005');
    expect(original.dark.live).toBe('#FF5F57');
  });

  it('keeps the FlexOn Ventures brand values', () => {
    expect(colors.light.bg).toBe('#F9F1E8');
    expect(colors.light.slab).toBe('#145A3A');
    expect(colors.light.ball).toBe('#9EDF1B');
    expect(colors.light.primary).toBe('#145A3A');
    expect(colors.dark.bg).toBe('#0B3322');
    expect(colors.dark.primary).toBe('#9EDF1B');
    expect(fonts.display).toBe('SairaExpanded_800ExtraBold');
    expect(fonts.score).toBe('Saira_800ExtraBold');
    expect(fonts.text).toBe('Oxanium_400Regular');
    expect(kitStyle.displayCase).toBe('uppercase');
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
    ['on-primary', 'primary'],
    ['chip-fg', 'chip-bg'],
    ['badge-fg', 'badge-bg'],
    ['on-live-pill', 'live-pill'],
    ['on-seg-on', 'seg-on'],
    ['on-bar', 'bar'],
    ['on-pts-serve', 'pts-serve'],
    ['on-pts-rest', 'pts-rest'],
    ['on-board-serve', 'board-serve'],
    ['on-board-rest', 'board-rest'],
    ['on-zone-a', 'zone-a'],
    ['head', 'bg'],
    ['live-ink', 'bg'],
  ];

  const every = Object.keys(styles).flatMap((style) =>
    schemes.map((scheme) => [style as keyof typeof styles, scheme] as const),
  );

  it.each(every)('has at least 4.5:1 contrast for every text pair in %s %s', (style, scheme) => {
    const palette = styles[style].colors[scheme];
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
    ['tab-on', 'nav'],
    ['seg-on-edge', 'bg'],
  ];

  it.each(every)('has at least 3:1 contrast for control outlines in %s %s', (style, scheme) => {
    const palette = styles[style].colors[scheme];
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
    expect(cssVariables('light')['--color-court']).toBe('20 90 58');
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

  it('clamps the hero headline like the design', () => {
    expect(heroFontSize(320)).toBe(40);
    expect(heroFontSize(390)).toBe(46);
    expect(heroFontSize(900)).toBe(64);
    expect(heroFontSize(1440)).toBe(66);
    expect(heroFontSize(2400)).toBe(80);
  });

  it('computes contrast like WCAG', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBe(1);
  });
});
