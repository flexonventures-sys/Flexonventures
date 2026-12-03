/**
 * PLAY-045 steps 2 and 4: the player changes their own mobile. A code goes to the new number
 * (`players.requestMobileChange`) and only that code makes it the login (`players.confirmMobileChange`);
 * the code step, its resend and wrong-code counts are the login's (D-C38).
 */
import { useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, type ApiFailure } from '@/api/hooks';
import { loginCopy, meCopy } from '@/copy/play-match';
import type { CodeRequest } from '@/contract';
import { formatPhone, formatTime } from '@/lib/format';
import { Button, PhoneInput, Sheet, Text } from '@/ui';

import { CodeStep } from './CodeStep';

const MOBILE = /^[6-9]\d{9}$/;
const copy = meCopy.mobile;

function requestError(e: ApiFailure): string {
  if (e.code === 'conflict') return copy.taken;
  if (e.code === 'validation' && e.field === 'mobile' && /already/i.test(e.message)) return copy.same;
  if (e.code === 'validation') return copy.invalid;
  if (e.code === 'too_many_attempts' || e.code === 'rate_limited') return copy.tooMany(typeof e.params?.retryAt === 'string' ? formatTime(e.params.retryAt) : null);
  return copy.failed;
}

export function MobileChangeSheet({ current, onClose, onChanged }: { current: string; onClose: () => void; onChanged: (mobile: string) => void }) {
  const ask = useApiMutation('players', 'requestMobileChange');
  const confirm = useApiMutation('players', 'confirmMobileChange');
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [request, setRequest] = useState<{ request: CodeRequest; receivedAt: number } | null>(null);
  const mobile = `+91${digits}`;

  const send = async () => {
    if (!MOBILE.test(digits)) return setError(copy.invalid);
    if (mobile === current) return setError(copy.same);
    setError(null);
    try {
      setRequest({ request: await ask.mutateAsync({ mobile }), receivedAt: Date.now() });
    } catch (e) {
      setError(requestError(e as ApiFailure));
    }
  };

  const check = async (code: string) => {
    if (!request) return;
    const profile = await confirm.mutateAsync({ requestId: request.request.id, code });
    onChanged(profile.contact.mobile ?? mobile);
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={copy.title}
      testID="mobile-change-sheet"
      footer={
        request ? (
          <View className="flex-row flex-wrap gap-2.5">
            <Button
              label={copy.otherNumber}
              variant="outline"
              onPress={() => {
                setRequest(null);
                setError(null);
              }}
              testID="mobile-change-other"
            />
          </View>
        ) : (
          <View className="flex-row flex-wrap gap-2.5">
            <Button label={copy.send} variant="primary" loading={ask.isPending} onPress={() => void send()} testID="mobile-change-send" />
            <Button label={copy.cancel} variant="outline" onPress={onClose} testID="mobile-change-cancel" />
          </View>
        )
      }
    >
      {request ? (
        <CodeStep
          request={request.request}
          receivedAt={request.receivedAt}
          channelName={loginCopy.channels[request.request.channel]}
          sentLine={copy.sent(formatPhone(mobile), loginCopy.channels[request.request.channel])}
          onRequest={(next) => setRequest({ request: next, receivedAt: Date.now() })}
          onRenew={() => void send()}
          check={check}
          errorFor={(e) => (e.code === 'conflict' ? copy.taken : null)}
          submitLabel={copy.verify}
        />
      ) : (
        <View className="gap-4">
          <Text variant="body" tone="muted">
            {copy.lead}
          </Text>
          <PhoneInput
            label={copy.label}
            value={digits}
            onChangeDigits={(d) => {
              setDigits(d);
              setError(null);
            }}
            error={error ?? undefined}
            onSubmitEditing={() => void send()}
            testID="mobile-change-number"
          />
        </View>
      )}
    </Sheet>
  );
}
