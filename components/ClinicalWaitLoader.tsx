'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Check } from 'lucide-react';
import {
  SLOW_WAIT_HELPER_COPY,
  SLOW_WAIT_HELPER_THRESHOLD_MS,
  clampWaitStageIndex,
  getStageLabel,
  getWaitLoaderStages,
  getWaitStageProgress,
  type WaitLoaderLang,
  type WaitLoaderMode,
} from '@/lib/wait-loader-stages';
import { cn } from '@/lib/utils';

export interface ClinicalWaitLoaderProps {
  mode: WaitLoaderMode;
  language: WaitLoaderLang;
  activeStageIndex: number;
  showSlowHelper?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Minimal, GPU-composited waiting component shared by Check-Up and Prescription Verification.
 * - Matches NirnoyDx Minimal Sage & Deep Forest clinical aesthetic (#F4F6F4 / #FFFFFF / #133829 / #EAF0EC)
 * - Uses only GPU-friendly transform, opacity, and SVG stroke-dashoffset animations
 * - Respects prefers-reduced-motion via useReducedMotion()
 * - Never displays a fake numeric countdown timer
 */
export function ClinicalWaitLoader({
  mode,
  language,
  activeStageIndex,
  showSlowHelper,
  compact = false,
  className,
}: ClinicalWaitLoaderProps) {
  const prefersReducedMotion = useReducedMotion();
  const [slowReachedForMode, setSlowReachedForMode] =
    useState<WaitLoaderMode | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSlowReachedForMode(mode);
    }, SLOW_WAIT_HELPER_THRESHOLD_MS);
    return () => window.clearTimeout(timer);
  }, [mode]);

  const stages = getWaitLoaderStages(mode);
  const clampedStage = clampWaitStageIndex(activeStageIndex, mode);
  const activeStage = stages[clampedStage];
  const progressScaleX = getWaitStageProgress(clampedStage, mode);
  const isSlowVisible =
    showSlowHelper !== undefined
      ? showSlowHelper
      : slowReachedForMode === mode;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={`clinical-wait-loader-${mode}`}
      className={cn(
        'w-full bg-white rounded-3xl border border-[#E4EAE6] shadow-2xs flex flex-col items-center text-center',
        compact ? 'px-5 py-6 space-y-4' : 'px-6 py-8 sm:px-8 sm:py-10 space-y-5',
        className
      )}
    >
      {/* 64px x 64px Centered Kinetic Mark */}
      <div className="relative flex h-16 w-16 items-center justify-center shrink-0">
        {!prefersReducedMotion && (
          <>
            {/* Breathing Concentric Ring 1 */}
            <motion.span
              aria-hidden="true"
              initial={{ scale: 0.92, opacity: 0.35 }}
              animate={{ scale: 1.28, opacity: 0 }}
              transition={{
                duration: 2.2,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className="pointer-events-none absolute inset-0 rounded-full border-[1.5px] border-[#133829]"
            />
            {/* Breathing Concentric Ring 2 (Out of Phase) */}
            <motion.span
              aria-hidden="true"
              initial={{ scale: 0.92, opacity: 0.35 }}
              animate={{ scale: 1.28, opacity: 0 }}
              transition={{
                duration: 2.2,
                repeat: Infinity,
                ease: 'easeInOut',
                delay: 1.1,
              }}
              className="pointer-events-none absolute inset-0 rounded-full border-[1.5px] border-[#133829]"
            />
          </>
        )}

        {/* Center Clinical Medallion */}
        <div className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full bg-[#EAF0EC] border border-[#133829]/15">
          {mode === 'checkup' ? (
            <svg
              width="32"
              height="24"
              viewBox="0 0 36 24"
              fill="none"
              aria-hidden="true"
              className="overflow-visible"
            >
              {/* Faint static pulse track for subtle depth */}
              <path
                d="M2 12H9L12.5 5L16.5 19L20.5 9L23.5 12H34"
                stroke="#133829"
                strokeOpacity="0.18"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {prefersReducedMotion ? (
                <path
                  d="M2 12H9L12.5 5L16.5 19L20.5 9L23.5 12H34"
                  stroke="#133829"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : (
                <motion.path
                  d="M2 12H9L12.5 5L16.5 19L20.5 9L23.5 12H34"
                  stroke="#133829"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="64"
                  initial={{ strokeDashoffset: 64, opacity: 0.3 }}
                  animate={{
                    strokeDashoffset: [64, 0, -64],
                    opacity: [0.35, 1, 0.25],
                  }}
                  transition={{
                    duration: 1.8,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                />
              )}
            </svg>
          ) : (
            <div className="relative flex h-8 w-7 items-center justify-center overflow-hidden">
              {/* Minimalist Rounded Document SVG */}
              <svg
                width="26"
                height="30"
                viewBox="0 0 26 30"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  x="2"
                  y="2"
                  width="22"
                  height="26"
                  rx="5"
                  fill="#FFFFFF"
                  stroke="#133829"
                  strokeWidth="1.8"
                />
                <line
                  x1="7"
                  y1="10"
                  x2="19"
                  y2="10"
                  stroke="#133829"
                  strokeOpacity="0.32"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <line
                  x1="7"
                  y1="15"
                  x2="17"
                  y2="15"
                  stroke="#133829"
                  strokeOpacity="0.32"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <line
                  x1="7"
                  y1="20"
                  x2="14"
                  y2="20"
                  stroke="#133829"
                  strokeOpacity="0.32"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>

              {/* Soft Horizontal Scan Line Gliding Smoothly Inside the Document */}
              {!prefersReducedMotion && (
                <motion.span
                  aria-hidden="true"
                  initial={{ y: -8, opacity: 0.85 }}
                  animate={{ y: [-8, 8, -8], opacity: [0.65, 1, 0.65] }}
                  transition={{
                    duration: 1.8,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  className="pointer-events-none absolute left-1 right-1 h-[2px] rounded-full bg-[#133829]"
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Smooth Active Stage Label */}
      <div className="w-full max-w-sm space-y-3">
        <div className="min-h-[28px] flex items-center justify-center">
          <AnimatePresence mode="wait">
            <motion.p
              key={activeStage.id}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 6 }
              }
              animate={{ opacity: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -4 }
              }
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="text-[16px] sm:text-[17px] font-bold tracking-tight text-[#111815]"
            >
              {getStageLabel(activeStage, language)}
            </motion.p>
          </AnimatePresence>
        </div>

        {/* Compact 4px Rounded Horizontal Progress Track (GPU scaleX) */}
        <div
          aria-hidden="true"
          className="h-1 w-full rounded-full bg-[#EAF0EC] overflow-hidden"
        >
          <motion.div
            initial={false}
            animate={{ scaleX: progressScaleX }}
            transition={{
              duration: prefersReducedMotion ? 0.15 : 0.45,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="h-full w-full origin-left rounded-full bg-[#133829]"
          />
        </div>
      </div>

      {/* Step Progression List with Spring-Animated Checkmarks */}
      <ul className="w-full max-w-xs space-y-2 text-left pt-1">
        {stages.map((stage, idx) => {
          const isCompleted = idx < clampedStage;
          const isCurrent = idx === clampedStage;
          return (
            <li
              key={stage.id}
              className={cn(
                'flex items-center gap-2.5 text-[13px] transition-opacity duration-200',
                isCompleted
                  ? 'text-[#133829] font-medium'
                  : isCurrent
                    ? 'text-[#111815] font-semibold'
                    : 'text-[#86968E] font-normal'
              )}
            >
              <span
                className={cn(
                  'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-200',
                  isCompleted
                    ? 'bg-[#133829] border-[#133829] text-white'
                    : isCurrent
                      ? 'bg-[#EAF0EC] border-[#133829]/45 text-[#133829]'
                      : 'bg-[#F4F6F4] border-[#DCE4DF] text-transparent'
                )}
              >
                {isCompleted ? (
                  <motion.span
                    initial={
                      prefersReducedMotion
                        ? { opacity: 1 }
                        : { scale: 0.6, opacity: 0 }
                    }
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{
                      type: 'spring',
                      stiffness: 420,
                      damping: 22,
                    }}
                    className="inline-flex"
                  >
                    <Check className="h-3 w-3 stroke-[2.8]" />
                  </motion.span>
                ) : isCurrent ? (
                  <motion.span
                    animate={
                      prefersReducedMotion
                        ? { opacity: 1 }
                        : { scale: [0.85, 1.15, 0.85], opacity: [0.6, 1, 0.6] }
                    }
                    transition={{
                      duration: 1.5,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="h-1.5 w-1.5 rounded-full bg-[#133829]"
                  />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#CBD5D0]" />
                )}
              </span>

              <span className="leading-snug">
                {getStageLabel(stage, language)}
              </span>
            </li>
          );
        })}
      </ul>

      {/* Calm Helper Line After 10 Seconds (Zero Numeric Countdown) */}
      <AnimatePresence>
        {isSlowVisible && (
          <motion.p
            initial={
              prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }
            }
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="text-[12px] font-medium text-[#53645C] pt-1 max-w-xs leading-relaxed"
          >
            {SLOW_WAIT_HELPER_COPY[language]}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
