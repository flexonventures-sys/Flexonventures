import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';

import { guideDiagrams as copy } from '@/copy/play-guide';
import { fonts, useTheme } from '@/theme';
import { Text } from '@/ui';

/**
 * The guide's diagrams (docs/rules/guide-diagrams.md). Units are feet × 10 (the court is 200 × 440), the far
 * baseline at y 0, the net at y 220. Colours come from the theme; nothing moves (D-19).
 */

type Colors = ReturnType<typeof useTheme>['colors'];
const LINE = 1.667;

function Figure({ alt, viewBox, maxWidth = 420, children, testID }: { alt: string; viewBox: string; maxWidth?: number; children: ReactNode; testID?: string }) {
  const [, , w, h] = viewBox.split(' ').map(Number);
  return (
    <View testID={testID} role="img" accessibilityLabel={alt} className="w-full self-center" style={{ maxWidth, aspectRatio: (w ?? 1) / (h ?? 1) }}>
      <Svg width="100%" height="100%" viewBox={viewBox} aria-hidden>
        {children}
      </Svg>
    </View>
  );
}

function Label({ x, y, text, color, size = 12, anchor = 'middle', bold = false, rotate }: { x: number; y: number; text: string; color: string; size?: number; anchor?: 'start' | 'middle' | 'end'; bold?: boolean; rotate?: number }) {
  return (
    <SvgText
      x={x}
      y={y}
      fill={color}
      fontSize={size}
      fontFamily={bold ? fonts.textBold : fonts.text}
      textAnchor={anchor}
      transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}
    >
      {text}
    </SvgText>
  );
}

/** A line with an arrowhead at its end (and its start when `both`). */
function Arrow({ x1, y1, x2, y2, color, width = 1.5, dashed = false, both = false, head = 6 }: { x1: number; y1: number; x2: number; y2: number; color: string; width?: number; dashed?: boolean; both?: boolean; head?: number }) {
  const tip = (ax: number, ay: number, bx: number, by: number) => {
    const a = Math.atan2(by - ay, bx - ax);
    const p = (d: number, t: number) => `${bx - head * Math.cos(a + t) * d},${by - head * Math.sin(a + t) * d}`;
    return `${bx},${by} ${p(1, 0.45)} ${p(1, -0.45)}`;
  };
  return (
    <G>
      <Line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={width} strokeDasharray={dashed ? '5 4' : undefined} />
      <Polygon points={tip(x1, y1, x2, y2)} fill={color} />
      {both ? <Polygon points={tip(x2, y2, x1, y1)} fill={color} /> : null}
    </G>
  );
}

/** The court: surface, kitchens, lines drawn inside the edges, the net and its posts. `scale` thickens lines on small panels. */
function Court({ c, scale = 1 }: { c: Colors; scale?: number }) {
  const lw = LINE * scale;
  return (
    <G>
      <Rect x={0} y={0} width={200} height={440} fill={c.court} />
      <Rect x={0} y={150} width={200} height={140} fill={c['court-kit']} />
      <Rect x={lw / 2} y={lw / 2} width={200 - lw} height={440 - lw} fill="none" stroke={c['court-line']} strokeWidth={lw} />
      <Rect x={0} y={150 - lw} width={200} height={lw} fill={c['court-line']} />
      <Rect x={0} y={290} width={200} height={lw} fill={c['court-line']} />
      <Rect x={100 - lw / 2} y={0} width={lw} height={150} fill={c['court-line']} />
      <Rect x={100 - lw / 2} y={290} width={lw} height={150} fill={c['court-line']} />
      <Line x1={-10} y1={220} x2={210} y2={220} stroke={c['court-net']} strokeWidth={3 * scale} />
      <Circle cx={-10} cy={220} r={1.25 * scale + 1} fill={c['court-net']} />
      <Circle cx={210} cy={220} r={1.25 * scale + 1} fill={c['court-net']} />
    </G>
  );
}

function Player({ x, y, c, label, team = 'a', ring = false, scale = 1 }: { x: number; y: number; c: Colors; label?: string; team?: 'a' | 'b'; ring?: boolean; scale?: number }) {
  return (
    <G>
      {ring ? <Circle cx={x} cy={y} r={13 * scale} fill="none" stroke={c.ball} strokeWidth={3 * scale} /> : null}
      <Circle cx={x} cy={y} r={8 * scale} fill={team === 'a' ? c['side-a'] : c['side-b']} stroke={c['court-line']} strokeWidth={1.2 * scale} />
      {label ? <Label x={x} y={y + 4 * scale} text={label} color={c['court-line']} size={10 * scale} bold /> : null}
    </G>
  );
}

