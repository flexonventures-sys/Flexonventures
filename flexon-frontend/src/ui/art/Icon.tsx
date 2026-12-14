import { Platform, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme, type SemanticColorName } from '@/theme';

import { cx } from '../cx';

/** Line icons from the approved demo (24 grid, 2 px stroke, round joins). */
const icons = {
  home: <Path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" />,
  back: <Path d="m15 5-7 7 7 7" />,
  chev: <Path d="m9 5 7 7-7 7" />,
  down: <Path d="m5 9 7 7 7-7" />,
  bell: (
    <>
      <Path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z" />
      <Path d="M10 20a2 2 0 0 0 4 0" />
    </>
  ),
  play: <Path d="M7 4.5v15l13-7.5z" />,
  cup: <Path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8" />,
  grid: (
    <>
      <Rect x="3" y="5" width="18" height="14" />
      <Path d="M12 5v14M3 12h18" />
    </>
  ),
  user: (
    <>
      <Circle cx="12" cy="8" r="4" />
      <Path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  users: (
    <>
      <Circle cx="9" cy="8" r="3.5" />
      <Path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <Circle cx="17" cy="9" r="2.5" />
      <Path d="M16 14a5 5 0 0 1 5.5 5" />
    </>
  ),
  cal: (
    <>
      <Rect x="3" y="5" width="18" height="16" />
      <Path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  today: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 7v5l3 2" />
    </>
  ),
  money: (
    <>
      <Rect x="2.5" y="6" width="19" height="12" />
      <Circle cx="12" cy="12" r="2.5" />
    </>
  ),
  gear: (
    <>
      <Circle cx="12" cy="12" r="3" />
      <Path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
    </>
  ),
  info: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 11v6M12 7.5v.5" />
    </>
  ),
  tick: <Path d="m5 12 5 5 9-10" />,
  undo: (
    <>
      <Path d="M9 14 4 9l5-5" />
      <Path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </>
  ),
  time: (
    <>
      <Circle cx="12" cy="13" r="8" />
      <Path d="M12 9v4l2 2M9 2h6" />
    </>
  ),
  whistle: (
    <>
      <Circle cx="9" cy="14" r="5" />
      <Path d="M13 11h8v4h-5M9 9V5" />
    </>
  ),
  wifi: <Path d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0M12 19v.1" />,
  nowifi: <Path d="M2 8.5a15 15 0 0 1 4.5-3M10.5 4.6A15 15 0 0 1 22 8.5M5.5 12a10 10 0 0 1 4-2.3M9 15.5a5 5 0 0 1 6 0M12 19v.1M3 3l18 18" />,
  x: <Path d="M6 6l12 12M18 6 6 18" />,
  lock: (
    <>
      <Rect x="5" y="10.5" width="14" height="10" />
      <Path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  warn: <Path d="M12 4 21.5 20h-19zM12 10v4.5M12 17.3v.2" />,
  arrow: <Path d="M5 12h14M13 6l6 6-6 6" />,
  list: <Path d="M9 7h11M9 12h11M9 17h11M4 7h.1M4 12h.1M4 17h.1" />,
  plus: <Path d="M12 5v14M5 12h14" />,
  search: (
    <>
      <Circle cx="11" cy="11" r="7" />
      <Path d="m20 20-4-4" />
    </>
  ),
  pause: <Path d="M8 5v14M16 5v14" />,
  /** Production: IV-AI. */
  spark: <Path d="M12 3v4M12 17v4M3 12h4M17 12h4M12 8.5l1.2 2.3 2.3 1.2-2.3 1.2L12 15.5l-1.2-2.3L8.5 12l2.3-1.2zM5.6 5.6l2 2M16.4 16.4l2 2M18.4 5.6l-2 2M7.6 16.4l-2 2" />,
  link: <Path d="M10.5 13.5a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1M13.5 10.5a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1" />,
  download: <Path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />,
  history: <Path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v3.5h3.5M12 8v4.5l3 2" />,
  layers: <Path d="M12 3 21 8l-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5" />,
  floodlight: (
    <>
      <Rect x="7" y="3" width="10" height="5" />
      <Path d="M12 8v13M8 21h8M8.5 11 5.5 15M15.5 11l3 4M12 11v.1" />
    </>
  ),
  building: <Path d="M4 21V5l8-2v18M12 7h8v14M2 21h20M7 8h2M7 12h2M7 16h2M15 11h2M15 15h2" />,
  /** The businesses' line icons, each with its filled accent dot. */
  builds: (
    <>
      <Path d="M5 21.5V7.5M2.8 7.5h4.4M11.6 10.5h8.3a1.6 1.6 0 0 1 1.6 1.6v7.8a1.6 1.6 0 0 1-1.6 1.6h-8.3a1.6 1.6 0 0 1-1.6-1.6v-7.8a1.6 1.6 0 0 1 1.6-1.6zM10 16h11.5M15.75 10.5v11" />
      <Circle cx="5" cy="4.2" r="2.3" fill="currentColor" stroke="none" />
    </>
  ),
  events: (
    <>
      <Path d="M6.5 4.5h10v5a5 5 0 0 1-10 0zM6.5 6.5H4v.8a3.3 3.3 0 0 0 3.2 3.3M16.5 6.5H19v.8a3.3 3.3 0 0 1-3.2 3.3M11.5 14.5v3.5M7.8 21h7.4" />
      <Circle cx="20.6" cy="16.8" r="2.4" fill="currentColor" stroke="none" />
    </>
  ),
  venues: (
    <>
      <Path d="M12 22s-7.2-6.5-7.2-12.2a7.2 7.2 0 0 1 14.4 0C19.2 15.5 12 22 12 22z" />
      <Circle cx="12" cy="9.8" r="2.7" fill="currentColor" stroke="none" />
    </>
  ),
} as const;

export type IconName = keyof typeof icons;

export const iconNames = Object.keys(icons) as IconName[];


export type IconProps = {
  name: IconName;
  /** Size in px (20 by default). */
  size?: number;
  /** Semantic colour; omit to inherit the text colour around it on web (`text-*` on a parent). */
  tone?: SemanticColorName;
  /** Filled glyph (play) rather than a line. */
  filled?: boolean;
  strokeWidth?: number;
  className?: string;
};

/**
 * One icon from the demo's set. Decorative: the control around it carries the
 * label. Colour comes from a token: a class on web (so it flips with the theme
 * before hydration) and the hex value on native.
 */
export function Icon({ name, size = 20, tone = 'text', filled = false, strokeWidth = 2, className }: IconProps) {
  const { colors } = useTheme();
  const web = Platform.OS === 'web';
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      className={cx(`text-${tone}`, className)}
      style={{ width: size, height: size }}
    >
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        color={web ? undefined : colors[tone]}
        fill={filled ? 'currentColor' : 'none'}
        stroke={filled ? 'none' : 'currentColor'}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {icons[name]}
      </Svg>
    </View>
  );
}
