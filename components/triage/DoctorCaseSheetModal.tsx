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
        ? 'Confirmed None (by patient)'
        : 'Not asked / Not provided';

  const pastSurgeryText =
    vault.pastSurgicalHistory.length > 0
      ? vault.pastSurgicalHistory.join(', ')
      : memberProfile.surgeriesConfirmedNone ||
          answered.has('profile.pastSurgicalHistory')
        ? 'Confirmed No Prior Surgery'
        : 'Not asked / Not provided';

  const regularMedsText =
    memberProfile.regularMedications.length > 0
      ? memberProfile.regularMedications.join(', ')
      : memberProfile.regularMedsConfirmedNone
        ? 'Confirmed None'
        : 'Not asked / Not provided';

  const episodeMedsText =
    caseSheet.hpiStructured.episodeSelfMedication.length > 0
      ? caseSheet.hpiStructured.episodeSelfMedication.join(', ')
      : answered.has('episodeSelfMedication')
        ? 'Confirmed None taken'
        : 'Not asked / Not provided';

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
        ? 'Confirmed No Known Drug Allergy (NKDA)'
        : 'Not asked / Verify before prescribing';

  const habitsAndFamilyList = [
    ...(vault.personalHabits || []),
    ...(vault.familyHistory || []).map((f) => `Family Hx: ${f}`),
  ];
  const habitsAndFamilyText =
    habitsAndFamilyList.length > 0
      ? habitsAndFamilyList.join(', ')
      : answered.has('profile.personalHabits')
        ? 'Confirmed None'
        : 'Not asked / Not provided';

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

  // Top Forest Green Accent Strip
  ctx.fillStyle = '#133829';
  ctx.fillRect(0, 0, W, 14);

  let y = 58;

  // Header Brand & Reference Badge
  ctx.fillStyle = '#133829';
  ctx.font = 'bold 18px Poppins, sans-serif';
  ctx.fillText('NIRNOYDX · CLINICAL CASE SHEET (A4)', padX, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#133829';
  ctx.font = 'bold 20px Poppins, sans-serif';
  ctx.fillText(`REF: ${caseSheet.shareCode}`, W - padX, y);

  y += 38;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#111815';
  ctx.font = 'bold 34px Poppins, sans-serif';
  const vitalsSuffix = [
    `${memberProfile.age} yrs`,
    memberProfile.sex,
    memberProfile.bloodGroup ? `Blood: ${memberProfile.bloodGroup}` : '',
    memberProfile.weightKg ? `${memberProfile.weightKg} kg` : '',
  ]
    .filter(Boolean)
    .join(' / ');
  ctx.fillText(
    `${memberProfile.name || 'General Patient'} (${vitalsSuffix})`,
    padX,
    y
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#53645C';
  ctx.font = '500 18px Poppins, sans-serif';
  ctx.fillText(`Examined: ${formattedExamDate}`, W - padX, y);
  ctx.textAlign = 'left';

  y += 24;
  ctx.strokeStyle = '#133829';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(W - padX, y);
  ctx.stroke();

  // Patient Particulars Strip
  y += 20;
  ctx.fillStyle = '#F4F6F4';
  ctx.fillRect(padX, y, contentW, 56);
  ctx.strokeStyle = '#E4EAE6';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(padX, y, contentW, 56);

  const addrText = vault.address
    ? `${vault.address}, ${vault.city || 'Rajshahi'}`
    : vault.city || 'Rajshahi';
  ctx.fillStyle = '#111815';
  ctx.font = '600 18px Poppins, sans-serif';
  ctx.fillText(
    `Marital Status: ${vault.maritalStatus || 'Not provided'}   |   Occupation: ${vault.occupation || 'Not provided'}   |   Division/Address: ${addrText}`,
    padX + 20,
    y + 35
  );

  y += 84;

  // Section 1: C/C (Chief Complaints)
  ctx.fillStyle = '#133829';
  ctx.font = 'bold 20px Poppins, sans-serif';
  ctx.fillText('1. C/C (CHIEF COMPLAINTS)', padX, y);
  y += 10;
  ctx.strokeStyle = '#E4EAE6';
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(W - padX, y);
  ctx.stroke();
  y += 28;

  ctx.fillStyle = '#111815';
  ctx.font = '600 20px Poppins, sans-serif';
  caseSheet.chiefComplaints.forEach((cc, idx) => {
    y = drawWrappedText(
      ctx,
      `${idx + 1}. ${cc.symptom} — Duration: ${cc.duration}${cc.durationAssumed ? ' [Assumed for triage]' : ''}`,
      padX + 8,
      y,
      contentW - 16,
      28
    );
  });

  y += 16;

  // Section 2: HPI (History of Present Illness)
  ctx.fillStyle = '#133829';
  ctx.font = 'bold 20px Poppins, sans-serif';
  ctx.fillText('2. H/O PRESENT ILLNESS (HPI — REPORTED ONLY)', padX, y);
  y += 10;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(W - padX, y);
  ctx.stroke();
  y += 28;

  ctx.fillStyle = '#111815';
  ctx.font = '400 19px Poppins, sans-serif';
  y = drawWrappedText(ctx, caseSheet.hpiClinicalProse, padX, y, contentW, 29);

  const socrates = caseSheet.hpiStructured.painAnalysis;
  if (socrates?.present) {
    y += 8;
    ctx.fillStyle = '#133829';
    ctx.font = '600 18px Poppins, sans-serif';
    y = drawWrappedText(
      ctx,
      `Pain Profile: Site: ${socrates.site || 'Not provided'} | Onset: ${socrates.onset || 'Not provided'} | Character: ${socrates.character || 'Not provided'} | Radiation: ${socrates.radiation || 'Not provided'} | Severity: ${socrates.severity || 'Not provided'}`,
      padX,
      y,
      contentW,
      26
    );
  }

  y += 20;

  // Section 3: P/M/H, P/S/H & Drug History
  ctx.fillStyle = '#133829';
  ctx.font = 'bold 20px Poppins, sans-serif';
  ctx.fillText('3. P/M/H, P/S/H & DRUG / ALLERGY HISTORY', padX, y);
  y += 10;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(W - padX, y);
  ctx.stroke();
  y += 28;

  ctx.fillStyle = '#111815';
  ctx.font = '500 18px Poppins, sans-serif';
  y = drawWrappedText(
    ctx,
    `• Chronic Conditions: ${honest.chronicConditionsText}`,
    padX,
    y,
    contentW,
    27
  );

  y = drawWrappedText(
    ctx,
    `• Past Surgical History (P/S/H): ${honest.pastSurgeryText}`,
    padX,
    y,
    contentW,
    27
  );

  y = drawWrappedText(
    ctx,
    `• Regular Medications: ${honest.regularMedsText}   |   Taken for Current Episode: ${honest.episodeMedsText}`,
    padX,
    y,
    contentW,
    27
  );

  ctx.fillStyle =
    honest.allergyStatus === 'HAS_ALLERGY'
      ? '#C53030'
      : honest.allergyStatus === 'CONFIRMED_NKDA'
        ? '#133829'
        : '#B46914';
  ctx.font = 'bold 19px Poppins, sans-serif';
  y = drawWrappedText(
    ctx,
    `• Drug Allergy: ${honest.allergyText}`,
    padX,
    y + 4,
    contentW,
    28
  );

  if (memberProfile.sex === 'Female') {
    ctx.fillStyle = '#111815';
    ctx.font = '500 18px Poppins, sans-serif';
    y = drawWrappedText(
      ctx,
      `• Obstetric / Menstrual: Pregnant/Lactating: ${memberProfile.isPregnantOrBreastfeeding ? 'YES' : 'No'} | LMP: ${vault.femaleHistory?.lmpDate || 'Not provided'} | Cycle: ${vault.femaleHistory?.cycleRegularity || 'Not provided'}`,
      padX,
      y + 2,
      contentW,
      27
    );
  }

  // Assumptions Disclosure on A4
  if (
    caseSheet.clinicalAssumptions &&
    caseSheet.clinicalAssumptions.length > 0
  ) {
    y += 14;
    ctx.fillStyle = '#8A4D0B';
    ctx.font = 'bold 17px Poppins, sans-serif';
    ctx.fillText('TRIAGE ASSUMPTIONS & UNASKED ITEMS DISCLOSURE:', padX, y);
    y += 22;
    ctx.fillStyle = '#53645C';
    ctx.font = '500 16px Poppins, sans-serif';
    caseSheet.clinicalAssumptions.slice(0, 3).forEach((assump) => {
      y = drawWrappedText(ctx, `• ${assump}`, padX + 8, y, contentW - 16, 23);
    });
  }

  y += 18;

  // Section 4: O/E (On Examination Vitals Box for Doctor)
  ctx.fillStyle = '#133829';
  ctx.font = 'bold 20px Poppins, sans-serif';
  ctx.fillText('4. O/E (ON EXAMINATION — FOR PHYSICIAN USE)', padX, y);
  y += 14;

  ctx.fillStyle = '#F9FBF9';
  ctx.fillRect(padX, y, contentW, 100);
  ctx.strokeStyle = '#133829';
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2;
  ctx.strokeRect(padX, y, contentW, 100);
  ctx.setLineDash([]);

  ctx.fillStyle = '#111815';
  ctx.font = '500 19px monospace';
  ctx.fillText(
    'BP: ______/______ mmHg   |   Pulse: ______ /min   |   Temp: ______ °F   |   SpO2: ______ %',
    padX + 24,
    y + 40
  );
  ctx.fillText(
    'Anemia / Jaundice / Edema: ______________________   |   Chest / Abd: ______________________',
    padX + 24,
    y + 78
  );

  y += 132;

  // Section 5: Preliminary Clinical Impression & Suggested Workup
  ctx.fillStyle = '#133829';
  ctx.font = 'bold 20px Poppins, sans-serif';
  ctx.fillText(
    '5. PRELIMINARY CLINICAL IMPRESSION & SUGGESTED WORKUP',
    padX,
    y
  );
  y += 10;
  ctx.strokeStyle = '#E4EAE6';
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(W - padX, y);
  ctx.stroke();
  y += 28;

  ctx.fillStyle = '#111815';
  ctx.font = '600 18px Poppins, sans-serif';
  y = drawWrappedText(
    ctx,
    `Recommended Specialist: ${caseSheet.triageOutput.recommendedSpecialtyTitleEn} (${caseSheet.triageOutput.urgency})`,
    padX,
    y,
    contentW,
    27
  );

  ctx.font = '500 18px Poppins, sans-serif';
  const diffs = caseSheet.triageOutput.differentialDiagnoses
    .map((d) => `${d.conditionNameEn} (${d.likelihood})`)
    .join('  •  ');
  y = drawWrappedText(
    ctx,
    `Differential Considerations: ${diffs}`,
    padX,
    y + 4,
    contentW,
    27
  );

  const workup = caseSheet.triageOutput.suggestedPreliminaryWorkup.join('  •  ');
  y = drawWrappedText(
    ctx,
    `Suggested Preliminary Workup: ${workup}`,
    padX,
    y + 4,
    contentW,
    27
  );

  // Footer
  ctx.fillStyle = '#64706A';
  ctx.font = '500 15px Poppins, sans-serif';
  ctx.fillText(
    `Generated by NirnoyDx Clinical Triage Engine · Reference Code: ${caseSheet.shareCode}`,
    padX,
    H - 36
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

          {/* Printable Case Sheet Document Body */}
          <div
            id="printable-clinical-case-sheet"
            className="w-full p-4 sm:p-8 pb-12 space-y-4 sm:space-y-5 text-[#111815] bg-white print:min-h-[297mm] print:w-full print:max-w-none print:overflow-visible print:p-0 print:m-0 print:space-y-4"
          >
            {/* 1. Clinical Header Block */}
            <div className="border-b-2 border-[#133829] pb-3.5 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-[#133829]">
                    NIRNOYDX · CLINICAL CASE SHEET
                  </p>
                  <h1 className="text-[18px] sm:text-[20px] font-bold text-[#111815] mt-0.5 break-words">
                    {memberProfile.name || 'General Patient'}{' '}
                    <span className="text-[14px] sm:text-[15px] font-medium text-[#53645C] tabular-nums">
                      ({memberProfile.age} yrs / {memberProfile.sex}
                      {memberProfile.bloodGroup
                        ? ` · Blood: ${memberProfile.bloodGroup}`
                        : ''}
                      {memberProfile.weightKg
                        ? ` · ${memberProfile.weightKg} kg`
                        : ''}
                      )
                    </span>
                  </h1>
                </div>

                <div className="text-left sm:text-right tabular-nums shrink-0">
                  <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#EAF0EC] text-[#133829] text-[11px] font-bold border border-[#133829]/20">
                    REF: {caseSheet.shareCode}
                  </span>
                  <p className="text-[11px] text-[#53645C] mt-1">
                    Date: {formattedExamDate}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-1.5 sm:gap-2 pt-1 text-[12px] bg-[#F4F6F4] rounded-xl p-2.5 border border-[#E4EAE6]">
                <div>
                  <span className="text-[#64706A] font-semibold">
                    Marital Status:{' '}
                  </span>
                  <span className="font-medium text-[#111815]">
                    {vault.maritalStatus || 'Not provided'}
                  </span>
                </div>
                <div>
                  <span className="text-[#64706A] font-semibold">
                    Occupation:{' '}
                  </span>
                  <span className="font-medium text-[#111815]">
                    {vault.occupation || 'Not provided'}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[#64706A] font-semibold">
                    Division / Address:{' '}
                  </span>
                  <span className="font-medium text-[#111815] break-words">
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
                  <li key={i} className="break-words">
                    {cc.symptom}{' '}
                    <span className="font-normal text-[#53645C]">
                      —{' '}
                      {cc.durationAssumed ? (
                        <span className="text-[#8A4D0B] font-medium">
                          {cc.duration}
                        </span>
                      ) : (
                        `for ${cc.duration}`
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            {/* 3. HPI (History of Present Illness) */}
            <div className="space-y-2">
              <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#133829] border-b border-[#E4EAE6] pb-1">
                H/O Present Illness (HPI — Strictly Reported Facts)
              </h3>
              <p className="text-[13px] leading-relaxed text-[#111815] bg-[#F4F6F4]/60 p-3 rounded-xl border border-[#E4EAE6] break-words">
                {caseSheet.hpiClinicalProse}
              </p>

              {/* Pain & Systemic Summary Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px]">
                {socrates?.present && (
                  <div className="p-2.5 rounded-xl border border-[#E4EAE6] bg-white">
                    <span className="font-bold text-[#133829] block mb-0.5">
                      Pain Details (Reported vs Unasked):
                    </span>
                    <p className="text-[#53645C] leading-snug break-words">
                      <strong>Site:</strong>{' '}
                      {socrates.site || 'Not specified'} |{' '}
                      <strong>Onset:</strong>{' '}
                      {socrates.onset || 'Not specified'} |{' '}
                      <strong>Character:</strong>{' '}
                      {socrates.character || 'Not asked / Not provided'} |{' '}
                      <strong>Radiation:</strong>{' '}
                      {socrates.radiation || 'Not asked / Not provided'} |{' '}
                      <strong>Severity:</strong>{' '}
                      {socrates.severity || 'Not specified'}
                    </p>
                  </div>
                )}

                {(fever?.present !== null || vomiting?.present !== null) && (
                  <div className="p-2.5 rounded-xl border border-[#E4EAE6] bg-white">
                    <span className="font-bold text-[#133829] block mb-0.5">
                      Associated Symptoms (Confirmed):
                    </span>
                    <p className="text-[#53645C] leading-snug break-words">
                      {fever?.present === true && (
                        <span>
                          <strong>Fever:</strong>{' '}
                          {fever.tempDetails || 'Present'}
                          {fever.chillsOrRigors
                            ? ' (with chills/rigors)'
                            : ''}{' '}
                        </span>
                      )}
                      {fever?.present === false && (
                        <span>
                          <strong>Fever:</strong> Confirmed None{' '}
                        </span>
                      )}
                      {vomiting?.present === true && (
                        <span>
                          <strong>Vomiting:</strong>{' '}
                          {vomiting.contentAndColor || 'Present'}
                        </span>
                      )}
                      {vomiting?.present === false && (
                        <span>
                          <strong>Vomiting:</strong> Confirmed None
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
                <div className="text-[12px] space-y-1 text-[#111815] break-words">
                  <p>
                    <strong className="text-[#53645C]">
                      Chronic Conditions:{' '}
                    </strong>
                    <span
                      className={cn(
                        honest.chronicConditionsText.includes('Not asked') &&
                          'text-[#8A4D0B] italic'
                      )}
                    >
                      {honest.chronicConditionsText}
                    </span>
                  </p>
                  <p>
                    <strong className="text-[#53645C]">
                      Past Surgery (P/S/H):{' '}
                    </strong>
                    <span
                      className={cn(
                        honest.pastSurgeryText.includes('Not asked') &&
                          'text-[#8A4D0B] italic'
                      )}
                    >
                      {honest.pastSurgeryText}
                    </span>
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
                    <span
                      className={cn(
                        honest.habitsAndFamilyText.includes('Not asked') &&
                          'text-[#8A4D0B] italic'
                      )}
                    >
                      {honest.habitsAndFamilyText}
                    </span>
                  </p>
                </div>
              </div>

              {/* 5. D/H & Allergy (Drug History & Allergies) */}
              <div className="space-y-1.5">
                <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#133829] border-b border-[#E4EAE6] pb-1">
                  D/H & Drug Allergy
                </h3>
                <div className="text-[12px] space-y-1.5 text-[#111815] break-words">
                  <p>
                    <strong className="text-[#53645C]">
                      Regular Medications:{' '}
                    </strong>
                    <span
                      className={cn(
                        honest.regularMedsText.includes('Not asked') &&
                          'text-[#8A4D0B] italic'
                      )}
                    >
                      {honest.regularMedsText}
                    </span>
                  </p>
                  <p>
                    <strong className="text-[#53645C]">
                      Taken for Current Episode:{' '}
                    </strong>
                    <span
                      className={cn(
                        honest.episodeMedsText.includes('Not asked') &&
                          'text-[#8A4D0B] italic'
                      )}
                    >
                      {honest.episodeMedsText}
                    </span>
                  </p>

                  <div
                    className={cn(
                      'p-2 rounded-lg border flex items-center gap-2 font-semibold',
                      honest.allergyStatus === 'HAS_ALLERGY'
                        ? 'bg-[#FDE2E2] border-[#C53030]/40 text-[#C53030]'
                        : honest.allergyStatus === 'CONFIRMED_NKDA'
                          ? 'bg-[#EAF0EC] border-[#E4EAE6] text-[#133829]'
                          : 'bg-[#FBF0D1] border-[#B46914]/30 text-[#8A4D0B]'
                    )}
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span className="break-words">
                      Allergy: {honest.allergyText}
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
                      {vault.femaleHistory?.lmpDate || 'Not asked / Not provided'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64706A] font-semibold">
                      Cycle:{' '}
                    </span>
                    <span className="font-medium text-[#111815]">
                      {vault.femaleHistory?.cycleRegularity ||
                        'Not asked / Not provided'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64706A] font-semibold">
                      Last Child Age:{' '}
                    </span>
                    <span className="font-medium text-[#111815]">
                      {vault.femaleHistory?.ageOfLastChild || 'Not provided'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* 6B. Explicit Disclosure of Triage Assumptions & Unverified Items */}
            {caseSheet.clinicalAssumptions &&
              caseSheet.clinicalAssumptions.length > 0 && (
                <div className="rounded-xl bg-[#FBF0D1]/65 border border-[#B46914]/30 p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8A4D0B]">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#B46914] shrink-0" />
                    <span>
                      {language === 'bn'
                        ? 'অনুমান ও যাচাই না হওয়া তথ্যের সুস্পষ্ট উল্লেখ (Assumptions & Unasked Items)'
                        : 'Explicit Disclosure: Triage Assumptions & Unasked Items'}
                    </span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-[12px] text-[#7A4709] leading-snug">
                    {caseSheet.clinicalAssumptions.map((item, idx) => (
                      <li key={idx} className="break-words">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

            {/* 7. Blank O/E (On Examination) Vitals Box (Responsive Grid on Mobile & Desktop) */}
            <div className="space-y-1.5">
              <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#133829] border-b border-[#E4EAE6] pb-1">
                O/E (On Examination — For Examining Physician)
              </h3>
              <div className="p-3 sm:p-3.5 rounded-xl border-2 border-dashed border-[#133829]/45 bg-white text-[12px] sm:text-[13px] font-mono text-[#111815] space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <span>BP: ____/____ mmHg</span>
                  <span>Pulse: ____ /min</span>
                  <span>Temp: ____ °F</span>
                  <span>SpO2: ____ %</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-[#E4EAE6]">
                  <span>Anemia / Jaundice / Edema: ______________</span>
                  <span>Heart / Lungs / Abd: ______________</span>
                </div>
              </div>
            </div>

            {/* 8. Preliminary Differentials & Suggested Workup */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#E4EAE6] text-[12px]">
              <div>
                <span className="font-bold uppercase tracking-wider text-[11px] text-[#64706A] block mb-1">
                  Preliminary Clinical Impression
                </span>
                <ul className="list-disc list-inside space-y-0.5 text-[#111815]">
                  {caseSheet.triageOutput.differentialDiagnoses.map(
                    (d, idx) => (
                      <li key={idx} className="break-words">
                        <strong>{d.conditionNameEn}</strong> ({d.likelihood})
                      </li>
                    )
                  )}
                </ul>
              </div>
              <div>
                <span className="font-bold uppercase tracking-wider text-[11px] text-[#64706A] block mb-1">
                  Suggested Preliminary Workup
                </span>
                <p className="text-[#111815] font-medium break-words">
                  {caseSheet.triageOutput.suggestedPreliminaryWorkup.join(
                    ' · '
                  )}
                </p>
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
