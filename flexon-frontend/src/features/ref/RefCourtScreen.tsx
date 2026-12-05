/**
 * `/ref/court/[n]`: the referee's court (C-33). With no session it asks for the court's PIN; a referee of
 * another court is told this is not their court; otherwise it shows the live match's scorer, the locked
 * state (the next match is not started yet) or "Nothing to score on this court". After a confirm the
 * referee stays here and sees the next match; when the organiser starts it, its scorer opens by itself.
 */
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useCourtMatch, useSession } from '@/api/hooks';
import { refLoginCopy, scorerCopy as copy } from '@/copy/ref';
import type { MatchView, Session } from '@/contract';
import { formatDate, formatTime, formatWhen } from '@/lib/format';
import { Button, Text, useHydrated } from '@/ui';

import { useTicker } from './device';
import { Header } from './parts';
import { PinForm } from './PinForm';
import { Scorer } from './Scorer';
import { MenuSheet } from './sheets';
import { fullLine, roundText, sideName } from './model';

export function RefCourtScreen() {
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ n?: string; from?: string }>();
  // Static export: the shared [n] shell must not render the court on the first pass (CLAUDE.md rule 11).
  const court = hydrated && typeof params.n === 'string' ? Number(params.n) : NaN;
  if (!Number.isInteger(court) || court < 1) return <Blank />;
  return <Court key={court} court={court} from={backTo(params.from)} />;
}

/** Where an organiser who opened the scorer from Today or match control goes back to (`?from=`, REF-011). Organiser paths only. */
function backTo(from: string | undefined): string | null {
  return typeof from === 'string' && /^\/organiser\/[\w/-]*$/.test(from) ? from : null;
}

function Blank() {
  return (
    <View className="flex-1 bg-slab" testID="ref-loading">
      <Text variant="body" tone="on-slab-muted" role="status" className="p-6">
        {copy.loading}
      </Text>
    </View>
  );
}

function useLogOut() {
  const router = useRouter();
  const { logout } = useSession();
  return {
    busy: logout.isPending,
    run: () =>
      void logout
        .mutateAsync(undefined)
        .catch(() => undefined)
        .then(() => router.replace('/ref')),
  };
}

function Court({ court, from }: { court: number; from: string | null }) {
  const { session } = useSession();
  if (session === undefined) return <Blank />;
  if (!session || (session.role !== 'referee' && session.role !== 'organiser')) return <PinGate court={court} />;
  if (session.role === 'referee' && session.court !== court) return <NotYours court={court} own={session.court} />;
  return <CourtView court={court} session={session} from={from} />;
}

/** The PIN for this court, asked in place (no session, or the session ended). */
function PinGate({ court, expired = false }: { court: number; expired?: boolean }) {
  return (
    <ScrollView className="flex-1 bg-bg" contentContainerClassName="px-4 pb-10 pt-8 md:px-6" testID="ref-gate">
      <View className="w-full max-w-[560px] gap-5 self-center">
        <Text variant="title" heading={1}>
          {refLoginCopy.gateTitle(court)}
        </Text>
        <Text variant="body" tone={expired ? 'live' : 'muted'} role={expired ? 'alert' : undefined} testID={expired ? 'ref-gate-expired' : undefined}>
          {expired ? refLoginCopy.expired : refLoginCopy.gateLead(court)}
        </Text>
        <PinForm court={court} onLoggedIn={() => undefined} />
        <Text variant="body-sm" tone="muted">
          {refLoginCopy.only}
        </Text>
      </View>
    </ScrollView>
  );
}

function NotYours({ court, own }: { court: number; own: number | null }) {
  const router = useRouter();
  const out = useLogOut();
  return (
    <ScrollView className="flex-1 bg-bg" contentContainerClassName="px-4 pb-10 pt-8 md:px-6" testID="ref-not-yours">
      <View className="w-full max-w-[560px] gap-4 self-center">
        <Text variant="title" heading={1}>
          {copy.notYours(own ?? court)}
        </Text>
        <Text variant="body" role="alert">
          {copy.notYoursBody(court, own ?? court)}
        </Text>
        <View className="flex-row flex-wrap gap-3">
          {own !== null ? <Button label={copy.toOwn(own)} variant="primary" onPress={() => router.replace(`/ref/court/${own}`)} testID="ref-to-own" /> : null}
          <Button label={copy.logOut} variant="outline" onPress={out.run} loading={out.busy} testID="ref-logout" />
        </View>
      </View>
    </ScrollView>
  );
}