function Ball({ x, y, c, r = 5 }: { x: number; y: number; c: Colors; r?: number }) {
  return (
    <G>
      <Circle cx={x + 1} cy={y + 2} r={r} fill={c['court-shadow']} />
      <Circle cx={x} cy={y} r={r} fill={c.ball} />
      <Circle cx={x - r / 3} cy={y - r / 4} r={r / 5} fill={c['ball-hole']} />
      <Circle cx={x + r / 3} cy={y + r / 4} r={r / 5} fill={c['ball-hole']} />
    </G>
  );
}

function Mark({ x, y, ok, c, size = 7 }: { x: number; y: number; ok: boolean; c: Colors; size?: number }) {
  return ok ? (
    <Path d={`M${x - size} ${y} l${size * 0.7} ${size * 0.7} l${size * 1.3} ${-size * 1.4}`} stroke={c.ball} strokeWidth={3} fill="none" />
  ) : (
    <Path d={`M${x - size} ${y - size} L${x + size} ${y + size} M${x + size} ${y - size} L${x - size} ${y + size}`} stroke={c.live} strokeWidth={3} />
  );
}

/** D1. The court and its dimensions, with the net from the side. */
export function DiagramCourt() {
  const { colors: c } = useTheme();
  const on = c['on-court'];
  const quiet = c['on-court-muted'];
  return (
    <View className="gap-4">
      <Figure testID="diagram-D1" alt={copy.d1.alt} viewBox="-70 -110 340 680">
        <Rect x={-70} y={-100} width={340} height={640} fill={c['court-deep']} />
        <Rect x={-68} y={-98} width={336} height={636} fill="none" stroke={c['court-line']} strokeDasharray="6 5" strokeWidth={1} />
        <Rect x={-50} y={-80} width={300} height={600} fill="none" stroke={c['court-line']} strokeDasharray="3 4" strokeWidth={1} opacity={0.7} />
        <Label x={100} y={-86} text={copy.d1.recommended} color={on} size={11} />
        <Label x={-44} y={512} text={copy.d1.minimum} color={quiet} size={11} anchor="start" />
        <Court c={c} />
        <Arrow x1={2} y1={-20} x2={198} y2={-20} color={on} both />
        <Label x={100} y={-26} text={copy.d1.width} color={on} size={12} bold />
        <Arrow x1={-30} y1={2} x2={-30} y2={438} color={on} both />
        <Label x={-36} y={220} text={copy.d1.length} color={on} size={12} bold rotate={-90} />
        <Arrow x1={225} y1={288} x2={225} y2={222} color={on} both />
        <Label x={238} y={258} text={copy.d1.kitchenDepth} color={on} size={11} rotate={-90} />
        <Arrow x1={225} y1={292} x2={225} y2={438} color={on} both />
        <Label x={238} y={366} text={copy.d1.serviceDepth} color={on} size={11} rotate={-90} />
        <Arrow x1={102} y1={460} x2={198} y2={460} color={on} both />
        <Label x={150} y={476} text={copy.d1.serviceWidth} color={on} size={11} />
        {/* Area labels: right and left from each half's own players' view. */}
        <Label x={100} y={186} text={copy.d1.kitchen} color={on} size={13} bold />
        <Label x={100} y={201} text={copy.d1.nonVolley} color={quiet} size={10} />
        <Label x={100} y={254} text={copy.d1.kitchen} color={on} size={13} bold />
        <Label x={100} y={269} text={copy.d1.nonVolley} color={quiet} size={10} />
        <Label x={150} y={360} text={copy.d1.right} color={on} size={13} bold />
        <Label x={150} y={375} text={copy.d1.serviceCourt} color={quiet} size={10} />
        <Label x={50} y={360} text={copy.d1.left} color={on} size={13} bold />
        <Label x={50} y={375} text={copy.d1.serviceCourt} color={quiet} size={10} />
        <Label x={50} y={70} text={copy.d1.right} color={on} size={13} bold />
        <Label x={50} y={85} text={copy.d1.serviceCourt} color={quiet} size={10} />
        <Label x={150} y={70} text={copy.d1.left} color={on} size={13} bold />
        <Label x={150} y={85} text={copy.d1.serviceCourt} color={quiet} size={10} />
        <Label x={100} y={432} text={copy.d1.baseline} color={quiet} size={10} />
        <Label x={8} y={410} text={copy.d1.sideline} color={quiet} size={10} anchor="start" rotate={-90} />
        <Label x={106} y={420} text={copy.d1.centreline} color={quiet} size={10} anchor="start" rotate={-90} />
        <Label x={-12} y={214} text={copy.d1.net} color={on} size={11} anchor="end" bold />
      </Figure>
      <Figure testID="diagram-D1-net" alt={copy.d1.netAlt} viewBox="-10 -24 260 96" maxWidth={420}>
        <Line x1={0} y1={60} x2={220} y2={60} stroke={c.muted} strokeWidth={1} />
        <Rect x={-1.5} y={28} width={3} height={32} fill={c['court-net']} />
        <Rect x={218.5} y={28} width={3} height={32} fill={c['court-net']} />
        <Path d="M0 30 L10 30 Q110 34.5 210 30 L220 30" stroke={c.text} strokeWidth={2} fill="none" />
        <Path d="M10 30 Q110 34.5 210 30 L210 60 L10 60 Z" fill={c.muted} opacity={0.15} />
        <Label x={10} y={-8} text={copy.d1.netSides} color={c.text} size={9} anchor="start" />
        <Arrow x1={10} y1={-4} x2={10} y2={27} color={c.muted} width={1} head={4} />
        <Label x={110} y={52} text={copy.d1.netMiddle} color={c.text} size={9} />
      </Figure>
    </View>
  );
}

