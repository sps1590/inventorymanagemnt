'use client';

import * as React from 'react';

/**
 * Installs the service worker, and keeps the offline page current.
 *
 * Not registered in development: a worker that caches build output fights
 * Next's hot reload, and the half-stale chunks that result look exactly like
 * application bugs. The offline behaviour is therefore tested against a
 * production build (`npm run build && npm start`), which is also how it will
 * actually be served.
 */
export function ServiceWorkerRegistration() {
  React.useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;

    let cancelled = false;

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then(async () => {
        const registration = await navigator.serviceWorker.ready;
        if (cancelled) return;

        // Ask for a fresh copy of the offline till while there is a line to
        // fetch it over. Without this the fallback page keeps whichever
        // deployment first installed the worker, and after a release it would
        // load JavaScript the server no longer has.
        if (navigator.onLine) {
          (registration.active ?? navigator.serviceWorker.controller)?.postMessage({
            type: 'refresh-shell',
          });
        }
      })
      .catch(() => {
        // A failed registration costs the shop its offline till, not its till.
        // Nothing here is worth an error in a shopkeeper's face.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
