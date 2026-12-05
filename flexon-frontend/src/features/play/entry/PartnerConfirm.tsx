/**
 * The partner's link (PLAY-034): `/play/enter/<tournament>?partner=<token>`. Names the tournament, category,
 * inviter and the end of the hold; the partner verifies their own mobile and confirms the pairing.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, useApiQuery, useSession, type ApiFailure } from '@/api/hooks';
import { entryCopy, loginCopy } from '@/copy/play-match';
import type { CodeRequest, EntryView } from '@/contract';
import { formatDate, formatTime } from '@/lib/format';
import { Button, Empty, PhoneInput, Screen, Text } from '@/ui';

import { CodeStep } from '../account/CodeStep';

import { MOBILE } from './fields';

export function PartnerConfirm({ token }: { tournamentId: string; token: string }) {
  const invite = useApiQuery('entries', 'getPartnerInvite', { token });
  const { session, requestCode } = useSession();
  const channels = useApiQuery('auth', 'getLoginChannels');
  const confirm = useApiMutation('entries', 'confirmPartner');
  const [mobile, setMobile] = useState('');
  const [request, setRequest] = useState<{ request: CodeRequest; at: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<EntryView | null>(null);

  const doConfirm = async () => {
    setError(null);
    try {
      setDone(await confirm.mutateAsync({ token }));
    } catch (e) {
      const f = e as ApiFailure;
      setError(f.code === 'forbidden' ? entryCopy.wrongMobile : f.message);
    }
  };
  const send = async () => {
    setError(null);
    if (!MOBILE.test(mobile)) return setError(loginCopy.mobileInvalid);
    try {
      setRequest({ request: await requestCode.mutateAsync({ channel: 'whatsapp', role: 'player', mobile: `+91${mobile}` }), at: Date.now() });
    } catch (e) {
      setError((e as ApiFailure).message);
    }
  };

  if (invite.isPending) {
    return (
      <Screen className="pt-8">
        <Text role="status" tone="muted">
          {entryCopy.loading}
        </Text>
      </Screen>
    );
  }
  const v = invite.data;
  if (!v) {
    return (
      <Screen className="pt-8" testID="partner-invalid">
        <Empty icon="warn" message={entryCopy.invalidLink} />
      </Screen>
    );
  }
  const held = `${formatDate(v.holdUntil)}, ${formatTime(v.holdUntil)}`;

  return (
    <Screen testID="partner-confirm" className="pb-16 pt-6">
      <View className="w-full max-w-[560px] self-center lg:self-start">
        <Text variant="title" heading={1}>
          {entryCopy.partnerLinkTitle}
        </Text>
        <View className="mt-5 border border-line p-4">
          <Text variant="card" testID="partner-tournament">
            {v.tournamentName}
          </Text>
          <Text variant="body-strong" className="mt-1" testID="partner-category">
            {v.categoryName}
          </Text>
          <Text variant="body" className="mt-3" testID="partner-inviter">
            {entryCopy.invitedBy(v.invitedByName)}
          </Text>
          <Text variant="body-sm" tone="muted" className="mt-1" testID="partner-hold-ends">
            {entryCopy.holdEnds(held)}
          </Text>
        </View>

        {done ? (
          <View className="mt-6 gap-2" role="status" testID="partner-done">
            <Text variant="body-strong" tone="ok">
              {entryCopy.pairingConfirmed}
            </Text>
            {done.status === 'waitlist' ? (
              <Text variant="body" testID="partner-hold-ended">
                {entryCopy.holdEnded}
              </Text>
            ) : null}
          </View>
        ) : v.isConfirmed ? (
          <Text variant="body-strong" className="mt-6" testID="partner-already">
            {entryCopy.alreadyConfirmed}
          </Text>
        ) : session?.role === 'player' ? (
          <View className="mt-6 self-start">
            <Button label={entryCopy.confirmPairing} variant="primary" size="lg" loading={confirm.isPending} onPress={() => void doConfirm()} testID="partner-confirm-button" />
          </View>
        ) : channels.data && !channels.data.channels.includes('whatsapp') ? (
          <Text variant="body" className="mt-6" testID="partner-code-off">
            {entryCopy.partnerByCodeOff}
          </Text>
        ) : request ? (
          <View className="mt-6">
            <CodeStep
              key={request.request.id}
              request={request.request}
              receivedAt={request.at}
              channelName={loginCopy.channels.whatsapp}
              name={v.partnerName}
              onRequest={(r) => setRequest({ request: r, at: Date.now() })}
              onVerified={() => void doConfirm()}
              submitLabel={entryCopy.confirmPairing}
            />
          </View>
        ) : (
          <View className="mt-6 gap-4">
            <Text variant="body">{entryCopy.verifyToConfirm}</Text>
            <PhoneInput label={loginCopy.mobile} value={mobile} onChangeDigits={setMobile} testID="partner-mobile-input" />
            <View className="self-start">
              <Button label={loginCopy.send} variant="primary" loading={requestCode.isPending} onPress={() => void send()} testID="partner-send" />
            </View>
          </View>
        )}
        {error ? (
          <Text role="alert" tone="live" className="mt-4" testID="partner-error">
            {error}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}
