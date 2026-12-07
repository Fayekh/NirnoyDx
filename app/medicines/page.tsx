'use client';

import React, {
  useEffect,
  useState,
  useCallback,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  ChevronRight,
  Pill,
  X,
  Building2,
  ShieldCheck,
  AlertCircle,
  WifiOff,
  Store,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  GlassContainer,
  ProfileSelectorPill,
} from '@/components/ui/liquid-glass';
import {
  PharmacyRadarDrawer,
  type RadarTargetMedicine,
} from '@/components/PharmacyRadarDrawer';
import { usePatientStore } from '@/hooks/use-patient-store';
import {
  cacheMedicinesBatch,
  searchOfflineMedicines,
} from '@/lib/offline-cache';
import { sanitizeClinicalText } from '@/lib/medex-normalizer';
import { cn } from '@/lib/utils';
import type { MedicineExplorerItem } from '@/app/api/medicines/route';

const CATEGORIES: {
  id: 'ALL' | MedicineExplorerItem['categoryKey'];
  labelBn: string;
  labelEn: string;
}[] = [
  { id: 'ALL', labelBn: 'সব ঔষধ', labelEn: 'All' },
  { id: 'GASTRIC', labelBn: 'গ্যাস্ট্রিক', labelEn: 'Gastric' },
  { id: 'FEVER_PAIN', labelBn: 'জ্বর ও ব্যথা', labelEn: 'Fever & Pain' },
  { id: 'ANTIBIOTIC', labelBn: 'অ্যান্টিবায়োটিক', labelEn: 'Antibiotic' },
  { id: 'HIGH_BP', labelBn: 'প্রেসার ও হার্ট', labelEn: 'Cardiac & BP' },
  { id: 'DIABETES', labelBn: 'ডায়াবেটিস', labelEn: 'Diabetes' },
  { id: 'ALLERGY_ASTHMA', labelBn: 'অ্যালার্জি ও ঠান্ডা', labelEn: 'Allergy' },
];

