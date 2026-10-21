'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ShieldCheck,
  ScanLine,
  Stethoscope,
  Pill,
  Users,
  Globe,
  HeartPulse,
  Sparkles,
  ChevronRight,
} from 'lucide-react';
import {
  LIQUID_SPRING,
  GlassBadge,
} from '@/components/ui/liquid-glass';
import {
  DEFAULT_FAMILY_PROFILES,
  FAMILY_PROFILES_STORAGE_KEY,
} from '@/components/intake/family-profile-bar';
import type { PatientProfile, VerificationResponse } from '@/types/kurenix';

export const ACTIVE_PROFILE_ID_STORAGE_KEY = 'kurenix_active_profile_id';
export const LANGUAGE_STORAGE_KEY = 'kurenix_language';
export const SCAN_HISTORY_STORAGE_KEY = 'kurenix_scan_history';

export interface SavedScanHistoryEntry {
  id: string;
  createdAt: string;
  profileId: string;
  profileName: string;
  scenarioMode: VerificationResponse['scenarioMode'];
  verdictLevel: VerificationResponse['verdictLevel'];
  verdictTitleBn: string;
  verdictTitleEn: string;
  medicineCount: number;
  medicineSummary?: string[];
  fullResponse?: VerificationResponse;
}

export interface NavItemConfig {
  href: string;
  labelEn: string;
  labelBn: string;
  shortLabelEn: string;
  shortLabelBn: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const KURENIX_NAV_ITEMS: NavItemConfig[] = [
  {
    href: '/',
    labelEn: 'Verify Medicine',
    labelBn: 'প্রেসক্রিপশন ও ওষুধ যাচাই',
    shortLabelEn: 'Verify',
    shortLabelBn: 'ওষুধ যাচাই',
    icon: ScanLine,
  },
  {
    href: '/triage',
    labelEn: 'Symptom Checkup',
    labelBn: 'লক্ষণ ও প্রাথমিক চেকআপ',
    shortLabelEn: 'Checkup',
    shortLabelBn: 'চেকআপ',
    icon: Stethoscope,
  },
  {
    href: '/medicines',
    labelEn: 'Medicine DB',
    labelBn: 'ওষুধ ও জেনেরিক খুঁজুন',
    shortLabelEn: 'Medicines',
    shortLabelBn: 'ওষুধ খুঁজুন',
    icon: Pill,
  },
  {
    href: '/profiles',
    labelEn: 'Family Vault',
    labelBn: 'পরিবারের হেলথ প্রোফাইল',
    shortLabelEn: 'Family',
    shortLabelBn: 'প্রোফাইল',
    icon: Users,
  },
];

export interface AppShellProps {
  children: React.ReactNode;
  language?: 'bn' | 'en';
  onLanguageChange?: (lang: 'bn' | 'en') => void;
  selectedProfile?: PatientProfile;
  onSelectProfile?: (profile: PatientProfile) => void;
}

export function AppShell({
  children,
  language: controlledLanguage,
  onLanguageChange,
  selectedProfile: controlledProfile,
  onSelectProfile,
}: AppShellProps) {
  const pathname = usePathname() || '/';

  const [internalLanguage, setInternalLanguage] = useState<'bn' | 'en'>('bn');
  const [profiles, setProfiles] = useState<PatientProfile[]>(
    DEFAULT_FAMILY_PROFILES
  );
  const [internalProfile, setInternalProfile] = useState<PatientProfile>(
    DEFAULT_FAMILY_PROFILES[1]
  );

  const activeLanguage = controlledLanguage ?? internalLanguage;
  const activeProfile = controlledProfile ?? internalProfile;

  // Hydrate profiles, active profile ID, and language preference from localStorage
  useEffect(() => {
    try {
      const savedLang = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (savedLang === 'bn' || savedLang === 'en') {
        setInternalLanguage(savedLang);
        onLanguageChange?.(savedLang);
      }

      const rawProfiles = window.localStorage.getItem(
        FAMILY_PROFILES_STORAGE_KEY
      );
      let loadedProfiles = DEFAULT_FAMILY_PROFILES;
      if (rawProfiles) {
        const parsed = JSON.parse(rawProfiles) as PatientProfile[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          loadedProfiles = parsed;
          setProfiles(parsed);
        }
      } else {
        window.localStorage.setItem(
          FAMILY_PROFILES_STORAGE_KEY,
          JSON.stringify(DEFAULT_FAMILY_PROFILES)
        );
      }

      const savedProfileId = window.localStorage.getItem(
        ACTIVE_PROFILE_ID_STORAGE_KEY
      );
      if (savedProfileId) {
        const found = loadedProfiles.find((p) => p.id === savedProfileId);
        if (found) {
          setInternalProfile(found);
          onSelectProfile?.(found);
        }
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLanguageSwitch = (nextLang: 'bn' | 'en') => {
    setInternalLanguage(nextLang);
    onLanguageChange?.(nextLang);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLang);
    } catch {
      // Ignore storage errors
    }
  };

  const handleCycleOrSelectProfile = (profile: PatientProfile) => {
    setInternalProfile(profile);
    onSelectProfile?.(profile);
    try {
      window.localStorage.setItem(ACTIVE_PROFILE_ID_STORAGE_KEY, profile.id);
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div className="relative min-h-dvh w-full bg-medical-mesh text-slate-900 selection:bg-violet-500/20 selection:text-violet-950">
      {/* Ambient Decorative White & Purple Orbs Behind Frosted Glass */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      >
        <div className="absolute -top-28 -left-24 h-[26rem] w-[26rem] rounded-full bg-violet-400/20 blur-3xl" />
        <div className="absolute top-1/4 -right-24 h-[30rem] w-[30rem] rounded-full bg-purple-300/25 blur-3xl" />
        <div className="absolute -bottom-28 left-1/3 h-96 w-96 rounded-full bg-fuchsia-200/30 blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-dvh max-w-[1440px] gap-6 px-3 sm:px-6 lg:px-8 py-3 lg:py-6">
        {/* ===================================================================
         * DESKTOP FLOATING FROSTED GLASS SIDEBAR (lg and up)
         * =================================================================== */}
        <aside
          aria-label="Desktop Feature Sidebar"
          className="hidden lg:flex w-72 shrink-0 flex-col justify-between rounded-3xl liquid-glass-panel p-5 sticky top-6 h-[calc(100dvh-3rem)]"
        >
          <div className="space-y-6">
            {/* Brand Header */}
            <Link
              href="/"
              className="flex items-center gap-3 group focus:outline-none"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-600 text-white shadow-[0_10px_25px_-5px_rgba(124,58,237,0.55)] border border-white/40 transition-transform group-hover:scale-105">
                <ShieldCheck className="h-6 w-6" />
              </span>
              <div>
                <span className="block text-xl font-bold tracking-tight text-slate-900">
                  KureNix
                </span>
                <span className="block text-xs font-medium text-violet-700">
                  AI Clinical Firewall
                </span>
              </div>
            </Link>

            {/* Primary 4-Route Navigation with Animated Purple Pill */}
            <nav
              aria-label="KureNix Features"
              className="space-y-1.5"
            >
              {KURENIX_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.href === '/'
                    ? pathname === '/'
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`relative flex items-center gap-3.5 rounded-2xl px-4 py-3.5 text-sm transition-colors ${
                      isActive
                        ? 'text-white font-semibold'
                        : 'text-slate-700 hover:text-violet-950 hover:bg-violet-50/75 font-medium'
                    }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="activeNavPill"
                        transition={LIQUID_SPRING}
                        className="absolute inset-0 rounded-2xl bg-gradient-to-r from-violet-600 to-purple-600 shadow-[0_10px_24px_-6px_rgba(124,58,237,0.50)] border border-white/30"
                      />
                    )}
                    <Icon
                      className={`relative z-10 h-5 w-5 shrink-0 ${
                        isActive ? 'text-white' : 'text-violet-600'
                      }`}
                    />
                    <div className="relative z-10 min-w-0 flex-1">
                      <p className="truncate leading-snug">{item.labelEn}</p>
                      <p
                        className={`truncate text-xs ${
                          isActive ? 'text-violet-100' : 'text-slate-500'
                        }`}
                      >
                        {item.labelBn}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Bottom Sidebar Active Patient Card & Clinical Trust Badge */}
          <div className="space-y-3 pt-4 border-t border-violet-200/60">
            <div className="rounded-2xl bg-violet-50/85 border border-violet-200/70 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-violet-700 flex items-center gap-1">
                  <HeartPulse className="h-3.5 w-3.5" />
                  <span>Active Patient</span>
                </span>
                <Link
                  href="/profiles"
                  className="text-[11px] font-semibold text-violet-700 hover:text-violet-950 inline-flex items-center gap-0.5"
                >
                  <span>Manage</span>
                  <ChevronRight className="h-3 w-3" />
                </Link>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {profiles.map((prof) => {
                  const selected = prof.id === activeProfile.id;
                  return (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => handleCycleOrSelectProfile(prof)}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold dosage-num transition-all cursor-pointer ${
                        selected
                          ? 'bg-violet-600 text-white shadow-sm'
                          : 'bg-white/85 text-slate-700 hover:bg-violet-100/80 border border-violet-200/60'
                      }`}
                    >
                      {prof.name} ({prof.age}
                      {prof.gender[0]})
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] text-slate-600 leading-relaxed truncate">
                {activeProfile.chronicConditions.length > 0
                  ? activeProfile.chronicConditions.join(' · ')
                  : 'No chronic conditions'}
              </p>
            </div>

            <div className="flex items-center gap-2 px-1 text-[11px] text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-violet-600 shrink-0" />
              <span>Zero-Cost BD MedEx pg_trgm + Gemini Flash</span>
            </div>
          </div>
        </aside>

        {/* ===================================================================
         * MAIN WORKSPACE COLUMN (Top Glass Header + Route Content)
         * =================================================================== */}
        <div className="flex-1 min-w-0 flex flex-col pb-24 lg:pb-6">
          {/* Sleek Top Glass Header Bar */}
          <header className="sticky top-3 z-30 mb-6 rounded-3xl liquid-glass-panel px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
            {/* Mobile Brand Mark / Desktop Active Route Context */}
            <div className="flex items-center gap-3 min-w-0">
              <Link
                href="/"
                className="flex lg:hidden items-center gap-2.5 shrink-0"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 text-white shadow-sm">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <span className="text-base font-bold tracking-tight text-slate-900">
                  KureNix
                </span>
              </Link>

              <div className="hidden lg:flex items-center gap-2.5">
                <GlassBadge tone="violet">
                  {activeLanguage === 'bn'
                    ? 'বাংলাদেশ ফার্মেসি ও প্রেসক্রিপশন ভেরিফায়ার'
                    : 'Bangladesh Clinical & Pharmacy Verifier'}
                </GlassBadge>
              </div>
            </div>

            {/* Right Controls: Quick Family Member Selector Pill + Language Toggle Pill */}
            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              {/* Mobile (< sm): Compact 1-Tap Active Member Cycling Pill */}
              <button
                type="button"
                aria-label="Cycle Active Family Member"
                onClick={() => {
                  const idx = profiles.findIndex((p) => p.id === activeProfile.id);
                  const next = profiles[(idx + 1) % profiles.length] || profiles[0];
                  handleCycleOrSelectProfile(next);
                }}
                className="sm:hidden inline-flex items-center gap-1.5 min-h-[34px] rounded-full bg-gradient-to-r from-violet-600 to-purple-600 px-3 py-1 text-xs font-semibold text-white shadow-xs dosage-num cursor-pointer"
              >
                <span>{activeProfile.name}</span>
                <span className="opacity-85">
                  · {activeProfile.age}
                  {activeProfile.gender[0]}
                </span>
              </button>

              {/* Tablet & Desktop (sm+): 3-Member Quick Family Profile Switcher */}
              <div
                role="group"
                aria-label="Quick Family Profile Switcher"
                className="hidden sm:flex items-center gap-1 rounded-full bg-violet-100/75 border border-violet-200/80 p-1"
              >
                {profiles.slice(0, 3).map((prof) => {
                  const isSelected = prof.id === activeProfile.id;
                  return (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => handleCycleOrSelectProfile(prof)}
                      className={`min-h-[32px] rounded-full px-3 py-1 text-xs font-semibold dosage-num transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-sm'
                          : 'text-violet-950 hover:bg-white/70'
                      }`}
                    >
                      <span>{prof.name}</span>
                      <span className="opacity-85">
                        {' '}
                        · {prof.age}
                        {prof.gender[0]}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Global Language Toggle Pill (বাংলা / EN) */}
              <div
                role="group"
                aria-label="Language Toggle"
                className="inline-flex items-center rounded-full bg-white/85 border border-violet-200/80 p-1 shadow-xs"
              >
                <Globe className="h-3.5 w-3.5 text-violet-600 ml-2 mr-1 hidden sm:inline" />
                <button
                  type="button"
                  aria-pressed={activeLanguage === 'bn'}
                  onClick={() => handleLanguageSwitch('bn')}
                  className={`min-h-[30px] sm:min-h-[32px] rounded-full px-2 sm:px-2.5 py-0.5 sm:py-1 text-xs font-bold transition-all cursor-pointer ${
                    activeLanguage === 'bn'
                      ? 'bg-violet-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-violet-950'
                  }`}
                >
                  বাংলা
                </button>
                <button
                  type="button"
                  aria-pressed={activeLanguage === 'en'}
                  onClick={() => handleLanguageSwitch('en')}
                  className={`min-h-[30px] sm:min-h-[32px] rounded-full px-2 sm:px-2.5 py-0.5 sm:py-1 text-xs font-bold transition-all cursor-pointer ${
                    activeLanguage === 'en'
                      ? 'bg-violet-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-violet-950'
                  }`}
                >
                  EN
                </button>
              </div>
            </div>
          </header>

          {/* Main Page Content */}
          <main className="flex-1">{children}</main>
        </div>
      </div>

      {/* =====================================================================
       * MOBILE FLOATING LIQUID GLASS BOTTOM NAVIGATION DOCK (< lg)
       * ===================================================================== */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden fixed bottom-4 inset-x-4 z-40 rounded-3xl liquid-glass-panel p-1.5 shadow-[0_20px_45px_-12px_rgba(109,40,217,0.28)]"
      >
        <div className="grid grid-cols-4 gap-1">
          {KURENIX_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex flex-col items-center justify-center min-h-[54px] rounded-2xl px-2 py-1.5 text-center transition-colors ${
                  isActive
                    ? 'text-white font-semibold'
                    : 'text-slate-600 hover:text-violet-900 font-medium'
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="mobileActiveNavPill"
                    transition={LIQUID_SPRING}
                    className="absolute inset-0 rounded-2xl bg-gradient-to-r from-violet-600 to-purple-600 shadow-sm"
                  />
                )}
                <Icon
                  className={`relative z-10 h-4 w-4 mb-0.5 ${
                    isActive ? 'text-white' : 'text-violet-600'
                  }`}
                />
                <span className="relative z-10 text-[11px] leading-tight truncate max-w-full">
                  {activeLanguage === 'bn'
                    ? item.shortLabelBn
                    : item.shortLabelEn}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
