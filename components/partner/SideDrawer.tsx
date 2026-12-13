'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SideDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
}

/**
 * Reusable slide-over sheet:
 * - Desktop (>=640px): Fixed right-side panel (`max-w-lg`) with hairline left border
 * - Mobile (<640px): Full-width slide-up sheet (`max-h-[90vh] rounded-t-2xl`)
 * - Closes on backdrop click or Escape key; locks background scroll while open
 * - Uses crisp 200ms ease-out CSS transitions and respects prefers-reduced-motion
 */
export function SideDrawer({
  open,
  onClose,
  title,
  subtitle,
  footer,
  children,
  maxWidthClass = 'sm:max-w-lg',
}: SideDrawerProps) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);

  // Sync mount & transition visibility cleanly without synchronous setState cascades
  useEffect(() => {
    if (open) {
      const mountTimer = window.setTimeout(() => {
        setMounted(true);
      }, 0);
      const showFrame = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setVisible(true);
        });
      });
      return () => {
        window.clearTimeout(mountTimer);
        window.cancelAnimationFrame(showFrame);
      };
    }

    const hideTimer = window.setTimeout(() => {
      setVisible(false);
    }, 0);
    const unmountTimer = window.setTimeout(() => {
      setMounted(false);
    }, 210);

    return () => {
      window.clearTimeout(hideTimer);
      window.clearTimeout(unmountTimer);
    };
  }, [open]);

  // Escape key & scroll lock while open
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!mounted || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[115] flex items-end sm:items-stretch sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Dimmed Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={cn(
          'fixed inset-0 bg-neutral-900/30 backdrop-blur-[2px] transition-opacity duration-200 ease-out motion-reduce:transition-none',
          visible ? 'opacity-100' : 'opacity-0'
        )}
      />

      {/* Slide-Over Panel (Desktop right sheet / Mobile bottom sheet) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'relative z-10 w-full bg-white flex flex-col shadow-2xl border-t sm:border-t-0 sm:border-l border-neutral-200',
          'max-h-[90vh] rounded-t-2xl sm:rounded-none sm:max-h-none sm:h-full',
          maxWidthClass,
          'transform transition-transform duration-200 ease-out motion-reduce:transition-none',
          visible
            ? 'translate-y-0 sm:translate-x-0'
            : 'translate-y-full sm:translate-y-0 sm:translate-x-full'
        )}
      >
        {/* Sticky Header */}
        <div className="shrink-0 flex items-start justify-between gap-3 px-5 py-4 border-b border-neutral-200 bg-white rounded-t-2xl sm:rounded-none">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-neutral-900 tracking-normal leading-snug">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-neutral-500 mt-0.5 tracking-normal">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 border border-transparent hover:border-neutral-200 transition-colors duration-150 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {/* Optional Sticky Footer */}
        {footer && (
          <div className="shrink-0 px-5 py-3.5 border-t border-neutral-200 bg-white">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
