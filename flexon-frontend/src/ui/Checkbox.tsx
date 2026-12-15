import { Pressable, View } from 'react-native';

import { motion, useReducedMotion } from '@/theme';

import { Icon } from './art/Icon';
import { cx } from './cx';
import { AnimatedView } from './motion/animated';
import { cssEasing } from './motion/easing';
import { Text } from './Text';
import { WithInfo } from './Info';

export type CheckboxProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  detail?: string;
  disabled?: boolean;
  error?: string;
  /** Box only, for row selection: the label is spoken, not shown. */
  hideLabel?: boolean;
  testID?: string;
};

/** A square checkbox with its label; the whole row is the 44 px target. */
export function Checkbox(props: CheckboxProps) {
  return (
    <WithInfo id={props.testID} title={props.label} grow={!props.hideLabel}>
      <CheckboxBody {...props} />
    </WithInfo>
  );
}

function CheckboxBody({ label, checked, onChange, detail, disabled = false, error, hideLabel = false, testID }: CheckboxProps) {
  return (
    <View className="gap-1">
      <Pressable
        testID={testID}
        role="checkbox"
        aria-checked={checked}
        aria-disabled={disabled}
        aria-invalid={Boolean(error)}
        accessibilityLabel={detail ? `${label}, ${detail}` : label}
        disabled={disabled}
        onPress={() => onChange(!checked)}
        className={cx('min-h-[44px] flex-row items-center gap-3', hideLabel && 'min-w-[44px] justify-center', disabled && 'opacity-50')}
      >
        <View
          className={cx(
            'h-6 w-6 items-center justify-center rounded-box border-control',
            checked ? 'border-primary bg-primary' : error ? 'border-live' : 'border-outline',
          )}
        >
          {checked ? <Icon name="tick" size={16} tone="on-primary" strokeWidth={3} /> : null}
        </View>
        {hideLabel ? null : (
          <View className="min-w-0 flex-1">
            <Text variant="body">{label}</Text>
            {detail ? (
              <Text variant="meta" tone="muted">
                {detail}
              </Text>
            ) : null}
          </View>
        )}
      </Pressable>
      {error ? (
        <Text role="alert" variant="label" tone="live">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export type SwitchProps = {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  detail?: string;
  disabled?: boolean;
  testID?: string;
};

/** An on/off pill switch; the knob slides (170 ms) and the track turns court blue. */
export function Switch(props: SwitchProps) {
  return (
    <WithInfo id={props.testID} title={props.label} grow>
      <SwitchBody {...props} />
    </WithInfo>
  );
}

function SwitchBody({ label, value, onChange, detail, disabled = false, testID }: SwitchProps) {
  const reduced = useReducedMotion();
  return (
    <Pressable
      testID={testID}
      role="switch"
      aria-checked={value}
      aria-disabled={disabled}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      disabled={disabled}
      onPress={() => onChange(!value)}
      className={cx('min-h-[44px] flex-row items-center gap-3', disabled && 'opacity-50')}
    >
      <View className="min-w-0 flex-1">
        <Text variant="body">{label}</Text>
        {detail ? (
          <Text variant="meta" tone="muted">
            {detail}
          </Text>
        ) : null}
      </View>
      <View className={cx('h-8 w-[52px] justify-center rounded-pill px-1', value ? 'bg-switch-on' : 'bg-sunken border border-outline')}>
        <AnimatedView
          className={cx('h-6 w-6 rounded-full', value ? 'bg-switch-knob' : 'bg-muted')}
          style={{
            transform: [{ translateX: value ? 20 : 0 }],
            transitionProperty: 'transform',
            transitionDuration: reduced ? 0 : motion.duration.fast,
            transitionTimingFunction: cssEasing.out,
          }}
        />
      </View>
    </Pressable>
  );
}
