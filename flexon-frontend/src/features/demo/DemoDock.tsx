/**
 * D-27: the Demo dock. A small "Demo" button, bottom-left (in the scorer's header on the referee's court), that
 * opens a sheet: who you are (one-tap logins through the real login flow and the mock's demo code helper),
 * every view to jump to, and the matchday controls of the mock (ticker, clock, reset). Mock builds only:
 * `index.tsx` keeps it out of a Supabase bundle, and `dockPlacement` shows it only on the mock.
 */
import { usePathname, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type ApiFailure, useApi, useApiQuery, useSession } from '@/api/hooks';
import { useDemoControls } from '@/api/hooks/demo';
import type { RequestCodeInput } from '@/contract';
import { demo } from '@/copy/demo';
import { formatTime } from '@/lib/format';
import { breakpoints } from '@/theme';
import { Button, Icon, PressScale, Seg, Sheet, Text, useHydrated } from '@/ui';

import { dockPlacement } from './visibility';

export type DemoDockProps = { where: 'float' | 'header' };

const AARAV = '+919830012345';
const ORGANISER_EMAIL = 'ops@flexonventures.in';
const COURTS = ['1', '2', '3', '4'] as const;
type Court = (typeof COURTS)[number];
type Who = 'visitor' | 'player' | 'owner' | 'organiser' | 'referee';
const TABS = ['overview', 'registration', 'players', 'draw', 'schedule'] as const;

type Link = { label: string; href: string; testID: string };

function groups(liveMatchId: string | null, court: Court): { title: string; links: Link[] }[] {
  const live = liveMatchId ?? 'm105';
  return [
    {
      title: demo.go.flexon,
      links: [
        { label: demo.views.home, href: '/', testID: 'home' },
        { label: demo.views.builds, href: '/builds', testID: 'builds' },
        { label: demo.views.events, href: '/events', testID: 'events' },
        { label: demo.views.venues, href: '/venues', testID: 'venues' },
      ],
    },
    {
      title: demo.go.play,
      links: [
        { label: demo.views.playHome, href: '/play', testID: 'play' },
        { label: demo.views.matches, href: '/play/matches', testID: 'play-matches' },
        { label: demo.views.liveMatch, href: `/play/match/${live}`, testID: 'play-live-match' },
        { label: demo.views.tournaments, href: '/play/tournaments', testID: 'play-tournaments' },
        { label: demo.views.kolkataOpen, href: '/play/t/kol26', testID: 'play-kolkata' },
        { label: demo.views.diwaliEntry, href: '/play/enter/diwali', testID: 'play-diwali-entry' },
        { label: demo.views.players, href: '/play/players', testID: 'play-players' },
        { label: demo.views.profile, href: '/play/p/as', testID: 'play-profile' },
        { label: demo.views.alerts, href: '/play/alerts', testID: 'play-alerts' },
        { label: demo.views.rules, href: '/play/rules', testID: 'play-rules' },
        { label: demo.views.me, href: '/play/me', testID: 'play-me' },
      ],
    },
    {
      title: demo.go.organiser,
      links: [
        { label: demo.views.today, href: '/organiser/today', testID: 'org-today' },
        { label: demo.views.board, href: '/organiser/board', testID: 'org-board' },
        { label: demo.views.matchControl, href: `/organiser/match/${live}`, testID: 'org-match' },
        {
          label: demo.views.orgTournaments,
          href: '/organiser/tournaments',
          testID: 'org-tournaments',
        },
        { label: demo.views.wizard, href: '/organiser/new', testID: 'org-new' },
        ...TABS.map((tab) => ({
          label: demo.views.tab(demo.views.tabs[tab]),
          href: `/organiser/t/kol26?tab=${tab}`,
          testID: `org-tab-${tab}`,
        })),
        { label: demo.views.entries, href: '/organiser/entries', testID: 'org-entries' },
        { label: demo.views.setup, href: '/organiser/setup', testID: 'org-setup' },
        { label: demo.views.directory, href: '/organiser/players', testID: 'org-players' },
      ],
    },
    {
      title: demo.go.referee,
      links: [
        {
          label: demo.views.scorer(Number(court)),
          href: `/ref/court/${court}`,
          testID: 'ref-scorer',
        },
      ],
    },
    {
      title: demo.go.owner,
      links: [
        { label: demo.views.nextTie, href: '/owner/tie', testID: 'owner-tie' },
        { label: demo.views.lineup, href: '/owner/lineup', testID: 'owner-lineup' },
        { label: demo.views.squad, href: '/owner/squad', testID: 'owner-squad' },
        { label: demo.views.fixtures, href: '/owner/fixtures', testID: 'owner-fixtures' },
        { label: demo.views.payments, href: '/owner/payments', testID: 'owner-payments' },
      ],
    },
  ];
}

