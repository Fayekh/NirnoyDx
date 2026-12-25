'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import {
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Store,
  Check,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  ArrowLeftRight,
  Route,
  ClipboardList,
  BookmarkCheck,
  ShieldCheck,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { FloatingModalCloseButton } from '@/components/ui/FloatingModalCloseButton';
import {
  DEFAULT_PATIENT_COORDS,
  buildMedicineBasketKey,
  computeMinutesAgo,
  computeSplitTripHint,
  formatDistanceLabel,
  matchStockRowToMedicine,
  rankBatchPharmacies,
  resolveAreaNameFromCoords,
  summarizePharmacyBatchMatch,
  type BatchMedicineInput,
  type BatchMedicineStatusEntry,
  type BatchMedicineStatusValue,
  type BatchRadarPharmacyItem,
  type PharmacyStockStatusRow,
  type PharmacyStockStatusType,
  type RadarPharmacyItem,
} from '@/lib/pharmacy-radar-engine';
import {
  emitLocalHoldRealtimeEvent,
  emitLocalStockRealtimeEvent,
  getBrowserSupabaseClient,
  subscribeLocalHoldRealtimeEvents,
  subscribeLocalStockRealtimeEvents,
} from '@/lib/supabase-browser';
import type { StockHoldRow } from '@/lib/pharmacy-ops-helpers';
import { sanitizeClinicalText } from '@/lib/medex-normalizer';
import { cn } from '@/lib/utils';

const PharmacyRadarMap = dynamic(
  () => import('@/components/PharmacyRadarMap'),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[210px] sm:h-[240px] rounded-2xl bg-[#EAF0EC] border border-[#E4EAE6] flex items-center justify-center text-[13px] font-medium text-[#53645C]">
        Loading nearby pharmacy map...
      </div>
    ),
  }
);

export interface RadarTargetMedicine {
  brandId?: number | null;
  brandName: string;
  genericName?: string;
  strength?: string;
  dosageForm?: string;
}

export interface PharmacyRadarDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  medicine?: RadarTargetMedicine | null;
  medicines?: RadarTargetMedicine[] | null;
  language: 'bn' | 'en';
  lockedShopCode?: string | null;
  onOpenPartnerMode?: () => void;
}

function getStatusPresentation(
  status: PharmacyStockStatusType | null | undefined,
  language: 'bn' | 'en'
): {
  label: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (status) {
    case 'ENOUGH':
      return {
        label: language === 'bn' ? 'পর্যাপ্ত আছে' : 'In stock',
        bgClass: 'bg-[#DFF5E8]',
        textClass: 'text-[#157F4B]',
        borderClass: 'border-[#B9E6CC]',
        Icon: CheckCircle2,
      };
    case 'ALT_AVAILABLE':
      return {
        label:
          language === 'bn'
            ? 'বিকল্প ব্র্যান্ড আছে'
            : 'Same-generic alt available',
        bgClass: 'bg-[#E0F2FE]',
        textClass: 'text-[#0369A1]',
        borderClass: 'border-[#BAE6FD]',
        Icon: ArrowLeftRight,
      };
    case 'LOW':
      return {
        label: language === 'bn' ? 'অল্প স্টক আছে' : 'Low stock',
        bgClass: 'bg-[#FBF0D1]',
        textClass: 'text-[#B46914]',
        borderClass: 'border-[#EDD096]',
        Icon: AlertTriangle,
      };
    case 'OUT':
      return {
        label: language === 'bn' ? 'স্টক নেই' : 'Out of stock',
        bgClass: 'bg-[#FDE2E2]',
        textClass: 'text-[#C53030]',
        borderClass: 'border-[#F5B7B7]',
        Icon: XCircle,
      };
    case 'PENDING':
      return {
        label:
          language === 'bn'
            ? 'ফার্মাসিস্টের উত্তরের অপেক্ষায়...'
            : 'Waiting for pharmacist...',
        bgClass: 'bg-[#EAF0EC]',
        textClass: 'text-[#133829]',
        borderClass: 'border-[#C8D4CE]',
        Icon: Clock,
      };
    default:
      return {
        label: language === 'bn' ? 'স্টক জানা যায়নি' : 'Not checked yet',
        bgClass: 'bg-[#F4F6F4]',
        textClass: 'text-[#53645C]',
        borderClass: 'border-[#E4EAE6]',
        Icon: Store,
      };
  }
}

function getCompactItemStatusBadge(
  status: BatchMedicineStatusValue,
  language: 'bn' | 'en'
): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case 'ENOUGH':
      return {
        label: language === 'bn' ? 'আছে' : 'Available',
        badgeClass: 'bg-[#DFF5E8] text-[#157F4B] border-[#B9E6CC]',
      };
    case 'LOW':
      return {
        label: language === 'bn' ? 'অল্প' : 'Low',
        badgeClass: 'bg-[#FBF0D1] text-[#B46914] border-[#EDD096]',
      };
    case 'ALT_AVAILABLE':
      return {
        label: language === 'bn' ? 'বিকল্প আছে' : 'Alternative',
        badgeClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
      };
    case 'OUT':
      return {
        label: language === 'bn' ? 'নেই' : 'Not Available',
        badgeClass: 'bg-[#FDE2E2] text-[#C53030] border-[#F5B7B7]',
      };
    case 'PENDING':
      return {
        label: language === 'bn' ? 'খোঁজ নিচ্ছে...' : 'Checking...',
        badgeClass: 'bg-[#EAF0EC] text-[#133829] border-[#C8D4CE]',
      };
    default:
      return {
        label: language === 'bn' ? 'যাচাই হয়নি' : 'Not Checked',
        badgeClass: 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6]',
      };
  }
}

function deriveMapStockStatusForBatch(
  pharm: BatchRadarPharmacyItem,
  selectedMedicines: BatchMedicineInput[]
): RadarPharmacyItem['stock_status'] {
  if (selectedMedicines.length === 0) return null;
  const summary = summarizePharmacyBatchMatch(pharm, selectedMedicines);
  const nowIso = new Date().toISOString();
  if (summary.coveredCount === summary.totalCount && summary.totalCount > 0) {
    return {
      id: pharm.id,
      status: summary.exactAvailableCount === summary.totalCount ? 'ENOUGH' : 'ALT_AVAILABLE',
      updated_at: nowIso,
      expires_at: nowIso,
    };
  }
  if (summary.coveredCount > 0) {
    return {
      id: pharm.id,
      status: 'LOW',
      updated_at: nowIso,
      expires_at: nowIso,
    };
  }
  if (summary.pendingCount > 0) {
    return {
      id: pharm.id,
      status: 'PENDING',
      updated_at: nowIso,
      expires_at: nowIso,
    };
  }
  if (summary.outCount === summary.totalCount && summary.totalCount > 0) {
    return {
      id: pharm.id,
      status: 'OUT',
      updated_at: nowIso,
      expires_at: nowIso,
    };
  }
  return null;
}

