'use client';

import React, {
  Suspense,
  useEffect,
  useState,
  useCallback,
  useRef,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Search,
  ChevronRight,
  ChevronDown,
  Pill,
  X,
  Building2,
  ShieldCheck,
  AlertCircle,
  WifiOff,
  Store,
  Camera,
  Check,
  ClipboardList,
  RefreshCw,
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
import { FloatingModalCloseButton } from '@/components/ui/FloatingModalCloseButton';
import { usePatientStore } from '@/hooks/use-patient-store';
import {
  cacheMedicinesBatch,
  searchOfflineMedicines,
} from '@/lib/offline-cache';
import {
  compressMedicalImage,
  ensureJsonPayloadUnderLimit,
} from '@/lib/media-preprocessor';
import { sanitizeClinicalText } from '@/lib/medex-normalizer';
import { cn } from '@/lib/utils';
import type { MedicineExplorerItem } from '@/app/api/medicines/route';
import {
  formatDistanceLabel,
  type RadarPharmacyItem,
} from '@/lib/pharmacy-radar-engine';

function ShopParamSync({
  onShopCode,
}: {
  onShopCode: (code: string | null) => void;
}) {
  const searchParams = useSearchParams();
  const rawShop = searchParams.get('shop');
  useEffect(() => {
    const cleaned = rawShop ? rawShop.trim().toUpperCase() : null;
    const t = window.setTimeout(() => onShopCode(cleaned || null), 0);
    return () => window.clearTimeout(t);
  }, [rawShop, onShopCode]);
  return null;
}

interface ExtractedPrescriptionMedicine {
  id: string;
  brandId: number | null;
  brandName: string;
  genericId: number | null;
  genericName: string;
  strength: string;
  dosageForm: string;
  manufacturer: string;
  unitPrice: number | null;
  alternatives: Array<{
    brandId: number;
    brandName: string;
    strength: string;
    dosageForm: string;
    manufacturer: string;
    unitPrice: number;
  }>;
}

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

const MEDICINES_PAGE_LIMIT = 30;

interface MedicineListState {
  items: MedicineExplorerItem[];
  totalCount: number;
  hasMore: boolean;
  offset: number;
  appliedQuery: string;
  appliedCategory: string;
  isLoading: boolean;
  isLoadingMore: boolean;
  error: string | null;
}

const INITIAL_LIST_STATE: MedicineListState = {
  items: [],
  totalCount: 0,
  hasMore: false,
  offset: 0,
  appliedQuery: '',
  appliedCategory: 'ALL',
  isLoading: true,
  isLoadingMore: false,
  error: null,
};

function getStableMedicineKey(med: MedicineExplorerItem): string {
  if (typeof med.id === 'number' && Number.isFinite(med.id)) {
    return String(med.id);
  }
  if (typeof med.brandId === 'number' && Number.isFinite(med.brandId)) {
    return `${med.brandName}-${med.strength}-${med.brandId}`;
  }
  return `${med.brandName}-${med.strength}-${med.manufacturer}`;
}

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
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [listState, setListState] =
    useState<MedicineListState>(INITIAL_LIST_STATE);
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const latestRequestIdRef = useRef<number>(0);

  const isMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const [selectedMed, setSelectedMed] = useState<MedicineExplorerItem | null>(
    null
  );
  const router = useRouter();
  const [radarMedicine, setRadarMedicine] =
    useState<RadarTargetMedicine | null>(null);
  const [radarBatchMedicines, setRadarBatchMedicines] = useState<
    RadarTargetMedicine[] | null
  >(null);
  const [lockedShopCode, setLockedShopCode] = useState<string | null>(null);
  const [lockedShopName, setLockedShopName] = useState<string | null>(null);
  const [verifiedPharmacies, setVerifiedPharmacies] = useState<
    RadarPharmacyItem[]
  >([]);

  const handleShopCodeChange = useCallback((code: string | null) => {
    setLockedShopCode(code);
  }, []);

  // Fetch live Verified Nearby Pharmacies stock showcase (strictly open pharmacies, no-store)
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ radiusKm: '2' });
    if (lockedShopCode) {
      params.set('lockedShopCode', lockedShopCode);
    }
    fetch(`/api/pharmacy-radar?${params.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const rawList = Array.isArray(data?.pharmacies)
          ? (data.pharmacies as RadarPharmacyItem[])
          : [];

        if (lockedShopCode) {
          const matchedLocked = rawList.find(
            (p) =>
              p.partner_code.toUpperCase() === lockedShopCode.toUpperCase()
          );
          setLockedShopName(matchedLocked?.name || lockedShopCode);
        } else {
          setLockedShopName(null);
        }

        // Only open pharmacies with active stock preview chips belong in the preview strip
        const openPreviewList = rawList.filter(
          (p) =>
            p.is_open !== false &&
            p.isOpen !== false &&
            Array.isArray(p.sampleInStockMedicines) &&
            p.sampleInStockMedicines.length > 0
        );
        setVerifiedPharmacies(openPreviewList.slice(0, 3));
      })
      .catch(() => {
        if (!cancelled) {
          setVerifiedPharmacies([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [lockedShopCode]);

  const lockedShopDisplayName = lockedShopName || lockedShopCode || '';

  // Search by Prescription state
  const rxFileInputRef = useRef<HTMLInputElement | null>(null);
  const isExtractingRxRef = useRef<boolean>(false);
  const [isExtractingRx, setIsExtractingRx] = useState<boolean>(false);
  const [rxQualityNote, setRxQualityNote] = useState<string | null>(null);
  const [rxError, setRxError] = useState<string | null>(null);
  const [rxMedicines, setRxMedicines] = useState<
    ExtractedPrescriptionMedicine[]
  >([]);
  const [rxCheckedIds, setRxCheckedIds] = useState<string[]>([]);
  const [expandedAltIds, setExpandedAltIds] = useState<string[]>([]);

  useEffect(() => {
    if (!selectedMed || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [selectedMed]);

  const loadFromOfflineVault = useCallback(
    async (query: string, category: string, requestId: number) => {
      const cached = (await searchOfflineMedicines(
        query,
        category
      )) as unknown as MedicineExplorerItem[];
      if (requestId !== latestRequestIdRef.current) return;
      const normalizedCached = cached.map((item) => ({
        ...item,
        id:
          typeof item.id === 'number' && Number.isFinite(item.id)
            ? item.id
            : item.brandId,
      }));
      setIsOfflineMode(true);
      setListState({
        items: normalizedCached,
        totalCount: normalizedCached.length,
        hasMore: false,
        offset: 0,
        appliedQuery: query,
        appliedCategory: category,
        isLoading: false,
        isLoadingMore: false,
        error: null,
      });
    },
    []
  );

  const fetchMedicines = useCallback(
    async (targetQuery: string, targetCategory: string, targetOffset: number) => {
      const normalizedQuery = targetQuery.trim();
      const safeOffset = Math.max(0, targetOffset);

      // Abort any in-flight fetch immediately and advance monotonic request ID.
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const requestId = ++latestRequestIdRef.current;

      // Reset offset synchronously before fetching when loading from the start.
      setListState((prev) => ({
        ...prev,
        offset: safeOffset === 0 ? 0 : prev.offset,
        isLoading: safeOffset === 0,
        isLoadingMore: safeOffset > 0,
        error: null,
      }));

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        await loadFromOfflineVault(normalizedQuery, targetCategory, requestId);
        return;
      }

      try {
        const params = new URLSearchParams({
          q: normalizedQuery,
          category: targetCategory,
          offset: String(safeOffset),
          limit: String(MEDICINES_PAGE_LIMIT),
        });
        const res = await fetch(`/api/medicines?${params.toString()}`, {
          signal: controller.signal,
          cache: 'no-store',
        });

        if (controller.signal.aborted || requestId !== latestRequestIdRef.current) {
          return;
        }

        if (!res.ok) {
          throw new Error(`Request failed (${res.status})`);
        }

        const data = await res.json();

        if (controller.signal.aborted || requestId !== latestRequestIdRef.current) {
          return;
        }

        const rawItems: MedicineExplorerItem[] = Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.medicines)
            ? data.medicines
            : [];
        const fetchedItems = rawItems.map((item) => ({
          ...item,
          id:
            typeof item.id === 'number' && Number.isFinite(item.id)
              ? item.id
              : item.brandId,
        }));
        const nextTotalCount =
          typeof data?.totalCount === 'number' && Number.isFinite(data.totalCount)
            ? data.totalCount
            : fetchedItems.length;
        const nextHasMore = Boolean(data?.hasMore);

        setIsOfflineMode(false);
        if (fetchedItems.length > 0) {
          void cacheMedicinesBatch(fetchedItems);
        }

        setListState((prev) => {
          // Strict replace when offset === 0 (even when fetchedItems is empty [])
          if (safeOffset === 0) {
            return {
              items: fetchedItems,
              totalCount: nextTotalCount,
              hasMore: nextHasMore,
              offset: 0,
              appliedQuery: normalizedQuery,
              appliedCategory: targetCategory,
              isLoading: false,
              isLoadingMore: false,
              error: null,
            };
          }

          // Only append when loading offset > 0 for the exact same query & category
          if (
            prev.appliedQuery !== normalizedQuery ||
            prev.appliedCategory !== targetCategory
          ) {
            return {
              items: fetchedItems,
              totalCount: nextTotalCount,
              hasMore: nextHasMore,
              offset: safeOffset,
              appliedQuery: normalizedQuery,
              appliedCategory: targetCategory,
              isLoading: false,
              isLoadingMore: false,
              error: null,
            };
          }

          const seenKeys = new Set(prev.items.map(getStableMedicineKey));
          const dedupedNew = fetchedItems.filter((item) => {
            const key = getStableMedicineKey(item);
            if (seenKeys.has(key)) return false;
            seenKeys.add(key);
            return true;
          });

          return {
            items: [...prev.items, ...dedupedNew],
            totalCount: nextTotalCount,
            hasMore: nextHasMore,
            offset: safeOffset,
            appliedQuery: normalizedQuery,
            appliedCategory: targetCategory,
            isLoading: false,
            isLoadingMore: false,
            error: null,
          };
        });
      } catch (err: unknown) {
        const isAbort =
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError') ||
          (err instanceof Error && err.name === 'AbortError');
        // Swallow AbortError and stale responses silently without touching active state
        if (isAbort || requestId !== latestRequestIdRef.current) {
          return;
        }

        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          await loadFromOfflineVault(normalizedQuery, targetCategory, requestId);
          return;
        }

        setListState((prev) => ({
          ...prev,
          isLoading: false,
          isLoadingMore: false,
          error:
            err instanceof Error
              ? err.message
              : 'Could not load medicines right now.',
        }));
      }
    },
    [loadFromOfflineVault]
  );

  // Debounce search input by 250ms
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed === debouncedQuery) return;
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery, debouncedQuery]);

  // Trigger fresh offset=0 fetch whenever debouncedQuery or selectedCategory changes
  useEffect(() => {
    void fetchMedicines(debouncedQuery, selectedCategory, 0);
  }, [debouncedQuery, selectedCategory, fetchMedicines]);

  // Abort any in-flight request on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Re-sync on browser offline/online transitions
  useEffect(() => {
    const handleOffline = () => {
      abortControllerRef.current?.abort();
      const requestId = ++latestRequestIdRef.current;
      void loadFromOfflineVault(debouncedQuery, selectedCategory, requestId);
    };
    const handleOnline = () => {
      setIsOfflineMode(false);
      void fetchMedicines(debouncedQuery, selectedCategory, 0);
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [debouncedQuery, selectedCategory, loadFromOfflineVault, fetchMedicines]);

  const handleLoadMore = () => {
    if (listState.isLoading || listState.isLoadingMore || !listState.hasMore) {
      return;
    }
    const nextOffset = listState.offset + MEDICINES_PAGE_LIMIT;
    void fetchMedicines(debouncedQuery, selectedCategory, nextOffset);
  };

  const handlePrescriptionUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isExtractingRxRef.current) return;

    if (!file.type.startsWith('image/')) {
      setRxError(
        language === 'bn'
          ? 'অনুগ্রহ করে প্রেসক্রিপশনের একটি স্পষ্ট ছবি (JPG, PNG বা WebP) নির্বাচন করুন।'
          : 'Please upload a clear photo of your prescription (JPG, PNG, or WebP).'
      );
      return;
    }

    isExtractingRxRef.current = true;
    setIsExtractingRx(true);
    setRxError(null);
    setRxQualityNote(null);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 60000);

    try {
      // Reuse existing 5ms Canvas blur/glare check + WebP compression
      const processed = await compressMedicalImage(file, 0);
      if (processed.previewUrl) {
        URL.revokeObjectURL(processed.previewUrl);
      }
      if (processed.qualityCheck && processed.qualityCheck.status !== 'GOOD') {
        setRxQualityNote(
          language === 'bn'
            ? processed.qualityCheck.warningBn || null
            : processed.qualityCheck.warningEn || null
        );
      }

      const payloadCheck = await ensureJsonPayloadUnderLimit({
        photos: [
          {
            base64Data: processed.base64Data,
            mimeType: processed.mimeType,
          },
        ],
        buildBody: (photos) => ({
          extractOnly: true,
          images: photos,
          language,
          uiLang: language,
        }),
      });

      if (!payloadCheck.ok) {
        setRxError(
          language === 'bn'
            ? payloadCheck.errorBn ||
                'ছবির আকার অনেক বড়। অনুগ্রহ করে ছোট ছবি আপলোড করুন।'
            : payloadCheck.errorEn ||
                'Image is too large. Please upload a clearer, smaller photo.'
        );
        return;
      }

      const res = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payloadCheck.jsonBody,
        signal: controller.signal,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            (language === 'bn'
              ? 'প্রেসক্রিপশন পড়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Could not read the prescription. Please try again.')
        );
      }

      const items: ExtractedPrescriptionMedicine[] = Array.isArray(
        data.extractedMedicines
      )
        ? data.extractedMedicines
        : [];

      if (data.isIrrelevantPhoto || items.length === 0) {
        setRxMedicines([]);
        setRxCheckedIds([]);
        setRxError(
          language === 'bn'
            ? data.messageBn ||
                'এই ছবিতে কোনো প্রেসক্রিপশন বা ঔষধ পাওয়া যায়নি। অনুগ্রহ করে স্পষ্ট ছবি আপলোড করুন।'
            : data.messageEn ||
                "We couldn't find any readable medicines in this photo. Please upload a clear photo of your prescription."
        );
        return;
      }

      setRxMedicines(items);
      setRxCheckedIds(items.map((item) => item.id));
      setExpandedAltIds([]);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setRxError(
          language === 'bn'
            ? 'প্রেসক্রিপশন পড়তে বেশি সময় লাগছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'Reading the prescription took too long. Please try again.'
        );
      } else {
        setRxError(
          err instanceof Error
            ? err.message
            : language === 'bn'
              ? 'প্রেসক্রিপশন পড়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Could not read this photo. Please try again with a clear prescription image.'
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      isExtractingRxRef.current = false;
      setIsExtractingRx(false);
    }
  };

  const toggleRxChecked = (id: string) => {
    setRxCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleExpandedAlts = (id: string) => {
    setExpandedAltIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSearchSelectedRxNearby = () => {
    const selectedSet = new Set(rxCheckedIds);
    const chosen: RadarTargetMedicine[] = rxMedicines
      .filter((m) => selectedSet.has(m.id))
      .map((m) => ({
        brandId: m.brandId,
        brandName: m.brandName,
        genericName: m.genericName,
        strength: m.strength,
        dosageForm: m.dosageForm,
      }));
    if (chosen.length === 0) return;
    setRadarMedicine(null);
    setRadarBatchMedicines(chosen);
  };

  return (
    <GlassContainer>
      <Suspense fallback={null}>
        <ShopParamSync onShopCode={handleShopCodeChange} />
      </Suspense>

      <div className="space-y-5 sm:space-y-6 pb-8">
        {/* Shop-Locked Counter QR Banner */}
        {lockedShopCode && (
          <div className="rounded-2xl bg-[#133829] text-white px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Store className="w-4 h-4 shrink-0 text-white/90" />
              <p className="text-[13px] font-semibold truncate">
                {language === 'bn'
                  ? `${lockedShopDisplayName}-এর স্টক ও সেবনবিধি দেখছেন`
                  : `Viewing stock & dosing at ${lockedShopDisplayName}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setLockedShopCode(null);
                router.replace('/medicines');
              }}
              aria-label="Exit shop-locked mode"
              className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11.5px] font-semibold shrink-0 cursor-pointer"
            >
              {language === 'bn' ? 'বন্ধ করুন' : 'Clear'}
            </button>
          </div>
        )}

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
                  {listState.totalCount.toLocaleString()}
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

          {/* Right Column (7 cols): Crisp White Card Container with Search Input + Prescription Upload + Category Pills */}
          <div className="md:col-span-7 bg-white p-3.5 sm:p-4 rounded-2xl border border-[#E4EAE6] shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex-1 min-w-0 flex items-center gap-2.5 bg-[#F6F8F7] rounded-xl px-3.5 sm:px-4 py-2.5 border border-[#E4EAE6] focus-within:bg-white focus-within:border-[#133829]/45 transition-colors duration-150">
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
                {listState.isLoading && (
                  <motion.span
                    animate={{
                      rotate: [-15, 15, -15],
                      scale: [0.95, 1.08, 0.95],
                    }}
                    transition={{
                      duration: 1.1,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="text-[#133829] shrink-0"
                    aria-hidden="true"
                  >
                    <Pill className="w-4 h-4" />
                  </motion.span>
                )}
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearchQuery('');
                      setDebouncedQuery('');
                    }}
                    className="text-[#75827B] hover:text-[#111815] p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Search by Prescription Upload Button */}
              <input
                ref={rxFileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePrescriptionUpload}
                className="hidden"
                aria-label={
                  language === 'bn'
                    ? 'প্রেসক্রিপশন ছবি আপলোড করুন'
                    : 'Upload prescription photo'
                }
              />
              <button
                type="button"
                disabled={isExtractingRx}
                onClick={() => rxFileInputRef.current?.click()}
                className={cn(
                  'inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-[12.5px] sm:text-[13px] font-semibold border transition-colors cursor-pointer shrink-0 whitespace-nowrap',
                  isExtractingRx
                    ? 'bg-[#DCE2DF] text-[#53645C] border-[#DCE2DF]'
                    : 'bg-[#133829] hover:bg-[#0e2a1f] text-white border-[#133829]'
                )}
              >
                {isExtractingRx ? (
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Camera className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {isExtractingRx
                    ? language === 'bn'
                      ? 'প্রেসক্রিপশন পড়া হচ্ছে...'
                      : 'Reading prescription...'
                    : language === 'bn'
                      ? 'প্রেসক্রিপশন থেকে খুঁজুন'
                      : 'Search by Prescription'}
                </span>
              </button>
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

        {/* Compact Verified Nearby Pharmacies Live Stock Showcase */}
        {verifiedPharmacies.length > 0 && (
          <div className="bg-white rounded-2xl p-4 border border-[#E4EAE6] space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="inline-flex items-center gap-2 text-[13px] font-bold text-[#111815]">
                <Store className="w-4 h-4 text-[#133829]" />
                <span>
                  {language === 'bn'
                    ? 'নিকটস্থ যাচাইকৃত ফার্মেসি'
                    : 'Verified Nearby Pharmacies'}
                </span>
              </div>
              <span className="text-[11.5px] text-[#64706A]">
                {language === 'bn'
                  ? 'স্টক দেখতে ও ৩০ মি. হোল্ড করতে ঔষধে ট্যাপ করুন'
                  : 'Tap any medicine to check stock & hold for 30 mins'}
              </span>
            </div>

            <div className="space-y-2.5">
              {verifiedPharmacies.map((shop) => {
                const chips = shop.sampleInStockMedicines || [];
                if (chips.length === 0) return null;
                return (
                  <div
                    key={shop.id}
                    className="rounded-xl bg-[#F4F6F4] border border-[#EAEFEA] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <p className="text-[13px] font-bold text-[#111815]">
                          {shop.name}
                        </p>
                        {shop.isUniversalDemo ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#EAF0EC] text-[#53645C] text-[10.5px] font-medium whitespace-nowrap">
                            Live Demo · Nationwide
                          </span>
                        ) : (() => {
                          const distMeters =
                            typeof shop.distance_meters === 'number' &&
                            Number.isFinite(shop.distance_meters)
                              ? shop.distance_meters
                              : typeof shop.distanceKm === 'number' &&
                                  Number.isFinite(shop.distanceKm)
                                ? shop.distanceKm * 1000
                                : null;
                          const distLabel = formatDistanceLabel(
                            distMeters,
                            language
                          );
                          return distLabel ? (
                            <span className="text-[11px] font-semibold text-[#133829] tabular-nums whitespace-nowrap">
                              · {distLabel}
                            </span>
                          ) : null;
                        })()}
                      </div>
                      <span className="text-[11px] font-mono text-[#53645C]">
                        {shop.partner_code}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {chips.map((med) => (
                        <button
                          key={`${shop.id}-${med.brandName}-${med.strength}`}
                          type="button"
                          onClick={() => {
                            setRadarBatchMedicines(null);
                            setRadarMedicine({
                              brandId: med.brandId ?? null,
                              brandName: med.brandName,
                              genericName: med.genericName || undefined,
                              strength: med.strength,
                              dosageForm: med.dosageForm || undefined,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-[#EAF0EC] border border-[#E4EAE6] text-[12px] font-semibold text-[#111815] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                        >
                          <span
                            className={cn(
                              'w-2 h-2 rounded-full shrink-0',
                              med.status === 'LOW'
                                ? 'bg-[#B46914]'
                                : 'bg-[#157F4B]'
                            )}
                          />
                          <span>{med.brandName}</span>
                          {med.strength && (
                            <span className="text-[#53645C] font-medium tabular-nums">
                              {med.strength}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Prescription Extraction Feedback & Interactive Checklist */}
        <AnimatePresence>
          {(isExtractingRx || rxError || rxMedicines.length > 0) && (
            <motion.div
              key="prescription-checklist-container"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white rounded-3xl p-5 border border-[#133829]/20 shadow-2xs space-y-4"
            >
              {isExtractingRx ? (
                <div className="flex items-center gap-3.5 py-2">
                  <div className="w-10 h-10 rounded-2xl bg-[#EAF0EC] text-[#133829] flex items-center justify-center shrink-0">
                    <RefreshCw className="w-5 h-5 animate-spin" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-[14.5px] font-bold text-[#111815]">
                      {language === 'bn'
                        ? 'প্রেসক্রিপশন থেকে ঔষধের তালিকা তৈরি হচ্ছে...'
                        : 'Reading medicines from your prescription...'}
                    </p>
                    <p className="text-[12.5px] text-[#5C6862]">
                      {language === 'bn'
                        ? 'নাম, মাত্রা ও বিকল্প ঔষধ মিলিয়ে দেখা হচ্ছে...'
                        : 'Matching names, strengths, and alternatives...'}
                    </p>
                  </div>
                </div>
              ) : rxError ? (
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full bg-[#FBF0D1] text-[#B46914] flex items-center justify-center shrink-0 mt-0.5">
                      <AlertCircle className="w-4 h-4" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-[14px] font-bold text-[#111815]">
                        {language === 'bn'
                          ? 'প্রেসক্রিপশন পাওয়া যায়নি'
                          : 'Could not read prescription'}
                      </p>
                      <p className="text-[13px] text-[#5C6862] leading-relaxed">
                        {rxError}
                      </p>
                      <button
                        type="button"
                        onClick={() => rxFileInputRef.current?.click()}
                        className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EAF0EC] hover:bg-[#dce6e0] text-[#133829] text-[12px] font-semibold transition-colors cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>
                          {language === 'bn'
                            ? 'আবার ছবি তুলুন'
                            : 'Try another photo'}
                        </span>
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss prescription message"
                    onClick={() => setRxError(null)}
                    className="w-8 h-8 rounded-full bg-[#F4F6F4] text-[#53645C] hover:text-[#111815] flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
                  {/* Checklist Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#133829]">
                        <ClipboardList className="w-3.5 h-3.5" />
                        <span>
                          {language === 'bn'
                            ? 'প্রেসক্রিপশনের ঔষধের তালিকা'
                            : 'Prescription Medicine Checklist'}
                        </span>
                      </div>
                      <h2 className="text-[17px] sm:text-[18px] font-bold text-[#111815]">
                        {language === 'bn'
                          ? `${rxMedicines.length}টি ঔষধ শনাক্ত হয়েছে`
                          : `${rxMedicines.length} ${
                              rxMedicines.length === 1
                                ? 'medicine found'
                                : 'medicines found'
                            }`}
                      </h2>
                      <p className="text-[12px] text-[#64706A]">
                        {language === 'bn'
                          ? 'যেসব ঔষধ বাড়িতে আছে সেগুলোর টিক তুলে দিন, তারপর কাছের ফার্মেসিতে খুঁজুন।'
                          : 'Uncheck any medicines you already have at home, then check nearby pharmacy stock.'}
                      </p>
                    </div>

                    <button
                      type="button"
                      aria-label="Close prescription checklist"
                      onClick={() => {
                        setRxMedicines([]);
                        setRxCheckedIds([]);
                        setRxQualityNote(null);
                      }}
                      className="w-8 h-8 rounded-full bg-[#F4F6F4] text-[#53645C] hover:text-[#111815] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {rxQualityNote && (
                    <div className="rounded-xl bg-[#FBF0D1]/70 border border-[#EDD096] px-3.5 py-2 text-[12px] text-[#6E3B04] font-medium">
                      {rxQualityNote}
                    </div>
                  )}

                  {/* Checklist Rows */}
                  <div className="divide-y divide-[#EFF3F0] border border-[#E4EAE6] rounded-2xl overflow-hidden bg-[#FAFBFA]">
                    {rxMedicines.map((item) => {
                      const isChecked = rxCheckedIds.includes(item.id);
                      const isAltsOpen = expandedAltIds.includes(item.id);
                      return (
                        <div
                          key={item.id}
                          className="p-3.5 sm:p-4 bg-white space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={isChecked}
                                aria-label={`Select ${item.brandName}`}
                                onClick={() => toggleRxChecked(item.id)}
                                className={cn(
                                  'mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 cursor-pointer',
                                  isChecked
                                    ? 'bg-[#133829] border-[#133829] text-white'
                                    : 'bg-white border-[#C8D4CE] text-transparent hover:border-[#133829]'
                                )}
                              >
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              </button>

                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className={cn(
                                      'text-[15px] font-bold transition-colors',
                                      isChecked
                                        ? 'text-[#111815]'
                                        : 'text-[#75827B] line-through'
                                    )}
                                  >
                                    {item.brandName}
                                  </span>
                                  {item.strength && (
                                    <span className="px-2 py-0.5 rounded-full bg-[#EAF0EC] text-[#133829] text-[11px] font-semibold tabular-nums">
                                      {item.strength}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[12.5px] text-[#5C6862] truncate">
                                  {item.genericName}
                                  {item.dosageForm
                                    ? ` · ${item.dosageForm}`
                                    : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0">
                              {typeof item.unitPrice === 'number' &&
                              item.unitPrice > 0 ? (
                                <div className="text-right">
                                  <span className="text-[14px] font-bold text-[#133829] tabular-nums block">
                                    ৳{item.unitPrice.toFixed(2)}
                                  </span>
                                  <span className="text-[10.5px] text-[#64706A]">
                                    {language === 'bn'
                                      ? 'প্রতি ইউনিট'
                                      : 'per unit'}
                                  </span>
                                </div>
                              ) : null}

                              {item.alternatives.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => toggleExpandedAlts(item.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F4F6F4] hover:bg-[#EAF0EC] text-[#133829] text-[11.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <Pill className="w-3 h-3" />
                                  <span>
                                    {language === 'bn'
                                      ? 'বিকল্প'
                                      : 'Alternatives'}
                                  </span>
                                  <ChevronDown
                                    className={cn(
                                      'w-3 h-3 transition-transform duration-150',
                                      isAltsOpen && 'rotate-180'
                                    )}
                                  />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Expandable Same-Generic Alternatives */}
                          <AnimatePresence>
                            {isAltsOpen && item.alternatives.length > 0 && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.18 }}
                                className="overflow-hidden pl-8"
                              >
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                                  {item.alternatives.map((alt) => (
                                    <div
                                      key={alt.brandId}
                                      className="rounded-xl bg-[#F4F6F4] px-3 py-2 border border-[#E4EAE6] flex items-center justify-between gap-2"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-[12.5px] font-bold text-[#111815] truncate">
                                          {alt.brandName}{' '}
                                          <span className="font-normal text-[#64706A] tabular-nums">
                                            {alt.strength}
                                          </span>
                                        </p>
                                        <p className="text-[11px] text-[#75827B] truncate">
                                          {alt.manufacturer}
                                        </p>
                                      </div>
                                      <span className="text-[12.5px] font-bold text-[#133829] tabular-nums shrink-0">
                                        ৳{alt.unitPrice.toFixed(2)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>

                  {/* Checklist Primary Action */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1">
                    <span className="text-[12px] text-[#64706A] tabular-nums">
                      {language === 'bn'
                        ? `${rxCheckedIds.length} / ${rxMedicines.length}টি ঔষধ নির্বাচিত`
                        : `${rxCheckedIds.length} of ${rxMedicines.length} selected`}
                    </span>

                    <button
                      type="button"
                      disabled={rxCheckedIds.length === 0}
                      onClick={handleSearchSelectedRxNearby}
                      className={cn(
                        'px-5 py-3 rounded-2xl text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors',
                        rxCheckedIds.length === 0
                          ? 'bg-[#DCE2DF] text-[#53645C] cursor-not-allowed'
                          : 'bg-[#133829] hover:bg-[#0e2a1f] text-white cursor-pointer'
                      )}
                    >
                      <Store className="w-4 h-4 shrink-0" />
                      <span>
                        {language === 'bn'
                          ? 'নির্বাচিত ওষুধ কাছের ফার্মেসিতে খুঁজুন'
                          : 'Look for Selected Medicines Nearby'}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Medicine List / Multi-Column Desktop Grid (Atomic State, Stable Keys, No Stale AnimatePresence Wait Trap) */}
        {listState.isLoading ? (
          <div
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
          </div>
        ) : listState.error && listState.items.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 border border-[#E4EAE6] text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FBF0D1] text-[#B46914] flex items-center justify-center mx-auto">
              <AlertCircle className="w-5 h-5" />
            </div>
            <p className="text-[15px] font-semibold text-[#111815]">
              {language === 'bn'
                ? 'ঔষধের তালিকা লোড করা যায়নি'
                : 'Could not load medicines'}
            </p>
            <button
              type="button"
              onClick={() =>
                void fetchMedicines(debouncedQuery, selectedCategory, 0)
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[13px] font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'আবার চেষ্টা করুন' : 'Try again'}</span>
            </button>
          </div>
        ) : listState.items.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 border border-[#E4EAE6] text-center space-y-2.5">
            <div className="w-11 h-11 rounded-2xl bg-[#EAF0EC] text-[#133829] flex items-center justify-center mx-auto">
              <Pill className="w-5 h-5" />
            </div>
            <p className="text-[15px] font-semibold text-[#111815]">
              {language === 'bn'
                ? 'কোনো ঔষধ পাওয়া যায়নি'
                : 'No medicines found'}
            </p>
            <p className="text-[13px] text-[#64706A]">
              {language === 'bn'
                ? 'বানান পরিবর্তন করে বা জেনেরিক নাম দিয়ে আবার খুঁজুন।'
                : 'Try searching by generic name or a shorter brand prefix.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {listState.items.map((med) => {
              const price =
                typeof med.unitPrice === 'number' ? med.unitPrice : 5.0;
              return (
                <div
                  key={getStableMedicineKey(med)}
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
                </div>
              );
            })}
          </div>
        )}

        {/* Load More Button */}
        {listState.hasMore && !listState.isLoading && (
          <div className="flex justify-center pt-1">
            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.985 }}
              type="button"
              onClick={handleLoadMore}
              disabled={listState.isLoadingMore}
              className="w-full md:w-auto md:min-w-[260px] px-8 py-3.5 rounded-xl bg-white border border-[#E4EAE6] text-[14px] font-semibold text-[#133829] hover:bg-[#EAF0EC] transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-2xs disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {listState.isLoadingMore ? (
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
                  className="relative w-full max-w-[540px] lg:max-w-3xl bg-white rounded-t-2xl sm:rounded-2xl border border-[#E4EAE6] max-h-[88dvh] overflow-hidden flex flex-col shadow-xl"
                >
                  <FloatingModalCloseButton
                    onClick={() => setSelectedMed(null)}
                    ariaLabel="Close medicine details"
                  />
                  <div className="overflow-y-auto no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden p-6 lg:p-7 space-y-5 flex-1">
                  <div className="flex items-start justify-between gap-3 pr-12">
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
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Nearby Pharmacy Drawer (Single or Prescription Multi-Medicine Mode) */}
      <PharmacyRadarDrawer
        isOpen={Boolean(radarMedicine) || Boolean(radarBatchMedicines?.length)}
        onClose={() => {
          setRadarMedicine(null);
          setRadarBatchMedicines(null);
        }}
        medicine={radarMedicine}
        medicines={radarBatchMedicines}
        language={language}
        lockedShopCode={lockedShopCode}
      />
    </GlassContainer>
  );
}
