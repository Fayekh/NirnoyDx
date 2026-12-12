'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface InfoTooltipProps {
  text: string;
  label?: string;
}

export function InfoTooltip({ text, label = 'More information' }: InfoTooltipProps) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placeAbove: boolean }>({
    top: 0,
    left: 0,
    placeAbove: false,
  });

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const tooltipId = useId();

  const updatePosition = () => {
    const btn = buttonRef.current;
    if (!btn || typeof window === 'undefined') return;
    const rect = btn.getBoundingClientRect();
    const tooltipWidth = 264;
    const viewportPadding = 12;
    const centeredLeft = rect.left + rect.width / 2 - tooltipWidth / 2;
    const clampedLeft = Math.max(
      viewportPadding,
      Math.min(window.innerWidth - tooltipWidth - viewportPadding, centeredLeft)
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < 140 && rect.top > 140;
    const top = placeAbove ? rect.top - 8 : rect.bottom + 8;

    setCoords({ top, left: clampedLeft, placeAbove });
  };

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (
        buttonRef.current?.contains(target) ||
        tooltipRef.current?.contains(target)
      ) {
        return;
      }
      setPinned(false);
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinned(false);
        setOpen(false);
      }
    };

    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [open]);

  const handleOpenHover = () => {
    updatePosition();
    setOpen(true);
  };

  const handleCloseHover = () => {
    if (!pinned) {
      setOpen(false);
    }
  };

  const handleToggleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (open && pinned) {
      setPinned(false);
      setOpen(false);
    } else {
      updatePosition();
      setPinned(true);
      setOpen(true);
    }
  };

  return (
    <span className="inline-flex shrink-0 items-center align-middle">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={handleOpenHover}
        onMouseLeave={handleCloseHover}
        onFocus={handleOpenHover}
        onBlur={handleCloseHover}
        onClick={handleToggleClick}
        className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-[#64756D] transition-colors hover:bg-[#EAF0EC] hover:text-[#133829] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#133829]/40"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {open && (
        <div
          ref={tooltipRef}
          id={tooltipId}
          role="tooltip"
          onMouseEnter={handleOpenHover}
          onMouseLeave={handleCloseHover}
          style={{
            top: coords.top,
            left: coords.left,
            transform: coords.placeAbove ? 'translateY(-100%)' : 'none',
            width: 264,
          }}
          className="fixed z-[90] rounded-lg border border-[#1E4D3A] bg-[#133829] px-3 py-2.5 text-left text-xs font-normal leading-relaxed text-white shadow-lg"
        >
          {text}
        </div>
      )}
    </span>
  );
}
