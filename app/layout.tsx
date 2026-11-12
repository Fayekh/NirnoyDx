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

const APP_BASE_URL =
  process.env.APP_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  'https://nirnoydx.health';

const SEO_TITLE = 'NirnoyDx — Prescription & Medicine Verifier Bangladesh';
const SEO_DESCRIPTION =
  'Verify dispensed pharmacy medicine strips against prescriptions, check live nearby pharmacy stock radar, compare 21,480+ Bangladesh DGDA drug prices, and run clinical symptom check-ups.';

export const metadata: Metadata = {
  metadataBase: new URL(APP_BASE_URL),
  title: {
    default: SEO_TITLE,
    template: '%s | NirnoyDx Bangladesh',
  },
  description: SEO_DESCRIPTION,
  applicationName: 'NirnoyDx',
  authors: [{ name: 'NirnoyDx Clinical Engineering' }],
  creator: 'NirnoyDx',
  publisher: 'NirnoyDx',
  category: 'medical',
  keywords: [
    'NirnoyDx',
    'নির্ণয়ডিএক্স',
    'নির্ণয়',
    'prescription verifier Bangladesh',
    'medicine verification Bangladesh',
    'pharmacy strip checker',
    'nearby pharmacy stock radar Bangladesh',
    'DGDA medicine price Bangladesh',
    'MedEx Bangladesh medicine directory',
    'generic medicine finder Bangladesh',
    'symptom check-up Bangladesh',
    'lab report analyzer Bangla',
    'ঔষধ যাচাই',
    'প্রেসক্রিপশন যাচাই',
    'ঔষধের দাম বাংলাদেশ',
    'জেনেরিক ঔষধের তালিকা',
    'মেডিসিন ডিরেক্টরি বাংলাদেশ',
  ],
  alternates: {
    canonical: '/',
    languages: {
      'bn-BD': '/',
      'en-US': '/',
    },
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'NirnoyDx',
  },
  formatDetection: {
    telephone: false,
    address: false,
    email: false,
  },
  openGraph: {
    type: 'website',
    siteName: 'NirnoyDx',
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
    url: '/',
    locale: 'bn_BD',
    alternateLocale: ['en_US'],
  },
  twitter: {
    card: 'summary_large_image',
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#133829',
};

const STRUCTURED_DATA_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      '@id': `${APP_BASE_URL}/#webapp`,
      name: 'NirnoyDx',
      alternateName: 'NirnoyDx — Prescription & Medicine Verifier Bangladesh',
      url: APP_BASE_URL,
      applicationCategory: 'HealthApplication',
      operatingSystem: 'All',
      inLanguage: ['bn-BD', 'en-US'],
      description: SEO_DESCRIPTION,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'BDT',
      },
      areaServed: {
        '@type': 'Country',
        name: 'Bangladesh',
      },
      featureList: [
        'Prescription vs. dispensed pharmacy strip verification',
        'Live nearby pharmacy stock radar and 1-tap pharmacist counter mode',
        '21,480+ Bangladesh DGDA brand & generic medicine price directory',
        'Bilingual Bangla and English clinical safety explanations',
        'Patient & family profile contraindication and allergy checks',
        'Symptom check-up and lab report plain-language guidance',
      ],
    },
    {
      '@type': 'MedicalOrganization',
      '@id': `${APP_BASE_URL}/#organization`,
      name: 'NirnoyDx',
      url: APP_BASE_URL,
      areaServed: {
        '@type': 'Country',
        name: 'Bangladesh',
      },
    },
    {
      '@type': 'FAQPage',
      '@id': `${APP_BASE_URL}/#faq`,
      mainEntity: [
        {
          '@type': 'Question',
          name: 'How does NirnoyDx verify dispensed medicines against a prescription?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Upload photos of your doctor’s prescription and the medicine strips dispensed by the pharmacy. NirnoyDx cross-checks the active generic ingredients, dosage strength, and patient safety profile against 21,480+ indexed Bangladesh medicines.',
          },
        },
        {
          '@type': 'Question',
          name: 'Can I check official DGDA medicine prices and nearby pharmacy stock in Bangladesh?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes. The NirnoyDx Medicine Directory lets you search over 21,480 brand-name medicines and 1,800+ generics in Bangladesh to view unit prices, alternatives, and live nearby partner pharmacy stock.',
          },
        },
      ],
    },
  ],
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(STRUCTURED_DATA_JSON_LD),
          }}
        />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#F6F8F7] text-[#111815] selection:bg-[#133829]/15 selection:text-[#133829] overflow-x-clip"
      >
        <PatientStoreProvider>
          <AppShell>{children}</AppShell>
        </PatientStoreProvider>
      </body>
    </html>
  );
}
