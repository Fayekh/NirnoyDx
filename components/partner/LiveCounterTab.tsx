'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  MapPin,
  PackageCheck,
  Repeat2,
  Send,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_PATIENT_COORDS,
  computeHaversineDistanceMeters,
  computeMinutesAgo,
  computeRemainingMinutes,
  formatDistanceLabel,
  groupIncomingPartnerRequests,
  type PharmacyStockStatusRow,
  type PharmacyStockStatusType,
} from '@/lib/pharmacy-radar-engine';
import type { StockHoldRow } from '@/lib/pharmacy-ops-helpers';
import { cn } from '@/lib/utils';

export const PARTNER_RESPONSE_BUTTONS: {
  status: Exclude<PharmacyStockStatusType, 'PENDING'>;
  labelBn: string;
  labelEn: string;
  ttlBn: string;
  ttlEn: string;
  btnClass: string;
  heroBtnClass: string;
  heroIconClass: string;
  activeBadgeClass: string;
  dotClass: string;
}[] = [
  {
    status: 'ENOUGH',
    labelBn: 'পর্যাপ্ত আছে',
    labelEn: 'In Stock',
    ttlBn: '৬ ঘণ্টা',
    ttlEn: '6h',
    btnClass: 'bg-emerald-50 hover:bg-emerald-100/80 text-[#143D2B]',
    heroBtnClass:
      'bg-[#166534] hover:bg-[#14532D] text-white shadow-[0_4px_12px_rgba(22,101,52,0.28)]',
    heroIconClass: 'text-white',
    activeBadgeClass: 'bg-emerald-50/90 text-[#157F4B]',
    dotClass: 'bg-[#157F4B]',
  },
  {
    status: 'LOW',
    labelBn: 'অল্প আছে',
    labelEn: 'Low Stock',
    ttlBn: '২৫ মি.',
    ttlEn: '25m',
    btnClass: 'bg-amber-50 hover:bg-amber-100/80 text-amber-800',
    heroBtnClass:
      'bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300/90',
    heroIconClass: 'text-amber-600',
    activeBadgeClass: 'bg-amber-50/90 text-[#B46914]',
    dotClass: 'bg-[#B46914]',
  },
  {
    status: 'OUT',
    labelBn: 'নেই',
    labelEn: 'Out of Stock',
    ttlBn: '৮ ঘণ্টা',
    ttlEn: '8h',
    btnClass: 'bg-rose-50 hover:bg-rose-100/80 text-rose-800',
    heroBtnClass:
      'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200',
    heroIconClass: 'text-rose-600',
    activeBadgeClass: 'bg-red-50/90 text-[#C53030]',
    dotClass: 'bg-[#C53030]',
  },
  {
    status: 'ALT_AVAILABLE',
    labelBn: 'বিকল্প আছে',
    labelEn: 'Alt Available',
    ttlBn: '৬ ঘণ্টা',
    ttlEn: '6h',
    btnClass: 'bg-sky-50 hover:bg-sky-100/80 text-sky-900',
    heroBtnClass:
      'bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200',
    heroIconClass: 'text-sky-700',
    activeBadgeClass: 'bg-sky-50/90 text-[#0369A1]',
    dotClass: 'bg-[#0369A1]',
  },
];

function renderHeroActionIcon(
  status: Exclude<PharmacyStockStatusType, 'PENDING'>,
  iconClass: string
) {
  switch (status) {
    case 'ENOUGH':
      return <CheckCircle2 className={cn('w-4 h-4 shrink-0', iconClass)} />;
    case 'LOW':
      return <AlertCircle className={cn('w-4 h-4 shrink-0', iconClass)} />;
    case 'OUT':
      return <XCircle className={cn('w-4 h-4 shrink-0', iconClass)} />;
    case 'ALT_AVAILABLE':
      return <Repeat2 className={cn('w-4 h-4 shrink-0', iconClass)} />;
  }
}

