'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'motion/react';
import { ShieldCheck, Activity, Pill, Users } from 'lucide-react';
import {
  usePatientStore,
  DEFAULT_FAMILY_PROFILES,
  FAMILY_PROFILES_STORAGE_KEY,
  ACTIVE_PROFILE_ID_STORAGE_KEY,
  LANGUAGE_STORAGE_KEY,
} from '@/hooks/use-patient-store';
import { cn } from '@/lib/utils';
import type { PatientProfile } from '@/types/medical';

export {
  DEFAULT_FAMILY_PROFILES,
  FAMILY_PROFILES_STORAGE_KEY,
  ACTIVE_PROFILE_ID_STORAGE_KEY,
  LANGUAGE_STORAGE_KEY,
};

interface NavItem {
  href: string;
  labelEn: string;
  labelBn: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    labelEn: 'Verify',
    labelBn: 'যাচাই',
    icon: ShieldCheck,
  },
  {
    href: '/triage',
    labelEn: 'Check-Up',
    labelBn: 'চেকআপ',
    icon: Activity,
  },
  {
    href: '/medicines',
    labelEn: 'Medicines',
    labelBn: 'ঔষধ',
    icon: Pill,
  },
  {
    href: '/profiles',
    labelEn: 'Profiles',
    labelBn: 'প্রোফাইল',
    icon: Users,
  },
];

export interface AppShellRenderProps {
  language: 'bn' | 'en';
  setLanguage: (lang: 'bn' | 'en') => void;
  profiles: PatientProfile[];
  setProfiles: React.Dispatch<React.SetStateAction<PatientProfile[]>>;
  activeProfile: PatientProfile;
  setActiveProfileId: (id: string) => void;
}

interface AppShellProps {
  wash?: 'none' | 'green' | 'amber' | 'rose';
  children:
    | React.ReactNode
    | ((props: AppShellRenderProps) => React.ReactNode);
}

function getTabIndexForPath(pathname: string): number {
  if (pathname === '/') return 0;
  const idx = NAV_ITEMS.findIndex(
    (item) =>
      item.href !== '/' &&
      (pathname === item.href || pathname.startsWith(`${item.href}/`))
  );
  return idx === -1 ? 0 : idx;
}

/**
 * NirnoyDx Minimal Sage & Deep Forest Shared Navigation & Header Shell
 * - Top Header: Brand wordmark on left + Language pill switcher on right
 * - Single Floating Pill Navbar at the bottom of the visible screen with strictly
 *   horizontal left-to-right / right-to-left sliding indicator and directional page transitions.
 */
