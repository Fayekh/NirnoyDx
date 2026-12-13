'use client';

import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Plus, Printer } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FloatingModalCloseButton } from '@/components/ui/FloatingModalCloseButton';
import {
  generateAntibioticRegisterCsv,
  type AnnotatedPharmacyBatch,
  type AntibioticSaleRow,
  type BatchUnitType,
} from '@/lib/pharmacy-ops-helpers';
import { cn } from '@/lib/utils';

export interface AntibioticAndQrTabProps {
  language: 'bn' | 'en';
  shopName: string;
  partnerCode: string;
  shopAddress?: string | null;
  batches: AnnotatedPharmacyBatch[];
  antibioticSales: AntibioticSaleRow[];
  onLogAntibioticSale: (payload: {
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
  }) => Promise<void>;
}

export function AntibioticAndQrTab({
  language,
  shopName,
  partnerCode,
  batches,
  antibioticSales,
  onLogAntibioticSale,
}: AntibioticAndQrTabProps) {
  // Log Antibiotic Sale Modal State
  const [isSaleModalOpen, setIsSaleModalOpen] = useState(false);
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [brandName, setBrandName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [strength, setStrength] = useState('');
  const [batchNo, setBatchNo] = useState('');
  const [quantitySold, setQuantitySold] = useState('1');
  const [unitType, setUnitType] = useState<BatchUnitType>('strip');
  const [prescriberName, setPrescriberName] = useState('');
  const [prescriberBmdc, setPrescriberBmdc] = useState('');
  const [patientRef, setPatientRef] = useState('');
  const [cashMemoNo, setCashMemoNo] = useState('');
  const [redLabelVerified, setRedLabelVerified] = useState(true);
  const [isSubmittingSale, setIsSubmittingSale] = useState(false);
  const [saleError, setSaleError] = useState<string | null>(null);

  const antibioticBatches = useMemo(
    () => batches.filter((b) => b.is_antibiotic),
    [batches]
  );

  const handleDownloadCsv = () => {
    const csv = generateAntibioticRegisterCsv(
      shopName,
      partnerCode,
      antibioticSales
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dgda-antibiotic-register-${partnerCode.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSelectBatchOption = (batchId: string) => {
    setSelectedBatchId(batchId);
    const match = antibioticBatches.find((b) => b.id === batchId);
    if (match) {
      setBrandName(match.brand_name);
      setGenericName(match.generic_name || '');
      setStrength(match.strength || '');
      setBatchNo(match.batch_no || '');
    }
  };

  const handleSubmitSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaleError(null);
    const qty = Number(quantitySold);
    if (
      !brandName.trim() ||
      !Number.isFinite(qty) ||
      qty <= 0 ||
      !prescriberName.trim() ||
      !prescriberBmdc.trim()
    ) {
      setSaleError(
        language === 'bn'
          ? 'ঔষধের নাম, পরিমাণ, ডাক্তারের নাম এবং BMDC রেজি. নম্বর আবশ্যক।'
          : 'Medicine, quantity, doctor name, and BMDC registration number are required.'
      );
      return;
    }

    setIsSubmittingSale(true);
    try {
      await onLogAntibioticSale({
        batchId: selectedBatchId || null,
        brandName: brandName.trim(),
        genericName: genericName.trim() || undefined,
        strength: strength.trim() || undefined,
        batchNo: batchNo.trim() || undefined,
        quantitySold: Math.round(qty),
        unitType,
        prescriberName: prescriberName.trim(),
        prescriberBmdc: prescriberBmdc.trim(),
        patientRef: patientRef.trim() || undefined,
        cashMemoNo: cashMemoNo.trim() || undefined,
        redLabelVerified,
      });

      setSelectedBatchId('');
      setBrandName('');
      setGenericName('');
      setStrength('');
      setBatchNo('');
      setQuantitySold('1');
      setPrescriberName('');
      setPrescriberBmdc('');
      setPatientRef('');
      setCashMemoNo('');
      setRedLabelVerified(true);
      setIsSaleModalOpen(false);
    } catch (err: unknown) {
      setSaleError(
        err instanceof Error ? err.message : 'Could not log antibiotic sale.'
      );
    } finally {
      setIsSubmittingSale(false);
    }
  };

  return (
    <div className="space-y-7">
      {/* =====================================================================
          TOP SECTION: BORDERLESS ANTIBIOTIC SALES LOG
         ===================================================================== */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 tabular-nums">
            {language === 'bn'
              ? `অ্যান্টিবায়োটিক বিক্রয় রেজিস্টার (${antibioticSales.length})`
              : `Antibiotic Sales Log (${antibioticSales.length})`}
          </h3>

          <div className="flex flex-wrap items-center gap-1 print:hidden">
            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={antibioticSales.length === 0}
              className="h-8 px-2.5 rounded-lg text-xs font-medium text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-8 px-2.5 rounded-lg text-xs font-medium text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsSaleModalOpen(true)}
              className="ml-1 h-8 px-3 rounded-lg bg-emerald-50 text-[#143D2B] hover:bg-emerald-100/80 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {language === 'bn' ? 'বিক্রয় লিপিবদ্ধ' : 'Log Antibiotic Sale'}
              </span>
            </button>
          </div>
        </div>

        {antibioticSales.length === 0 ? (
          <div className="bg-neutral-50/60 rounded-xl py-8 px-4 text-center text-xs text-neutral-400">
            {language === 'bn'
              ? 'এখনও কোনো অ্যান্টিবায়োটিক বিক্রয় লিপিবদ্ধ হয়নি।'
              : 'No antibiotic sales logged yet.'}
          </div>
        ) : (
          <div className="divide-y divide-neutral-100 max-h-[360px] overflow-y-auto pr-1">
            {antibioticSales.map((sale) => (
              <div
                key={sale.id}
                className="py-3.5 px-2 -mx-2 rounded-lg hover:bg-neutral-50/70 transition-colors duration-150 flex items-start justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-medium text-neutral-900">
                    {sale.brand_name}{' '}
                    <span className="text-neutral-500 font-normal tabular-nums">
                      {sale.strength}
                    </span>{' '}
                    <span className="text-xs font-normal text-neutral-400 tabular-nums">
                      · {sale.quantity_sold} {sale.unit_type}
                    </span>
                  </p>
                  <p className="text-xs text-neutral-500">
                    {sale.prescriber_name} · BMDC:{' '}
                    <span className="font-mono font-medium text-neutral-700 tabular-nums">
                      {sale.prescriber_bmdc}
                    </span>
                    {sale.cash_memo_no ? (
                      <span className="tabular-nums text-neutral-400">
                        {' '}
                        · Memo: {sale.cash_memo_no}
                      </span>
                    ) : (
                      ''
                    )}
                  </p>
                  <div className="flex items-center gap-2 flex-wrap pt-0.5">
                    {sale.batch_no && (
                      <span className="font-mono text-xs text-neutral-400 tabular-nums">
                        Batch: {sale.batch_no}
                      </span>
                    )}
                    {sale.red_label_verified && (
                      <span className="px-2 py-0.5 rounded-full bg-red-50/90 text-[#C53030] text-[11px] font-medium">
                        {language === 'bn'
                          ? 'লাল লেবেল যাচাইকৃত'
                          : 'Red-Label Verified'}
                      </span>
                    )}
                  </div>
                </div>

                <span className="text-xs text-neutral-400 tabular-nums shrink-0 pt-0.5">
                  {new Date(sale.sold_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Faint Hairline Divider */}
      <div className="border-t border-neutral-100" />

      {/* =====================================================================
          BOTTOM SECTION: BORDERLESS ANTIBIOTIC PURCHASE LOG TABLE
         ===================================================================== */}
      <div className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 tabular-nums">
          {language === 'bn'
            ? `অ্যান্টিবায়োটিক ক্রয় তালিকা (${antibioticBatches.length})`
            : `Antibiotic Purchase Log (${antibioticBatches.length})`}
        </h3>

        {antibioticBatches.length === 0 ? (
          <div className="bg-neutral-50/60 rounded-xl py-8 px-4 text-center text-xs text-neutral-400">
            {language === 'bn'
              ? 'কোনো অ্যান্টিবায়োটিক ব্যাচ পাওয়া যায়নি।'
              : 'No antibiotic batches recorded yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] font-medium uppercase tracking-wider text-neutral-400 border-b border-neutral-100">
                <tr>
                  <th className="py-2.5 pr-4 font-medium">
                    {language === 'bn' ? 'ঔষধ' : 'Medicine'}
                  </th>
                  <th className="py-2.5 px-4 font-medium">
                    {language === 'bn' ? 'ব্যাচ' : 'Batch'}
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
                {antibioticBatches.map((b) => (
                  <tr
                    key={b.id}
                    className="hover:bg-neutral-50/60 transition-colors duration-150"
                  >
                    <td className="py-3.5 pr-4 font-medium text-neutral-900">
                      {b.brand_name}{' '}
                      <span className="font-normal text-neutral-500 tabular-nums">
                        {b.strength}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-neutral-600 tabular-nums">
                      {b.batch_no || '—'}
                    </td>
                    <td className="py-3.5 px-4 tabular-nums text-neutral-600">
                      {b.expiry_date || '—'}
                    </td>
                    <td className="py-3.5 pl-4 text-right font-medium tabular-nums text-neutral-900">
                      {b.quantity} {b.unit_type}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* LOG ANTIBIOTIC SALE MODAL (WITH FLOATING CLOSE BUTTON) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isSaleModalOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="fixed inset-0 z-[120] bg-neutral-900/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
                onClick={() => setIsSaleModalOpen(false)}
              >
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  onClick={(e) => e.stopPropagation()}
                  className="relative w-full max-w-[520px] bg-white rounded-t-2xl sm:rounded-2xl ring-1 ring-black/[0.06] max-h-[90dvh] overflow-hidden flex flex-col shadow-2xl"
                >
                  <FloatingModalCloseButton
                    onClick={() => setIsSaleModalOpen(false)}
                    ariaLabel="Close log antibiotic sale modal"
                  />

                  <form
                    onSubmit={handleSubmitSale}
                    className="overflow-y-auto p-5 sm:p-6 space-y-4"
                  >
                    <div className="pr-10">
                      <h3 className="text-lg font-semibold tracking-tight text-neutral-950">
                        {language === 'bn'
                          ? 'অ্যান্টিবায়োটিক বিক্রয় লিপিবদ্ধ করুন'
                          : 'Log Antibiotic Sale'}
                      </h3>
                    </div>

                    {saleError && (
                      <div
                        role="alert"
                        className="rounded-lg bg-red-50 text-[#C53030] px-3 py-2 text-xs font-medium"
                      >
                        {saleError}
                      </div>
                    )}

                    {antibioticBatches.length > 0 && (
                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          {language === 'bn'
                            ? 'স্টক ব্যাচ থেকে বাছাই (ঐচ্ছিক)'
                            : 'Select from Antibiotic Stock (optional)'}
                        </label>
                        <select
                          value={selectedBatchId}
                          onChange={(e) =>
                            handleSelectBatchOption(e.target.value)
                          }
                          className="w-full h-9 px-3 rounded-lg bg-white border border-neutral-200 text-sm text-neutral-900 focus:border-[#143D2B] focus:outline-none"
                        >
                          <option value="">
                            {language === 'bn'
                              ? '— ম্যানুয়ালি লিখুন —'
                              : '— Enter manually —'}
                          </option>
                          {antibioticBatches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.brand_name} {b.strength} · Batch{' '}
                              {b.batch_no || 'N/A'}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          {language === 'bn' ? 'ঔষধের নাম' : 'Brand Name'} *
                        </label>
                        <input
                          type="text"
                          required
                          value={brandName}
                          onChange={(e) => setBrandName(e.target.value)}
                          placeholder="Azin 500 mg"
                          className="w-full h-9 px-3 rounded-lg bg-white border border-neutral-200 text-sm text-neutral-900 focus:border-[#143D2B] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          {language === 'bn' ? 'মাত্রা' : 'Strength'}
                        </label>
                        <input
                          type="text"
                          value={strength}
                          onChange={(e) => setStrength(e.target.value)}
                          placeholder="500 mg"
                          className="w-full h-9 px-3 rounded-lg bg-white border border-neutral-200 text-sm text-neutral-900 tabular-nums focus:border-[#143D2B] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          {language === 'bn' ? 'পরিমাণ' : 'Qty'} *
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            required
                            value={quantitySold}
                            onChange={(e) => setQuantitySold(e.target.value)}
                            className="w-20 h-9 px-3 rounded-lg bg-white border border-neutral-200 text-sm text-neutral-900 tabular-nums focus:border-[#143D2B] focus:outline-none"
                          />
                          <select
                            value={unitType}
                            onChange={(e) =>
                              setUnitType(e.target.value as BatchUnitType)
                            }
                            className="flex-1 h-9 px-2.5 rounded-lg bg-white border border-neutral-200 text-sm text-neutral-900 focus:border-[#143D2B] focus:outline-none"
                          >
                            <option value="strip">Strip</option>
                            <option value="box">Box</option>
                            <option value="bottle">Bottle</option>
                            <option value="unit">Unit</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          {language === 'bn' ? 'ব্যাচ নং' : 'Batch No.'}
                        </label>
                        <input
                          type="text"
                          value={batchNo}
                          onChange={(e) => setBatchNo(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg bg-white border border-neutral-200 text-sm font-mono text-neutral-900 tabular-nums focus:border-[#143D2B] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          {language === 'bn' ? 'ডাক্তারের নাম' : 'Doctor Name'} *
                        </label>
                        <input
                          type="text"
                          required
                          value={prescriberName}
                          onChange={(e) => setPrescriberName(e.target.value)}
                          placeholder="Dr. ..."
                          className="w-full h-9 px-3 rounded-lg bg-white border border-neutral-200 text-sm text-neutral-900 focus:border-[#143D2B] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          {language === 'bn'
                            ? 'BMDC রেজি. নং'
                            : 'BMDC Reg. No.'}{' '}
                          *
                        </label>
                        <input
                          type="text"
                          required
                          value={prescriberBmdc}
                          onChange={(e) => setPrescriberBmdc(e.target.value)}
                          placeholder="A-54821"
                          className="w-full h-9 px-3 rounded-lg bg-white border border-neutral-200 text-sm font-mono text-neutral-900 tabular-nums focus:border-[#143D2B] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          {language === 'bn'
                            ? 'রোগীর রেফারেন্স'
                            : 'Patient Ref'}
                        </label>
                        <input
                          type="text"
                          value={patientRef}
                          onChange={(e) => setPatientRef(e.target.value)}
                          placeholder="Initials / Age"
                          className="w-full h-9 px-3 rounded-lg bg-white border border-neutral-200 text-sm text-neutral-900 focus:border-[#143D2B] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          {language === 'bn' ? 'ক্যাশ মেমো নং' : 'Cash Memo No.'}
                        </label>
                        <input
                          type="text"
                          value={cashMemoNo}
                          onChange={(e) => setCashMemoNo(e.target.value)}
                          placeholder="CM-2026-105"
                          className="w-full h-9 px-3 rounded-lg bg-white border border-neutral-200 text-sm font-mono text-neutral-900 tabular-nums focus:border-[#143D2B] focus:outline-none"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2.5 p-3 rounded-lg bg-neutral-50 text-xs font-medium text-neutral-800 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={redLabelVerified}
                        onChange={(e) => setRedLabelVerified(e.target.checked)}
                        className="w-4 h-4 accent-[#143D2B]"
                      />
                      <span>
                        {language === 'bn'
                          ? 'লাল লেবেল প্যাক যাচাই করা হয়েছে'
                          : 'Red-Label Pack Verified'}
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={isSubmittingSale}
                      className={cn(
                        'w-full h-9 px-3.5 rounded-lg text-sm font-medium transition-colors duration-150 active:scale-[0.98] cursor-pointer',
                        isSubmittingSale
                          ? 'bg-neutral-200 text-neutral-500'
                          : 'bg-[#143D2B] hover:bg-[#1B4F38] text-white'
                      )}
                    >
                      {isSubmittingSale
                        ? language === 'bn'
                          ? 'সংরক্ষণ হচ্ছে...'
                          : 'Saving...'
                        : language === 'bn'
                          ? 'বিক্রয় সংরক্ষণ করুন'
                          : 'Save Sale Record'}
                    </button>
                  </form>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