function Heading({ children }: { children: string }) {
  return (
    <Text variant="overline" tone="muted" heading={2} className="mb-2 mt-6">
      {children}
    </Text>
  );
}

/** One-tap logins through the same flow a person uses: ask for a code, read it from the demo helper, send it. */
function useBeSomeone() {
  const { session, requestCode, verifyCode, loginReferee, logout, demoCodeHint } = useSession();
  const [pending, setPending] = useState<Who | null>(null);
  const [error, setError] = useState<string | null>(null);

  const withCode = useCallback(
    async (input: RequestCodeInput) => {
      const request = await requestCode.mutateAsync(input);
      const hint = demoCodeHint
        ? await demoCodeHint({ kind: 'login_code', requestId: request.id })
        : null;
      if (!hint?.ok) throw new Error(demo.be.failed);
      await verifyCode.mutateAsync({ requestId: request.id, code: hint.data.code });
    },
    [requestCode, verifyCode, demoCodeHint],
  );

  const become = useCallback(
    async (who: Who, court: Court): Promise<boolean> => {
      setPending(who);
      setError(null);
      try {
        if (who === 'visitor') {
          if (session) await logout.mutateAsync(undefined);
        } else if (who === 'player')
          await withCode({ channel: 'whatsapp', role: 'player', mobile: AARAV });
        else if (who === 'owner')
          await withCode({ channel: 'whatsapp', role: 'owner', mobile: AARAV });
        else if (who === 'organiser')
          await withCode({ channel: 'email', role: 'organiser', email: ORGANISER_EMAIL });
        else {
          const hint = demoCodeHint
            ? await demoCodeHint({ kind: 'court_pin', court: Number(court) })
            : null;
          if (!hint?.ok) throw new Error(demo.be.failed);
          await loginReferee.mutateAsync({ court: Number(court), pin: hint.data.code });
        }
        return true;
      } catch (e) {
        setError((e as ApiFailure | Error).message || demo.be.failed);
        return false;
      } finally {
        setPending(null);
      }
    },
    [session, logout, withCode, demoCodeHint, loginReferee],
  );

  const who = !session
    ? demo.visitorName
    : session.role === 'referee'
      ? `${demo.be.referee}, ${demo.be.refereeDetail(session.court ?? 1)}`
      : `${session.displayName} (${roleName(session.role)})`;
  return { become, pending, error, who };
}

const roleName = (role: 'player' | 'owner' | 'organiser' | 'referee') =>
  ({
    player: demo.be.player,
    owner: demo.be.owner,
    organiser: demo.be.organiser,
    referee: demo.be.referee,
  })[role].toLowerCase();

const HOME_OF: Record<Who, (court: Court) => string> = {
  visitor: () => '/play',
  player: () => '/play/me',
  owner: () => '/owner/tie',
  organiser: () => '/organiser/today',
  referee: (court) => `/ref/court/${court}`,
};

function DemoSheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const demoControls = useDemoControls();
  const { become, pending, error, who } = useBeSomeone();
  const [court, setCourt] = useState<Court>('1');
  const [state, setState] = useState<{ time: string; isOn: boolean } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const live = useApiQuery('matches', 'list', { status: 'live', limit: 1 }, { live: false });
  const liveMatchId = live.data?.items[0]?.id ?? null;

  // The clock and the ticker as the mock has them, read when the sheet opens and after each control.
  const [reads, setReads] = useState(0);
  useEffect(() => {
    if (!demoControls) return;
    let alive = true;
    void Promise.all([
      demoControls.controls.clock.now(),
      demoControls.controls.ticker.state(),
    ]).then(([now, ticker]) => {
      if (alive) setState({ time: formatTime(now), isOn: ticker.isOn && !ticker.isPaused });
    });
    return () => {
      alive = false;
    };
  }, [demoControls, reads]);

  const go = (href: string) => {
    onClose();
    router.push(href as Href);
  };
  const be = async (next: Who) => {
    if (await become(next, court)) go(HOME_OF[next](court));
  };
  const act = async (key: string, run: () => Promise<void>, message: string) => {
    setBusy(key);
    setDone(null);
    try {
      await run();
      setDone(message);
      setReads((n) => n + 1);
    } finally {
      setBusy(null);
    }
  };

  const people: { who: Who; label: string; detail: string }[] = [
    { who: 'visitor', label: demo.be.visitor, detail: demo.be.visitorDetail },
    { who: 'player', label: demo.be.player, detail: 'Aarav Sen' },
    { who: 'owner', label: demo.be.owner, detail: demo.be.ownerDetail },
    { who: 'organiser', label: demo.be.organiser, detail: 'S. Mukherjee' },
    { who: 'referee', label: demo.be.referee, detail: demo.be.refereeDetail(Number(court)) },
  ];

  return (
    <Sheet visible onClose={onClose} title={demo.title} testID="demo-sheet">
      <Text variant="body-sm" tone="muted" testID="demo-intro">
        {demo.intro}
      </Text>
      <Text variant="label-strong" className="mt-3" role="status" testID="demo-who">
        {demo.you(who)}
      </Text>

      <Heading>{demo.be.title}</Heading>
      <View className="gap-2" role="list">
        {people.map((p) => (
          <View key={p.who} role="listitem">
            <Button
              label={`${p.label}: ${p.detail}`}
              variant="outline"
              size="sm"
              fullWidth
              loading={pending === p.who}
              disabled={pending !== null && pending !== p.who}
              onPress={() => void be(p.who)}
              testID={`demo-be-${p.who}`}
            />
          </View>
        ))}
      </View>
      <View className="mt-3 gap-1.5">
        <Text variant="label" tone="muted" nativeID="demo-court-label">
          {demo.be.court}
        </Text>
        <Seg
          options={COURTS.map((c) => ({ value: c, label: demo.be.courtOption(Number(c)) }))}
          value={court}
          onChange={setCourt}
          accessibilityLabel={demo.be.court}
          testID="demo-court"
        />
      </View>
      {error ? (
        <Text role="alert" variant="label" tone="live" className="mt-3" testID="demo-error">
          {error}
        </Text>
      ) : null}

      <Heading>{demo.go.title}</Heading>
      <Text variant="meta" tone="muted">
        {demo.go.needsLogin}
      </Text>
      {groups(liveMatchId, court).map((group) => (
        <View key={group.title} className="mt-3" role="group" accessibilityLabel={group.title}>
          <Text variant="label-strong" className="mb-1.5">
            {group.title}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {group.links.map((link) => (
              <Button
                key={link.testID}
                label={link.label}
                variant="secondary"
                size="sm"
                onPress={() => go(link.href)}
                testID={`demo-go-${link.testID}`}
              />
            ))}
          </View>
        </View>
      ))}

      {demoControls ? (
        <>
          <Heading>{demo.matchday.title}</Heading>
          <Text variant="body-strong" numeric testID="demo-state">
            {state
              ? `${demo.matchday.clock(state.time)}. ${state.isOn ? demo.matchday.tickerOn : demo.matchday.tickerOff}`
              : ' '}
          </Text>
          <View className="mt-2 flex-row flex-wrap gap-2">
            {state?.isOn ? (
              <Button
                label={demo.matchday.pause}
                variant="outline"
                size="sm"
                icon="time"
                loading={busy === 'ticker'}
                onPress={() =>
                  void act(
                    'ticker',
                    () => demoControls.controls.ticker.disable(),
                    demo.matchday.done.paused,
                  )
                }
                testID="demo-ticker"
              />
            ) : (
              <Button
                label={demo.matchday.play}
                variant="outline"
                size="sm"
                icon="play"
                loading={busy === 'ticker'}
                onPress={() =>
                  void act(
                    'ticker',
                    async () => {
                      demoControls.controls.ticker.resume();
                      await demoControls.controls.ticker.enable();
                    },
                    demo.matchday.done.playing,
                  )
                }
                testID="demo-ticker"
              />
            )}
            <Button
              label={demo.matchday.step}
              variant="outline"
              size="sm"
              loading={busy === 'step'}
              onPress={() =>
                void act(
                  'step',
                  () => demoControls.controls.ticker.step(5),
                  demo.matchday.done.stepped,
                )
              }
              testID="demo-step"
            />
            <Button
              label={demo.matchday.jump}
              variant="outline"
              size="sm"
              loading={busy === 'jump'}
              onPress={() =>
                void act(
                  'jump',
                  async () => {
                    await demoControls.controls.clock.advance(30 * 60_000);
                    await demoControls.refresh();
                  },
                  demo.matchday.done.jumped,
                )
              }
              testID="demo-jump"
            />
          </View>
          <View className="mt-4 gap-2">
            {confirmReset ? (
              <Text variant="meta" tone="muted">
                {demo.matchday.resetNote}
              </Text>
            ) : null}
            <View className="flex-row">
              <Button
                label={confirmReset ? demo.matchday.resetConfirm : demo.matchday.reset}
                variant={confirmReset ? 'danger' : 'ghost'}
                size="sm"
                icon="undo"
                loading={busy === 'reset'}
                onPress={() => {
                  if (!confirmReset) return setConfirmReset(true);
                  void act(
                    'reset',
                    async () => {
                      await demoControls.controls.reset();
                      await demoControls.forget();
                      setConfirmReset(false);
                    },
                    demo.matchday.done.reset,
                  );
                }}
                testID="demo-reset"
              />
            </View>
          </View>
          {done ? (
            <Text variant="label" tone="ok" role="status" className="mt-3" testID="demo-done">
              {done}
            </Text>
          ) : null}
        </>
      ) : null}
      <View className="h-6" />
    </Sheet>
  );
}

