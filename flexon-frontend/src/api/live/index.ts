/**
 * The live adapter: every method of `apiSpec` is one call to the FLEXON backend (`POST /api/v1/rpc`), which runs
 * the same handlers, rules engines and role checks as the prototype's mock over the production database
 * (`server/engine.ts`). The session is an httpOnly cookie the backend sets, so no token is kept on the device.
 *
 * Realtime: the backend keeps every event in order; `subscribe` reads the ones after the last it saw for the
 * channels in use (`GET /api/v1/events`), so a view updates within about two seconds with no reload. After a
 * gap the status goes `reconnecting` then `connected`, and the hooks read everything again.
 */
import { type ApiError, type ChannelName, MEDIA_MAX_BYTES, type RealtimeStatus, type Result, err } from '../../contract';
import { type ApiClient, type ApiNamespace, type RealtimeApi, apiSpec } from '../client';
import { currentRealm } from '../realm';

/** Each view has its own login: the backend keeps the session of the view this page is in. */
const realmHeader = (): Record<string, string> => {
  const realm = currentRealm();
  return realm ? { 'x-fx-realm': realm } : {};
};

const BASE = '/api/v1';
const POLL_MS = 1500;
const IDLE_POLL_MS = 5000;

async function readUpload(input: unknown): Promise<unknown> {
  const file = (input as { file?: unknown } | null)?.file;
  if (typeof Blob === 'undefined' || !(file instanceof Blob) || file.size > MEDIA_MAX_BYTES) return input;
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const mime = (input as { mime?: unknown }).mime;
  return { ...(input as object), file: `data:${file.type || (typeof mime === 'string' ? mime : 'application/octet-stream')};base64,${btoa(binary)}` };
}

let onWrite: (() => void) | null = null;

async function rpc(method: string, input: unknown): Promise<Result<unknown>> {
  try {
    const response = await fetch(`${BASE}/rpc`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', ...realmHeader() },
      body: JSON.stringify({ method, input: input === undefined ? null : input }),
    });
    const body = (await response.json().catch(() => null)) as Result<unknown> | null;
    if (!body || typeof body !== 'object' || !('ok' in body)) return err(response.status >= 500 ? 'internal' : 'network', 'The server could not answer');
    onWrite?.();
    return body;
  } catch {
    return err('network', 'No connection: check the signal and try again');
  }
}

// ---------- realtime ----------

type Listener = { handler: (event: never) => void; onError?: (error: ApiError) => void };
const subscriptions = new Map<string, Set<Listener>>();
const statusHandlers = new Set<(status: RealtimeStatus) => void>();
let status: RealtimeStatus = 'connected';
let after: number | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let polling = false;

function setStatus(next: RealtimeStatus): void {
  if (next === status) return;
  status = next;
  [...statusHandlers].forEach((handler) => handler(next));
}

async function poll(): Promise<void> {
  timer = null;
  if (polling) return;
  const channels = [...subscriptions.entries()].filter(([, set]) => set.size > 0).map(([name]) => name);
  if (channels.length === 0 && statusHandlers.size === 0) return;
  polling = true;
  try {
    const query = new URLSearchParams({ after: String(after ?? -1), ch: channels.join(',') });
    const response = await fetch(`${BASE}/events?${query}`, { credentials: 'same-origin', cache: 'no-store', headers: realmHeader() });
    if (!response.ok) throw new Error(String(response.status));
    const body = (await response.json()) as { head: number; events: { seq: number; channel: string; event: unknown }[]; refused?: string[] };
    if (status !== 'connected') {
      // Back after a gap: every view reads again (the hooks refetch on `connected`).
      setStatus('reconnecting');
      setStatus('connected');
    }
    for (const name of body.refused ?? []) for (const l of subscriptions.get(name) ?? []) l.onError?.({ code: 'forbidden', message: `This session may not listen to ${name}` });
    for (const { channel, event } of body.events) {
      for (const listener of [...(subscriptions.get(channel) ?? [])]) {
        try {
          listener.handler(event as never);
        } catch (error) {
          console.error(error);
        }
      }
    }
    after = body.head;
  } catch {
    setStatus(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'reconnecting');
  } finally {
    polling = false;
    schedule();
  }
}

function schedule(soon = false): void {
  if (typeof window === 'undefined') return;
  if (timer !== null) clearTimeout(timer);
  const visible = typeof document === 'undefined' || document.visibilityState !== 'hidden';
  timer = setTimeout(() => void poll(), soon ? 50 : visible ? POLL_MS : IDLE_POLL_MS);
}

if (typeof window !== 'undefined') {
  // A write of this tab shows at once: read its events now instead of at the next tick.
  onWrite = () => schedule(true);
  window.addEventListener('online', () => schedule(true));
  document.addEventListener('visibilitychange', () => schedule(true));
}

const realtime: RealtimeApi = {
  subscribe: (name: ChannelName, handler, onError) => {
    const listener: Listener = { handler: handler as (event: never) => void, onError };
    const set = subscriptions.get(name) ?? new Set<Listener>();
    subscriptions.set(name, set.add(listener));
    schedule(after === null);
    return () => {
      set.delete(listener);
    };
  },
  onStatus: (handler) => {
    statusHandlers.add(handler);
    handler(status);
    schedule(after === null);
    return () => {
      statusHandlers.delete(handler);
    };
  },
};

// ---------- the client ----------

const namespaces = Object.fromEntries(
  (Object.keys(apiSpec) as ApiNamespace[]).map((namespace) => [
    namespace,
    Object.fromEntries(
      Object.keys(apiSpec[namespace]).map((name) => [
        name,
        async (input: unknown) => rpc(`${namespace}.${name}`, namespace === 'media' && name === 'upload' ? await readUpload(input) : input),
      ]),
    ),
  ]),
);

let tabId: string | null = null;
export const liveClient = {
  adapter: 'live',
  get tabId() {
    tabId ??= `tab-${Math.random().toString(36).slice(2, 10)}`;
    return tabId;
  },
  ...namespaces,
  realtime,
} as unknown as ApiClient;
