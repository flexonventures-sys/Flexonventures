/**
 * Me (PLAY-037 to PLAY-040): name and verified mobile, my player profile, theme, Log out; my entries with
 * status, number, receipt and GST invoice, and Withdraw with the refund the policy gives; what I follow.
 * Receipt and invoice open from the URL (`?receipt=`, `?invoice=`), so a link to someone else's is refused.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, useApiQuery, useChannel, useFollows, useSession, type ApiFailure } from '@/api/hooks';
import { entryStatusCopy, matchCopy, meCopy } from '@/copy/play-match';
import { PARTNER_LINK_RESEND_MINUTES, type EntryView, type Session } from '@/contract';
import { formatCountdown, formatDate, formatPhone, formatTime } from '@/lib/format';
import { formatInr } from '@/lib/money';
import { useTheme, type ThemePreference } from '@/theme';
import { Button, Empty, Icon, Screen, Seg, Tag, Text, TextLink, cx, useHydrated, type TagTone } from '@/ui';

import { categoryLine, clockOf } from '../match/model';
import { useServerNow } from '../shared/clock';

import { EditDetailsSheet } from './EditDetailsSheet';
import { MobileChangeSheet } from './MobileChangeSheet';
import { InvoiceSheet, ReceiptSheet } from './PaperSheets';
import { ProfilePhoto } from './ProfilePhoto';
import { WithdrawSheet } from './WithdrawSheet';

const ACTIVE = new Set(['pending_payment', 'pending_partner', 'pending_review', 'confirmed', 'waitlist']);
const tone: Record<EntryView['status'], TagTone> = {
  confirmed: 'ok',
  pending_partner: 'open',
  pending_review: 'open',
  pending_payment: 'line',
  waitlist: 'line',
  withdrawn: 'default',
  rejected: 'default',
};

export function MeScreen() {
  const router = useRouter();
  const { session } = useSession();
  useEffect(() => {
    if (session === null) router.replace('/play/login');
  }, [session, router]);

  if (!session) {
    return (
      <Screen className="pt-8">
        <Text role="status" tone="muted">
          {meCopy.loading}
        </Text>
      </Screen>
    );
  }
  if (session.role !== 'player') return <NotPlayer session={session} />;
  return <Me session={session} />;
}

function NotPlayer({ session }: { session: Session }) {
  const { switchRole, logout } = useSession();
  const router = useRouter();
  const view = session.role === 'organiser' ? '/organiser/today' : session.role === 'referee' ? '/ref' : '/owner/tie';
  return (
    <Screen className="pt-8">
      <Text variant="title" heading={1}>
        {meCopy.title}
      </Text>
      <Text variant="body" className="mt-3">
        {meCopy.signedInAs(session.displayName, meCopy.roleName[session.role] ?? session.role)} {meCopy.notPlayer}
      </Text>
      {session.availableRoles.includes('player') ? (
        <View className="mt-4 self-start">
          <Button label={meCopy.switchToPlayer} variant="primary" loading={switchRole.isPending} onPress={() => void switchRole.mutateAsync({ role: 'player' })} />
        </View>
      ) : null}
      <View className="mt-4 flex-row flex-wrap gap-3">
        <Button label={meCopy.openMyView[session.role] ?? meCopy.openMyView.organiser!} variant="primary" onPress={() => router.navigate(view)} testID="me-open-view" />
        <Button
          label={meCopy.logOut}
          variant="outline"
          loading={logout.isPending}
          onPress={() => void logout.mutateAsync().catch(() => undefined).then(() => router.replace('/play'))}
          testID="me-logout"
        />
      </View>
    </Screen>
  );
}

function Me({ session }: { session: Session }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ receipt?: string; invoice?: string; withdraw?: string }>();
  const receipt = hydrated && typeof params.receipt === 'string' ? params.receipt : null;
  const invoice = hydrated && typeof params.invoice === 'string' ? params.invoice : null;
  const { logout } = useSession();
  const me = useApiQuery('players', 'getMe');
  const entries = useApiQuery('entries', 'list', { limit: 100 });
  const refunds = useApiQuery('payments', 'listRefunds', { limit: 100 });
  const [withdrawing, setWithdrawing] = useState<EntryView | null>(null);
  const [editing, setEditing] = useState(false);
  const [changingMobile, setChangingMobile] = useState(false);
  const [mobileChanged, setMobileChanged] = useState<string | null>(null);

  // Entry and refund changes reach the player as alerts: read again when one arrives.
  const { refetch: refetchEntries } = entries;
  const { refetch: refetchRefunds } = refunds;
  const onAlert = useCallback(() => {
    void refetchEntries();
    void refetchRefunds();
  }, [refetchEntries, refetchRefunds]);
  useChannel(session.userId ? `alerts:${session.userId}` : null, onAlert);

  const refundOf = useMemo(() => {
    const map = new Map<string, Refund>();
    for (const r of refunds.data?.items ?? []) if (!map.has(r.entryId)) map.set(r.entryId, r);
    return map;
  }, [refunds.data]);

  const out = async () => {
    await logout.mutateAsync().catch(() => undefined);
    router.replace('/play/login');
  };
  const close = () => router.setParams({ receipt: undefined, invoice: undefined });

  const profile = me.data;
  const list = entries.data?.items ?? [];

  return (
    <Screen testID="me-screen" className="pb-16 pt-6">
      <View className="lg:flex-row lg:gap-12">
        <View className="lg:w-[360px]">
          <Text variant="title" heading={1} testID="me-name">
            {profile?.player.name ?? session.displayName}
          </Text>
          {profile?.contact.mobile ? (
            <View className="mt-2 flex-row items-center gap-2">
              <Tag label={meCopy.verifiedMobile} tone="ok" icon="tick" />
              <Text variant="body-strong" numeric testID="me-mobile">
                {formatPhone(profile.contact.mobile)}
              </Text>
            </View>
          ) : null}
          {mobileChanged ? (
            <Text role="status" variant="label" tone="ok" className="mt-2 text-[13.5px]" testID="me-mobile-changed">
              {meCopy.mobile.done(formatPhone(mobileChanged))}
            </Text>
          ) : null}
          {profile ? <ProfilePhoto playerId={profile.player.id} name={profile.player.name} photoUrl={profile.player.photoUrl} /> : null}
          <View className="mt-5 flex-row flex-wrap gap-2.5">
            {session.playerId ? <Button label={meCopy.profile} icon="user" variant="primary" size="sm" onPress={() => router.push(`/play/p/${session.playerId}`)} testID="me-profile" /> : null}
            {profile ? <Button label={meCopy.editDetails} variant="outline" size="sm" onPress={() => setEditing(true)} testID="me-edit" /> : null}
            {profile ? (
              <Button
                label={meCopy.mobile.action}
                variant="outline"
                size="sm"
                onPress={() => {
                  setMobileChanged(null);
                  setChangingMobile(true);
                }}
                testID="me-change-mobile"
              />
            ) : null}
            <Button label={meCopy.logOut} variant="outline" size="sm" loading={logout.isPending} onPress={() => void out()} testID="me-logout" />
          </View>
          <ThemeChoice />
          <Following />
        </View>

        <View className="min-w-0 flex-1">
          <View className="mt-9 flex-row items-end justify-between border-b-2 border-text pb-2 lg:mt-3">
            <Text variant="section" heading={2}>
              {meCopy.entries}
            </Text>
            <Text variant="meta" tone="muted" className="pb-1">
              {list.length > 0 ? String(list.length) : ''}
            </Text>
          </View>
          {entries.isPending ? (
            <Text role="status" tone="muted" className="mt-4">
              {meCopy.loading}
            </Text>
          ) : entries.isError ? (
            <View className="mt-4">
              <Empty icon="warn" message={meCopy.error} actionLabel={meCopy.retry} onAction={() => void entries.refetch()} />
            </View>
          ) : list.length === 0 ? (
            <View className="mt-4" testID="me-no-entries">
              <Empty icon="cup" message={meCopy.noEntries} actionLabel={meCopy.findTournament} onAction={() => router.push('/play/tournaments')} />
            </View>
          ) : (
            <View className="md:-mx-3 md:flex-row md:flex-wrap">
              {list.map((e) => (
                <View key={e.id} className="md:w-1/2 md:px-3 2xl:w-1/3">
                  <EntryCard entry={e} refund={refundOf.get(e.id) ?? null} canWithdraw={e.tournamentStatus === 'upcoming'} onWithdraw={() => setWithdrawing(e)} />
                </View>
              ))}
            </View>
          )}
        </View>
      </View>

      {receipt ? <ReceiptSheet paymentId={receipt} onClose={close} /> : null}
      {invoice ? <InvoiceSheet paymentId={invoice} onClose={close} /> : null}
      {withdrawing ? <WithdrawSheet entry={withdrawing} onClose={() => setWithdrawing(null)} /> : null}
      {editing && profile ? <EditDetailsSheet name={profile.player.name} area={profile.player.area} onClose={() => setEditing(false)} /> : null}
      {changingMobile && profile ? (
        <MobileChangeSheet
          current={profile.contact.mobile ?? ''}
          onClose={() => setChangingMobile(false)}
          onChanged={(mobile) => {
            setChangingMobile(false);
            setMobileChanged(mobile);
          }}
        />
      ) : null}
    </Screen>
  );
}

function ThemeChoice() {
  const { preference, setPreference } = useTheme();
  return (
    <View className="mt-8">
      <Text variant="label-strong" className="mb-2">
        {meCopy.theme}
      </Text>
      <Seg<ThemePreference>
        options={(['light', 'dark', 'system'] as const).map((p) => ({ value: p, label: meCopy.themes[p] }))}
        value={preference}
        onChange={setPreference}
        accessibilityLabel={meCopy.theme}
        testID="me-theme"
      />
    </View>
  );
}

type Refund = { amountPaise: number; status: 'requested' | 'processed' | 'declined' };

// Withdraw only before a tournament starts (`tournamentStatus`): a live or finished one has nothing left to withdraw from.
function EntryCard({ entry, refund, canWithdraw, onWithdraw }: { entry: EntryView; refund: Refund | null; canWithdraw: boolean; onWithdraw: () => void }) {
  const router = useRouter();
  const status = entry.status === 'waitlist' ? meCopy.waitlist(entry.waitlistPosition) : entryStatusCopy[entry.status];
  const names = entry.teamName ?? entry.players.map((p) => p.name).join(' and ');
  return (
    <View testID={`entry-${entry.number}`} className="border-b border-line-soft py-4">
      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1">
          <TextLink label={entry.tournamentName} onPress={() => router.push(`/play/t/${entry.tournamentId}`)} accessibilityLabel={`${meCopy.open}: ${entry.tournamentName}`} testID={`entry-open-${entry.number}`} />
          <Text variant="body-strong" className="mt-1">
            {entry.categoryName}
          </Text>
          <Text variant="meta" tone="muted" className="mt-0.5">
            {names}
          </Text>
        </View>
        <Text variant="display-xs" tone="muted" testID={`entry-number-${entry.number}`}>
          {meCopy.entryNumber(entry.number)}
        </Text>
      </View>
      <View className="mt-2.5 flex-row flex-wrap items-center gap-2">
        <Tag label={status} tone={tone[entry.status]} testID={`entry-status-${entry.number}`} />
        {entry.status === 'pending_partner' && entry.partnerInvite && !entry.partnerInvite.confirmedAt ? <PartnerHold holdUntil={entry.partnerInvite.holdUntil} testID={`entry-hold-${entry.number}`} /> : null}
        {entry.status === 'pending_partner' && entry.partnerInvite && !entry.partnerInvite.confirmedAt && entry.paymentId ? (
          <ResendPartnerLink entryId={entry.id} invite={entry.partnerInvite} testID={`entry-resend-${entry.number}`} />
        ) : null}
        {refund ? (
          <Text variant="meta-strong" tone={refund.status === 'processed' ? 'ok' : 'muted'} testID={`entry-refund-${entry.number}`}>
            {refund.amountPaise > 0 || refund.status !== 'requested' ? meCopy.refundLine(formatInr(refund.amountPaise), refund.status) : meCopy.refundAsked}
          </Text>
        ) : null}
      </View>
      <View className={cx('mt-3 flex-row flex-wrap gap-2')}>
        {entry.paymentId ? (
          <>
            <Button label={meCopy.receipt} variant="secondary" size="sm" onPress={() => router.setParams({ receipt: entry.paymentId ?? undefined })} testID={`entry-receipt-${entry.number}`} />
            <Button label={meCopy.invoice} variant="secondary" size="sm" onPress={() => router.setParams({ invoice: entry.paymentId ?? undefined })} testID={`entry-invoice-${entry.number}`} />
          </>
        ) : null}
        {canWithdraw && ACTIVE.has(entry.status) ? <Button label={meCopy.withdraw} variant="ghost" size="sm" onPress={onWithdraw} testID={`entry-withdraw-${entry.number}`} /> : null}
      </View>
    </View>
  );
}

/** PLAY-046: the time left on the partner hold, counted on the backend's clock (`system.now`). */
function PartnerHold({ holdUntil, testID }: { holdUntil: string; testID: string }) {
  const now = useServerNow(1000);
  const left = now === null ? null : Date.parse(holdUntil) - now;
  return (
    <View testID={testID} className="w-full flex-row items-center gap-2 pt-1">
      <Icon name="time" size={16} tone="muted" />
      <Text variant="meta-strong" numeric testID={`${testID}-left`}>
        {left === null ? meCopy.hold.until(`${formatDate(holdUntil)}, ${formatTime(holdUntil)}`) : left > 0 ? meCopy.hold.left(formatCountdown(left)) : meCopy.hold.over}
      </Text>
      {left !== null && left > 0 ? (
        <Text variant="meta" tone="muted">
          {`(${meCopy.hold.until(`${formatDate(holdUntil)}, ${formatTime(holdUntil)}`)})`}
        </Text>
      ) : null}
    </View>
  );
}

