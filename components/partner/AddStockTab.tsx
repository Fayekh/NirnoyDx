'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  FileSpreadsheet,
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

function getAvailabilityBadgeMeta(
  status: 'ENOUGH' | 'LOW' | 'OUT',
  language: 'bn' | 'en'
) {
  if (status === 'ENOUGH') {
    return {
      label: language === 'bn' ? 'স্টকে আছে' : 'In Stock',
      dotCls: 'bg-emerald-600',
      cls: 'bg-emerald-50 text-[#143D2B] border-emerald-200 hover:bg-emerald-100/70',
    };
  }
  if (status === 'LOW') {
    return {
      label: language === 'bn' ? 'অল্প স্টক' : 'Low Stock',
      dotCls: 'bg-amber-500',
      cls: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/70',
    };
  }
  return {
    label: language === 'bn' ? 'স্টকে নেই' : 'Out of Stock',
    dotCls: 'bg-red-600',
    cls: 'bg-red-50 text-[#C53030] border-red-200 hover:bg-red-100/70',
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

  const manualBadge = getAvailabilityBadgeMeta(effectiveManualStatus, language);

  return (
    <div className="space-y-5">
      {feedbackMsg && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-[#143D2B] flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {scanError && (
        <div
          role="alert"
          className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-[#C53030]"
        >
          {scanError}
        </div>
      )}

      {/* =====================================================================
          SECTION 1: SCAN CHALLAN / BILL PHOTO (COMPACT DASHED UPLOAD BOX)
         ===================================================================== */}
      <div className="border border-dashed border-neutral-300 bg-neutral-50/70 rounded-lg p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-white border border-neutral-200 flex items-center justify-center shrink-0 text-[#143D2B]">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-neutral-900 tracking-normal">
                {language === 'bn'
                  ? 'চালান বা বিলের ছবি স্ক্যান করুন'
                  : 'Scan Challan / Bill Photo'}
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5 tracking-normal">
                {language === 'bn'
                  ? 'বিলের ছবি দিলে ব্যাচ, মেয়াদ ও পরিমাণ স্বয়ংক্রিয়ভাবে পূরণ হবে।'
                  : 'Auto-fill medicine rows, batch numbers, and expiry dates.'}
              </p>
            </div>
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
              'h-9 px-3.5 rounded-lg text-sm font-medium tracking-normal inline-flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer shrink-0',
              isScanning
                ? 'bg-neutral-200 text-neutral-500 border border-neutral-200'
                : 'bg-white border border-neutral-300 text-neutral-700 hover:bg-neutral-50'
            )}
          >
            {isScanning ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Camera className="w-4 h-4 text-neutral-600" />
            )}
            <span>
              {isScanning
                ? language === 'bn'
                  ? 'পড়া হচ্ছে...'
                  : 'Reading...'
                : language === 'bn'
                  ? 'বিলের ছবি দিন'
                  : 'Upload Bill Photo'}
            </span>
          </button>
        </div>

        {scanQualityNote && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-medium text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{scanQualityNote}</span>
          </div>
        )}

        {/* Editable Challan Review List */}
        {challanItems.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-neutral-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-900 tabular-nums">
                {language === 'bn'
                  ? `${challanItems.length}টি ঔষধ পাওয়া গেছে`
                  : `${challanItems.length} items ready for review`}
              </span>
              <input
                type="text"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                placeholder={
                  language === 'bn'
                    ? 'চালান নং (ঐচ্ছিক)'
                    : 'Invoice No. (optional)'
                }
                className="h-8 px-2.5 rounded-lg bg-white border border-neutral-300 text-xs text-neutral-900 focus:outline-none focus:border-[#143D2B] tabular-nums"
              />
            </div>

            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5">
              {challanItems.map((item, idx) => {
                const expAnn = computeExpiryAnnotation(item.expiryDateIso);
                const isExpired = expAnn.expiryBucket === 'EXPIRED';
                const isLowConf = item.confidence === 'LOW';
                const statusMeta = getAvailabilityBadgeMeta(
                  item.availabilityStatus,
                  language
                );

                return (
                  <div
                    key={`${item.brandName}-${idx}`}
                    className={cn(
                      'bg-white rounded-lg p-3 border space-y-2.5',
                      isExpired
                        ? 'border-red-200 bg-red-50/30'
                        : isLowConf
                          ? 'border-amber-200 bg-amber-50/30'
                          : 'border-neutral-200'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isExpired && (
                          <span className="px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-[#C53030] text-[11px] font-medium">
                            {language === 'bn' ? 'মেয়াদোত্তীর্ণ' : 'Expired'}
                          </span>
                        )}
                        {isLowConf && !isExpired && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
                            {language === 'bn' ? 'যাচাই করুন' : 'Check Row'}
                          </span>
                        )}
                        {item.isAntibiotic && (
                          <span className="px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-[#C53030] text-[11px] font-medium">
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
                            'px-2 py-0.5 rounded-full text-[11px] font-medium border inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer',
                            statusMeta.cls
                          )}
                        >
                          <span
                            className={cn(
                              'w-1.5 h-1.5 rounded-full',
                              statusMeta.dotCls
                            )}
                          />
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
                          className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-neutral-500 hover:text-[#C53030] hover:bg-red-50 transition-colors duration-150 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={item.brandName}
                        onChange={(e) =>
                          updateChallanRow(idx, { brandName: e.target.value })
                        }
                        placeholder="Brand"
                        className="col-span-2 h-8 px-2.5 rounded-lg bg-white border border-neutral-300 text-xs font-medium text-neutral-900 focus:border-[#143D2B] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={item.strength}
                        onChange={(e) =>
                          updateChallanRow(idx, { strength: e.target.value })
                        }
                        placeholder="Strength"
                        className="h-8 px-2.5 rounded-lg bg-white border border-neutral-300 text-xs text-neutral-900 tabular-nums focus:border-[#143D2B] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={item.batchNo}
                        onChange={(e) =>
                          updateChallanRow(idx, { batchNo: e.target.value })
                        }
                        placeholder="Batch No"
                        className="h-8 px-2.5 rounded-lg bg-white border border-neutral-300 text-xs font-mono text-neutral-900 tabular-nums focus:border-[#143D2B] focus:outline-none"
                      />
                      <input
                        type="date"
                        value={item.expiryDateIso || ''}
                        onChange={(e) =>
                          updateChallanRow(idx, {
                            expiryDateIso: e.target.value || null,
                          })
                        }
                        className="h-8 px-2.5 rounded-lg bg-white border border-neutral-300 text-xs text-neutral-900 tabular-nums focus:border-[#143D2B] focus:outline-none"
                      />
                      <div className="flex items-center gap-1.5">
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
                          className="w-16 h-8 px-2 rounded-lg bg-white border border-neutral-300 text-xs text-neutral-900 tabular-nums focus:border-[#143D2B] focus:outline-none"
                        />
                        <select
                          value={item.unitType}
                          onChange={(e) =>
                            updateChallanRow(idx, {
                              unitType: e.target.value as BatchUnitType,
                            })
                          }
                          className="flex-1 h-8 px-2 rounded-lg bg-white border border-neutral-300 text-xs text-neutral-900 focus:border-[#143D2B] focus:outline-none"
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
              className="w-full h-9 px-3.5 rounded-lg bg-[#143D2B] hover:bg-[#1B4F38] text-white text-sm font-medium tracking-normal transition-colors duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60"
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

      {/* Horizontal Divider */}
      <div className="relative flex items-center py-0.5">
        <div className="flex-grow border-t border-neutral-200" />
        <span className="shrink-0 mx-3 text-xs text-neutral-400 tracking-normal">
          {language === 'bn' ? 'অথবা নিজে লিখুন' : 'or enter manually'}
        </span>
        <div className="flex-grow border-t border-neutral-200" />
      </div>

      {/* =====================================================================
          SECTION 2: QUICK MANUAL ENTRY (CLEAN 2-COLUMN FORM GRID)
         ===================================================================== */}
      <form onSubmit={handleSaveManual} className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-neutral-900 tracking-normal">
            {language === 'bn' ? 'দ্রুত ম্যানুয়াল এন্ট্রি' : 'Quick Manual Entry'}
          </h3>

          {/* Live Editable Auto-Preset Availability Badge */}
          <button
            type="button"
            onClick={() => {
              const nextIdx =
                (AVAILABILITY_CYCLE.indexOf(effectiveManualStatus) + 1) %
                AVAILABILITY_CYCLE.length;
              setManualStatusOverride(AVAILABILITY_CYCLE[nextIdx]);
            }}
            title={
              language === 'bn'
                ? 'স্টক স্ট্যাটাস পরিবর্তন করতে ট্যাপ করুন'
                : 'Tap to toggle stock status'
            }
            className={cn(
              'px-2.5 py-0.5 rounded-full text-xs font-medium tracking-normal border inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer',
              manualBadge.cls
            )}
          >
            <span
              className={cn('w-1.5 h-1.5 rounded-full', manualBadge.dotCls)}
            />
            {manualBadge.label}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {/* Medicine Name (Full Width with Autocomplete) */}
          <div className="col-span-2 relative">
            <label className="block text-xs font-medium text-neutral-600 mb-1 tracking-normal">
              {language === 'bn' ? 'ঔষধের নাম' : 'Medicine Name'} *
            </label>
            <div className="flex items-center gap-2 h-9 px-3 rounded-lg bg-white border border-neutral-300 focus-within:border-[#143D2B] transition-colors duration-150">
              <Search className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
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
                className="flex-1 min-w-0 bg-transparent text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
              />
            </div>

            {showSuggestions && manualSuggestions.length > 0 && (
              <div className="absolute z-30 left-0 right-0 mt-1 bg-white rounded-lg border border-neutral-200 shadow-lg max-h-56 overflow-y-auto divide-y divide-neutral-100">
                {manualSuggestions.map((hit) => (
                  <button
                    key={hit.brandId}
                    type="button"
                    onMouseDown={(ev) => {
                      ev.preventDefault();
                      handleSelectSuggestion(hit);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-neutral-50 transition-colors duration-150 cursor-pointer flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-neutral-900 truncate">
                        {hit.brandName}{' '}
                        <span className="text-[#143D2B] font-normal tabular-nums">
                          {hit.strength}
                        </span>
                      </p>
                      <p className="text-xs text-neutral-500 truncate">
                        {hit.genericName} · {hit.dosageForm}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-neutral-700 tabular-nums shrink-0">
                      ৳{(hit.unitPrice || 0).toFixed(2)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Strength + Qty + Unit */}
          <div className="col-span-2 grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1 tracking-normal">
                {language === 'bn' ? 'মাত্রা' : 'Strength'}
              </label>
              <input
                type="text"
                value={manualStrength}
                onChange={(e) => setManualStrength(e.target.value)}
                placeholder="20 mg"
                className="w-full h-9 px-3 rounded-lg bg-white border border-neutral-300 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#143D2B] focus:outline-none tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1 tracking-normal">
                {language === 'bn' ? 'পরিমাণ' : 'Qty'} *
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
                className="w-full h-9 px-3 rounded-lg bg-white border border-neutral-300 text-sm text-neutral-900 focus:border-[#143D2B] focus:outline-none tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1 tracking-normal">
                {language === 'bn' ? 'ইউনিট' : 'Unit'}
              </label>
              <select
                value={manualUnitType}
                onChange={(e) => {
                  setManualUnitType(e.target.value as BatchUnitType);
                  setManualStatusOverride(null);
                }}
                className="w-full h-9 px-2.5 rounded-lg bg-white border border-neutral-300 text-sm text-neutral-900 focus:border-[#143D2B] focus:outline-none"
              >
                {UNIT_OPTIONS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {language === 'bn' ? u.labelBn : u.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Manufacturer + Batch No. */}
          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1 tracking-normal">
              {language === 'bn' ? 'কোম্পানি' : 'Manufacturer'}
            </label>
            <input
              type="text"
              value={manualManufacturer}
              onChange={(e) => setManualManufacturer(e.target.value)}
              placeholder="Square / Renata"
              className="w-full h-9 px-3 rounded-lg bg-white border border-neutral-300 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#143D2B] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1 tracking-normal">
              {language === 'bn' ? 'ব্যাচ নং' : 'Batch No.'}
            </label>
            <input
              type="text"
              value={manualBatchNo}
              onChange={(e) => setManualBatchNo(e.target.value)}
              placeholder="HC-2604A"
              className="w-full h-9 px-3 rounded-lg bg-white border border-neutral-300 text-sm font-mono text-neutral-900 placeholder:text-neutral-400 focus:border-[#143D2B] focus:outline-none tabular-nums"
            />
          </div>

          {/* Expiry Date (Full Width) */}
          <div className="col-span-2">
            <label className="block text-xs font-medium text-neutral-600 mb-1 tracking-normal">
              {language === 'bn' ? 'মেয়াদ উত্তীর্ণের তারিখ' : 'Expiry Date'}
            </label>
            <input
              type="date"
              value={manualExpiry}
              onChange={(e) => setManualExpiry(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-white border border-neutral-300 text-sm text-neutral-900 focus:border-[#143D2B] focus:outline-none tabular-nums"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 p-3 rounded-lg bg-neutral-50 border border-neutral-200 text-xs font-medium text-neutral-800 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={manualIsAntibiotic}
            onChange={(e) => setManualIsAntibiotic(e.target.checked)}
            className="w-4 h-4 rounded accent-[#143D2B]"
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
            'w-full h-9 px-3.5 rounded-lg text-sm font-medium tracking-normal transition-colors duration-150 active:scale-[0.98]',
            isSavingManual || !manualQuery.trim()
              ? 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
              : 'bg-[#143D2B] hover:bg-[#1B4F38] text-white cursor-pointer'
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
      </form>
    </div>
  );
}
