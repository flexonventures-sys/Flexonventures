import { useState } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';

import { kit } from '@/copy/en';
import { breakpoints, hero as heroType, heroFontSize } from '@/theme';

import { Ball, BallTexture } from './art/Ball';
import { CourtPerspective } from './art/CourtPerspective';
import { Button } from './Button';
import { cx } from './cx';
import { PressScale } from './motion/PressScale';
import { LivePill } from './Tag';
import { Text } from './Text';

// Web sizes as CSS (no measuring, right in the static export); native computes the same numbers.
const web = {
  tex: 'right-[-34vw] top-[-30vw] h-[104vw] max-h-[980px] w-[104vw] max-w-[980px] lg:right-[-8vw] lg:top-[-16vw] lg:h-[56vw] lg:w-[56vw]',
  inner:
    'pb-[calc(max(170vw,660px)*0.184_+_18px)] md:pb-[calc(max(120vw,900px)*0.184_+_18px)] lg:pb-[calc(min(84vw,1180px)*0.184_-_44px)]',
  h1: 'text-[clamp(86px,27.6vw,212px)] lg:text-[clamp(132px,11.6vw,188px)] leading-[0.83]',
  ball: 'h-[calc(clamp(86px,27.6vw,212px)*0.8)] w-[calc(clamp(86px,27.6vw,212px)*0.8)] ml-[calc(clamp(86px,27.6vw,212px)*0.12)] lg:h-[calc(clamp(132px,11.6vw,188px)*0.8)] lg:w-[calc(clamp(132px,11.6vw,188px)*0.8)] lg:ml-[calc(clamp(132px,11.6vw,188px)*0.12)]',
};

function courtWidth(vw: number): number {
  if (vw >= breakpoints.lg) return Math.min(0.84 * vw, 1180);
  if (vw >= breakpoints.md) return Math.max(1.2 * vw, 900);
  return Math.max(1.7 * vw, 660);
}

export type HeroAction = { label: string; onPress: () => void };

export type HeroProps = {
  /** The headline in two lines; the ball sits after the second ("KOLKATA", "OPEN"). */
  lines: readonly [string, string];
  /** The headline as one phrase for assistive technology: "Kolkata Open 2026". */
  title: string;
  /** Line beside the Live pill: "Day 3 of 4, quarter-finals on 4 courts". */
  kicker: string;
  live?: boolean;
  body: string;
  primary: HeroAction;
  secondary?: HeroAction;
  /** A live match to open, shown as a static link at the court's right edge: "Court 1, live" (APPROVED weak spot 1). */
  liveLink?: HeroAction;
  testID?: string;
};

/**
 * The big blue hero: condensed headline with the holed ball, Live pill and day
 * line, two pills, and the perspective court at its foot. Only the brand ball is
 * drawn; when a match is live, a static link to it sits at the court's right
 * edge. Static by design (D-19): no brand moment, no rally animation; the Live
 * pill's dot is the only thing that moves.
 */
export function Hero({ lines, title, kicker, live = true, body, primary, secondary, liveLink, testID }: HeroProps) {
  const { width: vw } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const fontSize = heroFontSize(vw);
  const nativeH1 = isWeb ? undefined : { fontSize, lineHeight: Math.round(fontSize * heroType.lineHeight) };
  const ballSize = Math.round(fontSize * 0.8);
  const nativeBall = isWeb ? undefined : { width: ballSize, height: ballSize, marginLeft: fontSize * 0.12 };
  const cw = courtWidth(vw);
  const nativeTex = isWeb
    ? undefined
    : vw >= breakpoints.lg
      ? { right: -0.08 * vw, top: -0.16 * vw, width: 0.56 * vw, height: 0.56 * vw }
      : { right: -0.34 * vw, top: -0.3 * vw, width: Math.min(1.04 * vw, 980), height: Math.min(1.04 * vw, 980) };
  const nativeInner = isWeb ? undefined : { paddingBottom: vw >= breakpoints.lg ? cw * 0.184 - 44 : cw * 0.184 + 18 };

  return (
    <View testID={testID} className="relative overflow-hidden bg-court-deep">
      <View aria-hidden pointerEvents="none" className={cx('absolute', isWeb ? web.tex : undefined)} style={nativeTex}>
        <BallTexture />
      </View>
      <CourtPerspective fit="hero" ball={null} />
      {liveLink ? (
        <View className="absolute bottom-2 right-4 z-10 md:right-6 lg:bottom-4 lg:right-8">
          <PressScale
            role="link"
            accessibilityLabel={liveLink.label}
            onPress={liveLink.onPress}
            testID={testID ? `${testID}-live-link` : undefined}
            className="min-h-[44px] flex-row items-center gap-2 rounded-pill bg-court-deep px-3.5"
          >
            <View aria-hidden className="h-2 w-2 rounded-full bg-live-fill" />
            <Text variant="label-strong" tone="on-court" className="text-[14px] underline">
              {liveLink.label}
            </Text>
          </PressScale>
        </View>
      ) : null}

      <View className={cx('w-full max-w-content self-center px-4 pt-5 md:px-6 md:pt-9 lg:px-8 lg:pt-10', isWeb ? web.inner : undefined)} style={nativeInner}>
        <View className="flex-row flex-wrap items-center gap-2.5">
          {live ? <LivePill /> : null}
          <Text variant="label-strong" tone="on-court-muted" className="text-[13.5px]">
            {kicker}
          </Text>
        </View>

        <View accessible role="heading" aria-level={1} accessibilityLabel={title} className="mb-3.5 mt-3">
          <Text aria-hidden variant="hero" tone="on-court" className={isWeb ? web.h1 : undefined} style={nativeH1}>
            {lines[0]}
          </Text>
          <View aria-hidden className="flex-row items-center">
            <Text variant="hero" tone="on-court" className={isWeb ? web.h1 : undefined} style={nativeH1}>
              {lines[1]}
            </Text>
            <View className={cx('relative', isWeb ? web.ball : undefined)} style={nativeBall}>
              <HeroBall fallback={ballSize} />
            </View>
          </View>
        </View>

        <Text variant="body-lg" tone="on-court-muted" className="max-w-[33ch] leading-[24px] md:text-[17px] md:leading-[26px] lg:max-w-[40ch]">
          {body}
        </Text>
        <View className="mt-[18px] flex-row flex-wrap gap-2.5">
          <Button label={primary.label} onPress={primary.onPress} variant="on-blue" />
          {secondary ? <Button label={secondary.label} onPress={secondary.onPress} variant="outline-light" /> : null}
        </View>
      </View>
    </View>
  );
}

/** The headline ball fills its box; the box is sized by the headline (CSS on web). */
function HeroBall({ fallback }: { fallback: number }) {
  const [size, setSize] = useState(Platform.OS === 'web' ? 0 : fallback);
  return (
    <View className="h-full w-full" onLayout={(e) => setSize(Math.round(e.nativeEvent.layout.width))}>
      {size > 0 ? <Ball size={size} accessibilityLabel={kit.hero.ball} /> : null}
    </View>
  );
}
