'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  compressMedicalImage,
  ensureJsonPayloadUnderLimit,
} from '@/lib/media-preprocessor';
import {
  computeAutoAvailabilityPreset,
  computeExpiryAnnotation,
  isLikelyAntibioticMedicine,
  type BatchUnitType,
  type ParsedChallanItem,
} from '@/lib/pharmacy-ops-helpers';
import { cn } from '@/lib/utils';

interface AutocompleteMedicineHit {
  brandId: number;
  brandName: string;
  genericName: string;
  strength: string;
  dosageForm: string;
  manufacturer: string;
  unitPrice: number;
}

const UNIT_OPTIONS: { value: BatchUnitType; labelEn: string; labelBn: string }[] = [
  { value: 'strip', labelEn: 'Strip', labelBn: 'পাতা' },
  { value: 'box', labelEn: 'Box', labelBn: 'বক্স' },
  { value: 'bottle', labelEn: 'Bottle', labelBn: 'বোতল' },
  { value: 'tube', labelEn: 'Tube', labelBn: 'টিউব' },
  { value: 'unit', labelEn: 'Unit', labelBn: 'পিস' },
];

const AVAILABILITY_CYCLE: ('ENOUGH' | 'LOW' | 'OUT')[] = ['ENOUGH', 'LOW', 'OUT'];

function getAvailabilityPillMeta(
  status: 'ENOUGH' | 'LOW' | 'OUT',
  language: 'bn' | 'en'
) {
  if (status === 'ENOUGH') {
    return {
      label: language === 'bn' ? '🟢 পর্যাপ্ত আছে' : '🟢 In Stock',
      cls: 'bg-[#DFF5E8] text-[#157F4B] border-[#B9E6CC]',
    };
  }
  if (status === 'LOW') {
    return {
      label: language === 'bn' ? '🟡 অল্প আছে' : '🟡 Low Stock',
      cls: 'bg-[#FBF0D1] text-[#B46914] border-[#EDD096]',
    };
  }
  return {
    label: language === 'bn' ? '🔴 নেই' : '🔴 Out',
    cls: 'bg-[#FDE2E2] text-[#C53030] border-[#F5B7B7]',
  };
}

export interface AddStockTabProps {
  language: 'bn' | 'en';
  onBatchesSaved: (savedCount: number) => Promise<void>;
}

