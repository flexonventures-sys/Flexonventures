/**
 * SEC-21: "A new version is ready". The service worker (`scripts/lib/sw-template.js`) installs a new build and
 * waits; nothing changes under a page until it is told to. This hook says when such a build waits, and `apply`
 * tells it to take over and reloads the page once it has, so security fixes reach an installed web app without
 * closing every tab. Views should not offer it while a match is being scored (the referee's queue is safe either
 * way: it is on the device).
 *
 *   const update = useAppUpdate();
 *   if (update.isAvailable) show "A new version is ready" with a Reload button calling update.apply().
 */
import { useCallback, useEffect, useState } from 'react';

interface Worker {
  readonly state: string;
  postMessage(message: unknown): void;
  addEventListener(type: 'statechange', run: () => void): void;
}
interface Registration {
  readonly waiting: Worker | null;
  readonly installing: Worker | null;
  addEventListener(type: 'updatefound', run: () => void): void;
  removeEventListener(type: 'updatefound', run: () => void): void;
}
interface Container {
  readonly controller: unknown;
  getRegistration(): Promise<Registration | undefined>;
  addEventListener(type: 'controllerchange', run: () => void, options?: { once: boolean }): void;
}

// Reading `serviceWorker` throws in a sandboxed frame with an opaque origin (the review artifact, D-27): no updates there.
const containerOf = (): Container | null => {
  try {
    return (globalThis.navigator as { serviceWorker?: Container } | undefined)?.serviceWorker ?? null;
  } catch {
    return null;
  }
};

export function useAppUpdate(): { isAvailable: boolean; apply: () => void } {
  const [waiting, setWaiting] = useState<Worker | null>(null);

  useEffect(() => {
    const container = containerOf();
    if (!container) return undefined;
    let isOpen = true;
    let registration: Registration | undefined;
    // A worker that installs while a page is controlled is an update; the very first install is not.
    const offer = (worker: Worker | null) => {
      if (isOpen && worker && container.controller) setWaiting(worker);
    };
    const onFound = () => {
      const worker = registration?.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed') offer(worker);
      });
    };
    void container
      .getRegistration()
      .then((found) => {
        if (!found || !isOpen) return;
        registration = found;
        offer(found.waiting);
        found.addEventListener('updatefound', onFound);
      })
      .catch(() => undefined);
    return () => {
      isOpen = false;
      registration?.removeEventListener('updatefound', onFound);
    };
  }, []);

  const apply = useCallback(() => {
    const container = containerOf();
    if (!waiting || !container) return;
    container.addEventListener('controllerchange', () => globalThis.location?.reload(), { once: true });
    waiting.postMessage({ type: 'SKIP_WAITING' });
  }, [waiting]);

  return { isAvailable: waiting !== null, apply };
}