export function AppShell({ wash = 'none', children }: AppShellProps) {
  const pathname = usePathname() || '/';
  const {
    language,
    setLanguage,
    profiles,
    setProfiles,
    activeProfile,
    setActiveProfileId,
    pageWash,
  } = usePatientStore();

  const viewportProbeRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const navContainerRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const prevLanguageRef = useRef(language);
  const prevTabIndexRef = useRef<number>(getTabIndexForPath(pathname));

  const [clippedBottomOffset, setClippedBottomOffset] = useState(0);
  const [pillMetrics, setPillMetrics] = useState<{
    left: number;
    width: number;
    ready: boolean;
  }>({ left: 6, width: 0, ready: false });

  const activeTabIndex = getTabIndexForPath(pathname);

  // Measure active tab horizontal position (`offsetLeft` & `offsetWidth`) so the nav pill
  // ONLY animates horizontally (left-to-right or right-to-left) and NEVER jumps vertically from below.
  const updateNavPillMetrics = React.useCallback(() => {
    const activeEl = tabRefs.current[activeTabIndex];
    if (!activeEl) return;
    setPillMetrics({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      ready: true,
    });
  }, [activeTabIndex]);

  useLayoutEffect(() => {
    updateNavPillMetrics();
  }, [updateNavPillMetrics, language, pathname]);

  useEffect(() => {
    window.addEventListener('resize', updateNavPillMetrics);
    return () => window.removeEventListener('resize', updateNavPillMetrics);
  }, [updateNavPillMetrics]);

  // Directional horizontal slide transition on `<main>` when switching between tabs
  // Left -> Right tab (e.g. Verify -> Check-Up): content glides in horizontally from right
  // Right -> Left tab (e.g. Profiles -> Medicines): content glides in horizontally from left
  useEffect(() => {
    const prevIdx = prevTabIndexRef.current;
    const nextIdx = activeTabIndex;
    if (prevIdx === nextIdx) return;
    prevTabIndexRef.current = nextIdx;

    const el = mainRef.current;
    if (!el || typeof el.animate !== 'function') return;

    const direction = nextIdx > prevIdx ? 1 : -1;
    el.animate(
      [
        {
          opacity: 0.45,
          transform: `translate3d(${direction * 22}px, 0px, 0px)`,
        },
        {
          opacity: 1,
          transform: 'translate3d(0px, 0px, 0px)',
        },
      ],
      {
        duration: 220,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      }
    );
  }, [activeTabIndex]);

  // Trigger a smooth transition across the workspace whenever language switches
  useEffect(() => {
    if (prevLanguageRef.current === language) return;
    prevLanguageRef.current = language;
    const el = mainRef.current;
    if (!el || typeof el.animate !== 'function') return;
    el.animate(
      [
        {
          opacity: 0.35,
          transform: 'translate3d(0px, 0px, 0px) scale(0.997)',
        },
        {
          opacity: 1,
          transform: 'translate3d(0px, 0px, 0px) scale(1)',
        },
      ],
      {
        duration: 180,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      }
    );
  }, [language]);

  useEffect(() => {
    const probe = viewportProbeRef.current;
    if (!probe || typeof IntersectionObserver === 'undefined') return;

    const thresholds = Array.from({ length: 101 }, (_, i) => i / 100);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const { boundingClientRect, intersectionRect, isIntersecting } = entry;
        if (
          isIntersecting &&
          intersectionRect.height > 180 &&
          boundingClientRect.height > intersectionRect.height + 4
        ) {
          const clipped = Math.max(
            0,
            Math.round(boundingClientRect.bottom - intersectionRect.bottom)
          );
          setClippedBottomOffset(clipped);
        } else {
          setClippedBottomOffset(0);
        }
      },
      { root: null, threshold: thresholds }
    );

    observer.observe(probe);

    const interval = window.setInterval(() => {
      if (!probe) return;
      observer.unobserve(probe);
      observer.observe(probe);
    }, 250);

    return () => {
      window.clearInterval(interval);
      observer.disconnect();
    };
  }, []);

  const effectiveWash = wash !== 'none' ? wash : pageWash;
  const washClass =
    effectiveWash === 'green'
      ? 'wash-safe-green'
      : effectiveWash === 'amber'
        ? 'wash-caution-amber'
        : effectiveWash === 'rose'
          ? 'wash-danger-rose'
          : 'wash-default-forest';

  return (
    <div
      className={cn(
        'relative min-h-dvh w-full text-[#111815] transition-colors duration-300 overflow-x-clip',
        washClass
      )}
    >
      {/* Invisible fixed viewport probe to detect visible bottom inside tablet preview frames */}
      <div
        ref={viewportProbeRef}
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none -z-10"
      />

      {/* Ambient Deep Forest Green (#133829) Background Touches */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none overflow-hidden z-0 print:hidden"
      >
        <div className="absolute -top-20 -right-16 h-[220px] w-[220px] sm:h-[380px] sm:w-[380px] rounded-full bg-[#133829]/[0.04] sm:bg-[#133829]/[0.065] blur-3xl" />
        <div className="hidden sm:block absolute -top-24 -left-20 h-[340px] w-[340px] rounded-full bg-[#133829]/[0.05] blur-3xl" />
        <div className="hidden md:block absolute top-[38%] right-[12%] h-[280px] w-[280px] rounded-full bg-[#133829]/[0.055] blur-2xl" />
        <div className="absolute bottom-[10%] -left-16 sm:left-[6%] h-[200px] w-[200px] sm:h-[320px] sm:w-[320px] rounded-full bg-[#133829]/[0.035] sm:bg-[#133829]/[0.055] blur-3xl" />
      </div>

      {/* ====================================================================
          TOP HEADER BAR (Brand Wordmark | বাংলা/EN Switcher)
         ==================================================================== */}
      <header className="relative z-10 mx-auto w-full max-w-[540px] md:max-w-4xl lg:max-w-6xl xl:max-w-7xl px-4 pt-3.5 pb-1 sm:px-6 lg:px-10 lg:pt-5 flex items-center justify-between gap-4 print:hidden">
        {/* Left: Brand Wordmark */}
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 select-none group shrink-0"
        >
          <span
            aria-hidden="true"
            className="relative flex h-7 w-7 items-center justify-center transition-transform duration-200 group-hover:scale-105"
          >
            <span className="h-6 w-6 rounded-full border-[2.5px] border-[#133829]" />
            <span className="absolute top-0.5 right-0.5 h-2 w-2 rounded-full bg-[#133829] ring-2 ring-[#F6F8F7]" />
          </span>

          <span className="text-xl tracking-tight leading-none whitespace-nowrap">
            <strong className="font-bold text-[#111815]">Nirnoy</strong>
            <span className="font-normal text-[#133829]">Dx</span>
          </span>
        </Link>

        {/* Right: Language Pill Switcher (বাংলা | EN) */}
        <div
          role="group"
          aria-label="Language Toggle"
          className="relative bg-white/90 backdrop-blur-md rounded-full p-1 border border-[#D5E1DA] inline-grid grid-cols-2 items-center shrink-0 shadow-2xs"
        >
          <motion.span
            initial={false}
            animate={{ x: language === 'bn' ? '0%' : '100%' }}
            transition={{
              type: 'spring',
              stiffness: 500,
              damping: 36,
              mass: 0.6,
            }}
            className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-[#133829]"
          />
          <button
            type="button"
            onClick={() => setLanguage('bn')}
            className={cn(
              'relative z-10 rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-150 cursor-pointer font-bangla whitespace-nowrap text-center',
              language === 'bn'
                ? 'text-white'
                : 'text-[#53645C] hover:text-[#111815]'
            )}
          >
            বাংলা
          </button>
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={cn(
              'relative z-10 rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap text-center',
              language === 'en'
                ? 'text-white'
                : 'text-[#53645C] hover:text-[#111815]'
            )}
          >
            EN
          </button>
        </div>
      </header>

      {/* ====================================================================
          MAIN PAGE WORKSPACE
         ==================================================================== */}
      <main
        ref={mainRef}
        className="relative z-10 min-w-0 will-change-[opacity,transform]"
      >
        {typeof children === 'function'
          ? children({
              language,
              setLanguage,
              profiles,
              setProfiles,
              activeProfile,
              setActiveProfileId,
            })
          : children}
      </main>

      {/* ====================================================================
          SINGLE FLOATING PILL NAVBAR AT THE BOTTOM OF THE VISIBLE SCREEN
          Uses a single persistent horizontal indicator (`x` + `width` only)
          so switching tabs from left-to-right or right-to-left glides
          purely horizontally and never jumps up from beneath.
         ==================================================================== */}
      <div
        style={{ bottom: `${16 + clippedBottomOffset}px` }}
        className="fixed inset-x-0 z-50 flex justify-center px-4 pointer-events-none print:hidden"
      >
        <nav
          ref={navContainerRef}
          aria-label="Primary Navigation"
          className="relative pointer-events-auto inline-flex items-center justify-center gap-2 sm:gap-1 rounded-full bg-white/95 backdrop-blur-xl border border-[#DCE5DF] p-1.5 shadow-[0_14px_34px_-10px_rgba(19,56,41,0.2)]"
        >
          {pillMetrics.ready && pillMetrics.width > 0 && (
            <motion.span
              initial={false}
              animate={{
                x: pillMetrics.left,
                width: pillMetrics.width,
              }}
              transition={{
                type: 'spring',
                stiffness: 440,
                damping: 34,
                mass: 0.65,
              }}
              className="pointer-events-none absolute top-1.5 bottom-1.5 left-0 rounded-full bg-[#133829] shadow-xs"
            />
          )}

          {NAV_ITEMS.map((item, idx) => {
            const active = idx === activeTabIndex;
            const Icon = item.icon;
            const label = language === 'bn' ? item.labelBn : item.labelEn;
            return (
              <Link
                key={item.href}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                href={item.href}
                aria-label={label}
                title={label}
                className={cn(
                  'relative z-10 inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 sm:px-4 sm:py-2 text-[13px] font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 select-none',
                  active
                    ? 'text-white'
                    : 'text-[#53645C] hover:text-[#111815]'
                )}
              >
                <Icon className="relative z-10 h-5 w-5 sm:h-4 sm:w-4 shrink-0" />
                <span className="relative z-10 hidden sm:inline">
                  {label}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
