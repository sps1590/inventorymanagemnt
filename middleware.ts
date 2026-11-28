import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';
import {
  isLocale,
  localeFromAcceptLanguage,
  localeFromCountry,
} from '@/lib/i18n/locales';

const LOCALE_COOKIE = 'invosmart_locale';
const LOCALE_GUESS_COOKIE = 'invosmart_locale_guessed';
/** The browser's own preference, when the country guess overrode it. */
const LOCALE_ALT_COOKIE = 'invosmart_locale_alt';
const ONE_YEAR = 60 * 60 * 24 * 365;

/**
 * Picks a language for a visitor who has never chosen one.
 *
 * Order: the country the request came from, then the browser's own
 * `Accept-Language`, then nothing (the app falls back to its default).
 *
 * Country comes first on purpose. A Bengali shopkeeper working in Riyadh is
 * far more likely to have an English or Arabic phone locale than a Bangla one,
 * while the country tells us which market they are actually in. Both signals
 * are guesses, which is why the choice is always presented with a one-click
 * undo rather than silently applied and forgotten.
 */
function detectLocale(request: NextRequest) {
  const country =
    request.headers.get('x-vercel-ip-country') ??
    request.headers.get('cf-ipcountry') ??
    null;

  const fromCountry = localeFromCountry(country);
  if (fromCountry) return { locale: fromCountry, source: 'country' as const };

  const fromHeader = localeFromAcceptLanguage(request.headers.get('accept-language'));
  if (fromHeader) return { locale: fromHeader, source: 'accept-language' as const };

  // We know where they are, and it is nowhere we ship a language for. English
  // is the better guess than the configured default here: that default exists
  // for the home market, and visitors from the home market already matched on
  // country above. Everyone reaching this line is a foreign visitor, and
  // Bangla serves them worse than English does.
  if (country) {
    return { locale: 'en' as const, source: 'fallback' as const };
  }

  // No country at all — local development, a stripped proxy header. Leave the
  // cookie unset so the app's configured default applies.
  return null;
}

export async function middleware(request: NextRequest) {
  const response = await updateSession(request);

  // An explicit choice always wins, and is never second-guessed.
  const existing = request.cookies.get(LOCALE_COOKIE)?.value;
  if (isLocale(existing)) {
    return response;
  }

  const detected = detectLocale(request);
  if (!detected) {
    return response;
  }

  // Written as a normal cookie so the very next server render — including this
  // one, since `getLocale()` reads the request cookies the middleware mutates —
  // agrees with what the client will see. Mismatched server/client locale is
  // what produced the half-translated page this replaces.
  request.cookies.set(LOCALE_COOKIE, detected.locale);

  response.cookies.set(LOCALE_COOKIE, detected.locale, {
    path: '/',
    maxAge: ONE_YEAR,
    sameSite: 'lax',
  });

  // Marks the choice as ours, not theirs. The UI reads this once to offer the
  // switch back, and clears it as soon as the visitor picks for themselves.
  response.cookies.set(LOCALE_GUESS_COOKIE, '1', {
    path: '/',
    maxAge: ONE_YEAR,
    sameSite: 'lax',
  });

  // When the country overrode a browser language we actually ship, remember
  // that language so the suggestion bar can offer it.
  //
  // This is the expat case, and it is not an edge case for this product: a
  // Bengali shopkeeper working in the Gulf gets Arabic from their IP while
  // their phone has been set to Bangla for years. Offering only English would
  // leave them switching twice to reach the language they already told their
  // device they read.
  const browserPreference = localeFromAcceptLanguage(
    request.headers.get('accept-language'),
  );

  if (browserPreference && browserPreference !== detected.locale) {
    response.cookies.set(LOCALE_ALT_COOKIE, browserPreference, {
      path: '/',
      maxAge: ONE_YEAR,
      sameSite: 'lax',
    });
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Run on every path except static assets and image files, which never
     * need a session refresh.
     */
    /*
     * `tesseract/` holds the on-device OCR runtime: a 4 MB worker, a 4 MB
     * WASM core and 2 MB of language data. Without this exclusion the session
     * middleware ran on each of them and redirected to /login, so scanning
     * failed outright — and even signed in, putting an auth round trip in
     * front of 10 MB of static files is pure waste.
     */
    '/((?!_next/static|_next/image|favicon.ico|icons/|tesseract/|manifest.json|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)',
  ],
};
