import { createElement, useId, useState } from 'react';
import { Platform, View } from 'react-native';

import { kit } from '@/copy/en';

import { Icon } from './art/Icon';
import { cx } from './cx';
import { Field } from './Field';
import { Text } from './Text';
import { webStyle } from './webStyle';
import { LabelWithInfo } from './Info';

export type DateFieldProps = {
  label: string;
  /** A calendar date, `2026-12-13`, or '' when none is chosen. */
  value: string;
  onChange: (date: string) => void;
  /** Earliest and latest dates the picker offers (`YYYY-MM-DD`). */
  min?: string;
  max?: string;
  hint?: string;
  /** Error text: shown under the field and announced. */
  error?: string;
  testID?: string;
};

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "13 Dec 2026" from `2026-12-13`; '' for anything else. */
export function displayDate(iso: string): string {
  const m = ISO.exec(iso);
  if (!m) return '';
  const month = kit.date.months[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]}` : '';
}

/** `13/12/2026` from `2026-12-13`, for typing on native. */
export function toTyped(iso: string): string {
  const m = ISO.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** `2026-12-13` from `13/12/2026` (or `13-12-2026`), when it is a real date; else null. */
export function fromTyped(typed: string): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(typed.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * A date with the same look as `Field`, always in Indian order ("13 Dec 2026"), whatever the browser's
 * locale. On the web the browser's own date input sits over the box, invisible, so its picker, keyboard
 * entry and screen reader support still work; the box draws the date. On native a `DD/MM/YYYY` field.
 */
export function DateField({ label, value, onChange, min, max, hint, error, testID }: DateFieldProps) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  if (Platform.OS !== 'web') {
    return <NativeDateField label={label} value={value} onChange={onChange} hint={hint} error={error} testID={testID} />;
  }
  const described = error || hint ? `${id}-note` : undefined;
  const shown = displayDate(value);
  return (
    <View testID={testID} className="gap-1.5">
      {/* A real <label> (layout-free) so every reader, axe included, ties the name to the date input. */}
      <LabelWithInfo id={testID} label={label}>
        {createElement(
          'label',
          { htmlFor: id, style: { display: 'contents' } },
          <Text variant="label-strong" nativeID={`${id}-label`}>
            {label}
          </Text>,
        )}
      </LabelWithInfo>
      <View
        className={cx(
          'relative min-h-[48px] w-full min-w-0 flex-row items-center rounded-field border-control bg-bg px-3',
          error ? 'border-live' : focused ? 'border-focus' : 'border-outline',
        )}
        style={focused ? webStyle({ outline: '2px solid rgb(var(--color-focus))', outlineOffset: 2 }) : undefined}
      >
        <Text aria-hidden variant="body-lg" tone={shown ? 'default' : 'muted'} className="flex-1 text-lg" testID={testID ? `${testID}-shown` : undefined} numberOfLines={1}>
          {shown || kit.date.placeholder}
        </Text>
        <Icon name="cal" size={20} tone="muted" />
        {createElement('input', {
          id,
          type: 'date',
          value,
          min,
          max,
          'aria-labelledby': `${id}-label`,
          'aria-invalid': Boolean(error),
          'aria-describedby': described,
          'data-testid': testID ? `${testID}-input` : undefined,
          onChange: (e: { target: { value: string } }) => onChange(e.target.value),
          onClick: (e: { currentTarget: { showPicker?: () => void } }) => {
            try {
              e.currentTarget.showPicker?.();
            } catch {
              // Some browsers refuse showPicker outside a direct gesture; the input still takes typing.
            }
          },
          onFocus: () => setFocused(true),
          onBlur: () => setFocused(false),
          style: { position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', boxSizing: 'border-box', colorScheme: 'light dark' },
        })}
      </View>
      {error ? (
        <Text nativeID={described} role="alert" aria-live="assertive" variant="label" tone="live">
          {error}
        </Text>
      ) : hint ? (
        <Text nativeID={described} variant="meta" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** Native: typed in Indian order; the value changes once the text is a real date (or is cleared). */
function NativeDateField({ label, value, onChange, hint, error, testID }: Omit<DateFieldProps, 'min' | 'max'>) {
  const [text, setText] = useState(toTyped(value));
  // Follow a change from outside (React's "adjust state while rendering" pattern).
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (fromTyped(text) !== value) setText(toTyped(value));
  }
  return (
    <Field
      label={label}
      value={text}
      onChangeText={(next) => {
        setText(next);
        const iso = fromTyped(next);
        if (iso) onChange(iso);
        else if (next.trim() === '') onChange('');
      }}
      placeholder={kit.date.placeholder}
      hint={hint}
      error={error}
      testID={testID}
    />
  );
}
