'use client';

import React, { forwardRef } from 'react';
import { motion, type HTMLMotionProps, type Transition } from 'framer-motion';
import { Loader2, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

export const LIQUID_SPRING: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 28,
  mass: 0.8,
};

/* ============================================================================
 * 1. GlassContainer — Responsive Viewport Wrapper with Ambient Mesh & Orbs
 * ============================================================================ */

export interface GlassNavLink {
  label: string;
  href: string;
}

export interface GlassContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  headerRight?: React.ReactNode;
  navLinks?: GlassNavLink[];
  hideTopBar?: boolean;
}

export function GlassContainer({
  children,
  className,
  headerRight,
  navLinks,
  hideTopBar = false,
  ...props
}: GlassContainerProps) {
  return (
    <div
      className={cn(
        'relative min-h-dvh w-full bg-medical-mesh text-slate-900 selection:bg-violet-500/20 selection:text-violet-950',
        className
      )}
      {...props}
    >
      {/* Ambient Decorative Blur Orbs Behind Frosted Glass */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      >
        <div className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-violet-400/20 blur-3xl" />
        <div className="absolute top-1/3 -right-28 h-[28rem] w-[28rem] rounded-full bg-purple-300/25 blur-3xl" />
        <div className="absolute -bottom-32 left-1/4 h-96 w-96 rounded-full bg-fuchsia-200/30 blur-3xl" />
      </div>

      {/* Optional Top Bar for standalone views */}
      {!hideTopBar && (
        <header className="sticky top-0 z-40 w-full pt-safe px-safe border-b border-violet-200/50 bg-white/75 backdrop-blur-2xl">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <a
              href="#top"
              className="flex items-center gap-2.5 text-slate-900 font-semibold tracking-tight focus:outline-none"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 text-white shadow-[0_8px_20px_-4px_rgba(124,58,237,0.45)]">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <span className="text-lg font-bold tracking-tight bg-gradient-to-r from-violet-950 via-violet-800 to-purple-700 bg-clip-text text-transparent">
                KureNix
              </span>
            </a>

            {navLinks && navLinks.length > 0 && (
              <nav
                aria-label="Primary Navigation"
                className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
              >
                {navLinks.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    className="hover:text-violet-700 transition-colors py-1"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            )}

            <div className="flex items-center gap-2.5">{headerRight}</div>
          </div>
        </header>
      )}

      {/* Main Content Container */}
      <main
        id="top"
        className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-safe"
      >
        {children}
      </main>
    </div>
  );
}

/* ============================================================================
 * 2. GlassCard — Elevated Frosted Surface with Specular Rim & Semantic Tones
 * ============================================================================ */

export type GlassCardVariant =
  | 'default'
  | 'violet'
  | 'emerald'
  | 'amber'
  | 'rose';

export interface GlassCardProps
  extends Omit<HTMLMotionProps<'div'>, 'children'> {
  variant?: GlassCardVariant;
  interactive?: boolean;
  noPadding?: boolean;
  children?: React.ReactNode;
}

const CARD_VARIANT_CLASSES: Record<GlassCardVariant, string> = {
  default: 'liquid-glass-card text-slate-900',
  violet: 'glass-violet text-violet-950',
  emerald: 'glass-emerald text-emerald-950',
  amber: 'glass-amber text-amber-950',
  rose: 'glass-rose text-rose-950',
};

export const GlassCard = forwardRef<HTMLDivElement, GlassCardProps>(
  (
    {
      children,
      className,
      variant = 'default',
      interactive = false,
      noPadding = false,
      ...props
    },
    ref
  ) => {
    return (
      <motion.div
        ref={ref}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={LIQUID_SPRING}
        whileHover={interactive ? { y: -2, scale: 1.004 } : undefined}
        whileTap={interactive ? { scale: 0.992 } : undefined}
        className={cn(
          'relative rounded-3xl overflow-hidden',
          CARD_VARIANT_CLASSES[variant],
          interactive && 'liquid-glass-interactive cursor-pointer',
          !noPadding && 'p-5 sm:p-6',
          className
        )}
        {...props}
      >
        {/* Top Specular Edge Highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/95 to-transparent"
        />
        {children}
      </motion.div>
    );
  }
);
GlassCard.displayName = 'GlassCard';

/* ============================================================================
 * 3. GlassButton — Tactile Action Button with Royal Violet Liquid Finish
 * ============================================================================ */

export type GlassButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type GlassButtonSize = 'sm' | 'md' | 'lg';

export interface GlassButtonProps
  extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children: React.ReactNode;
  variant?: GlassButtonVariant;
  size?: GlassButtonSize;
  isLoading?: boolean;
  loadingText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const BUTTON_VARIANT_STYLES: Record<GlassButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-[0_10px_25px_-5px_rgba(124,58,237,0.45)] border border-white/30 hover:from-violet-500 hover:to-purple-500',
  secondary:
    'bg-white/80 text-violet-950 border border-violet-200/70 shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.95),0_8px_20px_-6px_rgba(124,58,237,0.12)] hover:bg-violet-50/80 hover:border-violet-300/80',
  danger:
    'bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-[0_10px_25px_-5px_rgba(244,63,94,0.40)] border border-white/30 hover:from-rose-500 hover:to-pink-500',
  ghost:
    'bg-transparent text-violet-900 hover:bg-violet-100/60 border border-transparent hover:border-violet-200/60',
};

const BUTTON_SIZE_STYLES: Record<GlassButtonSize, string> = {
  sm: 'min-h-[40px] px-3.5 py-2 text-xs sm:text-sm rounded-2xl gap-1.5',
  md: 'min-h-[48px] px-5 py-2.5 text-sm sm:text-base rounded-2xl gap-2',
  lg: 'min-h-[54px] px-6 py-3.5 text-base sm:text-lg rounded-2xl gap-2.5',
};

export const GlassButton = forwardRef<HTMLButtonElement, GlassButtonProps>(
  (
    {
      children,
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      loadingText,
      leftIcon,
      rightIcon,
      disabled,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || isLoading;

    return (
      <motion.button
        ref={ref}
        type={type}
        disabled={isDisabled}
        transition={LIQUID_SPRING}
        whileHover={isDisabled ? undefined : { scale: 1.012, y: -1 }}
        whileTap={isDisabled ? undefined : { scale: 0.978 }}
        className={cn(
          'relative inline-flex items-center justify-center font-semibold tracking-tight backdrop-blur-xl select-none cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-violet-500/35 disabled:opacity-55 disabled:pointer-events-none',
          BUTTON_VARIANT_STYLES[variant],
          BUTTON_SIZE_STYLES[size],
          className
        )}
        {...props}
      >
        {isLoading ? (
          <>
            <Loader2
              className="h-4 w-4 animate-spin shrink-0"
              aria-hidden="true"
            />
            <span>{loadingText || children}</span>
          </>
        ) : (
          <>
            {leftIcon && <span className="shrink-0">{leftIcon}</span>}
            <span>{children}</span>
            {rightIcon && <span className="shrink-0">{rightIcon}</span>}
          </>
        )}
      </motion.button>
    );
  }
);
GlassButton.displayName = 'GlassButton';

/* ============================================================================
 * 4. GlassPill — Compact Interactive Chip for Family Profiles & Micro-Prompts
 * ============================================================================ */

export type GlassPillTone =
  | 'violet'
  | 'purple'
  | 'teal'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'slate';

export interface GlassPillProps
  extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children: React.ReactNode;
  active?: boolean;
  tone?: GlassPillTone;
  icon?: React.ReactNode;
  badgeText?: string;
}

const PILL_ACTIVE_TONES: Record<GlassPillTone, string> = {
  violet:
    'bg-gradient-to-r from-violet-600 to-purple-600 text-white border-violet-400/50 shadow-[0_8px_20px_-4px_rgba(124,58,237,0.40)]',
  purple:
    'bg-gradient-to-r from-violet-600 to-purple-600 text-white border-violet-400/50 shadow-[0_8px_20px_-4px_rgba(124,58,237,0.40)]',
  teal: 'bg-gradient-to-r from-violet-600 to-purple-600 text-white border-violet-400/50 shadow-[0_8px_20px_-4px_rgba(124,58,237,0.40)]',
  emerald:
    'bg-emerald-600 text-white border-emerald-400/50 shadow-[0_8px_20px_-4px_rgba(16,185,129,0.35)]',
  amber:
    'bg-amber-500 text-slate-950 border-amber-300/60 shadow-[0_8px_20px_-4px_rgba(245,158,11,0.35)]',
  rose: 'bg-rose-600 text-white border-rose-400/50 shadow-[0_8px_20px_-4px_rgba(244,63,94,0.38)]',
  slate: 'bg-violet-950 text-white border-violet-700 shadow-sm',
};

const PILL_INACTIVE_STYLE =
  'liquid-glass-pill text-slate-700 hover:bg-violet-50/90 hover:text-violet-950 hover:border-violet-300/80';

export const GlassPill = forwardRef<HTMLButtonElement, GlassPillProps>(
  (
    {
      children,
      className,
      active = false,
      tone = 'violet',
      icon,
      badgeText,
      type = 'button',
      ...props
    },
    ref
  ) => {
    return (
      <motion.button
        ref={ref}
        type={type}
        aria-pressed={active}
        transition={LIQUID_SPRING}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.96 }}
        className={cn(
          'inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 py-1.5 text-xs sm:text-sm font-medium transition-all cursor-pointer select-none shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-violet-500/35',
          active ? PILL_ACTIVE_TONES[tone] : PILL_INACTIVE_STYLE,
          className
        )}
        {...props}
      >
        {icon && <span className="shrink-0">{icon}</span>}
        <span className="whitespace-nowrap">{children}</span>
        {badgeText && (
          <span
            className={cn(
              'ml-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold dosage-num',
              active
                ? 'bg-white/25 text-current'
                : 'bg-violet-100/90 text-violet-900'
            )}
          >
            · {badgeText}
          </span>
        )}
      </motion.button>
    );
  }
);
GlassPill.displayName = 'GlassPill';

/* ============================================================================
 * 5. GlassBadge — Semantic & Clinical Purpose Badge
 * ============================================================================ */

export interface GlassBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: 'violet' | 'purple' | 'emerald' | 'amber' | 'rose' | 'slate';
  icon?: React.ReactNode;
}

const BADGE_TONES: Record<NonNullable<GlassBadgeProps['tone']>, string> = {
  violet:
    'bg-violet-100/90 text-violet-900 border-violet-300/70 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)]',
  purple:
    'bg-violet-100/90 text-violet-900 border-violet-300/70 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)]',
  emerald:
    'bg-emerald-100/90 text-emerald-900 border-emerald-300/70 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)]',
  amber:
    'bg-amber-100/95 text-amber-950 border-amber-300/80 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)]',
  rose: 'bg-rose-100/95 text-rose-900 border-rose-300/80 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)]',
  slate:
    'bg-slate-100/90 text-slate-800 border-slate-300/70 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)]',
};

export function GlassBadge({
  children,
  className,
  tone = 'violet',
  icon,
  ...props
}: GlassBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-tight backdrop-blur-md',
        BADGE_TONES[tone],
        className
      )}
      {...props}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}