/** D2. The kitchen: from above and from the side. */
export function DiagramKitchen() {
  const { colors: c } = useTheme();
  return (
    <View className="gap-3 md:flex-row">
      <View className="flex-1">
        <Text variant="overline" tone="muted" className="mb-1">
          {copy.d2.top}
        </Text>
        <Figure testID="diagram-D2" alt={copy.d2.alt} viewBox="-20 140 240 190">
          <Rect x={-20} y={140} width={240} height={190} fill={c['court-deep']} />
          <Court c={c} />
          <Rect x={0} y={289} width={200} height={3.4} fill={c.ball} />
          <Label x={100} y={327} text={copy.d2.line} color={c['on-court']} size={10} bold />
          <Player x={50} y={305} c={c} />
          <Ball x={50} y={292} c={c} r={4} />
          <Mark x={34} y={296} ok c={c} size={5} />
          <Player x={110} y={289} c={c} />
          <Mark x={124} y={300} ok={false} c={c} size={5} />
          <Player x={165} y={250} c={c} />
          <Circle cx={165} cy={236} r={5} fill="none" stroke={c['court-line']} strokeDasharray="2 2" />
          <Ball x={165} y={236} c={c} r={4} />
          <Mark x={182} y={262} ok c={c} size={5} />
          <Label x={8} y={240} text={`✓ ${copy.d2.ok}`} color={c['on-court']} size={9} anchor="start" />
          <Label x={8} y={252} text={`✕ ${copy.d2.toe}`} color={c['on-court']} size={9} anchor="start" />
          <Label x={8} y={264} text={`✓ ${copy.d2.bounced}`} color={c['on-court']} size={9} anchor="start" />
        </Figure>
      </View>
      <View className="flex-1">
        <Text variant="overline" tone="muted" className="mb-1">
          {copy.d2.side}
        </Text>
        <Figure testID="diagram-D2-side" alt={copy.d2.alt} viewBox="-10 0 310 150">
          <Line x1={-10} y1={120} x2={300} y2={120} stroke={c.text} strokeWidth={1.5} />
          <Rect x={0} y={116} width={70} height={4} fill={c['court-kit']} />
          <Rect x={-2} y={86} width={4} height={34} fill={c['court-net']} />
          <Circle cx={95} cy={76} r={8} fill={c['side-a']} />
          <Line x1={95} y1={84} x2={95} y2={120} stroke={c['side-a']} strokeWidth={4} />
          <Line x1={95} y1={90} x2={66} y2={64} stroke={c.text} strokeWidth={3} />
          <Ball x={60} y={60} c={c} r={4} />
          <Path d="M92 120 Q78 106 64 120" stroke={c.live} strokeWidth={2} strokeDasharray="4 3" fill="none" />
          <Mark x={64} y={134} ok={false} c={c} size={4} />
          <Label x={150} y={30} text={copy.d2.flat} color={c.text} size={9} anchor="start" />
          <Label x={150} y={142} text={copy.d2.momentum} color={c.live} size={9} anchor="start" />
        </Figure>
      </View>
    </View>
  );
}