function formatCompactTtl(remMins: number, language: 'bn' | 'en'): string {
  if (remMins >= 1440) {
    const days = Math.round(remMins / 1440);
    return language === 'bn' ? `${days} দিন বাকি` : `${days}d left`;
  }
  if (remMins >= 60) {
    const hrs = Math.round(remMins / 60);
    return language === 'bn' ? `${hrs} ঘ. বাকি` : `${hrs}h left`;
  }
  return language === 'bn' ? `${remMins} মি. বাকি` : `${remMins}m left`;
}

function formatWaitAgo(updatedAtIso: string, nowMs: number, language: 'bn' | 'en'): string {
  const mins = computeMinutesAgo(updatedAtIso, nowMs);
  if (mins <= 0) {
    return language === 'bn' ? 'এইমাত্র' : 'Just now';
  }
  return language === 'bn' ? `${mins} মি. আগে` : `${mins}m ago`;
}

export interface LiveCounterTabProps {
  language: 'bn' | 'en';
  shopLat: number;
  shopLng: number;
  nowTick: number;
  holds: StockHoldRow[];
  stockStatuses: PharmacyStockStatusRow[];
  respondingHoldIds: string[];
  submittingBatchIds: string[];
  onRespondHold: (
    holdId: string,
    newStatus: 'CONFIRMED' | 'REJECTED_OUT' | 'PICKED_UP'
  ) => Promise<void>;
  onRespondSinglePing: (
    row: PharmacyStockStatusRow,
    newStatus: Exclude<PharmacyStockStatusType, 'PENDING'>
  ) => Promise<void>;
  onRespondBatchPings: (
    batchId: string,
    rows: PharmacyStockStatusRow[],
    statusMap: Record<string, Exclude<PharmacyStockStatusType, 'PENDING'>>
  ) => Promise<void>;
}

