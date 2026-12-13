'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Plus,
  Printer,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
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
  shopAddress,
  batches,
  antibioticSales,
  onLogAntibioticSale,
}: AntibioticAndQrTabProps) {
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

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

  const shopLockedUrl = useMemo(() => {
    if (typeof window === 'undefined') {
      return `/medicines?shop=${encodeURIComponent(partnerCode)}`;
    }
    return `${window.location.origin}/medicines?shop=${encodeURIComponent(partnerCode)}`;
  }, [partnerCode]);

  // Render crisp scannable Counter QR on canvas
  useEffect(() => {
    const canvas = qrCanvasRef.current;
    if (!canvas || !shopLockedUrl) return;
    void QRCode.toCanvas(canvas, shopLockedUrl, {
      width: 196,
      margin: 2,
      color: {
        dark: '#133829',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    });
  }, [shopLockedUrl]);

  const handleCopyShopUrl = async () => {
    try {
      await navigator.clipboard.writeText(shopLockedUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT 7 COLS: DGDA ANTIBIOTIC PURCHASE & SALES REGISTER */}
      <div className="lg:col-span-7 space-y-5">
        {/* Antibiotic Sales Log */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E4EAE6] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-bold text-[#111815] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#133829]" />
                <span>
                  {language === 'bn'
                    ? `অ্যান্টিবায়োটিক বিক্রয় রেজিস্টার (${antibioticSales.length})`
                    : `Antibiotic Sales Log (${antibioticSales.length})`}
                </span>
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 print:hidden">
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={antibioticSales.length === 0}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F4F6F4] hover:bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F4F6F4] hover:bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsSaleModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[12px] font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {language === 'bn' ? 'বিক্রয় লিপিবদ্ধ' : 'Log Antibiotic Sale'}
                </span>
              </button>
            </div>
          </div>

          {antibioticSales.length === 0 ? (
            <div className="bg-[#F4F6F4] rounded-xl p-5 text-center text-[13px] text-[#53645C]">
              {language === 'bn'
                ? 'এখনও কোনো অ্যান্টিবায়োটিক বিক্রয় লিপিবদ্ধ হয়নি।'
                : 'No antibiotic sales logged yet.'}
            </div>
          ) : (
            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5">
              {antibioticSales.map((sale) => (
                <div
                  key={sale.id}
                  className="rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="text-[13.5px] font-bold text-[#111815]">
                      {sale.brand_name}{' '}
                      <span className="text-[#133829] font-semibold tabular-nums">
                        {sale.strength}
                      </span>{' '}
                      <span className="text-[12px] font-medium text-[#53645C] tabular-nums">
                        · {sale.quantity_sold} {sale.unit_type}
                      </span>
                    </p>
                    <span className="text-[11px] text-[#64706A] tabular-nums">
                      {new Date(sale.sold_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#53645C]">
                    {sale.prescriber_name} · BMDC:{' '}
                    <span className="font-mono font-semibold text-[#111815]">
                      {sale.prescriber_bmdc}
                    </span>
                    {sale.cash_memo_no ? ` · Memo: ${sale.cash_memo_no}` : ''}
                  </p>
                  <div className="flex items-center gap-2 flex-wrap text-[11px]">
                    {sale.batch_no && (
                      <span className="font-mono text-[#64706A]">
                        Batch: {sale.batch_no}
                      </span>
                    )}
                    {sale.red_label_verified && (
                      <span className="px-2 py-0.5 rounded-full bg-[#FDE2E2] text-[#C53030] font-semibold">
                        {language === 'bn'
                          ? 'লাল লেবেল যাচাইকৃত'
                          : 'Red-Label Verified'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Antibiotic Purchase Log */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E4EAE6] space-y-3">
          <h3 className="text-[14.5px] font-bold text-[#111815]">
            {language === 'bn'
              ? `অ্যান্টিবায়োটিক ক্রয় তালিকা (${antibioticBatches.length})`
              : `Antibiotic Purchase Log (${antibioticBatches.length})`}
          </h3>

          {antibioticBatches.length === 0 ? (
            <p className="text-[12.5px] text-[#53645C]">
              {language === 'bn'
                ? 'কোনো অ্যান্টিবায়োটিক ব্যাচ পাওয়া যায়নি।'
                : 'No antibiotic batches recorded yet.'}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E4EAE6]">
              <table className="w-full text-left text-[12px]">
                <thead className="bg-[#F4F6F4] text-[#53645C] text-[10.5px] uppercase tracking-wider">
                  <tr>
                    <th className="px-3 py-2 font-semibold">
                      {language === 'bn' ? 'ঔষধ' : 'Medicine'}
                    </th>
                    <th className="px-3 py-2 font-semibold">
                      {language === 'bn' ? 'ব্যাচ' : 'Batch'}
                    </th>
                    <th className="px-3 py-2 font-semibold">
                      {language === 'bn' ? 'মেয়াদ' : 'Expiry'}
                    </th>
                    <th className="px-3 py-2 font-semibold text-right">
                      {language === 'bn' ? 'পরিমাণ' : 'Qty'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFF3F0]">
                  {antibioticBatches.map((b) => (
                    <tr key={b.id}>
                      <td className="px-3 py-2 font-bold text-[#111815]">
                        {b.brand_name}{' '}
                        <span className="font-normal text-[#53645C] tabular-nums">
                          {b.strength}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-[#53645C]">
                        {b.batch_no || '—'}
                      </td>
                      <td className="px-3 py-2 tabular-nums text-[#53645C]">
                        {b.expiry_date || '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-[#133829]">
                        {b.quantity} {b.unit_type}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* RIGHT 5 COLS: SHOP-LOCKED COUNTER QR STANDEE CARD */}
      <div className="lg:col-span-5">
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E4EAE6] text-center space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF0EC] text-[#133829] text-[11.5px] font-semibold">
            <QrCode className="w-3.5 h-3.5" />
            <span>
              {language === 'bn' ? 'কাউন্টার কিউআর স্ট্যান্ডি' : 'Counter QR Standee'}
            </span>
          </div>

          <div className="space-y-1">
            <h3 className="text-[18px] font-bold text-[#111815] leading-snug">
              ওষুধের সঠিক নিয়ম ও স্টক জানতে স্ক্যান করুন
            </h3>
            <p className="text-[12.5px] text-[#53645C]">
              Scan for dosing &amp; live stock
            </p>
          </div>

          <div className="inline-flex flex-col items-center justify-center p-4 rounded-2xl bg-[#F4F6F4] border border-[#E4EAE6]">
            <canvas
              ref={qrCanvasRef}
              aria-label={`Counter QR code for ${shopName}`}
              className="rounded-xl bg-white"
            />
            <p className="mt-2.5 text-[14px] font-bold text-[#111815]">
              {shopName}
            </p>
            {shopAddress && (
              <p className="text-[11.5px] text-[#64706A]">{shopAddress}</p>
            )}
            <span className="mt-1 font-mono text-[11px] font-semibold text-[#133829] tabular-nums">
              ID: {partnerCode}
            </span>
          </div>

          <div className="flex items-center justify-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => void handleCopyShopUrl()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#F4F6F4] hover:bg-[#EAF0EC] text-[#111815] text-[12.5px] font-semibold cursor-pointer"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-[#157F4B]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#133829]" />
              )}
              <span>
                {copiedLink
                  ? language === 'bn'
                    ? 'লিংক কপি হয়েছে'
                    : 'Link Copied'
                  : language === 'bn'
                    ? 'শপ লিংক কপি'
                    : 'Copy Shop Link'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[12.5px] font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>
                {language === 'bn' ? 'স্ট্যান্ডি প্রিন্ট' : 'Print Standee'}
              </span>
            </button>
          </div>
        </div>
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
                className="fixed inset-0 z-[110] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
                onClick={() => setIsSaleModalOpen(false)}
              >
                <motion.div
                  initial={{ opacity: 0, y: 20, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 16, scale: 0.98 }}
                  onClick={(e) => e.stopPropagation()}
                  className="relative w-full max-w-[520px] bg-white rounded-t-3xl sm:rounded-3xl border border-[#E4EAE6] max-h-[90dvh] overflow-hidden flex flex-col shadow-2xl"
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
                      <h3 className="text-[19px] font-bold text-[#111815]">
                        {language === 'bn'
                          ? 'অ্যান্টিবায়োটিক বিক্রয় লিপিবদ্ধ করুন'
                          : 'Log Antibiotic Sale'}
                      </h3>
                    </div>

                    {saleError && (
                      <div
                        role="alert"
                        className="rounded-xl bg-[#FDE2E2] text-[#C53030] px-3 py-2 text-[12px] font-semibold"
                      >
                        {saleError}
                      </div>
                    )}

                    {antibioticBatches.length > 0 && (
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
                          {language === 'bn'
                            ? 'স্টক ব্যাচ থেকে বাছাই (ঐচ্ছিক)'
                            : 'Select from Antibiotic Stock (optional)'}
                        </label>
                        <select
                          value={selectedBatchId}
                          onChange={(e) =>
                            handleSelectBatchOption(e.target.value)
                          }
                          className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815]"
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
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
                          {language === 'bn' ? 'ঔষধের নাম' : 'Brand Name'} *
                        </label>
                        <input
                          type="text"
                          required
                          value={brandName}
                          onChange={(e) => setBrandName(e.target.value)}
                          placeholder="Azin 500 mg"
                          className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
                          {language === 'bn' ? 'মাত্রা' : 'Strength'}
                        </label>
                        <input
                          type="text"
                          value={strength}
                          onChange={(e) => setStrength(e.target.value)}
                          placeholder="500 mg"
                          className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815] tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
                          {language === 'bn' ? 'পরিমাণ' : 'Qty'} *
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            required
                            value={quantitySold}
                            onChange={(e) => setQuantitySold(e.target.value)}
                            className="w-20 px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815] tabular-nums"
                          />
                          <select
                            value={unitType}
                            onChange={(e) =>
                              setUnitType(e.target.value as BatchUnitType)
                            }
                            className="flex-1 px-2.5 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815]"
                          >
                            <option value="strip">Strip</option>
                            <option value="box">Box</option>
                            <option value="bottle">Bottle</option>
                            <option value="unit">Unit</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
                          {language === 'bn' ? 'ব্যাচ নং' : 'Batch No.'}
                        </label>
                        <input
                          type="text"
                          value={batchNo}
                          onChange={(e) => setBatchNo(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] font-mono text-[#111815]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
                          {language === 'bn' ? 'ডাক্তারের নাম' : 'Doctor Name'} *
                        </label>
                        <input
                          type="text"
                          required
                          value={prescriberName}
                          onChange={(e) => setPrescriberName(e.target.value)}
                          placeholder="Dr. ..."
                          className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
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
                          className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] font-mono text-[#111815]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
                          {language === 'bn'
                            ? 'রোগীর রেফারেন্স'
                            : 'Patient Ref'}
                        </label>
                        <input
                          type="text"
                          value={patientRef}
                          onChange={(e) => setPatientRef(e.target.value)}
                          placeholder="Initials / Age"
                          className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
                          {language === 'bn' ? 'ক্যাশ মেমো নং' : 'Cash Memo No.'}
                        </label>
                        <input
                          type="text"
                          value={cashMemoNo}
                          onChange={(e) => setCashMemoNo(e.target.value)}
                          placeholder="CM-2026-105"
                          className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] font-mono text-[#111815]"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] font-semibold text-[#111815] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={redLabelVerified}
                        onChange={(e) => setRedLabelVerified(e.target.checked)}
                        className="w-4 h-4 accent-[#133829]"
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
                        'w-full py-3 rounded-2xl text-[14px] font-semibold transition-colors cursor-pointer',
                        isSubmittingSale
                          ? 'bg-[#DCE2DF] text-[#53645C]'
                          : 'bg-[#133829] hover:bg-[#0e2a1f] text-white'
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
