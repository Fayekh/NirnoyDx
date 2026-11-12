'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  Check,
  ChevronDown,
  MapPin,
  Navigation,
  RefreshCw,
  X,
} from 'lucide-react';
import type {
  BangladeshDivision,
  DoctorBangladeshCitySlug,
} from '@/types/clinical-case-sheet';
import {
  DOCTOR_BANGLADESH_CITIES,
  detectLiveUserDivisionAndCoords,
  getCityHubMetadata,
  normalizeDoctorBangladeshCitySlug,
  type CityHubMetadata,
} from '@/lib/doctor-bangladesh-engine';
import { cn } from '@/lib/utils';

export interface DivisionSelectorProps {
  value: string;
  onChange: (
    citySlug: DoctorBangladeshCitySlug,
    division: BangladeshDivision,
    detectedCoords?: { lat: number; lng: number },
    detectedAreaLabel?: string
  ) => void;
  language: 'bn' | 'en';
  variant?: 'pill' | 'card-button' | 'inline-grid';
  includeDistrictHubs?: boolean;
  autoDetectOnMount?: boolean;
  detectedAreaLabel?: string | null;
  className?: string;
}

export function DivisionSelector({
  value,
  onChange,
  language,
  variant = 'pill',
  includeDistrictHubs = false,
  autoDetectOnMount = false,
  detectedAreaLabel,
  className,
}: DivisionSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [localDetectedNotice, setLocalDetectedNotice] = useState<string | null>(
    null
  );

  const activeSlug = normalizeDoctorBangladeshCitySlug(value);
  const activeMeta = getCityHubMetadata(activeSlug);

  const divisionItems = DOCTOR_BANGLADESH_CITIES.filter((c) => c.isDivision);
  const districtItems = DOCTOR_BANGLADESH_CITIES.filter((c) => !c.isDivision);

  const handleAutoDetectLocation = useCallback(
    async (silent = false) => {
      if (isDetecting) return;
      setIsDetecting(true);
      try {
        const result = await detectLiveUserDivisionAndCoords(
          activeSlug,
          !includeDistrictHubs
        );
        onChange(
          result.cityMeta.slug,
          result.cityMeta.division,
          result.coords,
          language === 'bn' ? result.areaLabelBn : result.areaLabelEn
        );
        if (!silent) {
          setLocalDetectedNotice(
            language === 'bn'
              ? `শনাক্তকৃত অবস্থান: ${result.cityMeta.labelBn} (${result.areaLabelEn})`
              : `Location set to ${result.cityMeta.labelEn} (${result.areaLabelEn})`
          );
        }
      } finally {
        setIsDetecting(false);
      }
    },
    [activeSlug, includeDistrictHubs, isDetecting, language, onChange]
  );

  useEffect(() => {
    if (!autoDetectOnMount) return;
    const timer = window.setTimeout(() => {
      void handleAutoDetectLocation(true);
    }, 80);
    return () => window.clearTimeout(timer);
    // Only run once on mount when autoDetectOnMount is true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoDetectOnMount]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const handleSelectItem = (item: CityHubMetadata) => {
    onChange(item.slug, item.division, {
      lat: item.centerLat,
      lng: item.centerLng,
    });
    setIsOpen(false);
  };

  if (variant === 'inline-grid') {
    return (
      <div className={cn('space-y-2.5', className)}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
            {language === 'bn'
              ? 'বিভাগ নির্বাচন করুন (৮টি বিভাগ)'
              : 'Division (All 8 Divisions of Bangladesh)'}
          </span>
          <button
            type="button"
            onClick={() => void handleAutoDetectLocation(false)}
            disabled={isDetecting}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF0EC] hover:bg-[#dce6e0] text-[#133829] text-[11px] font-semibold transition-colors cursor-pointer"
          >
            {isDetecting ? (
              <RefreshCw className="w-3 h-3 animate-spin" />
            ) : (
              <Navigation className="w-3 h-3" />
            )}
            <span>
              {isDetecting
                ? language === 'bn'
                  ? 'শনাক্ত হচ্ছে...'
                  : 'Detecting...'
                : language === 'bn'
                  ? 'বর্তমান অবস্থান (GPS)'
                  : 'Auto-detect location'}
            </span>
          </button>
        </div>

        {localDetectedNotice && (
          <div className="px-3 py-1.5 rounded-xl bg-[#DFF5E8] text-[#133829] text-[11px] font-semibold flex items-center justify-between">
            <span>{localDetectedNotice}</span>
            <button
              type="button"
              onClick={() => setLocalDetectedNotice(null)}
              className="text-[#53645C] hover:text-[#111815] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {divisionItems.map((item) => {
            const isSelected =
              activeMeta.division === item.division &&
              (activeMeta.isDivision || !includeDistrictHubs);
            return (
              <button
                key={item.slug}
                type="button"
                onClick={() => handleSelectItem(item)}
                className={cn(
                  'p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1',
                  isSelected
                    ? 'bg-[#133829] text-white border-[#133829] shadow-2xs'
                    : 'bg-[#F4F6F4] hover:bg-[#EAF0EC]/70 text-[#111815] border-[#E4EAE6]'
                )}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[13px] font-bold leading-tight">
                    {language === 'bn' ? item.labelBn : item.labelEn}
                  </span>
                  {isSelected && (
                    <span className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 text-white" />
                    </span>
                  )}
                </div>
                <span
                  className={cn(
                    'text-[10px] leading-tight truncate',
                    isSelected ? 'text-white/80' : 'text-[#64706A]'
                  )}
                >
                  {language === 'bn'
                    ? item.medicalHubHintBn
                    : item.medicalHubHintEn}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const modalPortal =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[110] bg-black/55 flex items-center justify-center p-3 sm:p-5 overflow-hidden"
            onClick={() => setIsOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={
                language === 'bn'
                  ? 'বিভাগ নির্বাচন করুন'
                  : 'Select Division'
              }
              className="w-full max-w-xl bg-[#F4F6F4] rounded-3xl border border-[#E4EAE6] shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]"
            >
              {/* Modal Header */}
              <div className="px-5 py-4 bg-white border-b border-[#E4EAE6] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-[#133829] text-white flex items-center justify-center shrink-0">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[16px] sm:text-[18px] font-bold text-[#111815] leading-snug">
                      {language === 'bn'
                        ? 'বিভাগ ও মেডিকেল হাব নির্বাচন করুন'
                        : 'Select Division & Medical Hub'}
                    </h3>
                    <p className="text-[12px] text-[#53645C] truncate">
                      {detectedAreaLabel ||
                        (language === 'bn'
                          ? `বর্তমান বিভাগ: ${activeMeta.labelBn}`
                          : `Current selection: ${activeMeta.labelEn} (${activeMeta.division} Division)`)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close division selector"
                  className="w-9 h-9 rounded-full bg-[#F4F6F4] hover:bg-[#EAF0EC] border border-[#E4EAE6] text-[#53645C] hover:text-[#111815] flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Body (No ugly scrollbar) */}
              <div className="p-4 sm:p-5 overflow-y-auto no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden space-y-4">
                {/* Auto-Detect Current Location Bar */}
                <div className="bg-white rounded-2xl p-3.5 border border-[#E4EAE6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-[#EAF0EC] text-[#133829] flex items-center justify-center shrink-0">
                      <Navigation
                        className={cn(
                          'w-4 h-4',
                          isDetecting && 'animate-spin'
                        )}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-[#111815]">
                        {language === 'bn'
                          ? 'বর্তমান অবস্থান অনুযায়ী স্বয়ংক্রিয় নির্বাচন'
                          : 'Set automatically from current location'}
                      </p>
                      <p className="text-[11px] text-[#64706A] truncate">
                        {localDetectedNotice ||
                          detectedAreaLabel ||
                          (language === 'bn'
                            ? 'জিপিএস বা লোকেশন ব্যবহার করে নিকটস্থ বিভাগ সেট করুন'
                            : 'Uses GPS / network location to match nearest division')}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleAutoDetectLocation(false)}
                    disabled={isDetecting}
                    className="px-4 py-2 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    <Navigation
                      className={cn(
                        'w-3.5 h-3.5',
                        isDetecting && 'animate-spin'
                      )}
                    />
                    <span>
                      {isDetecting
                        ? language === 'bn'
                          ? 'শনাক্ত হচ্ছে...'
                          : 'Locating...'
                        : language === 'bn'
                          ? 'অবস্থান শনাক্ত করুন'
                          : 'Use My Location'}
                    </span>
                  </button>
                </div>

                {/* 8 Divisions of Bangladesh Grid */}
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#64706A] px-1">
                    {language === 'bn'
                      ? 'বাংলাদেশের ৮টি বিভাগ'
                      : 'All 8 Divisions of Bangladesh'}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {divisionItems.map((item) => {
                      const isSelected = activeMeta.slug === item.slug;
                      return (
                        <button
                          key={item.slug}
                          type="button"
                          onClick={() => handleSelectItem(item)}
                          className={cn(
                            'p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2',
                            isSelected
                              ? 'bg-[#133829] text-white border-[#133829] shadow-sm'
                              : 'bg-white hover:bg-[#EAF0EC]/70 text-[#111815] border-[#E4EAE6]'
                          )}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <div>
                              <p className="text-[14px] font-bold leading-tight">
                                {language === 'bn'
                                  ? item.labelBn
                                  : item.labelEn}
                              </p>
                              <p
                                className={cn(
                                  'text-[10px] font-medium mt-0.5',
                                  isSelected
                                    ? 'text-[#DFF5E8]'
                                    : 'text-[#133829]'
                                )}
                              >
                                {language === 'bn' ? 'বিভাগ' : 'Division'}
                              </p>
                            </div>
                            {isSelected && (
                              <span className="w-5 h-5 rounded-full bg-white text-[#133829] flex items-center justify-center shrink-0">
                                <Check className="w-3 h-3" strokeWidth={2.5} />
                              </span>
                            )}
                          </div>

                          <p
                            className={cn(
                              'text-[11px] leading-snug line-clamp-2',
                              isSelected ? 'text-white/80' : 'text-[#64706A]'
                            )}
                          >
                            {language === 'bn'
                              ? item.medicalHubHintBn
                              : item.medicalHubHintEn}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optional Major District Medical Hubs */}
                {includeDistrictHubs && districtItems.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64706A] px-1">
                      {language === 'bn'
                        ? 'অন্যান্য প্রধান মেডিকেল শহর'
                        : 'Other Major Regional Medical Hubs'}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {districtItems.map((item) => {
                        const isSelected = activeMeta.slug === item.slug;
                        return (
                          <button
                            key={item.slug}
                            type="button"
                            onClick={() => handleSelectItem(item)}
                            className={cn(
                              'px-3.5 py-2.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2',
                              isSelected
                                ? 'bg-[#133829] text-white border-[#133829]'
                                : 'bg-white hover:bg-[#EAF0EC]/60 text-[#111815] border-[#E4EAE6]'
                            )}
                          >
                            <div className="min-w-0">
                              <p className="text-[13px] font-bold truncate">
                                {language === 'bn'
                                  ? item.labelBn
                                  : item.labelEn}
                              </p>
                              <p
                                className={cn(
                                  'text-[10px] truncate',
                                  isSelected
                                    ? 'text-white/75'
                                    : 'text-[#64706A]'
                                )}
                              >
                                {item.division} Div ·{' '}
                                {
                                  (language === 'bn'
                                    ? item.medicalHubHintBn
                                    : item.medicalHubHintEn
                                  ).split('·')[0]
                                }
                              </p>
                            </div>
                            {isSelected ? (
                              <Check className="w-3.5 h-3.5 text-white shrink-0" />
                            ) : (
                              <Building2 className="w-3.5 h-3.5 text-[#64706A] shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={
          language === 'bn'
            ? `বিভাগ পরিবর্তন করুন (${activeMeta.labelBn})`
            : `Select Division (${activeMeta.labelEn})`
        }
        className={cn(
          variant === 'card-button'
            ? 'px-3.5 py-2 rounded-2xl bg-white hover:bg-[#F4F6F4] border border-[#E4EAE6] inline-flex items-center gap-2.5 text-[12px] font-bold text-[#111815] shadow-2xs transition-all cursor-pointer'
            : 'bg-white hover:bg-[#EAF0EC]/60 rounded-full py-1.5 pl-1.5 pr-3.5 border border-[#E4EAE6] shadow-2xs inline-flex items-center gap-2 transition-all cursor-pointer',
          className
        )}
      >
        <span className="w-7 h-7 rounded-full bg-[#133829] text-white flex items-center justify-center shrink-0">
          {isDetecting ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <MapPin className="w-3.5 h-3.5" />
          )}
        </span>

        <span className="flex flex-col text-left leading-tight">
          <span className="text-[13px] font-bold text-[#111815] flex items-center gap-1.5 whitespace-nowrap">
            <span>
              {language === 'bn' ? activeMeta.labelBn : activeMeta.labelEn}
            </span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#EAF0EC] text-[#133829]">
              {language === 'bn' ? 'বিভাগ' : 'Div'}
            </span>
          </span>
        </span>

        <ChevronDown className="w-3.5 h-3.5 text-[#64706A] shrink-0 ml-0.5" />
      </button>

      {modalPortal}
    </>
  );
}
