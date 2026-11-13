'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileText,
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

/**
 * Wraps text lines onto a 2D canvas context within maxWidth and returns the new Y coordinate.
 */
function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(/\s+/).filter(Boolean);
  let line = '';
  let currentY = y;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && i > 0) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

/**
 * Resolves honest, non-fabricated clinical history strings based on what the patient actually answered or confirmed.
 */
function resolveHonestCaseSheetFields(
  caseSheet: ClinicalCaseSheet,
  memberProfile: MemberProfile
) {
  const vault = memberProfile.backgroundVault;
  const answered = new Set(caseSheet.answeredFields || []);

  const chronicConditionsText =
    memberProfile.conditions.length > 0
      ? memberProfile.conditions.join(', ')
      : memberProfile.conditionsConfirmedNone ||
          answered.has('profile.comorbidities')
        ? 'No Chronic Conditions'
        : 'Not mentioned';

  const pastSurgeryText =
    vault.pastSurgicalHistory.length > 0
      ? vault.pastSurgicalHistory.join(', ')
      : memberProfile.surgeriesConfirmedNone ||
          answered.has('profile.pastSurgicalHistory')
        ? 'No Past Surgery'
        : 'Not mentioned';

  const regularMedsText =
    memberProfile.regularMedications.length > 0
      ? memberProfile.regularMedications.join(', ')
      : memberProfile.regularMedsConfirmedNone
        ? 'No Regular Medicines'
        : 'Not mentioned';

  const episodeMedsText =
    caseSheet.hpiStructured.episodeSelfMedication.length > 0
      ? caseSheet.hpiStructured.episodeSelfMedication.join(', ')
      : answered.has('episodeSelfMedication')
        ? 'None taken'
        : 'Not mentioned';

  const allergyStatus: 'HAS_ALLERGY' | 'CONFIRMED_NKDA' | 'UNVERIFIED' =
    memberProfile.allergies.length > 0
      ? 'HAS_ALLERGY'
      : memberProfile.allergiesConfirmedNone ||
          answered.has('profile.allergies')
        ? 'CONFIRMED_NKDA'
        : 'UNVERIFIED';

  const allergyText =
    allergyStatus === 'HAS_ALLERGY'
      ? memberProfile.allergies.join(', ')
      : allergyStatus === 'CONFIRMED_NKDA'
        ? 'No Drug Allergies'
        : 'Not mentioned';

  const habitsAndFamilyList = [
    ...(vault.personalHabits || []),
    ...(vault.familyHistory || []).map((f) => `Family Hx: ${f}`),
  ];
  const habitsAndFamilyText =
    habitsAndFamilyList.length > 0
      ? habitsAndFamilyList.join(', ')
      : answered.has('profile.personalHabits')
        ? 'None'
        : 'Not mentioned';

  return {
    chronicConditionsText,
    pastSurgeryText,
    regularMedsText,
    episodeMedsText,
    allergyStatus,
    allergyText,
    habitsAndFamilyText,
  };
}

/**
 * Generates a true A4 (1240 x 1754 px, 210:297 aspect ratio) high-resolution PNG Blob
 * of the Clinical Case Sheet with full-width content and zero extra side margins.
 */