type Invite = NonNullable<EntryView['partnerInvite']>;

/**
 * PLAY-046 steps 2 and 3: send the partner link again (`entries.resendPartnerLink`), to the same mobile with
 * the same hold; then it waits `PARTNER_LINK_RESEND_MINUTES`, counted on the backend's clock.
 */
function ResendPartnerLink({ entryId, invite, testID }: { entryId: string; invite: Invite; testID: string }) {
  const resend = useApiMutation('entries', 'resendPartnerLink');
  const now = useServerNow(1000);
  const [note, setNote] = useState<{ text: string; tone: 'ok' | 'live' } | null>(null);
  const availableAt = invite.resendAvailableAt ? Date.parse(invite.resendAvailableAt) : null;
  const wait = availableAt !== null && now !== null ? availableAt - now : 0;
  const waiting = availableAt !== null && (now === null || wait > 0);
  const label = waiting ? meCopy.hold.resendIn(formatCountdown(Math.max(wait, 0))) : meCopy.hold.resend;

  const send = async () => {
    setNote(null);
    try {
      await resend.mutateAsync({ entryId });
      setNote({ text: meCopy.hold.resent(formatPhone(invite.mobile), PARTNER_LINK_RESEND_MINUTES), tone: 'ok' });
    } catch (e) {
      const f = e as ApiFailure;
      const retryAt = typeof f.params?.retryAt === 'string' ? f.params.retryAt : null;
      setNote({ text: f.code === 'rate_limited' && retryAt ? meCopy.hold.resendWait(formatTime(retryAt)) : f.code === 'network' ? meCopy.hold.resendOffline : meCopy.hold.resendFailed, tone: 'live' });
    }
  };

  return (
    <View className="w-full gap-1.5 pt-1" testID={testID}>
      <View className="self-start">
        <Button
          label={label}
          icon="arrow"
          variant="secondary"
          size="sm"
          disabled={waiting}
          loading={resend.isPending}
          onPress={() => void send()}
          accessibilityLabel={waiting ? meCopy.hold.resendWaitLabel(formatCountdown(Math.max(wait, 0))) : meCopy.hold.resendLabel(invite.name)}
          testID={`${testID}-button`}
        />
      </View>
      {note ? (
        <Text role={note.tone === 'live' ? 'alert' : 'status'} variant="meta-strong" tone={note.tone} testID={`${testID}-note`}>
          {note.text}
        </Text>
      ) : null}
    </View>
  );
}

