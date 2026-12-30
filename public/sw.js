const CACHE_NAME = 'stintcraft-shell-v1';
const CORE_ASSETS = [
  '/',
  '/favicon.svg',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

async function warmAssets(cache, html) {
  const urls = new Set(CORE_ASSETS.filter((url) => url !== '/'));
  for (const match of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
    urls.add(match[1]);
  }

  // Fetch stylesheets first and collect the font files they reference.
  const cssUrls = [...urls].filter((url) => url.endsWith('.css'));
  const fontUrls = new Set();
  for (const cssUrl of cssUrls) {
    try {
      const response = await fetch(cssUrl);
      if (!response.ok) continue;
      await cache.put(cssUrl, response.clone());
      const text = await response.text();
      for (const match of text.matchAll(/url\((['"]?)([^'")]+)\1\)/g)) {
        const raw = match[2];
        if (!raw || raw.startsWith('data:') || raw.startsWith('http')) continue;
        try {
          const resolved = new URL(raw, new URL(cssUrl, self.location.origin)).pathname;
          fontUrls.add(resolved);
        } catch {
          // Ignore malformed URLs inside CSS.
        }
      }
    } catch {
      // Offline warm-up is best effort.
    }
  }

  const rest = [...urls].filter((url) => !cssUrls.includes(url));
  for (const url of [...rest, ...fontUrls]) {
    try {
      const response = await fetch(url);
      if (response.ok) await cache.put(url, response.clone());
    } catch {
      // Offline warm-up is best effort.
    }
  }
}

async function warmShell() {
  const cache = await caches.open(CACHE_NAME);
  try {
    // Fetch the HTML without the cache so the newest build is stored.
    const response = await fetch('/', { cache: 'no-store' });
    if (!response.ok) {
      await Promise.allSettled(CORE_ASSETS.map((url) => cache.add(url)));
      return;
    }
    const html = await response.clone().text();
    await cache.put('/', response);
    await warmAssets(cache, html);
  } catch {
    // Keep whatever is already cached. The app still works online.
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    warmShell()
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
      .then(() => warmShell())
      .catch(() => undefined),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Team sync and API calls are never cached.
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put('/', copy)));
          }
          return response;
        })
        .catch(async () => {
          const cached = (await caches.match('/')) || (await caches.match(request));
          return cached || Response.error();
        }),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
          }
          return response;
        })
        .catch(() => cached || Response.error());
    }),
  );
});