export function DemoDock({ where }: DemoDockProps) {
  const pathname = usePathname();
  const client = useApi();
  // Not `useSession()`: this sits in the root layout, and a session read there lands before the views under it
  // have hydrated, which then render differently from the static HTML (React error 418).
  const demoCodeHint = client.auth.demoCodeHint;
  const hydrated = useHydrated();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const shown =
    hydrated &&
    dockPlacement({
      adapter: client.adapter,
      hasDemoHelper: demoCodeHint !== undefined,
      pathname,
    }) === where;
  // Below lg a toast spans the width over the tab bar, where the floating dock sits: ask `ToastLayer` to sit above it.
  const lift = shown && where === 'float' && width < breakpoints.lg;
  useEffect(() => {
    if (!lift || typeof document === 'undefined') return undefined;
    const root = document.documentElement;
    root.style.setProperty('--toast-lift', '48px');
    return () => {
      root.style.removeProperty('--toast-lift');
    };
  }, [lift]);
  if (!shown) return null;

  // A phone's scorer header holds the close control, the court and category, and the connection pill: there the
  // dock is the gear alone (44 px), so the referee's title is not squeezed by a demo-only control (REF-003).
  const button =
    where === 'header' && width < breakpoints.md ? (
      <PressScale
        role="button"
        accessibilityLabel={demo.openLabel}
        onPress={() => setOpen(true)}
        testID="demo-dock"
        className="h-11 w-11 items-center justify-center rounded-full bg-slab-2"
      >
        <Icon name="gear" size={18} tone="on-slab" />
      </PressScale>
    ) : (
      <Button
        label={demo.open}
        accessibilityLabel={demo.openLabel}
        variant={where === 'header' ? 'slab' : 'primary'}
        size="sm"
        icon={where === 'header' ? 'gear' : undefined}
        onPress={() => setOpen(true)}
        testID="demo-dock"
      />
    );
  return (
    <>
      {where === 'float' ? (
        // Clear of the phone tab bar (60 px) and, from lg, of the side rail's footer lines.
        <View
          pointerEvents="box-none"
          className="absolute left-3 lg:left-4"
          style={{ bottom: insets.bottom }}
        >
          <View className="mb-[72px] opacity-90">{button}</View>
        </View>
      ) : (
        button
      )}
      {open ? <DemoSheet onClose={() => setOpen(false)} /> : null}
    </>
  );
}