function Following() {
  const { follows, unfollow } = useFollows();
  const empty = follows.matchIds.length === 0 && follows.tournaments.length === 0;
  return (
    <View className="mt-9" testID="me-following">
      <View className="border-b-2 border-text pb-2">
        <Text variant="section" heading={2}>
          {meCopy.following}
        </Text>
      </View>
      {empty ? (
        <Text variant="body-sm" tone="muted" className="mt-3" testID="me-following-empty">
          {meCopy.followingEmpty}
        </Text>
      ) : null}
      {follows.matchIds.map((id) => (
        <FollowedMatch key={id} matchId={id} onUnfollow={() => void unfollow({ type: 'match', matchId: id })} />
      ))}
      {follows.tournaments.map((t) => (
        <FollowedTournament key={t.tournamentId} tournamentId={t.tournamentId} categories={t.categories} onUnfollow={() => void unfollow({ type: 'tournament', tournamentId: t.tournamentId })} />
      ))}
    </View>
  );
}

function FollowRow({ title, meta, onOpen, onUnfollow, testID }: { title: string; meta: string; onOpen: () => void; onUnfollow: () => void; testID: string }) {
  return (
    <View testID={testID} className="flex-row items-center gap-3 border-b border-line-soft py-3">
      <View className="min-w-0 flex-1">
        <TextLink label={title} onPress={onOpen} testID={`${testID}-open`} />
        <Text variant="meta" tone="muted" className="mt-0.5">
          {meta}
        </Text>
      </View>
      <Button label={meCopy.unfollow} variant="outline" size="sm" accessibilityLabel={meCopy.unfollowLabel(title)} onPress={onUnfollow} testID={`${testID}-unfollow`} />
    </View>
  );
}