export default function MedicinesDatabasePage() {
  const {
    profiles,
    activeProfile,
    setActiveProfileId,
    language,
    setPageWash,
  } = usePatientStore();

  useEffect(() => {
    setPageWash('none');
  }, [setPageWash]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [medicines, setMedicines] = useState<MedicineExplorerItem[]>([]);
  const [totalCount, setTotalCount] = useState<number>(21480);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(false);
  const isMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const [selectedMed, setSelectedMed] = useState<MedicineExplorerItem | null>(
    null
  );
  const [radarMedicine, setRadarMedicine] =
    useState<RadarTargetMedicine | null>(null);

  useEffect(() => {
    if (!selectedMed || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [selectedMed]);

  const loadFromOfflineVault = useCallback(
    async (query: string, category: string) => {
      setIsOfflineMode(true);
      const cached = await searchOfflineMedicines(query, category);
      setMedicines(cached as unknown as MedicineExplorerItem[]);
      setTotalCount(cached.length);
      setHasMore(false);
    },
    []
  );

  const fetchMedicines = useCallback(
    async (pageNum: number, query: string, category: string, append: boolean) => {
      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        await loadFromOfflineVault(query, category);
        setIsLoading(false);
        setIsLoadingMore(false);
        return;
      }

      try {
        const params = new URLSearchParams({
          q: query,
          category,
          page: String(pageNum),
          limit: '36',
        });
        const res = await fetch(`/api/medicines?${params.toString()}`);
        if (!res.ok) {
          throw new Error('Failed to fetch medicines');
        }
        const data = await res.json();
        const items: MedicineExplorerItem[] = data.medicines || [];

        setIsOfflineMode(false);
        void cacheMedicinesBatch(items);

        if (append) {
          setMedicines((prev) => [...prev, ...items]);
        } else {
          setMedicines(items);
        }

        if (typeof data.totalCount === 'number') {
          setTotalCount(data.totalCount);
        }
        setHasMore(Boolean(data.hasMore));
      } catch {
        await loadFromOfflineVault(query, category);
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [loadFromOfflineVault]
  );

  useEffect(() => {
    const handleOffline = () => {
      void loadFromOfflineVault(searchQuery, selectedCategory);
    };
    const handleOnline = () => {
      setIsOfflineMode(false);
      void fetchMedicines(1, searchQuery, selectedCategory, false);
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [searchQuery, selectedCategory, loadFromOfflineVault, fetchMedicines]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      fetchMedicines(1, searchQuery, selectedCategory, false);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery, selectedCategory, fetchMedicines]);

  const handleLoadMore = () => {
    if (!hasMore || isLoadingMore) return;
    const nextPage = page + 1;
    setPage(nextPage);
    fetchMedicines(nextPage, searchQuery, selectedCategory, true);
  };

  return (
    <GlassContainer>
      <div className="space-y-5 sm:space-y-6 pb-8">
        {isOfflineMode && (
          <div className="pt-1">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#EAF0EC] border border-[#133829]/15 px-3.5 py-1.5 text-xs font-semibold text-[#133829]">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>
                {language === 'bn'
                  ? 'অফলাইন · সংরক্ষিত ঔষধের তালিকা দেখানো হচ্ছে'
                  : 'Offline · Showing saved medicines'}
              </span>
            </span>
          </div>
        )}

        {/* Top Tablet & Desktop Split Header: Left Title & Counter / Right Search & Category Strip */}
        <div className="space-y-4 md:space-y-0 md:grid md:grid-cols-12 md:gap-6 lg:gap-8 md:items-end pt-1">
          {/* Left Column (5 cols): Profile Selector + Indexed Counter + Editorial Heading */}
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center justify-between gap-2.5 flex-wrap">
              <ProfileSelectorPill
                profiles={profiles}
                activeProfile={activeProfile}
                onSelectProfile={setActiveProfileId}
                language={language}
              />

              <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#133829]/20 text-[#133829] text-[12px] font-semibold tabular-nums shadow-2xs">
                <strong className="font-bold">
                  {totalCount.toLocaleString()}
                </strong>{' '}
                {language === 'bn' ? 'ঔষধের তালিকা' : 'medicines'}
              </span>
            </div>

            <h1 className="text-[34px] lg:text-[40px] leading-[1.12] font-bold tracking-tight text-[#111815] whitespace-pre-line">
              {language === 'bn'
                ? 'ঔষধ ও দাম\nযাচাই করুন'
                : 'Medicine &\nprice directory.'}
            </h1>
          </div>

          {/* Right Column (7 cols): Crisp White Card Container with Search Input + Category Pills */}
          <div className="md:col-span-7 bg-white p-3.5 sm:p-4 rounded-2xl border border-[#E4EAE6] shadow-2xs space-y-3">
            <div className="flex items-center gap-2.5 bg-[#F6F8F7] rounded-xl px-3.5 sm:px-4 py-2.5 border border-[#E4EAE6] focus-within:bg-white focus-within:border-[#133829]/45 transition-colors duration-150">
              <Search className="w-4 h-4 text-[#75827B] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  language === 'bn'
                    ? 'ঔষধ খুঁজুন (যেমন: Sergel, Napa)...'
                    : 'Search medicine (e.g. Sergel, Napa)...'
                }
                className="flex-1 min-w-0 bg-transparent text-[13px] sm:text-[14px] text-[#111815] placeholder:text-[#75827B] focus:outline-none"
              />
              {isLoading && (
                <motion.span
                  animate={{ rotate: [-15, 15, -15], scale: [0.95, 1.08, 0.95] }}
                  transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                  className="text-[#133829] shrink-0"
                  aria-hidden="true"
                >
                  <Pill className="w-4 h-4" />
                </motion.span>
              )}
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[#75827B] hover:text-[#111815] p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Category Chip Strip (Wrapped so all categories are selectable on both mobile and desktop) */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {CATEGORIES.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={cn(
                      'px-3.5 py-1.5 rounded-full text-[12px] sm:text-[13px] font-medium whitespace-nowrap border transition-all duration-150 cursor-pointer shrink-0 select-none',
                      active
                        ? 'bg-[#133829] text-white border-[#133829] font-semibold shadow-2xs'
                        : 'bg-[#F6F8F7] text-[#111815] border-[#E4EAE6] hover:border-[#133829]/40 hover:bg-[#EAF0EC]/60'
                    )}
                  >
                    {language === 'bn' ? cat.labelBn : cat.labelEn}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Medicine List / Multi-Column Desktop Grid with Simple Slick Medical Icon Loader & Staggered Card Reveal */}
        <AnimatePresence mode="wait">
          {isLoading ? (
            <motion.div
              key="medicine-loading-state"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.16 } }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="py-20 flex items-center justify-center"
              aria-label="Loading"
            >
              <div className="relative flex items-center justify-center w-12 h-12">
                <motion.span
                  aria-hidden="true"
                  animate={{ scale: [0.85, 1.45], opacity: [0.35, 0] }}
                  transition={{
                    duration: 1.2,
                    repeat: Infinity,
                    ease: 'easeOut',
                  }}
                  className="absolute inset-0 rounded-full border border-[#133829]/35"
                />
                <motion.div
                  animate={{
                    rotate: [0, 180, 360],
                    scale: [0.94, 1.08, 0.94],
                  }}
                  transition={{
                    rotate: {
                      duration: 1.6,
                      repeat: Infinity,
                      ease: [0.65, 0, 0.35, 1],
                    },
                    scale: {
                      duration: 0.8,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    },
                  }}
                  className="relative z-10 text-[#133829]"
                >
                  <Pill className="w-6 h-6 stroke-[2.1]" />
                </motion.div>
              </div>
            </motion.div>
          ) : medicines.length === 0 ? (
            <motion.div
              key="medicine-empty-state"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white rounded-2xl p-8 border border-[#E4EAE6] text-center space-y-2.5"
            >
              <div className="w-11 h-11 rounded-2xl bg-[#EAF0EC] text-[#133829] flex items-center justify-center mx-auto">
                <Pill className="w-5 h-5" />
              </div>
              <p className="text-[15px] font-semibold text-[#111815]">
                {language === 'bn'
                  ? 'কোনো ঔষধ পাওয়া যায়নি'
                  : 'No matching medicines found'}
              </p>
              <p className="text-[13px] text-[#64706A]">
                {language === 'bn'
                  ? 'বানান পরিবর্তন করে বা জেনেরিক নাম দিয়ে আবার খুঁজুন।'
                  : 'Try searching by generic name or a shorter brand prefix.'}
              </p>
            </motion.div>
          ) : (
            <motion.div
              key={`medicine-grid-${selectedCategory}-${searchQuery.trim()}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5"
            >
              {medicines.map((med, idx) => {
                const price =
                  typeof med.unitPrice === 'number' ? med.unitPrice : 5.0;
                const staggerIndex = idx % 36;
                return (
                  <motion.div
                    key={`${med.brandId}-${idx}`}
                    initial={{ opacity: 0, y: 14, scale: 0.985 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{
                      duration: 0.34,
                      delay: Math.min(staggerIndex * 0.025, 0.38),
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    onClick={() => setSelectedMed(med)}
                    className="card-hover-slick group w-full text-left bg-white rounded-2xl p-5 border border-[#E4EAE6] flex flex-col justify-between gap-3.5 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[16px] font-bold text-[#111815] truncate">
                            {sanitizeClinicalText(med.brandName, 70)}
                          </span>
                          {med.strength && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#EAF0EC] text-[#133829] text-[11px] font-semibold tabular-nums">
                              {sanitizeClinicalText(med.strength, 40)}
                            </span>
                          )}
                        </div>
                        <p className="text-[13px] text-[#5C6862] truncate">
                          {sanitizeClinicalText(med.genericName, 80)} ·{' '}
                          {sanitizeClinicalText(med.dosageForm, 40)}
                        </p>
                        <p className="text-[12px] text-[#75827B] truncate">
                          {sanitizeClinicalText(med.manufacturer, 70)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right">
                          <span className="text-[15px] font-bold text-[#133829] tabular-nums block">
                            ৳{price.toFixed(2)}
                          </span>
                          <span className="text-[11px] text-[#64706A]">
                            {language === 'bn' ? 'প্রতি ইউনিট' : 'per unit'}
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#75827B] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#133829]" />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2.5 border-t border-[#EFF3F0]">
                      <span className="text-[11px] text-[#64706A]">
                        {language === 'bn'
                          ? 'বিস্তারিত ও বিকল্প দেখুন'
                          : 'Tap for details & alternatives'}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRadarMedicine({
                            brandId: med.brandId,
                            brandName: med.brandName,
                            genericName: med.genericName,
                            strength: med.strength,
                            dosageForm: med.dosageForm,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF0EC] hover:bg-[#133829] text-[#133829] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        <Store className="w-3 h-3" />
                        <span>
                          {language === 'bn'
                            ? 'নিকটস্থ ফার্মেসি'
                            : 'Nearby Pharmacy'}
                        </span>
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Load More Button */}
        {hasMore && !isLoading && (
          <div className="flex justify-center pt-1">
            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.985 }}
              type="button"
              onClick={handleLoadMore}
              disabled={isLoadingMore}
              className="w-full md:w-auto md:min-w-[260px] px-8 py-3.5 rounded-xl bg-white border border-[#E4EAE6] text-[14px] font-semibold text-[#133829] hover:bg-[#EAF0EC] transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
            >
              {isLoadingMore ? (
                <motion.span
                  animate={{
                    rotate: [0, 180, 360],
                    scale: [0.94, 1.08, 0.94],
                  }}
                  transition={{
                    rotate: {
                      duration: 1.5,
                      repeat: Infinity,
                      ease: [0.65, 0, 0.35, 1],
                    },
                    scale: {
                      duration: 0.75,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    },
                  }}
                  className="inline-flex py-0.5"
                >
                  <Pill className="w-4 h-4 text-[#133829]" />
                </motion.span>
              ) : (
                <>
                  <Pill className="w-4 h-4 text-[#133829]/80" />
                  <span>
                    {language === 'bn' ? 'আরও ঔষধ দেখুন' : 'Load more medicines'}
                  </span>
                </>
              )}
            </motion.button>
          </div>
        )}
      </div>

      {/* Medicine Detail Sheet / Modal (Portaled to document.body) */}
      {isMounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {selectedMed && (
              <motion.div
                key="medicine-modal-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="fixed inset-0 z-[100] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
                onClick={() => setSelectedMed(null)}
              >
                <motion.div
                  key={`medicine-modal-${selectedMed.brandId}`}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 14 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-[540px] lg:max-w-3xl bg-white rounded-t-2xl sm:rounded-2xl p-6 lg:p-7 border border-[#E4EAE6] max-h-[88dvh] overflow-y-auto no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden space-y-5 shadow-xl"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-[22px] lg:text-[26px] font-bold text-[#111815]">
                          {sanitizeClinicalText(selectedMed.brandName, 80)}
                        </h2>
                        {selectedMed.strength && (
                          <span className="px-3 py-0.5 rounded-full bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold tabular-nums">
                            {sanitizeClinicalText(selectedMed.strength, 40)}
                          </span>
                        )}
                      </div>
                      <p className="text-[14px] font-medium text-[#5C6862] mt-0.5">
                        {sanitizeClinicalText(selectedMed.genericName, 90)} ·{' '}
                        {sanitizeClinicalText(selectedMed.dosageForm, 50)}
                      </p>
                      <p className="text-[12px] text-[#75827B] flex items-center gap-1.5 mt-1">
                        <Building2 className="w-3.5 h-3.5" />
                        {sanitizeClinicalText(selectedMed.manufacturer, 80)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedMed(null)}
                      className="w-9 h-9 rounded-full bg-[#F4F6F4] text-[#111815] flex items-center justify-center hover:bg-[#E4EAE6] cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Price & Pack Banner */}
                  <div className="bg-[#133829] text-white rounded-xl p-4 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-white/70 block">
                        {language === 'bn'
                          ? 'একক মূল্য (DGDA)'
                          : 'Unit price (DGDA)'}
                      </span>
                      <span className="text-[20px] font-bold tabular-nums">
                        ৳{(selectedMed.unitPrice || 5.0).toFixed(2)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] uppercase tracking-wider text-white/70 block">
                        {language === 'bn'
                          ? 'পাতার আনুমানিক মূল্য (১০টি)'
                          : 'Est. strip price (10x)'}
                      </span>
                      <span className="text-[16px] font-semibold tabular-nums">
                        ৳{((selectedMed.unitPrice || 5.0) * 10).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Nearby Pharmacy Stock CTA inside Detail Sheet */}
                  <button
                    type="button"
                    onClick={() => {
                      const medToCheck: RadarTargetMedicine = {
                        brandId: selectedMed.brandId,
                        brandName: selectedMed.brandName,
                        genericName: selectedMed.genericName,
                        strength: selectedMed.strength,
                        dosageForm: selectedMed.dosageForm,
                      };
                      setSelectedMed(null);
                      setRadarMedicine(medToCheck);
                    }}
                    className="w-full py-3.5 px-4 rounded-xl bg-[#EAF0EC] hover:bg-[#DCE7E0] active:bg-[#D0DED6] text-[#133829] border border-[#133829]/20 hover:border-[#133829]/35 text-[14px] font-semibold flex items-center justify-center gap-2 transition-[background-color,border-color] duration-150 ease-out cursor-pointer select-none"
                  >
                    <Store className="w-4 h-4 pointer-events-none shrink-0" />
                    <span className="pointer-events-none">
                      {language === 'bn'
                        ? 'নিকটস্থ ফার্মেসিতে স্টক যাচাই করুন'
                        : 'Check Nearby Pharmacy'}
                    </span>
                  </button>

              {/* Clinical Details (Side-by-Side 2-Column Grid on Desktop) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <div className="bg-[#F4F6F4] rounded-xl p-4 space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#133829]" />
                    {language === 'bn' ? 'কেন দেওয়া হয়' : 'What it treats'}
                  </span>
                  <p className="text-[13px] text-[#111815] leading-relaxed">
                    {sanitizeClinicalText(
                      language === 'bn'
                        ? selectedMed.indicationBn
                        : selectedMed.indicationEn,
                      300
                    )}
                  </p>
                </div>

                <div className="bg-[#F4F6F4] rounded-xl p-4 space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                    {language === 'bn' ? 'সেবনবিধি' : 'Dosage guidance'}
                  </span>
                  <p className="text-[13px] text-[#111815] leading-relaxed">
                    {sanitizeClinicalText(
                      language === 'bn'
                        ? selectedMed.dosageGuideBn
                        : selectedMed.dosageGuideEn,
                      300
                    )}
                  </p>
                </div>

                <div className="bg-[#F4F6F4] rounded-xl p-4 space-y-1 lg:col-span-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#B46914] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {language === 'bn'
                      ? 'সতর্কতা ও পার্শ্বপ্রতিক্রিয়া'
                      : 'Precautions & side effects'}
                  </span>
                  <p className="text-[13px] text-[#111815] leading-relaxed">
                    {sanitizeClinicalText(
                      language === 'bn'
                        ? selectedMed.sideEffectsBn
                        : selectedMed.sideEffectsEn,
                      260
                    )}
                  </p>
                  {selectedMed.contraindicationsBn && (
                    <p className="text-[12px] text-[#5C6862] leading-relaxed pt-1">
                      {sanitizeClinicalText(
                        language === 'bn'
                          ? selectedMed.contraindicationsBn
                          : selectedMed.contraindicationsEn,
                        240
                      )}
                    </p>
                  )}
                </div>
              </div>

              {/* Same-Generic Alternatives */}
              {selectedMed.sameGenericAlternatives?.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] flex items-center gap-1.5">
                    <Pill className="w-3.5 h-3.5 text-[#133829]" />
                    {language === 'bn' ? 'বিকল্প ঔষধ' : 'Alternatives'}
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectedMed.sameGenericAlternatives.slice(0, 4).map((alt) => (
                      <div
                        key={alt.brandId}
                        className="rounded-xl bg-[#F4F6F4] px-3.5 py-2.5 border border-[#E4EAE6] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-[13px] font-bold text-[#111815] truncate">
                            {sanitizeClinicalText(alt.brandName, 50)}{' '}
                            <span className="font-normal text-[#64706A] tabular-nums">
                              {sanitizeClinicalText(alt.strength, 30)}
                            </span>
                          </p>
                          <p className="text-[11px] text-[#75827B] truncate">
                            {sanitizeClinicalText(alt.manufacturer, 50)}
                          </p>
                        </div>
                        <span className="text-[13px] font-bold text-[#133829] tabular-nums shrink-0">
                          ৳{(alt.unitPrice || 5.0).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Nearby Pharmacy Drawer */}
      <PharmacyRadarDrawer
        isOpen={Boolean(radarMedicine)}
        onClose={() => setRadarMedicine(null)}
        medicine={radarMedicine}
        language={language}
      />
    </GlassContainer>
  );
}
