/**
 * The six-digit code step shared by Log in and the entry flow's "Verify mobile": masked destination,
 * attempts left, blocked after five, resend with its countdown, and the labelled demo helper (mock only).
 */
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useSession, type ApiFailure } from '@/api/hooks';
import { loginCopy } from '@/copy/play-match';
import type { CodeRequest, Session } from '@/contract';
import { CODE_POLICY } from '@/contract';
import { formatTime } from '@/lib/format';
import { Button, OtpInput, Text } from '@/ui';

/** Seconds until a resend is allowed, measured from when the request came back (no server clock is read). */
function useResendCountdown(request: CodeRequest, receivedAt: number): number {
  const issuedAt = Date.parse(request.expiresAt) - CODE_POLICY.expiresInSeconds * 1000;
  const waitMs = Math.max(0, Date.parse(request.resendAvailableAt) - issuedAt);
  const [now, setNow] = useState(receivedAt);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return Math.max(0, Math.ceil((receivedAt + waitMs - now) / 1000));
}

export function errorText(error: ApiFailure | null): string | null {
  if (!error) return null;
  switch (error.code) {
    case 'code_invalid':
      return loginCopy.invalid(Number(error.params?.attemptsLeft ?? 0));
    case 'too_many_attempts':
      // The lock names when it ends (critique P2: "a few minutes" was vague).
      return typeof error.params?.retryAt === 'string' ? loginCopy.lockedUntil(formatTime(error.params.retryAt)) : loginCopy.blocked;
    case 'code_expired':
      return loginCopy.expired;
    case 'rate_limited':
      return loginCopy.rateLimited;
    case 'validation':
      return loginCopy.failed;
    default:
      return loginCopy.failed;
  }
}

export type CodeStepProps = {
  request: CodeRequest;
  receivedAt: number;
  channelName: string;
  /** A new player's name for their profile (entry step 2, or Log in for a new mobile). */
  name?: string;
  /** The account is new: the code is not checked until `name` is filled in. */
  needsName?: boolean;
  /** Called instead of checking the code when `needsName` and the name is empty (the name field shows the message). */
  onMissingName?: () => void;
  onRequest: (request: CodeRequest) => void;
  onVerified?: (session: Session) => void;
  /** Checks the code another way (PLAY-045, a new mobile): used instead of the login's `verifyCode`; throws its `ApiFailure`. */
  check?: (code: string) => Promise<void>;
  /** The message for a failure the login does not have (a mobile another player took meanwhile); else the login's. */
  errorFor?: (error: ApiFailure) => string | null;
  submitLabel: string;
  /** Replaces the masked "We sent a code to" line (the entry flow names the number the person typed). */
  sentLine?: string;
  /** A new request for the same destination, once this one has expired. */
  onRenew?: () => void;
};

export function CodeStep({ request, receivedAt, channelName, name, needsName = false, onMissingName, onRequest, onVerified, check, errorFor, submitLabel, sentLine, onRenew }: CodeStepProps) {
  const { verifyCode, resendCode, demoCodeHint } = useSession();
  const [checking, setChecking] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [expired, setExpired] = useState(false);
  const wait = useResendCountdown(request, receivedAt);

  const verify = async (value: string) => {
    if (value.length !== CODE_POLICY.codeLength || blocked) return;
    if (needsName && !name) return onMissingName ? onMissingName() : setError(loginCopy.newNameMissing);
    setError(null);
    try {
      if (check) {
        if (checking) return;
        setChecking(true);
        await check(value).finally(() => setChecking(false));
      } else {
        const session = await verifyCode.mutateAsync({ requestId: request.id, code: value, ...(name ? { name } : {}) });
        onVerified?.(session);
      }
    } catch (e) {
      const failure = e as ApiFailure;
      if (failure.code === 'too_many_attempts') setBlocked(true);
      if (failure.code === 'code_expired') setExpired(true);
      setError(errorFor?.(failure) ?? errorText(failure));
    }
  };

  const resend = async () => {
    setError(null);
    if (expired && onRenew) return onRenew();
    try {
      onRequest(await resendCode.mutateAsync({ requestId: request.id }));
      setCode('');
    } catch (e) {
      setError(errorText(e as ApiFailure));
    }
  };

  const paste = async () => {
    if (!demoCodeHint) return;
    const hint = await demoCodeHint({ kind: 'login_code', requestId: request.id });
    if (hint.ok) setCode(hint.data.code);
  };

  return (
    <View testID="code-step" className="gap-4">
      <Text variant="body" testID="code-sent" role="status">
        {sentLine ?? loginCopy.codeSent(request.sentTo, channelName)}
      </Text>
      <OtpInput label={loginCopy.code} value={code} onChange={setCode} onComplete={(c) => void verify(c)} error={error ?? undefined} autoFocus testID="code-input" />
      {demoCodeHint ? (
        <View testID="demo-helper" className="self-start border border-dashed border-outline px-3 py-2.5">
          <Text variant="overline" tone="muted">
            {loginCopy.demoTitle}
          </Text>
          <Text variant="meta" tone="muted" className="mb-2 mt-1 max-w-[38ch]">
            {loginCopy.demoNote}
          </Text>
          <Button label={loginCopy.demoPaste} variant="outline" size="sm" onPress={() => void paste()} disabled={blocked} testID="demo-paste" />
        </View>
      ) : null}
      <View className="flex-row flex-wrap items-center gap-3">
        <Button label={submitLabel} variant="primary" onPress={() => void verify(code)} loading={check ? checking : verifyCode.isPending} disabled={blocked || code.length !== CODE_POLICY.codeLength} testID="code-verify" />
        <Button
          label={expired ? loginCopy.newCode : request.resendsLeft === 0 ? loginCopy.noResends : wait > 0 ? loginCopy.resendIn(wait) : loginCopy.resend}
          variant={expired ? 'outline' : 'ghost'}
          size="sm"
          disabled={!expired && (wait > 0 || request.resendsLeft === 0 || blocked)}
          loading={resendCode.isPending}
          onPress={() => void resend()}
          testID="code-resend"
        />
      </View>
    </View>
  );
}
