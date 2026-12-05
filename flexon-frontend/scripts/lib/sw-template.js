// FLEXON service worker. Hand-written, no dependencies.
//
// postexport-pwa.mjs prepends one line to this file:
//   const CONFIG = { version, precache, shells, notFound };
//
// Strategy
//   - install:     precache every HTML shell, the JS and CSS bundles, the fonts,
//                  the manifest and the icons into a cache named after the build.
//   - navigations: network first (4 s limit), falling back to the cached shell of
//                  that route, resolved with the same rules as the server.
//   - hashed build files (/_expo/static, /assets): cache first.
//   - everything else: left to the network.
//
// Updates are controllable. A new worker waits until the page tells it to take
// over; nothing changes under a referee mid-match. `useAppUpdate()`
// (src/api/hooks/app-update.ts) sees the waiting worker and sends SKIP_WAITING
// when the person presses Reload, then reloads on `controllerchange` (SEC-21):
//   registration.waiting.postMessage({ type: 'SKIP_WAITING' })   activate the new build
//   navigator.serviceWorker.controller.postMessage({ type: 'CLIENTS_CLAIM' })
//                                                                control open pages now
//   postMessage({ type: 'GET_VERSION' }, [port])                 replies { version }

const CACHE_PREFIX = 'flexon-';
const CACHE_NAME = CACHE_PREFIX + CONFIG.version;
const NAVIGATION_TIMEOUT_MS = 4000;
const PRECACHED = new Set(CONFIG.precache);
const SHELLS = CONFIG.shells.map((shell) => ({
  file: shell.file,
  pattern: new RegExp(shell.pattern),
}));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache.addAll(CONFIG.precache.map((url) => new Request(url, { cache: 'reload' }))),
      ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        ),
      ),
  );
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  } else if (type === 'CLIENTS_CLAIM') {
    event.waitUntil(self.clients.claim());
  } else if (type === 'GET_VERSION' && event.ports[0]) {
    event.ports[0].postMessage({ version: CONFIG.version });
  }
});

/** The cached file that answers a URL path: same order as the server. */
function shellFor(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (PRECACHED.has(path)) return path;
  if (path === '/') return '/index.html';
  if (PRECACHED.has(path + '.html')) return path + '.html';
  if (PRECACHED.has(path + '/index.html')) return path + '/index.html';
  for (const shell of SHELLS) {
    if (shell.pattern.test(path)) return shell.file;
  }
  return CONFIG.notFound;
}

async function cachedShell(pathname) {
  const cache = await caches.open(CACHE_NAME);
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    // Keep the raw path.
  }
  return cache.match(shellFor(decoded));
}

async function handleNavigation(request) {
  const pathname = new URL(request.url).pathname;
  const network = fetch(request).then((response) => {
    // A server error is no better than being offline: prefer the cached shell.
    if (response.status >= 500) throw new Error('Server error ' + response.status);
    return response;
  });
  // If the timer wins and the network fails later, that failure is expected.
  network.catch(() => {});

  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), NAVIGATION_TIMEOUT_MS);
  });

  try {
    const first = await Promise.race([network, timeout]);
    if (first) return first;
    // Slow network: show the cached shell now if there is one, else keep waiting.
    return (await cachedShell(pathname)) || (await network);
  } catch {
    return (await cachedShell(pathname)) || Response.error();
  } finally {
    clearTimeout(timer);
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request) {
  try {
    return await fetch(request);
  } catch {
    const cached = await caches.match(request, { cacheName: CACHE_NAME });
    return cached || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  // Video asks for byte ranges (the home's loops): the network answers those; a cache cannot store a 206.
  if (request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
  } else if (url.pathname.startsWith('/_expo/static/') || url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request));
  } else if (PRECACHED.has(url.pathname)) {
    event.respondWith(networkFirst(request));
  }
});
