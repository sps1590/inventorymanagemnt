import type { Metadata, Viewport } from 'next';
import { Inter, Noto_Sans_Bengali } from 'next/font/google';
import { getLocale } from '@/lib/i18n';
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

const appName = process.env.NEXT_PUBLIC_APP_NAME ?? 'InvoSmart';

export const metadata: Metadata = {
  title: {
    default: `${appName} — Smart Inventory, POS & Digital Baki Khata`,
    template: `%s · ${appName}`,
  },
  description:
    'Multi-tenant SaaS inventory, POS and digital Baki (credit) ledger for grocery ' +
    'stores, pharmacies and restaurants. AI/OCR invoice scanning, FEFO expiry ' +
    'control and bilingual English/Bangla interface.',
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

  return (
    <html lang={locale} data-locale={locale} suppressHydrationWarning>
      <body className={`${inter.variable} ${bengali.variable} min-h-dvh`}>
        <I18nProvider initialLocale={locale}>
          <TooltipProvider delayDuration={300}>
            <ToastProvider>{children}</ToastProvider>
          </TooltipProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
