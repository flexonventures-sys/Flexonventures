/**
 * Owner login (OWN-001, OWN-017): the mobile the organiser registered for the team, then a six-digit code on
 * WhatsApp (L-11), or by email to the player profile that carries that mobile (production). D-C33: every number gets the same code step ("if it is registered"), so
 * nobody learns which mobiles own teams; a paused team says so after the code. Links to the organiser view and the Sports Hub (C-08). Someone logged in as a player who also owns a
 * team continues as team owner with no new code (NEW-002).
 */
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useApiQuery, useSession, type ApiFailure } from '@/api/hooks';
import { owner } from '@/copy/owner';
import type { CodeRequest } from '@/contract';
import { CodeStep } from '@/features/play/account/CodeStep';
import { formatTime } from '@/lib/format';
import { Button, CourtPerspective, Field, PhoneInput, Text, TextLink } from '@/ui';

const MOBILE = /^[6-9]\d{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function refusal(error: ApiFailure): string {
  if (error.code === 'not_registered') return owner.login.notRegistered;
  if (error.code === 'access_paused') return owner.login.paused;
  if (error.code === 'rate_limited') return owner.login.rateLimited;
  if (error.code === 'too_many_attempts') {
    const at = typeof error.params?.retryAt === 'string' ? error.params.retryAt : null;
    return owner.login.tooManyAttempts(at ? formatTime(at) : null);
  }
  if (error.code === 'validation') return owner.login.mobileInvalid;
  return owner.login.failed;
}

export function OwnerLoginScreen() {
  const router = useRouter();
  const { session, requestCode, switchRole } = useSession();
  const [mobile, setMobile] = useState('');
  const channels = useApiQuery('auth', 'getLoginChannels');
  // WhatsApp waits for Meta verification: while it is off, captains use email.
  const hasWhatsApp = channels.data?.channels.includes('whatsapp') ?? false;
  const [picked, setBy] = useState<'whatsapp' | 'email' | null>(null);
  const by = picked ?? (hasWhatsApp ? 'whatsapp' : 'email');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [request, setRequest] = useState<{ request: CodeRequest; at: number } | null>(null);

  // An owner session goes straight to the next tie.
  useEffect(() => {
    if (session?.role === 'owner' && !request) router.replace('/owner/tie');
  }, [session, request, router]);

  const send = async () => {
    setError(null);
    if (by === 'whatsapp' && !MOBILE.test(mobile)) return setError(owner.login.mobileInvalid);
    if (by === 'email' && !EMAIL.test(email.trim())) return setError(owner.login.emailInvalid);
    try {
      const sent = await requestCode.mutateAsync(
        by === 'email' ? { channel: 'email', role: 'owner', email: email.trim() } : { channel: 'whatsapp', role: 'owner', mobile: `+91${mobile}` },
      );
      setRequest({ request: sent, at: Date.now() });
    } catch (e) {
      setError(refusal(e as ApiFailure));
    }
  };

  const asOwner = async () => {
    try {
      await switchRole.mutateAsync({ role: 'owner' });
      router.replace('/owner/tie');
    } catch (e) {
      setError(refusal(e as ApiFailure));
    }
  };

  const other =
    session && session.role !== 'owner' && session.availableRoles.includes('owner')
      ? session
      : null;

  return (
    <ScrollView
      testID="owner-login"
      className="flex-1 bg-slab"
      contentContainerStyle={{ flexGrow: 1 }}
    >
      <View className="flex-1 overflow-hidden">
        <View className="w-full max-w-content flex-1 self-center px-4 pb-48 pt-8 md:px-6 md:pt-14 lg:px-8">
          <View className="w-full max-w-[460px]">
            <Text variant="title" tone="on-slab" heading={1}>
              {owner.login.title}
            </Text>
            <Text variant="body" tone="on-slab-muted" className="mt-2">
              {owner.login.intro}
            </Text>

            {other ? (
              <View testID="owner-login-switch" className="mt-6 gap-3 border border-slab-line p-4">
                <Text variant="body" tone="on-slab">
                  {owner.login.asOther(other.displayName)}
                </Text>
                <View className="self-start">
                  <Button
                    label={owner.login.continueAsOwner}
                    variant="yellow"
                    loading={switchRole.isPending}
                    onPress={() => void asOwner()}
                    testID="owner-login-continue"
                  />
                </View>
              </View>
            ) : null}

            {request ? (
              <View className="mt-6 bg-bg p-4 md:p-5" testID="owner-code">
                <Text variant="card" heading={2} className="mb-3">
                  {owner.login.codeTitle}
                </Text>
                <CodeStep
                  key={request.request.id}
                  request={request.request}
                  receivedAt={request.at}
                  channelName={by === 'email' ? 'email' : 'WhatsApp'}
                  onRequest={(r) => setRequest({ request: r, at: Date.now() })}
                  onVerified={() => router.replace('/owner/tie')}
                  onRenew={() => void send()}
                  submitLabel={owner.login.verify}
                  sentLine={by === 'email' ? owner.login.codeSentEmailIfRegistered(request.request.sentTo) : owner.login.codeSentIfRegistered(request.request.sentTo)}
                />
                <View className="mt-3 self-start">
                  <Button
                    label={owner.login.change}
                    variant="ghost"
                    size="sm"
                    onPress={() => setRequest(null)}
                    testID="owner-login-change"
                  />
                </View>
              </View>
            ) : (
              <View className="mt-6 gap-4" testID="owner-login-form">
                {by === 'email' ? (
                  <Field
                    label={owner.login.email}
                    value={email}
                    onChangeText={setEmail}
                    error={error ?? undefined}
                    onSlab
                    inputMode="email"
                    keyboardType="email-address"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect={false}
                    onSubmitEditing={() => void send()}
                    testID="owner-email"
                  />
                ) : (
                  <PhoneInput
                    label={owner.login.mobile}
                    value={mobile}
                    onChangeDigits={setMobile}
                    error={error ?? undefined}
                    onSlab
                    onSubmitEditing={() => void send()}
                    testID="owner-mobile"
                  />
                )}
                <Button
                  label={by === 'email' ? owner.login.sendEmail : owner.login.send}
                  variant="yellow"
                  icon="arrow"
                  fullWidth
                  loading={requestCode.isPending}
                  onPress={() => void send()}
                  testID="owner-send"
                />
                <Text variant="meta" tone="on-slab-muted">
                  {by === 'email' ? owner.login.emailNote : owner.login.channelNote}
                </Text>
                {hasWhatsApp ? (
                <View className="self-start">
                  <TextLink
                    label={by === 'email' ? owner.login.useMobile : owner.login.useEmail}
                    tone="on-slab"
                    onPress={() => {
                      setError(null);
                      setBy(by === 'email' ? 'whatsapp' : 'email');
                    }}
                    testID="owner-login-by"
                  />
                </View>
                ) : null}
              </View>
            )}

            <View className="mt-8 gap-1">
              <View className="flex-row flex-wrap items-center gap-x-2">
                <Text variant="meta" tone="on-slab-muted">
                  {owner.login.organiser}
                </Text>
                <TextLink
                  label={owner.login.organiserLink}
                  tone="on-slab"
                  onPress={() => router.push('/organiser')}
                  testID="owner-link-organiser"
                />
              </View>
              <View className="flex-row flex-wrap items-center gap-x-2">
                <Text variant="meta" tone="on-slab-muted">
                  {owner.login.hub}
                </Text>
                <TextLink
                  label={owner.login.hubLink}
                  tone="on-slab"
                  onPress={() => router.push('/play')}
                  testID="owner-link-hub"
                />
              </View>
            </View>
          </View>
        </View>
        <CourtPerspective fit="band" bottom={-40} />
      </View>
    </ScrollView>
  );
}
