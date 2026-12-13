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
import { motion, AnimatePresence } from 'motion/react';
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
}[] = [
  {
    status: 'ENOUGH',
    labelBn: '🟢 পর্যাপ্ত আছে',
    labelEn: '🟢 In Stock',
    ttlBn: '৬ ঘণ্টা',
    ttlEn: '6h',
    btnClass:
      'bg-[#DFF5E8] hover:bg-[#ccecd9] text-[#157F4B] border-[#B9E6CC]',
    activeBadgeClass: 'bg-[#DFF5E8] text-[#157F4B] border-[#B9E6CC]',
  },
  {
    status: 'LOW',
    labelBn: '🟡 অল্প আছে',
    labelEn: '🟡 Low Stock',
    ttlBn: '২৫ মি.',
    ttlEn: '25m',
    btnClass:
      'bg-[#FBF0D1] hover:bg-[#f5e4b5] text-[#B46914] border-[#EDD096]',
    activeBadgeClass: 'bg-[#FBF0D1] text-[#B46914] border-[#EDD096]',
  },
  {
    status: 'OUT',
    labelBn: '🔴 নেই',
    labelEn: '🔴 Out of Stock',
    ttlBn: '৮ ঘণ্টা',
    ttlEn: '8h',
    btnClass:
      'bg-[#FDE2E2] hover:bg-[#f9cece] text-[#C53030] border-[#F5B7B7]',
    activeBadgeClass: 'bg-[#FDE2E2] text-[#C53030] border-[#F5B7B7]',
  },
  {
    status: 'ALT_AVAILABLE',
    labelBn: '🔄 বিকল্প আছে',
    labelEn: '🔄 Alt Available',
    ttlBn: '৬ ঘণ্টা',
    ttlEn: '6h',
    btnClass:
      'bg-[#E0F2FE] hover:bg-[#bae6fd] text-[#0369A1] border-[#BAE6FD]',
    activeBadgeClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
  },
];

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
    <div className="space-y-5">
      {/* =====================================================================
          SECTION 1: INCOMING 30-MINUTE STOCK HOLDS
         ===================================================================== */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[13px] font-bold text-[#111815] flex items-center gap-2">
            <BookmarkCheck className="w-4 h-4 text-[#133829]" />
            <span>
              {language === 'bn'
                ? `৩০-মিনিট হোল্ড রিকোয়েস্ট (${activeHolds.length})`
                : `30-Min Stock Holds (${activeHolds.length})`}
            </span>
          </h3>
        </div>

        {activeHolds.length === 0 ? (
          <div className="bg-[#F4F6F4] rounded-2xl p-4 border border-[#E4EAE6] text-center">
            <p className="text-[13px] font-medium text-[#53645C]">
              {language === 'bn'
                ? 'এই মুহূর্তে কোনো সক্রিয় স্টক হোল্ড নেই'
                : 'No active 30-minute stock holds'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <AnimatePresence mode="popLayout">
              {activeHolds.map((hold) => {
                const remMins = computeRemainingMinutes(hold.expires_at, nowTick);
                const isBusy = respondingHoldIds.includes(hold.id);
                const isConfirmed = hold.status === 'CONFIRMED';

                return (
                  <motion.div
                    key={hold.id}
                    layout
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    className={cn(
                      'bg-white rounded-2xl p-4 border space-y-3',
                      isConfirmed ? 'border-[#157F4B]/40' : 'border-[#133829]/30'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-lg bg-[#133829] text-white font-mono text-[13px] font-bold tabular-nums">
                            {hold.pickup_code}
                          </span>
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[11px] font-semibold border',
                              isConfirmed
                                ? 'bg-[#DFF5E8] text-[#157F4B] border-[#B9E6CC]'
                                : 'bg-[#EAF0EC] text-[#133829] border-[#C8D4CE]'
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
                        </div>

                        <p className="text-[15px] font-bold text-[#111815] leading-snug">
                          {hold.brand_name}{' '}
                          {hold.strength && (
                            <span className="text-[#133829] font-semibold tabular-nums">
                              {hold.strength}
                            </span>
                          )}
                        </p>
                        <p className="text-[12px] text-[#53645C] tabular-nums">
                          {language === 'bn'
                            ? `পরিমাণ: ${hold.quantity ?? 1} · বাকি ${remMins} মি.`
                            : `Qty: ${hold.quantity ?? 1} · ${remMins}m left`}
                        </p>
                      </div>

                      <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#53645C] tabular-nums shrink-0">
                        <Clock className="w-3.5 h-3.5 text-[#133829]" />
                        {remMins}m
                      </span>
                    </div>

                    {hold.requires_prescription && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#FBF0D1] border border-[#EDD096] text-[#B46914] text-[11.5px] font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {language === 'bn'
                            ? 'পিকআপে প্রেসক্রিপশন যাচাই আবশ্যক'
                            : 'Rx Required at Pickup'}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {!isConfirmed ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void onRespondHold(hold.id, 'CONFIRMED')
                            }
                            className="flex-1 py-2 px-3 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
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
                            className="py-2 px-3 rounded-xl bg-[#FDE2E2] hover:bg-[#f9cece] text-[#C53030] border border-[#F5B7B7] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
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
                            className="flex-1 py-2 px-3 rounded-xl bg-[#157F4B] hover:bg-[#11683D] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            <span>
                              {language === 'bn'
                                ? 'সংগ্রহ সম্পন্ন'
                                : 'Picked Up'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void onRespondHold(hold.id, 'REJECTED_OUT')
                            }
                            className="py-2 px-3 rounded-xl bg-[#F4F6F4] hover:bg-[#FDE2E2] text-[#53645C] hover:text-[#C53030] border border-[#E4EAE6] text-[12px] font-semibold transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {language === 'bn' ? 'স্টক নেই' : 'Out of Stock'}
                          </button>
                        </>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}

        {recentClosedHolds.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-0.5">
            {recentClosedHolds.map((h) => (
              <span
                key={h.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F6F4] border border-[#E4EAE6] text-[11px] text-[#53645C] tabular-nums"
              >
                <span className="font-mono font-bold text-[#111815]">
                  {h.pickup_code}
                </span>
                <span>{h.brand_name}</span>
                <span
                  className={cn(
                    'font-semibold',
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

      {/* =====================================================================
          SECTION 2: INCOMING STOCK PINGS & ANSWERED MEDICINES
         ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT 7 COLS: ACTIVE INCOMING REQUESTS */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[13px] font-bold text-[#111815] flex items-center gap-2">
              <Radio className="w-4 h-4 text-[#133829]" />
              <span>
                {language === 'bn'
                  ? `সক্রিয় রিকোয়েস্ট (${groupedIncoming.length})`
                  : `Active Requests (${groupedIncoming.length})`}
              </span>
            </h3>
          </div>

          <AnimatePresence mode="popLayout">
            {groupedIncoming.length === 0 ? (
              <motion.div
                key="empty-incoming"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="bg-[#F4F6F4] rounded-2xl p-5 border border-[#E4EAE6] text-center"
              >
                <p className="text-[13.5px] font-semibold text-[#53645C]">
                  {language === 'bn'
                    ? 'এই মুহূর্তে কোনো অপেক্ষমাণ রিকোয়েস্ট নেই'
                    : 'No pending stock requests right now'}
                </p>
              </motion.div>
            ) : (
              groupedIncoming.map((group) => {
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
                    <motion.div
                      key={`batch-${group.batchId}`}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      className="bg-white rounded-2xl p-4 border-2 border-[#133829]/25 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2.5 flex-wrap">
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#133829]">
                            <ClipboardList className="w-3.5 h-3.5" />
                            <span>
                              {language === 'bn'
                                ? `প্রেসক্রিপশন তালিকা (${group.rows.length}টি)`
                                : `Prescription (${group.rows.length} items)`}
                            </span>
                          </span>
                          <div className="flex items-center gap-2 text-[11.5px] text-[#53645C] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[#133829]" />
                              {formatDistanceLabel(patientDist, language)}
                            </span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-[#133829]" />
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
                          className="px-3 py-1.5 rounded-xl bg-[#DFF5E8] hover:bg-[#ccecd9] text-[#157F4B] border border-[#B9E6CC] text-[12px] font-bold transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {language === 'bn' ? 'সবগুলো আছে' : 'All Available'}
                        </button>
                      </div>

                      <div className="divide-y divide-[#EFF3F0] border border-[#E4EAE6] rounded-xl overflow-hidden">
                        {group.rows.map((row) => {
                          const picked = draftMap[row.id];
                          return (
                            <div
                              key={row.id}
                              className="p-2.5 bg-[#FAFBFA] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-[13.5px] font-bold text-[#111815] truncate">
                                  {row.brand_name_snapshot}{' '}
                                  <span className="text-[#133829] font-semibold tabular-nums">
                                    {row.strength_snapshot}
                                  </span>
                                </p>
                              </div>
                              <div className="grid grid-cols-4 gap-1 shrink-0">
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
                                        'px-2 py-1 rounded-lg border text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap',
                                        isPicked
                                          ? 'bg-[#133829] text-white border-[#133829]'
                                          : 'bg-white text-[#111815] border-[#E4EAE6] hover:bg-[#EAF0EC]'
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
                          'w-full py-2.5 px-4 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors',
                          pickedCount === 0 || isSubmittingBatch
                            ? 'bg-[#DCE2DF] text-[#53645C] cursor-not-allowed'
                            : 'bg-[#133829] hover:bg-[#0e2a1f] text-white cursor-pointer'
                        )}
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>
                          {language === 'bn'
                            ? `উত্তর পাঠান (${pickedCount}/${group.rows.length})`
                            : `Send Reply (${pickedCount}/${group.rows.length})`}
                        </span>
                      </button>
                    </motion.div>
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
                  <motion.div
                    key={row.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    className="bg-white rounded-2xl p-4 border-2 border-[#133829]/20 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[16px] font-bold text-[#111815]">
                          {row.brand_name_snapshot}{' '}
                          <span className="text-[#133829] tabular-nums">
                            {row.strength_snapshot}
                          </span>
                        </p>
                        {row.generic_name_snapshot && (
                          <p className="text-[12px] text-[#64706A]">
                            {row.generic_name_snapshot}
                          </p>
                        )}
                      </div>
                      <div className="text-right text-[11.5px] text-[#53645C] tabular-nums shrink-0">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#133829]" />
                          {formatDistanceLabel(patientDist, language)}
                        </span>
                        <span className="block">{remMins}m</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {PARTNER_RESPONSE_BUTTONS.map((btn) => (
                        <button
                          key={btn.status}
                          type="button"
                          onClick={() => void onRespondSinglePing(row, btn.status)}
                          className={cn(
                            'px-2.5 py-2 rounded-xl border text-[12px] font-semibold transition-colors cursor-pointer text-center',
                            btn.btnClass
                          )}
                        >
                          {language === 'bn' ? btn.labelBn : btn.labelEn}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                );
              })
            )}
          </AnimatePresence>
        </div>

        {/* RIGHT 5 COLS: ANSWERED MEDICINES */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[13px] font-bold text-[#111815] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#157F4B]" />
              <span>
                {language === 'bn'
                  ? `উত্তর দেওয়া ঔষধ (${answeredMedicines.length})`
                  : `Answered medicines (${answeredMedicines.length})`}
              </span>
            </h3>
          </div>

          {answeredMedicines.length === 0 ? (
            <div className="bg-[#F4F6F4] rounded-2xl p-5 border border-[#E4EAE6] text-center text-[13px] text-[#53645C]">
              {language === 'bn'
                ? 'কোনো সক্রিয় উত্তর নেই'
                : 'No active answered medicines'}
            </div>
          ) : (
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-0.5">
              {answeredMedicines.map((row) => {
                const btnMeta = PARTNER_RESPONSE_BUTTONS.find(
                  (b) => b.status === row.status
                );
                const remMins = computeRemainingMinutes(row.expires_at, nowTick);
                const isEditing = editingAnsweredId === row.id;

                return (
                  <div
                    key={row.id}
                    className="bg-[#F4F6F4] rounded-2xl p-3.5 border border-[#E4EAE6] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-bold text-[#111815] truncate">
                          {row.brand_name_snapshot}{' '}
                          <span className="text-[#133829] font-semibold tabular-nums">
                            {row.strength_snapshot}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#64706A] tabular-nums">
                          {remMins >= 1440
                            ? language === 'bn'
                              ? `${Math.round(remMins / 1440)} দিন বাকি`
                              : `${Math.round(remMins / 1440)}d left`
                            : remMins >= 60
                              ? language === 'bn'
                                ? `${Math.round(remMins / 60)} ঘ. বাকি`
                                : `${Math.round(remMins / 60)}h left`
                              : language === 'bn'
                                ? `${remMins} মি. বাকি`
                                : `${remMins}m left`}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {btnMeta && (
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[11px] font-semibold border',
                              btnMeta.activeBadgeClass
                            )}
                          >
                            {language === 'bn'
                              ? btnMeta.labelBn
                              : btnMeta.labelEn}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setEditingAnsweredId(isEditing ? null : row.id)
                          }
                          className="px-2 py-0.5 rounded-lg bg-white border border-[#E4EAE6] text-[11px] font-semibold text-[#133829] hover:bg-[#EAF0EC] cursor-pointer"
                        >
                          {language === 'bn' ? 'পরিবর্তন' : 'Change Status'}
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        {PARTNER_RESPONSE_BUTTONS.map((btn) => (
                          <button
                            key={btn.status}
                            type="button"
                            onClick={() => {
                              setEditingAnsweredId(null);
                              void onRespondSinglePing(row, btn.status);
                            }}
                            className={cn(
                              'px-2 py-1.5 rounded-xl border text-[11.5px] font-semibold cursor-pointer',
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