/** D3. The serve diagonal, with the X it makes and the foot rule. */
export function DiagramServe() {
  const { colors: c } = useTheme();
  return (
    <Figure testID="diagram-D3" alt={copy.d3.alt} viewBox="-20 -20 240 500">
      <Rect x={-20} y={-20} width={240} height={500} fill={c['court-deep']} />
      <Court c={c} />
      <Rect x={0} y={0} width={100} height={148.3} fill={c.ball} opacity={0.35} />
      <Label x={50} y={110} text={copy.d3.target} color={c['on-court']} size={10} bold />
      <Rect x={0} y={146.6} width={100} height={3.4} fill={c.live} />
      <Label x={50} y={142} text={copy.d3.out} color={c['on-court']} size={9} />
      <Label x={4} y={14} text={copy.d3.in} color={c['on-court']} size={9} anchor="start" bold />
      <Rect x={100} y={440} width={100} height={30} fill="none" stroke={c['court-line']} strokeDasharray="4 3" />
      <Label x={150} y={478} text={copy.d3.from.split(':')[0] ?? ''} color={c['on-court']} size={9} />
      <G opacity={0.35}>
        <Path d="M50 440 Q100 260 150 75" stroke={c['court-line']} strokeWidth={1.5} strokeDasharray="5 4" fill="none" />
      </G>
      <Path d="M150 440 Q100 260 50 75" stroke={c.ball} strokeWidth={2} strokeDasharray="5 4" fill="none" />
      <Ball x={50} y={75} c={c} />
      <Player x={150} y={455} c={c} />
    </Figure>
  );
}

function MiniPanel({ children, caption, alt }: { children: ReactNode; caption: string; alt?: string }) {
  const { colors: c } = useTheme();
  return (
    <View className="w-[48%] md:w-[23%]">
      <Figure alt={alt ?? caption} viewBox="-10 -10 220 460" maxWidth={200}>
        <Rect x={-10} y={-10} width={220} height={460} fill={c['court-deep']} />
        <Court c={c} scale={2} />
        {children}
      </Figure>
      <Text variant="meta" className="mt-1 text-center">
        {caption}
      </Text>
    </View>
  );
}

/** D4. The two-bounce rule in four numbered panels (a sequence, not an animation). */
export function DiagramTwoBounce() {
  const { colors: c } = useTheme();
  const [s1, s2, s3, s4] = copy.d4.steps;
  const ring = (x: number, y: number) => <Circle cx={x} cy={y} r={9} fill="none" stroke={c.ball} strokeWidth={3} />;
  return (
    <View testID="diagram-D4" role="img" accessibilityLabel={copy.d4.alt} className="flex-row flex-wrap justify-between gap-y-3">
      <MiniPanel caption={s1}>
        <Path d="M150 440 Q100 260 50 90" stroke={c.ball} strokeWidth={4} strokeDasharray="10 8" fill="none" />
        {ring(50, 90)}
        <Player x={150} y={440} c={c} scale={2} />
      </MiniPanel>
      <MiniPanel caption={s2}>
        <Path d="M50 20 Q100 200 140 380" stroke={c.ball} strokeWidth={4} strokeDasharray="10 8" fill="none" />
        {ring(140, 380)}
        <Player x={50} y={20} c={c} team="b" scale={2} />
      </MiniPanel>
      <MiniPanel caption={s3}>
        <Path d="M140 400 Q100 260 60 140" stroke={c.ball} strokeWidth={4} strokeDasharray="10 8" fill="none" />
        <Player x={60} y={160} c={c} team="b" scale={2} />
        <Mark x={95} y={150} ok c={c} size={12} />
      </MiniPanel>
      <MiniPanel caption={s4}>
        <Path d="M50 20 Q90 160 120 290" stroke={c.ball} strokeWidth={4} strokeDasharray="10 8" fill="none" />
        <Player x={120} y={300} c={c} scale={2} />
        <Mark x={160} y={300} ok={false} c={c} size={14} />
      </MiniPanel>
    </View>
  );
}

