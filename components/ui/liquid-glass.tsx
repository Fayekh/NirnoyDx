'use client';

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence, type HTMLMotionProps } from 'framer-motion';
import { ChevronDown, Check, Plus } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import type { PatientProfile } from '@/types/medical';

export const LIQUID_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 30,
  mass: 0.7,
};

export const FADE_UP_VARIANTS = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      type: 'spring' as const,
      stiffness: 340,
      damping: 28,
    },
  },
};

export const STAGGER_CONTAINER_VARIANTS = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.055,
      delayChildren: 0.02,
    },
  },
};

export type GlassVariant =
  | 'default'
  | 'elevated'
  | 'indigo'
  | 'forest'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'violet';

interface GlassContainerProps {
  children: React.ReactNode;
  className?: string;
  wash?: 'none' | 'green' | 'amber' | 'rose';
}

/**
 * Clean Minimal Sage (`#F4F6F4`) clinical workspace container with optional
 * contextual result top wash (`wash-safe-green`, `wash-caution-amber`, `wash-danger-rose`).
 */
export function GlassContainer({
  children,
  className,
  wash = 'none',
}: GlassContainerProps) {
  const washClass =
    wash === 'green'
      ? 'wash-safe-green'
      : wash === 'amber'
      ? 'wash-caution-amber'
      : wash === 'rose'
      ? 'wash-danger-rose'
      : '';

  return (
    <div
      className={cn(
        'w-full text-[#111815] transition-colors duration-300',
        washClass
      )}
    >
      <div
        className={cn(
          'mx-auto w-full max-w-[540px] md:max-w-4xl lg:max-w-6xl xl:max-w-7xl px-4 pt-2 pb-28 sm:px-6 lg:px-10 lg:pt-3 lg:pb-24',
          className
        )}
      >
        {children}
      </div>
    </div>
  );
}

interface GlassCardProps extends HTMLMotionProps<'div'> {
  variant?: GlassVariant;
  interactive?: boolean;
  noPadding?: boolean;
  children: React.ReactNode;
}

const CARD_VARIANT_STYLES: Record<GlassVariant, string> = {
  default: 'bg-white border border-[#E4EAE6] text-[#111815] rounded-2xl',
  elevated:
    'bg-white border border-[#D8E2DC] text-[#111815] rounded-2xl shadow-xs',
  indigo: 'bg-[#133829] border border-[#133829] text-white rounded-2xl',
  forest: 'bg-[#133829] border border-[#133829] text-white rounded-2xl',
  emerald: 'bg-[#EEF9F2] border border-[#C6E9D4] text-[#0F3823] rounded-2xl',
  amber: 'bg-[#FDF7E7] border border-[#EFE0B4] text-[#4A2E0B] rounded-2xl',
  rose: 'bg-[#FDF0F0] border border-[#F3CACA] text-[#4C1414] rounded-2xl',
  violet: 'bg-white border border-[#E4EAE6] text-[#111815] rounded-2xl',
};

export function GlassCard({
  variant = 'default',
  interactive = false,
  noPadding = false,
  className,
  children,
  ...props
}: GlassCardProps) {
  return (
    <motion.div
      initial={false}
      whileHover={interactive ? { y: -1.5 } : undefined}
      whileTap={interactive ? { scale: 0.99 } : undefined}
      transition={LIQUID_SPRING}
      className={cn(
        CARD_VARIANT_STYLES[variant],
        !noPadding && 'p-5',
        interactive && 'cursor-pointer transition-colors hover:border-[#133829]/40',
        className
      )}
      {...props}
    >
      {children}
    </motion.div>
  );
}

interface GlassButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'emerald' | 'ghost' | 'cta';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  ready?: boolean;
  icon?: React.ReactNode;
  leftIcon?: React.ReactNode;
}

