import type { Plugin } from 'vite';

/**
 * Makes a built app open without a connection, once it was opened with one: writes a small
 * service worker that keeps the app's own files on the device. Data never goes through it;
 * what an app needs of its data it keeps itself.
 */
export function offlineFiles(name: string, title: string): Plugin {
  return {
    name: 'haps-offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !/\.(map|woff)$|-(cyrillic|greek|vietnamese)/.test(f) && f !== 'index.html').sort();
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: serviceWorker(name, files) });
      this.emitFile({
        type: 'asset',
        fileName: 'app.webmanifest',
        source: JSON.stringify({
          name: title,
          short_name: title,
          start_url: './',
          scope: './',
          display: 'standalone',
          background_color: '#fefbf4',
          theme_color: '#fefbf4',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          ],
        }),
      });
    },
  };
}

/** Exported for its test. The names of the files change with their contents, so they name the version too. */
export function serviceWorker(name: string, files: string[]): string {
  let hash = 5381;
  for (const c of files.join('|')) hash = (hash * 33 + c.charCodeAt(0)) >>> 0;
  return `// Written by core/vite/offline.ts.
const PREFIX = '${name}-files-';
const CACHE = PREFIX + '${hash.toString(36)}';
const FILES = ${JSON.stringify(['./', ...files])};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The page itself: the newest from the network, or the kept one when that fails or takes long.
async function page(request) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match('./');
  const fresh = fetch(request).then((answer) => {
    if (!answer.ok && kept) throw new Error('no page');
    return answer;
  });
  if (!kept) return fresh;
  const late = new Promise((resolve) => setTimeout(resolve, 3000, kept));
  return Promise.race([fresh, late]).catch(() => kept);
}

// Files have their contents in their name, so a kept one is always right.
async function file(request) {
  return (await caches.match(request)) ?? fetch(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(request.mode === 'navigate' ? page(request) : file(request));
});
`;
}