function CourtView({ court, session, from }: { court: number; session: Session; from: string | null }) {
  const router = useRouter();
  const out = useLogOut();
  // The court's match is kept on the device by the API layer, so the scorer opens after a reload with no signal (REF-007).
  const { match: kept, isCached, query } = useCourtMatch(court);
  const data = query.data;
  const current = data?.current ?? null;
  const failed = query.error ?? (query.failureCount > 0 ? query.failureReason : null);
  const offline = !data && isCached && failed && failed.code !== 'unauthenticated' && failed.code !== 'forbidden' ? kept : null;
  const close = (fallback: string) => router.push((from ?? fallback) as Href);
  const currentId = current?.id ?? offline?.id ?? null;
  // The match the scorer is on stays on screen after it is confirmed, until a new one goes live here.
  const [shown, setShown] = useState<{ id: string; gen: number } | null>(null);
  if (currentId && currentId !== shown?.id) setShown({ id: currentId, gen: 0 });
  const [menu, setMenu] = useState(false);
  const now = useTicker(false);

  if (query.error?.code === 'unauthenticated') return <PinGate court={court} expired />;
  if (query.error?.code === 'forbidden') return <NotYours court={court} own={session.court} />;

  if (shown) {
    return (
      <Scorer
        key={`${shown.id}:${shown.gen}`}
        matchId={shown.id}
        fallback={offline?.id === shown.id ? offline : current?.id === shown.id ? current : null}
        court={court}
        session={session}
        next={data?.next ?? null}
        onLogOut={out.run}
        loggingOut={out.busy}
        onClose={(id) => close(`/organiser/match/${id}`)}
        onRetake={() => setShown((s) => (s ? { id: s.id, gen: s.gen + 1 } : s))}
      />
    );
  }

  const isReferee = session.role === 'referee';
  const header = <Header title={copy.courtOnly(court)} sub={data?.refereeName ?? ''} status={null} onMenu={() => setMenu(true)} menuLabel={isReferee ? copy.close : copy.closeOrganiser} />;
  const menuSheet = (
    <MenuSheet visible={menu} onClose={() => setMenu(false)} savedCount={0} isOrganiser={!isReferee} onLogOut={out.run} onCloseScorer={() => close('/organiser/today')} busy={out.busy} />
  );

  if (!data) {
    return (
      <View className="flex-1 bg-slab">
        {header}
        <View className="gap-3 p-6" testID={query.isPending ? 'ref-loading' : 'ref-error'}>
          <Text variant="body" tone="on-slab" role="status">
            {query.isPending ? copy.loading : copy.error}
          </Text>
          {query.isPending ? null : <Button label={copy.retry} variant="yellow" onPress={() => void query.refetch()} testID="ref-retry" />}
        </View>
        {menuSheet}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-slab">
      {header}
      <ScrollView className="flex-1" contentContainerClassName="px-4 py-8 md:px-6">
        <View className="w-full max-w-[640px] gap-4 self-center">
          {/* Only today's next match locks the court; a later day's is shown as what comes next (C-33: the session is for the day). */}
          {data.next && formatDate(data.next.scheduledAt) === formatDate(new Date(now).toISOString()) ? (
            <Locked court={court} next={data.next} />
          ) : (
            <EmptyCourt later={data.next ? formatWhen(data.next.scheduledAt, new Date(now).toISOString()) : null} />
          )}
        </View>
      </ScrollView>
      <View className="px-4 pb-4 md:px-6">
        <View className="w-full max-w-[640px] self-center">
          <Button label={isReferee ? copy.logOut : copy.closeScorer} variant="slab" fullWidth onPress={isReferee ? out.run : () => close('/organiser/today')} loading={out.busy} testID={isReferee ? 'ref-logout' : 'ref-close-scorer'} />
        </View>
      </View>
      {menuSheet}
    </View>
  );
}

function Locked({ court, next }: { court: number; next: MatchView }) {
  const time = formatTime(next.scheduledAt);
  return (
    <View className="gap-4" testID="ref-locked-state">
      <Text variant="display-lg" tone="on-slab" heading={2}>
        {copy.lockedTitle(court)}
      </Text>
      <Text variant="body-lg" tone="on-slab" role="status" testID="ref-locked-body">
        {copy.lockedBody(court, time)}
      </Text>
      <View className="gap-1 border border-slab-line bg-slab-2 p-4" testID="ref-locked-match">
        <Text variant="meta-strong" tone="on-slab-muted">
          {`${next.categoryName}, ${roundText(next.round)}`}
        </Text>
        <Text variant="body-strong" tone="on-slab">
          {fullLine(next, 0)}
        </Text>
        <Text variant="meta" tone="on-slab-muted">
          v
        </Text>
        <Text variant="body-strong" tone="on-slab">
          {fullLine(next, 1)}
        </Text>
        <Text variant="meta" tone="on-slab-muted" className="mt-1">
          {`${sideName(next, 0)} v ${sideName(next, 1)}, ${time}`}
        </Text>
      </View>
    </View>
  );
}

function EmptyCourt({ later }: { later: string | null }) {
  return (
    <View className="gap-3" testID="ref-empty">
      <Text variant="display-lg" tone="on-slab" heading={2}>
        {copy.empty}
      </Text>
      <Text variant="body" tone="on-slab-muted">
        {copy.emptyBody}
      </Text>
      {later ? (
        <Text variant="body" tone="on-slab" testID="ref-empty-later">
          {copy.emptyLater(later)}
        </Text>
      ) : null}
    </View>
  );
}
