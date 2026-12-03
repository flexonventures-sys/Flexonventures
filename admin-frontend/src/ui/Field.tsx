import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Pressable, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';

import { kit } from '@/copy/en';
import { staticColors, useTheme } from '@/theme';

import { Button } from './Button';
import { cx } from './cx';
import { Text } from './Text';
import { useHydrated } from './useHydrated';

type InputBase = Omit<TextInputProps, 'style' | 'className' | 'value' | 'onChangeText' | 'placeholderTextColor'>;

export type FieldProps = InputBase & {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  hint?: string;
  /** Error text: shown under the field and announced. */
  error?: string;
  /** White field on the dark slab (the enquiry band). */
  onSlab?: boolean;
  multiline?: boolean;
  /** Something fixed before the input (the +91 block). */
  prefix?: React.ReactNode;
  testID?: string;
  /** The input itself, to focus it from outside (the home's Enquire tiles focus the enquiry's name). */
  inputRef?: React.Ref<TextInputInstance>;
};

/** Label over a square input with a 1.5 px outline; hint or error under it. */
export function Field({
  label,
  value,
  onChangeText,
  hint,
  error,
  onSlab = false,
  multiline = false,
  prefix,
  testID,
  inputRef,
  ...input
}: FieldProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View testID={testID} className="gap-1.5">
      <Text variant="label-strong" tone={onSlab ? 'on-slab' : 'default'} className="text-[13px]">
        {label}
      </Text>
      <View className="flex-row">
        {prefix}
        <TextInput
          {...input}
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          multiline={multiline}
          accessibilityLabel={label}
          aria-invalid={Boolean(error)}
          accessibilityHint={error ?? hint}
          placeholderTextColor={onSlab ? staticColors['placeholder-slab'] : colors.muted}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          className={cx(
            'min-h-[48px] min-w-0 flex-1 rounded-field border-control px-3 py-2.5 font-sans text-lg',
            onSlab ? 'border-paper bg-paper text-ink' : 'bg-bg text-text',
            error ? 'border-live' : focused ? 'border-focus' : onSlab ? undefined : 'border-outline',
            prefix ? 'border-l-0' : undefined,
            multiline ? 'min-h-[96px]' : undefined,
          )}
          style={multiline ? { textAlignVertical: 'top' } : undefined}
        />
      </View>
      {error ? (
        <Text role="alert" aria-live="assertive" variant="label" tone={onSlab ? 'live-slab' : 'live'} className="text-[13.5px]">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="meta" tone={onSlab ? 'on-slab-muted' : 'muted'}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** `9830012345` -> `98300 12345`. */
export function formatIndianMobile(digits: string): string {
  const d = digits.replace(/\D/g, '').slice(0, 10);
  return d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d;
}

export type PhoneInputProps = Omit<FieldProps, 'prefix' | 'value' | 'onChangeText' | 'keyboardType'> & {
  /** Ten digits, no spaces. */
  value: string;
  onChangeDigits: (digits: string) => void;
};

/** A mobile field with the fixed +91 block. Holds digits; shows them as `98300 12345`. */
export function PhoneInput({ value, onChangeDigits, placeholder = kit.field.mobilePlaceholder, ...field }: PhoneInputProps) {
  return (
    <Field
      {...field}
      value={formatIndianMobile(value)}
      onChangeText={(text) => onChangeDigits(text.replace(/\D/g, '').slice(0, 10))}
      inputMode="numeric"
      keyboardType="number-pad"
      autoComplete="tel-national"
      textContentType="telephoneNumber"
      placeholder={placeholder}
      prefix={
        <View
          accessible
          accessibilityLabel={kit.field.countryCodeLabel}
          className="items-center justify-center rounded-field bg-slab-3 px-3"
        >
          <Text variant="label-strong" tone="on-slab" className="text-[14px]">
            {kit.field.countryCode}
          </Text>
        </View>
      }
    />
  );
}

export type OtpInputProps = {
  label: string;
  value: string;
  onChange: (code: string) => void;
  /** Called once every digit is in. */
  onComplete?: (code: string) => void;
  digits?: 4 | 6;
  error?: string;
  hint?: string;
  autoFocus?: boolean;
  /** Reads a code sent by SMS where the browser has WebOTP (NEW-020). On by default for 6-digit codes. */
  webOtp?: boolean;
  testID?: string;
};

/**
 * The code in any text: a run of exactly `digits` digits ("Your FLEXON code is 482913" -> 482913), else the
 * digits in order, cut to the length (typing, or "48-21 97").
 */
export function codeFrom(text: string, digits: number): string {
  const run = new RegExp(`(?:^|\\D)(\\d{${digits}})(?!\\d)`).exec(text);
  return run?.[1] ?? text.replace(/\D/g, '').slice(0, digits);
}

type ClipboardReader = { readText: () => Promise<string> };
type OtpCredentials = { get: (options: { otp: { transport: string[] }; signal: AbortSignal }) => Promise<{ code?: string } | null> };

/** The browser's clipboard reader, when it has one (a web feature: absent on native and in old browsers). */
function clipboardReader(): ClipboardReader | null {
  const clipboard = (globalThis as { navigator?: { clipboard?: Partial<ClipboardReader> } }).navigator?.clipboard;
  return typeof clipboard?.readText === 'function' ? (clipboard as ClipboardReader) : null;
}

/** WebOTP (`navigator.credentials.get({ otp })`), only where the browser has `OTPCredential`. */
function otpCredentials(): OtpCredentials | null {
  const g = globalThis as { OTPCredential?: unknown; navigator?: { credentials?: Partial<OtpCredentials> } };
  const credentials = g.navigator?.credentials;
  return g.OTPCredential !== undefined && typeof credentials?.get === 'function' ? (credentials as OtpCredentials) : null;
}

/**
 * A one-time code in one input (so paste and the phone's code suggestion work), drawn as one square box per
 * digit, with a Paste control where the browser can read the clipboard and WebOTP where it has it.
 */
export function OtpInput({ label, value, onChange, onComplete, digits = 6, error, hint, autoFocus, webOtp = digits === 6, testID }: OtpInputProps) {
  const ref = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);
  // Read after hydration: the static export renders with no clipboard, so the first pass must match it.
  const reader = useHydrated() ? clipboardReader() : null;
  const code = value.replace(/\D/g, '').slice(0, digits);
  const active = Math.min(code.length, digits - 1);

  const take = (text: string) => {
    const next = codeFrom(text, digits);
    onChange(next);
    if (next.length === digits) onComplete?.(next);
  };
  const fromBrowser = useEffectEvent((text: string) => take(text));

  // WebOTP: the browser offers the code of the SMS; asked once, and given up when the field goes.
  useEffect(() => {
    const credentials = webOtp ? otpCredentials() : null;
    if (!credentials) return undefined;
    const abort = new AbortController();
    credentials
      .get({ otp: { transport: ['sms'] }, signal: abort.signal })
      .then((found) => {
        if (!abort.signal.aborted && typeof found?.code === 'string') fromBrowser(found.code);
      })
      .catch(() => undefined);
    return () => abort.abort();
  }, [webOtp]);

  const paste = async () => {
    try {
      const text = reader ? await reader.readText() : '';
      if (codeFrom(text, digits) !== '') return take(text);
    } catch {
      // Refused by the browser: the field takes a long-press paste instead.
    }
    ref.current?.focus();
  };

  return (
    <View testID={testID} className="gap-1.5">
      <Text variant="label-strong" className="text-[13px]">
        {label}
      </Text>
      <View className="flex-row flex-wrap items-center gap-x-3 gap-y-2">
        <Pressable
          onPress={() => ref.current?.focus()}
          accessible={false}
          // Not a tab stop of its own: the code input inside it takes focus.
          focusable={false}
          className="relative flex-row gap-2 self-start"
        >
          {Array.from({ length: digits }, (_, i) => (
            <View
              key={i}
              aria-hidden
              className={cx(
                'h-14 w-12 items-center justify-center rounded-field border-control bg-bg',
                error ? 'border-live' : focused && i === active ? 'border-focus' : 'border-outline',
              )}
            >
              <Text variant="display-md" className="text-[28px] leading-[28px]">
                {code[i] ?? ''}
              </Text>
            </View>
          ))}
          <TextInput
            ref={ref}
            testID={testID ? `${testID}-input` : undefined}
            value={code}
            onChangeText={take}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoFocus={autoFocus}
            maxLength={digits}
            inputMode="numeric"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            accessibilityLabel={`${label}, ${kit.field.otpLabel(digits)}`}
            aria-invalid={Boolean(error)}
            accessibilityHint={error ?? hint}
            caretHidden
            className="absolute inset-0 text-transparent"
            style={{ opacity: 0.011, fontSize: 16 }}
          />
        </Pressable>
        {reader ? (
          <Button
            label={kit.field.paste}
            variant="outline"
            size="sm"
            onPress={() => void paste()}
            accessibilityLabel={kit.field.pasteLabel(label)}
            testID={testID ? `${testID}-paste` : undefined}
          />
        ) : null}
      </View>
      {error ? (
        <Text role="alert" aria-live="assertive" variant="label" tone="live" className="text-[13.5px]">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="meta" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
