/**
 * Log in (PLAY-035, PLAY-036): one entry that asks for a mobile or an email and routes by the role the
 * session comes back with; the role picker below it is the fallback (Player, Team owner, Organiser or referee).
 * Codes go by WhatsApp or SMS (only the channels the organiser left on) or by email.
 */
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useApiQuery, useSession, type ApiFailure } from '@/api/hooks';
import { loginCopy } from '@/copy/play-match';
import { formatTime } from '@/lib/format';
import type { CodeRequest, LoginChannel, Session } from '@/contract';
import { Button, Field, PhoneInput, Row, Screen, Seg, Text, useHydrated } from '@/ui';

import { PrivacyNotice } from '@/features/privacy/PrivacyNotice';

import { RoleChoice } from '../../owner/RoleChoice';

import { CodeStep } from './CodeStep';
import { safeNext } from './next';

type Method = 'mobile' | 'email';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Where a fresh session goes: back to where the person came from, else the home of its role. */
export function homeOf(session: Session): Href {
  if (session.role === 'owner') return '/owner';
  if (session.role === 'organiser') return '/organiser';
  if (session.role === 'referee') return '/ref';
  return '/play/me';
}

function refusal(error: ApiFailure): string {
  if (error.code === 'not_registered') return loginCopy.notRegistered;
  if (error.code === 'access_paused') return loginCopy.paused;
  // A wait names the time it ends (D-C34): a destination locked after wrong codes, or too many requests.
  const retryAt = typeof error.params?.retryAt === 'string' ? formatTime(error.params.retryAt) : null;
  if (error.code === 'too_many_attempts') return retryAt ? loginCopy.lockedUntil(retryAt) : loginCopy.blocked;
  if (error.code === 'rate_limited') return retryAt ? loginCopy.rateLimitedUntil(retryAt) : loginCopy.rateLimited;
  if (error.code === 'validation')
    return error.field === 'email' ? loginCopy.emailInvalid : loginCopy.mobileInvalid;
  return loginCopy.failed;
}

