'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  KeyRound,
  LogOut,
  Navigation,
  Plus,
  Power,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  type PharmacyStockStatusRow,
  type PharmacyStockStatusType,
  type PublicPharmacy,
} from '@/lib/pharmacy-radar-engine';
import type {
  AnnotatedPharmacyBatch,
  AntibioticSaleRow,
  BatchUnitType,
  StockHoldRow,
} from '@/lib/pharmacy-ops-helpers';
import {
  emitLocalHoldRealtimeEvent,
  emitLocalStockRealtimeEvent,
  getBrowserSupabaseClient,
  playPharmacyCounterChime,
  subscribeLocalHoldRealtimeEvents,
  subscribeLocalStockRealtimeEvents,
} from '@/lib/supabase-browser';
import { safeLocalStorage } from '@/lib/safe-storage';
import { cn } from '@/lib/utils';
import { LiveCounterTab } from '@/components/partner/LiveCounterTab';
import { AddStockTab } from '@/components/partner/AddStockTab';
import { ExpiryReturnsTab } from '@/components/partner/ExpiryReturnsTab';
import { AntibioticAndQrTab } from '@/components/partner/AntibioticAndQrTab';
import { SideDrawer } from '@/components/partner/SideDrawer';
import { CounterQrDrawer } from '@/components/partner/CounterQrDrawer';

const LEGACY_STORAGE_KEY = 'nirnoydx_pharmacy_partner_session';

type PartnerTabKey = 'counter' | 'expiry' | 'antibiotic';

export interface PharmacyPartnerModeProps {
  language: 'bn' | 'en';
  onClosePartnerMode?: () => void;
}