export function AddStockTab({ language, onBatchesSaved }: AddStockTabProps) {
  // Challan photo scan state
  const challanInputRef = useRef<HTMLInputElement | null>(null);
  const isScanningRef = useRef(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanQualityNote, setScanQualityNote] = useState<string | null>(null);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [challanItems, setChallanItems] = useState<ParsedChallanItem[]>([]);
  const [isSavingChallan, setIsSavingChallan] = useState(false);

  // Quick Manual Entry state
  const [manualQuery, setManualQuery] = useState('');
  const [manualSuggestions, setManualSuggestions] = useState<
    AutocompleteMedicineHit[]
  >([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [manualBrandId, setManualBrandId] = useState<number | null>(null);
  const [manualGeneric, setManualGeneric] = useState('');
  const [manualStrength, setManualStrength] = useState('');
  const [manualDosageForm, setManualDosageForm] = useState('Tablet');
  const [manualManufacturer, setManualManufacturer] = useState('');
  const [manualUnitMrp, setManualUnitMrp] = useState<string>('');
  const [manualQty, setManualQty] = useState<string>('10');
  const [manualUnitType, setManualUnitType] = useState<BatchUnitType>('strip');
  const [manualBatchNo, setManualBatchNo] = useState('');
  const [manualExpiry, setManualExpiry] = useState('');
  const [manualIsAntibiotic, setManualIsAntibiotic] = useState(false);
  const [manualStatusOverride, setManualStatusOverride] = useState<
    'ENOUGH' | 'LOW' | 'OUT' | null
  >(null);
  const [isSavingManual, setIsSavingManual] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const computedManualPreset = computeAutoAvailabilityPreset(
    manualDosageForm,
    Number(manualQty) || 0,
    manualUnitType
  );
  const effectiveManualStatus = manualStatusOverride ?? computedManualPreset;

  // Autocomplete search against /api/medicines
  useEffect(() => {
    const q = manualQuery.trim();
    if (q.length < 2) {
      const t = window.setTimeout(() => setManualSuggestions([]), 0);
      return () => window.clearTimeout(t);
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/medicines?q=${encodeURIComponent(q)}&limit=8`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.medicines)) {
          setManualSuggestions(data.medicines as AutocompleteMedicineHit[]);
        }
      } catch {
        // Ignore abort/network errors
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [manualQuery]);

  const handleChallanFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isScanningRef.current) return;

    if (!file.type.startsWith('image/')) {
      setScanError(
        language === 'bn'
          ? 'অনুগ্রহ করে চালান বা বিলের স্পষ্ট ছবি দিন।'
          : 'Please select a clear photo of the distributor bill or challan.'
      );
      return;
    }

    isScanningRef.current = true;
    setIsScanning(true);
    setScanError(null);
    setScanQualityNote(null);
    setFeedbackMsg(null);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 60000);

    try {
      const compressed = await compressMedicalImage(file);
      if (compressed.qualityCheck.status !== 'GOOD') {
        setScanQualityNote(
          language === 'bn'
            ? compressed.qualityCheck.warningBn ||
                'ছবিটি কিছুটা অস্পষ্ট — সংরক্ষণের আগে ব্যাচ ও মেয়াদ মিলিয়ে নিন।'
            : compressed.qualityCheck.warningEn ||
                'Photo has mild blur or glare — please verify batch & expiry before saving.'
        );
      }

      const check = await ensureJsonPayloadUnderLimit({
        photos: [
          {
            base64Data: compressed.base64Data,
            mimeType: compressed.mimeType,
          },
        ],
        buildBody: (photos) => ({
          action: 'PARSE_CHALLAN',
          imageBase64: photos[0]?.base64Data || compressed.base64Data,
          mimeType: photos[0]?.mimeType || compressed.mimeType,
        }),
      });
      if (!check.ok) {
        throw new Error(
          language === 'bn'
            ? check.errorBn ||
                'ছবির আকার বেশি বড়। অনুগ্রহ করে আবার ছবি তুলুন।'
            : check.errorEn ||
                'Image size too large. Please retake closer to the bill.'
        );
      }

      const res = await fetch('/api/pharmacy-ops', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        signal: controller.signal,
        body: check.jsonBody,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data?.error ||
            (language === 'bn'
              ? 'চালান পড়া যায়নি।'
              : 'Could not read challan photo.')
        );
      }

      setInvoiceNo(data.invoiceNo || '');
      const parsedItems: ParsedChallanItem[] = Array.isArray(data.items)
        ? data.items
        : [];
      setChallanItems(parsedItems);

      if (parsedItems.length === 0) {
        setScanError(
          language === 'bn'
            ? 'ছবিতে কোনো ঔষধের লাইন পাওয়া যায়নি। স্পষ্ট ছবি দিন বা নিচে ম্যানুয়ালি লিখুন।'
            : 'No medicine rows detected in photo. Try a clearer shot or add manually below.'
        );
      }
    } catch (err: unknown) {
      setScanError(
        err instanceof Error
          ? err.message
          : language === 'bn'
            ? 'চালান স্ক্যান ব্যর্থ হয়েছে।'
            : 'Failed to scan challan.'
      );
    } finally {
      window.clearTimeout(timeoutId);
      setIsScanning(false);
      isScanningRef.current = false;
    }
  };

  const updateChallanRow = (
    idx: number,
    patch: Partial<ParsedChallanItem>
  ) => {
    setChallanItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        if (
          patch.quantity !== undefined ||
          patch.unitType !== undefined ||
          patch.dosageForm !== undefined
        ) {
          if (patch.availabilityStatus === undefined) {
            next.availabilityStatus = computeAutoAvailabilityPreset(
              next.dosageForm,
              next.quantity,
              next.unitType
            );
          }
        }
        return next;
      })
    );
  };

  const handleSaveChallanItems = async () => {
    if (challanItems.length === 0 || isSavingChallan) return;
    setIsSavingChallan(true);
    setScanError(null);
    setFeedbackMsg(null);
    try {
      const res = await fetch('/api/pharmacy-ops', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          action: 'SAVE_BATCHES',
          invoiceNo: invoiceNo.trim() || null,
          items: challanItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not save challan stock.');
      }
      const savedCount = Number(data.savedCount || challanItems.length);
      setChallanItems([]);
      setInvoiceNo('');
      setScanQualityNote(null);
      setFeedbackMsg(
        language === 'bn'
          ? `${savedCount}টি ব্যাচ স্টক ও মেয়াদ তালিকায় সংরক্ষিত হয়েছে।`
          : `Saved ${savedCount} batches to stock & expiry tracker.`
      );
      await onBatchesSaved(savedCount);
    } catch (err: unknown) {
      setScanError(
        err instanceof Error ? err.message : 'Failed to save challan items.'
      );
    } finally {
      setIsSavingChallan(false);
    }
  };

  const handleSelectSuggestion = (hit: AutocompleteMedicineHit) => {
    setManualQuery(hit.brandName);
    setManualBrandId(hit.brandId);
    setManualGeneric(hit.genericName);
    setManualStrength(hit.strength);
    setManualDosageForm(hit.dosageForm || 'Tablet');
    setManualManufacturer(hit.manufacturer || '');
    setManualUnitMrp(hit.unitPrice ? String(hit.unitPrice) : '');
    setManualIsAntibiotic(
      isLikelyAntibioticMedicine(hit.brandName, hit.genericName)
    );
    setManualStatusOverride(null);
    setShowSuggestions(false);
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQuery.trim() || isSavingManual) return;

    setIsSavingManual(true);
    setFeedbackMsg(null);
    setScanError(null);

    try {
      const res = await fetch('/api/pharmacy-ops', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          action: 'SAVE_BATCHES',
          items: [
            {
              brandId: manualBrandId,
              brandName: manualQuery.trim(),
              genericName: manualGeneric.trim() || null,
              strength: manualStrength.trim(),
              dosageForm: manualDosageForm.trim() || 'Tablet',
              manufacturer: manualManufacturer.trim() || null,
              batchNo: manualBatchNo.trim() || null,
              expiryDateIso: manualExpiry || null,
              quantity: Math.max(0, Math.round(Number(manualQty) || 0)),
              unitType: manualUnitType,
              unitMrp: manualUnitMrp ? Number(manualUnitMrp) : null,
              isAntibiotic:
                manualIsAntibiotic ||
                isLikelyAntibioticMedicine(manualQuery, manualGeneric),
              availabilityStatus: effectiveManualStatus,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not save medicine batch.');
      }

      const savedBrand = manualQuery.trim();
      setManualQuery('');
      setManualBrandId(null);
      setManualGeneric('');
      setManualStrength('');
      setManualDosageForm('Tablet');
      setManualManufacturer('');
      setManualUnitMrp('');
      setManualQty('10');
      setManualUnitType('strip');
      setManualBatchNo('');
      setManualExpiry('');
      setManualIsAntibiotic(false);
      setManualStatusOverride(null);

      setFeedbackMsg(
        language === 'bn'
          ? `${savedBrand} স্টক তালিকায় যুক্ত হয়েছে।`
          : `${savedBrand} added to stock & expiry tracker.`
      );
      await onBatchesSaved(1);
    } catch (err: unknown) {
      setScanError(
        err instanceof Error ? err.message : 'Failed to save manual entry.'
      );
    } finally {
      setIsSavingManual(false);
    }
  };

  const manualPill = getAvailabilityPillMeta(effectiveManualStatus, language);

  return (
    <div className="space-y-5">
      {feedbackMsg && (
        <div className="rounded-2xl bg-[#DFF5E8] border border-[#B9E6CC] px-4 py-3 text-[13px] font-semibold text-[#157F4B] flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {scanError && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FDE2E2] border border-[#F5B7B7] px-4 py-3 text-[13px] font-semibold text-[#C53030]"
        >
          {scanError}
        </div>
      )}

      {/* =====================================================================
          CARD 1: CHALLAN / DISTRIBUTOR BILL PHOTO SCANNER
         ===================================================================== */}
      <div className="bg-[#F4F6F4] rounded-2xl p-4 sm:p-5 border border-[#E4EAE6] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-bold text-[#111815] flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#133829]" />
              <span>
                {language === 'bn'
                  ? 'চালান বা বিলের ছবি থেকে স্টক তুলুন'
                  : 'Scan Challan / Bill Photo'}
              </span>
            </h3>
            <p className="text-[12px] text-[#53645C] mt-0.5">
              {language === 'bn'
                ? 'ডিস্ট্রিবিউটর চালানের ছবি তুললে ব্যাচ, মেয়াদ ও পরিমাণ স্বয়ংক্রিয়ভাবে সাজিয়ে দেবে।'
                : 'Upload a distributor invoice photo to extract batches, expiry dates, and stock presets for review.'}
            </p>
          </div>

          <input
            ref={challanInputRef}
            type="file"
            accept="image/*"
            onChange={handleChallanFileChange}
            className="hidden"
            aria-label={
              language === 'bn'
                ? 'চালানের ছবি আপলোড করুন'
                : 'Upload challan photo'
            }
          />
          <button
            type="button"
            disabled={isScanning}
            onClick={() => challanInputRef.current?.click()}
            className={cn(
              'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer shrink-0',
              isScanning
                ? 'bg-[#DCE2DF] text-[#53645C]'
                : 'bg-[#133829] hover:bg-[#0e2a1f] text-white'
            )}
          >
            {isScanning ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Camera className="w-4 h-4" />
            )}
            <span>
              {isScanning
                ? language === 'bn'
                  ? 'চালান পড়া হচ্ছে...'
                  : 'Reading challan...'
                : language === 'bn'
                  ? 'চালানের ছবি তুলুন'
                  : 'Upload Bill Photo'}
            </span>
          </button>
        </div>

        {scanQualityNote && (
          <div className="rounded-xl bg-[#FBF0D1] border border-[#EDD096] px-3.5 py-2 text-[12px] font-medium text-[#6E3B04] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#B46914] shrink-0" />
            <span>{scanQualityNote}</span>
          </div>
        )}

        {/* Editable Challan Review List */}
        {challanItems.length > 0 && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[12.5px] font-bold text-[#111815]">
                  {language === 'bn'
                    ? `${challanItems.length}টি ঔষধ পাওয়া গেছে — যাচাই করে সংরক্ষণ করুন`
                    : `${challanItems.length} items ready for review`}
                </span>
              </div>
              <input
                type="text"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                placeholder={
                  language === 'bn' ? 'চালান নং (ঐচ্ছিক)' : 'Invoice No. (optional)'
                }
                className="px-3 py-1.5 rounded-xl bg-white border border-[#E4EAE6] text-[12px] text-[#111815] focus:outline-none focus:border-[#133829]"
              />
            </div>

            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-0.5">
              {challanItems.map((item, idx) => {
                const expAnn = computeExpiryAnnotation(item.expiryDateIso);
                const isExpired = expAnn.expiryBucket === 'EXPIRED';
                const isLowConf = item.confidence === 'LOW';
                const statusMeta = getAvailabilityPillMeta(
                  item.availabilityStatus,
                  language
                );

                return (
                  <div
                    key={`${item.brandName}-${idx}`}
                    className={cn(
                      'bg-white rounded-2xl p-3.5 border space-y-2.5',
                      isExpired
                        ? 'border-[#F5B7B7] bg-[#FFF8F8]'
                        : isLowConf
                          ? 'border-[#EDD096] bg-[#FFFDF6]'
                          : 'border-[#E4EAE6]'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        {isExpired && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FDE2E2] text-[#C53030] text-[10.5px] font-bold">
                            {language === 'bn' ? 'মেয়াদোত্তীর্ণ' : 'Expired'}
                          </span>
                        )}
                        {isLowConf && !isExpired && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FBF0D1] text-[#B46914] text-[10.5px] font-bold">
                            {language === 'bn' ? 'যাচাই করুন' : 'Check Row'}
                          </span>
                        )}
                        {item.isAntibiotic && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FDE2E2] text-[#C53030] text-[10.5px] font-bold">
                            {language === 'bn' ? 'অ্যান্টিবায়োটিক' : 'Antibiotic'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const nextIdx =
                              (AVAILABILITY_CYCLE.indexOf(
                                item.availabilityStatus
                              ) +
                                1) %
                              AVAILABILITY_CYCLE.length;
                            updateChallanRow(idx, {
                              availabilityStatus: AVAILABILITY_CYCLE[nextIdx],
                            });
                          }}
                          className={cn(
                            'px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer',
                            statusMeta.cls
                          )}
                        >
                          {statusMeta.label}
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${item.brandName}`}
                          onClick={() =>
                            setChallanItems((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="p-1.5 rounded-lg text-[#64706A] hover:text-[#C53030] hover:bg-[#FDE2E2]/50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                      <input
                        type="text"
                        value={item.brandName}
                        onChange={(e) =>
                          updateChallanRow(idx, { brandName: e.target.value })
                        }
                        placeholder="Brand"
                        className="sm:col-span-2 px-2.5 py-1.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12.5px] font-semibold text-[#111815]"
                      />
                      <input
                        type="text"
                        value={item.strength}
                        onChange={(e) =>
                          updateChallanRow(idx, { strength: e.target.value })
                        }
                        placeholder="Strength"
                        className="px-2.5 py-1.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] text-[#111815] tabular-nums"
                      />
                      <input
                        type="text"
                        value={item.batchNo}
                        onChange={(e) =>
                          updateChallanRow(idx, { batchNo: e.target.value })
                        }
                        placeholder="Batch No"
                        className="px-2.5 py-1.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] font-mono text-[#111815]"
                      />
                      <input
                        type="date"
                        value={item.expiryDateIso || ''}
                        onChange={(e) =>
                          updateChallanRow(idx, {
                            expiryDateIso: e.target.value || null,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] text-[#111815] tabular-nums"
                      />
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          value={item.quantity}
                          onChange={(e) =>
                            updateChallanRow(idx, {
                              quantity: Math.max(
                                0,
                                Number.parseInt(e.target.value || '0', 10) || 0
                              ),
                            })
                          }
                          className="w-16 px-2 py-1.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] text-[#111815] tabular-nums"
                        />
                        <select
                          value={item.unitType}
                          onChange={(e) =>
                            updateChallanRow(idx, {
                              unitType: e.target.value as BatchUnitType,
                            })
                          }
                          className="flex-1 px-1.5 py-1.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[11.5px] text-[#111815]"
                        >
                          {UNIT_OPTIONS.map((u) => (
                            <option key={u.value} value={u.value}>
                              {language === 'bn' ? u.labelBn : u.labelEn}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              disabled={isSavingChallan}
              onClick={handleSaveChallanItems}
              className="w-full py-3 px-4 rounded-2xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[13.5px] font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {isSavingChallan
                ? language === 'bn'
                  ? 'সংরক্ষণ করা হচ্ছে...'
                  : 'Saving batches...'
                : language === 'bn'
                  ? 'সবগুলো স্টক ও মেয়াদ তালিকায় সংরক্ষণ করুন'
                  : 'Save All to Stock & Expiry Tracker'}
            </button>
          </div>
        )}
      </div>

      {/* =====================================================================
          CARD 2: QUICK MANUAL STOCK ENTRY
         ===================================================================== */}
      <form
        onSubmit={handleSaveManual}
        className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E4EAE6] space-y-4"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-[15px] font-bold text-[#111815] flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#133829]" />
            <span>
              {language === 'bn' ? 'ম্যানুয়ালি স্টক যোগ করুন' : 'Quick Manual Entry'}
            </span>
          </h3>

          {/* Live Editable Auto-Preset Availability Pill */}
          <button
            type="button"
            onClick={() => {
              const nextIdx =
                (AVAILABILITY_CYCLE.indexOf(effectiveManualStatus) + 1) %
                AVAILABILITY_CYCLE.length;
              setManualStatusOverride(AVAILABILITY_CYCLE[nextIdx]);
            }}
            className={cn(
              'px-3 py-1 rounded-full text-[12px] font-semibold border transition-colors cursor-pointer',
              manualPill.cls
            )}
          >
            {manualPill.label}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          {/* Medicine Autocomplete Input */}
          <div className="sm:col-span-5 relative">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
              {language === 'bn' ? 'ঔষধের নাম' : 'Medicine Name'}
            </label>
            <div className="flex items-center gap-2 bg-[#F4F6F4] rounded-xl px-3 py-2 border border-[#E4EAE6] focus-within:bg-white focus-within:border-[#133829]">
              <Search className="w-3.5 h-3.5 text-[#75827B] shrink-0" />
              <input
                type="text"
                required
                value={manualQuery}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() =>
                  window.setTimeout(() => setShowSuggestions(false), 180)
                }
                onChange={(e) => {
                  setManualQuery(e.target.value);
                  setManualBrandId(null);
                  setShowSuggestions(true);
                }}
                placeholder={
                  language === 'bn'
                    ? 'যেমন: Sergel, Napa, Azin...'
                    : 'e.g. Sergel, Napa, Azin...'
                }
                className="flex-1 min-w-0 bg-transparent text-[13.5px] text-[#111815] focus:outline-none"
              />
            </div>

            {showSuggestions && manualSuggestions.length > 0 && (
              <div className="absolute z-30 left-0 right-0 mt-1 bg-white rounded-2xl border border-[#E4EAE6] shadow-lg max-h-56 overflow-y-auto divide-y divide-[#EFF3F0]">
                {manualSuggestions.map((hit) => (
                  <button
                    key={hit.brandId}
                    type="button"
                    onMouseDown={(ev) => {
                      ev.preventDefault();
                      handleSelectSuggestion(hit);
                    }}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-[#F4F6F4] transition-colors cursor-pointer flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-[#111815] truncate">
                        {hit.brandName}{' '}
                        <span className="text-[#133829] font-semibold tabular-nums">
                          {hit.strength}
                        </span>
                      </p>
                      <p className="text-[11px] text-[#64706A] truncate">
                        {hit.genericName} · {hit.dosageForm}
                      </p>
                    </div>
                    <span className="text-[11.5px] font-semibold text-[#133829] tabular-nums shrink-0">
                      ৳{(hit.unitPrice || 0).toFixed(2)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="sm:col-span-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
              {language === 'bn' ? 'মাত্রা' : 'Strength'}
            </label>
            <input
              type="text"
              value={manualStrength}
              onChange={(e) => setManualStrength(e.target.value)}
              placeholder="20 mg"
              className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13.5px] text-[#111815] focus:bg-white focus:border-[#133829] focus:outline-none tabular-nums"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
              {language === 'bn' ? 'পরিমাণ' : 'Qty'}
            </label>
            <input
              type="number"
              min={0}
              required
              value={manualQty}
              onChange={(e) => {
                setManualQty(e.target.value);
                setManualStatusOverride(null);
              }}
              className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13.5px] text-[#111815] focus:bg-white focus:border-[#133829] focus:outline-none tabular-nums"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
              {language === 'bn' ? 'ইউনিট' : 'Unit'}
            </label>
            <select
              value={manualUnitType}
              onChange={(e) => {
                setManualUnitType(e.target.value as BatchUnitType);
                setManualStatusOverride(null);
              }}
              className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13.5px] text-[#111815] focus:bg-white focus:border-[#133829] focus:outline-none"
            >
              {UNIT_OPTIONS.map((u) => (
                <option key={u.value} value={u.value}>
                  {language === 'bn' ? u.labelBn : u.labelEn}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-4">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
              {language === 'bn' ? 'কোম্পানি (ঐচ্ছিক)' : 'Manufacturer (optional)'}
            </label>
            <input
              type="text"
              value={manualManufacturer}
              onChange={(e) => setManualManufacturer(e.target.value)}
              placeholder="Square / Healthcare / Renata"
              className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815] focus:bg-white focus:border-[#133829] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
              {language === 'bn' ? 'ব্যাচ নং (ঐচ্ছিক)' : 'Batch No. (optional)'}
            </label>
            <input
              type="text"
              value={manualBatchNo}
              onChange={(e) => setManualBatchNo(e.target.value)}
              placeholder="e.g. HC-2604A"
              className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] font-mono text-[#111815] focus:bg-white focus:border-[#133829] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A] mb-1">
              {language === 'bn' ? 'মেয়াদ (ঐচ্ছিক)' : 'Expiry Date (optional)'}
            </label>
            <input
              type="date"
              value={manualExpiry}
              onChange={(e) => setManualExpiry(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815] focus:bg-white focus:border-[#133829] focus:outline-none tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#111815] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={manualIsAntibiotic}
              onChange={(e) => setManualIsAntibiotic(e.target.checked)}
              className="w-4 h-4 rounded accent-[#133829]"
            />
            <span>
              {language === 'bn'
                ? 'অ্যান্টিবায়োটিক (DGDA রেজিস্টারে যুক্ত হবে)'
                : 'Antibiotic (track in DGDA register)'}
            </span>
          </label>

          <button
            type="submit"
            disabled={isSavingManual || !manualQuery.trim()}
            className={cn(
              'px-5 py-2.5 rounded-xl text-[13.5px] font-semibold transition-colors cursor-pointer',
              isSavingManual || !manualQuery.trim()
                ? 'bg-[#DCE2DF] text-[#53645C] cursor-not-allowed'
                : 'bg-[#133829] hover:bg-[#0e2a1f] text-white'
            )}
          >
            {isSavingManual
              ? language === 'bn'
                ? 'সংরক্ষণ হচ্ছে...'
                : 'Saving...'
              : language === 'bn'
                ? 'স্টক সংরক্ষণ করুন'
                : 'Save Stock'}
          </button>
        </div>
      </form>
    </div>
  );
}
