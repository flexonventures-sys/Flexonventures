import { View } from 'react-native';

import { kit } from '@/copy/en';
import { kitStyle } from '@/theme';

import { Icon, type IconName } from './art/Icon';
import { cx } from './cx';
import { Pulse } from './motion/Pulse';
import { Text } from './Text';

export type TagTone = 'default' | 'open' | 'ok' | 'white' | 'line' | 'live' | 'dark' | 'danger';

const tagBox: Record<TagTone, string> = {
  default: 'bg-chip-bg',
  open: 'bg-ball',
  ok: 'bg-ok-fill',
  white: 'bg-paper',
  line: 'border border-outline',
  live: 'bg-live-pill',
  dark: 'bg-court-net',
  danger: 'bg-live-fill',
};

const tagText: Record<TagTone, string> = {
  default: 'text-chip-fg',
  open: 'text-on-ball',
  ok: 'text-on-ok',
  white: 'text-ink',
  line: 'text-muted',
  live: 'text-on-live-pill',
  dark: 'text-paper',
  danger: 'text-on-live',
};

const tagSizes = {
  md: { box: 'h-6 gap-1.5 px-2.5', wrapBox: 'min-h-6 gap-1.5 px-2.5 py-1', text: 'text-2xs leading-[14px]', icon: 14 },
  lg: { box: 'h-9 gap-2 px-4', wrapBox: 'min-h-9 gap-2 px-4 py-2', text: 'text-lg leading-[18px]', icon: 18 },
} as const;

export type TagProps = {
  label: string;
  tone?: TagTone;
  icon?: IconName;
  /** A soft shadow, for tags that sit on court art. */
  raised?: boolean;
  size?: keyof typeof tagSizes;
  /** Let a long label wrap inside the pill instead of truncating. */
  wrap?: boolean;
  testID?: string;
};

/** A small status pill: "Entries open", "League", "Submitted", "Free". */
export function Tag({ label, tone = 'default', icon, raised = false, size = 'md', wrap = false, testID }: TagProps) {
  const iconTone = tone === 'open' || tone === 'white' ? 'on-ball' : tone === 'ok' ? 'on-ok' : 'text';
  const step = tagSizes[size];
  return (
    <View
      testID={testID}
      className={cx('flex-row items-center self-start rounded-pill', wrap ? cx('max-w-full', step.wrapBox) : step.box, tagBox[tone])}
      style={raised ? { boxShadow: '0 1px 3px rgba(0,0,0,0.28)' } : undefined}
    >
      {tone === 'live' ? <Pulse className="bg-live-pill-dot" /> : null}
      {icon ? <Icon name={icon} size={step.icon} tone={iconTone} strokeWidth={3} /> : null}
      <Text
        variant="meta-strong"
        tone="inherit"
        numberOfLines={wrap ? undefined : 1}
        className={cx(wrap && 'min-w-0 shrink', step.text, tagText[tone])}
      >
        {label}
      </Text>
    </View>
  );
}

export type LivePillProps = { label?: string; raised?: boolean; testID?: string };

/** The Live pill with its pulsing dot. */
export function LivePill({ label = kit.status.live, raised, testID }: LivePillProps) {
  return <Tag label={label} tone="live" raised={raised} testID={testID} />;
}

export type LiveStatusProps = {
  label?: string;
  /** On the dark slab the live ink is lighter. */
  onSlab?: boolean;
  /** `lg` for a page or band head. */
  size?: 'md' | 'lg';
  testID?: string;
};

/**
 * Live with a pulsing dot, for card heads and lists: words in the live ink, or a filled pill when the style shows
 * live on the page as a pill. A large one on the slab is a white pill.
 */
export function LiveStatus({ label = kit.status.live, onSlab = false, size = 'md', testID }: LiveStatusProps) {
  const large = size === 'lg';
  if (large && onSlab) {
    return (
      <View testID={testID} className={cx('flex-row items-center self-start rounded-pill bg-paper', tagSizes.lg.box)}>
        <Pulse className="bg-live-pill" />
        <Text variant="meta-strong" tone="inherit" numberOfLines={1} className={cx(tagSizes.lg.text, 'text-ink')}>
          {label}
        </Text>
      </View>
    );
  }
  if (!onSlab && kitStyle.liveOnPage === 'pill') {
    return (
      <View testID={testID} className={cx('flex-row items-center self-start rounded-pill bg-live-pill', tagSizes[size].box)}>
        <Pulse className="bg-live-pill-dot" />
        <Text
          variant="meta-strong"
          tone="inherit"
          className={cx(large ? tagSizes.lg.text : 'text-xs leading-[14px]', 'text-on-live-pill')}
        >
          {label}
        </Text>
      </View>
    );
  }
  return (
    <View testID={testID} className={cx('flex-row items-center', large ? 'gap-2' : 'gap-1.5')}>
      <Pulse className={onSlab ? 'bg-live-ink-slab' : 'bg-live-dot'} />
      <Text
        variant="meta-strong"
        tone="inherit"
        className={cx(large ? 'text-lg' : 'text-xs', onSlab ? 'text-live-ink-slab' : 'text-live-ink')}
      >
        {label}
      </Text>
    </View>
  );
}

export type BadgeProps = {
  count: number;
  /** Spoken meaning: "2 unread". The visible number is hidden from screen readers. */
  accessibilityLabel?: string;
  size?: 'sm' | 'md';
  /** On the slab next to the logo mark the badge is lime. */
  onSlab?: boolean;
  testID?: string;
};

/** The count badge on the bell and on tabs. Shows 99+ above 99. Hidden at 0. */
export function Badge({ count, accessibilityLabel, size = 'sm', onSlab = false, testID }: BadgeProps) {
  const lime = onSlab && kitStyle.mark === 'logo';
  if (count <= 0) return null;
  const text = count > 99 ? '99+' : String(count);
  return (
    <View
      testID={testID}
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      aria-hidden={!accessibilityLabel}
      className={cx(
        'items-center justify-center rounded-pill',
        lime ? 'bg-ball' : 'bg-badge-bg',
        size === 'sm' ? 'h-[17px] min-w-[17px] px-1' : 'h-[26px] min-w-[26px] px-2',
      )}
    >
      <Text
        variant="caption"
        tone="inherit"
        numeric
        className={cx(
          'font-sans-bold',
          lime ? 'text-on-ball' : 'text-badge-fg',
          size === 'sm' ? 'text-2xs leading-[17px]' : 'text-sm leading-[26px]',
        )}
      >
        {text}
      </Text>
    </View>
  );
}