export function LoginScreen() {
  const router = useRouter();
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ next?: string }>();
  // SEC-16: only a path of this web app, never another site.
  const next = hydrated ? safeNext(params.next) : null;
  const { session, requestCode } = useSession();
  const channels = useApiQuery('auth', 'getLoginChannels');
  const offered = channels.data?.channels ?? [];
  const mobileChannels = offered.filter((c): c is Exclude<LoginChannel, 'email'> => c !== 'email');

  const [asPlayer, setAsPlayer] = useState(false);
  const [method, setMethod] = useState<Method>('mobile');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [chosen, setChosen] = useState<Exclude<LoginChannel, 'email'> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [request, setRequest] = useState<{ request: CodeRequest; at: number } | null>(null);
  // A new mobile or email: the name for the profile is asked before the code is checked (D-C30).
  const [newName, setNewName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  // NEW-002: a player who also owns a team chooses the role to act in.
  const [choosing, setChoosing] = useState<Session | null>(null);
  const channel =
    chosen && mobileChannels.includes(chosen) ? chosen : (mobileChannels[0] ?? 'whatsapp');

  const send = async () => {
    setError(null);
    if (method === 'mobile' && !/^[6-9]\d{9}$/.test(mobile))
      return setError(loginCopy.mobileInvalid);
    if (method === 'email' && !EMAIL.test(email.trim())) return setError(loginCopy.emailInvalid);
    const role = asPlayer ? ({ role: 'player' } as const) : {};
    try {
      const sent = await requestCode.mutateAsync(
        method === 'mobile'
          ? { channel, mobile: `+91${mobile}`, ...role }
          : { channel: 'email', email: email.trim(), ...role },
      );
      setRequest({ request: sent, at: Date.now() });
    } catch (e) {
      setError(refusal(e as ApiFailure));
    }
  };

  const done = (s: Session) => {
    if (!next && s.availableRoles.includes('player') && s.availableRoles.includes('owner'))
      return setChoosing(s);
    router.replace((next ?? homeOf(s)) as Href);
  };

  return (
    <Screen testID="login-screen" className="pb-16 pt-8">
      <View className="w-full max-w-[520px] self-center lg:self-start">
        <Text variant="title" heading={1}>
          {asPlayer ? loginCopy.playerTitle : loginCopy.title}
        </Text>
        {asPlayer ? (
          <View className="mt-2 self-start">
            <Button
              label={loginCopy.backToRoles}
              icon="back"
              variant="ghost"
              size="sm"
              onPress={() => {
                setAsPlayer(false);
                setRequest(null);
                setError(null);
              }}
              testID="login-back-roles"
            />
          </View>
        ) : null}

        {session && session.role === 'player' && !request ? (
          <View
            className="mt-4 flex-row flex-wrap items-center gap-3 bg-surface px-4 py-3"
            testID="login-already"
          >
            <Text variant="body" className="flex-1">
              {loginCopy.alreadyIn(session.displayName)}
            </Text>
            <Button
              label={loginCopy.goToMe}
              variant="outline"
              size="sm"
              onPress={() => router.replace('/play/me')}
            />
          </View>
        ) : null}

        {choosing ? (
          <RoleChoice session={choosing} />
        ) : request ? (
          <View className="mt-6">
            <Text variant="card" heading={2} className="mb-3">
              {loginCopy.codeTitle}
            </Text>
            {request.request.isNewAccount ? (
              <View className="mb-4">
                <Field
                  label={loginCopy.newName}
                  hint={loginCopy.newNameHint}
                  value={newName}
                  onChangeText={(v) => {
                    setNewName(v);
                    setNameError(null);
                  }}
                  error={nameError ?? undefined}
                  autoComplete="name"
                  testID="login-name"
                />
              </View>
            ) : null}
            <CodeStep
              key={request.request.id}
              request={request.request}
              receivedAt={request.at}
              name={request.request.isNewAccount ? newName.trim() : undefined}
              needsName={request.request.isNewAccount}
              onMissingName={() => setNameError(loginCopy.newNameMissing)}
              channelName={loginCopy.channels[request.request.channel]}
              onRequest={(r) => setRequest({ request: r, at: Date.now() })}
              onVerified={done}
              onRenew={() => void send()}
              submitLabel={loginCopy.verify}
            />
            <View className="mt-4 self-start">
              <Button
                label={loginCopy.change}
                variant="ghost"
                size="sm"
                onPress={() => setRequest(null)}
                testID="login-change"
              />
            </View>
          </View>
        ) : (
          <View className="mt-5 gap-4" testID="login-form">
            <Text variant="body" tone="muted">
              {loginCopy.intro}
            </Text>
            <Seg<Method>
              options={[
                { value: 'mobile', label: loginCopy.mobileTab },
                { value: 'email', label: loginCopy.emailTab },
              ]}
              value={method}
              onChange={(m) => {
                setMethod(m);
                setError(null);
              }}
              accessibilityLabel={loginCopy.modeLabel}
              testID="login-method"
            />
            {method === 'mobile' ? (
              <>
                <PhoneInput
                  label={loginCopy.mobile}
                  value={mobile}
                  onChangeDigits={setMobile}
                  error={error ?? undefined}
                  onSubmitEditing={() => void send()}
                  testID="login-mobile"
                />
                {mobileChannels.length > 1 ? (
                  <Seg<Exclude<LoginChannel, 'email'>>
                    options={mobileChannels.map((c) => ({
                      value: c,
                      label: loginCopy.channels[c],
                    }))}
                    value={channel}
                    onChange={setChosen}
                    accessibilityLabel={loginCopy.channelLabel}
                    testID="login-channel"
                  />
                ) : (
                  <Text variant="meta" tone="muted" testID="login-channel-note">
                    {`${loginCopy.channelLabel} ${loginCopy.channels[channel]}`}
                  </Text>
                )}
              </>
            ) : (
              <Field
                label={loginCopy.email}
                value={email}
                onChangeText={setEmail}
                placeholder={loginCopy.emailPlaceholder}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                error={error ?? undefined}
                onSubmitEditing={() => void send()}
                testID="login-email"
              />
            )}
            <PrivacyNotice what="login" />
            <View className="self-start">
              <Button
                label={loginCopy.send}
                variant="primary"
                onPress={() => void send()}
                loading={requestCode.isPending}
                testID="login-send"
              />
            </View>
          </View>
        )}

        {!asPlayer && !request && !choosing ? (
          <View className="mt-10" testID="login-roles">
            <Text variant="card" heading={2} className="mb-2">
              {loginCopy.roleTitle}
            </Text>
            <Row
              icon="user"
              title={loginCopy.roles.player.title}
              meta={loginCopy.roles.player.meta}
              onPress={() => {
                setAsPlayer(true);
                setError(null);
              }}
              testID="role-player"
            />
            <Row
              icon="users"
              title={loginCopy.roles.owner.title}
              meta={loginCopy.roles.owner.meta}
              onPress={() => router.push('/owner')}
              testID="role-owner"
            />
            <Row
              icon="whistle"
              title={loginCopy.roles.staff.title}
              meta={loginCopy.roles.staff.meta}
              onPress={() => router.push('/organiser')}
              testID="role-staff"
            />
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
