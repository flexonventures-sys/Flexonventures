import { useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform } from 'react-native';

import { useApiQuery, useChannel, useFollows, useSession } from '@/api/hooks';
import { play } from '@/copy/play';
import { formatTime } from '@/lib/format';

import { alertHref, alertText } from './alerts/alertText';

type BrowserNotification = { permission: string; requestPermission: () => Promise<string> };

/** The browser's Notification API, or null where there is none (native, old browsers, removed). */
function notificationApi(): (BrowserNotification & (new (title: string, options?: { body?: string; tag?: string }) => { onclick: (() => void) | null })) | null {
  if (Platform.OS !== 'web') return null;
  const api = (globalThis as { Notification?: unknown }).Notification;
  return typeof api === 'function' ? (api as never) : null;
}

/**
 * Questions-log 12, D-13: after the first Follow, one line says what will be sent and the browser asks for
 * permission. Asked once: a later Follow, or an answered permission, asks nothing. Without the API it does nothing.
 */
export function useNotificationPermission() {
  const [notice, setNotice] = useState<string | null>(null);
  const afterFollow = useCallback((isFirstFollow: boolean) => {
    const api = notificationApi();
    if (!isFirstFollow || !api || api.permission !== 'default') return;
    setNotice(play.notify.explain);
    try {
      void Promise.resolve(api.requestPermission())
        .then((answer) => setNotice(answer === 'denied' ? play.notify.denied : null))
        .catch(() => setNotice(null));
    } catch {
      setNotice(null);
    }
  }, []);
  return { notice, dismiss: () => setNotice(null), afterFollow };
}

function show(title: string, body: string, href: Href | null, go: (href: Href) => void) {
  const api = notificationApi();
  if (!api || api.permission !== 'granted') return;
  try {
    const n = new api(title, { body, tag: `${title}:${body}` });
    n.onclick = () => {
      (globalThis as { focus?: () => void }).focus?.();
      if (href) go(href);
    };
  } catch {
    // Some browsers only allow notifications from a service worker; the alert is still under the bell.
  }
}

/** A visitor's followed match: notifies on start, move and result from the match's own channel. */
function MatchWatch({ matchId }: { matchId: string }) {
  const router = useRouter();
  const match = useApiQuery('matches', 'get', { matchId }, { live: false });
  const names = match.data ? `${match.data.sideNames[0] ?? ''} v ${match.data.sideNames[1] ?? ''}` : matchId;
  const title = match.data ? `${match.data.tournamentName}, ${match.data.categoryName}` : play.shell.pageTitle;
  const handler = useCallback(
    (event: { type: string; status?: string; to?: { scheduledAt: string; court: number } }) => {
      const href = `/play/match/${matchId}` as Href;
      const go = (h: Href) => router.push(h);
      if (event.type === 'status' && event.status === 'live') show(title, play.notify.started(names), href, go);
      else if (event.type === 'result') show(title, play.notify.ended(names), href, go);
      else if (event.type === 'moved' && event.to) show(title, play.notify.moved(names, `${formatTime(event.to.scheduledAt)}, Court ${event.to.court}`), href, go);
    },
    [matchId, names, title, router],
  );
  useChannel(`match:${matchId}` as const, handler);
  return null;
}

/** A player's alerts, as they arrive, become browser notifications. */
function AlertWatch({ userId }: { userId: string }) {
  const router = useRouter();
  const handler = useCallback(
    (event: { type: string; alert?: Parameters<typeof alertText>[0] & Parameters<typeof alertHref>[0] & { tournamentName: string | null; categoryName: string | null } }) => {
      if (event.type !== 'alert' || !event.alert) return;
      const a = event.alert;
      const title = [a.tournamentName, a.categoryName].filter(Boolean).join(', ') || play.shell.pageTitle;
      show(title, alertText(a), alertHref(a), (h) => router.push(h));
    },
    [router],
  );
  useChannel(`alerts:${userId}` as const, handler);
  return null;
}

/** Mounted once in the Play shell: turns what a person follows into browser notifications (SYS-024). */
export function NotificationBridge() {
  const { session } = useSession();
  const { follows } = useFollows();
  if (Platform.OS !== 'web') return null;
  if (session?.role === 'player' && session.userId) return <AlertWatch userId={session.userId} />;
  if (session) return null;
  return (
    <>
      {follows.matchIds.map((id) => (
        <MatchWatch key={id} matchId={id} />
      ))}
    </>
  );
}
