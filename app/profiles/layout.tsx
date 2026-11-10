import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Family Health Profiles & Medication Safety',
  description:
    'Manage family member health profiles, chronic conditions, drug allergies, and clinical notes for personalized prescription safety checks.',
  alternates: {
    canonical: '/profiles',
  },
  openGraph: {
    title: 'Family Health Profiles & Medication Safety | NirnoyMed Bangladesh',
    description:
      'Manage family member health profiles, chronic conditions, drug allergies, and clinical notes for personalized prescription safety checks.',
    url: '/profiles',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Family Health Profiles & Medication Safety | NirnoyMed Bangladesh',
    description:
      'Manage family member health profiles, chronic conditions, drug allergies, and clinical notes for personalized prescription safety checks.',
  },
};

export default function ProfilesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
