'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import {
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Store,
  X,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  ArrowLeftRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  DEFAULT_PATIENT_COORDS,
  computeMinutesAgo,
  formatDistanceLabel,
  resolveAreaNameFromCoords,
  type PharmacyStockStatusRow,
  type PharmacyStockStatusType,
  type RadarPharmacyItem,
} from '@/lib/pharmacy-radar-engine';
import {
  emitLocalStockRealtimeEvent,
  getBrowserSupabaseClient,
  subscribeLocalStockRealtimeEvents,
} from '@/lib/supabase-browser';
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
  medicine: RadarTargetMedicine | null;
  language: 'bn' | 'en';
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
        label: language === 'bn' ? 'বিকল্প ব্র্যান্ড আছে' : 'Same-generic alt available',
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
  medicine,
  language,
}: PharmacyRadarDrawerProps) {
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
  const [selectedPharmacyId, setSelectedPharmacyId] = useState<string | null>(
    null
  );
  const [isLoadingRadar, setIsLoadingRadar] = useState<boolean>(false);
  const [isPingingAll, setIsPingingAll] = useState<boolean>(false);
  const [pingingPharmacyIds, setPingingPharmacyIds] = useState<string[]>([]);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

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
      if (!medicine?.brandName) return;
      if (!silent) {
        setIsLoadingRadar(true);
      }

      try {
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

        const res = await fetch(`/api/pharmacy-radar?${params.toString()}`);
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
                ? `১ কি.মি.-এর মধ্যে কোনো খোলা ফার্মেসি না থাকায় স্বয়ংক্রিয়ভাবে ${data.effectiveRadiusKm} কি.মি. পর্যন্ত অনুসন্ধান বাড়ানো হয়েছে।`
                : `No open pharmacies within ${targetRadius} km — expanded search to ${data.effectiveRadiusKm} km.`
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
    [medicine, language]
  );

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

      // 1) Try Browser Geolocation API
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

      // 2) Fallback: Try IP Geolocation if inside Bangladesh, otherwise use active coordinates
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
          // Use IP coords if inside Bangladesh bounding box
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
    if (!isOpen || !medicine?.brandName) return;
    const timer = window.setTimeout(() => {
      setStatusFeedback(null);
      setSelectedPharmacyId(null);
      void fetchRadarPharmacies(coords.lat, coords.lng, radiusKm);
      void requestUserGps(false);
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, medicine?.brandName, medicine?.strength]);

  // Apply incoming Realtime row update to our local pharmacy list
  const applyRealtimeRowToState = useCallback(
    (row: PharmacyStockStatusRow) => {
      if (!row || !medicine?.brandName) return;
      const matchesMedicine =
        row.brand_name_snapshot.trim().toLowerCase() ===
        medicine.brandName.trim().toLowerCase();
      if (!matchesMedicine) return;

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
    [medicine]
  );

  // Live Supabase Realtime Subscription + Cross-Tab BroadcastChannel + 15s Fallback Poll + Tab Focus Re-Sync + 1s Timer Tick
  useEffect(() => {
    if (!isOpen || !medicine?.brandName) return;

    const unsubLocal = subscribeLocalStockRealtimeEvents((payload) => {
      applyRealtimeRowToState(payload.row);
    });

    const supabase = getBrowserSupabaseClient();
    const channel = supabase
      ? supabase
          .channel(`patient-radar-${medicine.brandName.toLowerCase()}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'pharmacy_stock_status',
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
    medicine?.brandName,
    coords.lat,
    coords.lng,
    radiusKm,
    applyRealtimeRowToState,
    fetchRadarPharmacies,
  ]);

  const handlePingPharmacies = async (targetIds: string[]) => {
    if (!medicine?.brandName || targetIds.length === 0) return;

    const isBroadcast = targetIds.length > 1;
    if (isBroadcast) {
      setIsPingingAll(true);
    } else {
      setPingingPharmacyIds((prev) => [...prev, ...targetIds]);
    }
    setStatusFeedback(null);

    try {
      const res = await fetch('/api/pharmacy-radar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PING_STOCK',
          pharmacyIds: targetIds,
          brandId: medicine.brandId ?? null,
          brandName: medicine.brandName,
          genericName: medicine.genericName || '',
          strength: medicine.strength || '',
          dosageForm: medicine.dosageForm || 'Tablet',
          patientLat: coords.lat,
          patientLng: coords.lng,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to ping pharmacies');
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

      const liveCount = Array.isArray(data.livePings)
        ? data.livePings.length
        : 0;
      const cacheCount = Array.isArray(data.cacheHits)
        ? data.cacheHits.length
        : 0;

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
      setStatusFeedback(
        err instanceof Error ? err.message : 'Could not ping pharmacy stock'
      );
    } finally {
      setIsPingingAll(false);
      setPingingPharmacyIds((prev) =>
        prev.filter((id) => !targetIds.includes(id))
      );
    }
  };

  // Pharmacies that do not yet have a non-pending cached response
  const uncachedPharmacyIds = useMemo(
    () =>
      pharmacies
        .filter(
          (p) => !p.stock_status || p.stock_status.status === 'PENDING'
        )
        .map((p) => p.id),
    [pharmacies]
  );

  const verifiedStockCount = useMemo(
    () =>
      pharmacies.filter(
        (p) =>
          p.stock_status &&
          (p.stock_status.status === 'ENOUGH' ||
            p.stock_status.status === 'ALT_AVAILABLE' ||
            p.stock_status.status === 'LOW')
      ).length,
    [pharmacies]
  );

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && medicine && (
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
            className="w-full max-w-[560px] lg:max-w-4xl bg-[#F4F6F4] rounded-t-3xl sm:rounded-3xl border border-[#E4EAE6] max-h-[90dvh] overflow-y-auto no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            {/* Header Row */}
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#133829]">
                  <Store className="w-4 h-4" />
                  <span>
                    {language === 'bn' ? 'নিকটস্থ ফার্মেসি' : 'Nearby Pharmacy'}
                  </span>
                </div>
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
                    {medicine.dosageForm ? ` · ${medicine.dosageForm}` : ''}
                  </p>
                )}
              </div>

              <button
                type="button"
                aria-label="Close nearby pharmacy modal"
                onClick={onClose}
                className="w-10 h-10 rounded-full bg-white border border-[#E4EAE6] text-[#111815] flex items-center justify-center hover:bg-[#EAF0EC] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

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
                    {language === 'bn'
                      ? `${radiusKm} কি.মি. এর মধ্যে ${pharmacies.length}টি খোলা ফার্মেসি · ${verifiedStockCount}টিতে স্টক নিশ্চিত`
                      : `${pharmacies.length} open pharmacies within ${radiusKm} km · ${verifiedStockCount} confirmed in stock`}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Radius Switcher (1km | 3km | 5km) */}
                <div className="inline-flex items-center rounded-xl bg-[#F4F6F4] p-1 border border-[#E4EAE6]">
                  {[1, 3, 5].map((r) => (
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

            {/* Interactive Map + Broadcast Action Split on Desktop */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left 5 cols: Map + Check Nearby Pharmacies CTA */}
              <div className="lg:col-span-5 space-y-3">
                <PharmacyRadarMap
                  patientLat={coords.lat}
                  patientLng={coords.lng}
                  radiusKm={radiusKm}
                  pharmacies={pharmacies}
                  selectedPharmacyId={selectedPharmacyId}
                  onSelectPharmacy={setSelectedPharmacyId}
                  language={language}
                />

                {/* Check Nearby Pharmacies Button */}
                <button
                  type="button"
                  disabled={isPingingAll || pharmacies.length === 0}
                  onClick={() =>
                    handlePingPharmacies(
                      uncachedPharmacyIds.length > 0
                        ? uncachedPharmacyIds
                        : pharmacies.map((p) => p.id)
                    )
                  }
                  className={cn(
                    'w-full py-3.5 px-4 rounded-2xl text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer',
                    isPingingAll
                      ? 'bg-[#DCE2DF] text-[#53645C]'
                      : 'bg-[#133829] text-white hover:bg-[#0e2a1f]'
                  )}
                >
                  <RefreshCw
                    className={cn('w-4 h-4', isPingingAll && 'animate-spin')}
                  />
                  <span>
                    {isPingingAll
                      ? language === 'bn'
                        ? 'নিকটস্থ ফার্মেসিতে জিজ্ঞাসা পাঠানো হচ্ছে...'
                        : 'Checking nearby pharmacies...'
                      : language === 'bn'
                        ? 'সব নিকটস্থ ফার্মেসিতে স্টক যাচাই করুন'
                        : 'Check Nearby Pharmacies'}
                  </span>
                </button>

                {statusFeedback && (
                  <div className="rounded-xl bg-white border border-[#E4EAE6] px-3.5 py-2.5 text-[12px] text-[#133829] font-medium leading-snug">
                    {statusFeedback}
                  </div>
                )}
              </div>

              {/* Right 7 cols: Pharmacy Cards List */}
              <div className="lg:col-span-7 space-y-2.5 max-h-[52vh] lg:max-h-[420px] overflow-y-auto no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                {isLoadingRadar && pharmacies.length === 0 ? (
                  <div className="bg-white rounded-2xl p-8 border border-[#E4EAE6] text-center text-[13px] text-[#53645C]">
                    {language === 'bn'
                      ? 'নিকটস্থ পার্টনার ফার্মেসি খোঁজা হচ্ছে...'
                      : 'Scanning nearby partner pharmacies...'}
                  </div>
                ) : (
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

                    return (
                      <div
                        key={pharm.id}
                        onClick={() => setSelectedPharmacyId(pharm.id)}
                        className={cn(
                          'bg-white rounded-2xl p-4 border transition-colors cursor-pointer space-y-3',
                          selectedPharmacyId === pharm.id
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
                              <span className="text-[12px] font-semibold text-[#133829] tabular-nums">
                                ·{' '}
                                {formatDistanceLabel(
                                  pharm.distance_meters,
                                  language
                                )}
                              </span>
                            </div>
                            <p className="text-[12px] text-[#64706A] truncate">
                              {pharm.address || 'Partner Pharmacy'} · ID:{' '}
                              <span className="font-mono text-[11px]">
                                {pharm.partner_code}
                              </span>
                            </p>
                          </div>

                          {/* Live Stock Badge */}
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
                        </div>

                        {/* Bottom Action Row: Live Timer / Verified Timestamp + Ask Stock / Call */}
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EFF3F0] text-[12px]">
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
                                          ? 'এখনও উত্তর আসেনি — সরাসরি ফার্মেসিতে যোগাযোগ করুন'
                                          : 'No reply yet — tap to call pharmacy directly'}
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
                                <span>
                                  {language === 'bn'
                                    ? `${minsAgo === 0 ? 'এইমাত্র' : `${minsAgo} মিনিট আগে`} যাচাইকৃত`
                                    : `Verified ${
                                        minsAgo === 0
                                          ? 'just now'
                                          : `${minsAgo} mins ago`
                                      }`}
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

                            <button
                              type="button"
                              disabled={
                                isPingingThis ||
                                Boolean(isCachedHit) ||
                                statusObj?.status === 'PENDING'
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                void handlePingPharmacies([pharm.id]);
                              }}
                              className={cn(
                                'px-3 py-1.5 rounded-xl font-semibold transition-colors cursor-pointer whitespace-nowrap',
                                isCachedHit
                                  ? 'bg-[#EAF0EC] text-[#133829] cursor-default'
                                  : statusObj?.status === 'PENDING'
                                    ? 'bg-[#DCE2DF] text-[#53645C] cursor-default'
                                    : 'bg-[#133829] text-white hover:bg-[#0e2a1f]'
                              )}
                            >
                              {isPingingThis
                                ? language === 'bn'
                                  ? 'পাঠানো হচ্ছে...'
                                  : 'Pinging...'
                                : isCachedHit
                                  ? language === 'bn'
                                    ? 'ক্যাশে সংরক্ষিত'
                                    : 'Cached'
                                  : statusObj?.status === 'PENDING'
                                    ? language === 'bn'
                                      ? 'অপেক্ষমাণ...'
                                      : 'Pending...'
                                    : language === 'bn'
                                      ? 'স্টক জানুন'
                                      : 'Ask Stock'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