export function GlassButton({
  variant = 'primary',
  size = 'md',
  loading = false,
  ready = true,
  icon,
  leftIcon,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}: GlassButtonProps) {
  const resolvedIcon = icon || leftIcon;
  const sizeClasses = {
    sm: 'px-3.5 py-2 text-xs rounded-xl gap-1.5',
    md: 'px-4 py-3 text-sm rounded-2xl gap-2',
    lg: 'px-5 py-4 text-base rounded-2xl gap-2.5',
  };

  const variantClasses = {
    primary:
      'bg-[#133829] text-white hover:bg-[#0E2B1F] active:bg-[#0A2017] font-semibold',
    cta: ready
      ? 'bg-[#133829] text-white hover:bg-[#0E2B1F] font-semibold shadow-xs'
      : 'bg-[#DCE2DF] text-[#53645C] hover:bg-[#D1D9D5] font-semibold',
    secondary:
      'bg-white text-[#111815] border border-[#E4EAE6] hover:bg-[#EAF0EC]/60 font-medium',
    emerald:
      'bg-[#157F4B] text-white hover:bg-[#11693E] font-semibold',
    danger:
      'bg-[#C53030] text-white hover:bg-[#A82525] font-semibold',
    ghost:
      'bg-[#EAF0EC] text-[#133829] hover:bg-[#DCE6E0] font-medium',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center tracking-tight transition-all duration-150 select-none cursor-pointer disabled:opacity-55 disabled:pointer-events-none',
        sizeClasses[size],
        variantClasses[variant],
        className
      )}
      {...props}
    >
      {loading ? (
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      ) : (
        resolvedIcon && <span className="shrink-0">{resolvedIcon}</span>
      )}
      <span>{children}</span>
    </button>
  );
}

interface GlassPillProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  tone?: 'default' | 'emerald' | 'amber' | 'rose' | 'purple' | 'violet';
  badgeText?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}

export function GlassPill({
  active = false,
  tone = 'default',
  badgeText,
  icon,
  className,
  children,
  type = 'button',
  ...props
}: GlassPillProps) {
  const defaultStyle = active
    ? 'bg-[#133829] text-white border-[#133829] font-semibold'
    : 'bg-white text-[#111815] border-[#E4EAE6] hover:bg-[#EAF0EC]/60 font-medium';

  const toneStyles = {
    default: defaultStyle,
    purple: defaultStyle,
    violet: defaultStyle,
    emerald: active
      ? 'bg-[#157F4B] text-white border-[#157F4B] font-semibold'
      : 'bg-[#DFF5E8] text-[#157F4B] border-[#BBE5CC] font-medium',
    amber: active
      ? 'bg-[#B46914] text-white border-[#B46914] font-semibold'
      : 'bg-[#FBF0D1] text-[#8A4E0B] border-[#E8D29B] font-medium',
    rose: active
      ? 'bg-[#C53030] text-white border-[#C53030] font-semibold'
      : 'bg-[#FDE2E2] text-[#A62424] border-[#F3B8B8] font-medium',
  };

  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs sm:text-sm transition-all duration-150 select-none cursor-pointer',
        toneStyles[tone],
        className
      )}
      {...props}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
      {badgeText && (
        <span className="ml-1 rounded-full bg-black/10 px-1.5 py-0.5 text-[10px]">
          {badgeText}
        </span>
      )}
    </button>
  );
}

interface GlassInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

export function GlassInput({
  label,
  leftIcon,
  rightSlot,
  className,
  id,
  ...props
}: GlassInputProps) {
  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-semibold text-[#53645C]"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <div className="pointer-events-none absolute left-4 text-[#53645C]">
            {leftIcon}
          </div>
        )}
        <input
          id={id}
          className={cn(
            'w-full rounded-2xl bg-white border border-[#E4EAE6] px-4 py-3.5 text-sm text-[#111815] placeholder:text-[#7A8A82] transition-all focus:border-[#133829] focus:outline-none',
            leftIcon ? 'pl-11' : '',
            rightSlot ? 'pr-14' : '',
            className
          )}
          {...props}
        />
        {rightSlot && (
          <div className="absolute right-2 flex items-center">{rightSlot}</div>
        )}
      </div>
    </div>
  );
}

/**
 * Signature Profile Selector Pill:
 * Compact white rounded-full pill (`[ (A) Ayesha 31 y ⌄ ]`) with `#133829` circular initial avatar,
 * bold name, muted age (`31 y`), and chevron `⌄` that opens a quick family switcher popover.
 */
