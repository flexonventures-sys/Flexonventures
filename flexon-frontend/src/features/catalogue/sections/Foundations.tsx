import { useState } from 'react';
import { View } from 'react-native';

import { activeStyle, colors, motion, radii, semanticColorNames, spacing, typeScale, useTheme } from '@/theme';
import {
  Ball,
  Button,
  CourtPerspective,
  CourtTopDown,
  Crest,
  OutlineNumeral,
  PressScale,
  Pulse,
  RollingNumber,
  Seg,
  ServeDot,
  Text,
  iconNames,
  Icon,
} from '@/ui';

import { Grid, Section, Specimen, Wrap } from '../parts';

type SectionHook = { onLayoutY: (id: string, y: number) => void };

/** Every colour token with its value in the scheme on screen. */
export function TokensSection({ onLayoutY }: SectionHook) {
  const { scheme } = useTheme();
  return (
    <Section
      id="tokens"
      title="Tokens"
      intro="Style original (Original+). Every value lives in src/theme/tokens.ts; classes flip with the theme."
      onLayoutY={onLayoutY}
    >
      <Text variant="overline" tone="muted" className="mb-2">
        Colour
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {semanticColorNames.map((name) => (
          <View key={name} className="w-[158px] flex-row items-center gap-2 py-1">
            <View className="h-9 w-9 border border-line">
              <Swatch name={name} />
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="meta-strong" numberOfLines={1}>
                {name}
              </Text>
              <Text variant="caption" tone="muted" numeric>
                {colors[scheme][name]}
              </Text>
            </View>
          </View>
        ))}
      </View>

      <Text variant="overline" tone="muted" className="mb-2 mt-8">
        {activeStyle === 'flexon'
          ? 'Type: Saira Expanded 800 and 900, Saira 800 for scores, Oxanium 400, 600, 700'
          : 'Type: Big Shoulders Display 700 and 900, Instrument Sans 400, 600, 700'}
      </Text>
      <View className="gap-3">
        <Text variant="hero" className="text-display-hero">
          Hero 86 to 212
        </Text>
        <Text variant="title">Title 46, 60 from lg</Text>
        <Text variant="section">Section 31, 36 from md</Text>
        <Text variant="card">Card 27: Diwali Doubles Bash</Text>
        <Text variant="score" tone="court">
          104
        </Text>
        <View className="flex-row flex-wrap items-baseline gap-4">
          <Text variant="figure-sm">Figure 19: 11 11 4</Text>
          <Text variant="figure-xs">Figure 17: 11-9 +12</Text>
          <Text variant="figure-2xs">Figure 15: 11 7</Text>
        </View>
        <Text variant="body-lg">Body large 16: Follow every rally from Flexon Arena, Salt Lake.</Text>
        <Text variant="body">Body 15: Scores update the moment the referee taps.</Text>
        <Text variant="label">Label 13.5 semibold: 50 of 80 places taken</Text>
        <Text variant="meta" tone="muted">
          Meta 12.5: Men&apos;s doubles open, Quarter-final 1
        </Text>
        <Text variant="body" numeric>
          Tabular figures: ₹1,400 · +91 98300 12345 · 11:34 AM · 24 to 25 Oct
        </Text>
      </View>
      <Wrap className="mt-6">
        {Object.entries(typeScale).map(([name, [size, lh]]) => (
          <View key={name} className="border border-line px-2 py-1">
            <Text variant="caption" tone="muted" numeric>
              {`${name} ${size}/${lh}`}
            </Text>
          </View>
        ))}
      </Wrap>

      <Text variant="overline" tone="muted" className="mb-2 mt-8">
        Spacing, shape, motion
      </Text>
      <Wrap>
        {spacing.steps.map((s) => (
          <View key={s} className="items-center gap-1">
            <View className="bg-court" style={{ width: s, height: s }} />
            <Text variant="caption" tone="muted" numeric>
              {s}
            </Text>
          </View>
        ))}
        <View className="h-11 items-center justify-center rounded-pill bg-surface px-4">
          <Text variant="label">{`Pill ${radii.pill}`}</Text>
        </View>
        <View className="h-11 items-center justify-center rounded-tile bg-surface px-4">
          <Text variant="label">{`Tile ${radii.tile}`}</Text>
        </View>
      </Wrap>
      <Wrap className="mt-3">
        {Object.entries(motion.duration).map(([name, ms]) => (
          <View key={name} className="rounded-pill border border-line px-3 py-1">
            <Text variant="caption" numeric>{`${name} ${ms} ms`}</Text>
          </View>
        ))}
        <View className="rounded-pill border border-line px-3 py-1">
          <Text variant="caption" numeric>{`press ${motion.pressScale}`}</Text>
        </View>
      </Wrap>
    </Section>
  );
}

/** A swatch fill read from the theme in JS, so the catalogue needs no class per colour. */
function Swatch({ name }: { name: (typeof semanticColorNames)[number] }) {
  const { colors: c } = useTheme();
  return <View className="h-full w-full" style={{ backgroundColor: c[name] }} />;
}