export function PharmacyPartnerMode({ language }: PharmacyPartnerModeProps) {
  const [pharmacy, setPharmacy] = useState<PublicPharmacy | null>(null);
  const [hasHydrated, setHasHydrated] = useState(false);

  // Login Form State
  const [partnerCodeInput, setPartnerCodeInput] = useState('');
  const [secretPinInput, setSecretPinInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // 3-Tab Counter Workspace + 2 Slide-Over Drawers
  const [activeTab, setActiveTab] = useState<PartnerTabKey>('counter');
  const [isAddStockOpen, setIsAddStockOpen] = useState(false);
  const [isQrDrawerOpen, setIsQrDrawerOpen] = useState(false);

  const [batches, setBatches] = useState<AnnotatedPharmacyBatch[]>([]);
  const [holds, setHolds] = useState<StockHoldRow[]>([]);
  const [antibioticSales, setAntibioticSales] = useState<AntibioticSaleRow[]>(
    []
  );
  const [stockStatuses, setStockStatuses] = useState<PharmacyStockStatusRow[]>(
    []
  );
  const [isLoadingOps, setIsLoadingOps] = useState(false);
  const [isTogglingOpen, setIsTogglingOpen] = useState(false);
  const [isLockingGps, setIsLockingGps] = useState(false);
  const [counterNotice, setCounterNotice] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [respondingHoldIds, setRespondingHoldIds] = useState<string[]>([]);
  const [submittingBatchIds, setSubmittingBatchIds] = useState<string[]>([]);

  const seenPendingIdsRef = useRef<Set<string>>(new Set());
  const seenHoldIdsRef = useRef<Set<string>>(new Set());

  // 1. Hydrate authenticated session exclusively via HttpOnly cookie (`GET /api/pharmacy-auth`)
  //    and purge any legacy localStorage entry so `secretPin` is never stored client-side.
  useEffect(() => {
    try {
      safeLocalStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Ignore storage cleanup errors
    }

    let cancelled = false;
    fetch('/api/pharmacy-auth', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.authenticated && data?.pharmacy) {
          setPharmacy(data.pharmacy as PublicPharmacy);
        } else {
          setPharmacy(null);
        }
      })
      .catch(() => {
        if (!cancelled) setPharmacy(null);
      })
      .finally(() => {
        if (!cancelled) setHasHydrated(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Tick every 15s for hold and request countdowns
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  // 2. Fetch full counter operations snapshot (`GET /api/pharmacy-ops`)
  const fetchPartnerOps = useCallback(async (silent = false) => {
    if (!silent) setIsLoadingOps(true);
    try {
      const res = await fetch('/api/pharmacy-ops', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.status === 401) {
        setPharmacy(null);
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.batches)) {
        setBatches(data.batches as AnnotatedPharmacyBatch[]);
      }
      if (Array.isArray(data.holds)) {
        const nextHolds = data.holds as StockHoldRow[];
        for (const h of nextHolds) {
          if (h.status === 'REQUESTED') seenHoldIdsRef.current.add(h.id);
        }
        setHolds(nextHolds);
      }
      if (Array.isArray(data.antibioticSales)) {
        setAntibioticSales(data.antibioticSales as AntibioticSaleRow[]);
      }
      if (Array.isArray(data.stockStatuses)) {
        const nextStatuses = data.stockStatuses as PharmacyStockStatusRow[];
        let discoveredNewPending = false;
        for (const st of nextStatuses) {
          if (st.status === 'PENDING' && !seenPendingIdsRef.current.has(st.id)) {
            seenPendingIdsRef.current.add(st.id);
            if (silent) discoveredNewPending = true;
          }
        }
        if (discoveredNewPending) {
          playPharmacyCounterChime();
        }
        setStockStatuses(nextStatuses);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      if (!silent) setIsLoadingOps(false);
    }
  }, []);

  const activePharmacyId = pharmacy?.id ?? null;

  useEffect(() => {
    if (!activePharmacyId) return;
    const initTimer = window.setTimeout(() => {
      void fetchPartnerOps(false);
    }, 0);

    // Local BroadcastChannel realtime listeners (cross-tab instant sync)
    const unsubLocalStock = subscribeLocalStockRealtimeEvents((ev) => {
      if (ev.row.pharmacy_id !== activePharmacyId) return;
      if (
        ev.row.status === 'PENDING' &&
        !seenPendingIdsRef.current.has(ev.row.id)
      ) {
        seenPendingIdsRef.current.add(ev.row.id);
        playPharmacyCounterChime();
      }
      setStockStatuses((prev) => [
        ev.row,
        ...prev.filter((r) => r.id !== ev.row.id),
      ]);
    });

    const unsubLocalHold = subscribeLocalHoldRealtimeEvents((ev) => {
      if (ev.hold.pharmacy_id !== activePharmacyId) return;
      if (
        ev.hold.status === 'REQUESTED' &&
        !seenHoldIdsRef.current.has(ev.hold.id)
      ) {
        seenHoldIdsRef.current.add(ev.hold.id);
        playPharmacyCounterChime();
      }
      setHolds((prev) => [
        ev.hold as StockHoldRow,
        ...prev.filter((h) => h.id !== ev.hold.id),
      ]);
    });

    // Supabase Realtime listeners on `pharmacy_stock_status` & `stock_holds`
    const browserSb = getBrowserSupabaseClient();
    const channel = browserSb
      ? browserSb
          .channel(`partner-counter-${activePharmacyId}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'pharmacy_stock_status',
              filter: `pharmacy_id=eq.${activePharmacyId}`,
            },
            (payload) => {
              const row = (payload.new ||
                payload.old) as PharmacyStockStatusRow | null;
              if (!row?.id) return;
              if (
                row.status === 'PENDING' &&
                !seenPendingIdsRef.current.has(row.id)
              ) {
                seenPendingIdsRef.current.add(row.id);
                playPharmacyCounterChime();
              }
              setStockStatuses((prev) => [
                row,
                ...prev.filter((r) => r.id !== row.id),
              ]);
            }
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'stock_holds',
              filter: `pharmacy_id=eq.${activePharmacyId}`,
            },
            (payload) => {
              const hold = (payload.new || payload.old) as StockHoldRow | null;
              if (!hold?.id) return;
              if (
                hold.status === 'REQUESTED' &&
                !seenHoldIdsRef.current.has(hold.id)
              ) {
                seenHoldIdsRef.current.add(hold.id);
                playPharmacyCounterChime();
              }
              setHolds((prev) => [
                hold,
                ...prev.filter((h) => h.id !== hold.id),
              ]);
            }
          )
          .subscribe()
      : null;

    return () => {
      window.clearTimeout(initTimer);
      unsubLocalStock();
      unsubLocalHold();
      if (browserSb && channel) {
        void browserSb.removeChannel(channel);
      }
    };
  }, [activePharmacyId, fetchPartnerOps]);

  // Lightweight 5-second polling while Tab 1 (Live Counter & Holds) is open so incoming pings
  // appear reliably even if WebSocket reconnects; 20-second background poll on other tabs.
  useEffect(() => {
    if (!activePharmacyId) return;
    const intervalMs = activeTab === 'counter' ? 5000 : 20000;
    const pollTimer = window.setInterval(() => {
      void fetchPartnerOps(true);
    }, intervalMs);
    return () => window.clearInterval(pollTimer);
  }, [activePharmacyId, activeTab, fetchPartnerOps]);

  // 3. Partner Auth Login (supports form submit & 1-tap NDX-DEMO button)
  const submitPartnerLogin = async (code: string, pin: string) => {
    setLoginError(null);
    if (!code.trim() || !pin.trim()) {
      setLoginError(
        language === 'bn'
          ? 'পার্টনার আইডি এবং ৬-ডিজিট পিন লিখুন।'
          : 'Enter your Partner ID and 6-Digit PIN.'
      );
      return;
    }

    setIsLoggingIn(true);
    try {
      const res = await fetch('/api/pharmacy-auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          partnerCode: code.trim().toUpperCase(),
          secretPin: pin.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.pharmacy) {
        setLoginError(
          data?.error ||
            (language === 'bn'
              ? 'ভুল পার্টনার আইডি অথবা পিন।'
              : 'Invalid Partner ID or PIN.')
        );
        return;
      }

      setPharmacy(data.pharmacy as PublicPharmacy);
      setPartnerCodeInput('');
      setSecretPinInput('');
      setActiveTab('counter');
    } catch {
      setLoginError(
        language === 'bn'
          ? 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।'
          : 'Could not reach server. Please try again.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handlePartnerFormLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitPartnerLogin(partnerCodeInput, secretPinInput);
  };

  const handleLaunchDemoPharmacy = async () => {
    await submitPartnerLogin('NDX-DEMO', '202600');
  };

  const handleSignOut = async () => {
    try {
      await fetch('/api/pharmacy-auth', {
        method: 'DELETE',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'same-origin',
      });
    } catch {
      // Ignore signout network error
    }
    setPharmacy(null);
    setBatches([]);
    setHolds([]);
    setAntibioticSales([]);
    setStockStatuses([]);
    setCounterNotice(null);
    setIsAddStockOpen(false);
    setIsQrDrawerOpen(false);
  };

  // 4. Shop Open / Closed Toggle (cookie-authenticated)
  const handleToggleShopOpen = async () => {
    if (!pharmacy || isTogglingOpen) return;
    const nextOpen = !pharmacy.is_open;
    setIsTogglingOpen(true);
    try {
      const res = await fetch('/api/pharmacy-radar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          action: 'PARTNER_TOGGLE_OPEN',
          isOpen: nextOpen,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.pharmacy) {
          setPharmacy(data.pharmacy as PublicPharmacy);
        } else {
          setPharmacy((prev) => (prev ? { ...prev, is_open: nextOpen } : prev));
        }
      }
    } finally {
      setIsTogglingOpen(false);
    }
  };

  // 5. Counter GPS Lock (cookie-authenticated)
  const handleLockCounterGps = () => {
    if (!pharmacy || isLockingGps) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setCounterNotice(
        language === 'bn'
          ? 'এই ডিভাইসে জিপিএস পাওয়া যায়নি।'
          : 'GPS is not available on this device.'
      );
      return;
    }

    setIsLockingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch('/api/pharmacy-radar', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
            credentials: 'same-origin',
            body: JSON.stringify({
              action: 'PARTNER_TOGGLE_OPEN',
              isOpen: pharmacy.is_open,
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.pharmacy) {
              setPharmacy(data.pharmacy as PublicPharmacy);
            }
            setCounterNotice(
              language === 'bn'
                ? 'দোকানের জিপিএস লোকেশন আপডেট হয়েছে।'
                : 'Shop GPS location updated.'
            );
          }
        } finally {
          setIsLockingGps(false);
        }
      },
      () => {
        setCounterNotice(
          language === 'bn'
            ? 'জিপিএস অনুমতি পাওয়া যায়নি।'
            : 'Location permission denied.'
        );
        setIsLockingGps(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // 6. Action Handlers passed to modular tabs
  const handleRespondHold = async (
    holdId: string,
    newStatus: 'CONFIRMED' | 'REJECTED_OUT' | 'PICKED_UP'
  ) => {
    setRespondingHoldIds((prev) => [...prev, holdId]);
    try {
      const res = await fetch('/api/pharmacy-ops', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          action: 'RESPOND_HOLD',
          holdId,
          newStatus,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.hold) {
          const updated = data.hold as StockHoldRow;
          setHolds((prev) =>
            prev.map((h) => (h.id === updated.id ? updated : h))
          );
          emitLocalHoldRealtimeEvent({
            type: 'HOLD_UPDATED',
            hold: updated,
          });
        }
      }
    } finally {
      setRespondingHoldIds((prev) => prev.filter((id) => id !== holdId));
    }
  };

  const handleRespondSinglePing = async (
    row: PharmacyStockStatusRow,
    newStatus: Exclude<PharmacyStockStatusType, 'PENDING'>
  ) => {
    const res = await fetch('/api/pharmacy-radar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'same-origin',
      body: JSON.stringify({
        action: 'PARTNER_RESPOND',
        requestId: row.id,
        newStatus,
        brandId: row.brand_id,
        brandName: row.brand_name_snapshot,
        genericName: row.generic_name_snapshot,
        strength: row.strength_snapshot,
        dosageForm: row.dosage_form_snapshot,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.stockStatus) {
        const updated = data.stockStatus as PharmacyStockStatusRow;
        setStockStatuses((prev) => [
          updated,
          ...prev.filter((r) => r.id !== updated.id),
        ]);
        emitLocalStockRealtimeEvent({ type: 'STATUS_UPDATED', row: updated });
      }
    }
  };

  const handleRespondBatchPings = async (
    batchId: string,
    rows: PharmacyStockStatusRow[],
    statusMap: Record<string, Exclude<PharmacyStockStatusType, 'PENDING'>>
  ) => {
    const responses = rows
      .filter((r) => Boolean(statusMap[r.id]))
      .map((r) => ({ requestId: r.id, newStatus: statusMap[r.id] }));
    if (responses.length === 0) return;

    setSubmittingBatchIds((prev) => [...prev, batchId]);
    try {
      const res = await fetch('/api/pharmacy-radar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          action: 'PARTNER_RESPOND_BATCH',
          responses,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.rows)) {
          const updatedList = data.rows as PharmacyStockStatusRow[];
          setStockStatuses((prev) => {
            const updatedIds = new Set(updatedList.map((u) => u.id));
            return [
              ...updatedList,
              ...prev.filter((r) => !updatedIds.has(r.id)),
            ];
          });
          for (const u of updatedList) {
            emitLocalStockRealtimeEvent({ type: 'STATUS_UPDATED', row: u });
          }
        }
      }
    } finally {
      setSubmittingBatchIds((prev) => prev.filter((id) => id !== batchId));
    }
  };

  const handleUpdateReturnStatus = async (
    batchIds: string[],
    returnStatus: 'ACTIVE' | 'RETURN_CLAIMED' | 'CLEARED'
  ) => {
    const res = await fetch('/api/pharmacy-ops', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'same-origin',
      body: JSON.stringify({
        action: 'UPDATE_RETURN_STATUS',
        batchIds,
        returnStatus,
      }),
    });
    if (res.ok) {
      await fetchPartnerOps(true);
    }
  };

  const handleLogAntibioticSale = async (payload: {
    batchId?: string | null;
    brandName: string;
    genericName?: string;
    strength?: string;
    batchNo?: string;
    quantitySold: number;
    unitType: BatchUnitType;
    prescriberName: string;
    prescriberBmdc: string;
    patientRef?: string;
    cashMemoNo?: string;
    redLabelVerified: boolean;
  }) => {
    const res = await fetch('/api/pharmacy-ops', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'same-origin',
      body: JSON.stringify({
        action: 'LOG_ANTIBIOTIC_SALE',
        ...payload,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || 'Could not save antibiotic sale.');
    }
    if (data?.sale) {
      setAntibioticSales((prev) => [data.sale as AntibioticSaleRow, ...prev]);
    }
  };

  // Tab badge counts
  const activeCounterBadge = useMemo(() => {
    const activeHoldCount = holds.filter(
      (h) =>
        (h.status === 'REQUESTED' || h.status === 'CONFIRMED') &&
        new Date(h.expires_at).getTime() > nowTick
    ).length;
    const pendingPingCount = stockStatuses.filter(
      (s) => s.status === 'PENDING' && new Date(s.expires_at).getTime() > nowTick
    ).length;
    return activeHoldCount + pendingPingCount;
  }, [holds, stockStatuses, nowTick]);

  const urgentExpiryCount = useMemo(
    () =>
      batches.filter(
        (b) =>
          String(b.return_status || 'ACTIVE').toUpperCase() === 'ACTIVE' &&
          (b.expiryBucket === 'URGENT_60_90' ||
            b.expiryBucket === 'CLEARANCE_UNDER_60' ||
            b.expiryBucket === 'EXPIRED')
      ).length,
    [batches]
  );

  if (!hasHydrated) {
    return (
      <div className="bg-white rounded-2xl ring-1 ring-black/[0.05] shadow-[0_4px_24px_-4px_rgba(0,0,0,0.04)] p-6 sm:p-7 text-center text-sm text-neutral-500">
        {language === 'bn' ? 'লোড হচ্ছে...' : 'Loading...'}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl ring-1 ring-black/[0.05] shadow-[0_4px_24px_-4px_rgba(0,0,0,0.04)] p-6 sm:p-7">
      {!pharmacy ? (
        /* ====================================================================
           STATE A: PARTNER LOGIN + 1-TAP DEMO PHARMACY LAUNCH
           ==================================================================== */
        <div className="space-y-6">
          <div className="pb-5 border-b border-neutral-100">
            <h2 className="text-xl font-semibold tracking-tight text-neutral-950 leading-snug">
              {language === 'bn'
                ? 'ফার্মেসি কাউন্টার লগইন'
                : 'Pharmacy Counter Login'}
            </h2>
            <p className="text-xs text-neutral-500 mt-1">
              {language === 'bn'
                ? 'পার্টনার আইডি ও ৬-ডিজিট পিন দিয়ে আপনার কাউন্টার চালু করুন'
                : 'Sign in with your Partner ID and 6-digit counter PIN'}
            </p>
          </div>

          {/* 1-Tap Demo Pharmacy Launch Strip */}
          <div className="bg-neutral-50/90 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-neutral-950">
                Nirnoy Model Pharmacy (Demo)
              </p>
              <p className="text-xs text-neutral-500 font-mono tabular-nums">
                ID: NDX-DEMO · PIN: 202600
              </p>
            </div>
            <button
              type="button"
              disabled={isLoggingIn}
              onClick={() => void handleLaunchDemoPharmacy()}
              className="h-8 px-3.5 rounded-lg bg-[#143D2B] hover:bg-[#1B4F38] text-white text-xs font-medium transition-colors duration-150 active:scale-[0.98] cursor-pointer shrink-0 disabled:opacity-60"
            >
              {isLoggingIn
                ? language === 'bn'
                  ? 'চালু হচ্ছে...'
                  : 'Opening...'
                : language === 'bn'
                  ? 'ডেমো ফার্মেসি চালু করুন (NDX-DEMO)'
                  : 'Launch Demo Pharmacy (NDX-DEMO)'}
            </button>
          </div>

          <form onSubmit={handlePartnerFormLogin} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                  {language === 'bn' ? 'পার্টনার আইডি' : 'Partner ID'}
                </label>
                <input
                  type="text"
                  required
                  value={partnerCodeInput}
                  onChange={(e) => setPartnerCodeInput(e.target.value)}
                  placeholder="NDX-DEMO"
                  className="w-full h-9 px-3 rounded-lg bg-neutral-50/70 border border-neutral-200 text-sm font-mono uppercase text-neutral-900 placeholder:text-neutral-400 focus:bg-white focus:border-[#143D2B] focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                  {language === 'bn' ? '৬-ডিজিট গোপন পিন' : '6-Digit Secret PIN'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  value={secretPinInput}
                  onChange={(e) => setSecretPinInput(e.target.value)}
                  placeholder="••••••"
                  className="w-full h-9 px-3 rounded-lg bg-neutral-50/70 border border-neutral-200 text-sm font-mono text-neutral-900 placeholder:text-neutral-400 focus:bg-white focus:border-[#143D2B] focus:outline-none tabular-nums transition-colors"
                />
              </div>
            </div>

            {loginError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 text-[#C53030] px-3.5 py-2.5 text-xs font-medium"
              >
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full sm:w-auto h-9 px-4 rounded-lg bg-neutral-100 hover:bg-neutral-200/70 text-neutral-800 text-xs font-medium transition-colors duration-150 active:scale-[0.98] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <KeyRound className="w-3.5 h-3.5 text-neutral-500" />
              <span>
                {isLoggingIn
                  ? language === 'bn'
                    ? 'যাচাই করা হচ্ছে...'
                    : 'Verifying...'
                  : language === 'bn'
                    ? 'ফার্মেসি কাউন্টার চালু করুন'
                    : 'Sign In to Counter'}
              </span>
            </button>
          </form>
        </div>
      ) : (
        /* ====================================================================
           STATE B: MINIMALIST COUNTER WORKSPACE
           ==================================================================== */
        <div>
          {/* 1. REBALANCED MINIMALIST HEADER */}
          <div className="pb-6 border-b border-neutral-100">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              {/* Left Column: Shop Name, Address/ID, Quiet Ghost Utility Bar */}
              <div className="min-w-0">
                <h2 className="text-xl font-semibold tracking-tight text-neutral-950 leading-snug truncate">
                  {pharmacy.name}
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
                  {pharmacy.address || 'Partner Pharmacy'} · ID:{' '}
                  <span className="font-mono font-medium text-neutral-700">
                    {pharmacy.partner_code}
                  </span>
                </p>

                {/* Quiet Borderless Ghost Utility Bar */}
                <div className="mt-2.5 -ml-2.5 flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setIsQrDrawerOpen(true)}
                    className="h-7 px-2.5 rounded-md text-xs font-medium text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100/80 transition-colors duration-150 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>{language === 'bn' ? 'শপ QR' : 'Shop QR'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isLockingGps}
                    onClick={handleLockCounterGps}
                    className="h-7 px-2.5 rounded-md text-xs font-medium text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100/80 transition-colors duration-150 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Navigation
                      className={cn(
                        'w-3.5 h-3.5',
                        isLockingGps && 'animate-spin'
                      )}
                    />
                    <span>
                      {language === 'bn' ? 'জিপিএস আপডেট' : 'Update GPS'}
                    </span>
                  </button>

                  {typeof window !== 'undefined' &&
                    'Notification' in window &&
                    Notification.permission === 'default' && (
                      <button
                        type="button"
                        onClick={() => void Notification.requestPermission()}
                        className="h-7 px-2.5 rounded-md text-xs font-medium text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100/80 transition-colors duration-150 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span>
                          {language === 'bn' ? 'অ্যালার্ট' : 'Alerts'}
                        </span>
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={() => void fetchPartnerOps(false)}
                    title={
                      language === 'bn'
                        ? 'তথ্য রিফ্রেশ করুন'
                        : 'Refresh counter data'
                    }
                    aria-label="Refresh counter data"
                    className="h-7 px-2.5 rounded-md text-xs font-medium text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100/80 transition-colors duration-150 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw
                      className={cn(
                        'w-3.5 h-3.5',
                        isLoadingOps && 'animate-spin'
                      )}
                    />
                    <span>{language === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
                  </button>

                  <span
                    aria-hidden="true"
                    className="hidden sm:inline-block h-3.5 w-px bg-neutral-200 mx-1"
                  />

                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="h-7 px-2.5 rounded-md text-xs font-medium text-neutral-500 hover:text-red-600 hover:bg-red-50/70 transition-colors duration-150 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{language === 'bn' ? 'সাইন আউট' : 'Sign Out'}</span>
                  </button>
                </div>
              </div>

              {/* Right Column: PRESERVED Shop Open / Shop Closed Toggle Button */}
              <div className="shrink-0">
                <button
                  type="button"
                  disabled={isTogglingOpen}
                  onClick={handleToggleShopOpen}
                  className={cn(
                    'relative overflow-hidden w-full md:w-auto rounded-2xl transition-all duration-150 cursor-pointer active:scale-[0.99] disabled:opacity-70 group',
                    pharmacy.is_open
                      ? 'p-[2px] bg-[#0F5C36] shadow-[0_8px_22px_rgba(21,127,75,0.26)]'
                      : 'p-0 bg-[#C53030] hover:bg-[#A62626] border border-[#9B2222] shadow-[0_8px_22px_rgba(197,48,48,0.24)]'
                  )}
                >
                  {pharmacy.is_open && (
                    <span aria-hidden="true" className="shop-open-border-ring" />
                  )}
                  <span
                    className={cn(
                      'relative z-10 w-full inline-flex items-center justify-between md:justify-start gap-3.5 px-5 sm:px-6 py-3.5 min-h-[54px] text-[15px] sm:text-[16px] font-bold text-white transition-colors duration-150',
                      pharmacy.is_open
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
                          {pharmacy.is_open
                            ? language === 'bn'
                              ? 'ফার্মেসি খোলা'
                              : 'Pharmacy Open'
                            : language === 'bn'
                              ? 'ফার্মেসি বন্ধ'
                              : 'Pharmacy Closed'}
                        </span>
                        <span className="block text-[11px] font-medium text-white/85">
                          {pharmacy.is_open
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
                        pharmacy.is_open
                          ? 'bg-white text-[#157F4B]'
                          : 'bg-white/20 text-white border border-white/30'
                      )}
                    >
                      {pharmacy.is_open
                        ? language === 'bn'
                          ? 'চালু'
                          : 'ON'
                        : language === 'bn'
                          ? 'বন্ধ'
                          : 'OFF'}
                    </span>
                  </span>
                </button>
              </div>
            </div>

            {counterNotice && (
              <div className="mt-4 rounded-xl bg-emerald-50/80 text-[#143D2B] px-3.5 py-2 text-xs font-medium flex items-center justify-between gap-2">
                <span>{counterNotice}</span>
                <span className="font-mono text-[11px] tabular-nums shrink-0 text-emerald-800/80">
                  {pharmacy.lat.toFixed(4)}, {pharmacy.lng.toFixed(4)}
                </span>
              </div>
            )}
          </div>

          {/* 2. CONSISTENT HORIZONTAL TAB BAR + ALWAYS-CONSISTENT `+ Add Stock` */}
          <div className="mt-1 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <div
              role="tablist"
              aria-label="Pharmacy partner workspace tabs"
              className="flex items-center gap-6 overflow-x-auto no-scrollbar -mx-6 px-6 sm:mx-0 sm:px-0 border-b border-neutral-100 sm:border-b-0 sm:-mb-px"
            >
              {(
                [
                  {
                    key: 'counter' as PartnerTabKey,
                    labelEn: 'Live Counter & Holds',
                    labelBn: 'কাউন্টার ও হোল্ড',
                    badge: activeCounterBadge,
                    badgeTone: 'neutral' as const,
                  },
                  {
                    key: 'expiry' as PartnerTabKey,
                    labelEn: 'Expiry & MPO Returns',
                    labelBn: 'মেয়াদ ও রিটার্ন',
                    badge: urgentExpiryCount,
                    badgeTone: 'amber' as const,
                  },
                  {
                    key: 'antibiotic' as PartnerTabKey,
                    labelEn: 'Antibiotic Log',
                    labelBn: 'অ্যান্টিবায়োটিক লগ',
                    badge: 0,
                    badgeTone: 'neutral' as const,
                  },
                ] as const
              ).map((tab) => {
                const isSelected = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveTab(tab.key)}
                    className={cn(
                      'py-3.5 text-sm border-b-2 -mb-px sm:mb-0 inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer',
                      isSelected
                        ? 'text-neutral-950 font-medium border-[#143D2B]'
                        : 'text-neutral-400 font-normal border-transparent hover:text-neutral-700'
                    )}
                  >
                    <span>
                      {language === 'bn' ? tab.labelBn : tab.labelEn}
                    </span>
                    {tab.badge > 0 && (
                      <span
                        className={cn(
                          'px-1.5 py-0.5 rounded-full text-[11px] font-medium tabular-nums leading-none',
                          tab.badgeTone === 'amber'
                            ? 'bg-amber-50 text-amber-700'
                            : isSelected
                              ? 'bg-emerald-50 text-[#143D2B]'
                              : 'bg-neutral-100 text-neutral-500'
                        )}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="py-2.5 sm:py-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsAddStockOpen(true)}
                className="w-full sm:w-auto h-8 px-3.5 rounded-lg bg-[#143D2B] hover:bg-[#1B4F38] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'স্টক যোগ করুন' : 'Add Stock'}</span>
              </button>
            </div>
          </div>

          {/* 3. ACTIVE TAB CONTENT PANEL (SUBTLE 150ms FADE) */}
          <div className="pt-6">
            <div
              key={activeTab}
              className="animate-in fade-in slide-in-from-bottom-1 duration-150 motion-reduce:animate-none"
            >
              {activeTab === 'counter' && (
                <LiveCounterTab
                  language={language}
                  shopLat={pharmacy.lat}
                  shopLng={pharmacy.lng}
                  nowTick={nowTick}
                  holds={holds}
                  stockStatuses={stockStatuses}
                  respondingHoldIds={respondingHoldIds}
                  submittingBatchIds={submittingBatchIds}
                  onRespondHold={handleRespondHold}
                  onRespondSinglePing={handleRespondSinglePing}
                  onRespondBatchPings={handleRespondBatchPings}
                />
              )}

              {activeTab === 'expiry' && (
                <ExpiryReturnsTab
                  language={language}
                  shopName={pharmacy.name}
                  partnerCode={pharmacy.partner_code}
                  batches={batches}
                  onUpdateReturnStatus={handleUpdateReturnStatus}
                />
              )}

              {activeTab === 'antibiotic' && (
                <AntibioticAndQrTab
                  language={language}
                  shopName={pharmacy.name}
                  partnerCode={pharmacy.partner_code}
                  shopAddress={pharmacy.address}
                  batches={batches}
                  antibioticSales={antibioticSales}
                  onLogAntibioticSale={handleLogAntibioticSale}
                />
              )}
            </div>

            {/* 4. ULTRA-SUBTLE SESSION FOOTER */}
            <div className="pt-5 mt-6 border-t border-neutral-100 flex items-center justify-between text-[11px] text-neutral-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700/70" />
                {language === 'bn'
                  ? 'সুরক্ষিত ফার্মেসি সেশন চালু আছে'
                  : 'Verified partner session active'}
              </span>
            </div>
          </div>

          {/* 5. SLIDE-OVER DRAWERS */}
          <SideDrawer
            open={isAddStockOpen}
            onClose={() => setIsAddStockOpen(false)}
            title={language === 'bn' ? 'স্টক যোগ করুন' : 'Add Stock'}
            subtitle={
              language === 'bn'
                ? 'চালানের ছবি স্ক্যান করুন অথবা দ্রুত ম্যানুয়ালি যুক্ত করুন'
                : 'Scan a distributor bill or enter medicine stock manually'
            }
          >
            <AddStockTab
              language={language}
              onBatchesSaved={async () => {
                await fetchPartnerOps(true);
              }}
            />
          </SideDrawer>

          <CounterQrDrawer
            open={isQrDrawerOpen}
            onClose={() => setIsQrDrawerOpen(false)}
            language={language}
            shopName={pharmacy.name}
            partnerCode={pharmacy.partner_code}
            shopAddress={pharmacy.address}
          />
        </div>
      )}
    </div>
  );
}
