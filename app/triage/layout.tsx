import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Symptom Check-Up & Lab Report Analyzer',
  description:
    'Check symptoms, upload blood or lab reports for plain-language explanations, and get specialist guidance calibrated to your health profile.',
  alternates: {
    canonical: '/triage',
  },
  openGraph: {
    title: 'Symptom Check-Up & Lab Report Analyzer | NirnoyMed Bangladesh',
    description:
      'Check symptoms, upload blood or lab reports for plain-language explanations, and get specialist guidance calibrated to your health profile.',
    url: '/triage',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Symptom Check-Up & Lab Report Analyzer | NirnoyMed Bangladesh',
    description:
      'Check symptoms, upload blood or lab reports for plain-language explanations, and get specialist guidance calibrated to your health profile.',
  },
};

export default function TriageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