/* ============================================================================
 * 6. GlassInput — Frosted Text/Search Input with Inner Glow & Violet Focus Ring
 * ============================================================================ */

export interface GlassInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  errorText?: string;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

export const GlassInput = forwardRef<HTMLInputElement, GlassInputProps>(
  (
    {
      className,
      label,
      helperText,
      errorText,
      leftIcon,
      rightSlot,
      id,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs sm:text-sm font-semibold text-slate-800 tracking-tight"
          >
            {label}
          </label>
        )}

        <div className="relative flex items-center">
          {leftIcon && (
            <span className="pointer-events-none absolute left-4 text-violet-600">
              {leftIcon}
            </span>
          )}

          <input
            ref={ref}
            id={inputId}
            className={cn(
              'w-full min-h-[48px] rounded-2xl bg-white/85 backdrop-blur-2xl px-4 py-2.5 text-sm sm:text-base text-slate-900 placeholder:text-slate-400 border border-violet-200/80 shadow-[inset_0_2px_4px_rgba(109,40,217,0.04),inset_0_1px_1px_rgba(255,255,255,0.9)] transition-all focus:outline-none focus:border-violet-500 focus:ring-3 focus:ring-violet-500/20',
              leftIcon && 'pl-11',
              rightSlot && 'pr-12',
              errorText && 'border-rose-500 focus:ring-rose-500/25',
              className
            )}
            {...props}
          />

          {rightSlot && (
            <div className="absolute right-3 flex items-center">{rightSlot}</div>
          )}
        </div>

        {errorText ? (
          <p role="alert" className="text-xs font-medium text-rose-600">
            {errorText}
          </p>
        ) : helperText ? (
          <p className="text-xs text-slate-500">{helperText}</p>
        ) : null}
      </div>
    );
  }
);
GlassInput.displayName = 'GlassInput';

/* ============================================================================
 * 7. GlassSkeleton — Shimmering Translucent White/Violet Placeholder
 * ============================================================================ */

export interface GlassSkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  lines?: number;
}

export function GlassSkeleton({
  className,
  lines = 1,
  ...props
}: GlassSkeletonProps) {
  if (lines <= 1) {
    return (
      <div
        className={cn(
          'h-12 w-full animate-pulse rounded-2xl bg-gradient-to-r from-violet-100/70 via-white/90 to-violet-100/70 border border-white/80',
          className
        )}
        {...props}
      />
    );
  }

  return (
    <div className="space-y-2.5 w-full" {...props}>
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={cn(
            'h-10 w-full animate-pulse rounded-2xl bg-gradient-to-r from-violet-100/70 via-white/90 to-violet-100/70 border border-white/80',
            idx === lines - 1 && 'w-4/5',
            className
          )}
        />
      ))}
    </div>
  );
}

