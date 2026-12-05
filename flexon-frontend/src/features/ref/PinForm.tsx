/**
 * The referee's court and 4-digit PIN (REF-001, L-11): used on `/ref` and, with the court fixed, on a
 * court's scorer when the session is missing or has ended. Five wrong PINs lock the court for 5 minutes.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { useApiQuery, useSession, type ApiFailure } from '@/api/hooks';
import { refLoginCopy as copy } from '@/copy/ref';
import { CODE_POLICY, type Session } from '@/contract';
import { formatTime } from '@/lib/format';
import { Button, Chip, OtpInput, Text } from '@/ui';

const FALLBACK_COURTS = [1, 2, 3, 4];

/** A wrong PIN names the tries left and how long the lock will be (`params.lockSeconds`); a lock names its end. */
export function pinErrorText(error: ApiFailure): string {
  if (error.code === 'pin_invalid') return copy.pinInvalid(Number(error.params?.attemptsLeft ?? 0), typeof error.params?.lockSeconds === 'number' ? error.params.lockSeconds : null);
  if (error.code === 'too_many_attempts') {
    const at = typeof error.params?.retryAt === 'string' ? error.params.retryAt : null;
    return copy.locked(at ? formatTime(at) : null);
  }
  return copy.failed;
}

export type PinFormProps = {
  /** Fixed court (the scorer's own gate); the picker shows when it is absent. */
  court?: number;
  /** Court chosen first, from `/ref?court=3`. */
  initialCourt?: number | null;
  onLoggedIn?: (session: Session) => void;
  /** Checks the PIN another way ("Score on this phone instead": the scorer takeover); throws its `ApiFailure`. */
  check?: (pin: string) => Promise<void>;
  submitLabel?: string;
};

export function PinForm({ court: fixed, initialCourt = null, onLoggedIn, check, submitLabel }: PinFormProps) {
  const { loginReferee, demoCodeHint } = useSession();
  const [checking, setChecking] = useState(false);
  const courts = useApiQuery('matches', 'listCourts', undefined, { live: false, enabled: fixed === undefined });
  const numbers = courts.data?.map((c) => c.number) ?? FALLBACK_COURTS;
  const [picked, setPicked] = useState<number | null>(fixed ?? initialCourt);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const court = fixed ?? picked;

  const submit = async (value = pin) => {
    if (court === null) return setError(copy.pickCourt);
    if (value.length !== CODE_POLICY.pinLength) return setError(copy.pinShort);
    setError(null);
    try {
      if (check) {
        setChecking(true);
        await check(value).finally(() => setChecking(false));
      } else onLoggedIn?.(await loginReferee.mutateAsync({ court, pin: value }));
    } catch (e) {
      setError(pinErrorText(e as ApiFailure));
      setPin('');
    }
  };

  const paste = async () => {
    if (!demoCodeHint || court === null) return;
    const hint = await demoCodeHint({ kind: 'court_pin', court });
    if (hint.ok) setPin(hint.data.code);
  };

  return (
    <View className="gap-5" testID="ref-pin-form">
      {fixed === undefined ? (
        <View className="gap-2">
          <Text variant="label-strong" className="text-[13px]" nativeID="ref-court-label">
            {copy.court}
          </Text>
          <View className="flex-row flex-wrap gap-2" role="radiogroup" aria-labelledby="ref-court-label">
            {numbers.map((n) => (
              <Chip
                key={n}
                label={copy.courtChip(n)}
                selected={picked === n}
                onPress={() => {
                  setPicked(n);
                  setError(null);
                }}
                testID={`ref-court-${n}`}
              />
            ))}
          </View>
        </View>
      ) : null}
      <OtpInput label={copy.pin} value={pin} onChange={setPin} digits={4} error={error ?? undefined} testID="ref-pin" />
      {demoCodeHint ? (
        <View testID="demo-helper" className="self-start border border-dashed border-outline px-3 py-2.5">
          <Text variant="overline" tone="muted">
            {copy.demoTitle}
          </Text>
          <Text variant="meta" tone="muted" className="mb-2 mt-1 max-w-[38ch]">
            {copy.demoNote}
          </Text>
          <Button label={copy.demoPaste} variant="outline" size="sm" onPress={() => void paste()} disabled={court === null} testID="demo-paste" />
        </View>
      ) : null}
      <Button
        label={submitLabel ?? copy.start}
        variant="yellow"
        size="lg"
        fullWidth
        onPress={() => void submit()}
        loading={check ? checking : loginReferee.isPending}
        disabled={court === null || pin.length !== CODE_POLICY.pinLength}
        className="md:self-start md:w-auto md:min-w-[280px]"
        testID="ref-start"
      />
    </View>
  );
}