async function generateA4CaseSheetBlob(
  caseSheet: ClinicalCaseSheet,
  memberProfile: MemberProfile,
  formattedExamDate: string
): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  const W = 1240;
  const H = 1754;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const padX = 56;
  const contentW = W - padX * 2;
  const vault = memberProfile.backgroundVault;
  const honest = resolveHonestCaseSheetFields(caseSheet, memberProfile);

  // White A4 Page Canvas
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Top Forest Green Banner Block
  ctx.fillStyle = '#133829';
  ctx.fillRect(0, 0, W, 136);

  ctx.fillStyle = '#DFF5E8';
  ctx.font = 'bold 17px Poppins, sans-serif';
  ctx.fillText('NIRNOYDX · DOCTOR CASE SHEET (A4)', padX, 44);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 20px Poppins, sans-serif';
  ctx.fillText(`REF: ${caseSheet.shareCode}`, W - padX, 44);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px Poppins, sans-serif';
  const vitalsSuffix = [
    `${memberProfile.age} yrs`,
    memberProfile.sex,
    memberProfile.bloodGroup ? `Blood: ${memberProfile.bloodGroup}` : '',
    memberProfile.weightKg ? `${memberProfile.weightKg} kg` : '',
  ]
    .filter(Boolean)
    .join('  •  ');
  ctx.fillText(
    `${memberProfile.name || 'General Patient'}  (${vitalsSuffix})`,
    padX,
    92
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#DFF5E8';
  ctx.font = '600 18px Poppins, sans-serif';
  ctx.fillText(`Date: ${formattedExamDate}`, W - padX, 92);
  ctx.textAlign = 'left';

  let y = 156;

  // High-Contrast Patient Particulars Bar
  ctx.fillStyle = '#EAF0EC';
  ctx.fillRect(padX, y, contentW, 56);
  ctx.strokeStyle = '#133829';
  ctx.lineWidth = 2;
  ctx.strokeRect(padX, y, contentW, 56);

  const addrText = vault.address
    ? `${vault.address}, ${vault.city || 'Rajshahi'}`
    : vault.city || 'Rajshahi';
  ctx.fillStyle = '#111815';
  ctx.font = 'bold 18px Poppins, sans-serif';
  ctx.fillText(
    `Marital Status: ${vault.maritalStatus || 'Not mentioned'}    |    Occupation: ${vault.occupation || 'Not mentioned'}    |    Address: ${addrText}`,
    padX + 20,
    y + 35
  );

  y += 78;

  // Helper to draw high-contrast dark green section header bar
  const drawSectionBar = (title: string) => {
    ctx.fillStyle = '#133829';
    ctx.fillRect(padX, y, contentW, 38);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 18px Poppins, sans-serif';
    ctx.fillText(title, padX + 16, y + 26);
    y += 58;
  };

  // Section 1: Problems & Symptoms Reported
  drawSectionBar('1. PROBLEMS & SYMPTOMS REPORTED');

  if (caseSheet.patientStatement) {
    ctx.fillStyle = '#133829';
    ctx.font = 'bold 19px Poppins, sans-serif';
    y = drawWrappedText(
      ctx,
      `Patient Said: “${caseSheet.patientStatement}”`,
      padX + 8,
      y,
      contentW - 16,
      28
    );
    y += 4;
  }

  ctx.fillStyle = '#111815';
  ctx.font = 'bold 21px Poppins, sans-serif';
  caseSheet.chiefComplaints.forEach((cc, idx) => {
    y = drawWrappedText(
      ctx,
      `${idx + 1}. ${cc.symptom}  —  ${cc.duration}`,
      padX + 8,
      y,
      contentW - 16,
      30
    );
  });

  // High-Contrast Assumptions Box First (Before Technical Details)
  if (
    caseSheet.clinicalAssumptions &&
    caseSheet.clinicalAssumptions.length > 0
  ) {
    y += 10;
    const assumpLines = caseSheet.clinicalAssumptions.slice(0, 3);
    const boxH = 38 + assumpLines.length * 28;
    ctx.fillStyle = '#FFF8E6';
    ctx.fillRect(padX, y, contentW, boxH);
    ctx.strokeStyle = '#D9822B';
    ctx.lineWidth = 2;
    ctx.strokeRect(padX, y, contentW, boxH);

    ctx.fillStyle = '#6E3B04';
    ctx.font = 'bold 17px Poppins, sans-serif';
    ctx.fillText('WHAT WE ASSUMED (IN SIMPLE WORDS):', padX + 16, y + 26);
    let ay = y + 52;
    ctx.fillStyle = '#3D2000';
    ctx.font = '600 16px Poppins, sans-serif';
    assumpLines.forEach((assump) => {
      ay = drawWrappedText(
        ctx,
        `• ${assump}`,
        padX + 16,
        ay,
        contentW - 32,
        24
      );
    });
    y += boxH + 18;
  } else {
    y += 14;
  }

  // Section 2: Summary of Present Illness
  drawSectionBar('2. SUMMARY OF PRESENT ILLNESS');

  ctx.fillStyle = '#111815';
  ctx.font = '600 20px Poppins, sans-serif';
  y = drawWrappedText(
    ctx,
    caseSheet.hpiClinicalProse,
    padX + 8,
    y,
    contentW - 16,
    30
  );

  const socrates = caseSheet.hpiStructured.painAnalysis;
  if (socrates?.present) {
    y += 6;
    ctx.fillStyle = '#133829';
    ctx.font = 'bold 18px Poppins, sans-serif';
    y = drawWrappedText(
      ctx,
      `Pain Details:  Site: ${socrates.site || 'Not mentioned'}  |  Onset: ${socrates.onset || 'Not mentioned'}  |  Character: ${socrates.character || 'Not mentioned'}  |  Radiation: ${socrates.radiation || 'Not mentioned'}  |  Severity: ${socrates.severity || 'Not mentioned'}`,
      padX + 8,
      y,
      contentW - 16,
      27
    );
  }

  y += 14;

  // Section 3: Medical History, Medicines & Drug Allergies
  drawSectionBar('3. MEDICAL HISTORY, REGULAR MEDICINES & DRUG ALLERGIES');

  ctx.fillStyle = '#111815';
  ctx.font = 'bold 19px Poppins, sans-serif';
  y = drawWrappedText(
    ctx,
    `• Chronic Conditions: ${honest.chronicConditionsText}     |     Past Surgery: ${honest.pastSurgeryText}`,
    padX + 8,
    y,
    contentW - 16,
    29
  );

  y = drawWrappedText(
    ctx,
    `• Regular Medicines: ${honest.regularMedsText}     |     Taken for This Problem: ${honest.episodeMedsText}`,
    padX + 8,
    y,
    contentW - 16,
    29
  );

  if (memberProfile.baselineLabNotes) {
    y = drawWrappedText(
      ctx,
      `• Recent Test Reports: ${memberProfile.baselineLabNotes}`,
      padX + 8,
      y,
      contentW - 16,
      28
    );
  }

  ctx.fillStyle =
    honest.allergyStatus === 'HAS_ALLERGY'
      ? '#B91C1C'
      : honest.allergyStatus === 'CONFIRMED_NKDA'
        ? '#133829'
        : '#8A4D0B';
  ctx.font = 'bold 20px Poppins, sans-serif';
  y = drawWrappedText(
    ctx,
    `• DRUG ALLERGY: ${honest.allergyText}`,
    padX + 8,
    y + 4,
    contentW - 16,
    30
  );

  if (memberProfile.sex === 'Female') {
    ctx.fillStyle = '#111815';
    ctx.font = 'bold 18px Poppins, sans-serif';
    y = drawWrappedText(
      ctx,
      `• Women's Health: Pregnant/Lactating: ${memberProfile.isPregnantOrBreastfeeding ? 'YES' : 'No'}  |  LMP: ${vault.femaleHistory?.lmpDate || 'Not mentioned'}  |  Cycle: ${vault.femaleHistory?.cycleRegularity || 'Not mentioned'}`,
      padX + 8,
      y + 2,
      contentW - 16,
      27
    );
  }

  y += 14;

  // Section 4: Doctor's Examination Box (O/E)
  drawSectionBar("4. DOCTOR'S EXAMINATION (O/E — VITALS & FINDINGS)");
  y -= 10;

  ctx.fillStyle = '#F9FBF9';
  ctx.fillRect(padX, y, contentW, 96);
  ctx.strokeStyle = '#133829';
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(padX, y, contentW, 96);
  ctx.setLineDash([]);

  ctx.fillStyle = '#111815';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(
    'BP: ______/______ mmHg   |   Pulse: ______ /min   |   Temp: ______ °F   |   SpO2: ______ %',
    padX + 24,
    y + 38
  );
  ctx.fillText(
    'Anemia / Jaundice / Edema: ______________________   |   Chest / Abd: ______________________',
    padX + 24,
    y + 76
  );

  y += 120;

  // Section 5: Possible Causes & Suggested Tests
  drawSectionBar('5. POSSIBLE CAUSES & SUGGESTED TESTS');

  ctx.fillStyle = '#111815';
  ctx.font = 'bold 19px Poppins, sans-serif';
  y = drawWrappedText(
    ctx,
    `Recommended Specialist: ${caseSheet.triageOutput.recommendedSpecialtyTitleEn}  (${caseSheet.triageOutput.urgency})`,
    padX + 8,
    y,
    contentW - 16,
    28
  );

  const diffs = caseSheet.triageOutput.differentialDiagnoses
    .map((d) => `${d.conditionNameEn} (${d.likelihood})`)
    .join('   •   ');
  y = drawWrappedText(
    ctx,
    `Possible Causes: ${diffs}`,
    padX + 8,
    y + 4,
    contentW - 16,
    28
  );

  const workup =
    caseSheet.triageOutput.suggestedPreliminaryWorkup.join('   •   ');
  y = drawWrappedText(
    ctx,
    `Suggested Tests: ${workup}`,
    padX + 8,
    y + 4,
    contentW - 16,
    28
  );

  // Footer
  ctx.fillStyle = '#133829';
  ctx.font = 'bold 15px Poppins, sans-serif';
  ctx.fillText(
    `NirnoyDx Case Sheet  •  Reference Code: ${caseSheet.shareCode}`,
    padX,
    H - 32
  );

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0);
  });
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
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  if (!isOpen) return null;

  const vault = memberProfile.backgroundVault;
  const honest = resolveHonestCaseSheetFields(caseSheet, memberProfile);
  const hasMissingParticulars =
    !vault.occupation?.trim() ||
    !vault.maritalStatus?.trim() ||
    !vault.address?.trim();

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

  const handleSaveParticulars = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateParticulars({
      occupation: occupationInput.trim(),
      maritalStatus: maritalInput,
      address: addressInput.trim(),
    });
    setShowParticularsEditor(false);
  };

  const syncCaseSheetToServer = async () => {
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
      }
    } catch {
      // Non-blocking sync
    }
  };

  const handleDownloadCaseSheet = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      void syncCaseSheetToServer();
      const blob = await generateA4CaseSheetBlob(
        caseSheet,
        memberProfile,
        formattedExamDate
      );
      if (blob) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `NirnoyDx-CaseSheet-${caseSheet.shareCode}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
        setStatusBanner(
          language === 'bn'
            ? `A4 কেস শিট ডাউনলোড হয়েছে (${caseSheet.shareCode})`
            : `Downloaded A4 Case Sheet (${caseSheet.shareCode})`
        );
      }
    } finally {
      setIsDownloading(false);
    }
  };

  const handleShareCaseSheet = async () => {
    if (isSharing) return;
    setIsSharing(true);
    try {
      void syncCaseSheetToServer();
      const complaintsText = caseSheet.chiefComplaints
        .map((c) => `${c.symptom} (${c.duration})`)
        .join(', ');
      const shareSummaryText = [
        `NirnoyDx Clinical Case Sheet (${caseSheet.shareCode})`,
        `Patient: ${memberProfile.name || 'General Patient'} (${memberProfile.age}y / ${memberProfile.sex})`,
        `Chief Complaints: ${complaintsText}`,
        `HPI: ${caseSheet.hpiClinicalProse}`,
        `Recommended Specialist: ${caseSheet.triageOutput.recommendedSpecialtyTitleEn}`,
        `Suggested Workup: ${caseSheet.triageOutput.suggestedPreliminaryWorkup.join(', ')}`,
      ].join('\n');

      const blob = await generateA4CaseSheetBlob(
        caseSheet,
        memberProfile,
        formattedExamDate
      );

      if (typeof navigator !== 'undefined' && navigator.share) {
        try {
          if (blob && typeof File !== 'undefined' && navigator.canShare) {
            const file = new File(
              [blob],
              `NirnoyDx-CaseSheet-${caseSheet.shareCode}.png`,
              { type: 'image/png' }
            );
            if (navigator.canShare({ files: [file] })) {
              await navigator.share({
                title: `Clinical Case Sheet (${caseSheet.shareCode})`,
                text: shareSummaryText,
                files: [file],
              });
              setStatusBanner(
                language === 'bn'
                  ? 'কেস শিট সফলভাবে শেয়ার করা হয়েছে'
                  : 'Case sheet shared successfully'
              );
              return;
            }
          }

          await navigator.share({
            title: `Clinical Case Sheet (${caseSheet.shareCode})`,
            text: shareSummaryText,
          });
          setStatusBanner(
            language === 'bn'
              ? 'কেস শিট সফলভাবে শেয়ার করা হয়েছে'
              : 'Case sheet shared successfully'
          );
          return;
        } catch {
          // Fallback to clipboard copy below
        }
      }

      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(shareSummaryText);
        setStatusBanner(
          language === 'bn'
            ? `কেস শিট রিপোর্ট কপি করা হয়েছে (রেফারেন্স: ${caseSheet.shareCode}) — যেকোনো অ্যাপে পেস্ট করে শেয়ার করুন`
            : `Report copied to clipboard (Ref: ${caseSheet.shareCode}) — ready to paste & share`
        );
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleCopyShareCode = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(caseSheet.shareCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const socrates = caseSheet.hpiStructured.painAnalysis;
  const fever = caseSheet.hpiStructured.fever;
  const vomiting = caseSheet.hpiStructured.vomiting;

  const modalContent = (
    <div
      id="case-sheet-print-portal"
      className="fixed inset-0 z-[100] bg-black/60 flex flex-col sm:items-center sm:justify-center p-0 sm:p-4 overflow-hidden print:static print:bg-white print:p-0 print:m-0 print:block print:w-full"
    >
      <div className="relative w-full h-dvh sm:h-auto sm:max-h-[92dvh] sm:w-[210mm] sm:max-w-[95vw] bg-white sm:rounded-2xl border-0 sm:border sm:border-[#E4EAE6] shadow-2xl flex flex-col overflow-hidden print:w-full print:max-w-none print:h-auto print:max-h-none print:rounded-none print:border-none print:shadow-none print:m-0">
        {/* Sticky Top Modal Action Bar (Mobile + Desktop Responsive) */}
        <div className="px-3.5 sm:px-5 py-3 bg-[#F4F6F4] border-b border-[#E4EAE6] flex items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="flex items-center gap-2 min-w-0">
            <div className="hidden sm:flex w-8 h-8 rounded-full bg-[#133829] text-white items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[14px] sm:text-[15px] font-bold text-[#111815] leading-tight">
                {language === 'bn' ? (
                  'কেস শিট'
                ) : (
                  <>
                    <span className="hidden sm:inline">Clinical </span>Case Sheet
                  </>
                )}
              </h2>
              <p className="text-[11px] text-[#53645C] tabular-nums">
                Ref:{' '}
                <strong className="text-[#133829]">{caseSheet.shareCode}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleShareCaseSheet()}
              disabled={isSharing}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-white border border-[#E4EAE6] hover:bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold transition-colors cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isSharing
                  ? language === 'bn'
                    ? 'শেয়ার...'
                    : 'Sharing...'
                  : language === 'bn'
                    ? 'শেয়ার'
                    : 'Share'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadCaseSheet()}
              disabled={isDownloading}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[12px] font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isDownloading
                  ? language === 'bn'
                    ? 'ডাউনলোড...'
                    : 'Downloading...'
                  : language === 'bn'
                    ? 'ডাউনলোড'
                    : 'Download'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close case sheet"
              className="w-8 h-8 rounded-full bg-white border border-[#E4EAE6] text-[#53645C] hover:text-[#111815] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Share / Download Confirmation Banner */}
        {statusBanner && (
          <div className="px-4 sm:px-5 py-2 bg-[#DFF5E8] border-b border-[#157F4B]/20 flex flex-wrap items-center justify-between gap-2 text-[12px] font-medium text-[#133829] shrink-0 print:hidden">
            <div className="flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[#157F4B] shrink-0" />
              <span>{statusBanner}</span>
            </div>
            <button
              type="button"
              onClick={handleCopyShareCode}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white text-[#133829] text-[11px] font-semibold border border-[#157F4B]/30 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>
                {copiedCode ? 'Copied' : `Copy ${caseSheet.shareCode}`}
              </span>
            </button>
          </div>
        )}

        {/* Scrollable Case Sheet Body Container (Touch-Pan Enabled on Phone) */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-contain touch-pan-y bg-white">
          {/* Optional Missing Particulars Bar */}
          {hasMissingParticulars && (
            <div className="px-4 sm:px-5 py-2.5 bg-[#FBF0D1]/70 border-b border-[#B46914]/20 print:hidden">
              {!showParticularsEditor ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[12px] text-[#7A4709]">
                    <Sparkles className="w-3.5 h-3.5 text-[#B46914] shrink-0" />
                    <span>
                      {language === 'bn'
                        ? 'কেস শিটে পেশা, বৈবাহিক অবস্থা বা ঠিকানা যোগ করুন (ঐচ্ছিক)'
                        : 'Add occupation, marital status, or address to case sheet (optional)'}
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
                      placeholder="e.g. Teacher / Homemaker"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E4EAE6] text-[12px] text-[#111815]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold uppercase text-[#53645C] block mb-0.5">
                      Marital Status
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      {(['Married', 'Unmarried'] as const).map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setMaritalInput(status)}
                          className={cn(
                            'px-2 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors',
                            maritalInput === status
                              ? 'bg-[#133829] text-white border-[#133829]'
                              : 'bg-white text-[#53645C] border-[#E4EAE6]'
                          )}
                        >
                          {status}
                        </button>
                      ))}
                    </div>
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

          {/* High-Contrast, Swift-Reading Case Sheet Document Body */}
          <div
            id="printable-clinical-case-sheet"
            className="w-full p-4 sm:p-7 pb-12 space-y-5 text-[#111815] bg-white print:min-h-[297mm] print:w-full print:max-w-none print:overflow-visible print:p-0 print:m-0 print:space-y-4"
          >
            {/* 1. High-Contrast Top Patient Banner */}
            <div className="rounded-2xl border-2 border-[#133829] overflow-hidden shadow-2xs">
              <div className="bg-[#133829] text-white px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-[#DFF5E8]">
                    NIRNOYDX · DOCTOR CASE SHEET
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-[19px] sm:text-[22px] font-extrabold text-white leading-tight break-words">
                      {memberProfile.name || 'General Patient'}
                    </h1>
                    <span className="px-2.5 py-0.5 rounded-full bg-white text-[#133829] text-[12px] sm:text-[13px] font-extrabold tabular-nums">
                      {memberProfile.age} yrs · {memberProfile.sex}
                    </span>
                    {memberProfile.bloodGroup && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FDE2E2] text-[#9B1C1C] text-[12px] font-extrabold tabular-nums">
                        Blood: {memberProfile.bloodGroup}
                      </span>
                    )}
                    {memberProfile.weightKg && (
                      <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-white text-[12px] font-bold tabular-nums">
                        {memberProfile.weightKg} kg
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-left sm:text-right tabular-nums shrink-0">
                  <span className="inline-block px-3 py-1 rounded-lg bg-white text-[#133829] text-[12px] font-extrabold tracking-wide">
                    REF: {caseSheet.shareCode}
                  </span>
                  <p className="text-[11px] sm:text-[12px] font-semibold text-[#DFF5E8] mt-1">
                    {formattedExamDate}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#C8D6CE] bg-[#EAF0EC] text-[13px]">
                <div className="px-4 py-2.5 flex items-center justify-between sm:block">
                  <span className="text-[#133829] font-bold text-[11px] uppercase tracking-wider block">
                    Marital Status
                  </span>
                  <span className="font-extrabold text-[#111815] text-[13px] sm:text-[14px]">
                    {vault.maritalStatus || 'Not mentioned'}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between sm:block">
                  <span className="text-[#133829] font-bold text-[11px] uppercase tracking-wider block">
                    Occupation
                  </span>
                  <span className="font-extrabold text-[#111815] text-[13px] sm:text-[14px]">
                    {vault.occupation || 'Not mentioned'}
                  </span>
                </div>
                <div className="px-4 py-2.5 flex items-center justify-between sm:block">
                  <span className="text-[#133829] font-bold text-[11px] uppercase tracking-wider block">
                    Address
                  </span>
                  <span className="font-extrabold text-[#111815] text-[13px] sm:text-[14px] break-words">
                    {vault.address
                      ? `${vault.address}, ${vault.city || 'Rajshahi'}`
                      : vault.city || 'Rajshahi'}
                  </span>
                </div>
              </div>
            </div>

            {/* 2. Problems & Symptoms Reported (High-Contrast Spotlight) */}
            <div className="rounded-2xl border-2 border-[#C8D6CE] overflow-hidden bg-white">
              <div className="bg-[#133829] text-white px-4 py-2 flex items-center justify-between">
                <h3 className="text-[12px] sm:text-[13px] font-extrabold uppercase tracking-wider">
                  {language === 'bn'
                    ? 'রোগীর বলা সমস্যা ও প্রধান লক্ষণ (Chief Complaints)'
                    : 'Problems & Symptoms Reported (Chief Complaints)'}
                </h3>
              </div>

              <div className="p-4 space-y-3">
                {caseSheet.patientStatement && (
                  <div className="rounded-xl bg-[#F4F6F4] border-2 border-[#133829]/20 px-3.5 py-2.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#133829] block">
                      {language === 'bn'
                        ? 'রোগী যা বলেছেন:'
                        : 'What Patient Said:'}
                    </span>
                    <p className="text-[14px] sm:text-[15px] font-bold text-[#111815] mt-0.5 break-words">
                      “{caseSheet.patientStatement}”
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  {caseSheet.chiefComplaints.map((cc, i) => (
                    <div
                      key={i}
                      className="rounded-xl bg-[#EAF0EC] border-2 border-[#133829]/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-[#133829] text-white text-[12px] font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                          {i + 1}
                        </span>
                        <span className="text-[14px] sm:text-[15px] font-extrabold text-[#111815] break-words capitalize">
                          {cc.symptom}
                        </span>
                      </div>
                      <span
                        className={cn(
                          'px-2.5 py-1 rounded-lg text-[12px] font-extrabold shrink-0 tabular-nums',
                          cc.durationAssumed
                            ? 'bg-[#FFF3CD] text-[#6E3B04] border border-[#D9822B]'
                            : 'bg-[#133829] text-white'
                        )}
                      >
                        {cc.durationAssumed
                          ? language === 'bn'
                            ? 'সময় উল্লেখ নেই'
                            : 'Duration not mentioned'
                          : `For ${cc.duration}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 2B. Plain-Language Assumptions First (High-Contrast Amber Box) */}
            {caseSheet.clinicalAssumptions &&
              caseSheet.clinicalAssumptions.length > 0 && (
                <div className="rounded-2xl bg-[#FFF8E6] border-2 border-[#D9822B] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-[12px] sm:text-[13px] font-extrabold uppercase tracking-wider text-[#6E3B04]">
                    <AlertTriangle className="w-4 h-4 text-[#B46914] shrink-0" />
                    <span>
                      {language === 'bn'
                        ? 'আমরা যা ধরে নিয়েছি (সহজ ভাষায়)'
                        : 'What We Assumed'}
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-[13px] sm:text-[14px] font-semibold text-[#3D2000] leading-snug">
                    {caseSheet.clinicalAssumptions.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2 break-words">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#B46914] mt-2 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

            {/* 3. Summary of Present Illness (High-Contrast Card) */}
            <div className="rounded-2xl border-2 border-[#C8D6CE] overflow-hidden bg-white">
              <div className="bg-[#133829] text-white px-4 py-2">
                <h3 className="text-[12px] sm:text-[13px] font-extrabold uppercase tracking-wider">
                  {language === 'bn'
                    ? 'বর্তমান অসুস্থতার বিবরণ (History of Present Illness)'
                    : 'History of Present Illness'}
                </h3>
              </div>

              <div className="p-4 space-y-3">
                <p className="text-[14px] sm:text-[15px] font-semibold leading-relaxed text-[#111815] bg-[#F4F6F4] p-3.5 rounded-xl border-2 border-[#D5DFDA] border-l-4 border-l-[#133829] break-words">
                  {caseSheet.hpiClinicalProse}
                </p>

                {/* Pain & Associated Symptoms High-Contrast Grid */}
                {(socrates?.present ||
                  fever?.present !== null ||
                  vomiting?.present !== null) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                    {socrates?.present && (
                      <div className="p-3.5 rounded-xl border-2 border-[#D5DFDA] bg-white space-y-1.5">
                        <span className="font-extrabold text-[#133829] uppercase tracking-wider text-[11px] block">
                          Pain Details
                        </span>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[13px]">
                          <div>
                            <span className="text-[#53645C] font-semibold">
                              Site:{' '}
                            </span>
                            <span className="font-bold text-[#111815]">
                              {socrates.site || 'Not mentioned'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#53645C] font-semibold">
                              Onset:{' '}
                            </span>
                            <span className="font-bold text-[#111815]">
                              {socrates.onset || 'Not mentioned'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#53645C] font-semibold">
                              Feel:{' '}
                            </span>
                            <span className="font-bold text-[#111815]">
                              {socrates.character || 'Not mentioned'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#53645C] font-semibold">
                              Spread:{' '}
                            </span>
                            <span className="font-bold text-[#111815]">
                              {socrates.radiation || 'Not mentioned'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {(fever?.present !== null || vomiting?.present !== null) && (
                      <div className="p-3.5 rounded-xl border-2 border-[#D5DFDA] bg-white space-y-1.5">
                        <span className="font-extrabold text-[#133829] uppercase tracking-wider text-[11px] block">
                          Associated Symptoms
                        </span>
                        <div className="space-y-1 text-[13px]">
                          {fever?.present === true && (
                            <p>
                              <span className="text-[#53645C] font-semibold">
                                Fever:{' '}
                              </span>
                              <span className="font-bold text-[#111815]">
                                {fever.tempDetails || 'Present'}
                                {fever.chillsOrRigors
                                  ? ' (with chills/shivering)'
                                  : ''}
                              </span>
                            </p>
                          )}
                          {fever?.present === false && (
                            <p>
                              <span className="text-[#53645C] font-semibold">
                                Fever:{' '}
                              </span>
                              <span className="font-bold text-[#111815]">
                                None
                              </span>
                            </p>
                          )}
                          {vomiting?.present === true && (
                            <p>
                              <span className="text-[#53645C] font-semibold">
                                Vomiting:{' '}
                              </span>
                              <span className="font-bold text-[#111815]">
                                {vomiting.contentAndColor || 'Present'}
                              </span>
                            </p>
                          )}
                          {vomiting?.present === false && (
                            <p>
                              <span className="text-[#53645C] font-semibold">
                                Vomiting:{' '}
                              </span>
                              <span className="font-bold text-[#111815]">
                                None
                              </span>
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 4 & 5. High-Contrast 2-Column Medical History & Medicines Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Medical & Surgical History Card */}
              <div className="rounded-2xl border-2 border-[#C8D6CE] overflow-hidden bg-white">
                <div className="bg-[#133829] text-white px-4 py-2">
                  <h3 className="text-[12px] sm:text-[13px] font-extrabold uppercase tracking-wider">
                    Medical & Surgical History
                  </h3>
                </div>
                <div className="divide-y divide-[#E4EAE6] text-[13px] sm:text-[14px]">
                  <div className="px-4 py-2.5 flex items-start justify-between gap-3">
                    <span className="font-bold text-[#26352E] shrink-0">
                      Chronic Conditions
                    </span>
                    <span
                      className={cn(
                        'font-extrabold text-right break-words',
                        honest.chronicConditionsText.includes('Not mentioned')
                          ? 'px-2 py-0.5 rounded-md bg-[#FFF3CD] text-[#6E3B04] text-[12px]'
                          : 'text-[#111815]'
                      )}
                    >
                      {honest.chronicConditionsText}
                    </span>
                  </div>

                  <div className="px-4 py-2.5 flex items-start justify-between gap-3">
                    <span className="font-bold text-[#26352E] shrink-0">
                      Past Surgery
                    </span>
                    <span
                      className={cn(
                        'font-extrabold text-right break-words',
                        honest.pastSurgeryText.includes('Not mentioned')
                          ? 'px-2 py-0.5 rounded-md bg-[#FFF3CD] text-[#6E3B04] text-[12px]'
                          : 'text-[#111815]'
                      )}
                    >
                      {honest.pastSurgeryText}
                    </span>
                  </div>

                  {memberProfile.baselineLabNotes && (
                    <div className="px-4 py-2.5 space-y-0.5">
                      <span className="font-bold text-[#26352E] block">
                        Recent Test Reports
                      </span>
                      <p className="font-extrabold text-[#111815] break-words">
                        {memberProfile.baselineLabNotes}
                      </p>
                    </div>
                  )}

                  <div className="px-4 py-2.5 flex items-start justify-between gap-3">
                    <span className="font-bold text-[#26352E] shrink-0">
                      Habits & Family
                    </span>
                    <span
                      className={cn(
                        'font-extrabold text-right break-words',
                        honest.habitsAndFamilyText.includes('Not mentioned')
                          ? 'px-2 py-0.5 rounded-md bg-[#FFF3CD] text-[#6E3B04] text-[12px]'
                          : 'text-[#111815]'
                      )}
                    >
                      {honest.habitsAndFamilyText}
                    </span>
                  </div>
                </div>
              </div>

              {/* Regular Medicines & Drug Allergies Card */}
              <div className="rounded-2xl border-2 border-[#C8D6CE] overflow-hidden bg-white flex flex-col justify-between">
                <div>
                  <div className="bg-[#133829] text-white px-4 py-2">
                    <h3 className="text-[12px] sm:text-[13px] font-extrabold uppercase tracking-wider">
                      Regular Medicines & Allergies
                    </h3>
                  </div>
                  <div className="divide-y divide-[#E4EAE6] text-[13px] sm:text-[14px]">
                    <div className="px-4 py-2.5 flex items-start justify-between gap-3">
                      <span className="font-bold text-[#26352E] shrink-0">
                        Regular Medicines
                      </span>
                      <span
                        className={cn(
                          'font-extrabold text-right break-words',
                          honest.regularMedsText.includes('Not mentioned')
                            ? 'px-2 py-0.5 rounded-md bg-[#FFF3CD] text-[#6E3B04] text-[12px]'
                            : 'text-[#111815]'
                        )}
                      >
                        {honest.regularMedsText}
                      </span>
                    </div>

                    <div className="px-4 py-2.5 flex items-start justify-between gap-3">
                      <span className="font-bold text-[#26352E] shrink-0">
                        Taken for This Problem
                      </span>
                      <span
                        className={cn(
                          'font-extrabold text-right break-words',
                          honest.episodeMedsText.includes('Not mentioned')
                            ? 'px-2 py-0.5 rounded-md bg-[#FFF3CD] text-[#6E3B04] text-[12px]'
                            : 'text-[#111815]'
                        )}
                      >
                        {honest.episodeMedsText}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-3">
                  <div
                    className={cn(
                      'p-3 rounded-xl border-2 flex items-center gap-2.5 text-[13px] sm:text-[14px] font-extrabold',
                      honest.allergyStatus === 'HAS_ALLERGY'
                        ? 'bg-[#FDE2E2] border-[#C53030] text-[#9B1C1C]'
                        : honest.allergyStatus === 'CONFIRMED_NKDA'
                          ? 'bg-[#DFF5E8] border-[#157F4B] text-[#0E5A34]'
                          : 'bg-[#FFF3CD] border-[#D9822B] text-[#6E3B04]'
                    )}
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span className="break-words">
                      Drug Allergy: {honest.allergyText}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 6. Conditional Menstrual & Obstetric Summary (ONLY if sex === 'Female') */}
            {memberProfile.sex === 'Female' && (
              <div className="rounded-2xl border-2 border-[#C8D6CE] overflow-hidden bg-white">
                <div className="bg-[#133829] text-white px-4 py-2">
                  <h3 className="text-[12px] sm:text-[13px] font-extrabold uppercase tracking-wider">
                    Women&apos;s Health & Menstrual History
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#D5DFDA] text-[13px] bg-[#F4F6F4]">
                  <div className="p-3">
                    <span className="text-[#26352E] font-bold text-[11px] uppercase block">
                      Pregnant / Nursing
                    </span>
                    <span className="font-extrabold text-[#111815] text-[14px]">
                      {memberProfile.isPregnantOrBreastfeeding ? 'YES' : 'No'}
                    </span>
                  </div>
                  <div className="p-3">
                    <span className="text-[#26352E] font-bold text-[11px] uppercase block">
                      LMP
                    </span>
                    <span className="font-extrabold text-[#111815] text-[14px]">
                      {vault.femaleHistory?.lmpDate || 'Not mentioned'}
                    </span>
                  </div>
                  <div className="p-3">
                    <span className="text-[#26352E] font-bold text-[11px] uppercase block">
                      Cycle
                    </span>
                    <span className="font-extrabold text-[#111815] text-[14px]">
                      {vault.femaleHistory?.cycleRegularity || 'Not mentioned'}
                    </span>
                  </div>
                  <div className="p-3">
                    <span className="text-[#26352E] font-bold text-[11px] uppercase block">
                      Last Child Age
                    </span>
                    <span className="font-extrabold text-[#111815] text-[14px]">
                      {vault.femaleHistory?.ageOfLastChild || 'Not mentioned'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* 7. Blank O/E (On Examination) Vitals Box (High-Contrast for Doctor) */}
            <div className="rounded-2xl border-2 border-[#133829] overflow-hidden bg-white">
              <div className="bg-[#133829] text-white px-4 py-2">
                <h3 className="text-[12px] sm:text-[13px] font-extrabold uppercase tracking-wider">
                  Doctor&apos;s Examination (O/E — Vitals & Findings)
                </h3>
              </div>
              <div className="p-4 bg-[#F9FBF9] text-[13px] sm:text-[14px] font-mono font-bold text-[#111815] space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-2 rounded-lg bg-white border border-[#C8D6CE]">
                    BP: ____/____ mmHg
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-[#C8D6CE]">
                    Pulse: ____ /min
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-[#C8D6CE]">
                    Temp: ____ °F
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-[#C8D6CE]">
                    SpO2: ____ %
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="p-2 rounded-lg bg-white border border-[#C8D6CE]">
                    Anemia / Jaundice / Edema: ____________
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-[#C8D6CE]">
                    Heart / Lungs / Abdomen: ____________
                  </div>
                </div>
              </div>
            </div>

            {/* 8. Possible Causes & Suggested Tests (High-Contrast Footer Grid) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border-2 border-[#C8D6CE] p-4 bg-white space-y-2">
                <span className="font-extrabold uppercase tracking-wider text-[11px] text-[#133829] block">
                  Possible Causes
                </span>
                <ul className="space-y-1.5 text-[13px] sm:text-[14px] text-[#111815]">
                  {caseSheet.triageOutput.differentialDiagnoses.map(
                    (d, idx) => (
                      <li
                        key={idx}
                        className="flex items-center justify-between gap-2 break-words"
                      >
                        <span className="font-extrabold">
                          {d.conditionNameEn}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[#EAF0EC] text-[#133829] text-[11px] font-extrabold shrink-0">
                          {d.likelihood}
                        </span>
                      </li>
                    )
                  )}
                </ul>
              </div>

              <div className="rounded-2xl border-2 border-[#C8D6CE] p-4 bg-white space-y-2">
                <span className="font-extrabold uppercase tracking-wider text-[11px] text-[#133829] block">
                  Suggested Tests
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {caseSheet.triageOutput.suggestedPreliminaryWorkup.map(
                    (testName, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 rounded-lg bg-[#133829] text-white text-[12px] font-bold"
                      >
                        {testName}
                      </span>
                    )
                  )}
                </div>
              </div>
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
