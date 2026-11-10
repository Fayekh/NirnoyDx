import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Bangladesh Medicine & DGDA Price Directory (21,480+ Brands)',
  description:
    'Search 21,480+ Bangladesh brand medicines and 1,800+ generics. View official DGDA unit prices, indications, dosages, and verified generic alternatives.',
  alternates: {
    canonical: '/medicines',
  },
  openGraph: {
    title:
      'Bangladesh Medicine & DGDA Price Directory (21,480+ Brands) | NirnoyMed',
    description:
      'Search 21,480+ Bangladesh brand medicines and 1,800+ generics. View official DGDA unit prices, indications, dosages, and verified generic alternatives.',
    url: '/medicines',
  },
  twitter: {
    card: 'summary_large_image',
    title:
      'Bangladesh Medicine & DGDA Price Directory (21,480+ Brands) | NirnoyMed',
    description:
      'Search 21,480+ Bangladesh brand medicines and 1,800+ generics. View official DGDA unit prices, indications, dosages, and verified generic alternatives.',
  },
};

export default function MedicinesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