export function MotionSection({ onLayoutY }: SectionHook) {
  const [n, setN] = useState(6);
  const [call, setCall] = useState<{ v: string; dir: 'up' | 'down' }>({ v: '6-6-2', dir: 'up' });
  const [seg, setSeg] = useState<'a' | 'b' | 'c'>('a');
  return (
    <Section
      id="motion"
      title="Motion"
      intro="D-19: motion only where it carries information or answers a touch. Press 130 ms to 0.97, fast 170, medium 260, roll 280, serve 300. Everything is instant under reduced motion (switch at the top)."
      onLayoutY={onLayoutY}
    >
      <Grid>
        <Specimen label="RollingNumber: up on increase, down on decrease">
          <View className="flex-row items-center gap-3">
            <RollingNumber value={n} variant="score" tone="ball" className="bg-slab px-2" clipPad={8} testID="roll-demo" />
            <View className="gap-2">
              <Button label="Add a point" size="sm" onPress={() => setN((v) => v + 1)} />
              <Button label="Undo" size="sm" variant="outline" icon="undo" onPress={() => setN((v) => Math.max(0, v - 1))} />
            </View>
          </View>
        </Specimen>
        <Specimen label="RollingNumber: a score call, forced down on undo">
          <View className="gap-2">
            <RollingNumber value={call.v} direction={call.dir} variant="display-lg" />
            <Wrap>
              <Button label="Next call" size="sm" variant="secondary" onPress={() => setCall({ v: '7-6-2', dir: 'up' })} />
              <Button label="Undo call" size="sm" variant="secondary" onPress={() => setCall({ v: '6-6-2', dir: 'down' })} />
            </Wrap>
          </View>
        </Specimen>
        <Specimen label="PressScale: hold to see 0.97">
          <PressScale role="button" accessibilityLabel="Press me" className="h-24 items-center justify-center bg-surface">
            <Text variant="label">Press and hold</Text>
          </PressScale>
        </Specimen>
        <Specimen label="SlidingIndicator (segment thumb)">
          <Seg
            accessibilityLabel="Demo"
            value={seg}
            onChange={setSeg}
            options={[
              { value: 'a', label: 'One' },
              { value: 'b', label: 'Two' },
              { value: 'c', label: 'Three' },
            ]}
          />
        </Specimen>
        <Specimen label="Pulse (live dot)">
          <Wrap>
            <Pulse />
            <Pulse className="h-3 w-3 bg-live-fill" />
            <View className="bg-slab p-2">
              <Pulse className="bg-live-slab" />
            </View>
          </Wrap>
        </Specimen>
      </Grid>
    </Section>
  );
}

export function ArtSection({ onLayoutY }: SectionHook) {
  return (
    <Section id="art" title="Graphics" intro="react-native-svg. Court and ball colours are the same in both themes." onLayoutY={onLayoutY}>
      <Grid>
        <Specimen label="Ball: 34 holes on a spiral, radial shading">
          <Wrap>
            <Ball size={120} accessibilityLabel="Pickleball" />
            <Ball size={44} />
            <Ball size={26} />
            <ServeDot />
          </Wrap>
        </Specimen>
        <Specimen label="CourtTopDown: full and close-up crops">
          <Wrap>
            <View className="h-[124px] w-[160px] overflow-hidden">
              <CourtTopDown crop="full" />
            </View>
            <View className="h-[124px] w-[160px] overflow-hidden">
              <CourtTopDown crop="close" />
            </View>
          </Wrap>
        </Specimen>
        <Specimen label="CourtTopDown: pillar colours and motifs">
          <Wrap>
            {(['builds', 'events', 'venues'] as const).map((p) => (
              <View key={p} className="h-[96px] w-[104px] overflow-hidden">
                <CourtTopDown pillar={p} motif={p} margin={3} />
              </View>
            ))}
          </Wrap>
        </Specimen>
        <Specimen label="CourtPerspective: tile crop">
          <View className="h-[124px] w-[272px] overflow-hidden bg-court-deep">
            <CourtPerspective fit="tile" bottom={-8} />
          </View>
        </Specimen>
        <Specimen label="Crest and outlined numerals">
          <Wrap>
            <Crest initials="SL" name="Salt Lake Smashers" />
            <Crest initials="NT" name="New Town Dinks" tone="white" />
            <Crest initials="SL" name="Salt Lake Smashers" size="md" />
            <OutlineNumeral value={1} />
            <OutlineNumeral value={2} />
            <OutlineNumeral value={12} height={52} tone="muted" />
          </Wrap>
        </Specimen>
        <Specimen label="Icons">
          <Wrap>
            {iconNames.map((name) => (
              <View key={name} className="items-center gap-1">
                <Icon name={name} />
                <Text variant="caption" tone="muted">
                  {name}
                </Text>
              </View>
            ))}
          </Wrap>
        </Specimen>
      </Grid>
    </Section>
  );
}
