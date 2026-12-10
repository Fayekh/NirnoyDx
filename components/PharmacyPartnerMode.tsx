'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ClipboardList,
  Clock,
  KeyRound,
  LogOut,
  MapPin,
  Navigation,
  Power,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  DEFAULT_PATIENT_COORDS,
  computeHaversineDistanceMeters,
  computeRemainingMinutes,
  computeTtlExpiryIso,
  formatDistanceLabel,
  groupIncomingPartnerRequests,
  type PharmacyStockStatusRow,
  type PharmacyStockStatusType,
} from '@/lib/pharmacy-radar-engine';
import {
  emitLocalStockRealtimeEvent,
  getBrowserSupabaseClient,
  playPharmacyCounterChime,
  subscribeLocalStockRealtimeEvents,
} from '@/lib/supabase-browser';
import { safeLocalStorage } from '@/lib/safe-storage';
import { cn } from '@/lib/utils';

export const PARTNER_SESSION_STORAGE_KEY = 'nirnoydx_pharmacy_partner_session';

export interface PartnerSessionData {
  pharmacyId: string;
  partnerCode: string;
  secretPin: string;
  shopName: string;
  address?: string | null;
  phone?: string | null;
  lat: number;
  lng: number;
  isOpen: boolean;
  isClaimed?: boolean;
}

export interface PharmacyPartnerModeProps {
  language: 'bn' | 'en';
  onClosePartnerMode?: () => void;
}

const RESPONSE_BUTTONS: {
  status: Exclude<PharmacyStockStatusType, 'PENDING'>;
  labelBn: string;
  labelEn: string;
  ttlBn: string;
  ttlEn: string;
  btnClass: string;
  activeBadgeClass: string;
}[] = [
  {
    status: 'ENOUGH',
    labelBn: '🟢 পর্যাপ্ত আছে',
    labelEn: '🟢 In Stock',
    ttlBn: '৬ ঘণ্টা লক',
    ttlEn: '6h lock',
    btnClass:
      'bg-[#DFF5E8] hover:bg-[#ccecd9] text-[#157F4B] border-[#B9E6CC]',
    activeBadgeClass: 'bg-[#DFF5E8] text-[#157F4B] border-[#B9E6CC]',
  },
  {
    status: 'LOW',
    labelBn: '🟡 অল্প আছে',
    labelEn: '🟡 Low Stock',
    ttlBn: '২৫ মিনিট লক',
    ttlEn: '25m lock',
    btnClass:
      'bg-[#FBF0D1] hover:bg-[#f5e4b5] text-[#B46914] border-[#EDD096]',
    activeBadgeClass: 'bg-[#FBF0D1] text-[#B46914] border-[#EDD096]',
  },
  {
    status: 'OUT',
    labelBn: '🔴 নেই',
    labelEn: '🔴 Out of Stock',
    ttlBn: '৮ ঘণ্টা লক',
    ttlEn: '8h lock',
    btnClass:
      'bg-[#FDE2E2] hover:bg-[#f9cece] text-[#C53030] border-[#F5B7B7]',
    activeBadgeClass: 'bg-[#FDE2E2] text-[#C53030] border-[#F5B7B7]',
  },
  {
    status: 'ALT_AVAILABLE',
    labelBn: '🔄 বিকল্প আছে',
    labelEn: '🔄 Alt Available',
    ttlBn: '৬ ঘণ্টা লক',
    ttlEn: '6h lock',
    btnClass:
      'bg-[#E0F2FE] hover:bg-[#bae6fd] text-[#0369A1] border-[#BAE6FD]',
    activeBadgeClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
  },
];