async function reverseGeocodeAreaName(
  lat: number,
  lng: number
): Promise<{ nameEn: string; nameBn: string }> {
  const fallback = resolveAreaNameFromCoords(lat, lng);
  try {
    const controller = new AbortController();
    const t = window.setTimeout(() => controller.abort(), 2200);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=16&accept-language=en`,
      { signal: controller.signal }
    );
    window.clearTimeout(t);
    if (res.ok) {
      const data = await res.json();
      const addr = data?.address || {};
      const suburb =
        addr.suburb ||
        addr.neighbourhood ||
        addr.quarter ||
        addr.road ||
        addr.village ||
        addr.town ||
        '';
      const city =
        addr.city ||
        addr.state_district ||
        addr.county ||
        addr.state ||
        '';
      if (suburb && city && suburb.toLowerCase() !== city.toLowerCase()) {
        const label = `${suburb}, ${city}`;
        return { nameEn: label, nameBn: label };
      }
      if (city || suburb) {
        const label = city || suburb;
        return { nameEn: label, nameBn: label };
      }
    }
  } catch {
    // Use known area fallback
  }
  return fallback;
}

export function PharmacyRadarDrawer({
  isOpen,
  onClose,
  medicine = null,
  medicines = null,
  language,
  lockedShopCode = null,
}: PharmacyRadarDrawerProps) {
  const normalizedBatchMedicines = useMemo<BatchMedicineInput[]>(() => {
    if (!Array.isArray(medicines) || medicines.length === 0) return [];
    const seen = new Set<string>();
    const out: BatchMedicineInput[] = [];
    for (const m of medicines) {
      if (!m?.brandName?.trim()) continue;
      const key = buildMedicineBasketKey(m.brandName, m.strength);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        brandId: m.brandId ?? null,
        brandName: m.brandName.trim(),
        genericName: m.genericName?.trim() || undefined,
        strength: m.strength?.trim() || '',
        dosageForm: m.dosageForm?.trim() || 'Tablet',
      });
      if (out.length >= 15) break;
    }
    return out;
  }, [medicines]);

  const isMultiMode = normalizedBatchMedicines.length > 0;
  const hasTarget = isMultiMode || Boolean(medicine?.brandName);

  const basketSignature = useMemo(
    () =>
      normalizedBatchMedicines
        .map((m) => buildMedicineBasketKey(m.brandName, m.strength))
        .join('|'),
    [normalizedBatchMedicines]
  );

  const [deselectedState, setDeselectedState] = useState<{
    signature: string;
    keys: string[];
  }>({ signature: '', keys: [] });
  const [coords, setCoords] = useState<{ lat: number; lng: number }>(
    DEFAULT_PATIENT_COORDS
  );
  const [locationLabelEn, setLocationLabelEn] = useState<string>(
    'Shaheb Bazar, Rajshahi'
  );
  const [locationLabelBn, setLocationLabelBn] = useState<string>(
    'সাহেব বাজার, রাজশাহী'
  );
  const [isLocatingGps, setIsLocatingGps] = useState<boolean>(false);
  const [radiusKm, setRadiusKm] = useState<number>(1);
  const [pharmacies, setPharmacies] = useState<RadarPharmacyItem[]>([]);
  const [batchPharmacies, setBatchPharmacies] = useState<
    BatchRadarPharmacyItem[]
  >([]);
  const [selectedPharmacyId, setSelectedPharmacyId] = useState<string | null>(
    null
  );
  const [isLoadingRadar, setIsLoadingRadar] = useState<boolean>(false);
  const [isPingingAll, setIsPingingAll] = useState<boolean>(false);
  const [pingingPharmacyIds, setPingingPharmacyIds] = useState<string[]>([]);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [radarError, setRadarError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const activeBatchIdRef = useRef<string | null>(null);
  const [holdsByPharmacyId, setHoldsByPharmacyId] = useState<
    Record<string, StockHoldRow>
  >({});
  const [holdingPharmacyIds, setHoldingPharmacyIds] = useState<string[]>([]);

  const selectedMedKeys = useMemo<string[]>(() => {
    if (!isMultiMode) return [];
    const allKeys = normalizedBatchMedicines.map((m) =>
      buildMedicineBasketKey(m.brandName, m.strength)
    );
    if (deselectedState.signature !== basketSignature) {
      return allKeys;
    }
    const deselectedSet = new Set(deselectedState.keys);
    return allKeys.filter((k) => !deselectedSet.has(k));
  }, [isMultiMode, normalizedBatchMedicines, deselectedState, basketSignature]);

  // Reset active batch ID ref whenever the prescription basket changes or drawer opens
  useEffect(() => {
    if (!isOpen || !isMultiMode) return;
    activeBatchIdRef.current = null;
  }, [isOpen, isMultiMode, basketSignature]);

  const activeSelectedMedicines = useMemo<BatchMedicineInput[]>(() => {
    if (!isMultiMode) return [];
    const selectedSet = new Set(selectedMedKeys);
    return normalizedBatchMedicines.filter((m) =>
      selectedSet.has(buildMedicineBasketKey(m.brandName, m.strength))
    );
  }, [isMultiMode, normalizedBatchMedicines, selectedMedKeys]);

  const cleanBrandName = useMemo(
    () => sanitizeClinicalText(medicine?.brandName || '', 80),
    [medicine?.brandName]
  );
  const cleanStrength = useMemo(
    () => sanitizeClinicalText(medicine?.strength || '', 40),
    [medicine?.strength]
  );
  const cleanGeneric = useMemo(
    () => sanitizeClinicalText(medicine?.genericName || '', 90),
    [medicine?.genericName]
  );

  // Lock body scroll while modal is open
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const fetchRadarPharmacies = useCallback(
    async (
      targetLat: number,
      targetLng: number,
      targetRadius: number,
      silent = false
    ) => {
      if (!hasTarget) return;
      if (!silent) {
        setIsLoadingRadar(true);
      }

      try {
        if (isMultiMode) {
          const res = await fetch('/api/pharmacy-radar', {
            method: 'POST',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'LOOKUP_BATCH',
              lat: targetLat,
              lng: targetLng,
              radiusKm: targetRadius,
              lockedShopCode: lockedShopCode || undefined,
              medicines: normalizedBatchMedicines,
            }),
          });
          if (!res.ok) return;
          const data = await res.json();
          if (Array.isArray(data.pharmacies)) {
            setBatchPharmacies(data.pharmacies as BatchRadarPharmacyItem[]);
          }
          if (
            typeof data.effectiveRadiusKm === 'number' &&
            data.autoExpandedRadius &&
            data.effectiveRadiusKm > targetRadius
          ) {
            setRadiusKm(data.effectiveRadiusKm);
            if (!silent) {
              setStatusFeedback(
                language === 'bn'
                  ? `${targetRadius} কি.মি.-এর মধ্যে কোনো খোলা ফার্মেসি না থাকায় ${data.effectiveRadiusKm} কি.মি. পর্যন্ত খোঁজা হয়েছে।`
                  : `No open pharmacies within ${targetRadius} km — expanded to ${data.effectiveRadiusKm} km.`
              );
            }
          }
          if (data.locationNameEn && !silent) {
            setLocationLabelEn(data.locationNameEn);
          }
          if (data.locationNameBn && !silent) {
            setLocationLabelBn(data.locationNameBn);
          }
          return;
        }

        if (!medicine?.brandName) return;
        const params = new URLSearchParams({
          lat: String(targetLat),
          lng: String(targetLng),
          radiusKm: String(targetRadius),
          brandName: medicine.brandName,
          strength: medicine.strength || '',
        });
        if (medicine.brandId) {
          params.set('brandId', String(medicine.brandId));
        }
        if (lockedShopCode) {
          params.set('lockedShopCode', lockedShopCode);
        }

        const res = await fetch(`/api/pharmacy-radar?${params.toString()}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.pharmacies)) {
          setPharmacies(data.pharmacies);
        }
        if (
          typeof data.effectiveRadiusKm === 'number' &&
          data.autoExpandedRadius &&
          data.effectiveRadiusKm > targetRadius
        ) {
          setRadiusKm(data.effectiveRadiusKm);
          if (!silent) {
            setStatusFeedback(
              language === 'bn'
                ? `${targetRadius} কি.মি.-এর মধ্যে কোনো খোলা ফার্মেসি না থাকায় ${data.effectiveRadiusKm} কি.মি. পর্যন্ত খোঁজা হয়েছে।`
                : `No open pharmacies within ${targetRadius} km — expanded to ${data.effectiveRadiusKm} km.`
            );
          }
        }
        if (data.locationNameEn && !silent) {
          setLocationLabelEn(data.locationNameEn);
        }
        if (data.locationNameBn && !silent) {
          setLocationLabelBn(data.locationNameBn);
        }
      } catch {
        // Keep current list on transient network error
      } finally {
        if (!silent) {
          setIsLoadingRadar(false);
        }
      }
    },
    [
      hasTarget,
      isMultiMode,
      normalizedBatchMedicines,
      medicine,
      language,
      lockedShopCode,
    ]
  );

  // Place 30-Minute Medicine Hold Reservation
  const handleRequestHold = useCallback(
    async (pharm: RadarPharmacyItem) => {
      if (
        !medicine?.brandName ||
        holdingPharmacyIds.includes(pharm.id) ||
        pharm.is_open === false ||
        pharm.isOpen === false
      ) {
        return;
      }
      setRadarError(null);
      setHoldingPharmacyIds((prev) => [...prev, pharm.id]);
      try {
        const res = await fetch('/api/pharmacy-radar', {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'REQUEST_HOLD',
            pharmacyId: pharm.id,
            brandId: medicine.brandId ?? null,
            brandName: medicine.brandName,
            genericName: medicine.genericName ?? null,
            strength: medicine.strength ?? '',
            quantity: 1,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.hold) {
          const created = data.hold as StockHoldRow;
          setHoldsByPharmacyId((prev) => ({ ...prev, [pharm.id]: created }));
          emitLocalHoldRealtimeEvent({ type: 'HOLD_CREATED', hold: created });
        } else {
          const errMsg = String(data?.error || 'Could not place hold.');
          if (errMsg.includes('PHARMACY_CLOSED')) {
            setRadarError(
              language === 'bn'
                ? 'এই ফার্মেসিটি এইমাত্র বন্ধ হয়ে গেছে।'
                : 'This pharmacy just closed.'
            );
            void fetchRadarPharmacies(coords.lat, coords.lng, radiusKm, true);
          } else {
            setRadarError(errMsg);
          }
        }
      } catch {
        setRadarError(
          language === 'bn'
            ? 'হোল্ড রিকোয়েস্ট পাঠানো যায়নি। আবার চেষ্টা করুন।'
            : 'Could not place hold. Please try again.'
        );
      } finally {
        setHoldingPharmacyIds((prev) => prev.filter((id) => id !== pharm.id));
      }
    },
    [
      coords.lat,
      coords.lng,
      fetchRadarPharmacies,
      holdingPharmacyIds,
      language,
      medicine,
      radiusKm,
    ]
  );

  // Subscribe to live status updates for any active 30-min holds placed by this user
  const activeHoldIdsSignature = useMemo(
    () =>
      Object.values(holdsByPharmacyId)
        .filter((h) => h.status === 'REQUESTED' || h.status === 'CONFIRMED')
        .map((h) => h.id)
        .sort()
        .join(','),
    [holdsByPharmacyId]
  );

  useEffect(() => {
    if (!isOpen || !activeHoldIdsSignature) return;
    const holdIds = activeHoldIdsSignature.split(',').filter(Boolean);

    const unsubLocalHold = subscribeLocalHoldRealtimeEvents((ev) => {
      if (!holdIds.includes(ev.hold.id)) return;
      setHoldsByPharmacyId((prev) => ({
        ...prev,
        [ev.hold.pharmacy_id]: ev.hold as StockHoldRow,
      }));
    });

    const browserSb = getBrowserSupabaseClient();
    const channels = browserSb
      ? holdIds.map((hid) =>
          browserSb
            .channel(`patient-hold-${hid}`)
            .on(
              'postgres_changes',
              {
                event: 'UPDATE',
                schema: 'public',
                table: 'stock_holds',
                filter: `id=eq.${hid}`,
              },
              (payload) => {
                const updated = payload.new as StockHoldRow | null;
                if (updated?.id) {
                  setHoldsByPharmacyId((prev) => ({
                    ...prev,
                    [updated.pharmacy_id]: updated,
                  }));
                }
              }
            )
            .subscribe()
        )
      : [];

    const pollTimer = window.setInterval(async () => {
      for (const hid of holdIds) {
        try {
          const res = await fetch(
            `/api/pharmacy-radar?holdId=${encodeURIComponent(hid)}`,
            { cache: 'no-store' }
          );
          if (res.ok) {
            const data = await res.json();
            if (data?.hold?.id) {
              const updated = data.hold as StockHoldRow;
              setHoldsByPharmacyId((prev) => ({
                ...prev,
                [updated.pharmacy_id]: updated,
              }));
            }
          }
        } catch {
          // Ignore transient polling error
        }
      }
    }, 6000);

    return () => {
      unsubLocalHold();
      window.clearInterval(pollTimer);
      if (browserSb) {
        for (const ch of channels) {
          void browserSb.removeChannel(ch);
        }
      }
    };
  }, [isOpen, activeHoldIdsSignature]);

  const requestUserGps = useCallback(
    async (triggeredByUserClick = false) => {
      setIsLocatingGps(true);

      const applyResolvedCoordinates = async (lat: number, lng: number) => {
        const nextCoords = {
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
        };
        setCoords(nextCoords);
        await fetchRadarPharmacies(nextCoords.lat, nextCoords.lng, radiusKm);
        const area = await reverseGeocodeAreaName(
          nextCoords.lat,
          nextCoords.lng
        );
        setLocationLabelEn(area.nameEn);
        setLocationLabelBn(area.nameBn);
        if (triggeredByUserClick) {
          setStatusFeedback(
            language === 'bn'
              ? `আপনার বর্তমান অবস্থান হালনাগাদ হয়েছে: ${area.nameBn}`
              : `Location updated to ${area.nameEn}`
          );
        }
        setIsLocatingGps(false);
      };

      const browserPosition = await new Promise<{
        lat: number;
        lng: number;
      } | null>((resolve) => {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
          resolve(null);
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            resolve({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            });
          },
          () => resolve(null),
          {
            enableHighAccuracy: false,
            timeout: 5000,
            maximumAge: 60000,
          }
        );
      });

      if (browserPosition) {
        await applyResolvedCoordinates(
          browserPosition.lat,
          browserPosition.lng
        );
        return;
      }

      try {
        const controller = new AbortController();
        const t = window.setTimeout(() => controller.abort(), 2000);
        const ipRes = await fetch('https://get.geojs.io/v1/ip/geo.json', {
          signal: controller.signal,
        });
        window.clearTimeout(t);
        if (ipRes.ok) {
          const ipData = await ipRes.json();
          const ipLat = Number.parseFloat(ipData?.latitude);
          const ipLng = Number.parseFloat(ipData?.longitude);
          const countryCode = String(ipData?.country_code || '').toUpperCase();
          if (
            countryCode === 'BD' &&
            Number.isFinite(ipLat) &&
            Number.isFinite(ipLng)
          ) {
            await applyResolvedCoordinates(ipLat, ipLng);
            return;
          }
        }
      } catch {
        // Ignore IP lookup failure
      }

      await applyResolvedCoordinates(coords.lat, coords.lng);
    },
    [coords.lat, coords.lng, fetchRadarPharmacies, language, radiusKm]
  );

  // Run initial fetch + location check on open
  useEffect(() => {
    if (!isOpen || !hasTarget) return;
    const timer = window.setTimeout(() => {
      setStatusFeedback(null);
      setRadarError(null);
      setSelectedPharmacyId(null);
      void fetchRadarPharmacies(coords.lat, coords.lng, radiusKm);
      void requestUserGps(false);
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, medicine?.brandName, medicine?.strength, basketSignature]);

  // Apply incoming Realtime row update to either single-medicine or batch pharmacy state
  const applyRealtimeRowToState = useCallback(
    (row: PharmacyStockStatusRow) => {
      if (!row) return;

      if (isMultiMode) {
        const matchedMed = normalizedBatchMedicines.find((m) =>
          matchStockRowToMedicine(row, m)
        );
        if (!matchedMed) return;
        const key = buildMedicineBasketKey(
          matchedMed.brandName,
          matchedMed.strength
        );

        setBatchPharmacies((prev) =>
          prev.map((p) => {
            if (p.id !== row.pharmacy_id) return p;
            const nextEntry: BatchMedicineStatusEntry = {
              status: row.status,
              requestId: row.id,
              updatedAt: row.updated_at,
              expiresAt: row.expires_at,
              batchId: row.batch_id ?? null,
            };
            return {
              ...p,
              medicineStatuses: {
                ...p.medicineStatuses,
                [key]: nextEntry,
              },
            };
          })
        );
        return;
      }

      if (!medicine?.brandName) return;
      if (!matchStockRowToMedicine(row, medicine)) return;

      setPharmacies((prev) =>
        prev.map((p) => {
          if (p.id !== row.pharmacy_id) return p;
          return {
            ...p,
            stock_status: {
              id: row.id,
              status: row.status,
              updated_at: row.updated_at,
              expires_at: row.expires_at,
            },
          };
        })
      );
    },
    [isMultiMode, normalizedBatchMedicines, medicine]
  );

  // Live Supabase Realtime Subscription + Cross-Tab BroadcastChannel + 15s Fallback Poll + Tab Focus Re-Sync + 1s Timer Tick
  useEffect(() => {
    if (!isOpen || !hasTarget) return;

    const unsubLocal = subscribeLocalStockRealtimeEvents((payload) => {
      applyRealtimeRowToState(payload.row);
    });

    const supabase = getBrowserSupabaseClient();
    const channelName = isMultiMode
      ? `patient-radar-batch-${basketSignature.slice(0, 32)}`
      : `patient-radar-${(medicine?.brandName || 'single').toLowerCase()}`;

    const realtimeFilterConfig = {
      event: '*' as const,
      schema: 'public',
      table: 'pharmacy_stock_status',
      select:
        'id,pharmacy_id,brand_name_snapshot,strength_snapshot,status,batch_id,updated_at,expires_at',
    };

    const channel = supabase
      ? supabase
          .channel(channelName)
          .on(
            'postgres_changes',
            realtimeFilterConfig as unknown as {
              event: '*';
              schema: string;
              table: string;
            },
            (payload) => {
              const newRow = payload.new as PharmacyStockStatusRow | undefined;
              if (newRow && newRow.id) {
                applyRealtimeRowToState(newRow);
              }
            }
          )
          .subscribe()
      : null;

    const pollInterval = window.setInterval(() => {
      void fetchRadarPharmacies(coords.lat, coords.lng, radiusKm, true);
    }, 15000);

    const tickInterval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
        void fetchRadarPharmacies(coords.lat, coords.lng, radiusKm, true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      unsubLocal();
      window.clearInterval(pollInterval);
      window.clearInterval(tickInterval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [
    isOpen,
    hasTarget,
    isMultiMode,
    basketSignature,
    medicine?.brandName,
    coords.lat,
    coords.lng,
    radiusKm,
    applyRealtimeRowToState,
    fetchRadarPharmacies,
  ]);

  const handleToggleBasketChip = (medKey: string) => {
    setDeselectedState((prev) => {
      const currentDeselected =
        prev.signature === basketSignature ? prev.keys : [];
      if (currentDeselected.includes(medKey)) {
        return {
          signature: basketSignature,
          keys: currentDeselected.filter((k) => k !== medKey),
        };
      }
      // Keep at least 1 medicine selected
      if (normalizedBatchMedicines.length - currentDeselected.length <= 1) {
        return { signature: basketSignature, keys: currentDeselected };
      }
      return {
        signature: basketSignature,
        keys: [...currentDeselected, medKey],
      };
    });
  };

  // Single-medicine ping handler (sends clean action: "PING" for single shop, "PING_STOCK" for broadcast)
  const handlePingSinglePharmacies = async (targetIds: string[]) => {
    if (!medicine?.brandName || targetIds.length === 0) return;

    const openTargetIds = targetIds.filter((id) => {
      const match = pharmacies.find((p) => p.id === id);
      return !match || (match.is_open !== false && match.isOpen !== false);
    });
    if (openTargetIds.length === 0) {
      setRadarError(
        language === 'bn'
          ? 'এই ফার্মেসিটি বর্তমানে বন্ধ আছে।'
          : 'This pharmacy is currently closed.'
      );
      return;
    }

    const isBroadcast = openTargetIds.length > 1;
    if (isBroadcast) {
      setIsPingingAll(true);
    } else {
      setPingingPharmacyIds((prev) => [...prev, ...openTargetIds]);
    }
    setStatusFeedback(null);
    setRadarError(null);

    try {
      const payload = isBroadcast
        ? {
            action: 'PING_STOCK',
            pharmacyIds: openTargetIds,
            brandId: medicine.brandId ?? null,
            brandName: medicine.brandName,
            genericName: medicine.genericName ?? '',
            strength: medicine.strength ?? '',
            dosageForm: medicine.dosageForm ?? '',
            patientLat: coords.lat ?? null,
            patientLng: coords.lng ?? null,
          }
        : {
            action: 'PING',
            pharmacyId: openTargetIds[0],
            brandId: medicine.brandId ?? null,
            brandName: medicine.brandName,
            genericName: medicine.genericName ?? '',
            strength: medicine.strength ?? '',
            dosageForm: medicine.dosageForm ?? '',
            lat: coords.lat ?? null,
            lng: coords.lng ?? null,
          };

      const res = await fetch('/api/pharmacy-radar', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errMsg = String(data?.error || 'Could not check pharmacy stock');
        if (errMsg.includes('PHARMACY_CLOSED')) {
          setRadarError(
            language === 'bn'
              ? 'এই ফার্মেসিটি এইমাত্র বন্ধ হয়ে গেছে।'
              : 'This pharmacy just closed.'
          );
          void fetchRadarPharmacies(coords.lat, coords.lng, radiusKm, true);
        } else {
          setRadarError(errMsg);
        }
        return;
      }

      const returnedRows: PharmacyStockStatusRow[] = Array.isArray(data.results)
        ? data.results
        : data.stockStatus
          ? [data.stockStatus as PharmacyStockStatusRow]
          : [];
      for (const r of returnedRows) {
        applyRealtimeRowToState(r);
        emitLocalStockRealtimeEvent({
          type: r.status === 'PENDING' ? 'PING_CREATED' : 'STATUS_UPDATED',
          row: r,
        });
      }

      const liveCount = Array.isArray(data.livePings)
        ? data.livePings.length
        : returnedRows.filter((r) => r.status === 'PENDING').length;
      const cacheCount = Array.isArray(data.cacheHits)
        ? data.cacheHits.length
        : returnedRows.filter((r) => r.status !== 'PENDING').length;

      if (liveCount > 0 && cacheCount > 0) {
        setStatusFeedback(
          language === 'bn'
            ? `${liveCount}টি ফার্মেসিতে স্টক রিকোয়েস্ট পাঠানো হয়েছে (${cacheCount}টির তথ্য ইতিমধ্যে পাওয়া গেছে)।`
            : `Sent stock request to ${liveCount} pharmacies (${cacheCount} already updated).`
        );
      } else if (liveCount > 0) {
        setStatusFeedback(
          language === 'bn'
            ? `${liveCount}টি ফার্মেসিতে স্টক রিকোয়েস্ট পাঠানো হয়েছে। ফার্মাসিস্ট উত্তর দিলে সাথে সাথে এখানে দেখবেন।`
            : `Stock request sent to ${liveCount} ${
                liveCount === 1 ? 'pharmacy' : 'pharmacies'
              }. Updates appear automatically.`
        );
      } else {
        setStatusFeedback(
          language === 'bn'
            ? 'নির্বাচিত ফার্মেসিগুলোর স্টক তথ্য ইতিমধ্যে আপডেট করা আছে।'
            : 'Stock availability for the selected pharmacies is already up to date.'
        );
      }
    } catch (err: unknown) {
      setRadarError(
        err instanceof Error ? err.message : 'Could not check pharmacy stock'
      );
    } finally {
      setIsPingingAll(false);
      setPingingPharmacyIds((prev) =>
        prev.filter((id) => !openTargetIds.includes(id))
      );
    }
  };

  // Multi-medicine prescription batch ping handler
  const handlePingBatchPharmacies = async (targetIds: string[]) => {
    if (activeSelectedMedicines.length === 0 || targetIds.length === 0) return;

    const openTargetIds = targetIds.filter((id) => {
      const match = batchPharmacies.find((p) => p.id === id);
      return !match || (match.is_open !== false && match.isOpen !== false);
    });
    if (openTargetIds.length === 0) {
      setRadarError(
        language === 'bn'
          ? 'এই ফার্মেসিটি বর্তমানে বন্ধ আছে।'
          : 'This pharmacy is currently closed.'
      );
      return;
    }

    const isBroadcast = openTargetIds.length > 1;
    if (isBroadcast) {
      setIsPingingAll(true);
    } else {
      setPingingPharmacyIds((prev) => [...prev, ...openTargetIds]);
    }
    setStatusFeedback(null);
    setRadarError(null);

    try {
      const batchId =
        activeBatchIdRef.current ||
        (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : undefined);
      if (batchId) {
        activeBatchIdRef.current = batchId;
      }

      const res = await fetch('/api/pharmacy-radar', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PING_BATCH',
          pharmacyIds: openTargetIds.slice(0, 10),
          medicines: activeSelectedMedicines,
          patientLat: coords.lat,
          patientLng: coords.lng,
          ...(batchId ? { batchId } : {}),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errMsg = String(data?.error || 'Could not check nearby pharmacies');
        if (errMsg.includes('PHARMACY_CLOSED')) {
          setRadarError(
            language === 'bn'
              ? 'এই ফার্মেসিটি এইমাত্র বন্ধ হয়ে গেছে।'
              : 'This pharmacy just closed.'
          );
          void fetchRadarPharmacies(coords.lat, coords.lng, radiusKm, true);
        } else {
          setRadarError(errMsg);
        }
        return;
      }

      if (data.batchId) {
        activeBatchIdRef.current = String(data.batchId);
      }

      const returnedRows: PharmacyStockStatusRow[] = Array.isArray(data.results)
        ? data.results
        : [];
      for (const r of returnedRows) {
        applyRealtimeRowToState(r);
        emitLocalStockRealtimeEvent({
          type: r.status === 'PENDING' ? 'PING_CREATED' : 'STATUS_UPDATED',
          row: r,
        });
      }

      const liveShopCount = new Set(
        (Array.isArray(data.livePings) ? data.livePings : []).map(
          (r: PharmacyStockStatusRow) => r.pharmacy_id
        )
      ).size;
      const cacheItemCount = Array.isArray(data.cacheHits)
        ? data.cacheHits.length
        : 0;

      if (liveShopCount > 0 && cacheItemCount > 0) {
        setStatusFeedback(
          language === 'bn'
            ? `${liveShopCount}টি ফার্মেসিতে বাকি ঔষধের খোঁজ পাঠানো হয়েছে (${cacheItemCount}টি ঔষধের তথ্য আগে থেকেই পাওয়া গেছে)।`
            : `Asked ${liveShopCount} ${
                liveShopCount === 1 ? 'pharmacy' : 'pharmacies'
              } for remaining items (${cacheItemCount} already up to date).`
        );
      } else if (liveShopCount > 0) {
        setStatusFeedback(
          language === 'bn'
            ? `${liveShopCount}টি ফার্মেসিতে সবগুলো ঔষধের খোঁজ পাঠানো হয়েছে। উত্তর এলেই এখানে আপডেট হবে।`
            : `Asked ${liveShopCount} nearby ${
                liveShopCount === 1 ? 'pharmacy' : 'pharmacies'
              }. Replies appear here live.`
        );
      } else {
        setStatusFeedback(
          language === 'bn'
            ? 'নির্বাচিত সব ঔষধের সর্বশেষ তথ্য ইতিমধ্যে দেখানো হচ্ছে।'
            : 'All selected medicines already have recent stock updates.'
        );
      }
    } catch (err: unknown) {
      setRadarError(
        err instanceof Error ? err.message : 'Could not check nearby pharmacies'
      );
    } finally {
      setIsPingingAll(false);
      setPingingPharmacyIds((prev) =>
        prev.filter((id) => !openTargetIds.includes(id))
      );
    }
  };

  // Ranked pharmacies for multi-medicine mode
  const rankedBatchPharmacies = useMemo(() => {
    if (!isMultiMode) return [];
    return rankBatchPharmacies(batchPharmacies, activeSelectedMedicines);
  }, [isMultiMode, batchPharmacies, activeSelectedMedicines]);

  // Split-Trip Hint when no single pharmacy has all selected medicines
  const splitTripHint = useMemo(() => {
    if (!isMultiMode) return null;
    return computeSplitTripHint(rankedBatchPharmacies, activeSelectedMedicines);
  }, [isMultiMode, rankedBatchPharmacies, activeSelectedMedicines]);

  // Unified map pin array for PharmacyRadarMap
  const mapPharmacies = useMemo<RadarPharmacyItem[]>(() => {
    if (!isMultiMode) return pharmacies;
    return rankedBatchPharmacies.map((p) => ({
      ...p,
      stock_status: deriveMapStockStatusForBatch(p, activeSelectedMedicines),
    }));
  }, [isMultiMode, pharmacies, rankedBatchPharmacies, activeSelectedMedicines]);

  const displayedPharmacyCount = isMultiMode
    ? rankedBatchPharmacies.length
    : pharmacies.length;

  const openSinglePharmacyIds = useMemo(
    () =>
      pharmacies
        .filter((p) => p.is_open !== false && p.isOpen !== false)
        .map((p) => p.id),
    [pharmacies]
  );

  const openBatchPharmacyIds = useMemo(
    () =>
      rankedBatchPharmacies
        .filter((p) => p.is_open !== false && p.isOpen !== false)
        .map((p) => p.id),
    [rankedBatchPharmacies]
  );

  const uncachedSinglePharmacyIds = useMemo(
    () =>
      pharmacies
        .filter(
          (p) =>
            p.is_open !== false &&
            p.isOpen !== false &&
            (!p.stock_status || p.stock_status.status === 'PENDING')
        )
        .map((p) => p.id),
    [pharmacies]
  );

  const uncachedBatchPharmacyIds = useMemo(() => {
    if (!isMultiMode) return [];
    return rankedBatchPharmacies
      .filter((p) => {
        if (p.is_open === false || p.isOpen === false) return false;
        const sum = summarizePharmacyBatchMatch(p, activeSelectedMedicines);
        return sum.unknownCount > 0;
      })
      .map((p) => p.id);
  }, [isMultiMode, rankedBatchPharmacies, activeSelectedMedicines]);

  const verifiedStockCount = useMemo(() => {
    if (isMultiMode) {
      return rankedBatchPharmacies.filter((p) => {
        const sum = summarizePharmacyBatchMatch(p, activeSelectedMedicines);
        return sum.coveredCount > 0;
      }).length;
    }
    return pharmacies.filter(
      (p) =>
        p.stock_status &&
        (p.stock_status.status === 'ENOUGH' ||
          p.stock_status.status === 'ALT_AVAILABLE' ||
          p.stock_status.status === 'LOW')
    ).length;
  }, [isMultiMode, rankedBatchPharmacies, activeSelectedMedicines, pharmacies]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && hasTarget && (
        <motion.div
          key="pharmacy-radar-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[100] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            key="pharmacy-radar-sheet"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[580px] lg:max-w-5xl bg-[#F4F6F4] rounded-t-3xl sm:rounded-3xl border border-[#E4EAE6] max-h-[92dvh] overflow-hidden flex flex-col shadow-2xl"
          >
            <FloatingModalCloseButton
              onClick={onClose}
              ariaLabel="Close pharmacy search modal"
            />
            <div className="overflow-y-auto no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden p-5 sm:p-6 space-y-4 flex-1">
            {/* Header Row */}
            <div className="flex items-start justify-between gap-3 pr-12">
              <div className="space-y-1 min-w-0">
                <div className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#133829]">
                  {isMultiMode ? (
                    <ClipboardList className="w-4 h-4 shrink-0" />
                  ) : (
                    <Store className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {isMultiMode
                      ? language === 'bn'
                        ? 'ফার্মেসি খুঁজুন'
                        : 'Pharmacy Search'
                      : language === 'bn'
                        ? 'নিকটস্থ ফার্মেসি'
                        : 'Nearby Pharmacy'}
                  </span>
                </div>
                {isMultiMode ? (
                  <h2 className="text-[21px] sm:text-[25px] font-bold tracking-tight text-[#111815] leading-tight">
                    {language === 'bn'
                      ? `${activeSelectedMedicines.length}টি ঔষধ একসাথে খুঁজুন`
                      : `Check ${activeSelectedMedicines.length} ${
                          activeSelectedMedicines.length === 1
                            ? 'medicine'
                            : 'medicines'
                        } nearby`}
                  </h2>
                ) : (
                  <>
                    <h2 className="text-[22px] sm:text-[26px] font-bold tracking-tight text-[#111815] leading-tight">
                      {cleanBrandName}{' '}
                      {cleanStrength && (
                        <span className="text-[#133829] font-semibold tabular-nums">
                          {cleanStrength}
                        </span>
                      )}
                    </h2>
                    {cleanGeneric && (
                      <p className="text-[13px] text-[#5C6862]">
                        {cleanGeneric}
                        {medicine?.dosageForm ? ` · ${medicine.dosageForm}` : ''}
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Pre-Ping Checklist Strip (Multi-Medicine Mode) */}
            {isMultiMode && (
              <div className="bg-white rounded-2xl p-3.5 border border-[#E4EAE6] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                    {language === 'bn'
                      ? `নির্বাচিত ঔষধ (${activeSelectedMedicines.length}/${normalizedBatchMedicines.length})`
                      : `Selected medicines (${activeSelectedMedicines.length}/${normalizedBatchMedicines.length})`}
                  </span>
                  {selectedMedKeys.length < normalizedBatchMedicines.length && (
                    <button
                      type="button"
                      onClick={() =>
                        setDeselectedState({
                          signature: basketSignature,
                          keys: [],
                        })
                      }
                      className="text-[11px] font-semibold text-[#133829] hover:underline cursor-pointer"
                    >
                      {language === 'bn' ? 'সবগুলো নির্বাচন করুন' : 'Select all'}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {normalizedBatchMedicines.map((med) => {
                    const key = buildMedicineBasketKey(
                      med.brandName,
                      med.strength
                    );
                    const isChecked = selectedMedKeys.includes(key);
                    return (
                      <motion.button
                        key={key}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        aria-pressed={isChecked}
                        onClick={() => handleToggleBasketChip(key)}
                        className={cn(
                          'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors cursor-pointer select-none',
                          isChecked
                            ? 'bg-[#133829] text-white border-[#133829]'
                            : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6] hover:border-[#133829]/40'
                        )}
                      >
                        <span
                          className={cn(
                            'w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors',
                            isChecked
                              ? 'bg-white/20 text-white'
                              : 'bg-white border border-[#C8D4CE] text-transparent'
                          )}
                        >
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                        <span className="truncate max-w-[160px]">
                          {sanitizeClinicalText(med.brandName, 50)}
                        </span>
                        {med.strength && (
                          <span
                            className={cn(
                              'text-[11px] tabular-nums',
                              isChecked ? 'text-white/80' : 'text-[#64706A]'
                            )}
                          >
                            {sanitizeClinicalText(med.strength, 24)}
                          </span>
                        )}
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Location & Radius Toolbar Card */}
            <div className="bg-white rounded-2xl p-3.5 border border-[#E4EAE6] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[12px] text-[#53645C]">
                <div className="w-8 h-8 rounded-full bg-[#EAF0EC] text-[#133829] flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-semibold text-[#111815] block">
                    {language === 'bn' ? locationLabelBn : locationLabelEn}
                  </span>
                  <span className="text-[11px] text-[#64706A] tabular-nums">
                    {(() => {
                      const openCount = isMultiMode
                        ? openBatchPharmacyIds.length
                        : openSinglePharmacyIds.length;
                      return language === 'bn'
                        ? `${radiusKm} কি.মি. এর মধ্যে ${openCount}টি খোলা ফার্মেসি · ${verifiedStockCount}টিতে পাওয়া গেছে`
                        : `${openCount} open ${openCount === 1 ? 'pharmacy' : 'pharmacies'} within ${radiusKm} km · ${verifiedStockCount} with stock`;
                    })()}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Radius Switcher (0.5 km | 1 km | 2 km) */}
                <div className="inline-flex items-center rounded-xl bg-[#F4F6F4] p-1 border border-[#E4EAE6]">
                  {[0.5, 1, 2].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setRadiusKm(r);
                        setSelectedPharmacyId(null);
                        void fetchRadarPharmacies(coords.lat, coords.lng, r);
                      }}
                      className={cn(
                        'px-2.5 py-1 rounded-lg text-[11px] font-semibold tabular-nums transition-colors cursor-pointer whitespace-nowrap',
                        radiusKm === r
                          ? 'bg-[#133829] text-white'
                          : 'text-[#53645C] hover:text-[#111815]'
                      )}
                    >
                      {r} km
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void requestUserGps(true)}
                  disabled={isLocatingGps}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold hover:bg-[#dce6e0] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Navigation
                    className={cn(
                      'w-3.5 h-3.5',
                      isLocatingGps && 'animate-spin'
                    )}
                  />
                  <span>
                    {isLocatingGps
                      ? language === 'bn'
                        ? 'খোঁজা হচ্ছে...'
                        : 'Locating...'
                      : language === 'bn'
                        ? 'জিপিএস'
                        : 'GPS'}
                  </span>
                </button>
              </div>
            </div>

            {/* Split-Trip Hint Banner (Multi-Medicine Mode) */}
            <AnimatePresence>
              {isMultiMode && splitTripHint && (
                <motion.div
                  key="split-trip-hint"
                  initial={{ opacity: 0, y: -6, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -6, height: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="rounded-2xl bg-[#FBF0D1]/80 border border-[#EDD096] px-4 py-3 flex items-start gap-2.5 text-[12.5px] text-[#6E3B04] font-medium leading-snug">
                    <Route className="w-4 h-4 text-[#B46914] shrink-0 mt-0.5" />
                    <span>
                      {(() => {
                        const secDist = splitTripHint.secondaryPharmacy
                          .isUniversalDemo
                          ? 'Live Demo · Nationwide'
                          : formatDistanceLabel(
                              splitTripHint.secondaryPharmacy.distanceMeters,
                              language
                            );
                        if (language === 'bn') {
                          const secSuffix = splitTripHint.secondaryPharmacy
                            .isUniversalDemo
                            ? `, ${secDist}`
                            : secDist
                              ? `, ${secDist} দূরে`
                              : '';
                          return `${splitTripHint.primaryPharmacy.name} (${splitTripHint.primaryPharmacy.count}টি) এবং ${splitTripHint.secondaryPharmacy.name} (${splitTripHint.secondaryPharmacy.count}টি${secSuffix}) থেকে একসাথে সব ${splitTripHint.totalCovered}টি ঔষধ সংগ্রহ করতে পারবেন।`;
                        }
                        const secSuffix = splitTripHint.secondaryPharmacy
                          .isUniversalDemo
                          ? `, ${secDist}`
                          : secDist
                            ? `, ${secDist} away`
                            : '';
                        return `You can get all ${splitTripHint.totalCovered} medicines by visiting ${splitTripHint.primaryPharmacy.name} (${splitTripHint.primaryPharmacy.count}) and ${splitTripHint.secondaryPharmacy.name} (${splitTripHint.secondaryPharmacy.count}${secSuffix}).`;
                      })()}
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Interactive Map + Broadcast Action Split on Desktop */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left 5 cols: Map + Check All Nearby Pharmacies CTA */}
              <div className="lg:col-span-5 space-y-3">
                <PharmacyRadarMap
                  patientLat={coords.lat}
                  patientLng={coords.lng}
                  radiusKm={radiusKm}
                  pharmacies={mapPharmacies}
                  selectedPharmacyId={selectedPharmacyId}
                  onSelectPharmacy={setSelectedPharmacyId}
                  language={language}
                />

                {/* Primary Broadcast Check Button */}
                <button
                  type="button"
                  disabled={
                    isPingingAll ||
                    (isMultiMode
                      ? openBatchPharmacyIds.length === 0 ||
                        activeSelectedMedicines.length === 0
                      : openSinglePharmacyIds.length === 0)
                  }
                  onClick={() => {
                    if (isMultiMode) {
                      const idsToPing =
                        uncachedBatchPharmacyIds.length > 0
                          ? uncachedBatchPharmacyIds
                          : openBatchPharmacyIds;
                      void handlePingBatchPharmacies(idsToPing);
                    } else {
                      void handlePingSinglePharmacies(
                        uncachedSinglePharmacyIds.length > 0
                          ? uncachedSinglePharmacyIds
                          : openSinglePharmacyIds
                      );
                    }
                  }}
                  className={cn(
                    'w-full py-3.5 px-4 rounded-2xl text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors',
                    isPingingAll ||
                      (isMultiMode
                        ? openBatchPharmacyIds.length === 0
                        : openSinglePharmacyIds.length === 0)
                      ? 'bg-[#DCE2DF] text-[#53645C] cursor-not-allowed'
                      : 'bg-[#133829] text-white hover:bg-[#0e2a1f] cursor-pointer'
                  )}
                >
                  <RefreshCw
                    className={cn('w-4 h-4', isPingingAll && 'animate-spin')}
                  />
                  <span>
                    {isPingingAll
                      ? language === 'bn'
                        ? 'নিকটস্থ ফার্মেসিতে খোঁজ নেওয়া হচ্ছে...'
                        : 'Checking nearby pharmacies...'
                      : isMultiMode
                        ? language === 'bn'
                          ? 'কাছের সব ফার্মেসিতে খোঁজ নিন'
                          : 'Check All Nearby Pharmacies'
                        : language === 'bn'
                          ? 'সব নিকটস্থ ফার্মেসিতে স্টক যাচাই করুন'
                          : 'Check Nearby Pharmacies'}
                  </span>
                </button>

                {radarError && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    role="alert"
                    className="rounded-xl bg-[#FDE2E2] border border-[#F5B7B7] px-3.5 py-2.5 text-[12px] text-[#9B1C1C] font-semibold leading-snug flex items-start gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 text-[#C53030] shrink-0 mt-0.5" />
                    <span>{radarError}</span>
                  </motion.div>
                )}

                {statusFeedback && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl bg-white border border-[#E4EAE6] px-3.5 py-2.5 text-[12px] text-[#133829] font-medium leading-snug"
                  >
                    {statusFeedback}
                  </motion.div>
                )}
              </div>

              {/* Right 7 cols: Pharmacy Cards List */}
              <div className="lg:col-span-7 space-y-2.5 max-h-[54vh] lg:max-h-[450px] overflow-y-auto no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                {isLoadingRadar && displayedPharmacyCount === 0 ? (
                  <div className="bg-white rounded-2xl p-8 border border-[#E4EAE6] text-center text-[13px] text-[#53645C]">
                    {language === 'bn'
                      ? 'নিকটস্থ ফার্মেসি খোঁজা হচ্ছে...'
                      : 'Finding nearby pharmacies...'}
                  </div>
                ) : displayedPharmacyCount === 0 ? (
                  <div className="bg-white rounded-2xl p-8 border border-[#E4EAE6] text-center space-y-1.5">
                    <Store className="w-5 h-5 text-[#8B9791] mx-auto" />
                    <p className="text-[13.5px] font-semibold text-[#111815]">
                      {language === 'bn'
                        ? 'এই মুহূর্তে কাছে কোনো খোলা পার্টনার ফার্মেসি নেই'
                        : 'No open partner pharmacies nearby right now'}
                    </p>
                    <p className="text-[12px] text-[#64706A]">
                      {language === 'bn'
                        ? 'কিছুক্ষণ পর আবার চেষ্টা করুন বা দূরত্ব বাড়িয়ে দেখুন।'
                        : 'Please check again shortly or try a wider radius.'}
                    </p>
                  </div>
                ) : isMultiMode ? (
                  /* ==========================================================
                     MULTI-MEDICINE PRESCRIPTION BREAKDOWN CARDS
                     ========================================================== */
                  rankedBatchPharmacies.map((pharm) => {
                    const summary = summarizePharmacyBatchMatch(
                      pharm,
                      activeSelectedMedicines
                    );
                    const isPingingThis = pingingPharmacyIds.includes(pharm.id);
                    const allCovered =
                      summary.totalCount > 0 &&
                      summary.coveredCount === summary.totalCount;
                    const isPartial =
                      summary.coveredCount > 0 &&
                      summary.coveredCount < summary.totalCount;
                    const isWaiting =
                      summary.pendingCount > 0 && summary.coveredCount === 0;
                    const isAllOut =
                      summary.totalCount > 0 &&
                      summary.outCount === summary.totalCount;

                    const summaryBadge = allCovered
                      ? {
                          label:
                            language === 'bn'
                              ? `সবগুলো আছে (${summary.totalCount}/${summary.totalCount})`
                              : `All ${summary.totalCount}/${summary.totalCount} Available`,
                          cls: 'bg-[#DFF5E8] text-[#157F4B] border-[#B9E6CC]',
                          Icon: CheckCircle2,
                        }
                      : isPartial
                        ? {
                            label:
                              language === 'bn'
                                ? `${summary.coveredCount}টি আছে, ${
                                    summary.totalCount - summary.coveredCount
                                  }টি নেই`
                                : `${summary.coveredCount}/${summary.totalCount} Available`,
                            cls: 'bg-[#FBF0D1] text-[#B46914] border-[#EDD096]',
                            Icon: AlertTriangle,
                          }
                        : isWaiting
                          ? {
                              label:
                                language === 'bn'
                                  ? 'অপেক্ষা করছে...'
                                  : 'Waiting for reply...',
                              cls: 'bg-[#EAF0EC] text-[#133829] border-[#C8D4CE]',
                              Icon: Clock,
                            }
                          : isAllOut
                            ? {
                                label:
                                  language === 'bn'
                                    ? 'স্টক নেই'
                                    : 'Not Available',
                                cls: 'bg-[#FDE2E2] text-[#C53030] border-[#F5B7B7]',
                                Icon: XCircle,
                              }
                            : {
                                label:
                                  language === 'bn'
                                    ? 'যাচাই করা হয়নি'
                                    : 'Not Checked',
                                cls: 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6]',
                                Icon: Store,
                              };

                    const isShopClosed =
                      pharm.is_open === false || pharm.isOpen === false;
                    const SummaryIcon = isShopClosed
                      ? XCircle
                      : summaryBadge.Icon;
                    const canAskShop =
                      !isShopClosed && !isPingingThis && summary.unknownCount > 0;

                    return (
                      <motion.div
                        key={pharm.id}
                        layout
                        transition={{
                          duration: 0.25,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        onClick={() => setSelectedPharmacyId(pharm.id)}
                        className={cn(
                          'bg-white rounded-2xl p-4 border transition-colors cursor-pointer space-y-3',
                          selectedPharmacyId === pharm.id
                            ? 'border-[#133829]'
                            : allCovered
                              ? 'border-[#B9E6CC]'
                              : 'border-[#E4EAE6]'
                        )}
                      >
                        {/* Shop Header + Top Summary Badge */}
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h3 className="text-[15px] font-bold text-[#111815] truncate">
                                {pharm.name}
                              </h3>
                              {pharm.isUniversalDemo ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#EAF0EC] text-[#53645C] text-[11px] font-medium whitespace-nowrap">
                                  Live Demo · Nationwide
                                </span>
                              ) : (() => {
                                const distMeters =
                                  typeof pharm.distance_meters === 'number' &&
                                  Number.isFinite(pharm.distance_meters)
                                    ? pharm.distance_meters
                                    : typeof pharm.distanceKm === 'number' &&
                                        Number.isFinite(pharm.distanceKm)
                                      ? pharm.distanceKm * 1000
                                      : null;
                                const distLabel = formatDistanceLabel(
                                  distMeters,
                                  language
                                );
                                return distLabel ? (
                                  <span className="text-[12px] font-semibold text-[#133829] tabular-nums">
                                    · {distLabel}
                                  </span>
                                ) : null;
                              })()}
                            </div>
                            <p className="text-[12px] text-[#64706A] truncate">
                              {pharm.address || 'Partner Pharmacy'}
                            </p>
                          </div>

                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-semibold border shrink-0 tabular-nums',
                              isShopClosed
                                ? 'bg-[#FDE2E2] text-[#C53030] border-[#F5B7B7]'
                                : summaryBadge.cls
                            )}
                          >
                            <SummaryIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isShopClosed
                                ? language === 'bn'
                                  ? 'বর্তমানে বন্ধ'
                                  : 'Currently Closed'
                                : summaryBadge.label}
                            </span>
                          </span>
                        </div>

                        {/* Per-Medicine Compact Status List */}
                        <div className="rounded-xl bg-[#F4F6F4] border border-[#EAEFEA] divide-y divide-[#E6ECE8] px-3 py-1">
                          {activeSelectedMedicines.map((med) => {
                            const key = buildMedicineBasketKey(
                              med.brandName,
                              med.strength
                            );
                            const entry = pharm.medicineStatuses?.[key];
                            const itemStatus: BatchMedicineStatusValue =
                              entry?.status ?? 'UNKNOWN';
                            const itemBadge = getCompactItemStatusBadge(
                              itemStatus,
                              language
                            );

                            return (
                              <div
                                key={key}
                                className="py-2 flex items-center justify-between gap-2 text-[12.5px]"
                              >
                                <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                                  <span className="font-semibold text-[#111815] truncate">
                                    {sanitizeClinicalText(med.brandName, 50)}
                                  </span>
                                  {med.strength && (
                                    <span className="text-[11.5px] text-[#64706A] tabular-nums">
                                      {sanitizeClinicalText(med.strength, 24)}
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={cn(
                                    'px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 whitespace-nowrap',
                                    itemBadge.badgeClass
                                  )}
                                >
                                  {itemBadge.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        {/* Bottom Action Row: Ask This Shop & Call */}
                        <div className="flex items-center justify-between gap-2 pt-1 text-[12px]">
                          <span className="text-[11.5px] text-[#64706A]">
                            {summary.pendingCount > 0
                              ? language === 'bn'
                                ? `${summary.pendingCount}টি ঔষধের উত্তরের অপেক্ষায়...`
                                : `Waiting on ${summary.pendingCount} ${
                                    summary.pendingCount === 1
                                      ? 'item'
                                      : 'items'
                                  }...`
                              : summary.unknownCount > 0
                                ? language === 'bn'
                                  ? 'এই দোকানে সব ঔষধের স্টক জানুন'
                                  : 'Tap Ask This Shop to check stock'
                                : language === 'bn'
                                  ? 'সর্বশেষ স্টক তথ্য দেখানো হচ্ছে'
                                  : 'Latest stock reply shown'}
                          </span>

                          <div className="flex items-center gap-2 shrink-0">
                            {pharm.phone && (
                              <a
                                href={`tel:${pharm.phone}`}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F4F6F4] text-[#111815] hover:bg-[#EAF0EC] font-medium transition-colors"
                              >
                                <Phone className="w-3 h-3 text-[#133829]" />
                                <span>
                                  {language === 'bn' ? 'কল' : 'Call'}
                                </span>
                              </a>
                            )}

                            <button
                              type="button"
                              disabled={!canAskShop}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handlePingBatchPharmacies([pharm.id]);
                              }}
                              className={cn(
                                'px-3 py-1.5 rounded-xl font-semibold transition-colors whitespace-nowrap',
                                isPingingThis
                                  ? 'bg-[#DCE2DF] text-[#53645C] cursor-default'
                                  : summary.unknownCount === 0 &&
                                      summary.pendingCount === 0
                                    ? 'bg-[#EAF0EC] text-[#133829] cursor-default'
                                    : summary.unknownCount === 0
                                      ? 'bg-[#DCE2DF] text-[#53645C] cursor-default'
                                      : 'bg-[#133829] text-white hover:bg-[#0e2a1f] cursor-pointer'
                              )}
                            >
                              {isPingingThis
                                ? language === 'bn'
                                  ? 'পাঠানো হচ্ছে...'
                                  : 'Asking...'
                                : summary.unknownCount === 0 &&
                                    summary.pendingCount === 0
                                  ? language === 'bn'
                                    ? 'আপডেটকৃত'
                                    : 'Updated'
                                  : summary.unknownCount === 0
                                    ? language === 'bn'
                                      ? 'অপেক্ষায়...'
                                      : 'Waiting...'
                                    : language === 'bn'
                                      ? 'এই দোকানে জিজ্ঞাসা করুন'
                                      : 'Ask This Shop'}
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })
                ) : (
                  /* ==========================================================
                     CLASSIC SINGLE-MEDICINE PHARMACY CARDS
                     ========================================================== */
                  pharmacies.map((pharm) => {
                    const statusObj = pharm.stock_status;
                    const presentation = getStatusPresentation(
                      statusObj?.status,
                      language
                    );
                    const StatusIcon = presentation.Icon;
                    const minsAgo = statusObj?.updated_at
                      ? computeMinutesAgo(statusObj.updated_at)
                      : null;
                    const isPingingThis = pingingPharmacyIds.includes(pharm.id);
                    const isCachedHit =
                      statusObj && statusObj.status !== 'PENDING';

                    const isShopClosed =
                      pharm.is_open === false || pharm.isOpen === false;
                    const activeHold = holdsByPharmacyId[pharm.id] || null;
                    const isHoldingThis = holdingPharmacyIds.includes(pharm.id);
                    const canHold =
                      !isShopClosed &&
                      !activeHold &&
                      (statusObj?.status === 'ENOUGH' ||
                        statusObj?.status === 'LOW');
                    const sourceHint =
                      statusObj?.source === 'STOCK_BILL'
                        ? language === 'bn'
                          ? 'স্টক বিল থেকে আপডেট'
                          : 'Updated from stock bill'
                        : language === 'bn'
                          ? 'কাউন্টার থেকে আপডেট'
                          : 'Updated from counter';

                    return (
                      <div
                        key={pharm.id}
                        onClick={() => setSelectedPharmacyId(pharm.id)}
                        className={cn(
                          'bg-white rounded-2xl p-4 border transition-colors cursor-pointer space-y-3',
                          pharm.isLockedShop
                            ? 'border-[#133829] ring-1 ring-[#133829]/15'
                            : selectedPharmacyId === pharm.id
                              ? 'border-[#133829]'
                              : 'border-[#E4EAE6]'
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-[15px] font-bold text-[#111815] truncate">
                                {pharm.name}
                              </h3>
                              {pharm.isLockedShop && (
                                <span className="px-2 py-0.5 rounded-full bg-[#133829] text-white text-[10.5px] font-semibold">
                                  {language === 'bn'
                                    ? 'নির্বাচিত দোকান'
                                    : 'Counter QR'}
                                </span>
                              )}
                              {pharm.isUniversalDemo ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#EAF0EC] text-[#53645C] text-[11px] font-medium whitespace-nowrap">
                                  Live Demo · Nationwide
                                </span>
                              ) : (() => {
                                const distMeters =
                                  typeof pharm.distance_meters === 'number' &&
                                  Number.isFinite(pharm.distance_meters)
                                    ? pharm.distance_meters
                                    : typeof pharm.distanceKm === 'number' &&
                                        Number.isFinite(pharm.distanceKm)
                                      ? pharm.distanceKm * 1000
                                      : null;
                                const distLabel = formatDistanceLabel(
                                  distMeters,
                                  language
                                );
                                return distLabel ? (
                                  <span className="text-[12px] font-semibold text-[#133829] tabular-nums">
                                    · {distLabel}
                                  </span>
                                ) : null;
                              })()}
                            </div>
                            <p className="text-[12px] text-[#64706A] truncate">
                              {pharm.address || 'Partner Pharmacy'} · ID:{' '}
                              <span className="font-mono text-[11px]">
                                {pharm.partner_code}
                              </span>
                            </p>
                          </div>

                          {/* Live Stock Badge or Currently Closed Badge */}
                          {isShopClosed ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold border shrink-0 bg-[#FDE2E2] text-[#C53030] border-[#F5B7B7]">
                              <XCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {language === 'bn'
                                  ? 'বর্তমানে বন্ধ'
                                  : 'Currently Closed'}
                              </span>
                            </span>
                          ) : (
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold border shrink-0',
                                presentation.bgClass,
                                presentation.textClass,
                                presentation.borderClass
                              )}
                            >
                              <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                              <span>{presentation.label}</span>
                            </span>
                          )}
                        </div>

                        {/* Live 30-Minute Hold Ticket Confirmation */}
                        {activeHold && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={cn(
                              'rounded-2xl p-3.5 border space-y-2',
                              activeHold.status === 'CONFIRMED'
                                ? 'bg-[#DFF5E8]/70 border-[#B9E6CC]'
                                : activeHold.status === 'REJECTED_OUT'
                                  ? 'bg-[#FDE2E2]/70 border-[#F5B7B7]'
                                  : 'bg-[#F4F6F4] border-[#C8D4CE]'
                            )}
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2">
                                <span className="px-2.5 py-1 rounded-lg bg-[#133829] text-white font-mono text-[14px] font-bold tabular-nums">
                                  {activeHold.pickup_code}
                                </span>
                                <span className="text-[12.5px] font-bold text-[#111815]">
                                  {activeHold.status === 'CONFIRMED'
                                    ? language === 'bn'
                                      ? 'নিশ্চিত — ৩০ মিনিটের জন্য সংরক্ষিত'
                                      : 'Confirmed — Reserved for 30 mins'
                                    : activeHold.status === 'REJECTED_OUT'
                                      ? language === 'bn'
                                        ? 'দুঃখিত, স্টক শেষ হয়ে গেছে'
                                        : 'Unavailable — Out of stock'
                                      : activeHold.status === 'PICKED_UP'
                                        ? language === 'bn'
                                          ? 'সংগ্রহ সম্পন্ন'
                                          : 'Picked up'
                                        : language === 'bn'
                                          ? 'হোল্ড পাঠানো হয়েছে — কাউন্টারের উত্তরের অপেক্ষায়...'
                                          : 'Hold requested — waiting for counter...'}
                                </span>
                              </div>
                              <span className="text-[11px] font-semibold text-[#53645C] inline-flex items-center gap-1">
                                <ShieldCheck className="w-3.5 h-3.5 text-[#133829]" />
                                {language === 'bn' ? 'পিকআপ কোড' : 'Pickup Code'}
                              </span>
                            </div>

                            {activeHold.requires_prescription && (
                              <div className="flex items-start gap-1.5 text-[11.5px] font-semibold text-[#B46914] bg-[#FBF0D1] border border-[#EDD096] rounded-xl px-2.5 py-1.5">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>
                                  {language === 'bn'
                                    ? 'কাউন্টার থেকে নেওয়ার সময় রেজিস্টার্ড ডাক্তারের বৈধ প্রেসক্রিপশন দেখাতে হবে।'
                                    : "Valid registered doctor's prescription required at counter pickup."}
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Bottom Action Row */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFF3F0] text-[12px]">
                          <div className="text-[#64706A] tabular-nums">
                            {statusObj ? (
                              statusObj.status === 'PENDING' ? (
                                (() => {
                                  const elapsedMs = Math.max(
                                    0,
                                    nowMs -
                                      new Date(statusObj.updated_at).getTime()
                                  );
                                  const elapsedSeconds = Math.floor(
                                    elapsedMs / 1000
                                  );
                                  const isTimedOut = elapsedSeconds >= 180;
                                  const mm = Math.floor(elapsedSeconds / 60);
                                  const ss = elapsedSeconds % 60;
                                  const timerLabel = `${mm}:${String(ss).padStart(2, '0')}`;

                                  if (isTimedOut) {
                                    return pharm.phone ? (
                                      <a
                                        href={`tel:${pharm.phone}`}
                                        onClick={(e) => e.stopPropagation()}
                                        className="inline-flex items-center gap-1.5 text-[#B46914] font-bold hover:underline"
                                      >
                                        <Phone className="w-3.5 h-3.5 shrink-0" />
                                        <span>
                                          {language === 'bn'
                                            ? 'এখনও উত্তর আসেনি — সরাসরি কল করতে ট্যাপ করুন'
                                            : 'No reply yet — tap to call pharmacy directly'}
                                        </span>
                                      </a>
                                    ) : (
                                      <span className="text-[#B46914] font-semibold">
                                        {language === 'bn'
                                          ? 'এখনও উত্তর আসেনি'
                                          : 'No reply yet'}
                                      </span>
                                    );
                                  }

                                  return (
                                    <span className="inline-flex items-center gap-1.5 text-[#133829] font-medium">
                                      <Clock className="w-3.5 h-3.5 shrink-0" />
                                      <span>
                                        {language === 'bn'
                                          ? `উত্তরের অপেক্ষায় (${timerLabel})`
                                          : `Waiting for reply (${timerLabel})`}
                                      </span>
                                    </span>
                                  );
                                })()
                              ) : (
                                <span className="inline-flex items-center gap-1.5 flex-wrap">
                                  <span>
                                    {language === 'bn'
                                      ? `${minsAgo === 0 ? 'এইমাত্র' : `${minsAgo} মি. আগে`} যাচাইকৃত`
                                      : `Verified ${
                                          minsAgo === 0
                                            ? 'just now'
                                            : `${minsAgo}m ago`
                                        }`}
                                  </span>
                                  <span className="text-[#8B9791]">·</span>
                                  <span className="text-[#53645C] font-medium">
                                    {sourceHint}
                                  </span>
                                </span>
                              )
                            ) : (
                              <span>
                                {language === 'bn'
                                  ? 'এখনও স্টক জিজ্ঞাসা করা হয়নি'
                                  : 'Tap Ask Stock to check counter'}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {pharm.phone && (
                              <a
                                href={`tel:${pharm.phone}`}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F4F6F4] text-[#111815] hover:bg-[#EAF0EC] font-medium transition-colors"
                              >
                                <Phone className="w-3 h-3 text-[#133829]" />
                                <span>
                                  {language === 'bn' ? 'কল' : 'Call'}
                                </span>
                              </a>
                            )}

                            {canHold && (
                              <button
                                type="button"
                                disabled={isHoldingThis || isShopClosed}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleRequestHold(pharm);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed"
                              >
                                <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {isHoldingThis
                                    ? language === 'bn'
                                      ? 'হোল্ড হচ্ছে...'
                                      : 'Holding...'
                                    : language === 'bn'
                                      ? '৩০ মি. হোল্ড করুন'
                                      : 'Hold for 30 Mins'}
                                </span>
                              </button>
                            )}

                            {!canHold && !activeHold && (
                              <button
                                type="button"
                                disabled={
                                  isShopClosed ||
                                  isPingingThis ||
                                  Boolean(isCachedHit) ||
                                  statusObj?.status === 'PENDING'
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handlePingSinglePharmacies([pharm.id]);
                                }}
                                className={cn(
                                  'px-3 py-1.5 rounded-xl font-semibold transition-colors whitespace-nowrap',
                                  isShopClosed
                                    ? 'bg-[#DCE2DF] text-[#53645C] cursor-not-allowed'
                                    : isCachedHit
                                      ? 'bg-[#EAF0EC] text-[#133829] cursor-default'
                                      : statusObj?.status === 'PENDING'
                                        ? 'bg-[#DCE2DF] text-[#53645C] cursor-default'
                                        : 'bg-[#133829] text-white hover:bg-[#0e2a1f] cursor-pointer'
                                )}
                              >
                                {isShopClosed
                                  ? language === 'bn'
                                    ? 'বর্তমানে বন্ধ'
                                    : 'Currently Closed'
                                  : isPingingThis
                                    ? language === 'bn'
                                      ? 'পাঠানো হচ্ছে...'
                                      : 'Pinging...'
                                    : isCachedHit
                                      ? language === 'bn'
                                        ? 'আপডেটকৃত'
                                        : 'Updated'
                                      : statusObj?.status === 'PENDING'
                                        ? language === 'bn'
                                          ? 'অপেক্ষমাণ...'
                                          : 'Pending...'
                                        : language === 'bn'
                                          ? 'স্টক জানুন'
                                          : 'Ask Stock'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
