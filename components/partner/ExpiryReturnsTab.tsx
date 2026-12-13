'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, FileText, Printer } from 'lucide-react';
import {
  formatMpoReturnWhatsAppText,
  groupBatchesForMpoReturnSheet,
  type AnnotatedPharmacyBatch,
  type ExpiryBucket,
} from '@/lib/pharmacy-ops-helpers';
import { cn } from '@/lib/utils';

type ExpiryFilterKey =
  | 'RETURN_WINDOW_90_120'
  | 'URGENT_60_90'
  | 'CLEARANCE_UNDER_60'
  | 'EXPIRED'
  | 'ALL_ACTIVE';

export interface ExpiryReturnsTabProps {
  language: 'bn' | 'en';
  shopName: string;
  partnerCode: string;
  batches: AnnotatedPharmacyBatch[];
  onUpdateReturnStatus: (
    batchIds: string[],
    returnStatus: 'ACTIVE' | 'RETURN_CLAIMED' | 'CLEARED'
  ) => Promise<void>;
}

function getBucketBadge(bucket: ExpiryBucket, language: 'bn' | 'en') {
  switch (bucket) {
    case 'EXPIRED':
      return {
        label: language === 'bn' ? 'মেয়াদোত্তীর্ণ' : 'Expired',
        cls: 'bg-red-50/90 text-[#C53030]',
      };
    case 'CLEARANCE_UNDER_60':
      return {
        label: language === 'bn' ? '<৬০ দিন ঝুঁকি' : '<60d Risk',
        cls: 'bg-red-50/90 text-[#C53030]',
      };
    case 'URGENT_60_90':
      return {
        label: language === 'bn' ? '৬০–৯০ দিন জরুরি' : '60–90d Urgent',
        cls: 'bg-amber-50/90 text-[#B46914]',
      };
    case 'RETURN_WINDOW_90_120':
      return {
        label: language === 'bn' ? '৯০–১২০ দিন রিটার্ন' : '90–120d Return',
        cls: 'bg-sky-50/90 text-[#0369A1]',
      };
    default:
      return {
        label: language === 'bn' ? 'সচল' : 'Healthy',
        cls: 'bg-emerald-50/90 text-[#157F4B]',
      };
  }
}