export function PharmacyPartnerMode({
  language,
}: PharmacyPartnerModeProps) {
  const [session, setSession] = useState<PartnerSessionData | null>(null);
  const [hasHydrated, setHasHydrated] = useState(false);

  // Login Form State
  const [partnerCodeInput, setPartnerCodeInput] = useState('');
  const [secretPinInput, setSecretPinInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Counter Queue State
  const [allRows, setAllRows] = useState<PharmacyStockStatusRow[]>([]);
  const [isLoadingQueue, setIsLoadingQueue] = useState(false);
  const [isLockingGps, setIsLockingGps] = useState(false);
  const [isTogglingOpen, setIsTogglingOpen] = useState(false);
  const [counterNotice, setCounterNotice] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const seenPendingIdsRef = useRef<Set<string>>(new Set());
  const [batchDraftStatuses, setBatchDraftStatuses] = useState<
    Record<string, Record<string, Exclude<PharmacyStockStatusType, 'PENDING'>>>
  >({});
  const [submittingBatchIds, setSubmittingBatchIds] = useState<string[]>([]);

  // Hydrate saved Partner session from safeLocalStorage (`nirnoydx_pharmacy_partner_session`)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = safeLocalStorage.getItem(PARTNER_SESSION_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as PartnerSessionData;
          if (parsed?.pharmacyId && parsed?.partnerCode && parsed?.secretPin) {
            setSession(parsed);
          }
        }
      } catch {
        // Ignore storage read errors
      } finally {
        setHasHydrated(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Tick every 15s so live countdown timers (`expires_at`) stay accurate
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTick(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const persistPartnerSession = (next: PartnerSessionData | null) => {
    setSession(next);
    if (next) {
      safeLocalStorage.setItem(
        PARTNER_SESSION_STORAGE_KEY,
        JSON.stringify(next)
      );
    } else {
      safeLocalStorage.removeItem(PARTNER_SESSION_STORAGE_KEY);
    }
  };

  const triggerIncomingAlert = useCallback(
    (row: PharmacyStockStatusRow, currentPharm: PartnerSessionData) => {
      playPharmacyCounterChime();

      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        const distMeters = computeHaversineDistanceMeters(
          currentPharm.lat,
          currentPharm.lng,
          row.patient_lat ?? DEFAULT_PATIENT_COORDS.lat,
          row.patient_lng ?? DEFAULT_PATIENT_COORDS.lng
        );
        const distText = formatDistanceLabel(distMeters, language);
        try {
          new Notification(
            `NirnoyDx Stock Request: ${row.brand_name_snapshot} ${row.strength_snapshot}`,
            {
              body: `Patient ${distText} away is checking availability.`,
            }
          );
        } catch {
          // Ignore Notification errors on unsupported platforms
        }
      }
    },
    [language]
  );

  const fetchPartnerQueue = useCallback(
    async (pharmacyId: string, silent = false) => {
      if (!silent) {
        setIsLoadingQueue(true);
      }
      try {
        const res = await fetch(
          `/api/pharmacy-radar?pharmacyId=${encodeURIComponent(pharmacyId)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.rows)) {
          const rows = data.rows as PharmacyStockStatusRow[];
          setAllRows((prev) => {
            // Check if any brand-new PENDING request arrived that wasn't seen yet
            for (const r of rows) {
              if (
                r.status === 'PENDING' &&
                !seenPendingIdsRef.current.has(r.id)
              ) {
                seenPendingIdsRef.current.add(r.id);
                if (prev.length > 0 && session) {
                  triggerIncomingAlert(r, session);
                }
              }
            }
            return rows;
          });
        }
      } catch {
        // Keep existing queue on transient network error
      } finally {
        if (!silent) {
          setIsLoadingQueue(false);
        }
      }
    },
    [session, triggerIncomingAlert]
  );

  // Initial fetch & Realtime subscription when Partner is logged in
  useEffect(() => {
    if (!session?.pharmacyId) return;

    const initTimer = window.setTimeout(() => {
      void fetchPartnerQueue(session.pharmacyId);
    }, 0);

    const handleRealtimeRow = (row: PharmacyStockStatusRow) => {
      if (!row || row.pharmacy_id !== session.pharmacyId) return;

      const isNewPending =
        row.status === 'PENDING' && !seenPendingIdsRef.current.has(row.id);
      if (isNewPending) {
        seenPendingIdsRef.current.add(row.id);
        triggerIncomingAlert(row, session);
      }

      setAllRows((prev) => {
        const filtered = prev.filter((item) => item.id !== row.id);
        return [row, ...filtered];
      });
    };

    const unsubLocal = subscribeLocalStockRealtimeEvents((payload) => {
      handleRealtimeRow(payload.row);
    });

    const supabase = getBrowserSupabaseClient();
    const channel = supabase
      ? supabase
          .channel(`partner-counter-${session.pharmacyId}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'pharmacy_stock_status',
              filter: `pharmacy_id=eq.${session.pharmacyId}`,
            },
            (payload) => {
              const newRow = payload.new as PharmacyStockStatusRow | undefined;
              if (newRow && newRow.id) {
                handleRealtimeRow(newRow);
              }
            }
          )
          .subscribe()
      : null;

    const pollTimer = window.setInterval(() => {
      void fetchPartnerQueue(session.pharmacyId, true);
    }, 3500);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void fetchPartnerQueue(session.pharmacyId, true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearTimeout(initTimer);
      unsubLocal();
      window.clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [
    session?.pharmacyId,
    session,
    fetchPartnerQueue,
    triggerIncomingAlert,
  ]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = partnerCodeInput.trim().toUpperCase();
    const cleanPin = secretPinInput.trim();
    if (!cleanCode || !cleanPin) {
      setLoginError(
        language === 'bn'
          ? 'পার্টনার আইডি এবং ৬-ডিজিট পিন দিন।'
          : 'Please enter your pre-issued Partner ID and 6-Digit PIN.'
      );
      return;
    }

    setIsLoggingIn(true);
    setLoginError(null);

    try {
      const res = await fetch('/api/pharmacy-radar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PARTNER_LOGIN',
          partnerCode: cleanCode,
          secretPin: cleanPin,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.pharmacy) {
        throw new Error(
          data.error ||
            (language === 'bn'
              ? 'ভুল পার্টনার আইডি বা পিন'
              : 'Invalid Partner ID or 6-Digit PIN')
        );
      }

      const pharm = data.pharmacy;
      const nextSession: PartnerSessionData = {
        pharmacyId: pharm.id,
        partnerCode: pharm.partner_code,
        secretPin: cleanPin,
        shopName: pharm.name,
        address: pharm.address,
        phone: pharm.phone,
        lat: Number(pharm.lat ?? DEFAULT_PATIENT_COORDS.lat),
        lng: Number(pharm.lng ?? DEFAULT_PATIENT_COORDS.lng),
        isOpen: Boolean(pharm.is_open),
        isClaimed: Boolean(pharm.is_claimed),
      };

      persistPartnerSession(nextSession);
      setCounterNotice(
        language === 'bn'
          ? `${pharm.name} কাউন্টার সেশন সক্রিয় হয়েছে।`
          : `Logged in to ${pharm.name} counter.`
      );
    } catch (err: unknown) {
      setLoginError(
        err instanceof Error ? err.message : 'Partner login failed'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLockCounterGps = () => {
    if (!session) return;
    setIsLockingGps(true);
    setCounterNotice(null);

    const updateServerCoords = async (lat: number, lng: number) => {
      try {
        const res = await fetch('/api/pharmacy-radar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'PARTNER_LOGIN',
            partnerCode: session.partnerCode,
            secretPin: session.secretPin,
            lat,
            lng,
          }),
        });
        const data = await res.json();
        if (res.ok && data.pharmacy) {
          const updated: PartnerSessionData = {
            ...session,
            lat: Number(data.pharmacy.lat),
            lng: Number(data.pharmacy.lng),
            isClaimed: true,
          };
          persistPartnerSession(updated);
          setCounterNotice(
            language === 'bn'
              ? `দোকানের জিপিএস লোকেশন লক করা হয়েছে (${updated.lat.toFixed(4)}, ${updated.lng.toFixed(4)})`
              : `Counter GPS location locked (${updated.lat.toFixed(4)}, ${updated.lng.toFixed(4)})`
          );
        }
      } catch {
        setCounterNotice(
          language === 'bn'
            ? 'জিপিএস আপডেট করা যায়নি'
            : 'Could not update shop GPS location'
        );
      } finally {
        setIsLockingGps(false);
      }
    };

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void updateServerCoords(
            Number(pos.coords.latitude.toFixed(6)),
            Number(pos.coords.longitude.toFixed(6))
          );
        },
        () => {
          void updateServerCoords(session.lat, session.lng);
        },
        { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 }
      );
    } else {
      void updateServerCoords(session.lat, session.lng);
    }
  };

  const handleToggleShopOpen = async () => {
    if (!session || isTogglingOpen) return;
    const nextOpen = !session.isOpen;
    setIsTogglingOpen(true);

    // Optimistic update
    persistPartnerSession({ ...session, isOpen: nextOpen });

    try {
      const res = await fetch('/api/pharmacy-radar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PARTNER_TOGGLE_OPEN',
          pharmacyId: session.pharmacyId,
          partnerCode: session.partnerCode,
          secretPin: session.secretPin,
          isOpen: nextOpen,
        }),
      });
      const data = await res.json();
      if (res.ok && data.pharmacy) {
        persistPartnerSession({
          ...session,
          isOpen: Boolean(data.pharmacy.is_open),
        });
      }
    } catch {
      // Revert on failure
      persistPartnerSession(session);
    } finally {
      setIsTogglingOpen(false);
    }
  };

  // 1-Tap Pharmacist Response Execution (Optimistic + Server + Realtime Broadcast)
  const handlePharmacistRespond = async (
    row: PharmacyStockStatusRow,
    newStatus: Exclude<PharmacyStockStatusType, 'PENDING'>
  ) => {
    if (!session) return;

    const expiryIso = computeTtlExpiryIso(newStatus);
    const optimisticRow: PharmacyStockStatusRow = {
      ...row,
      status: newStatus,
      updated_at: new Date().toISOString(),
      expires_at: expiryIso,
    };

    // 1. Optimistically move card from Incoming Requests to Active Cached Responses
    setAllRows((prev) =>
      prev.map((item) => (item.id === row.id ? optimisticRow : item))
    );
    emitLocalStockRealtimeEvent({
      type: 'STATUS_UPDATED',
      row: optimisticRow,
    });

    // 2. Persist via `POST /api/pharmacy-radar` (`action: "PARTNER_RESPOND"`)
    try {
      const res = await fetch('/api/pharmacy-radar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PARTNER_RESPOND',
          requestId: row.id,
          newStatus,
          partnerCode: session.partnerCode,
          secretPin: session.secretPin,
          brandId: row.brand_id,
          brandName: row.brand_name_snapshot,
          genericName: row.generic_name_snapshot,
          strength: row.strength_snapshot,
          dosageForm: row.dosage_form_snapshot,
        }),
      });
      const data = await res.json();
      if (res.ok && data.stockStatus) {
        const confirmed = data.stockStatus as PharmacyStockStatusRow;
        setAllRows((prev) =>
          prev.map((item) => (item.id === row.id ? confirmed : item))
        );
        emitLocalStockRealtimeEvent({
          type: 'STATUS_UPDATED',
          row: confirmed,
        });
      }
    } catch {
      // Keep optimistic state if offline
    }
  };

  // Batch Pharmacist Response Execution (1-Tap All Available or Custom Per-Medicine Reply)
  const handlePharmacistRespondBatch = async (
    batchId: string,
    rows: PharmacyStockStatusRow[],
    statusById: Record<string, Exclude<PharmacyStockStatusType, 'PENDING'>>
  ) => {
    if (!session) return;

    const targetRows = rows.filter((r) => Boolean(statusById[r.id]));
    if (targetRows.length === 0) return;

    setSubmittingBatchIds((prev) =>
      prev.includes(batchId) ? prev : [...prev, batchId]
    );

    const nowIso = new Date().toISOString();
    const optimisticById = new Map<string, PharmacyStockStatusRow>();
    for (const row of targetRows) {
      const nextStatus = statusById[row.id];
      const optimisticRow: PharmacyStockStatusRow = {
        ...row,
        status: nextStatus,
        updated_at: nowIso,
        expires_at: computeTtlExpiryIso(nextStatus),
      };
      optimisticById.set(row.id, optimisticRow);
      emitLocalStockRealtimeEvent({
        type: 'STATUS_UPDATED',
        row: optimisticRow,
      });
    }

    // 1. Optimistically update local counter queue
    setAllRows((prev) =>
      prev.map((item) => optimisticById.get(item.id) ?? item)
    );

    // 2. Persist via `POST /api/pharmacy-radar` (`action: "PARTNER_RESPOND_BATCH"`)
    try {
      const res = await fetch('/api/pharmacy-radar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PARTNER_RESPOND_BATCH',
          partnerCode: session.partnerCode,
          secretPin: session.secretPin,
          responses: targetRows.map((r) => ({
            requestId: r.id,
            newStatus: statusById[r.id],
          })),
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.rows)) {
        const confirmedRows = data.rows as PharmacyStockStatusRow[];
        const confirmedById = new Map<string, PharmacyStockStatusRow>();
        for (const cr of confirmedRows) {
          confirmedById.set(cr.id, cr);
          emitLocalStockRealtimeEvent({
            type: 'STATUS_UPDATED',
            row: cr,
          });
        }
        setAllRows((prev) =>
          prev.map((item) => confirmedById.get(item.id) ?? item)
        );
      }
    } catch {
      // Keep optimistic state if offline
    } finally {
      setBatchDraftStatuses((prev) => {
        const existing = prev[batchId];
        if (!existing) return prev;
        const remaining: Record<
          string,
          Exclude<PharmacyStockStatusType, 'PENDING'>
        > = {};
        for (const [reqId, st] of Object.entries(existing)) {
          if (!optimisticById.has(reqId)) {
            remaining[reqId] = st;
          }
        }
        const next = { ...prev };
        if (Object.keys(remaining).length === 0) {
          delete next[batchId];
        } else {
          next[batchId] = remaining;
        }
        return next;
      });
      setSubmittingBatchIds((prev) => prev.filter((id) => id !== batchId));
    }
  };

  const handleToggleBatchRowDraft = (
    batchId: string,
    requestId: string,
    nextStatus: Exclude<PharmacyStockStatusType, 'PENDING'>
  ) => {
    setBatchDraftStatuses((prev) => ({
      ...prev,
      [batchId]: {
        ...(prev[batchId] || {}),
        [requestId]: nextStatus,
      },
    }));
  };

  const incomingRequests = useMemo(
    () =>
      allRows.filter(
        (r) =>
          r.status === 'PENDING' && new Date(r.expires_at).getTime() > nowTick
      ),
    [allRows, nowTick]
  );

  const groupedIncomingRequests = useMemo(
    () => groupIncomingPartnerRequests(incomingRequests),
    [incomingRequests]
  );

  const cachedResponses = useMemo(
    () =>
      allRows.filter(
        (r) =>
          r.status !== 'PENDING' && new Date(r.expires_at).getTime() > nowTick
      ),
    [allRows, nowTick]
  );

  if (!hasHydrated) return null;

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E4EAE6] shadow-2xs space-y-5">
      {/* Top Partner Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFF3F0] pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#133829]">
            <Store className="w-4 h-4" />
            <span>
              {language === 'bn'
                ? 'ফার্মেসি পার্টনার · কাউন্টার কিউ'
                : 'Pharmacy Partner · Counter Queue'}
            </span>
          </div>
          <h2 className="text-[22px] sm:text-[26px] font-bold tracking-tight text-[#111815]">
            {session
              ? session.shopName
              : language === 'bn'
                ? 'ফার্মেসি কাউন্টার লগইন'
                : 'Partner Counter Login'}
          </h2>
          <p className="text-[13px] text-[#5C6862]">
            {session
              ? `${session.partnerCode} · ${session.address || 'Verified Partner Counter'}`
              : language === 'bn'
                ? 'NirnoyDx থেকে প্রদত্ত পার্টনার আইডি ও ৬-ডিজিট পিন দিয়ে লগইন করুন।'
                : 'Sign in with your pre-issued NirnoyDx Partner ID and 6-Digit PIN'}
          </p>
        </div>

        {session && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                persistPartnerSession(null);
                setCounterNotice(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F4F6F4] text-[#53645C] hover:text-[#C53030] hover:bg-[#FDE2E2]/50 text-[12px] font-semibold transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'লগআউট' : 'Sign out'}</span>
            </button>
          </div>
        )}
      </div>

      {/* ====================================================================
          STATE A: NOT LOGGED IN -> PARTNER ID + PIN FORM
         ==================================================================== */}
      {!session ? (
        <form onSubmit={handleLoginSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1.5">
                {language === 'bn' ? 'পার্টনার আইডি' : 'Partner ID'}
              </label>
              <input
                type="text"
                required
                value={partnerCodeInput}
                onChange={(e) => setPartnerCodeInput(e.target.value)}
                placeholder="e.g. NDX-1001"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[14px] font-mono text-[#111815] focus:outline-none focus:border-[#133829]"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1.5">
                {language === 'bn' ? 'পিন' : 'PIN'}
              </label>
              <input
                type="password"
                required
                maxLength={12}
                value={secretPinInput}
                onChange={(e) => setSecretPinInput(e.target.value)}
                placeholder="••••••"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[14px] font-mono text-[#111815] focus:outline-none focus:border-[#133829]"
              />
            </div>
          </div>

          {loginError && (
            <div
              role="alert"
              className="rounded-xl bg-[#FDE2E2] text-[#C53030] px-3.5 py-2.5 text-[12px] font-semibold"
            >
              {loginError}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoggingIn}
            className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-[#133829] text-white text-[14px] font-semibold hover:bg-[#0e2a1f] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            <span>
              {isLoggingIn
                ? language === 'bn'
                  ? 'যাচাই করা হচ্ছে...'
                  : 'Verifying Partner ID...'
                : language === 'bn'
                  ? 'ফার্মেসি কাউন্টার চালু করুন'
                  : 'Verify & Open Counter Queue'}
            </span>
          </button>
        </form>
      ) : (
        /* ====================================================================
           STATE B: LOGGED IN -> GPS LOCK + OPEN/CLOSED + LIVE REALTIME QUEUE
           ==================================================================== */
        <div className="space-y-5">
          {/* Counter Controls Strip: Prominent Shop Open Toggle + Counter GPS Lock + Alerts */}
          <div className="bg-[#F4F6F4] rounded-2xl p-4 border border-[#E4EAE6] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 w-full sm:w-auto">
              {/* Prominent Eye-Catching Shop Open / Closed Toggle */}
              <button
                type="button"
                disabled={isTogglingOpen}
                onClick={handleToggleShopOpen}
                className={cn(
                  'relative overflow-hidden w-full sm:w-auto rounded-2xl transition-all duration-150 cursor-pointer active:scale-[0.99] disabled:opacity-70 group',
                  session.isOpen
                    ? 'p-[2px] bg-[#0F5C36] shadow-[0_8px_22px_rgba(21,127,75,0.26)]'
                    : 'p-0 bg-[#C53030] hover:bg-[#A62626] border border-[#9B2222] shadow-[0_8px_22px_rgba(197,48,48,0.24)]'
                )}
              >
                {session.isOpen && (
                  <span aria-hidden="true" className="shop-open-border-ring" />
                )}
                <span
                  className={cn(
                    'relative z-10 w-full inline-flex items-center justify-between sm:justify-start gap-3.5 px-5 sm:px-6 py-3.5 min-h-[54px] text-[15px] sm:text-[16px] font-bold text-white transition-colors duration-150',
                    session.isOpen
                      ? 'rounded-[14px] bg-[#157F4B] group-hover:bg-[#11683D]'
                      : 'rounded-2xl bg-transparent'
                  )}
                >
                  <span className="inline-flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/18 shrink-0">
                      <Power className="w-5 h-5 stroke-[2.4]" />
                    </span>
                    <span className="text-left leading-tight">
                      <span className="block">
                        {session.isOpen
                          ? language === 'bn'
                            ? 'দোকান খোলা'
                            : 'Shop Open'
                          : language === 'bn'
                            ? 'দোকান বন্ধ'
                            : 'Shop Closed'}
                      </span>
                      <span className="block text-[11px] font-medium text-white/85">
                        {session.isOpen
                          ? language === 'bn'
                            ? 'রোগীদের রিকোয়েস্ট চালু আছে'
                            : 'Receiving patient requests'
                          : language === 'bn'
                            ? 'চালু করতে ট্যাপ করুন'
                            : 'Tap to open your counter'}
                      </span>
                    </span>
                  </span>
                  <span
                    className={cn(
                      'px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider shrink-0',
                      session.isOpen
                        ? 'bg-white text-[#157F4B]'
                        : 'bg-white/20 text-white border border-white/30'
                    )}
                  >
                    {session.isOpen
                      ? language === 'bn'
                        ? 'চালু'
                        : 'ON'
                      : language === 'bn'
                        ? 'বন্ধ'
                        : 'OFF'}
                  </span>
                </span>
              </button>

              {/* 1-Tap Counter GPS Lock */}
              <button
                type="button"
                disabled={isLockingGps}
                onClick={handleLockCounterGps}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E4EAE6] text-[#133829] hover:bg-[#EAF0EC] text-[12px] font-semibold transition-colors cursor-pointer"
              >
                <Navigation
                  className={cn('w-3.5 h-3.5', isLockingGps && 'animate-spin')}
                />
                <span>
                  {language === 'bn'
                    ? 'কাউন্টার জিপিএস সেট করুন'
                    : 'Set / Update Shop GPS Location'}
                </span>
              </button>

              {/* Browser Notification Permission Button */}
              {typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission === 'default' && (
                  <button
                    type="button"
                    onClick={() => {
                      void Notification.requestPermission();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E4EAE6] text-[#53645C] hover:text-[#111815] text-[12px] font-medium transition-colors cursor-pointer"
                  >
                    <Bell className="w-3.5 h-3.5 text-[#133829]" />
                    <span>
                      {language === 'bn' ? 'নোটিফিকেশন চালু করুন' : 'Enable Alerts'}
                    </span>
                  </button>
                )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void fetchPartnerQueue(session.pharmacyId)}
                className="p-2 rounded-xl bg-white border border-[#E4EAE6] text-[#133829] hover:bg-[#EAF0EC] transition-colors cursor-pointer"
                title="Refresh Queue"
              >
                <RefreshCw
                  className={cn('w-4 h-4', isLoadingQueue && 'animate-spin')}
                />
              </button>
            </div>
          </div>

          {counterNotice && (
            <div className="rounded-xl bg-[#EAF0EC] text-[#133829] px-3.5 py-2.5 text-[12px] font-semibold flex items-center justify-between">
              <span>{counterNotice}</span>
              <span className="font-mono text-[11px] tabular-nums">
                GPS: {session.lat.toFixed(4)}, {session.lng.toFixed(4)}
              </span>
            </div>
          )}

          {/* Two-Column Counter Queue on Desktop: Incoming Requests (Left) | Cached Anti-Spam Locks (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT 7 COLS: ACTIVE INCOMING REQUESTS (status === 'PENDING') */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-[13px] font-bold text-[#111815] flex items-center gap-2">
                  <Radio className="w-4 h-4 text-[#133829]" />
                  <span>
                    {language === 'bn'
                      ? `সক্রিয় রিকোয়েস্ট (${groupedIncomingRequests.length})`
                      : `Active Requests (${groupedIncomingRequests.length})`}
                  </span>
                </h3>
              </div>

              <AnimatePresence mode="popLayout">
                {groupedIncomingRequests.length === 0 ? (
                  <motion.div
                    key="empty-incoming"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="bg-[#F4F6F4] rounded-2xl p-6 border border-[#E4EAE6] text-center"
                  >
                    <p className="text-[14px] font-semibold text-[#111815]">
                      {language === 'bn'
                        ? 'এই মুহূর্তে কোনো অপেক্ষমাণ রিকোয়েস্ট নেই'
                        : 'No pending stock requests right now'}
                    </p>
                  </motion.div>
                ) : (
                  groupedIncomingRequests.map((group) => {
                    if (group.kind === 'BATCH') {
                      const patientDist = computeHaversineDistanceMeters(
                        session.lat,
                        session.lng,
                        group.patientLat ?? DEFAULT_PATIENT_COORDS.lat,
                        group.patientLng ?? DEFAULT_PATIENT_COORDS.lng
                      );
                      const remMins = computeRemainingMinutes(
                        group.earliestExpiresAt,
                        nowTick
                      );
                      const draftMap = batchDraftStatuses[group.batchId] || {};
                      const pickedCount = group.rows.filter((r) =>
                        Boolean(draftMap[r.id])
                      ).length;
                      const isSubmittingBatch = submittingBatchIds.includes(
                        group.batchId
                      );

                      const handleAllAvailableClick = () => {
                        const allEnough: Record<
                          string,
                          Exclude<PharmacyStockStatusType, 'PENDING'>
                        > = {};
                        for (const r of group.rows) {
                          allEnough[r.id] = 'ENOUGH';
                        }
                        void handlePharmacistRespondBatch(
                          group.batchId,
                          group.rows,
                          allEnough
                        );
                      };

                      return (
                        <motion.div
                          key={`batch-${group.batchId}`}
                          layout
                          initial={{ opacity: 0, y: 12, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.96 }}
                          transition={{ duration: 0.2 }}
                          className="bg-[#F4F6F4] rounded-2xl p-4 border-2 border-[#133829]/35 space-y-3.5"
                        >
                          {/* Bundled Prescription Header */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#133829]">
                                <ClipboardList className="w-3.5 h-3.5" />
                                <span>
                                  {language === 'bn'
                                    ? `প্রেসক্রিপশন রিকোয়েস্ট · ${group.rows.length}টি ঔষধ`
                                    : `Prescription Request · ${group.rows.length} medicines`}
                                </span>
                              </div>
                              <p className="text-[12px] text-[#5C6862]">
                                {language === 'bn'
                                  ? 'রোগী একসাথে সবগুলো ঔষধ খুঁজছেন'
                                  : 'Patient is checking all medicines together'}
                              </p>
                            </div>

                            <div className="text-right shrink-0 space-y-1">
                              <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#133829] tabular-nums">
                                <MapPin className="w-3.5 h-3.5" />
                                {formatDistanceLabel(patientDist, language)}{' '}
                                {language === 'bn' ? 'দূরে' : 'away'}
                              </span>
                              <div className="text-[11px] text-[#B46914] font-medium flex items-center justify-end gap-1 tabular-nums">
                                <Clock className="w-3 h-3" />
                                <span>
                                  {remMins}{' '}
                                  {language === 'bn' ? 'মি. বাকি' : 'm left'}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* 1-Tap Quick-Action: All Available */}
                          <button
                            type="button"
                            disabled={isSubmittingBatch}
                            onClick={handleAllAvailableClick}
                            className="w-full py-2.5 px-4 rounded-xl bg-[#DFF5E8] hover:bg-[#ccecd9] text-[#157F4B] border border-[#B9E6CC] text-[13px] font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>
                              {language === 'bn'
                                ? '🟢 সবগুলো পর্যাপ্ত আছে'
                                : '🟢 All Available'}
                            </span>
                          </button>

                          {/* Per-Medicine Compact 4-State Toggle Rows */}
                          <div className="space-y-2">
                            {group.rows.map((medRow) => {
                              const pickedStatus = draftMap[medRow.id];
                              return (
                                <div
                                  key={medRow.id}
                                  className="bg-white rounded-xl p-3 border border-[#E4EAE6] space-y-2"
                                >
                                  <div className="flex items-baseline justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-[14px] font-bold text-[#111815]">
                                        {medRow.brand_name_snapshot}
                                      </span>
                                      {medRow.strength_snapshot && (
                                        <span className="px-2 py-0.5 rounded-full bg-[#F4F6F4] text-[#133829] text-[11px] font-semibold border border-[#E4EAE6] tabular-nums">
                                          {medRow.strength_snapshot}
                                        </span>
                                      )}
                                    </div>
                                    {medRow.generic_name_snapshot && (
                                      <span className="text-[11px] text-[#64706A]">
                                        {medRow.generic_name_snapshot}
                                      </span>
                                    )}
                                  </div>

                                  <div className="grid grid-cols-4 gap-1.5">
                                    {RESPONSE_BUTTONS.map((btn) => {
                                      const isSelected =
                                        pickedStatus === btn.status;
                                      const shortLabel =
                                        btn.status === 'ENOUGH'
                                          ? language === 'bn'
                                            ? '🟢 পর্যাপ্ত'
                                            : '🟢 Stock'
                                          : btn.status === 'LOW'
                                            ? language === 'bn'
                                              ? '🟡 অল্প'
                                              : '🟡 Low'
                                            : btn.status === 'OUT'
                                              ? language === 'bn'
                                                ? '🔴 নেই'
                                                : '🔴 Out'
                                              : language === 'bn'
                                                ? '🔄 বিকল্প'
                                                : '🔄 Alt';
                                      return (
                                        <button
                                          key={btn.status}
                                          type="button"
                                          disabled={isSubmittingBatch}
                                          onClick={() =>
                                            handleToggleBatchRowDraft(
                                              group.batchId,
                                              medRow.id,
                                              btn.status
                                            )
                                          }
                                          aria-pressed={isSelected}
                                          className={cn(
                                            'py-1.5 px-1.5 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap',
                                            isSelected
                                              ? 'bg-[#133829] text-white border-[#133829] shadow-2xs'
                                              : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6] hover:bg-[#EAF0EC] hover:text-[#111815]'
                                          )}
                                        >
                                          {shortLabel}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Send Reply Footer */}
                          <div className="flex items-center justify-between gap-3 pt-1">
                            <span className="text-[11px] font-medium text-[#5C6862] tabular-nums">
                              {language === 'bn'
                                ? `${pickedCount}/${group.rows.length}টি বাছাই করা হয়েছে`
                                : `${pickedCount}/${group.rows.length} selected`}
                            </span>
                            <button
                              type="button"
                              disabled={pickedCount === 0 || isSubmittingBatch}
                              onClick={() =>
                                void handlePharmacistRespondBatch(
                                  group.batchId,
                                  group.rows,
                                  draftMap
                                )
                              }
                              className={cn(
                                'px-4 py-2 rounded-xl text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors',
                                pickedCount > 0 && !isSubmittingBatch
                                  ? 'bg-[#133829] text-white hover:bg-[#0e2a1f] cursor-pointer'
                                  : 'bg-[#DCE2DF] text-[#53645C] cursor-not-allowed'
                              )}
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>
                                {language === 'bn'
                                  ? 'উত্তর পাঠান'
                                  : 'Send Reply'}
                              </span>
                            </button>
                          </div>
                        </motion.div>
                      );
                    }

                    const req = group.row;
                    const patientDist = computeHaversineDistanceMeters(
                      session.lat,
                      session.lng,
                      req.patient_lat ?? DEFAULT_PATIENT_COORDS.lat,
                      req.patient_lng ?? DEFAULT_PATIENT_COORDS.lng
                    );
                    const remMins = computeRemainingMinutes(
                      req.expires_at,
                      nowTick
                    );

                    return (
                      <motion.div
                        key={req.id}
                        layout
                        initial={{ opacity: 0, y: 12, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        className="bg-[#F4F6F4] rounded-2xl p-4 border border-[#133829]/30 space-y-3.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-[17px] font-bold text-[#111815]">
                                {req.brand_name_snapshot}
                              </h4>
                              {req.strength_snapshot && (
                                <span className="px-2.5 py-0.5 rounded-full bg-white text-[#133829] text-[12px] font-semibold border border-[#E4EAE6] tabular-nums">
                                  {req.strength_snapshot}
                                </span>
                              )}
                              {req.dosage_form_snapshot && (
                                <span className="text-[12px] text-[#64706A]">
                                  · {req.dosage_form_snapshot}
                                </span>
                              )}
                            </div>
                            {req.generic_name_snapshot && (
                              <p className="text-[13px] text-[#5C6862] mt-0.5">
                                {req.generic_name_snapshot}
                              </p>
                            )}
                          </div>

                          <div className="text-right shrink-0 space-y-1">
                            <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#133829] tabular-nums">
                              <MapPin className="w-3.5 h-3.5" />
                              {formatDistanceLabel(patientDist, language)}{' '}
                              {language === 'bn' ? 'দূরে' : 'away'}
                            </span>
                            <div className="text-[11px] text-[#B46914] font-medium flex items-center justify-end gap-1 tabular-nums">
                              <Clock className="w-3 h-3" />
                              <span>
                                {remMins}{' '}
                                {language === 'bn' ? 'মি. বাকি' : 'm left'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* 4 Response Buttons */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {RESPONSE_BUTTONS.map((btn) => (
                            <button
                              key={btn.status}
                              type="button"
                              onClick={() =>
                                void handlePharmacistRespond(req, btn.status)
                              }
                              className={cn(
                                'py-2.5 px-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5',
                                btn.btnClass
                              )}
                            >
                              <span className="text-[12px] font-bold whitespace-nowrap">
                                {language === 'bn' ? btn.labelBn : btn.labelEn}
                              </span>
                              <span className="text-[10px] opacity-80 tabular-nums">
                                {language === 'bn' ? btn.ttlBn : btn.ttlEn}
                              </span>
                            </button>
                          ))}
                        </div>
                      </motion.div>
                    );
                  })
                )}
              </AnimatePresence>
            </div>

            {/* RIGHT 5 COLS: ACTIVE RESPONSES (status !== 'PENDING') */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-[13px] font-bold text-[#111815] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#157F4B]" />
                  <span>
                    {language === 'bn'
                      ? `সক্রিয় স্টক স্ট্যাটাস (${cachedResponses.length})`
                      : `Recent Stock Replies (${cachedResponses.length})`}
                  </span>
                </h3>
              </div>

              {cachedResponses.length === 0 ? (
                <div className="bg-[#F4F6F4] rounded-2xl p-5 border border-[#E4EAE6] text-center text-[12px] text-[#64706A]">
                  {language === 'bn' ? 'উত্তর দেওয়া ঔষধ' : 'Answered medicines'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {cachedResponses.map((row) => {
                    const remMins = computeRemainingMinutes(
                      row.expires_at,
                      nowTick
                    );
                    const remHours =
                      remMins >= 60
                        ? `${(remMins / 60).toFixed(1)}h`
                        : `${remMins}m`;
                    const matchedBtn = RESPONSE_BUTTONS.find(
                      (b) => b.status === row.status
                    );

                    return (
                      <div
                        key={row.id}
                        className="bg-[#F4F6F4] rounded-2xl p-3.5 border border-[#E4EAE6] space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[14px] font-bold text-[#111815]">
                              {row.brand_name_snapshot}{' '}
                              <span className="font-normal text-[#5C6862] tabular-nums">
                                {row.strength_snapshot}
                              </span>
                            </p>
                            <p className="text-[11px] text-[#64706A] tabular-nums">
                              {language === 'bn'
                                ? `স্ট্যাটাস মেয়াদ বাকি: ${remHours}`
                                : `Status valid for ${remHours}`}
                            </p>
                          </div>

                          {matchedBtn && (
                            <span
                              className={cn(
                                'px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0',
                                matchedBtn.activeBadgeClass
                              )}
                            >
                              {language === 'bn'
                                ? matchedBtn.labelBn
                                : matchedBtn.labelEn}
                            </span>
                          )}
                        </div>

                        {/* Quick Manual Status Override Row (Pharmacist Mistake Undo) */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#E4EAE6]">
                          <span className="text-[11px] font-semibold text-[#133829] mr-auto">
                            {language === 'bn'
                              ? 'স্ট্যাটাস পরিবর্তন করুন:'
                              : 'Change Status:'}
                          </span>
                          {RESPONSE_BUTTONS.map((btn) => {
                            const isCurrent = row.status === btn.status;
                            return (
                              <button
                                key={btn.status}
                                type="button"
                                onClick={() =>
                                  void handlePharmacistRespond(row, btn.status)
                                }
                                className={cn(
                                  'px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer',
                                  isCurrent
                                    ? 'bg-[#133829] text-white border-[#133829]'
                                    : 'bg-white text-[#53645C] border-[#E4EAE6] hover:text-[#111815]'
                                )}
                              >
                                {btn.status === 'ENOUGH'
                                  ? language === 'bn'
                                    ? 'পর্যাপ্ত'
                                    : 'Enough'
                                  : btn.status === 'LOW'
                                    ? language === 'bn'
                                      ? 'অল্প'
                                      : 'Low'
                                    : btn.status === 'OUT'
                                      ? language === 'bn'
                                        ? 'নেই'
                                        : 'Out'
                                      : language === 'bn'
                                        ? 'বিকল্প'
                                        : 'Alt'}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