interface ProfileSelectorPillProps {
  profiles: PatientProfile[];
  activeProfile: PatientProfile;
  onSelectProfile: (id: string) => void;
  onOpenQuickProfile?: () => void;
  language?: 'bn' | 'en';
}

export function ProfileSelectorPill({
  profiles,
  activeProfile,
  onSelectProfile,
  onOpenQuickProfile,
  language = 'en',
}: ProfileSelectorPillProps) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const hasMembers = profiles.length > 0;
  const initial = hasMembers
    ? (activeProfile.name || 'P').trim().charAt(0).toUpperCase()
    : '+';

  return (
    <div ref={dropdownRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => {
          if (!hasMembers && onOpenQuickProfile) {
            onOpenQuickProfile();
            return;
          }
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        aria-label="Select patient profile"
        className="bg-white rounded-full py-1.5 pl-1.5 pr-3.5 border border-[#E4EAE6] shadow-2xs inline-flex items-center gap-2 hover:border-[#133829]/40 transition-colors cursor-pointer"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#133829] text-xs font-bold text-white">
          {initial}
        </span>
        {hasMembers ? (
          <>
            <span className="text-sm font-bold text-[#111815] leading-none">
              {activeProfile.name}
            </span>
            <span className="text-xs font-medium text-[#687870] tabular-nums leading-none">
              {activeProfile.age} {language === 'bn' ? 'বছর' : 'y'}
            </span>
          </>
        ) : (
          <span className="text-xs sm:text-sm font-semibold text-[#111815] leading-none">
            {language === 'bn'
              ? 'প্রোফাইল তৈরি / নির্বাচন করুন'
              : 'Create / Select Profile'}
          </span>
        )}
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 text-[#687870] ml-0.5 transition-transform duration-200',
            open && 'rotate-180 text-[#133829]'
          )}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute left-0 mt-2 w-64 rounded-2xl bg-white border border-[#E4EAE6] shadow-xl p-1.5 z-50 space-y-1 origin-top-left"
          >
            {hasMembers ? (
              profiles.map((prof) => {
                const isSelected = prof.id === activeProfile.id;
                const profInit = (prof.name || 'P')
                  .trim()
                  .charAt(0)
                  .toUpperCase();
                return (
                  <button
                    key={prof.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectProfile(prof.id);
                      setOpen(false);
                    }}
                    className={cn(
                      'w-full flex items-center justify-between rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-[#EAF0EC] text-[#133829]'
                        : 'hover:bg-[#F4F6F4] text-[#111815]'
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#133829] text-xs font-bold text-white">
                        {profInit}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#111815] truncate">
                          {prof.name}{' '}
                          <span className="font-normal text-[#687870] tabular-nums">
                            {prof.age} {language === 'bn' ? 'বছর' : 'y'}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#687870] truncate">
                          {prof.chronicConditions.length > 0
                            ? prof.chronicConditions.join(' · ')
                            : language === 'bn'
                              ? 'সাধারণ প্রোফাইল'
                              : 'No chronic conditions'}
                        </p>
                      </div>
                    </div>
                    {isSelected && (
                      <Check className="h-4 w-4 text-[#133829] shrink-0" />
                    )}
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-2.5 text-xs text-[#64706A]">
                {language === 'bn'
                  ? 'এখনও কোনো সদস্য যোগ করা হয়নি।'
                  : 'No family members added yet.'}
              </div>
            )}

            <div className={cn(hasMembers && 'border-t border-[#E4EAE6] pt-1 mt-1')}>
              {onOpenQuickProfile ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenQuickProfile();
                  }}
                  className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#133829] hover:bg-[#EAF0EC]/60 transition-colors cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>
                    {language === 'bn'
                      ? 'নতুন প্রোফাইল তৈরি করুন'
                      : 'Create new profile'}
                  </span>
                </button>
              ) : null}
              <Link
                href="/profiles"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#133829] hover:bg-[#EAF0EC]/60 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {hasMembers
                    ? language === 'bn'
                      ? 'পরিবারের প্রোফাইল পরিচালনা'
                      : 'Manage family profiles'
                    : language === 'bn'
                      ? 'পরিবারের সদস্য যোগ করুন'
                      : 'Add family member'}
                </span>
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
