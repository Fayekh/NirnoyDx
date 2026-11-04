import type { Metadata, Viewport } from 'next';
import { Questrial, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';
import { PatientStoreProvider } from '@/hooks/use-patient-store';
import { AppShell } from '@/components/layout/app-shell';

const questrial = Questrial({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-questrial',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'KureNix — Prescription & Medicine Verifier',
  description:
    'Zero-cost prescription & pharmacy dispensing verification platform for Bangladesh.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'KureNix',
  },
  openGraph: {
    title: 'KureNix — Prescription & Medicine Verifier',
    description:
      'Verify dispensed pharmacy strips against prescriptions using Bangladesh DGDA/MedEx data.',
    type: 'website',
    locale: 'bn_BD',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#F4F6F4',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="bn"
      suppressHydrationWarning
      className={`${questrial.variable} ${ibmPlexMono.variable} antialiased`}
    >
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.maateen.me/nikosh/font.css"
        />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#F4F6F4] text-[#111815] selection:bg-[#133829]/15 selection:text-[#133829] overflow-x-clip"
      >
        <PatientStoreProvider>
          <AppShell>{children}</AppShell>
        </PatientStoreProvider>
      </body>
    </html>
  );
}
