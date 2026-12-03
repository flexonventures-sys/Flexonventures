/**
 * ORG-001: the organiser login. Organiser or Referee; organisers get a six-digit code at a work email on the
 * allow-list; Referee goes to the court and PIN login at /ref. Links to the team owner view and the Sports
 * Hub (C-08). An organiser who is logged in goes straight to Today.
 */
import { useRouter } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useSession, type ApiFailure } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import type { CodeRequest } from '@/contract';
import { formatTime } from '@/lib/format';
import { CodeStep } from '@/features/play/account/CodeStep';
import { Ball, Button, CourtPerspective, Field, Screen, Seg, Text, TextLink } from '@/ui';

type As = 'organiser' | 'referee';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginScreen() {
  const router = useRouter();
  const { session, requestCode } = useSession();
  const [as, setAs] = useState<As>('organiser');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [request, setRequest] = useState<{ request: CodeRequest; at: number } | null>(null);

  useEffect(() => {
    if (session?.role === 'organiser') router.replace('/organiser/today');
  }, [session, router]);

  const choose = (next: As) => {
    setAs(next);
    if (next === 'referee') router.navigate('/ref');
  };

  const send = async () => {
    setError(null);
    const value = email.trim();
    if (!EMAIL.test(value)) return setError(orgOps.login.emailInvalid);
    try {
      const sent = await requestCode.mutateAsync({ channel: 'email', role: 'organiser', email: value });
      setRequest({ request: sent, at: Date.now() });
    } catch (e) {
      const failure = e as ApiFailure;
      // SEC-06: Send code answers every email alike, so a refusal here is a limit or a typing slip, never "not listed".
      const retryAt = typeof failure.params?.retryAt === 'string' ? formatTime(failure.params.retryAt) : null;
      setError(
        failure.code === 'too_many_attempts' || failure.code === 'rate_limited'
          ? orgOps.login.tooMany(retryAt)
          : failure.code === 'validation'
            ? orgOps.login.emailInvalid
            : orgOps.login.failed,
      );
    }
  };

  return (
    <View testID="organiser-login" className="flex-1 bg-bg lg:flex-row">
      <Head>
        <title>{orgOps.pageTitle}</title>
      </Head>
      <View className="h-14 flex-row items-center gap-2 bg-slab px-4 md:px-6 lg:hidden">
        <Ball size={26} />
        <Text variant="display-lg" tone="on-slab" className="font-display-black text-[27px] leading-[27px]">
          FLEXON
        </Text>
        <Text variant="label" tone="on-slab-muted" className="pt-[5px] text-[12px]">
          {orgOps.login.organiser}
        </Text>
      </View>
      <View className="relative hidden w-[44%] overflow-hidden bg-court px-12 pt-12 lg:flex" aria-hidden>
        <View className="flex-row items-center gap-2.5">
          <Ball size={34} />
          <Text variant="display-lg" tone="on-court" className="font-display-black text-[36px] leading-[36px]">
            FLEXON
          </Text>
        </View>
        <Text variant="hero" tone="on-court" className="mt-14 text-[96px] leading-[88px]">
          {'Run\nthe day'}
        </Text>
        <CourtPerspective fit="band" ball={{ x: 30, d: 8 }} />
      </View>
      <Screen className="pb-16 pt-8 lg:pt-16">
        <View className="w-full max-w-[480px] gap-5 self-center">
          <View className="gap-1.5">
            <Text variant="title" heading={1}>
              {orgOps.login.title}
            </Text>
            <Text variant="body" tone="muted">
              {orgOps.login.lead}
            </Text>
          </View>
          <Seg<As>
            options={[
              { value: 'organiser', label: orgOps.login.organiser },
              { value: 'referee', label: orgOps.login.referee },
            ]}
            value={as}
            onChange={choose}
            accessibilityLabel={orgOps.login.as}
            testID="login-as"
          />
          {as === 'referee' ? (
            <View className="gap-3">
              <Text variant="body">{orgOps.login.refereeNote}</Text>
              <Button label={orgOps.login.refereeGo} onPress={() => router.navigate('/ref')} testID="login-referee" />
            </View>
          ) : request ? (
            <View className="gap-3">
              <Text variant="body" tone="muted" role="status" testID="login-sent-any">
                {orgOps.login.sentAny}
              </Text>
              <CodeStep
                key={request.request.id}
                request={request.request}
                receivedAt={request.at}
                channelName={orgOps.login.channel}
                onRequest={(r) => setRequest({ request: r, at: Date.now() })}
                onVerified={() => router.replace('/organiser/today')}
                onRenew={() => void send()}
                submitLabel={orgOps.login.verify}
              />
              <View className="self-start">
                <Button label={orgOps.login.change} variant="ghost" size="sm" onPress={() => setRequest(null)} testID="login-change" />
              </View>
            </View>
          ) : (
            <View className="gap-4" testID="login-form">
              <Field
                label={orgOps.login.email}
                value={email}
                onChangeText={setEmail}
                hint={orgOps.login.emailHint}
                error={error ?? undefined}
                inputMode="email"
                keyboardType="email-address"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect={false}
                onSubmitEditing={() => void send()}
                testID="login-email"
              />
              <Button label={orgOps.login.send} onPress={() => void send()} loading={requestCode.isPending} testID="login-send" />
            </View>
          )}
          <View className="mt-4 border-t border-line pt-3">
            <TextLink label={orgOps.login.owner} onPress={() => router.navigate('/owner')} testID="login-owner" />
            <TextLink label={orgOps.login.hub} onPress={() => router.navigate('/play')} testID="login-hub" />
          </View>
        </View>
      </Screen>
    </View>
  );
}
