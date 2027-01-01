import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { Providers } from './providers';

/* Bundled, not fetched at runtime: the workspace must look identical on a
 * slow phone in a salon with one bar of signal. */
const sans = localFont({
  src: [
    { path: './fonts/Satoshi-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/Satoshi-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/Satoshi-700.woff2', weight: '700', style: 'normal' },
    { path: './fonts/Satoshi-900.woff2', weight: '900', style: 'normal' },
  ],
  variable: '--font-satoshi',
  display: 'swap',
  fallback: ['ui-sans-serif', 'system-ui', 'sans-serif'],
});

const display = localFont({
  src: [
    { path: './fonts/ClashDisplay-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/ClashDisplay-600.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-clash',
  display: 'swap',
  fallback: ['Satoshi', 'ui-sans-serif', 'system-ui', 'sans-serif'],
});

export const metadata: Metadata = {
  metadataBase: new URL('https://salonpro-rosy.vercel.app'),
  title: {
    default: 'SalonPro — Salon operations',
    template: '%s · SalonPro',
  },
  description:
    'Run the salon floor, manage bookings and clients, and keep every salon on this device in one workspace.',
  applicationName: 'SalonPro',
  openGraph: {
    title: 'SalonPro — Salon operations',
    description: 'Bookings, clients, payments and team tools in one workspace.',
    type: 'website',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#f2f3f0',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