function HalfPanel({ alt, chip, children }: { alt: string; chip: string; children: ReactNode }) {
  const { colors: c } = useTheme();
  return (
    <View className="flex-1">
      <Text variant="label-strong" className="mb-1 text-center">
        {chip}
      </Text>
      <Figure alt={alt} viewBox="-10 280 220 200" maxWidth={260}>
        <Rect x={-10} y={280} width={220} height={200} fill={c['court-deep']} />
        <Court c={c} />
        {children}
      </Figure>
    </View>
  );
}

/** D5. Where the server stands in singles. */
export function DiagramSingles() {
  const { colors: c } = useTheme();
  return (
    <View testID="diagram-D5" className="flex-row gap-3">
      <HalfPanel alt={copy.d5.alt} chip={copy.d5.even}>
        <Player x={150} y={455} c={c} ring />
        <Arrow x1={150} y1={445} x2={60} y2={290} color={c.ball} width={2} dashed />
      </HalfPanel>
      <HalfPanel alt={copy.d5.alt} chip={copy.d5.odd}>
        <Player x={50} y={455} c={c} ring />
        <Arrow x1={50} y1={445} x2={140} y2={290} color={c.ball} width={2} dashed />
      </HalfPanel>
    </View>
  );
}

type Spot = 'R' | 'L';
const near = (s: Spot) => (s === 'R' ? 150 : 50);
const far = (s: Spot) => (s === 'R' ? 50 : 150);
/** The worked example of the guide, panel by panel: Blue near (Asha S, Bina), Gold far (Chetan S, Dev). */
const sequence: { asha: Spot; chetan: Spot; from: 'A' | 'B' | 'C' | 'D'; to: 'A' | 'B' | 'C' | 'D'; call: string }[] = [
  { asha: 'R', chetan: 'R', from: 'A', to: 'C', call: '0–0–2' },
  { asha: 'L', chetan: 'R', from: 'A', to: 'D', call: '1–0–2' },
  { asha: 'L', chetan: 'R', from: 'C', to: 'B', call: '0–1–1' },
  { asha: 'L', chetan: 'L', from: 'C', to: 'A', call: '1–1–1' },
  { asha: 'L', chetan: 'L', from: 'D', to: 'B', call: '1–1–2' },
  { asha: 'L', chetan: 'R', from: 'D', to: 'A', call: '2–1–2' },
  { asha: 'L', chetan: 'R', from: 'B', to: 'C', call: '1–2–1' },
];
const other = (s: Spot): Spot => (s === 'R' ? 'L' : 'R');

