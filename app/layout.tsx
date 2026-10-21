import type { Metadata, Viewport } from 'next';
import { Poppins, Hind_Siliguri } from 'next/font/google';
import './globals.css';

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-poppins',
  display: 'swap',
});

const hindSiliguri = Hind_Siliguri({
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-hind-siliguri',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fcfbff' },
    { media: '(prefers-color-scheme: dark)', color: '#1e1b4b' },
  ],
};

export const metadata: Metadata = {
  title: 'KureNix — AI Medical & Prescription Verifier',
  description:
    'Zero-cost AI medical prescription and pharmacy dispensing verification platform for patients in Bangladesh.',
  applicationName: 'KureNix',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'KureNix',
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    title: 'KureNix — AI Medical & Prescription Verifier',
    description:
      'Zero-cost AI medical prescription and pharmacy dispensing verification platform for patients in Bangladesh.',
    type: 'website',
    locale: 'bn_BD',
    alternateLocale: ['en_US'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'KureNix — AI Medical & Prescription Verifier',
    description:
      'Zero-cost AI medical prescription and pharmacy dispensing verification platform for patients in Bangladesh.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${poppins.variable} ${hindSiliguri.variable}`}
      suppressHydrationWarning
    >
      <body
        className="min-h-dvh font-sans antialiased selection:bg-violet-500/20 selection:text-violet-950"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
