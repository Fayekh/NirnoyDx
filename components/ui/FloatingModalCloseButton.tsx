'use client';

import React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FloatingModalCloseButtonProps {
  onClick: () => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Consistent floating circular close ("X") button anchored at the top-right corner
 * of every modal frame so it remains visible and reachable even while scrolling.
 */
export function FloatingModalCloseButton({
  onClick,
  ariaLabel = 'Close modal',
  className,
}: FloatingModalCloseButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={cn(
        'absolute top-3.5 right-3.5 z-30 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/95 text-[#111815] border border-[#D5DFDA] shadow-[0_6px_18px_rgba(19,56,41,0.16)] hover:bg-[#EAF0EC] hover:text-[#133829] hover:border-[#133829]/30 active:scale-95 transition-all flex items-center justify-center cursor-pointer',
        className
      )}
    >
      <X className="w-4 h-4 sm:w-[18px] sm:h-[18px] stroke-[2.25]" />
    </button>
  );
}
