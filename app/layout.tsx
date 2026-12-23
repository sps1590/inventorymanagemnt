import type { Metadata, Viewport } from 'next';
import {
  Inter,
  Noto_Sans_Bengali,
  Noto_Sans_Devanagari,
  Noto_Sans_Arabic,
} from 'next/font/google';
import {
  getBrowserPreferredLocale,
  getLocale,
  getLocaleWasGuessed,
  localeDir,
} from '@/lib/i18n';
import { LocaleSuggestion } from '@/components/app/locale-suggestion';
import { ServiceWorkerRegistration } from '@/components/app/sw-register';
import { I18nProvider } from '@/lib/i18n/provider';
import { ToastProvider } from '@/components/ui/toast';
import { TooltipProvider } from '@/components/ui/misc';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const bengali = Noto_Sans_Bengali({
  subsets: ['bengali'],
  variable: '--font-bangla',
  display: 'swap',
  weight: ['400', '500', '600', '700'],
});

// Hindi and Nepali. Inter has no Devanagari glyphs, so without this the
// browser substitutes a system face and the whole page shifts metrics.
const devanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  variable: '--font-devanagari',
  display: 'swap',
  weight: ['400', '500', '600', '700'],
});

// Urdu and Arabic. Noto Sans Arabic rather than Nastaliq: Nastaliq is the
// beautiful choice for Urdu prose, but its steep diagonal baseline breaks
// down in dense tables and at the small sizes a POS uses.
const arabic = Noto_Sans_Arabic({
  subsets: ['arabic'],
  variable: '--font-arabic',
  display: 'swap',
  weight: ['400', '500', '600', '700'],
});

const appName = process.env.NEXT_PUBLIC_APP_NAME ?? 'InvoSmart';

export const metadata: Metadata = {
  title: {
    default: `${appName} — Smart Inventory, POS & Digital Baki Khata`,
    template: `%s · ${appName}`,
  },
  description:
    'Inventory, POS and digital Baki (credit) ledger for grocery stores, ' +
    'pharmacies and restaurants. On-device invoice scanning, FEFO expiry ' +
    'control, offline selling and six languages. Free to use.',
  applicationName: appName,
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: appName,
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: '/icons/icon.svg', type: 'image/svg+xml' }],
    apple: [{ url: '/icons/icon-192.png', sizes: '192x192' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#0F766E' },
    { media: '(prefers-color-scheme: dark)', color: '#042F2E' },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  const dir = localeDir(locale);
  const wasGuessed = await getLocaleWasGuessed();
  const browserPreference = wasGuessed ? await getBrowserPreferredLocale() : null;

  return (
    <html lang={locale} dir={dir} data-locale={locale} suppressHydrationWarning>
      <body
        className={`${inter.variable} ${bengali.variable} ${devanagari.variable} ${arabic.variable} min-h-dvh`}
      >
        <I18nProvider initialLocale={locale}>
          <TooltipProvider delayDuration={300}>
            <ToastProvider>
              {wasGuessed ? (
                <LocaleSuggestion
                  locale={locale}
                  browserPreference={browserPreference}
                />
              ) : null}
              {children}
              <ServiceWorkerRegistration />
            </ToastProvider>
          </TooltipProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