export function LiveCounterTab({
  language,
  shopLat,
  shopLng,
  nowTick,
  holds,
  stockStatuses,
  respondingHoldIds,
  submittingBatchIds,
  onRespondHold,
  onRespondSinglePing,
  onRespondBatchPings,
}: LiveCounterTabProps) {
  const [batchDraftStatuses, setBatchDraftStatuses] = useState<
    Record<string, Record<string, Exclude<PharmacyStockStatusType, 'PENDING'>>>
  >({});
  const [editingAnsweredId, setEditingAnsweredId] = useState<string | null>(
    null
  );

  const activeHolds = useMemo(
    () =>
      holds.filter(
        (h) =>
          (h.status === 'REQUESTED' || h.status === 'CONFIRMED') &&
          new Date(h.expires_at).getTime() > nowTick
      ),
    [holds, nowTick]
  );

  const recentClosedHolds = useMemo(
    () =>
      holds
        .filter((h) => h.status === 'PICKED_UP' || h.status === 'REJECTED_OUT')
        .slice(0, 6),
    [holds]
  );

  const incomingRequests = useMemo(
    () =>
      stockStatuses.filter(
        (r) => r.status === 'PENDING' && new Date(r.expires_at).getTime() > nowTick
      ),
    [stockStatuses, nowTick]
  );

  const groupedIncoming = useMemo(
    () => groupIncomingPartnerRequests(incomingRequests),
    [incomingRequests]
  );

  const answeredMedicines = useMemo(
    () =>
      stockStatuses.filter(
        (r) => r.status !== 'PENDING' && new Date(r.expires_at).getTime() > nowTick
      ),
    [stockStatuses, nowTick]
  );

  const compactEmptyHoldsBar = (
    <div className="bg-neutral-50/90 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border border-neutral-100">
      <div className="inline-flex items-center gap-2 text-xs text-neutral-500">
        <BookmarkCheck className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
        <span className="font-medium text-neutral-700 tabular-nums">
          {language === 'bn'
            ? '৩০-মিনিট স্টক হোল্ড (0)'
            : '30-Min Stock Holds (0)'}
        </span>
        <span className="text-neutral-300">—</span>
        <span>
          {language === 'bn' ? 'কোনো সক্রিয় হোল্ড নেই' : 'No active holds'}
        </span>
      </div>

      {recentClosedHolds.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {recentClosedHolds.map((h) => (
            <span
              key={h.id}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white text-[11px] text-neutral-600 tabular-nums shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <span className="font-mono font-medium text-neutral-800">
                {h.pickup_code}
              </span>
              <span>{h.brand_name}</span>
              <span
                className={cn(
                  'font-medium',
                  h.status === 'PICKED_UP'
                    ? 'text-[#157F4B]'
                    : 'text-[#C53030]'
                )}
              >
                ·{' '}
                {h.status === 'PICKED_UP'
                  ? language === 'bn'
                    ? 'সংগ্রহ হয়েছে'
                    : 'Picked up'
                  : language === 'bn'
                    ? 'নেই'
                    : 'Out'}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* =====================================================================
          SECTION 1 (CONDITIONAL TOP): ACTIVE 30-MINUTE STOCK HOLDS ONLY
          (When empty, moved below Incoming Stock Requests so requests sit right under tabs)
         ===================================================================== */}
      {activeHolds.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 flex items-center gap-2">
              <BookmarkCheck className="w-3.5 h-3.5 text-[#143D2B]" />
              <span className="tabular-nums">
                {language === 'bn'
                  ? `৩০-মিনিট স্টক হোল্ড (${activeHolds.length})`
                  : `30-Min Stock Holds (${activeHolds.length})`}
              </span>
            </h3>

            {recentClosedHolds.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {recentClosedHolds.slice(0, 3).map((h) => (
                  <span
                    key={h.id}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-neutral-100/80 text-[11px] text-neutral-600 tabular-nums"
                  >
                    <span className="font-mono font-medium text-neutral-800">
                      {h.pickup_code}
                    </span>
                    <span>{h.brand_name}</span>
                    <span
                      className={cn(
                        'font-medium',
                        h.status === 'PICKED_UP'
                          ? 'text-[#157F4B]'
                          : 'text-[#C53030]'
                      )}
                    >
                      ·{' '}
                      {h.status === 'PICKED_UP'
                        ? language === 'bn'
                          ? 'সংগ্রহ হয়েছে'
                          : 'Picked up'
                        : language === 'bn'
                          ? 'নেই'
                          : 'Out'}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="divide-y divide-neutral-100 bg-neutral-50/60 rounded-xl px-4">
            {activeHolds.map((hold) => {
              const remMins = computeRemainingMinutes(hold.expires_at, nowTick);
              const isBusy = respondingHoldIds.includes(hold.id);
              const isConfirmed = hold.status === 'CONFIRMED';

              return (
                <div
                  key={hold.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-neutral-900 text-white font-mono text-xs font-medium tabular-nums">
                        {hold.pickup_code}
                      </span>
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full text-[11px] font-medium',
                          isConfirmed
                            ? 'bg-emerald-50 text-[#157F4B]'
                            : 'bg-amber-50 text-[#B46914]'
                        )}
                      >
                        {isConfirmed
                          ? language === 'bn'
                            ? 'সংরক্ষিত'
                            : 'Confirmed'
                          : language === 'bn'
                            ? 'নতুন হোল্ড'
                            : 'Requested'}
                      </span>
                      <span className="text-sm font-medium text-neutral-900">
                        {hold.brand_name}{' '}
                        {hold.strength && (
                          <span className="text-neutral-500 font-normal tabular-nums">
                            {hold.strength}
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 tabular-nums">
                      <span>
                        {language === 'bn'
                          ? `পরিমাণ: ${hold.quantity ?? 1}`
                          : `Qty: ${hold.quantity ?? 1}`}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-neutral-400" />
                        {language === 'bn'
                          ? `বাকি ${remMins} মি.`
                          : `${remMins}m left`}
                      </span>
                      {hold.requires_prescription && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 text-[#B46914] font-medium">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            {language === 'bn'
                              ? 'পিকআপে প্রেসক্রিপশন আবশ্যক'
                              : 'Rx Required at Pickup'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isConfirmed ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void onRespondHold(hold.id, 'CONFIRMED')
                          }
                          className="h-7 px-2.5 rounded-md bg-emerald-50 hover:bg-emerald-100/80 text-[#143D2B] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {language === 'bn'
                              ? 'হোল্ড নিশ্চিত করুন'
                              : 'Confirm Hold'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void onRespondHold(hold.id, 'REJECTED_OUT')
                          }
                          className="h-7 px-2.5 rounded-md text-neutral-500 hover:text-red-700 hover:bg-red-50/70 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>
                            {language === 'bn' ? 'স্টক নেই' : 'Out of Stock'}
                          </span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void onRespondHold(hold.id, 'PICKED_UP')
                          }
                          className="h-7 px-2.5 rounded-md bg-emerald-50 hover:bg-emerald-100/80 text-[#157F4B] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          <span>
                            {language === 'bn' ? 'সংগ্রহ সম্পন্ন' : 'Picked Up'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void onRespondHold(hold.id, 'REJECTED_OUT')
                          }
                          className="h-7 px-2.5 rounded-md text-neutral-500 hover:text-red-700 hover:bg-red-50/70 text-xs font-medium transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60"
                        >
                          {language === 'bn' ? 'স্টক নেই' : 'Out of Stock'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          SECTION 2: HERO-PRIORITIZED 2-COLUMN SPLIT (7 / 5 COLS)
         ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* LEFT (7 COLS — PRIMARY HERO STAGE): INCOMING STOCK REQUESTS */}
        <div className="lg:col-span-7 space-y-4 min-w-0">
          {groupedIncoming.length > 0 ? (
            <div className="rounded-2xl bg-white ring-2 ring-emerald-600/80 shadow-[0_12px_32px_-8px_rgba(20,83,45,0.22)] overflow-hidden animate-in fade-in slide-in-from-top-1 duration-200">
              {/* Eye-Catching Emerald Gradient Header Strip (Matches Pharmacy Open Energy) */}
              <div className="bg-gradient-to-r from-[#144D31] via-[#17603C] to-[#1D7348] text-white px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white" />
                  </span>
                  <h3 className="text-xs sm:text-sm font-bold tracking-wide text-white uppercase truncate">
                    {language === 'bn'
                      ? 'আগত স্টক রিকোয়েস্ট'
                      : 'Incoming Stock Requests'}
                  </h3>
                </div>

                <span className="bg-white text-[#144D31] font-bold text-xs px-2.5 py-0.5 sm:py-1 rounded-full tabular-nums shadow-xs shrink-0 whitespace-nowrap">
                  {language === 'bn'
                    ? `${groupedIncoming.length}টি অপেক্ষমাণ`
                    : `${groupedIncoming.length} Waiting`}
                </span>
              </div>

              {/* Request Cards separated by crisp emerald hairline dividers */}
              <div className="divide-y divide-emerald-100">
                {groupedIncoming.map((group) => {
                  if (group.kind === 'BATCH') {
                    const patientDist = computeHaversineDistanceMeters(
                      shopLat,
                      shopLng,
                      group.patientLat ?? DEFAULT_PATIENT_COORDS.lat,
                      group.patientLng ?? DEFAULT_PATIENT_COORDS.lng
                    );
                    const draftMap = batchDraftStatuses[group.batchId] || {};
                    const pickedCount = group.rows.filter((r) =>
                      Boolean(draftMap[r.id])
                    ).length;
                    const isSubmittingBatch = submittingBatchIds.includes(
                      group.batchId
                    );

                    return (
                      <div
                        key={`batch-${group.batchId}`}
                        className="p-5 sm:p-6 bg-gradient-to-b from-emerald-50/40 to-white space-y-4 animate-in fade-in slide-in-from-top-1 duration-200"
                      >
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div className="space-y-1 min-w-0">
                            <span className="inline-flex items-center gap-1.5 text-lg font-bold tracking-tight text-neutral-950">
                              <ClipboardList className="w-5 h-5 text-[#166534] shrink-0" />
                              <span className="tabular-nums">
                                {language === 'bn'
                                  ? `প্রেসক্রিপশন তালিকা (${group.rows.length}টি)`
                                  : `Prescription (${group.rows.length} items)`}
                              </span>
                            </span>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="bg-neutral-100 text-neutral-800 text-xs font-semibold px-2.5 py-1 rounded-full inline-flex items-center gap-1 tabular-nums">
                                <MapPin className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                                {formatDistanceLabel(patientDist, language)}
                              </span>
                              <span className="bg-amber-50 text-amber-800 border border-amber-200/80 text-xs font-semibold px-2.5 py-1 rounded-full inline-flex items-center gap-1 tabular-nums">
                                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                {formatWaitAgo(
                                  group.latestUpdatedAt,
                                  nowTick,
                                  language
                                )}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isSubmittingBatch}
                            onClick={() => {
                              const allEnough: Record<
                                string,
                                Exclude<PharmacyStockStatusType, 'PENDING'>
                              > = {};
                              for (const r of group.rows) {
                                allEnough[r.id] = 'ENOUGH';
                              }
                              void onRespondBatchPings(
                                group.batchId,
                                group.rows,
                                allEnough
                              );
                            }}
                            className="h-9 px-3.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-[0_4px_12px_rgba(22,101,52,0.24)] transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60 shrink-0"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {language === 'bn'
                                ? 'সবগুলো আছে'
                                : 'All Available'}
                            </span>
                          </button>
                        </div>

                        <div className="divide-y divide-neutral-100 bg-white rounded-xl border border-emerald-100/80 px-3.5">
                          {group.rows.map((row) => {
                            const picked = draftMap[row.id];
                            return (
                              <div
                                key={row.id}
                                className="py-3 flex flex-col gap-2"
                              >
                                <p className="text-sm font-semibold text-neutral-900 truncate">
                                  {row.brand_name_snapshot}{' '}
                                  <span className="text-neutral-500 font-medium tabular-nums">
                                    {row.strength_snapshot}
                                  </span>
                                </p>
                                <div className="grid grid-cols-4 gap-1.5">
                                  {PARTNER_RESPONSE_BUTTONS.map((btn) => {
                                    const isPicked = picked === btn.status;
                                    return (
                                      <button
                                        key={btn.status}
                                        type="button"
                                        disabled={isSubmittingBatch}
                                        onClick={() =>
                                          setBatchDraftStatuses((prev) => ({
                                            ...prev,
                                            [group.batchId]: {
                                              ...(prev[group.batchId] || {}),
                                              [row.id]: btn.status,
                                            },
                                          }))
                                        }
                                        className={cn(
                                          'h-8 px-2 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap',
                                          isPicked
                                            ? 'bg-[#166534] text-white shadow-xs'
                                            : 'bg-neutral-100/80 text-neutral-700 hover:bg-neutral-200/70'
                                        )}
                                      >
                                        {btn.status === 'ENOUGH'
                                          ? language === 'bn'
                                            ? 'আছে'
                                            : 'Yes'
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

                        <button
                          type="button"
                          disabled={isSubmittingBatch || pickedCount === 0}
                          onClick={() =>
                            void onRespondBatchPings(
                              group.batchId,
                              group.rows,
                              draftMap
                            )
                          }
                          className={cn(
                            'w-full h-11 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98]',
                            pickedCount === 0 || isSubmittingBatch
                              ? 'bg-neutral-100 text-neutral-400 cursor-not-allowed'
                              : 'bg-[#166534] hover:bg-[#14532D] text-white shadow-[0_4px_12px_rgba(22,101,52,0.24)] cursor-pointer'
                          )}
                        >
                          <Send className="w-4 h-4" />
                          <span className="tabular-nums">
                            {language === 'bn'
                              ? `উত্তর পাঠান (${pickedCount}/${group.rows.length})`
                              : `Send Reply (${pickedCount}/${group.rows.length})`}
                          </span>
                        </button>
                      </div>
                    );
                  }

                  const row = group.row;
                  const patientDist = computeHaversineDistanceMeters(
                    shopLat,
                    shopLng,
                    row.patient_lat ?? DEFAULT_PATIENT_COORDS.lat,
                    row.patient_lng ?? DEFAULT_PATIENT_COORDS.lng
                  );

                  return (
                    <div
                      key={row.id}
                      className="p-4 sm:p-6 bg-gradient-to-b from-emerald-50/40 to-white animate-in fade-in slide-in-from-top-1 duration-200"
                    >
                      {/* Medicine & Patient Context Row */}
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 sm:gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-950 leading-tight break-words">
                            {row.brand_name_snapshot}{' '}
                            {row.strength_snapshot && (
                              <span className="text-neutral-700 font-bold tabular-nums whitespace-nowrap">
                                {row.strength_snapshot}
                              </span>
                            )}
                          </p>
                          {row.generic_name_snapshot && (
                            <p className="text-sm font-medium text-neutral-600 mt-1">
                              {row.generic_name_snapshot}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                          <span className="bg-neutral-100 text-neutral-800 text-xs font-semibold px-2.5 py-1 rounded-full inline-flex items-center gap-1 tabular-nums">
                            <MapPin className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                            {formatDistanceLabel(patientDist, language)}
                          </span>
                          <span className="bg-amber-50 text-amber-800 border border-amber-200/80 text-xs font-semibold px-2.5 py-1 rounded-full inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            {formatWaitAgo(row.updated_at, nowTick, language)}
                          </span>
                        </div>
                      </div>

                      {/* Large Tactile 2x2 Quick-Reply Action Grid */}
                      <div className="mt-4 sm:mt-5 grid grid-cols-2 gap-2.5 sm:gap-3">
                        {PARTNER_RESPONSE_BUTTONS.map((btn) => (
                          <button
                            key={btn.status}
                            type="button"
                            onClick={() =>
                              void onRespondSinglePing(row, btn.status)
                            }
                            className={cn(
                              'h-12 px-2.5 sm:px-4 rounded-xl text-[13px] sm:text-sm font-semibold transition-all duration-150 active:scale-[0.98] flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap',
                              btn.heroBtnClass
                            )}
                          >
                            {renderHeroActionIcon(
                              btn.status,
                              btn.heroIconClass
                            )}
                            <span>
                              {language === 'bn' ? btn.labelBn : btn.labelEn}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* State B: Calm Standby Mode (Quiet so active emerald hero pops immediately) */
            <div className="rounded-2xl bg-neutral-50/70 border border-neutral-200/70 p-8 text-center space-y-2">
              <div className="inline-flex items-center justify-center gap-2">
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                </span>
                <p className="text-sm font-semibold text-neutral-700">
                  {language === 'bn'
                    ? 'নিকটস্থ রোগীদের রিকোয়েস্টের জন্য অপেক্ষা করা হচ্ছে'
                    : 'Listening for nearby patient requests'}
                </p>
              </div>
              <p className="text-xs text-neutral-500 max-w-sm mx-auto leading-relaxed">
                {language === 'bn'
                  ? 'আশেপাশের রোগীরা ঔষধের স্টক জানতে চাইলে এখানে স্বয়ংক্রিয়ভাবে দেখাবে।'
                  : 'New medicine checks from nearby patients will appear here automatically.'}
              </p>
            </div>
          )}

          {/* Empty 30-Min Stock Holds Bar moved BELOW the Hero Requests stage */}
          {activeHolds.length === 0 && compactEmptyHoldsBar}
        </div>

        {/* RIGHT (5 COLS — QUIET SECONDARY LOG): ANSWERED MEDICINES */}
        <div className="lg:col-span-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 flex items-center gap-2">
              <span className="tabular-nums">
                {language === 'bn'
                  ? `উত্তর দেওয়া ঔষধ (${answeredMedicines.length})`
                  : `Answered Medicines (${answeredMedicines.length})`}
              </span>
            </h3>
          </div>

          {answeredMedicines.length === 0 ? (
            <div className="bg-neutral-50/60 rounded-xl py-10 px-4 text-center text-xs text-neutral-400">
              {language === 'bn'
                ? 'কোনো সক্রিয় উত্তর নেই'
                : 'No active answered medicines'}
            </div>
          ) : (
            <div className="divide-y divide-neutral-100 max-h-[420px] overflow-y-auto overflow-x-hidden">
              {answeredMedicines.map((row) => {
                const btnMeta = PARTNER_RESPONSE_BUTTONS.find(
                  (b) => b.status === row.status
                );
                const remMins = computeRemainingMinutes(row.expires_at, nowTick);
                const isEditing = editingAnsweredId === row.id;

                return (
                  <div
                    key={row.id}
                    className="py-3 px-2 rounded-lg hover:bg-neutral-50/70 transition-colors duration-150 space-y-2.5 min-w-0"
                  >
                    <div className="flex items-center justify-between gap-3 min-w-0">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-neutral-900 truncate">
                          {row.brand_name_snapshot}{' '}
                          <span className="text-neutral-500 font-normal tabular-nums">
                            {row.strength_snapshot}
                          </span>
                        </p>
                        <p className="text-xs text-neutral-400 tabular-nums mt-0.5">
                          {formatCompactTtl(remMins, language)}
                        </p>
                      </div>

                      {btnMeta && (
                        <button
                          type="button"
                          aria-expanded={isEditing}
                          title={
                            language === 'bn'
                              ? 'স্ট্যাটাস পরিবর্তন করতে ট্যাপ করুন'
                              : 'Click to change stock status'
                          }
                          onClick={() =>
                            setEditingAnsweredId(isEditing ? null : row.id)
                          }
                          className={cn(
                            'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer hover:ring-2 hover:ring-black/5 transition shrink-0',
                            btnMeta.activeBadgeClass
                          )}
                        >
                          <span
                            className={cn(
                              'w-1.5 h-1.5 rounded-full shrink-0',
                              btnMeta.dotClass
                            )}
                          />
                          <span>
                            {language === 'bn'
                              ? btnMeta.labelBn
                              : btnMeta.labelEn}
                          </span>
                          <ChevronDown
                            className={cn(
                              'w-3 h-3 opacity-65 transition-transform duration-150',
                              isEditing && 'rotate-180'
                            )}
                          />
                        </button>
                      )}
                    </div>

                    {isEditing && (
                      <div className="grid grid-cols-2 gap-1.5 pt-0.5 animate-in fade-in duration-150">
                        {PARTNER_RESPONSE_BUTTONS.map((btn) => (
                          <button
                            key={btn.status}
                            type="button"
                            onClick={() => {
                              setEditingAnsweredId(null);
                              void onRespondSinglePing(row, btn.status);
                            }}
                            className={cn(
                              'h-7 px-2.5 rounded-md text-xs font-medium transition-colors duration-150 cursor-pointer truncate',
                              btn.btnClass,
                              btn.status === row.status &&
                                'ring-1 ring-inset ring-black/15'
                            )}
                          >
                            {language === 'bn' ? btn.labelBn : btn.labelEn}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
