import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { kit } from '@/copy/en';
import { kitStyle, motion, staticColors, useTheme, type SemanticColorName } from '@/theme';

import { Icon, type IconName } from './art/Icon';
import { cx } from './cx';
import { PressScale } from './motion/PressScale';
import { Text } from './Text';
import { WithInfo } from './Info';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'on-blue'
  | 'outline-light'
  | 'yellow'
  | 'danger'
  | 'slab'
  /** The lead action on the slab: lime in a style whose slab actions are lime, else the slab fill. */
  | 'slab-lead'
  /** A secondary action on the slab: a light outline in a style whose slab actions are lime, else the slab fill. */
  | 'slab-line';

type Look = Exclude<ButtonVariant, 'slab-lead' | 'slab-line'>;

/** The look a variant draws with in the active style. */
function lookOf(variant: ButtonVariant): Look {
  if (variant === 'slab-lead') return kitStyle.slabActions === 'lime' ? 'yellow' : 'slab';
  if (variant === 'slab-line') return kitStyle.slabActions === 'lime' ? 'outline-light' : 'slab';
  return variant;
}

export type ButtonSize = 'sm' | 'md' | 'lg';

const box: Record<Look, string> = {
  primary: 'bg-primary',
  secondary: 'border-control border-outline bg-surface',
  outline: 'border-control border-primary',
  ghost: '',
  'on-blue': 'bg-paper',
  'outline-light': 'border-control border-paper',
  yellow: 'bg-ball',
  danger: 'bg-live-fill',
  slab: 'bg-slab-2',
};

const ink: Record<Look, { text: string; icon: SemanticColorName }> = {
  primary: { text: 'text-on-primary', icon: 'on-primary' },
  secondary: { text: 'text-text', icon: 'text' },
  outline: { text: 'text-primary', icon: 'primary' },
  ghost: { text: 'text-text', icon: 'text' },
  'on-blue': { text: 'text-ink', icon: 'on-ball' },
  'outline-light': { text: 'text-paper', icon: 'on-slab' },
  yellow: { text: 'text-on-ball', icon: 'on-ball' },
  danger: { text: 'text-on-live', icon: 'on-live' },
  slab: { text: 'text-on-slab', icon: 'on-slab' },
};

const sizes: Record<ButtonSize, { box: string; text: string; icon: number }> = {
  sm: { box: 'min-h-[44px] px-4 py-2 gap-2', text: 'text-sm leading-[16px]', icon: 18 },
  md: { box: 'min-h-[48px] px-6 py-2 gap-2', text: 'text-md leading-[17px]', icon: 18 },
  lg: { box: 'min-h-[56px] px-6 py-2 gap-3', text: 'text-lg leading-[18px]', icon: 20 },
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
/** A button, with its (i) beside it when the view has help for its `testID`. */
export function Button(props: ButtonProps) {
  return (
    <WithInfo id={props.testID} title={props.label} grow={props.fullWidth}>
      <ButtonBody {...props} />
    </WithInfo>
  );
}

function ButtonBody({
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
  const look = lookOf(variant);
  const on = (look === 'slab' || variant === 'slab-lead') && selected;
  const tone = on ? { text: 'text-ink', icon: 'on-ball' as SemanticColorName } : ink[look];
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
      disabled={disabled || undefined}
      onPress={inactive ? undefined : onPress}
      scaleTo={inactive ? 1 : motion.pressScale}
      className={cx(
        'max-w-full shrink flex-row items-center justify-center rounded-pill',
        sizes[size].box,
        on ? 'bg-paper' : box[look],
        fullWidth ? 'w-full' : align === 'center' ? 'self-center' : 'self-start',
        disabled ? 'opacity-[0.38]' : undefined,
        loading ? 'cursor-default' : undefined,
        className,
      )}
    >
      {icon ? (
        <Icon name={icon} size={sizes[size].icon} tone={tone.icon} className={loading ? 'opacity-0' : undefined} />
      ) : null}
      <View className={cx('min-w-0 flex-shrink', loading ? 'opacity-0' : undefined)}>
        <Text variant="label" tone="inherit" className={cx('text-center font-sans-semibold', sizes[size].text, tone.text)}>
          {label}
        </Text>
      </View>
      {loading ? <Spinner color={on ? staticColors.ink : colors[tone.icon]} /> : null}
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
      className="min-h-[44px] min-w-touch justify-center"
    >
      <Text variant="label" tone={tone} className="font-sans-semibold underline">
        {label}
      </Text>
    </PressScale>
  );
}

/**
 * The busy spinner over a loading button: the label stays (hidden) so the button keeps its size. The button stays
 * focusable while busy (so focus is not lost), and reads as unavailable until it is done.
 */
function Spinner({ color }: { color: string }) {
  const [node, setNode] = useState<unknown>(null);
  useEffect(() => {
    const button = typeof HTMLElement !== 'undefined' && node instanceof HTMLElement ? node.parentElement : null;
    if (!button) return;
    button.setAttribute('aria-disabled', 'true');
    return () => {
      if (!button.hasAttribute('disabled')) button.removeAttribute('aria-disabled');
    };
  }, [node]);
  return (
    <View ref={setNode} className="absolute inset-0 items-center justify-center">
      <ActivityIndicator size="small" color={color} accessibilityLabel={kit.button.loading} />
    </View>
  );
}