function FollowedMatch({ matchId, onUnfollow }: { matchId: string; onUnfollow: () => void }) {
  const router = useRouter();
  const q = useApiQuery('matches', 'get', { matchId });
  const m = q.data;
  if (!m) return null;
  const names = `${m.sideNames[0] ?? '—'} v ${m.sideNames[1] ?? '—'}`;
  const when = m.status === 'live' ? matchCopy.live : m.status === 'completed' ? matchCopy.final : clockOf(m.scheduledAt);
  return <FollowRow testID={`follow-match-${m.id}`} title={names} meta={`${when}, ${matchCopy.court(m.court)}. ${categoryLine(m)}`} onOpen={() => router.push(`/play/match/${m.id}`)} onUnfollow={onUnfollow} />;
}

function FollowedTournament({ tournamentId, categories, onUnfollow }: { tournamentId: string; categories: 'all' | readonly string[]; onUnfollow: () => void }) {
  const router = useRouter();
  const q = useApiQuery('tournaments', 'get', { tournamentId });
  const t = q.data;
  if (!t) return null;
  const chosen = categories === 'all' ? meCopy.allCategories : t.categories.filter((c) => categories.includes(c.id)).map((c) => c.name).join(', ');
  return <FollowRow testID={`follow-tournament-${t.id}`} title={t.name} meta={chosen} onOpen={() => router.push(`/play/t/${t.id}`)} onUnfollow={onUnfollow} />;
}
