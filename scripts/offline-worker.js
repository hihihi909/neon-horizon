const BUILD = '__NEON_BUILD__';
const ASSETS = __NEON_ASSETS__;
const CACHE_PREFIX = 'neon-horizon-offline-';
const CACHE = CACHE_PREFIX + BUILD;
const ROOT = new URL(self.registration.scope);
const SHELL = new URL('index.html', ROOT).href;
const VERSION = new URL('version.json', ROOT).href;
const urls = ASSETS.map(file => new URL(file, ROOT).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      // Validate the shell before installing. A CDN may briefly deliver an
      // older document while a new GitHub Pages deployment propagates.
      const shell = await fetch(new Request(SHELL, { cache: 'reload' }));
      if (!shell.ok || !(await shell.clone().text()).includes('name="neon-build" content="' + BUILD + '"')) {
        throw new Error('Offline shell has not reached this server yet');
      }
      const versionResponse = await fetch(new Request(VERSION, { cache: 'reload' }));
      if (!versionResponse.ok || (await versionResponse.clone().json()).version !== BUILD) {
        throw new Error('Offline version metadata does not match the shell');
      }
      await cache.put(SHELL, shell);
      await cache.put(VERSION, versionResponse);
      await cache.addAll(urls.filter(url => url !== SHELL && url !== VERSION).map(url => new Request(url, { cache: 'reload' })));
      await self.skipWaiting();
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const own = (await caches.keys()).filter(key => key.startsWith(CACHE_PREFIX));
    // Retain the previous complete build for already-open game tabs.
    const previous = own.filter(key => key !== CACHE).at(-1);
    await Promise.all(own.filter(key => key !== CACHE && key !== previous).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'NEON_OFFLINE_VERSION') {
    event.ports[0]?.postMessage({ build: BUILD, ready: true });
  }
});

async function cachedAsset(request) {
  const current = await caches.open(CACHE);
  const match = await current.match(request);
  if (match) return match;
  // An older tab may still be running its versioned imports.
  for (const key of (await caches.keys()).filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE).reverse()) {
    const old = await (await caches.open(key)).match(request);
    if (old) return old;
  }
  return fetch(request);
}

async function navigation(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const response = await fetch(request, { signal: controller.signal });
    if (response.ok) return response;
  } catch {} finally { clearTimeout(timer); }
  const cached = await (await caches.open(CACHE)).match(SHELL);
  return cached || new Response('Open Neon Horizon online once to download the game.', {
    status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  // Keep all multiplayer/API requests online and outside the game cache.
  if (request.method !== 'GET' || url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return;

  if (request.mode === 'navigate' && (url.pathname === ROOT.pathname || url.pathname === new URL('index.html', ROOT).pathname)) {
    event.respondWith(navigation(request));
    return;
  }
  if (url.pathname === new URL('version.json', ROOT).pathname) {
    // Update checks need the newest network version, with the installed build
    // as a coherent fallback when the player is offline.
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) return response;
      } catch {}
      return (await (await caches.open(CACHE)).match(VERSION)) || new Response(JSON.stringify({ version: BUILD }), {
        headers: { 'Content-Type': 'application/json' }
      });
    })());
    return;
  }
  if (['script', 'style', 'image', 'manifest'].includes(request.destination) || urls.includes(url.href)) {
    event.respondWith(cachedAsset(request));
  }
});

