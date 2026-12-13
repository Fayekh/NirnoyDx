'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  MapPin,
  PackageCheck,
  Radio,
  Send,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_PATIENT_COORDS,
  computeHaversineDistanceMeters,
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
  activeBadgeClass: string;
  dotClass: string;
}[] = [
  {
    status: 'ENOUGH',
    labelBn: 'পর্যাপ্ত আছে',
    labelEn: 'In Stock',
    ttlBn: '৬ ঘণ্টা',
    ttlEn: '6h',
    btnClass:
      'bg-emerald-50 hover:bg-emerald-100 text-[#143D2B] border-emerald-200',
    activeBadgeClass: 'bg-emerald-50 text-[#157F4B] border-emerald-200',
    dotClass: 'bg-[#157F4B]',
  },
  {
    status: 'LOW',
    labelBn: 'অল্প আছে',
    labelEn: 'Low Stock',
    ttlBn: '২৫ মি.',
    ttlEn: '25m',
    btnClass:
      'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200',
    activeBadgeClass: 'bg-amber-50 text-[#B46914] border-amber-200',
    dotClass: 'bg-[#B46914]',
  },
  {
    status: 'OUT',
    labelBn: 'নেই',
    labelEn: 'Out of Stock',
    ttlBn: '৮ ঘণ্টা',
    ttlEn: '8h',
    btnClass: 'bg-red-50 hover:bg-red-100 text-red-700 border-red-200',
    activeBadgeClass: 'bg-red-50 text-[#C53030] border-red-200',
    dotClass: 'bg-[#C53030]',
  },
  {
    status: 'ALT_AVAILABLE',
    labelBn: 'বিকল্প আছে',
    labelEn: 'Alt Available',
    ttlBn: '৬ ঘণ্টা',
    ttlEn: '6h',
    btnClass: 'bg-sky-50 hover:bg-sky-100 text-sky-800 border-sky-200',
    activeBadgeClass: 'bg-sky-50 text-[#0369A1] border-sky-200',
    dotClass: 'bg-[#0369A1]',
  },
];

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

  return (
    <div className="space-y-6">
      {/* =====================================================================
          SECTION 1: COMPACT 30-MINUTE STOCK HOLDS STRIP / ROWS
         ===================================================================== */}
      {activeHolds.length === 0 ? (
        <div className="py-2.5 px-3.5 bg-neutral-50 border border-neutral-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs text-neutral-600 tracking-normal">
            <BookmarkCheck className="w-4 h-4 text-[#143D2B] shrink-0" />
            <span className="font-medium text-neutral-900 tabular-nums">
              {language === 'bn'
                ? '৩০-মিনিট হোল্ড রিকোয়েস্ট (0)'
                : '30-Min Stock Holds (0)'}
            </span>
            <span className="text-neutral-400">—</span>
            <span>
              {language === 'bn' ? 'কোনো সক্রিয় হোল্ড নেই' : 'No active holds'}
            </span>
          </div>

          {recentClosedHolds.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {recentClosedHolds.map((h) => (
                <span
                  key={h.id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-neutral-200 text-[11px] text-neutral-600 tabular-nums tracking-normal"
                >
                  <span className="font-mono font-semibold text-neutral-900">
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
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2 tracking-normal">
              <BookmarkCheck className="w-4 h-4 text-[#143D2B]" />
              <span className="tabular-nums">
                {language === 'bn'
                  ? `৩০-মিনিট হোল্ড রিকোয়েস্ট (${activeHolds.length})`
                  : `30-Min Stock Holds (${activeHolds.length})`}
              </span>
            </h3>

            {recentClosedHolds.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {recentClosedHolds.slice(0, 3).map((h) => (
                  <span
                    key={h.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-50 border border-neutral-200 text-[11px] text-neutral-600 tabular-nums tracking-normal"
                  >
                    <span className="font-mono font-semibold text-neutral-900">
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

          <div className="border border-neutral-200 rounded-lg divide-y divide-neutral-200 bg-white overflow-hidden">
            {activeHolds.map((hold) => {
              const remMins = computeRemainingMinutes(hold.expires_at, nowTick);
              const isBusy = respondingHoldIds.includes(hold.id);
              const isConfirmed = hold.status === 'CONFIRMED';

              return (
                <div
                  key={hold.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-neutral-50/80 transition-colors duration-150"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-lg bg-neutral-900 text-white font-mono text-xs font-semibold tabular-nums tracking-normal">
                        {hold.pickup_code}
                      </span>
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full text-[11px] font-medium border tracking-normal',
                          isConfirmed
                            ? 'bg-emerald-50 text-[#157F4B] border-emerald-200'
                            : 'bg-amber-50 text-[#B46914] border-amber-200'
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
                      <span className="text-sm font-semibold text-neutral-900">
                        {hold.brand_name}{' '}
                        {hold.strength && (
                          <span className="text-neutral-600 font-medium tabular-nums">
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

                  <div className="flex items-center gap-2 shrink-0">
                    {!isConfirmed ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void onRespondHold(hold.id, 'CONFIRMED')
                          }
                          className="h-7 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#143D2B] text-xs font-medium tracking-normal inline-flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60"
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
                          className="h-7 px-2.5 rounded-lg bg-neutral-50 hover:bg-red-50 border border-neutral-200 hover:border-red-200 text-neutral-700 hover:text-red-700 text-xs font-medium tracking-normal inline-flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60"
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
                          className="h-7 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#157F4B] text-xs font-medium tracking-normal inline-flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60"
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
                          className="h-7 px-2.5 rounded-lg bg-neutral-50 hover:bg-red-50 border border-neutral-200 hover:border-red-200 text-neutral-700 hover:text-red-700 text-xs font-medium tracking-normal transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60"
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
          SECTION 2: OPERATIONAL 2-COLUMN SPLIT (5 / 7 COLS ON DESKTOP)
         ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT (5 COLS): ACTIVE REQUESTS */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2 tracking-normal">
              <span className="h-2 w-2 rounded-full bg-[#157F4B] shrink-0" />
              <span className="tabular-nums">
                {language === 'bn'
                  ? `সক্রিয় রিকোয়েস্ট (${groupedIncoming.length})`
                  : `Active Requests (${groupedIncoming.length})`}
              </span>
            </h3>
          </div>

          {groupedIncoming.length === 0 ? (
            <div className="border border-dashed border-neutral-200 rounded-lg py-8 px-4 text-center">
              <Radio className="w-4 h-4 text-neutral-400 mx-auto mb-1.5" />
              <p className="text-xs font-medium text-neutral-500">
                {language === 'bn'
                  ? 'এই মুহূর্তে কোনো অপেক্ষমাণ রিকোয়েস্ট নেই'
                  : 'No pending stock requests right now'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {groupedIncoming.map((group) => {
                if (group.kind === 'BATCH') {
                  const patientDist = computeHaversineDistanceMeters(
                    shopLat,
                    shopLng,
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

                  return (
                    <div
                      key={`batch-${group.batchId}`}
                      className="bg-white rounded-lg p-3.5 border border-neutral-200 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#143D2B] tracking-normal">
                            <ClipboardList className="w-3.5 h-3.5" />
                            <span className="tabular-nums">
                              {language === 'bn'
                                ? `প্রেসক্রিপশন তালিকা (${group.rows.length}টি)`
                                : `Prescription (${group.rows.length} items)`}
                            </span>
                          </span>
                          <div className="flex items-center gap-2 text-xs text-neutral-500 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-neutral-400" />
                              {formatDistanceLabel(patientDist, language)}
                            </span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-neutral-400" />
                              {remMins}m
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
                          className="h-7 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#157F4B] border border-emerald-200 text-xs font-medium tracking-normal transition-colors duration-150 cursor-pointer disabled:opacity-60"
                        >
                          {language === 'bn' ? 'সবগুলো আছে' : 'All Available'}
                        </button>
                      </div>

                      <div className="divide-y divide-neutral-200 border border-neutral-200 rounded-lg overflow-hidden">
                        {group.rows.map((row) => {
                          const picked = draftMap[row.id];
                          return (
                            <div
                              key={row.id}
                              className="p-2.5 bg-white flex flex-col gap-2"
                            >
                              <p className="text-xs font-medium text-neutral-900 truncate">
                                {row.brand_name_snapshot}{' '}
                                <span className="text-neutral-500 tabular-nums">
                                  {row.strength_snapshot}
                                </span>
                              </p>
                              <div className="grid grid-cols-4 gap-1">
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
                                        'h-7 px-2 rounded-lg border text-xs font-medium tracking-normal transition-colors duration-150 cursor-pointer whitespace-nowrap',
                                        isPicked
                                          ? 'bg-emerald-50 text-[#143D2B] border-emerald-300'
                                          : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100'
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
                          'w-full h-9 px-3.5 rounded-lg text-sm font-medium tracking-normal inline-flex items-center justify-center gap-2 transition-colors duration-150 active:scale-[0.98]',
                          pickedCount === 0 || isSubmittingBatch
                            ? 'bg-neutral-100 text-neutral-400 border border-neutral-200 cursor-not-allowed'
                            : 'bg-white border border-neutral-300 text-neutral-800 hover:bg-neutral-50 cursor-pointer'
                        )}
                      >
                        <Send className="w-3.5 h-3.5" />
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
                const remMins = computeRemainingMinutes(row.expires_at, nowTick);

                return (
                  <div
                    key={row.id}
                    className="bg-white rounded-lg p-3.5 border border-neutral-200 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-neutral-900">
                          {row.brand_name_snapshot}{' '}
                          <span className="text-neutral-600 font-medium tabular-nums">
                            {row.strength_snapshot}
                          </span>
                        </p>
                        {row.generic_name_snapshot && (
                          <p className="text-xs text-neutral-500">
                            {row.generic_name_snapshot}
                          </p>
                        )}
                      </div>
                      <div className="text-right text-xs text-neutral-500 tabular-nums shrink-0">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-neutral-400" />
                          {formatDistanceLabel(patientDist, language)}
                        </span>
                        <span className="block">{remMins}m</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {PARTNER_RESPONSE_BUTTONS.map((btn) => (
                        <button
                          key={btn.status}
                          type="button"
                          onClick={() => void onRespondSinglePing(row, btn.status)}
                          className={cn(
                            'h-7 px-2.5 rounded-lg border text-xs font-medium tracking-normal transition-colors duration-150 active:scale-[0.98] cursor-pointer text-center',
                            btn.btnClass
                          )}
                        >
                          {language === 'bn' ? btn.labelBn : btn.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT (7 COLS): ANSWERED MEDICINES (FLAT DIVIDED LIST) */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2 tracking-normal">
              <CheckCircle2 className="w-4 h-4 text-[#157F4B]" />
              <span className="tabular-nums">
                {language === 'bn'
                  ? `উত্তর দেওয়া ঔষধ (${answeredMedicines.length})`
                  : `Answered medicines (${answeredMedicines.length})`}
              </span>
            </h3>
          </div>

          {answeredMedicines.length === 0 ? (
            <div className="border border-dashed border-neutral-200 rounded-lg py-8 px-4 text-center text-xs text-neutral-500">
              {language === 'bn'
                ? 'কোনো সক্রিয় উত্তর নেই'
                : 'No active answered medicines'}
            </div>
          ) : (
            <div className="border border-neutral-200 rounded-lg bg-white divide-y divide-neutral-200 max-h-[420px] overflow-y-auto">
              {answeredMedicines.map((row) => {
                const btnMeta = PARTNER_RESPONSE_BUTTONS.find(
                  (b) => b.status === row.status
                );
                const remMins = computeRemainingMinutes(row.expires_at, nowTick);
                const isEditing = editingAnsweredId === row.id;

                return (
                  <div
                    key={row.id}
                    className="px-3.5 py-2.5 hover:bg-neutral-50/80 transition-colors duration-150 space-y-2"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-neutral-900 sm:truncate">
                          {row.brand_name_snapshot}{' '}
                          <span className="text-neutral-600 font-normal tabular-nums">
                            {row.strength_snapshot}
                          </span>
                        </p>
                        <p className="text-xs text-neutral-500 tabular-nums">
                          {formatCompactTtl(remMins, language)}
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                        {btnMeta && (
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border tracking-normal',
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
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setEditingAnsweredId(isEditing ? null : row.id)
                          }
                          className="h-7 px-2.5 rounded-lg bg-neutral-50 border border-neutral-200 text-neutral-700 hover:bg-neutral-100 hover:border-neutral-300 text-xs font-medium tracking-normal transition-colors duration-150 active:scale-[0.98] cursor-pointer"
                        >
                          {language === 'bn' ? 'পরিবর্তন' : 'Change Status'}
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                        {PARTNER_RESPONSE_BUTTONS.map((btn) => (
                          <button
                            key={btn.status}
                            type="button"
                            onClick={() => {
                              setEditingAnsweredId(null);
                              void onRespondSinglePing(row, btn.status);
                            }}
                            className={cn(
                              'h-7 px-2.5 rounded-lg border text-xs font-medium tracking-normal transition-colors duration-150 cursor-pointer',
                              btn.btnClass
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
