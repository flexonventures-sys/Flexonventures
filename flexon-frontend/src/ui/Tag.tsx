import { View } from 'react-native';

import { kit } from '@/copy/en';

import { Icon, type IconName } from './art/Icon';
import { cx } from './cx';
import { Pulse } from './motion/Pulse';
import { Text } from './Text';

export type TagTone = 'default' | 'open' | 'ok' | 'white' | 'line' | 'live' | 'dark';

const tagBox: Record<TagTone, string> = {
  default: 'bg-surface',
  open: 'bg-ball',
  ok: 'bg-ok-fill',
  white: 'bg-paper',
  line: 'border border-outline',
  live: 'bg-live-fill',
  dark: 'bg-court-net',
};

const tagText: Record<TagTone, string> = {
  default: 'text-text',
  open: 'text-on-ball',
  ok: 'text-on-ok',
  white: 'text-ink',
  line: 'text-muted',
  live: 'text-on-live',
  dark: 'text-paper',
};

export type TagProps = {
  label: string;
  tone?: TagTone;
  icon?: IconName;
  /** A soft shadow, for tags that sit on court art. */
  raised?: boolean;
  testID?: string;
};

/** A small status pill: "Entries open", "League", "Submitted", "Free". */
export function Tag({ label, tone = 'default', icon, raised = false, testID }: TagProps) {
  const iconTone = tone === 'open' || tone === 'white' ? 'on-ball' : tone === 'ok' ? 'on-ok' : 'text';
  return (
    <View
      testID={testID}
      className={cx('h-6 flex-row items-center gap-1.5 self-start rounded-pill px-2.5', tagBox[tone])}
      style={raised ? { boxShadow: '0 1px 3px rgba(0,0,0,0.28)' } : undefined}
    >
      {tone === 'live' ? <Pulse className="bg-on-live" /> : null}
      {icon ? <Icon name={icon} size={14} tone={iconTone} strokeWidth={3} /> : null}
      <Text variant="meta-strong" tone="inherit" numberOfLines={1} className={cx('text-[12px] leading-[14px]', tagText[tone])}>
        {label}
      </Text>
    </View>
  );
}

export type LivePillProps = { label?: string; raised?: boolean; testID?: string };

/** The red Live pill with its pulsing dot. */
export function LivePill({ label = kit.status.live, raised, testID }: LivePillProps) {
  return <Tag label={label} tone="live" raised={raised} testID={testID} />;
}

export type LiveStatusProps = {
  label?: string;
  /** On the dark slab the red is lighter. */
  onSlab?: boolean;
  testID?: string;
};

/** Live as words with a pulsing dot, for card heads and lists. */
export function LiveStatus({ label = kit.status.live, onSlab = false, testID }: LiveStatusProps) {
  return (
    <View testID={testID} className="flex-row items-center gap-1.5">
      <Pulse className={onSlab ? 'bg-live-slab' : 'bg-live'} />
      <Text variant="meta-strong" tone={onSlab ? 'live-slab' : 'live'} className="text-[12.5px]">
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
  testID?: string;
};

/** The red count badge on the bell and on tabs. Shows 99+ above 99. Hidden at 0. */
export function Badge({ count, accessibilityLabel, size = 'sm', testID }: BadgeProps) {
  if (count <= 0) return null;
  const text = count > 99 ? '99+' : String(count);
  return (
    <View
      testID={testID}
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      aria-hidden={!accessibilityLabel}
      className={cx(
        'items-center justify-center rounded-pill bg-live-fill',
        size === 'sm' ? 'h-[17px] min-w-[17px] px-1' : 'h-[26px] min-w-[26px] px-[7px]',
      )}
    >
      <Text
        variant="caption"
        tone="on-live"
        numeric
        className={cx('font-sans-bold', size === 'sm' ? 'text-[10.5px] leading-[17px]' : 'text-[13px] leading-[26px]')}
      >
        {text}
      </Text>
    </View>
  );
}