export function ExpiryReturnsTab({
  language,
  shopName,
  partnerCode,
  batches,
  onUpdateReturnStatus,
}: ExpiryReturnsTabProps) {
  const [activeFilter, setActiveFilter] = useState<ExpiryFilterKey>(
    'RETURN_WINDOW_90_120'
  );
  const [showReturnSheet, setShowReturnSheet] = useState(false);
  const [copiedMfg, setCopiedMfg] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<string[]>([]);

  const counts = useMemo(() => {
    const activeOnly = batches.filter(
      (b) => String(b.return_status || 'ACTIVE').toUpperCase() === 'ACTIVE'
    );
    return {
      RETURN_WINDOW_90_120: activeOnly.filter(
        (b) => b.expiryBucket === 'RETURN_WINDOW_90_120'
      ).length,
      URGENT_60_90: activeOnly.filter((b) => b.expiryBucket === 'URGENT_60_90')
        .length,
      CLEARANCE_UNDER_60: activeOnly.filter(
        (b) => b.expiryBucket === 'CLEARANCE_UNDER_60'
      ).length,
      EXPIRED: batches.filter((b) => b.expiryBucket === 'EXPIRED').length,
      ALL_ACTIVE: activeOnly.length,
    };
  }, [batches]);

  const filteredBatches = useMemo(() => {
    if (activeFilter === 'ALL_ACTIVE') {
      return batches.filter(
        (b) => String(b.return_status || 'ACTIVE').toUpperCase() === 'ACTIVE'
      );
    }
    if (activeFilter === 'EXPIRED') {
      return batches.filter((b) => b.expiryBucket === 'EXPIRED');
    }
    return batches.filter(
      (b) =>
        b.expiryBucket === activeFilter &&
        String(b.return_status || 'ACTIVE').toUpperCase() === 'ACTIVE'
    );
  }, [batches, activeFilter]);

  const mpoReturnGroups = useMemo(
    () => groupBatchesForMpoReturnSheet(batches),
    [batches]
  );

  const filterPills: {
    key: ExpiryFilterKey;
    labelEn: string;
    labelBn: string;
    count: number;
  }[] = [
    {
      key: 'RETURN_WINDOW_90_120',
      labelEn: '90–120d',
      labelBn: '৯০–১২০ দিন',
      count: counts.RETURN_WINDOW_90_120,
    },
    {
      key: 'URGENT_60_90',
      labelEn: '60–90d',
      labelBn: '৬০–৯০ দিন',
      count: counts.URGENT_60_90,
    },
    {
      key: 'CLEARANCE_UNDER_60',
      labelEn: '<60d',
      labelBn: '<৬০ দিন',
      count: counts.CLEARANCE_UNDER_60,
    },
    {
      key: 'EXPIRED',
      labelEn: 'Expired',
      labelBn: 'মেয়াদোত্তীর্ণ',
      count: counts.EXPIRED,
    },
    {
      key: 'ALL_ACTIVE',
      labelEn: 'All',
      labelBn: 'সব',
      count: counts.ALL_ACTIVE,
    },
  ];

  const handleMarkStatus = async (
    batchIds: string[],
    nextStatus: 'ACTIVE' | 'RETURN_CLAIMED' | 'CLEARED'
  ) => {
    setBusyIds((prev) => [...prev, ...batchIds]);
    try {
      await onUpdateReturnStatus(batchIds, nextStatus);
    } finally {
      setBusyIds((prev) => prev.filter((id) => !batchIds.includes(id)));
    }
  };

  const handleCopyWhatsApp = async (
    group: ReturnType<typeof groupBatchesForMpoReturnSheet>[number]
  ) => {
    const text = formatMpoReturnWhatsAppText(
      group,
      shopName,
      partnerCode,
      language
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMfg(group.manufacturer);
      window.setTimeout(() => setCopiedMfg(null), 2200);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="space-y-6">
      {/* Segmented Filter Rail + Tonal MPO Return Sheet Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-0.5 bg-neutral-100/80 p-1 rounded-xl self-start">
          {filterPills.map((pill) => {
            const isActive = activeFilter === pill.key && !showReturnSheet;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => {
                  setActiveFilter(pill.key);
                  setShowReturnSheet(false);
                }}
                className={cn(
                  'h-7 px-3 rounded-lg text-xs transition-all duration-150 whitespace-nowrap cursor-pointer tabular-nums',
                  isActive
                    ? 'bg-white text-neutral-950 font-medium shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'text-neutral-500 hover:text-neutral-900 font-normal'
                )}
              >
                {language === 'bn' ? pill.labelBn : pill.labelEn} ({pill.count})
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowReturnSheet((prev) => !prev)}
          className={cn(
            'h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer shrink-0 whitespace-nowrap tabular-nums self-start sm:self-auto',
            showReturnSheet
              ? 'bg-emerald-50 text-[#143D2B]'
              : 'bg-neutral-100 hover:bg-neutral-200/70 text-neutral-800'
          )}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>
            {language === 'bn'
              ? `MPO রিটার্ন শিট (${mpoReturnGroups.length})`
              : `MPO Return Sheet (${mpoReturnGroups.length})`}
          </span>
        </button>
      </div>

      {/* =====================================================================
          VIEW SWITCH (SUBTLE 150ms FADE VIA KEY)
         ===================================================================== */}
      <div
        key={showReturnSheet ? 'return_sheet' : activeFilter}
        className="animate-in fade-in slide-in-from-bottom-1 duration-150 motion-reduce:animate-none"
      >
        {showReturnSheet ? (
          /* ===================================================================
             VIEW A: MPO RETURN SHEET GROUPED BY MANUFACTURER
             =================================================================== */
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  {language === 'bn'
                    ? 'কোম্পানি অনুযায়ী MPO রিটার্ন শিট'
                    : 'MPO Return Sheet by Manufacturer'}
                </h3>
                <p className="text-xs text-neutral-500 mt-1">
                  {language === 'bn'
                    ? '৬০–১২০ দিনের মধ্যে মেয়াদ শেষ হবে এমন সক্রিয় ব্যাচগুলো আলাদা করা হয়েছে।'
                    : 'Eligible 60–120 day return-window batches grouped for distributor pickup.'}
                </p>
              </div>
              {mpoReturnGroups.length > 0 && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-7 px-2.5 rounded-md text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer print:hidden"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
                </button>
              )}
            </div>

            {mpoReturnGroups.length === 0 ? (
              <div className="bg-neutral-50/60 rounded-xl py-10 px-4 text-center text-xs text-neutral-400">
                {language === 'bn'
                  ? 'এই মুহূর্তে ৬০–১২০ দিনের রিটার্ন তালিকায় কোনো ব্যাচ নেই।'
                  : 'No active batches currently in the 60–120 day MPO return window.'}
              </div>
            ) : (
              <div className="space-y-6">
                {mpoReturnGroups.map((group) => {
                  const isGroupBusy = group.batchIds.some((id) =>
                    busyIds.includes(id)
                  );
                  const isCopied = copiedMfg === group.manufacturer;

                  return (
                    <div key={group.manufacturer} className="space-y-2">
                      <div className="bg-neutral-50/80 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-neutral-900">
                            {group.manufacturer}
                          </h4>
                          <p className="text-xs text-neutral-500 tabular-nums">
                            {language === 'bn'
                              ? `${group.items.length}টি ব্যাচ · মোট ${group.totalQty} ইউনিট`
                              : `${group.items.length} batches · ${group.totalQty} total units`}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1 print:hidden">
                          <button
                            type="button"
                            onClick={() => void handleCopyWhatsApp(group)}
                            className="h-7 px-2.5 rounded-md text-neutral-600 hover:text-neutral-900 hover:bg-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-[#157F4B]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-neutral-400" />
                            )}
                            <span>
                              {isCopied
                                ? language === 'bn'
                                  ? 'কপি হয়েছে'
                                  : 'Copied'
                                : language === 'bn'
                                  ? 'WhatsApp কপি'
                                  : 'Copy for WhatsApp'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isGroupBusy}
                            onClick={() =>
                              void handleMarkStatus(
                                group.batchIds,
                                'RETURN_CLAIMED'
                              )
                            }
                            className="h-7 px-2.5 rounded-md text-neutral-600 hover:text-emerald-800 hover:bg-emerald-50 text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer disabled:opacity-60"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              {language === 'bn'
                                ? 'রিটার্ন ক্লেইম সম্পন্ন'
                                : 'Mark Return Claimed'}
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="text-[11px] font-medium uppercase tracking-wider text-neutral-400 border-b border-neutral-100">
                            <tr>
                              <th className="py-2.5 pr-4 font-medium">
                                {language === 'bn' ? 'ঔষধ' : 'Medicine'}
                              </th>
                              <th className="py-2.5 px-4 font-medium">
                                {language === 'bn' ? 'মাত্রা' : 'Strength'}
                              </th>
                              <th className="py-2.5 px-4 font-medium">
                                {language === 'bn' ? 'ব্যাচ নং' : 'Batch No.'}
                              </th>
                              <th className="py-2.5 px-4 font-medium">
                                {language === 'bn' ? 'মেয়াদ' : 'Expiry'}
                              </th>
                              <th className="py-2.5 pl-4 font-medium text-right">
                                {language === 'bn' ? 'পরিমাণ' : 'Qty'}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-100">
                            {group.items.map((item) => (
                              <tr
                                key={item.id}
                                className="hover:bg-neutral-50/60 transition-colors duration-150"
                              >
                                <td className="py-3 pr-4 font-medium text-neutral-900">
                                  {item.brand_name}
                                </td>
                                <td className="py-3 px-4 text-neutral-600 tabular-nums">
                                  {item.strength || '—'}
                                </td>
                                <td className="py-3 px-4 font-mono text-neutral-600 tabular-nums">
                                  {item.batch_no || '—'}
                                </td>
                                <td className="py-3 px-4 tabular-nums text-neutral-900">
                                  {item.expiry_date || '—'}
                                  {item.daysToExpiry !== null && (
                                    <span
                                      className={cn(
                                        'ml-1.5 text-[11px] font-medium',
                                        item.expiryBucket === 'URGENT_60_90'
                                          ? 'text-[#B46914]'
                                          : 'text-[#0369A1]'
                                      )}
                                    >
                                      ({item.daysToExpiry}d)
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 pl-4 text-right font-medium tabular-nums text-neutral-900">
                                  {item.quantity} {item.unit_type}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* ===================================================================
             VIEW B: BORDERLESS MODERN TABLE (STACKED ON MOBILE <768px)
             =================================================================== */
          <div>
            {filteredBatches.length === 0 ? (
              <div className="bg-neutral-50/60 rounded-xl py-10 px-4 text-center text-xs text-neutral-400">
                {language === 'bn'
                  ? 'এই বিভাগে কোনো ব্যাচ নেই।'
                  : 'No batches in this expiry window.'}
              </div>
            ) : (
              <div>
                {/* Desktop Borderless Modern Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[11px] font-medium uppercase tracking-wider text-neutral-400 border-b border-neutral-100">
                      <tr>
                        <th className="py-2.5 pr-4 font-medium">
                          {language === 'bn'
                            ? 'ঔষধ ও কোম্পানি'
                            : 'Medicine & Manufacturer'}
                        </th>
                        <th className="py-2.5 px-4 font-medium">
                          {language === 'bn' ? 'ব্যাচ' : 'Batch'}
                        </th>
                        <th className="py-2.5 px-4 font-medium">
                          {language === 'bn' ? 'মেয়াদ' : 'Expiry'}
                        </th>
                        <th className="py-2.5 px-4 font-medium">
                          {language === 'bn' ? 'পরিমাণ' : 'Qty'}
                        </th>
                        <th className="py-2.5 px-4 font-medium">
                          {language === 'bn' ? 'উইন্ডো' : 'Window'}
                        </th>
                        <th className="py-2.5 pl-4 font-medium text-right">
                          {language === 'bn' ? 'অ্যাকশন' : 'Actions'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {filteredBatches.map((batch) => {
                        const badge = getBucketBadge(batch.expiryBucket, language);
                        const isBusy = busyIds.includes(batch.id);

                        return (
                          <tr
                            key={batch.id}
                            className="hover:bg-neutral-50/60 transition-colors duration-150"
                          >
                            <td className="py-3.5 pr-4">
                              <p className="text-sm font-medium text-neutral-900">
                                {batch.brand_name}{' '}
                                {batch.strength && (
                                  <span className="text-neutral-500 font-normal tabular-nums">
                                    {batch.strength}
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-neutral-500 mt-0.5">
                                {batch.manufacturer ||
                                  (language === 'bn'
                                    ? 'কোম্পানি অনির্দিষ্ট'
                                    : 'Manufacturer N/A')}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 font-mono text-xs text-neutral-600 tabular-nums whitespace-nowrap">
                              {batch.batch_no || '—'}
                            </td>
                            <td className="py-3.5 px-4 tabular-nums whitespace-nowrap">
                              <span className="text-neutral-900 font-medium">
                                {batch.expiry_date || 'N/A'}
                              </span>
                              {batch.daysToExpiry !== null && (
                                <span className="ml-1.5 text-neutral-400">
                                  ({batch.daysToExpiry}d)
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 font-medium text-neutral-900 tabular-nums whitespace-nowrap">
                              {batch.quantity} {batch.unit_type}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span
                                className={cn(
                                  'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium',
                                  badge.cls
                                )}
                              >
                                {badge.label}
                              </span>
                            </td>
                            <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1">
                                {batch.return_status !== 'RETURN_CLAIMED' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleMarkStatus(
                                        [batch.id],
                                        'RETURN_CLAIMED'
                                      )
                                    }
                                    className="h-7 px-2.5 rounded-md text-xs font-medium text-neutral-500 hover:text-emerald-800 hover:bg-emerald-50 transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60"
                                  >
                                    {language === 'bn'
                                      ? 'রিটার্ন ক্লেইম'
                                      : 'Return Claimed'}
                                  </button>
                                )}
                                {batch.return_status !== 'CLEARED' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleMarkStatus(
                                        [batch.id],
                                        'CLEARED'
                                      )
                                    }
                                    className="h-7 px-2.5 rounded-md text-xs font-medium text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60"
                                  >
                                    {language === 'bn' ? 'ক্লিয়ার্ড' : 'Cleared'}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile (<768px) Borderless Stacked Rows */}
                <div className="md:hidden divide-y divide-neutral-100">
                  {filteredBatches.map((batch) => {
                    const badge = getBucketBadge(batch.expiryBucket, language);
                    const isBusy = busyIds.includes(batch.id);

                    return (
                      <div key={batch.id} className="py-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-neutral-900">
                              {batch.brand_name}{' '}
                              {batch.strength && (
                                <span className="text-neutral-500 font-normal tabular-nums">
                                  {batch.strength}
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-neutral-500 mt-0.5">
                              {batch.manufacturer ||
                                (language === 'bn'
                                  ? 'কোম্পানি অনির্দিষ্ট'
                                  : 'Manufacturer N/A')}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0',
                              badge.cls
                            )}
                          >
                            {badge.label}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                          <div>
                            <span className="block text-[10px] uppercase tracking-wider text-neutral-400">
                              {language === 'bn' ? 'ব্যাচ' : 'Batch'}
                            </span>
                            <span className="font-mono text-neutral-600">
                              {batch.batch_no || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[10px] uppercase tracking-wider text-neutral-400">
                              {language === 'bn' ? 'মেয়াদ' : 'Expiry'}
                            </span>
                            <span className="text-neutral-900 font-medium">
                              {batch.expiry_date || 'N/A'}
                              {batch.daysToExpiry !== null && (
                                <span className="text-neutral-400 font-normal">
                                  {' '}
                                  ({batch.daysToExpiry}d)
                                </span>
                              )}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="block text-[10px] uppercase tracking-wider text-neutral-400">
                              {language === 'bn' ? 'পরিমাণ' : 'Qty'}
                            </span>
                            <span className="font-medium text-neutral-900">
                              {batch.quantity} {batch.unit_type}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-1 pt-0.5">
                          {batch.return_status !== 'RETURN_CLAIMED' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleMarkStatus(
                                  [batch.id],
                                  'RETURN_CLAIMED'
                                )
                              }
                              className="h-7 px-2.5 rounded-md text-xs font-medium text-neutral-500 hover:text-emerald-800 hover:bg-emerald-50 transition-colors duration-150 cursor-pointer disabled:opacity-60"
                            >
                              {language === 'bn'
                                ? 'রিটার্ন ক্লেইম'
                                : 'Return Claimed'}
                            </button>
                          )}
                          {batch.return_status !== 'CLEARED' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleMarkStatus([batch.id], 'CLEARED')
                              }
                              className="h-7 px-2.5 rounded-md text-xs font-medium text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors duration-150 cursor-pointer disabled:opacity-60"
                            >
                              {language === 'bn' ? 'ক্লিয়ার্ড' : 'Cleared'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
