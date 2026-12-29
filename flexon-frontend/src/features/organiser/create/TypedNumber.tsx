import { useState } from 'react';
import { View } from 'react-native';

import { oc } from '@/copy/organiser-create';
import { Chip, Field } from '@/ui';

/**
 * Part A rule 1: a number is typed, with three or four quick picks under it. Only a valid number is kept; the
 * limits come from the rules (best of is odd), not from the screen.
 */
export function TypedNumber({
  label,
  value,
  picks,
  min,
  max,
  odd = false,
  onChange,
  format = String,
  hint,
  testID,
}: {
  label: string;
  value: number;
  picks: readonly number[];
  min: number;
  max: number;
  odd?: boolean;
  onChange: (n: number) => void;
  format?: (n: number) => string;
  hint?: string;
  testID: string;
}) {
  const [text, setText] = useState(String(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(String(value));
  }
  const t = oc.format.typed;
  const problem = (typed: string): string | null => {
    if (!/^\d{1,3}$/.test(typed.trim())) return t.whole;
    const n = Number(typed);
    if (n < min || n > max) return t.range(min, max);
    if (odd && n % 2 === 0) return t.odd;
    return null;
  };
  const error = problem(text);
  return (
    <View className="min-w-[140px] flex-1 gap-1.5">
      <Field
        testID={testID}
        label={label}
        hint={hint}
        value={text}
        onChangeText={(typed) => {
          setText(typed);
          if (problem(typed) === null) {
            setSeen(Number(typed));
            onChange(Number(typed));
          }
        }}
        error={error ?? undefined}
        inputMode="numeric"
        keyboardType="number-pad"
        maxLength={3}
      />
      <View role="group" accessibilityLabel={t.picks(label)} className={picks.length > 0 ? 'flex-row flex-wrap gap-1.5' : 'hidden'}>
        {picks.map((n) => (
          <Chip
            key={n}
            testID={`${testID}-pick-${n}`}
            label={format(n)}
            selected={value === n && error === null}
            onPress={() => {
              setText(String(n));
              setSeen(n);
              onChange(n);
            }}
          />
        ))}
      </View>
    </View>
  );
}
