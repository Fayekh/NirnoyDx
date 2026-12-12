'use client';

import React, { useEffect, useState } from 'react';
import { Info, X } from 'lucide-react';
import { safeSessionStorage } from '@/lib/safe-storage';

interface RegionalNotice {
  id: string;
  division: string;
  symptomCategory: string;
  confidence: 'HIGH' | 'MODERATE';
  headlineEn: string;
  headlineBn: string;
  precautionEn: string;
  precautionBn: string;
}

const DISMISSED_STORAGE_KEY = 'nirnoydx_dismissed_health_notices';

function readDismissedIds(): string[] {
  try {
    const raw = safeSessionStorage.getItem(DISMISSED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

export function RegionalHealthNoticeBanner({
  division,
  language,
}: {
  division: string;
  language: 'en' | 'bn';
}) {
  const [notices, setNotices] = useState<RegionalNotice[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>(() =>
    readDismissedIds()
  );

  useEffect(() => {
    const cleanDiv = (division || 'Dhaka').trim();
    let cancelled = false;

    fetch(`/api/health-notices?division=${encodeURIComponent(cleanDiv)}`, {
      method: 'GET',
      cache: 'default',
    })
      .then(async (res) => {
        if (cancelled || !res.ok) return;
        const data = (await res.json()) as { notices?: RegionalNotice[] };
        if (cancelled) return;
        if (Array.isArray(data.notices)) {
          setNotices(data.notices);
        } else {
          setNotices([]);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setNotices([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [division]);

  const visibleNotice = notices.find((n) => !dismissedIds.includes(n.id));
  if (!visibleNotice) {
    return null;
  }

  const headline =
    language === 'bn'
      ? visibleNotice.headlineBn || visibleNotice.headlineEn
      : visibleNotice.headlineEn || visibleNotice.headlineBn;
  const precaution =
    language === 'bn'
      ? visibleNotice.precautionBn || visibleNotice.precautionEn
      : visibleNotice.precautionEn || visibleNotice.precautionBn;

  const handleDismiss = () => {
    setDismissedIds((prev) => {
      const next = prev.includes(visibleNotice.id)
        ? prev
        : [...prev, visibleNotice.id];
      try {
        safeSessionStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write failure
      }
      return next;
    });
  };

  return (
    <aside
      aria-label={
        language === 'bn' ? 'আঞ্চলিক স্বাস্থ্য সতর্কতা' : 'Local health note'
      }
      className="relative flex items-start gap-3 rounded-2xl border border-[#DCE6DF] bg-[#EFF5F1] px-4 py-3 text-[#111815]"
    >
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[#133829] border border-[#DCE6DF]">
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 pr-6">
        <p className="text-[13px] font-semibold leading-snug text-[#133829]">
          {headline}
        </p>
        {precaution && (
          <p className="mt-0.5 text-[12px] leading-relaxed text-[#46574F]">
            {precaution}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label={language === 'bn' ? 'বন্ধ করুন' : 'Dismiss notice'}
        className="absolute right-2.5 top-2.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#53645C] transition-colors hover:bg-white hover:text-[#111815]"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </aside>
  );
}
