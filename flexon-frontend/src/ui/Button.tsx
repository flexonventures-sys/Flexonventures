import { ActivityIndicator, View } from 'react-native';

import { kit } from '@/copy/en';
import { motion, staticColors, useTheme, type SemanticColorName } from '@/theme';

import { Icon, type IconName } from './art/Icon';
import { cx } from './cx';
import { PressScale } from './motion/PressScale';
import { Text } from './Text';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'on-blue'
  | 'outline-light'
  | 'yellow'
  | 'danger'
  | 'slab';

export type ButtonSize = 'sm' | 'md' | 'lg';

const box: Record<ButtonVariant, string> = {
  primary: 'bg-text',
  secondary: 'bg-surface',
  outline: 'border-control border-text',
  ghost: '',
  'on-blue': 'bg-paper',
  'outline-light': 'border-control border-paper',
  yellow: 'bg-ball',
  danger: 'bg-live-fill',
  slab: 'bg-slab-2',
};

const ink: Record<ButtonVariant, { text: string; icon: SemanticColorName }> = {
  primary: { text: 'text-bg', icon: 'bg' },
  secondary: { text: 'text-text', icon: 'text' },
  outline: { text: 'text-text', icon: 'text' },
  ghost: { text: 'text-text', icon: 'text' },
  'on-blue': { text: 'text-ink', icon: 'on-ball' },
  'outline-light': { text: 'text-paper', icon: 'on-slab' },
  yellow: { text: 'text-on-ball', icon: 'on-ball' },
  danger: { text: 'text-on-live', icon: 'on-live' },
  slab: { text: 'text-on-slab', icon: 'on-slab' },
};

const sizes: Record<ButtonSize, { box: string; text: string; icon: number }> = {
  sm: { box: 'min-h-[44px] px-4 gap-2', text: 'text-[14px] leading-[16px]', icon: 18 },
  md: { box: 'min-h-[48px] px-[22px] gap-2', text: 'text-md leading-[17px]', icon: 18 },
  lg: { box: 'min-h-[56px] px-6 gap-2.5', text: 'text-lg leading-[18px]', icon: 20 },
};

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  /** Selected state of a toggle button (slab variant turns white, as Following does). */
  selected?: boolean;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  /** Where a button that is not full width sits on the cross axis of its row: `start` (default) or `center` (the top bar). */
  align?: 'start' | 'center';
  /** Spoken label when it differs from the visible one. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  className?: string;
  testID?: string;
};

/** The pill button. Every action in the web app is one of these or a link. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  selected,
  disabled = false,
  loading = false,
  fullWidth = false,
  align = 'start',
  accessibilityLabel,
  accessibilityHint,
  className,
  testID,
}: ButtonProps) {
  const { colors } = useTheme();
  const on = variant === 'slab' && selected;
  const tone = on ? { text: 'text-ink', icon: 'on-ball' as SemanticColorName } : ink[variant];
  const inactive = disabled || loading;
  return (
    <PressScale
      testID={testID}
      role="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      aria-disabled={inactive}
      aria-busy={loading}
      aria-pressed={selected}
      disabled={inactive}
      onPress={onPress}
      scaleTo={motion.pressScale}
      className={cx(
        'flex-row items-center justify-center rounded-pill',
        sizes[size].box,
        on ? 'bg-paper' : box[variant],
        fullWidth ? 'w-full' : align === 'center' ? 'self-center' : 'self-start',
        disabled ? 'opacity-[0.38]' : undefined,
        className,
      )}
    >
      {loading ? (
        <ActivityIndicator size="small" color={on ? staticColors.ink : colors[tone.icon]} accessibilityLabel={kit.button.loading} />
      ) : icon ? (
        <Icon name={icon} size={sizes[size].icon} tone={tone.icon} />
      ) : null}
      <View className="min-w-0 flex-shrink">
        <Text variant="label" tone="inherit" numberOfLines={1} className={cx('font-sans-semibold', sizes[size].text, tone.text)}>
          {label}
        </Text>
      </View>
    </PressScale>
  );
}

export type TextLinkProps = {
  label: string;
  onPress?: () => void;
  tone?: 'default' | 'on-slab' | 'on-court';
  accessibilityLabel?: string;
  testID?: string;
};

/** The underlined section link ("All matches", "See all"). */
export function TextLink({ label, onPress, tone = 'default', accessibilityLabel, testID }: TextLinkProps) {
  return (
    <PressScale
      testID={testID}
      role="link"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      className="min-h-[44px] justify-center"
    >
      <Text variant="label" tone={tone} className="font-sans-semibold text-[14px] underline">
        {label}
      </Text>
    </PressScale>
  );
}
