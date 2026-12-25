'use client';

import React from 'react';
import { UserCheck } from 'lucide-react';
import { formatProfileAttributionText } from '@/lib/sample-profile';

interface ProfileAttributionPillProps {
  facts?: string[] | null;
  language: 'bn' | 'en';
  className?: string;
}

/**
 * Clean, plain-language bilingual pill showing which saved profile facts
 * informed a personalized warning or clinical recommendation.
 */
export function ProfileAttributionPill({
  facts,
  language,
  className = '',
}: ProfileAttributionPillProps) {
  const text = formatProfileAttributionText(facts, language);
  if (!text) return null;

  return (
    <div
      data-testid="profile-attribution-pill"
      className={`inline-flex items-start gap-1.5 rounded-2xl bg-[#EAF0EC] border border-[#133829]/15 px-3 py-1.5 text-[11.5px] font-semibold leading-snug text-[#133829] ${className}`}
    >
      <UserCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#133829]" />
      <span>{text}</span>
    </div>
  );
}
