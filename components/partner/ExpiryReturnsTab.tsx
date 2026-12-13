'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Copy,
  FileText,
  Printer,
  ShieldAlert,
} from 'lucide-react';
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
        cls: 'bg-[#FDE2E2] text-[#C53030] border-[#F5B7B7]',
      };
    case 'CLEARANCE_UNDER_60':
      return {
        label: language === 'bn' ? '<৬০ দিন ঝুঁকি' : '<60d Risk',
        cls: 'bg-[#FDE2E2] text-[#C53030] border-[#F5B7B7]',
      };
    case 'URGENT_60_90':
      return {
        label: language === 'bn' ? '৬০–৯০ দিন জরুরি' : '60–90d Urgent',
        cls: 'bg-[#FBF0D1] text-[#B46914] border-[#EDD096]',
      };
    case 'RETURN_WINDOW_90_120':
      return {
        label: language === 'bn' ? '৯০–১২০ দিন রিটার্ন' : '90–120d Return',
        cls: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
      };
    default:
      return {
        label: language === 'bn' ? 'সচল' : 'Healthy',
        cls: 'bg-[#DFF5E8] text-[#157F4B] border-[#B9E6CC]',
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
      labelEn: '90–120d Return Window',
      labelBn: '৯০–১২০ দিন রিটার্ন',
      count: counts.RETURN_WINDOW_90_120,
    },
    {
      key: 'URGENT_60_90',
      labelEn: '60–90d Urgent Cutoff',
      labelBn: '৬০–৯০ দিন জরুরি',
      count: counts.URGENT_60_90,
    },
    {
      key: 'CLEARANCE_UNDER_60',
      labelEn: '<60d Clearance Risk',
      labelBn: '<৬০ দিন ঝুঁকি',
      count: counts.CLEARANCE_UNDER_60,
    },
    {
      key: 'EXPIRED',
      labelEn: 'Expired (Quarantine)',
      labelBn: 'মেয়াদোত্তীর্ণ',
      count: counts.EXPIRED,
    },
    {
      key: 'ALL_ACTIVE',
      labelEn: 'All Active',
      labelBn: 'সব সক্রিয়',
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
    <div className="space-y-4">
      {/* Top Action Bar: Filter Pills + 1-Tap MPO Return Sheet Generator */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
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
                  'relative px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors duration-200 whitespace-nowrap cursor-pointer shrink-0 tabular-nums overflow-hidden',
                  isActive
                    ? 'text-white border-[#133829]'
                    : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6] hover:bg-[#EAF0EC]'
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="expiryFilterPillBg"
                    transition={{
                      type: 'spring',
                      stiffness: 420,
                      damping: 34,
                      mass: 0.8,
                    }}
                    className="absolute inset-0 bg-[#133829] rounded-full"
                  />
                )}
                <span className="relative z-10">
                  {language === 'bn' ? pill.labelBn : pill.labelEn} ({pill.count})
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowReturnSheet((prev) => !prev)}
          className={cn(
            'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-[12.5px] font-semibold border transition-colors duration-200 cursor-pointer shrink-0 whitespace-nowrap',
            showReturnSheet
              ? 'bg-[#133829] text-white border-[#133829]'
              : 'bg-[#EAF0EC] hover:bg-[#dce6e0] text-[#133829] border-[#133829]/20'
          )}
        >
          <FileText className="w-4 h-4" />
          <span>
            {language === 'bn'
              ? `MPO রিটার্ন শিট (${mpoReturnGroups.length})`
              : `MPO Return Sheet (${mpoReturnGroups.length})`}
          </span>
        </button>
      </div>

      {/* =====================================================================
          ANIMATED SWITCH BETWEEN MPO RETURN SHEET & FILTERED EXPIRY LIST
         ===================================================================== */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={showReturnSheet ? 'return_sheet' : activeFilter}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.19, ease: [0.22, 1, 0.36, 1] }}
        >
          {showReturnSheet ? (
            <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap px-1">
            <div>
              <h3 className="text-[15px] font-bold text-[#111815]">
                {language === 'bn'
                  ? 'কোম্পানি অনুযায়ী MPO রিটার্ন শিট'
                  : 'MPO Return Sheet by Manufacturer'}
              </h3>
              <p className="text-[12px] text-[#53645C]">
                {language === 'bn'
                  ? '৬০–১২০ দিনের মধ্যে মেয়াদ শেষ হবে এমন সক্রিয় ব্যাচগুলো আলাদা করা হয়েছে।'
                  : 'Eligible 60–120 day return-window batches grouped for distributor pickup.'}
              </p>
            </div>
            {mpoReturnGroups.length > 0 && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E4EAE6] text-[#133829] hover:bg-[#EAF0EC] text-[12px] font-semibold cursor-pointer print:hidden"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'প্রিন্ট করুন' : 'Print'}</span>
              </button>
            )}
          </div>

          {mpoReturnGroups.length === 0 ? (
            <div className="bg-[#F4F6F4] rounded-2xl p-6 border border-[#E4EAE6] text-center text-[13px] text-[#53645C]">
              {language === 'bn'
                ? 'এই মুহূর্তে ৬০–১২০ দিনের রিটার্ন তালিকায় কোনো ব্যাচ নেই।'
                : 'No active batches currently in the 60–120 day MPO return window.'}
            </div>
          ) : (
            <div className="space-y-3">
              {mpoReturnGroups.map((group) => {
                const isGroupBusy = group.batchIds.some((id) =>
                  busyIds.includes(id)
                );
                const isCopied = copiedMfg === group.manufacturer;

                return (
                  <div
                    key={group.manufacturer}
                    className="bg-white rounded-2xl p-4 border border-[#E4EAE6] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-[15px] font-bold text-[#111815]">
                          {group.manufacturer}
                        </h4>
                        <p className="text-[12px] text-[#53645C] tabular-nums">
                          {language === 'bn'
                            ? `${group.items.length}টি ব্যাচ · মোট ${group.totalQty} ইউনিট`
                            : `${group.items.length} batches · ${group.totalQty} total units`}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 print:hidden">
                        <button
                          type="button"
                          onClick={() => void handleCopyWhatsApp(group)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F6F4] hover:bg-[#EAF0EC] text-[#111815] text-[12px] font-semibold cursor-pointer"
                        >
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5 text-[#157F4B]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-[#133829]" />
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-60"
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

                    <div className="overflow-x-auto rounded-xl border border-[#E4EAE6]">
                      <table className="w-full text-left text-[12.5px]">
                        <thead className="bg-[#F4F6F4] text-[#53645C] text-[11px] uppercase tracking-wider">
                          <tr>
                            <th className="px-3 py-2 font-semibold">
                              {language === 'bn' ? 'ঔষধ' : 'Medicine'}
                            </th>
                            <th className="px-3 py-2 font-semibold">
                              {language === 'bn' ? 'মাত্রা' : 'Strength'}
                            </th>
                            <th className="px-3 py-2 font-semibold">
                              {language === 'bn' ? 'ব্যাচ নং' : 'Batch No.'}
                            </th>
                            <th className="px-3 py-2 font-semibold">
                              {language === 'bn' ? 'মেয়াদ' : 'Expiry'}
                            </th>
                            <th className="px-3 py-2 font-semibold text-right">
                              {language === 'bn' ? 'পরিমাণ' : 'Qty'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFF3F0] bg-white">
                          {group.items.map((item) => (
                            <tr key={item.id}>
                              <td className="px-3 py-2 font-bold text-[#111815]">
                                {item.brand_name}
                              </td>
                              <td className="px-3 py-2 text-[#53645C] tabular-nums">
                                {item.strength || '—'}
                              </td>
                              <td className="px-3 py-2 font-mono text-[12px] text-[#111815]">
                                {item.batch_no || '—'}
                              </td>
                              <td className="px-3 py-2 tabular-nums text-[#111815]">
                                {item.expiry_date || '—'}
                                {item.daysToExpiry !== null && (
                                  <span
                                    className={cn(
                                      'ml-1.5 text-[11px] font-semibold',
                                      item.expiryBucket === 'URGENT_60_90'
                                        ? 'text-[#B46914]'
                                        : 'text-[#0369A1]'
                                    )}
                                  >
                                    ({item.daysToExpiry}d)
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-right font-semibold tabular-nums text-[#133829]">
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
           VIEW B: FILTERED EXPIRY BATCH LIST
           =================================================================== */
        <div className="space-y-2.5">
          {filteredBatches.length === 0 ? (
            <div className="bg-[#F4F6F4] rounded-2xl p-6 border border-[#E4EAE6] text-center text-[13px] text-[#53645C]">
              {language === 'bn'
                ? 'এই বিভাগে কোনো ব্যাচ নেই।'
                : 'No batches in this expiry window.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredBatches.map((batch) => {
                const badge = getBucketBadge(batch.expiryBucket, language);
                const isBusy = busyIds.includes(batch.id);
                const isExpired = batch.expiryBucket === 'EXPIRED';

                return (
                  <div
                    key={batch.id}
                    className={cn(
                      'bg-white rounded-2xl p-4 border space-y-2.5',
                      isExpired ? 'border-[#F5B7B7]' : 'border-[#E4EAE6]'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[14.5px] font-bold text-[#111815] truncate">
                          {batch.brand_name}{' '}
                          {batch.strength && (
                            <span className="text-[#133829] font-semibold tabular-nums">
                              {batch.strength}
                            </span>
                          )}
                        </p>
                        <p className="text-[12px] text-[#53645C] truncate">
                          {batch.manufacturer ||
                            (language === 'bn' ? 'কোম্পানি অনির্দিষ্ট' : 'Manufacturer N/A')}
                        </p>
                      </div>

                      <span
                        className={cn(
                          'px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0',
                          badge.cls
                        )}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#53645C] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        {isExpired ? (
                          <ShieldAlert className="w-3.5 h-3.5 text-[#C53030]" />
                        ) : batch.expiryBucket === 'URGENT_60_90' ||
                          batch.expiryBucket === 'CLEARANCE_UNDER_60' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-[#B46914]" />
                        ) : (
                          <CalendarClock className="w-3.5 h-3.5 text-[#133829]" />
                        )}
                        <span>
                          {language === 'bn' ? 'মেয়াদ:' : 'Exp:'}{' '}
                          <strong className="text-[#111815]">
                            {batch.expiry_date || 'N/A'}
                          </strong>
                          {batch.daysToExpiry !== null &&
                            ` (${batch.daysToExpiry}d)`}
                        </span>
                      </span>
                      {batch.batch_no && (
                        <span className="font-mono text-[11.5px]">
                          Batch: {batch.batch_no}
                        </span>
                      )}
                      <span className="font-semibold text-[#133829]">
                        {batch.quantity} {batch.unit_type}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#EFF3F0]">
                      <span className="text-[11px] font-semibold text-[#64706A]">
                        {batch.return_status}
                      </span>
                      <div className="flex items-center gap-1.5">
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
                            className="px-2.5 py-1 rounded-lg bg-[#EAF0EC] hover:bg-[#dce6e0] text-[#133829] text-[11.5px] font-semibold cursor-pointer disabled:opacity-60"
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
                            className="px-2.5 py-1 rounded-lg bg-[#F4F6F4] hover:bg-[#E4EAE6] text-[#53645C] text-[11.5px] font-semibold cursor-pointer disabled:opacity-60"
                          >
                            {language === 'bn' ? 'ক্লিয়ার্ড' : 'Cleared'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
