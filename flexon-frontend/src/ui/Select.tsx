import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { kit } from '@/copy/en';

import { Icon } from './art/Icon';
import { cx } from './cx';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { LabelWithInfo } from './Info';

export type SelectOption<T extends string> = { value: T; label: string; note?: string; disabled?: boolean };

export type SelectProps<T extends string> = {
  label: string;
  options: readonly SelectOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  placeholder?: string;
  error?: string;
  hint?: string;
  testID?: string;
};

/** A field that opens a sheet of choices. Same look as `Field`. */
export function Select<T extends string>({
  label,
  options,
  value,
  onChange,
  placeholder = kit.select.placeholder,
  error,
  hint,
  testID,
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <View testID={testID} className="gap-1.5">
      <LabelWithInfo id={testID} label={label}>
        <Text variant="label-strong">
          {label}
        </Text>
      </LabelWithInfo>
      <Pressable
        role="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={Boolean(error)}
        accessibilityLabel={`${label}: ${current?.label ?? placeholder}`}
        onPress={() => setOpen(true)}
        testID={testID ? `${testID}-trigger` : undefined}
        className={cx(
          'min-h-[48px] flex-row items-center gap-2 rounded-field border-control bg-bg px-3 py-2',
          error ? 'border-live' : 'border-outline',
        )}
      >
        <Text variant="body-lg" tone={current ? 'default' : 'muted'} className="min-w-0 flex-1" numberOfLines={1}>
          {current?.label ?? placeholder}
        </Text>
        <Icon name="down" size={18} tone="muted" />
      </Pressable>
      {error ? (
        <Text role="alert" variant="label" tone="live">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="meta" tone="muted">
          {hint}
        </Text>
      ) : null}
      <Sheet visible={open} onClose={() => setOpen(false)} title={label} variant="dialog" testID={testID ? `${testID}-sheet` : undefined}>
        <View role="radiogroup" accessibilityLabel={label}>
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                role="radio"
                aria-checked={selected}
                aria-disabled={option.disabled}
                disabled={option.disabled}
                accessibilityLabel={option.note ? `${option.label}, ${option.note}` : option.label}
                onPress={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={cx('min-h-[52px] flex-row items-center gap-3 border-b border-line-soft', option.disabled && 'opacity-50')}
              >
                <View
                  className={cx(
                    'h-[22px] w-[22px] items-center justify-center rounded-full border-control',
                    selected ? 'border-primary bg-primary' : 'border-outline',
                  )}
                >
                  {selected ? <View className="h-2 w-2 rounded-full bg-on-primary" /> : null}
                </View>
                <Text variant="body-lg" className="flex-1">
                  {option.label}
                </Text>
                {option.note ? (
                  <Text variant="meta" tone="muted">
                    {option.note}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </View>
  );
}
