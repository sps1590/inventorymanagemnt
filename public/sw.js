/*
 * InvoSmart service worker — what the shop keeps on the device.
 *
 * It exists for one moment: the shopkeeper opens the app and there is no line.
 * Without it the browser shows its own "no internet" page and the shop has no
 * till at all, even though the sale could perfectly well be recorded and sent
 * later.
 *
 * What is deliberately NOT cached:
 *
 *   signed-in pages — the dashboard, Baki, reports and the POS are rendered on
 *     the server with one shop's figures in them. Keeping that HTML on the
 *     device would leave one shop's takings readable on a shared phone after
 *     sign-out, to save a second of loading. The offline till reads the
 *     device's own catalogue instead (see /offline).
 *
 *   anything from Supabase — a cached answer to "what is in stock" is a wrong
 *     answer waiting to be believed. Those requests are cross-origin and are
 *     left alone entirely.
 *
 *   /api — same reason.
 *
 * What IS cached: the build's static files, the icons, the OCR runtime, and the
 * one page that works with no server.
 */

const VERSION = 'invosmart-1';
const SHELL = VERSION + '-shell';
const STATIC = VERSION + '-static';

/** The page served when a navigation cannot reach the server. */
const FALLBACK = '/offline';

/**
 * Paths worth keeping once they have been used. All are content-addressed or
 * versioned by the build, so a cached copy is never the wrong copy.
 *
 * /tesseract is 11 MB of OCR runtime. It is filled on first use rather than on
 * install: a shopkeeper who never scans an invoice should not pay 11 MB of
 * their data plan for the privilege of having it on the phone.
 */
function isCacheableAsset(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/tesseract/') ||
    url.pathname === '/manifest.json'
  );
}

/**
 * Cache the offline page AND the files it needs to run.
 *
 * Caching the HTML alone is a trap. Next.js names its chunks by content, so
 * every deployment produces new filenames; a cached page from one deployment
 * asking for another deployment's chunks fails with nothing on screen. Worse,
 * it fails only when the shop is offline — exactly when nobody can fix it.
 *
 * So the page's own script and stylesheet URLs are read out of the HTML and
 * stored with it, as one set. About 300 KB, fetched once per release.
 */
async function cacheShell() {
  try {
    const response = await fetch(FALLBACK, { cache: 'reload' });
    if (!response || !response.ok) return;

    const html = await response.clone().text();
    const cache = await caches.open(SHELL);
    await cache.put(FALLBACK, response);

    const assets = html.match(/\/_next\/static\/[^"'\\]+?\.(?:js|css)/g) || [];
    const unique = Array.from(new Set(assets));

    const staticCache = await caches.open(STATIC);
    await Promise.all(
      unique.map((path) =>
        staticCache.add(path).catch(() => undefined),
      ),
    );
  } catch {
    // No connection, or the page moved. The old copy stays; it is better than
    // nothing and gets replaced on the next load that works.
  }
}

self.addEventListener('install', (event) => {
  // Take over as soon as the new build is ready. A shop that reloads because
  // something looked wrong expects the reload to fix it, not to hand them the
  // same worker again.
  self.skipWaiting();
  // Prune first, then fill: the other order would throw away the files this
  // release's offline page has just been given.
  event.waitUntil(pruneStatic().then(cacheShell));
});

/**
 * Every release renames the build's files, so the previous release's copies
 * become dead weight. They are harmless — the browser evicts them under
 * pressure — but on a phone with 8 GB of storage and two years of releases,
 * "harmless" stops being true.
 *
 * Emptying the whole static cache is safe here and nowhere else: activation
 * only happens after the browser has fetched a new worker, which means there
 * is a connection, and install() has just re-cached the offline page and its
 * files. Everything else refills the next time it is asked for.
 */
const STATIC_ENTRY_LIMIT = 300;

async function pruneStatic() {
  const cache = await caches.open(STATIC);
  const keys = await cache.keys();
  if (keys.length <= STATIC_ENTRY_LIMIT) return;
  await caches.delete(STATIC);
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((n) => n !== SHELL && n !== STATIC)
            .map((n) => caches.delete(n)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/**
 * The page asks for a fresh copy of the fallback whenever it loads with a
 * connection, so the offline till always belongs to the deployment currently
 * running rather than to whichever one happened to install the worker.
 */
self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'refresh-shell') return;
  event.waitUntil(cacheShell());
});

/** Cache-first: these never change under a given URL. */
async function assetFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && response.ok) {
    const copy = response.clone();
    caches.open(STATIC).then((cache) => cache.put(request, copy)).catch(() => undefined);
  }
  return response;
}

/** Network-first, falling back to the one page that needs no server. */
async function navigateOrFallback(request) {
  try {
    return await fetch(request);
  } catch {
    const cached = await caches.match(FALLBACK);
    if (cached) return cached;

    return new Response(
      '<!doctype html><meta charset="utf-8">' +
        '<title>Offline</title>' +
        '<body style="font-family:system-ui;padding:2rem;text-align:center">' +
        '<h1>No internet</h1><p>Open the app once while connected, then it will ' +
        'work offline.</p></body>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;

  // Only GET is ever served from a cache. A POST is an instruction, not a
  // document, and replaying one from here would be a second sale.
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Supabase, fonts, anything else off this origin: not ours to answer.
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigateOrFallback(request));
    return;
  }

  if (isCacheableAsset(url)) {
    event.respondWith(assetFirst(request));
  }
});
