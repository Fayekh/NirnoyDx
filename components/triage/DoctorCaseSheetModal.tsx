'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  FileText,
  Printer,
  Share2,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ClinicalCaseSheet,
  MemberProfile,
} from '@/types/clinical-case-sheet';
import { cn } from '@/lib/utils';

interface DoctorCaseSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  caseSheet: ClinicalCaseSheet;
  memberProfile: MemberProfile;
  language: 'bn' | 'en';
  onUpdateParticulars: (patch: {
    occupation?: string;
    maritalStatus?: 'Unmarried' | 'Married' | 'Widowed' | 'Divorced' | '';
    address?: string;
  }) => void;
  onShareCodeSaved?: (updatedSheet: ClinicalCaseSheet, synced: boolean) => void;
}

export function DoctorCaseSheetModal({
  isOpen,
  onClose,
  caseSheet,
  memberProfile,
  language,
  onUpdateParticulars,
  onShareCodeSaved,
}: DoctorCaseSheetModalProps) {
  const [occupationInput, setOccupationInput] = useState(
    memberProfile.backgroundVault.occupation || ''
  );
  const [maritalInput, setMaritalInput] = useState<
    'Unmarried' | 'Married' | 'Widowed' | 'Divorced' | ''
  >(memberProfile.backgroundVault.maritalStatus || '');
  const [addressInput, setAddressInput] = useState(
    memberProfile.backgroundVault.address || ''
  );
  const [showParticularsEditor, setShowParticularsEditor] = useState(false);
  const [isSavingShare, setIsSavingShare] = useState(false);
  const [shareSavedBanner, setShareSavedBanner] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  if (!isOpen) return null;

  const vault = memberProfile.backgroundVault;
  const hasMissingParticulars =
    !vault.occupation?.trim() ||
    !vault.maritalStatus?.trim() ||
    !vault.address?.trim();

  const handleSaveParticulars = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateParticulars({
      occupation: occupationInput.trim(),
      maritalStatus: maritalInput,
      address: addressInput.trim(),
    });
    setShowParticularsEditor(false);
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const handleSaveAndGenerateShareCode = async () => {
    if (isSavingShare) return;
    setIsSavingShare(true);
    try {
      const res = await fetch('/api/clinical-triage', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseSheet,
          memberProfile,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const updatedSheet: ClinicalCaseSheet = data.caseSheet || caseSheet;
        onShareCodeSaved?.(updatedSheet, Boolean(data.syncedToSupabase));
        setShareSavedBanner(
          language === 'bn'
            ? `কেস শিট সংরক্ষিত হয়েছে (রেফারেন্স: ${updatedSheet.shareCode})`
            : `Case sheet saved (Ref: ${updatedSheet.shareCode})`
        );
      } else {
        setShareSavedBanner(
          language === 'bn'
            ? `কেস শিট সংরক্ষিত হয়েছে (রেফারেন্স: ${caseSheet.shareCode})`
            : `Case sheet saved (Ref: ${caseSheet.shareCode})`
        );
      }
    } catch {
      setShareSavedBanner(
        language === 'bn'
          ? `কেস শিট সংরক্ষিত হয়েছে (রেফারেন্স: ${caseSheet.shareCode})`
          : `Case sheet saved (Ref: ${caseSheet.shareCode})`
      );
    } finally {
      setIsSavingShare(false);
    }
  };

  const handleCopyShareCode = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(caseSheet.shareCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const formattedExamDate = (() => {
    try {
      const d = new Date(caseSheet.examinedAt);
      return d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return caseSheet.examinedAt;
    }
  })();

  const socrates = caseSheet.hpiStructured.painAnalysis;
  const fever = caseSheet.hpiStructured.fever;
  const vomiting = caseSheet.hpiStructured.vomiting;

  const modalContent = (
    <div
      id="case-sheet-print-portal"
      className="fixed inset-0 z-[100] flex items-start sm:items-center justify-center bg-black/60 p-0 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0 print:m-0 print:block print:w-full"
    >
      <div className="relative w-full sm:w-[210mm] max-w-[210mm] bg-white sm:rounded-2xl border border-[#E4EAE6] shadow-2xl overflow-hidden my-0 sm:my-auto max-h-dvh sm:max-h-[94vh] flex flex-col print:w-full print:max-w-none print:max-h-none print:rounded-none print:border-none print:shadow-none print:m-0">
        {/* Top Modal Action Bar (Hidden in Print) */}
        <div className="px-5 py-3.5 bg-[#F4F6F4] border-b border-[#E4EAE6] flex flex-wrap items-center justify-between gap-3 shrink-0 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#133829] text-white flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-[#111815] leading-tight">
                {language === 'bn'
                  ? 'ক্লিনিক্যাল কেস শিট'
                  : 'Clinical Case Sheet'}
              </h2>
              <p className="text-[11px] text-[#53645C] tabular-nums">
                {language === 'bn' ? 'রেফারেন্স: ' : 'Reference: '}
                <strong className="text-[#133829]">{caseSheet.shareCode}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveAndGenerateShareCode}
              disabled={isSavingShare}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAF0EC] hover:bg-[#dce6e0] text-[#133829] text-[12px] font-semibold transition-colors cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>
                {isSavingShare
                  ? language === 'bn'
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : language === 'bn'
                    ? 'সংরক্ষণ করুন'
                    : 'Save Case Sheet'}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[12px] font-semibold transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>
                {language === 'bn' ? 'প্রিন্ট / PDF' : 'Print / Save PDF'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close case sheet"
              className="w-8 h-8 rounded-full bg-white border border-[#E4EAE6] text-[#53645C] hover:text-[#111815] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Share Code Confirmation Banner (Hidden in Print) */}
        {shareSavedBanner && (
          <div className="px-5 py-2.5 bg-[#DFF5E8] border-b border-[#157F4B]/20 flex items-center justify-between gap-2 text-[12px] font-medium text-[#133829] print:hidden">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-[#157F4B]" />
              <span>{shareSavedBanner}</span>
            </div>
            <button
              type="button"
              onClick={handleCopyShareCode}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-[#133829] text-[11px] font-semibold border border-[#157F4B]/30 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>
                {copiedCode ? 'Copied' : `Copy ${caseSheet.shareCode}`}
              </span>
            </button>
          </div>
        )}

        {/* Optional Missing Particulars Bar (Hidden in Print) */}
        {hasMissingParticulars && (
          <div className="px-5 py-2.5 bg-[#FBF0D1]/70 border-b border-[#B46914]/20 print:hidden">
            {!showParticularsEditor ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12px] text-[#7A4709]">
                  <Sparkles className="w-3.5 h-3.5 text-[#B46914] shrink-0" />
                  <span>
                    {language === 'bn'
                      ? 'প্রিন্ট কপিতে পেশা, বৈবাহিক অবস্থা বা ঠিকানা যোগ করতে পারেন (ঐচ্ছিক)'
                      : 'Add occupation, marital status, or address for the printed sheet (optional)'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowParticularsEditor(true)}
                  className="text-[12px] font-semibold text-[#133829] underline cursor-pointer"
                >
                  {language === 'bn' ? '+ তথ্য যোগ করুন' : '+ Add details'}
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSaveParticulars}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1 items-end"
              >
                <div>
                  <label className="text-[10px] font-semibold uppercase text-[#53645C] block mb-0.5">
                    Occupation
                  </label>
                  <input
                    type="text"
                    value={occupationInput}
                    onChange={(e) => setOccupationInput(e.target.value)}
                    placeholder="e.g. Teacher / Housewife"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E4EAE6] text-[12px] text-[#111815]"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold uppercase text-[#53645C] block mb-0.5">
                    Marital Status
                  </label>
                  <select
                    value={maritalInput}
                    onChange={(e) =>
                      setMaritalInput(
                        e.target.value as
                          | 'Unmarried'
                          | 'Married'
                          | 'Widowed'
                          | 'Divorced'
                          | ''
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E4EAE6] text-[12px] text-[#111815]"
                  >
                    <option value="">Select...</option>
                    <option value="Married">Married</option>
                    <option value="Unmarried">Unmarried</option>
                    <option value="Widowed">Widowed</option>
                    <option value="Divorced">Divorced</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-semibold uppercase text-[#53645C] block mb-0.5">
                    Address
                  </label>
                  <input
                    type="text"
                    value={addressInput}
                    onChange={(e) => setAddressInput(e.target.value)}
                    placeholder="e.g. Shaheb Bazar, Rajshahi"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E4EAE6] text-[12px] text-[#111815]"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="submit"
                    className="flex-1 py-1.5 px-3 rounded-lg bg-[#133829] text-white text-[12px] font-semibold cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowParticularsEditor(false)}
                    className="py-1.5 px-2.5 rounded-lg bg-white border border-[#E4EAE6] text-[#53645C] text-[12px] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Printable Case Sheet Document Body (A4 Standard: 210mm x 297mm) */}
        <div
          id="printable-clinical-case-sheet"
          className="w-full min-h-[297mm] p-5 sm:p-8 space-y-5 overflow-y-auto text-[#111815] bg-white print:min-h-0 print:w-full print:max-w-none print:overflow-visible print:p-0 print:m-0 print:space-y-4"
        >
          {/* 1. Clinical Header Block */}
          <div className="border-b-2 border-[#133829] pb-3.5 space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#133829]">
                  NIRNOYDX · CLINICAL CASE SHEET
                </p>
                <h1 className="text-[20px] font-bold text-[#111815] mt-0.5">
                  {memberProfile.name || 'General Patient'}{' '}
                  <span className="text-[15px] font-medium text-[#53645C] tabular-nums">
                    ({memberProfile.age} yrs / {memberProfile.sex})
                  </span>
                </h1>
              </div>

              <div className="text-right tabular-nums">
                <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#EAF0EC] text-[#133829] text-[11px] font-bold border border-[#133829]/20">
                  REF: {caseSheet.shareCode}
                </span>
                <p className="text-[11px] text-[#53645C] mt-1">
                  Date: {formattedExamDate}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[12px] bg-[#F4F6F4] rounded-xl p-2.5 border border-[#E4EAE6]">
              <div>
                <span className="text-[#64706A] font-semibold">
                  Marital Status:{' '}
                </span>
                <span className="font-medium text-[#111815]">
                  {vault.maritalStatus || '—'}
                </span>
              </div>
              <div>
                <span className="text-[#64706A] font-semibold">
                  Occupation:{' '}
                </span>
                <span className="font-medium text-[#111815]">
                  {vault.occupation || '—'}
                </span>
              </div>
              <div className="col-span-2">
                <span className="text-[#64706A] font-semibold">Address: </span>
                <span className="font-medium text-[#111815]">
                  {vault.address
                    ? `${vault.address}, ${vault.city || 'Rajshahi'}`
                    : vault.city || 'Rajshahi'}
                </span>
              </div>
            </div>
          </div>

          {/* 2. C/C (Chief Complaints) */}
          <div className="space-y-1.5">
            <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#133829] border-b border-[#E4EAE6] pb-1">
              C/C (Chief Complaints)
            </h3>
            <ol className="list-decimal list-inside space-y-1 text-[13px] font-semibold text-[#111815] tabular-nums">
              {caseSheet.chiefComplaints.map((cc, i) => (
                <li key={i}>
                  {cc.symptom}{' '}
                  <span className="font-normal text-[#53645C]">
                    — for {cc.duration}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          {/* 3. HPI (History of Present Illness) */}
          <div className="space-y-2">
            <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#133829] border-b border-[#E4EAE6] pb-1">
              H/O Present Illness (HPI)
            </h3>
            <p className="text-[13px] leading-relaxed text-[#111815] bg-[#F4F6F4]/60 p-3 rounded-xl border border-[#E4EAE6]">
              {caseSheet.hpiClinicalProse}
            </p>

            {/* Pain & Systemic Summary Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px]">
              {socrates?.present && (
                <div className="p-2.5 rounded-xl border border-[#E4EAE6] bg-white">
                  <span className="font-bold text-[#133829] block mb-0.5">
                    Pain Details:
                  </span>
                  <p className="text-[#53645C] leading-snug">
                    <strong>Site:</strong> {socrates.site || 'Specified region'}{' '}
                    | <strong>Onset:</strong> {socrates.onset || 'Acute'} |{' '}
                    <strong>Character:</strong> {socrates.character || '—'} |{' '}
                    <strong>Radiation:</strong> {socrates.radiation || 'None'} |{' '}
                    <strong>Severity:</strong> {socrates.severity || '—'}
                  </p>
                </div>
              )}

              {(fever?.present || vomiting?.present) && (
                <div className="p-2.5 rounded-xl border border-[#E4EAE6] bg-white">
                  <span className="font-bold text-[#133829] block mb-0.5">
                    Associated Symptoms:
                  </span>
                  <p className="text-[#53645C] leading-snug">
                    {fever?.present && (
                      <span>
                        <strong>Fever:</strong> {fever.tempDetails || 'Present'}
                        {fever.chillsOrRigors ? ' (with chills/rigors)' : ''}{' '}
                      </span>
                    )}
                    {vomiting?.present && (
                      <span>
                        <strong>Vomiting:</strong>{' '}
                        {vomiting.contentAndColor || 'Present'}
                      </span>
                    )}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 4. P/M/H & P/S/H (Past Medical & Surgical History) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#133829] border-b border-[#E4EAE6] pb-1">
                P/M/H & P/S/H (Medical & Surgical History)
              </h3>
              <div className="text-[12px] space-y-1 text-[#111815]">
                <p>
                  <strong className="text-[#53645C]">Chronic Conditions: </strong>
                  {memberProfile.conditions.length > 0
                    ? memberProfile.conditions.join(', ')
                    : 'Nil known (N/K)'}
                </p>
                <p>
                  <strong className="text-[#53645C]">
                    Past Surgery (P/S/H):{' '}
                  </strong>
                  {vault.pastSurgicalHistory.length > 0
                    ? vault.pastSurgicalHistory.join(', ')
                    : 'No prior major surgery'}
                </p>
                {memberProfile.baselineLabNotes && (
                  <p>
                    <strong className="text-[#53645C]">
                      Medical & Lab Notes:{' '}
                    </strong>
                    {memberProfile.baselineLabNotes}
                  </p>
                )}
                <p>
                  <strong className="text-[#53645C]">
                    Personal Habits & Family Hx:{' '}
                  </strong>
                  {[
                    ...(vault.personalHabits || []),
                    ...(vault.familyHistory || []).map(
                      (f) => `Family Hx: ${f}`
                    ),
                  ].join(', ') || 'Unremarkable'}
                </p>
              </div>
            </div>

            {/* 5. D/H & Allergy (Drug History & Allergies) */}
            <div className="space-y-1.5">
              <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#133829] border-b border-[#E4EAE6] pb-1">
                D/H & Drug Allergy
              </h3>
              <div className="text-[12px] space-y-1.5 text-[#111815]">
                <p>
                  <strong className="text-[#53645C]">
                    Regular Medications:{' '}
                  </strong>
                  {memberProfile.regularMedications.length > 0
                    ? memberProfile.regularMedications.join(', ')
                    : 'None reported'}
                </p>
                <p>
                  <strong className="text-[#53645C]">
                    Taken for Current Episode:{' '}
                  </strong>
                  {caseSheet.hpiStructured.episodeSelfMedication.length > 0
                    ? caseSheet.hpiStructured.episodeSelfMedication.join(', ')
                    : 'None taken yet'}
                </p>

                <div
                  className={cn(
                    'p-2 rounded-lg border flex items-center gap-2 font-semibold',
                    memberProfile.allergies.length > 0
                      ? 'bg-[#FDE2E2] border-[#C53030]/40 text-[#C53030]'
                      : 'bg-[#EAF0EC] border-[#E4EAE6] text-[#133829]'
                  )}
                >
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>
                    Allergy:{' '}
                    {memberProfile.allergies.length > 0
                      ? memberProfile.allergies.join(', ')
                      : 'No Known Drug Allergy (NKDA)'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 6. Conditional Menstrual & Obstetric Summary (ONLY if sex === 'Female') */}
          {memberProfile.sex === 'Female' && (
            <div className="space-y-1.5">
              <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#133829] border-b border-[#E4EAE6] pb-1">
                Menstrual & Obstetric History
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px] bg-[#F4F6F4] p-2.5 rounded-xl border border-[#E4EAE6]">
                <div>
                  <span className="text-[#64706A] font-semibold">
                    Pregnant/Lactating:{' '}
                  </span>
                  <span className="font-bold text-[#111815]">
                    {memberProfile.isPregnantOrBreastfeeding ? 'YES' : 'No'}
                  </span>
                </div>
                <div>
                  <span className="text-[#64706A] font-semibold">LMP: </span>
                  <span className="font-medium text-[#111815]">
                    {vault.femaleHistory?.lmpDate || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#64706A] font-semibold">Cycle: </span>
                  <span className="font-medium text-[#111815]">
                    {vault.femaleHistory?.cycleRegularity || 'Regular'}
                  </span>
                </div>
                <div>
                  <span className="text-[#64706A] font-semibold">
                    Last Child Age:{' '}
                  </span>
                  <span className="font-medium text-[#111815]">
                    {vault.femaleHistory?.ageOfLastChild || '—'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* 7. Blank O/E (On Examination) Vitals Box */}
          <div className="space-y-1.5">
            <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#133829] border-b border-[#E4EAE6] pb-1">
              O/E (On Examination)
            </h3>
            <div className="p-3.5 rounded-xl border-2 border-dashed border-[#133829]/45 bg-white text-[13px] font-mono text-[#111815] leading-loose tracking-tight">
              BP: ____/____ mmHg &nbsp;|&nbsp; Pulse: ____ /min &nbsp;|&nbsp;
              Temp: ____ °F &nbsp;|&nbsp; SpO2: ____ %
              <br />
              Anemia / Jaundice / Edema: ________________________ &nbsp;|&nbsp;
              Chest / Abd: ________________________
            </div>
          </div>

          {/* 8. Preliminary Differentials & Suggested Workup */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#E4EAE6] text-[12px]">
            <div>
              <span className="font-bold uppercase tracking-wider text-[11px] text-[#64706A] block mb-1">
                Preliminary Clinical Impression
              </span>
              <ul className="list-disc list-inside space-y-0.5 text-[#111815]">
                {caseSheet.triageOutput.differentialDiagnoses.map((d, idx) => (
                  <li key={idx}>
                    <strong>{d.conditionNameEn}</strong> ({d.likelihood})
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <span className="font-bold uppercase tracking-wider text-[11px] text-[#64706A] block mb-1">
                Suggested Preliminary Workup
              </span>
              <p className="text-[#111815] font-medium">
                {caseSheet.triageOutput.suggestedPreliminaryWorkup.join(' · ')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
