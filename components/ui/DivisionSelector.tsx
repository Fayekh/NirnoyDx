'use client';

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  LocateFixed,
  MapPin,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  DOCTOR_BANGLADESH_CITIES,
  detectLiveUserDivisionAndCoords,
  getCityHubMetadata,
  type CityHubMetadata,
  type DetectedUserDivisionResult,
} from '@/lib/doctor-bangladesh-engine';
import type {
  BangladeshDivision,
  DoctorBangladeshCitySlug,
} from '@/types/clinical-case-sheet';
import { cn } from '@/lib/utils';

export interface DivisionSelectorProps {
  value: DoctorBangladeshCitySlug;
  onChange: (
    citySlug: DoctorBangladeshCitySlug,
    division: BangladeshDivision,
    detectedResult?: DetectedUserDivisionResult
  ) => void;
  language: 'bn' | 'en';
  /** Kept for compatibility; all 64 districts are always searchable & selectable */
  includeDistrictHubs?: boolean;
  /** Automatically run GPS / IP detection on mount once if not yet detected */
  autoDetectOnMount?: boolean;
  /** Visual variant */
  variant?: 'pill' | 'inline-grid' | 'header-button';
  className?: string;
}

export function DivisionSelector({
  value,
  onChange,
  language,
  autoDetectOnMount = false,
  variant = 'pill',
  className,
}: DivisionSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const isMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [detectedAreaText, setDetectedAreaText] = useState<string>('');
  const [gpsStatusMessage, setGpsStatusMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen]);

  const activeMeta = getCityHubMetadata(value);

  const filteredDistricts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return DOCTOR_BANGLADESH_CITIES;
    return DOCTOR_BANGLADESH_CITIES.filter(
      (item) =>
        item.labelEn.toLowerCase().includes(q) ||
        item.labelBn.includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        (item.aliases &&
          item.aliases.some((alias) => alias.toLowerCase().includes(q)))
    );
  }, [searchQuery]);

  const handleRunLiveDetection = useCallback(
    async (silent = false) => {
      setIsDetectingGps(true);
      if (!silent) {
        setGpsStatusMessage(
          language === 'bn'
            ? 'বর্তমান অবস্থান ও জেলা নির্ণয় করা হচ্ছে...'
            : 'Detecting your current location & district...'
        );
      }

      try {
        const result = await detectLiveUserDivisionAndCoords(value, false);
        const areaText =
          language === 'bn' ? result.areaLabelBn : result.areaLabelEn;
        setDetectedAreaText(areaText);
        onChange(result.cityMeta.slug, result.cityMeta.division, result);

        if (!silent) {
          setGpsStatusMessage(
            result.source === 'gps'
              ? language === 'bn'
                ? `জিপিএস অবস্থান শনাক্ত হয়েছে: ${result.cityMeta.labelBn} (${result.areaLabelEn})`
                : `GPS Location set: ${result.cityMeta.labelEn} (${result.areaLabelEn})`
              : language === 'bn'
                ? `বর্তমান জেলা সেট করা হয়েছে: ${result.cityMeta.labelBn}`
                : `Current district set to ${result.cityMeta.labelEn}`
          );
          window.setTimeout(() => setGpsStatusMessage(null), 4500);
        }
      } finally {
        setIsDetectingGps(false);
      }
    },
    [language, onChange, value]
  );

  useEffect(() => {
    if (!autoDetectOnMount) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled) {
        void handleRunLiveDetection(true);
      }
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoDetectOnMount]);

  const handleSelectItem = (item: CityHubMetadata) => {
    onChange(item.slug, item.division);
    setDetectedAreaText(language === 'bn' ? item.labelBn : item.labelEn);
    setIsOpen(false);
  };

  if (variant === 'inline-grid') {
    return (
      <div className={cn('space-y-3', className)}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
              {language === 'bn' ? 'জেলা / ঠিকানা' : 'District / Address'}
            </p>
            <p className="text-[12px] font-semibold text-[#133829] mt-0.5">
              {language === 'bn'
                ? `নির্বাচিত জেলা: ${activeMeta.labelBn} (${activeMeta.labelEn})`
                : `Selected district: ${activeMeta.labelEn} (${activeMeta.labelBn})`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleRunLiveDetection(false)}
            disabled={isDetectingGps}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EAF0EC] hover:bg-[#dce6e0] text-[#133829] text-[11px] font-bold transition-colors cursor-pointer shrink-0"
          >
            {isDetectingGps ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5" />
            )}
            <span>
              {isDetectingGps
                ? language === 'bn'
                  ? 'শনাক্ত হচ্ছে...'
                  : 'Detecting...'
                : language === 'bn'
                  ? 'অবস্থান থেকে অটো-সেট'
                  : 'Auto-set from Location'}
            </span>
          </button>
        </div>

        {gpsStatusMessage && (
          <div className="px-3 py-2 rounded-xl bg-[#DFF5E8] border border-[#157F4B]/25 text-[11px] font-semibold text-[#133829] flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-[#157F4B] shrink-0" />
            <span>{gpsStatusMessage}</span>
          </div>
        )}

        {/* Search input for all 64 districts */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#64706A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              language === 'bn'
                ? 'যেকোনো জেলার নাম লিখে খুঁজুন (৬৪ জেলা)...'
                : 'Search any of the 64 districts (e.g. Dhaka, Rajshahi, Sylhet)...'
            }
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] text-[#111815] placeholder:text-[#64706A] focus:outline-none focus:border-[#133829]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64706A] hover:text-[#111815] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Scrollable 64-District Grid */}
        <div className="max-h-48 overflow-y-auto pr-1 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {filteredDistricts.length === 0 ? (
            <p className="col-span-full text-[12px] text-[#64706A] py-3 text-center">
              {language === 'bn'
                ? 'কোনো জেলা পাওয়া যায়নি'
                : 'No matching district found'}
            </p>
          ) : (
            filteredDistricts.map((item) => {
              const active = activeMeta.slug === item.slug;
              return (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => handleSelectItem(item)}
                  className={cn(
                    'p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-1.5',
                    active
                      ? 'bg-[#133829] text-white border-[#133829] shadow-2xs'
                      : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6] hover:bg-[#EAF0EC]/70 hover:border-[#133829]/35'
                  )}
                >
                  <span className="text-[12px] font-bold leading-tight truncate">
                    {language === 'bn' ? item.labelBn : item.labelEn}
                  </span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  }

  const modalPortal =
    isMounted && typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {isOpen && (
              <motion.div
                key="district-selector-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="fixed inset-0 z-[150] bg-black/50 flex items-center justify-center p-3 sm:p-5 overflow-hidden"
                onClick={() => setIsOpen(false)}
              >
                <motion.div
                  key="district-selector-card"
                  initial={{ opacity: 0, y: 12, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="relative w-full max-w-lg max-h-[86dvh] bg-white rounded-3xl border border-[#E4EAE6] shadow-2xl flex flex-col overflow-hidden"
                >
                  {/* Modal Header */}
                  <div className="px-5 py-4 bg-[#133829] text-white flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                        <MapPin className="w-4 h-4 text-[#DFF5E8]" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-bold leading-tight truncate">
                          {language === 'bn'
                            ? 'জেলা নির্বাচন করুন'
                            : 'Select District'}
                        </h3>
                        <p className="text-[11px] text-white/75 truncate">
                          {detectedAreaText ||
                            (language === 'bn'
                              ? `বর্তমান জেলা: ${activeMeta.labelBn}`
                              : `Current district: ${activeMeta.labelEn}`)}
                        </p>
                      </div>
                    </div>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close district selector"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Search Bar + Auto-Detect Location Bar */}
              <div className="p-4 pb-3 border-b border-[#E4EAE6] bg-[#F4F6F4]/70 space-y-2.5 shrink-0">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#64706A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      language === 'bn'
                        ? 'জেলার নাম লিখুন (যেমন: ঢাকা, রাজশাহী, যশোর, কুমিল্লা)...'
                        : 'Search district name (e.g. Dhaka, Rajshahi, Jashore, Cumilla)...'
                    }
                    className="w-full pl-9 pr-8 py-2.5 rounded-2xl bg-white border border-[#DCE5DF] text-[13px] text-[#111815] placeholder:text-[#64706A] focus:outline-none focus:border-[#133829]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64706A] hover:text-[#111815] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void handleRunLiveDetection(false)}
                  disabled={isDetectingGps}
                  className="w-full py-2.5 px-3.5 rounded-2xl bg-white hover:bg-[#EAF0EC] border border-[#133829]/20 text-[#133829] flex items-center justify-between gap-2 text-[12px] font-bold transition-colors cursor-pointer shadow-2xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-xl bg-[#EAF0EC] flex items-center justify-center shrink-0">
                      {isDetectingGps ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#133829]" />
                      ) : (
                        <LocateFixed className="w-3.5 h-3.5 text-[#133829]" />
                      )}
                    </div>
                    <span className="truncate">
                      {isDetectingGps
                        ? language === 'bn'
                          ? 'আপনার বর্তমান জেলা নির্ণয় করা হচ্ছে...'
                          : 'Detecting your current district...'
                        : language === 'bn'
                          ? 'জিপিএস অবস্থান থেকে জেলা অটো-সেট করুন'
                          : 'Auto-set district from current location'}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#133829] text-white text-[10px] font-semibold shrink-0">
                    GPS
                  </span>
                </button>

                {gpsStatusMessage && (
                  <p className="text-[11px] font-semibold text-[#157F4B] px-1">
                    {gpsStatusMessage}
                  </p>
                )}
              </div>

              {/* Scrollable List of All 64 Districts */}
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-4 space-y-3">
                <div className="flex items-center justify-between px-0.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#64706A]">
                    {language === 'bn'
                      ? `বাংলাদেশের সকল জেলা (${filteredDistricts.length})`
                      : `All Districts of Bangladesh (${filteredDistricts.length})`}
                  </p>
                </div>

                {filteredDistricts.length === 0 ? (
                  <div className="py-8 text-center space-y-1">
                    <p className="text-[14px] font-bold text-[#111815]">
                      {language === 'bn'
                        ? 'কোনো জেলা পাওয়া যায়নি'
                        : 'No district found'}
                    </p>
                    <p className="text-[12px] text-[#64706A]">
                      {language === 'bn'
                        ? 'অনুগ্রহ করে অন্য বানানে চেষ্টা করুন।'
                        : 'Try typing a different spelling in English or Bangla.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {filteredDistricts.map((item) => {
                      const active = activeMeta.slug === item.slug;
                      return (
                        <button
                          key={item.slug}
                          type="button"
                          onClick={() => handleSelectItem(item)}
                          className={cn(
                            'p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2',
                            active
                              ? 'bg-[#133829] text-white border-[#133829] shadow-xs'
                              : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6] hover:bg-[#EAF0EC]'
                          )}
                        >
                          <div className="min-w-0">
                            <span className="text-[13px] font-bold block truncate">
                              {language === 'bn' ? item.labelBn : item.labelEn}
                            </span>
                            <span
                              className={cn(
                                'text-[10px] block truncate',
                                active ? 'text-white/75' : 'text-[#64706A]'
                              )}
                            >
                              {language === 'bn' ? item.labelEn : item.labelBn}
                            </span>
                          </div>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSearchQuery('');
          setIsOpen(true);
        }}
        title={
          language === 'bn'
            ? `জেলা পরিবর্তন করুন (${activeMeta.labelBn})`
            : `Select District (${activeMeta.labelEn})`
        }
        className={cn(
          variant === 'header-button'
            ? 'inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-[12px] font-bold transition-colors cursor-pointer'
            : 'bg-white rounded-full py-1.5 pl-2.5 pr-3 border border-[#E4EAE6] shadow-2xs inline-flex items-center gap-1.5 text-[12px] font-bold text-[#111815] hover:border-[#133829]/40 transition-colors cursor-pointer',
          className
        )}
      >
        <MapPin
          className={cn(
            'w-3.5 h-3.5 shrink-0',
            variant === 'header-button' ? 'text-[#DFF5E8]' : 'text-[#133829]'
          )}
        />
        <span>{language === 'bn' ? activeMeta.labelBn : activeMeta.labelEn}</span>
        <ChevronDown
          className={cn(
            'w-3.5 h-3.5 shrink-0',
            variant === 'header-button' ? 'text-white/80' : 'text-[#64706A]'
          )}
        />
      </button>

      {modalPortal}
    </>
  );
}