/** D6. Doubles positions by score (part A) and the worked example as seven small courts (part B). */
export function DiagramDoubles() {
  const { colors: c } = useTheme();
  return (
    <View testID="diagram-D6" className="gap-4">
      <View className="flex-row gap-3">
        <HalfPanel alt={copy.d6.altA} chip={copy.d6.even}>
          <Player x={150} y={400} c={c} label="S" />
          <Player x={50} y={400} c={c} />
        </HalfPanel>
        <HalfPanel alt={copy.d6.altA} chip={copy.d6.odd}>
          <Player x={50} y={400} c={c} label="S" />
          <Player x={150} y={400} c={c} />
        </HalfPanel>
      </View>
      <Text variant="meta" tone="muted">
        {copy.d6.receiving}
      </Text>
      {/* The strip is wider than a phone: it takes keyboard focus so arrow keys can scroll it. */}
      <View role="img" accessibilityLabel={copy.d6.altB}>
        <ScrollView horizontal tabIndex={0} showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 pb-1">
          {sequence.map((p, i) => {
            const pos = { A: { x: near(p.asha), y: 400 }, B: { x: near(other(p.asha)), y: 400 }, C: { x: far(p.chetan), y: 40 }, D: { x: far(other(p.chetan)), y: 40 } };
            return (
              <View key={i} className="w-[96px] items-center">
                <Text variant="caption" tone="muted">
                  {copy.d6.panels[i]}
                </Text>
                <Figure alt={`${copy.d6.panels[i] ?? ''}: ${p.call}`} viewBox="-10 -10 220 460" maxWidth={96}>
                  <Rect x={-10} y={-10} width={220} height={460} fill={c['court-deep']} />
                  <Court c={c} scale={2.5} />
                  <Arrow x1={pos[p.from].x} y1={pos[p.from].y} x2={pos[p.to].x} y2={pos[p.to].y} color={c.ball} width={5} head={18} />
                  <Player x={pos.A.x} y={pos.A.y} c={c} label="A" ring={p.from === 'A'} scale={2.2} />
                  <Player x={pos.B.x} y={pos.B.y} c={c} label="B" ring={p.from === 'B'} scale={2.2} />
                  <Player x={pos.C.x} y={pos.C.y} c={c} label="C" team="b" ring={p.from === 'C'} scale={2.2} />
                  <Player x={pos.D.x} y={pos.D.y} c={c} label="D" team="b" ring={p.from === 'D'} scale={2.2} />
                </Figure>
                <Text variant="display-sm">{p.call}</Text>
              </View>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

/** D7. When players change ends: the score tracks, and a best-of-3 timeline. */
export function DiagramEnds() {
  const { colors: c } = useTheme();
  const tracks = [
    { to: 11, at: 6 },
    { to: 15, at: 8 },
    { to: 21, at: 11 },
  ];
  return (
    <View testID="diagram-D7" className="gap-3">
      <Figure alt={copy.d7.alt} viewBox="0 0 420 150" maxWidth={640}>
        {tracks.map((t, row) => {
          const y = 30 + row * 44;
          const step = 330 / t.to;
          return (
            <G key={t.to}>
              <Label x={0} y={y + 4} text={copy.d7.gameTo(t.to)} color={c.text} size={11} anchor="start" bold />
              <Line x1={80} y1={y} x2={80 + 330} y2={y} stroke={c.line} strokeWidth={1} />
              {Array.from({ length: t.to + 1 }, (_, n) => (
                <Circle key={n} cx={80 + n * step} cy={y} r={n === t.at ? 9 : 2.5} fill={n === t.at ? c.ball : c.muted} />
              ))}
              <Label x={80 + t.at * step} y={y + 4} text={String(t.at)} color={c['on-ball']} size={10} bold />
              <Label x={80 + t.at * step} y={y + 22} text={copy.d7.change} color={c.text} size={9} />
            </G>
          );
        })}
      </Figure>
      <Text variant="meta" tone="muted">
        {copy.d7.caption}
      </Text>
      <View className="flex-row flex-wrap items-center gap-2">
        {[1, 2, 3].map((g) => (
          <View key={g} className="flex-row items-center gap-2">
            <View className="rounded-box bg-sunken px-3 py-2">
              <Text variant="label-strong">{copy.d7.game(g)}</Text>
            </View>
            {g < 3 ? (
              <Text variant="caption" tone="muted">
                {`⇄ ${copy.d7.between}`}
              </Text>
            ) : (
              <Text variant="caption" tone="muted">{`⇄ ${copy.d7.change}: 6`}</Text>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

/** D8. Reading the score call. */
export function DiagramCall() {
  const { colors: c } = useTheme();
  const brace = (x1: number, x2: number, y: number) => <Path d={`M${x1} ${y} v6 H${x2} v-6`} stroke={c.muted} strokeWidth={2} fill="none" />;
  return (
    <View testID="diagram-D8" role="img" accessibilityLabel={copy.d8.alt} className="gap-2 md:flex-row md:gap-8">
      <View className="items-start">
        <Text variant="score">4–2–1</Text>
        <Svg width={240} height={44} viewBox="0 0 240 44" aria-hidden>
          {brace(4, 34, 2)}
          {brace(56, 86, 2)}
          {brace(108, 138, 2)}
          <Label x={2} y={24} text={copy.d8.serving} color={c.text} size={10} anchor="start" />
          <Label x={71} y={38} text={copy.d8.receiving} color={c.text} size={10} />
          <Label x={140} y={24} text={copy.d8.server} color={c.text} size={10} anchor="start" />
        </Svg>
      </View>
      <View className="items-start">
        <Text variant="score">7–4</Text>
        <Svg width={240} height={44} viewBox="0 0 240 44" aria-hidden>
          {brace(4, 34, 2)}
          {brace(56, 86, 2)}
          <Label x={2} y={24} text={copy.d8.serverScore} color={c.text} size={10} anchor="start" />
          <Label x={92} y={24} text={copy.d8.receiverScore} color={c.text} size={10} anchor="start" />
        </Svg>
        <Text variant="meta" tone="muted">
          {copy.d8.note}
        </Text>
      </View>
    </View>
  );
}

export const diagrams: Record<string, () => ReactNode> = {
  D1: DiagramCourt,
  D2: DiagramKitchen,
  D3: DiagramServe,
  D4: DiagramTwoBounce,
  D5: DiagramSingles,
  D6: DiagramDoubles,
  D7: DiagramEnds,
  D8: DiagramCall,
};
