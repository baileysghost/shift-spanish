/* Offline support for the single-page, client-rendered study app.
   Only the anonymous home document and first-party static assets are eligible. */
const PREFIX = 'shift-spanish-shell-v1-';
const INDEX = 'shift-spanish-shell-index-v1';
const POINTER = new URL('/__shift_shell_version__', self.location.origin).href;
const HOME = new URL('/', self.location.origin).href;
const PUBLIC_FILES = new Set(['/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/shift-print.svg', '/ticket.svg']);
let preparation;

function assetURL(path, base = HOME) {
  try {
    const url = new URL(path.replaceAll('&amp;', '&'), base);
    if (url.origin !== self.location.origin || url.username || url.password) return null;
    if (!url.pathname.startsWith('/_next/static/') && !PUBLIC_FILES.has(url.pathname)) return null;
    url.hash = '';
    return url.href;
  } catch { return null; }
}

async function state() {
  const cached = await (await caches.open(INDEX)).match(POINTER);
  return cached ? cached.json() : {};
}

function publicRequest(url) {
  return new Request(url, { credentials: 'omit', cache: 'no-store', redirect: 'error' });
}

async function prepare() {
  if (preparation) return preparation;
  preparation = buildSnapshot().finally(() => { preparation = undefined; });
  return preparation;
}

async function buildSnapshot() {
  const html = await fetch(publicRequest(HOME));
  if (!html.ok || !html.headers.get('content-type')?.includes('text/html')) throw new Error('Home document unavailable');
  const body = await html.clone().text();
  const assets = new Set([...PUBLIC_FILES].map(file => assetURL(file)));
  for (const match of body.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    const url = assetURL(match[1]);
    if (url) assets.add(url);
  }
  if (![...assets].some(url => new URL(url).pathname.startsWith('/_next/static/') && /\.js$/.test(new URL(url).pathname))) {
    throw new Error('Home document did not contain app scripts');
  }
  // The HTML embeds the build ID and exact immutable Next asset URLs. A pointer
  // becomes visible only after every dependency has been downloaded successfully.
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  const version = PREFIX + Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
  const old = await state();
  if (old.current === version && await caches.has(version)) return version;
  const target = await caches.open(version);
  try {
    const filled = new Set();
    while (assets.size) {
      const batch = [...assets];
      assets.clear();
      await Promise.all(batch.map(async url => {
        if (filled.has(url)) return;
        filled.add(url);
        const response = await fetch(publicRequest(url));
        if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw new Error('Incomplete app assets');
        if (/\.css$/.test(new URL(url).pathname)) {
          const css = await response.clone().text();
          for (const match of css.matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/g)) {
            const child = assetURL(match[1], url);
            if (child && !filled.has(child)) assets.add(child);
          }
        }
        await target.put(url, response);
      }));
    }
    await target.put(HOME, html);
    await (await caches.open(INDEX)).put(POINTER, Response.json({ current: version, previous: old.current }));
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== INDEX && key !== version && key !== old.current) await caches.delete(key);
    }
    return version;
  } catch (error) {
    // Keep the preceding usable snapshot when an update is interrupted.
    if (version !== old.current && version !== old.previous) await caches.delete(version);
    throw error;
  }
}

self.addEventListener('install', event => {
  event.waitUntil(prepare().then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('message', event => {
  if (event.data !== 'prepare-offline') return;
  event.waitUntil(prepare().then(
    () => event.ports[0]?.postMessage('ready'),
    async () => event.ports[0]?.postMessage((await state()).current ? 'ready' : 'unavailable')
  ));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('authorization')) return;
  if (request.mode === 'navigate' && url.pathname === '/' && !url.search) {
    event.respondWith((async () => {
      try {
        const version = await prepare();
        const response = await (await caches.open(version)).match(HOME);
        if (response) return response;
      } catch { /* Offline or partial deployment. Use the last full snapshot. */ }
      const { current } = await state();
      if (current) {
        const existing = await (await caches.open(current)).match(HOME);
        if (existing) return existing;
      }
      return fetch(request);
    })());
    return;
  }
  if (!assetURL(url.href)) return;
  event.respondWith((async () => {
    const { current, previous } = await state();
    for (const version of [current, previous]) {
      if (!version) continue;
      const response = await (await caches.open(version)).match(url.href);
      if (response) return response;
    }
    return fetch(request);
  })());
});
