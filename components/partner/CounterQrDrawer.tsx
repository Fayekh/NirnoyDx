'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Printer, QrCode } from 'lucide-react';
import { SideDrawer } from '@/components/partner/SideDrawer';

export interface CounterQrDrawerProps {
  open: boolean;
  onClose: () => void;
  language: 'bn' | 'en';
  shopName: string;
  partnerCode: string;
  shopAddress?: string | null;
}

export function CounterQrDrawer({
  open,
  onClose,
  language,
  shopName,
  partnerCode,
  shopAddress,
}: CounterQrDrawerProps) {
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const shopLockedUrl = useMemo(() => {
    if (typeof window === 'undefined') {
      return `/medicines?shop=${encodeURIComponent(partnerCode)}`;
    }
    return `${window.location.origin}/medicines?shop=${encodeURIComponent(partnerCode)}`;
  }, [partnerCode]);

  // Render crisp scannable Counter QR whenever drawer opens
  useEffect(() => {
    if (!open || !shopLockedUrl) return;
    const timer = window.setTimeout(() => {
      const canvas = qrCanvasRef.current;
      if (!canvas) return;
      void QRCode.toCanvas(canvas, shopLockedUrl, {
        width: 210,
        margin: 2,
        color: {
          dark: '#143D2B',
          light: '#FFFFFF',
        },
        errorCorrectionLevel: 'M',
      });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open, shopLockedUrl]);

  const handleCopyShopUrl = async () => {
    try {
      await navigator.clipboard.writeText(shopLockedUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <SideDrawer
      open={open}
      onClose={onClose}
      title={language === 'bn' ? 'কাউন্টার কিউআর স্ট্যান্ডি' : 'Counter QR Standee'}
      subtitle={
        language === 'bn'
          ? 'কাউন্টারে প্রিন্ট করে রাখুন — রোগীরা স্ক্যান করে লাইভ স্টক দেখবে'
          : 'Print for your counter so patients can scan for live stock'
      }
      footer={
        <div className="flex items-center gap-2.5 print:hidden">
          <button
            type="button"
            onClick={() => void handleCopyShopUrl()}
            className="flex-1 h-9 px-3.5 rounded-lg bg-white border border-neutral-300 text-neutral-700 hover:bg-neutral-50 text-sm font-medium tracking-normal inline-flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer"
          >
            {copiedLink ? (
              <Check className="w-4 h-4 text-[#157F4B]" />
            ) : (
              <Copy className="w-4 h-4 text-neutral-500" />
            )}
            <span>
              {copiedLink
                ? language === 'bn'
                  ? 'লিংক কপি হয়েছে'
                  : 'Link Copied'
                : language === 'bn'
                  ? 'শপ লিংক কপি'
                  : 'Copy Shop Link'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 h-9 px-3.5 rounded-lg bg-[#143D2B] hover:bg-[#1B4F38] text-white text-sm font-medium tracking-normal inline-flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>
              {language === 'bn' ? 'স্ট্যান্ডি প্রিন্ট' : 'Print Standee'}
            </span>
          </button>
        </div>
      }
    >
      <div className="flex flex-col items-center justify-center py-4 text-center">
        <div className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-6 space-y-4">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#143D2B] text-xs font-medium tracking-normal">
            <QrCode className="w-3.5 h-3.5" />
            <span>
              {language === 'bn' ? 'কাউন্টার কিউআর স্ট্যান্ডি' : 'Counter QR Standee'}
            </span>
          </div>

          <div className="space-y-1">
            <h3 className="text-lg font-semibold text-neutral-900 leading-snug">
              ওষুধের সঠিক নিয়ম ও স্টক জানতে স্ক্যান করুন
            </h3>
            <p className="text-xs text-neutral-500 tracking-normal">
              Scan for dosing &amp; live stock
            </p>
          </div>

          <div className="inline-flex flex-col items-center justify-center p-4 rounded-lg bg-neutral-50 border border-neutral-200">
            <canvas
              ref={qrCanvasRef}
              aria-label={`Counter QR code for ${shopName}`}
              className="rounded-lg bg-white border border-neutral-200"
            />
            <p className="mt-3 text-sm font-semibold text-neutral-900">
              {shopName}
            </p>
            {shopAddress && (
              <p className="text-xs text-neutral-500 mt-0.5">{shopAddress}</p>
            )}
            <span className="mt-1.5 font-mono text-xs font-medium text-[#143D2B] tabular-nums">
              ID: {partnerCode}
            </span>
          </div>

          <p className="text-[11px] text-neutral-500 font-mono break-all px-2">
            {shopLockedUrl}
          </p>
        </div>
      </div>
    </SideDrawer>
  );
}
