'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  FileText,
  Printer,
  Share2,
  Trash2,
} from 'lucide-react';
import { FloatingModalCloseButton } from '@/components/ui/FloatingModalCloseButton';
import { ProfileAttributionPill } from '@/components/ui/ProfileAttributionPill';
import type {
  ClinicalCaseSheet,
  MemberProfile,
} from '@/types/clinical-case-sheet';
import {
  rephraseAndEnsureChiefComplaints,
  translateSymptomPhraseBn,
} from '@/lib/clinical-triage-engine';
import { cn } from '@/lib/utils';

export interface CaseSheetParticularsPatch {
  occupation?: string;
  maritalStatus?: 'Unmarried' | 'Married' | 'Widowed' | 'Divorced' | '';
  address?: string;
  lmpDate?: string;
  cycleRegularity?: string;
  flowDurationDays?: string;
}

interface DoctorCaseSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  caseSheet: ClinicalCaseSheet;
  memberProfile: MemberProfile;
  language: 'bn' | 'en';
  onUpdateParticulars: (patch: CaseSheetParticularsPatch) => void;
  onShareCodeSaved?: (updatedSheet: ClinicalCaseSheet, synced: boolean) => void;
  onDeleteCaseSheet?: (sheetId: string) => void;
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
  const hpi = caseSheet.hpiStructured;
  const answered = new Set(caseSheet.answeredFields || []);

  const informantText =
    hpi.informant && hpi.informant.trim()
      ? hpi.informant.trim()
      : 'Self (Patient)';

  const homeSupportText =
    hpi.homeSupportNote?.trim() || vault.homeSupportAndStairs?.trim() || '';

  const chronicConditionsText =
    memberProfile.conditions.length > 0
      ? memberProfile.conditions.join(', ')
      : memberProfile.conditionsConfirmedNone ||
          answered.has('profile.comorbidities')
        ? 'No chronic conditions'
        : 'Not mentioned';

  const pastSurgeryText =
    vault.pastSurgicalHistory.length > 0
      ? vault.pastSurgicalHistory.join(', ')
      : memberProfile.surgeriesConfirmedNone ||
          answered.has('profile.pastSurgicalHistory')
        ? 'No past surgery'
        : 'Not mentioned';

  const regularTabletsText =
    memberProfile.regularMedications.length > 0
      ? memberProfile.regularMedications.join(', ')
      : memberProfile.regularMedsConfirmedNone ||
          answered.has('profile.completeMedicines')
        ? 'No regular tablets'
        : 'Not mentioned';

  const topicalInhalerDropsList = vault.topicalInhalerDropsMeds || [];
  const topicalInhalerDropsText =
    topicalInhalerDropsList.length > 0
      ? topicalInhalerDropsList.join(', ')
      : memberProfile.regularMedsConfirmedNone ||
          answered.has('profile.completeMedicines')
        ? 'None used'
        : 'Not mentioned';

  const medicationAdherenceText =
    hpi.medicationAdherenceNote?.trim() ||
    vault.medicationAdherence?.trim() ||
    (memberProfile.regularMedsConfirmedNone
      ? 'Not applicable (no regular medicines)'
      : 'Not mentioned');

  const nonPrescribedList = Array.from(
    new Set([
      ...(hpi.episodeSelfMedication || []),
      ...(hpi.otcHerbalHomeopathicRemedies || []),
    ])
  );
  const episodeMedsText =
    nonPrescribedList.length > 0
      ? nonPrescribedList.join(', ')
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

  const allergyReactionDetail =
    hpi.allergyReactionClarification?.trim() ||
    vault.allergyReactionDetails?.trim() ||
    '';

  const allergyText =
    allergyStatus === 'HAS_ALLERGY'
      ? allergyReactionDetail &&
        !memberProfile.allergies.join(', ').includes(allergyReactionDetail)
        ? `${memberProfile.allergies.join(', ')} (${allergyReactionDetail})`
        : memberProfile.allergies.join(', ')
      : allergyStatus === 'CONFIRMED_NKDA'
        ? 'No known drug allergies (NKDA)'
        : 'Not mentioned';

  // Personal, Work & Family History (only populated sections)
  const populatedPersonalWorkFamily: Array<{ label: string; value: string }> =
    [];

  if (vault.personalHabits && vault.personalHabits.length > 0) {
    populatedPersonalWorkFamily.push({
      label: 'Tobacco & alcohol habits',
      value: vault.personalHabits.join(', '),
    });
  }
  const workExp = hpi.workExposureNote?.trim() || vault.workExposure?.trim();
  if (workExp) {
    populatedPersonalWorkFamily.push({
      label: 'Work & dust/chemical exposure',
      value: workExp,
    });
  }
  if (homeSupportText) {
    populatedPersonalWorkFamily.push({
      label: 'Home support & stairs',
      value: homeSupportText,
    });
  }
  const famList = vault.familyHistory || [];
  const householdNote = hpi.householdIllnessNote?.trim();
  if (famList.length > 0 || householdNote) {
    const combinedFam = Array.from(
      new Set([...famList, ...(householdNote ? [householdNote] : [])])
    ).join(', ');
    populatedPersonalWorkFamily.push({
      label: 'Family & household illness',
      value: combinedFam,
    });
  }

  return {
    informantText,
    homeSupportText,
    chronicConditionsText,
    pastSurgeryText,
    regularTabletsText,
    topicalInhalerDropsText,
    medicationAdherenceText,
    episodeMedsText,
    allergyStatus,
    allergyText,
    populatedPersonalWorkFamily,
  };
}

/**
 * Generates a true A4 (1240 x 2140 px) high-resolution PNG Blob
 * of the Clinical Case Sheet formatted as a clean, box-free clinical sheet without all-caps.
 */
async function generateA4CaseSheetBlob(
  caseSheet: ClinicalCaseSheet,
  memberProfile: MemberProfile,
  formattedExamDate: string
): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  const W = 1240;
  const H = 2180;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const padX = 64;
  const contentW = W - padX * 2;
  const vault = memberProfile.backgroundVault;
  const hpi = caseSheet.hpiStructured;
  const honest = resolveHonestCaseSheetFields(caseSheet, memberProfile);

  // Clean White A4 Sheet
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  let y = 60;

  // Top Header Line
  ctx.fillStyle = '#133829';
  ctx.font = '600 18px Poppins, sans-serif';
  ctx.fillText('NirnoyDx · Medical Case Sheet', padX, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#53645C';
  ctx.font = '600 18px Poppins, sans-serif';
  ctx.fillText(
    `Ref: ${caseSheet.shareCode}   ·   ${formattedExamDate}`,
    W - padX,
    y
  );
  ctx.textAlign = 'left';

  y += 42;

  // Patient Particulars
  ctx.fillStyle = '#111815';
  ctx.font = 'bold 32px Poppins, sans-serif';
  const vitalsParts = [
    `${memberProfile.age} yrs`,
    memberProfile.sex,
    memberProfile.bloodGroup ? `Blood group: ${memberProfile.bloodGroup}` : '',
    memberProfile.weightKg ? `${memberProfile.weightKg} kg` : '',
  ].filter(Boolean);
  ctx.fillText(
    `${memberProfile.name || 'General Patient'}   (${vitalsParts.join(' · ')})`,
    padX,
    y
  );

  y += 32;

  const addrText = vault.address
    ? `${vault.address}, ${vault.city || 'Rajshahi'}`
    : vault.city || 'Rajshahi';
  ctx.fillStyle = '#33423B';
  ctx.font = '600 17px Poppins, sans-serif';
  y = drawWrappedText(
    ctx,
    `History given by: ${honest.informantText}   ·   Marital status: ${vault.maritalStatus || 'Not mentioned'}   ·   Occupation: ${vault.occupation || 'Not mentioned'}   ·   Address: ${addrText}${honest.homeSupportText ? `   ·   Home support: ${honest.homeSupportText}` : ''}`,
    padX,
    y,
    contentW,
    26
  );

  y += 10;
  ctx.strokeStyle = '#133829';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(W - padX, y);
  ctx.stroke();

  y += 36;

  // Helper to draw a simple underlined section heading (no box, no all-caps)
  const drawSectionHeading = (title: string) => {
    ctx.fillStyle = '#133829';
    ctx.font = 'bold 20px Poppins, sans-serif';
    ctx.fillText(title, padX, y);
    y += 10;
    ctx.strokeStyle = '#C8D6CE';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(W - padX, y);
    ctx.stroke();
    y += 26;
  };

  // Section 1: Presenting Complaints / Chief Complaints (C/C)
  drawSectionHeading('Presenting Complaints · Chief Complaints (C/C)');

  const presentingComplaints = rephraseAndEnsureChiefComplaints({
    statement: caseSheet.patientStatement,
    chiefComplaints: caseSheet.chiefComplaints,
    hpi: caseSheet.hpiStructured,
    visualFindings: caseSheet.visualFindings,
    extractedLabValues: caseSheet.extractedLabValues,
  });

  ctx.fillStyle = '#111815';
  ctx.font = 'bold 19px Poppins, sans-serif';
  presentingComplaints.forEach((cc, idx) => {
    const formattedSymptom = cc.symptom
      ? cc.symptom.charAt(0).toUpperCase() + cc.symptom.slice(1)
      : '';
    const lineText =
      !cc.durationAssumed && cc.duration
        ? `${idx + 1}. ${formattedSymptom} (${cc.duration})`
        : `${idx + 1}. ${formattedSymptom}`;
    y = drawWrappedText(ctx, lineText, padX, y, contentW, 28);
  });

  y += 14;

  // Section 2: History of Presenting Illness (HPI)
  drawSectionHeading('History of Presenting Illness (HPI)');

  ctx.fillStyle = '#111815';
  ctx.font = '500 18px Poppins, sans-serif';
  y = drawWrappedText(ctx, caseSheet.hpiClinicalProse, padX, y, contentW, 28);

  const socrates = hpi.painAnalysis;
  if (socrates?.present) {
    y += 4;
    ctx.fillStyle = '#133829';
    ctx.font = '600 17px Poppins, sans-serif';
    y = drawWrappedText(
      ctx,
      `Pain details:  Site: ${socrates.site || 'Not mentioned'}  ·  Onset: ${socrates.onset || 'Not mentioned'}  ·  Character: ${socrates.character || 'Not mentioned'}  ·  Radiation: ${socrates.radiation || 'Not mentioned'}${socrates.aggravatingFactors ? `  ·  Triggers/Relief: ${socrates.aggravatingFactors}` : ''}${socrates.severity ? `  ·  Severity: ${socrates.severity}` : ''}`,
      padX,
      y,
      contentW,
      26
    );
  }

  if (hpi.clarifiedSymptoms && hpi.clarifiedSymptoms.length > 0) {
    ctx.fillStyle = '#111815';
    ctx.font = '600 17px Poppins, sans-serif';
    y = drawWrappedText(
      ctx,
      `Clarified symptom meaning: ${hpi.clarifiedSymptoms.join('; ')}`,
      padX,
      y + 2,
      contentW,
      26
    );
  }

  if (hpi.dailyActivityImpact) {
    ctx.fillStyle = '#111815';
    ctx.font = '600 17px Poppins, sans-serif';
    y = drawWrappedText(
      ctx,
      `Daily activity impact: ${hpi.dailyActivityImpact}`,
      padX,
      y + 2,
      contentW,
      26
    );
  }

  if (hpi.patientMainConcern) {
    ctx.fillStyle = '#133829';
    ctx.font = 'bold 17px Poppins, sans-serif';
    y = drawWrappedText(
      ctx,
      `Patient's main concern: "${hpi.patientMainConcern}"`,
      padX,
      y + 2,
      contentW,
      26
    );
  }

  y += 14;

  // Optional Section: Visual & Report Findings
  const hasVisualOrReportFindings =
    (caseSheet.uploadedPhotoThumbnails &&
      caseSheet.uploadedPhotoThumbnails.length > 0) ||
    (caseSheet.visualFindings && caseSheet.visualFindings.length > 0) ||
    (caseSheet.extractedLabValues && caseSheet.extractedLabValues.length > 0) ||
    Boolean(caseSheet.medicineReactionAlert?.triggered);

  if (hasVisualOrReportFindings) {
    drawSectionHeading('Visual & Report Findings');

    if (
      caseSheet.uploadedPhotoThumbnails &&
      caseSheet.uploadedPhotoThumbnails.length > 0
    ) {
      const thumbSize = 88;
      const thumbGap = 14;
      let thumbX = padX;
      for (const src of caseSheet.uploadedPhotoThumbnails.slice(0, 5)) {
        try {
          const img = await new Promise<HTMLImageElement | null>((resolve) => {
            const el = new window.Image();
            el.crossOrigin = 'anonymous';
            el.onload = () => resolve(el);
            el.onerror = () => resolve(null);
            el.src = src;
          });
          if (img) {
            ctx.drawImage(img, thumbX, y - 8, thumbSize, thumbSize);
            ctx.strokeStyle = '#C8D6CE';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(thumbX, y - 8, thumbSize, thumbSize);
            thumbX += thumbSize + thumbGap;
          }
        } catch {
          // Ignore thumbnail draw errors
        }
      }
      if (thumbX > padX) {
        y += thumbSize + 12;
      }
    }

    if (caseSheet.visualFindings && caseSheet.visualFindings.length > 0) {
      ctx.fillStyle = '#111815';
      ctx.font = '600 17px Poppins, sans-serif';
      for (const vf of caseSheet.visualFindings) {
        const obs = vf.clinicalObservationEn || vf.findingEn;
        y = drawWrappedText(
          ctx,
          `• Clinical observation (${vf.source === 'SILENT_VIDEO' ? '8s camera check' : 'photo'}): ${obs}`,
          padX,
          y,
          contentW,
          26
        );
      }
    }

    if (
      caseSheet.extractedLabValues &&
      caseSheet.extractedLabValues.length > 0
    ) {
      ctx.fillStyle = '#111815';
      ctx.font = '600 17px Poppins, sans-serif';
      const labSummaryLine = caseSheet.extractedLabValues
        .map(
          (l) =>
            `${l.testName}: ${l.value}${l.unit ? ` ${l.unit}` : ''}${l.flag !== 'NORMAL' ? ` (${l.flag})` : ''}`
        )
        .join('   ·   ');
      y = drawWrappedText(
        ctx,
        `• Summarized test report values: ${labSummaryLine}`,
        padX,
        y,
        contentW,
        26
      );
    }

    if (caseSheet.medicineReactionAlert?.triggered) {
      ctx.fillStyle = '#B91C1C';
      ctx.font = 'bold 17px Poppins, sans-serif';
      y = drawWrappedText(
        ctx,
        `• Medicine reaction check: ${caseSheet.medicineReactionAlert.headlineEn} (${caseSheet.medicineReactionAlert.culpritMedicines.join(', ')})`,
        padX,
        y,
        contentW,
        26
      );
    }

    y += 12;
  }

  // Section 3: Past Illnesses & Surgeries (Stacked One After Another)
  drawSectionHeading('Past Illnesses & Surgeries');

  ctx.fillStyle = '#111815';
  ctx.font = '600 17px Poppins, sans-serif';
  y = drawWrappedText(
    ctx,
    `Chronic conditions: ${honest.chronicConditionsText}`,
    padX,
    y,
    contentW,
    26
  );
  y = drawWrappedText(
    ctx,
    `Past surgeries: ${honest.pastSurgeryText}`,
    padX,
    y,
    contentW,
    26
  );
  if (memberProfile.baselineLabNotes) {
    y = drawWrappedText(
      ctx,
      `Recent test reports: ${memberProfile.baselineLabNotes}`,
      padX,
      y,
      contentW,
      26
    );
  }

  y += 12;

  // Section 4: Medicines & Allergies (Stacked One After Another)
  drawSectionHeading('Medicines & Allergies');

  ctx.fillStyle = '#111815';
  ctx.font = '600 17px Poppins, sans-serif';
  y = drawWrappedText(
    ctx,
    `Regular tablets: ${honest.regularTabletsText}`,
    padX,
    y,
    contentW,
    26
  );
  y = drawWrappedText(
    ctx,
    `Inhalers, drops & skin creams: ${honest.topicalInhalerDropsText}`,
    padX,
    y,
    contentW,
    26
  );
  y = drawWrappedText(
    ctx,
    `Non-prescribed / OTC / herbal / homeopathic remedies taken: ${honest.episodeMedsText}`,
    padX,
    y,
    contentW,
    26
  );
  y = drawWrappedText(
    ctx,
    `Medicine adherence: ${honest.medicationAdherenceText}`,
    padX,
    y,
    contentW,
    26
  );

  ctx.fillStyle =
    honest.allergyStatus === 'HAS_ALLERGY'
      ? '#B91C1C'
      : honest.allergyStatus === 'CONFIRMED_NKDA'
        ? '#133829'
        : '#8A4D0B';
  ctx.font = 'bold 18px Poppins, sans-serif';
  y = drawWrappedText(
    ctx,
    `Allergies & intolerances: ${honest.allergyText}`,
    padX,
    y + 2,
    contentW,
    27
  );

  y += 12;

  // Section 5: Personal, Work & Family History (Only Populated Sections)
  if (honest.populatedPersonalWorkFamily.length > 0) {
    drawSectionHeading('Personal, Work & Family History');
    ctx.fillStyle = '#111815';
    ctx.font = '600 17px Poppins, sans-serif';
    for (const row of honest.populatedPersonalWorkFamily) {
      y = drawWrappedText(
        ctx,
        `${row.label}: ${row.value}`,
        padX,
        y,
        contentW,
        26
      );
    }
    y += 12;
  }

  // Section 6: History of Menstruation & Obstetric History (Stacked One After Another)
  if (memberProfile.sex === 'Female') {
    drawSectionHeading('History of Menstruation & Obstetric History');
    ctx.fillStyle = '#111815';
    ctx.font = '600 17px Poppins, sans-serif';
    y = drawWrappedText(
      ctx,
      `Menstrual cycle: ${vault.femaleHistory?.cycleRegularity || 'Not mentioned'}`,
      padX,
      y,
      contentW,
      26
    );
    y = drawWrappedText(
      ctx,
      `Last menstrual period: ${vault.femaleHistory?.lmpDate || 'Not mentioned'}`,
      padX,
      y,
      contentW,
      26
    );
    y = drawWrappedText(
      ctx,
      `Flow duration & pattern: ${vault.femaleHistory?.flowDurationDays || 'Not mentioned'}`,
      padX,
      y,
      contentW,
      26
    );
    y = drawWrappedText(
      ctx,
      `Currently pregnant or breastfeeding: ${memberProfile.isPregnantOrBreastfeeding ? 'Yes' : 'No'}`,
      padX,
      y,
      contentW,
      26
    );
    y += 12;
  }

  // Section 7: On Examination (For Doctor)
  drawSectionHeading('On Examination (For Doctor)');

  ctx.fillStyle = '#111815';
  ctx.font = '600 18px monospace';
  ctx.fillText(
    'BP: ______/______ mmHg     Pulse: ______ /min     Temp: ______ °F     SpO2: ______ %',
    padX,
    y + 4
  );
  y += 34;
  ctx.fillText(
    'Anemia / Jaundice / Edema: ______________________     Heart / Lungs / Abdomen: ______________________',
    padX,
    y + 4
  );
  y += 38;

  // Section 8: Clinical Impression & Suggested Tests
  drawSectionHeading('Clinical Impression & Suggested Tests');

  ctx.fillStyle = '#111815';
  ctx.font = 'bold 17px Poppins, sans-serif';
  y = drawWrappedText(
    ctx,
    `Recommended specialist: ${caseSheet.triageOutput.recommendedSpecialtyTitleEn}`,
    padX,
    y,
    contentW,
    26
  );

  ctx.font = '600 17px Poppins, sans-serif';
  const diffs = caseSheet.triageOutput.differentialDiagnoses
    .map((d) => `${d.conditionNameEn} (${d.likelihood})`)
    .join('   ·   ');
  y = drawWrappedText(ctx, `Possible causes: ${diffs}`, padX, y + 2, contentW, 26);

  const workup =
    caseSheet.triageOutput.suggestedPreliminaryWorkup.join('   ·   ');
  y = drawWrappedText(ctx, `Suggested tests: ${workup}`, padX, y + 2, contentW, 26);

  // Footer
  ctx.strokeStyle = '#D5DFDA';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, H - 52);
  ctx.lineTo(W - padX, H - 52);
  ctx.stroke();

  ctx.fillStyle = '#53645C';
  ctx.font = '600 15px Poppins, sans-serif';
  ctx.fillText(
    `NirnoyDx Medical Case Sheet  ·  Reference: ${caseSheet.shareCode}`,
    padX,
    H - 26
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
  onDeleteCaseSheet,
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
  const [cycleInput, setCycleInput] = useState(
    memberProfile.backgroundVault.femaleHistory?.cycleRegularity || ''
  );
  const [lmpInput, setLmpInput] = useState(
    memberProfile.backgroundVault.femaleHistory?.lmpDate || ''
  );
  const [flowInput, setFlowInput] = useState(
    memberProfile.backgroundVault.femaleHistory?.flowDurationDays || ''
  );
  const [showParticularsEditor, setShowParticularsEditor] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  if (!isOpen) return null;

  const vault = memberProfile.backgroundVault;
  const honest = resolveHonestCaseSheetFields(caseSheet, memberProfile);
  const hasMissingFemaleHistory =
    memberProfile.sex === 'Female' &&
    (!vault.femaleHistory?.cycleRegularity?.trim() ||
      !vault.femaleHistory?.lmpDate?.trim());
  const hasMissingParticulars =
    !vault.occupation?.trim() ||
    !vault.maritalStatus?.trim() ||
    !vault.address?.trim() ||
    hasMissingFemaleHistory;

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
      ...(memberProfile.sex === 'Female'
        ? {
            cycleRegularity: cycleInput.trim(),
            lmpDate: lmpInput.trim(),
            flowDurationDays: flowInput.trim(),
          }
        : {}),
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
      const presentingComplaints = rephraseAndEnsureChiefComplaints({
        statement: caseSheet.patientStatement,
        chiefComplaints: caseSheet.chiefComplaints,
        hpi: caseSheet.hpiStructured,
        visualFindings: caseSheet.visualFindings,
        extractedLabValues: caseSheet.extractedLabValues,
      });
      const complaintsText = presentingComplaints
        .map((c) =>
          !c.durationAssumed && c.duration
            ? `${c.symptom} (${c.duration})`
            : c.symptom
        )
        .join(', ');
      const shareSummaryText = [
        `NirnoyDx Medical Case Sheet (${caseSheet.shareCode})`,
        `Patient: ${memberProfile.name || 'General Patient'} (${memberProfile.age}y / ${memberProfile.sex}) · History given by: ${honest.informantText}`,
        `Presenting Complaints · Chief Complaints (C/C): ${complaintsText}`,
        `History of Presenting Illness (HPI): ${caseSheet.hpiClinicalProse}`,
        `Past Illnesses & Surgeries: ${honest.chronicConditionsText} · Surgery: ${honest.pastSurgeryText}`,
        `Medicines & Allergies: Tablets: ${honest.regularTabletsText} · Inhalers/Drops/Creams: ${honest.topicalInhalerDropsText} · Taken for this illness: ${honest.episodeMedsText} · Allergies: ${honest.allergyText}`,
        `Recommended Specialist: ${caseSheet.triageOutput.recommendedSpecialtyTitleEn}`,
        `Suggested Tests: ${caseSheet.triageOutput.suggestedPreliminaryWorkup.join(', ')}`,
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
                title: `Medical Case Sheet (${caseSheet.shareCode})`,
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
            title: `Medical Case Sheet (${caseSheet.shareCode})`,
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
      <div className="relative w-full h-dvh sm:h-auto sm:max-h-[92dvh] sm:w-[210mm] sm:max-w-[95vw] bg-white border-0 sm:border sm:border-[#D5DFDA] shadow-2xl flex flex-col overflow-hidden print:w-full print:max-w-none print:h-auto print:max-h-none print:border-none print:shadow-none print:m-0">
        <FloatingModalCloseButton
          onClick={onClose}
          ariaLabel="Close case sheet"
          className="top-2.5 right-3 print:hidden"
        />
        {/* Sticky Top Modal Action Bar */}
        <div className="px-4 sm:px-6 pr-14 sm:pr-16 py-3 bg-[#F4F6F4] border-b border-[#D5DFDA] flex items-center justify-between gap-2 shrink-0 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-4 h-4 text-[#133829] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-[14px] sm:text-[15px] font-bold text-[#111815] leading-tight">
                {language === 'bn' ? 'ডাক্তারের কেস শিট' : 'Medical Case Sheet'}
              </h2>
              <p className="text-[11px] text-[#53645C] tabular-nums">
                Ref: <strong className="text-[#133829]">{caseSheet.shareCode}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && typeof window.print === 'function') {
                  window.print();
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-white border border-[#D5DFDA] hover:bg-[#EAF0EC] text-[#133829] text-[11px] sm:text-[12px] font-semibold transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>
                {language === 'bn' ? 'প্রিন্ট / PDF' : 'Print / Save PDF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadCaseSheet()}
              disabled={isDownloading}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#133829] hover:bg-[#0e2a1f] text-white text-[11px] sm:text-[12px] font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isDownloading
                  ? language === 'bn'
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : language === 'bn'
                    ? 'ছবি হিসেবে সংরক্ষণ (PNG)'
                    : 'Save as Image (PNG)'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleCopyShareCode}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-white border border-[#D5DFDA] hover:bg-[#EAF0EC] text-[#133829] text-[11px] sm:text-[12px] font-semibold transition-colors cursor-pointer tabular-nums"
            >
              {copiedCode ? (
                <Check className="w-3.5 h-3.5 text-[#157F4B] shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {copiedCode
                  ? language === 'bn'
                    ? 'কপি হয়েছে'
                    : 'Copied'
                  : language === 'bn'
                    ? 'শেয়ার কোড কপি'
                    : 'Copy Share Code'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleShareCaseSheet()}
              disabled={isSharing}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-white border border-[#D5DFDA] hover:bg-[#EAF0EC] text-[#133829] text-[11px] sm:text-[12px] font-semibold transition-colors cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">
                {isSharing
                  ? language === 'bn'
                    ? 'শেয়ার...'
                    : 'Sharing...'
                  : language === 'bn'
                    ? 'শেয়ার'
                    : 'Share'}
              </span>
            </button>

            {onDeleteCaseSheet && (
              <button
                type="button"
                onClick={() => {
                  onDeleteCaseSheet(caseSheet.id);
                  onClose();
                }}
                title={
                  language === 'bn'
                    ? 'কেস শিট মুছে ফেলুন'
                    : 'Delete case sheet'
                }
                aria-label="Delete case sheet"
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 bg-[#FDE2E2] hover:bg-[#f9caca] text-[#C53030] text-[11px] sm:text-[12px] font-semibold transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  {language === 'bn' ? 'মুছুন' : 'Delete'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Share / Download Confirmation Banner */}
        {statusBanner && (
          <div className="px-4 sm:px-6 py-2 bg-[#DFF5E8] border-b border-[#157F4B]/20 flex flex-wrap items-center justify-between gap-2 text-[12px] font-medium text-[#133829] shrink-0 print:hidden">
            <div className="flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[#157F4B] shrink-0" />
              <span>{statusBanner}</span>
            </div>
            <button
              type="button"
              onClick={handleCopyShareCode}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-white text-[#133829] text-[11px] font-semibold border border-[#157F4B]/30 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>
                {copiedCode ? 'Copied' : `Copy ${caseSheet.shareCode}`}
              </span>
            </button>
          </div>
        )}

        {/* Scrollable Case Sheet Body Container */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-contain touch-pan-y bg-white">
          {/* Optional Missing Details Editor Bar */}
          {hasMissingParticulars && (
            <div className="px-4 sm:px-8 py-2.5 bg-[#F4F6F4] border-b border-[#D5DFDA] print:hidden">
              {!showParticularsEditor ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] text-[#53645C]">
                    {language === 'bn'
                      ? memberProfile.sex === 'Female'
                        ? 'কেস শিটে পেশা, বৈবাহিক অবস্থা, ঠিকানা বা মাসিকের তথ্য যোগ করতে পারেন (ঐচ্ছিক)'
                        : 'কেস শিটে পেশা, বৈবাহিক অবস্থা বা ঠিকানা যোগ করতে পারেন (ঐচ্ছিক)'
                      : memberProfile.sex === 'Female'
                        ? 'Add occupation, marital status, address, or menstrual history (optional)'
                        : 'Add occupation, marital status, or address to case sheet (optional)'}
                  </span>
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
                  className="space-y-3 pt-1 pb-1"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-[#53645C] block mb-1">
                        {language === 'bn' ? 'পেশা' : 'Occupation'}
                      </label>
                      <input
                        type="text"
                        value={occupationInput}
                        onChange={(e) => setOccupationInput(e.target.value)}
                        placeholder="e.g. Teacher / Homemaker"
                        className="w-full px-2.5 py-1.5 bg-white border border-[#D5DFDA] text-[12px] text-[#111815]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-[#53645C] block mb-1">
                        {language === 'bn' ? 'বৈবাহিক অবস্থা' : 'Marital Status'}
                      </label>
                      <div className="grid grid-cols-2 gap-1">
                        {(['Married', 'Unmarried'] as const).map((status) => (
                          <button
                            key={status}
                            type="button"
                            onClick={() => setMaritalInput(status)}
                            className={cn(
                              'px-2 py-1.5 text-[11px] font-semibold border cursor-pointer transition-colors',
                              maritalInput === status
                                ? 'bg-[#133829] text-white border-[#133829]'
                                : 'bg-white text-[#53645C] border-[#D5DFDA]'
                            )}
                          >
                            {status}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-[#53645C] block mb-1">
                        {language === 'bn' ? 'ঠিকানা' : 'Address'}
                      </label>
                      <input
                        type="text"
                        value={addressInput}
                        onChange={(e) => setAddressInput(e.target.value)}
                        placeholder="e.g. Shaheb Bazar, Rajshahi"
                        className="w-full px-2.5 py-1.5 bg-white border border-[#D5DFDA] text-[12px] text-[#111815]"
                      />
                    </div>
                  </div>

                  {memberProfile.sex === 'Female' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-[#E4EAE6]">
                      <div>
                        <label className="text-[11px] font-semibold text-[#53645C] block mb-1">
                          {language === 'bn' ? 'মাসিকের নিয়মিততা' : 'Menstrual Cycle'}
                        </label>
                        <div className="grid grid-cols-3 gap-1">
                          {(['Regular', 'Irregular', 'Menopause'] as const).map(
                            (cyc) => (
                              <button
                                key={cyc}
                                type="button"
                                onClick={() => setCycleInput(cyc)}
                                className={cn(
                                  'px-1.5 py-1.5 text-[11px] font-semibold border cursor-pointer transition-colors',
                                  cycleInput === cyc
                                    ? 'bg-[#133829] text-white border-[#133829]'
                                    : 'bg-white text-[#53645C] border-[#D5DFDA]'
                                )}
                              >
                                {cyc}
                              </button>
                            )
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-[#53645C] block mb-1">
                          {language === 'bn'
                            ? 'সর্বশেষ মাসিক (LMP)'
                            : 'Last Menstrual Period'}
                        </label>
                        <input
                          type="text"
                          value={lmpInput}
                          onChange={(e) => setLmpInput(e.target.value)}
                          placeholder="e.g. 2 weeks ago"
                          className="w-full px-2.5 py-1.5 bg-white border border-[#D5DFDA] text-[12px] text-[#111815]"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-[#53645C] block mb-1">
                          {language === 'bn'
                            ? 'স্থায়িত্ব ও প্রবাহ'
                            : 'Flow Duration & Pattern'}
                        </label>
                        <input
                          type="text"
                          value={flowInput}
                          onChange={(e) => setFlowInput(e.target.value)}
                          placeholder="e.g. 4–5 days, normal"
                          className="w-full px-2.5 py-1.5 bg-white border border-[#D5DFDA] text-[12px] text-[#111815]"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowParticularsEditor(false)}
                      className="py-1.5 px-3 bg-white border border-[#D5DFDA] text-[#53645C] text-[12px] cursor-pointer"
                    >
                      {language === 'bn' ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className="py-1.5 px-4 bg-[#133829] text-white text-[12px] font-semibold cursor-pointer"
                    >
                      {language === 'bn' ? 'সংরক্ষণ করুন' : 'Save'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Clean, Box-Free Clinical Document Sheet (No Rounded Corners, No All-Caps) */}
          <div
            id="printable-clinical-case-sheet"
            className="w-full p-5 sm:p-8 pb-12 space-y-6 text-[#111815] bg-white print:min-h-[297mm] print:w-full print:max-w-none print:overflow-visible print:p-0 print:m-0"
          >
            {/* Document Header & Patient Particulars */}
            <div className="border-b-2 border-[#133829] pb-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] sm:text-[13px] text-[#53645C]">
                <span className="font-semibold text-[#133829]">
                  NirnoyDx · Medical Case Sheet · Patient Particulars
                </span>
                <span className="tabular-nums">
                  Ref: <strong className="text-[#111815]">{caseSheet.shareCode}</strong> · {formattedExamDate}
                </span>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h1 className="text-[22px] sm:text-[26px] font-bold text-[#111815] leading-tight">
                  {memberProfile.name &&
                  memberProfile.name !== 'General Patient'
                    ? memberProfile.name
                    : language === 'bn'
                      ? 'রোগী'
                      : 'Patient'}
                </h1>
                <p className="text-[14px] sm:text-[15px] font-semibold text-[#111815] tabular-nums">
                  {memberProfile.age} yrs · {memberProfile.sex}
                  {memberProfile.bloodGroup
                    ? ` · Blood group: ${memberProfile.bloodGroup}`
                    : ''}
                  {memberProfile.weightKg
                    ? ` · Weight: ${memberProfile.weightKg} kg`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[13px] sm:text-[14px] text-[#33423B] pt-0.5">
                <span>
                  <strong className="text-[#111815]">History given by:</strong>{' '}
                  {honest.informantText}
                </span>
                <span>
                  <strong className="text-[#111815]">Marital status:</strong>{' '}
                  {vault.maritalStatus || 'Not mentioned'}
                </span>
                <span>
                  <strong className="text-[#111815]">Occupation:</strong>{' '}
                  {vault.occupation || 'Not mentioned'}
                </span>
                <span>
                  <strong className="text-[#111815]">Address:</strong>{' '}
                  {vault.address
                    ? `${vault.address}, ${vault.city || 'Rajshahi'}`
                    : vault.city || 'Rajshahi'}
                </span>
                {honest.homeSupportText && (
                  <span>
                    <strong className="text-[#111815]">Home support & stairs:</strong>{' '}
                    {honest.homeSupportText}
                  </span>
                )}
              </div>
            </div>

            {/* Section 1: Presenting Complaints · Chief Complaints (C/C) */}
            <section className="space-y-2">
              <h3 className="text-[15px] sm:text-[16px] font-bold text-[#133829] border-b border-[#133829]/30 pb-1">
                {language === 'bn'
                  ? 'সমস্যা ও লক্ষণ (Presenting Complaints · Chief Complaints)'
                  : 'Presenting Complaints · Chief Complaints (C/C)'}
              </h3>

              {(() => {
                const presentingComplaints = rephraseAndEnsureChiefComplaints({
                  statement: caseSheet.patientStatement,
                  chiefComplaints: caseSheet.chiefComplaints,
                  hpi: caseSheet.hpiStructured,
                  visualFindings: caseSheet.visualFindings,
                  extractedLabValues: caseSheet.extractedLabValues,
                });

                return (
                  <ol className="divide-y divide-[#E4EAE6] text-[14px] sm:text-[15px]">
                    {presentingComplaints.map((cc, i) => {
                      const rawSym =
                        language === 'bn'
                          ? translateSymptomPhraseBn(cc.symptom)
                          : cc.symptom;
                      const formattedSymptom = rawSym
                        ? rawSym.charAt(0).toUpperCase() + rawSym.slice(1)
                        : '';
                      const hasStatedDuration =
                        !cc.durationAssumed && Boolean(cc.duration?.trim());

                      return (
                        <li
                          key={i}
                          className="py-2 first:pt-1 last:pb-1 flex flex-wrap items-baseline justify-between gap-2"
                        >
                          <span className="font-bold text-[#111815] break-words">
                            {i + 1}. {formattedSymptom}
                          </span>
                          {hasStatedDuration && (
                            <span className="text-[13px] sm:text-[14px] font-semibold text-[#133829] tabular-nums">
                              {language === 'bn'
                                ? translateSymptomPhraseBn(cc.duration)
                                : cc.duration}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                );
              })()}
            </section>

            {/* Section 2: History of Presenting Illness (HPI) */}
            <section className="space-y-2.5">
              <h3 className="text-[15px] sm:text-[16px] font-bold text-[#133829] border-b border-[#133829]/30 pb-1">
                {language === 'bn'
                  ? 'বর্তমান অসুস্থতার বিবরণ (History of Presenting Illness)'
                  : 'History of Presenting Illness (HPI)'}
              </h3>

              <p className="text-[14px] sm:text-[15px] text-[#111815] leading-relaxed break-words">
                {caseSheet.hpiClinicalProse}
              </p>

              {((caseSheet.hpiStructured.clarifiedSymptoms?.length ?? 0) > 0 ||
                caseSheet.hpiStructured.dailyActivityImpact ||
                caseSheet.hpiStructured.patientMainConcern ||
                socrates?.present ||
                fever?.present !== null ||
                vomiting?.present !== null) && (
                <div className="pt-1 space-y-1.5 text-[13px] sm:text-[14px] text-[#111815] border-t border-[#E4EAE6]">
                  {caseSheet.hpiStructured.clarifiedSymptoms &&
                    caseSheet.hpiStructured.clarifiedSymptoms.length > 0 && (
                      <p className="leading-snug">
                        <strong className="text-[#133829]">
                          Clarified symptom meanings:{' '}
                        </strong>
                        <strong>
                          {caseSheet.hpiStructured.clarifiedSymptoms.join(' · ')}
                        </strong>
                      </p>
                    )}

                  {caseSheet.hpiStructured.dailyActivityImpact && (
                    <p className="leading-snug">
                      <strong className="text-[#133829]">
                        Daily activity impact:{' '}
                      </strong>
                      <strong>
                        {caseSheet.hpiStructured.dailyActivityImpact}
                      </strong>
                    </p>
                  )}

                  {socrates?.present && (
                    <p className="leading-snug">
                      <strong className="text-[#133829]">Pain details: </strong>
                      Site: <strong>{socrates.site || 'Not mentioned'}</strong> ·{' '}
                      Onset: <strong>{socrates.onset || 'Not mentioned'}</strong> ·{' '}
                      Character:{' '}
                      <strong>{socrates.character || 'Not mentioned'}</strong> ·{' '}
                      Radiation:{' '}
                      <strong>{socrates.radiation || 'Not mentioned'}</strong>
                      {socrates.severity
                        ? ` · Severity: ${socrates.severity}`
                        : ''}
                    </p>
                  )}

                  {(fever?.present !== null || vomiting?.present !== null) && (
                    <p className="leading-snug">
                      <strong className="text-[#133829]">
                        Associated symptoms:{' '}
                      </strong>
                      {fever?.present !== null && (
                        <span>
                          Fever:{' '}
                          <strong>
                            {fever?.present
                              ? `${fever.tempDetails || 'Present'}${fever.chillsOrRigors ? ' (with chills)' : ''}`
                              : 'None'}
                          </strong>
                        </span>
                      )}
                      {fever?.present !== null &&
                        vomiting?.present !== null &&
                        ' · '}
                      {vomiting?.present !== null && (
                        <span>
                          Vomiting:{' '}
                          <strong>
                            {vomiting?.present
                              ? vomiting.contentAndColor || 'Present'
                              : 'None'}
                          </strong>
                        </span>
                      )}
                    </p>
                  )}

                  {caseSheet.hpiStructured.patientMainConcern && (
                    <p className="leading-snug">
                      <strong className="text-[#133829]">
                        Patient&apos;s main concern / note for doctor:{' '}
                      </strong>
                      <strong>
                        {caseSheet.hpiStructured.patientMainConcern}
                      </strong>
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Compact Visual & Report Findings Section (Shown when photos, video findings, or lab report values exist) */}
            {((caseSheet.uploadedPhotoThumbnails &&
              caseSheet.uploadedPhotoThumbnails.length > 0) ||
              (caseSheet.visualFindings &&
                caseSheet.visualFindings.length > 0) ||
              (caseSheet.extractedLabValues &&
                caseSheet.extractedLabValues.length > 0) ||
              caseSheet.medicineReactionAlert?.triggered) && (
              <section className="space-y-2.5">
                <h3 className="text-[15px] sm:text-[16px] font-bold text-[#133829] border-b border-[#133829]/30 pb-1">
                  {language === 'bn'
                    ? 'ছবি ও টেস্ট রিপোর্টের সারসংক্ষেপ (Visual & Report Findings)'
                    : 'Visual & Report Findings'}
                </h3>

                {caseSheet.uploadedPhotoThumbnails &&
                  caseSheet.uploadedPhotoThumbnails.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      {caseSheet.uploadedPhotoThumbnails
                        .slice(0, 5)
                        .map((thumbUrl, idx) => (
                          <div
                            key={idx}
                            className="w-16 h-16 sm:w-20 sm:h-20 border border-[#D5DFDA] bg-[#F4F6F4] overflow-hidden shrink-0"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={thumbUrl}
                              alt={`Uploaded clinical attachment ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                    </div>
                  )}

                {caseSheet.visualFindings &&
                  caseSheet.visualFindings.length > 0 && (
                    <div className="space-y-1 text-[13px] sm:text-[14px] text-[#111815]">
                      <span className="font-semibold text-[#53645C] block">
                        Clinical observations (Standard Medical English)
                      </span>
                      <ul className="list-disc pl-4 space-y-1">
                        {caseSheet.visualFindings.map((vf, idx) => (
                          <li key={idx} className="font-medium break-words">
                            <strong className="text-[#133829]">
                              {vf.source === 'SILENT_VIDEO'
                                ? '8s Silent Camera Check: '
                                : 'Photo Inspection: '}
                            </strong>
                            {vf.clinicalObservationEn || vf.findingEn}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                {caseSheet.extractedLabValues &&
                  caseSheet.extractedLabValues.length > 0 && (
                    <div className="space-y-1 text-[13px] sm:text-[14px] text-[#111815]">
                      <span className="font-semibold text-[#53645C] block">
                        Summarized test report values
                      </span>
                      <div className="divide-y divide-[#E4EAE6]">
                        {caseSheet.extractedLabValues.map((lab, idx) => (
                          <div
                            key={idx}
                            className="py-1.5 flex flex-wrap items-baseline justify-between gap-2"
                          >
                            <span className="font-bold text-[#111815]">
                              {lab.testName}:{' '}
                              <span className="tabular-nums">
                                {lab.value} {lab.unit}
                              </span>
                            </span>
                            <span
                              className={cn(
                                'text-[12px] font-bold',
                                lab.flag === 'CRITICAL' || lab.flag === 'HIGH'
                                  ? 'text-[#B91C1C]'
                                  : lab.flag === 'LOW'
                                    ? 'text-[#8A4D0B]'
                                    : 'text-[#133829]'
                              )}
                            >
                              {lab.flag} — {lab.summaryEn}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {caseSheet.medicineReactionAlert?.triggered && (
                  <div className="border-l-2 border-[#C53030] pl-3 py-1 text-[13px] sm:text-[14px]">
                    <p className="font-bold text-[#C53030]">
                      {caseSheet.medicineReactionAlert.headlineEn} (
                      {caseSheet.medicineReactionAlert.culpritMedicines.join(
                        ', '
                      )}
                      )
                    </p>
                    <p className="text-[#111815]">
                      {caseSheet.medicineReactionAlert.detailEn}
                    </p>
                    <ProfileAttributionPill
                      facts={caseSheet.usedProfileContext}
                      language={language}
                      className="mt-2"
                    />
                  </div>
                )}
              </section>
            )}

            {/* Section 3: Past Illnesses & Surgeries (One After Another, Not Side by Side) */}
            <section className="space-y-2">
              <h3 className="text-[15px] sm:text-[16px] font-bold text-[#133829] border-b border-[#133829]/30 pb-1">
                {language === 'bn'
                  ? 'পূর্ববর্তী রোগ ও অপারেশন (Past Illnesses & Surgeries)'
                  : 'Past Illnesses & Surgeries'}
              </h3>

              <div className="divide-y divide-[#E4EAE6] text-[13px] sm:text-[14px]">
                <div className="py-2 space-y-0.5">
                  <span className="font-semibold text-[#53645C] block">
                    Chronic conditions
                  </span>
                  <span
                    className={cn(
                      'font-bold block break-words',
                      honest.chronicConditionsText.includes('Not mentioned')
                        ? 'text-[#8A4D0B]'
                        : 'text-[#111815]'
                    )}
                  >
                    {honest.chronicConditionsText}
                  </span>
                </div>

                <div className="py-2 space-y-0.5">
                  <span className="font-semibold text-[#53645C] block">
                    Past surgery
                  </span>
                  <span
                    className={cn(
                      'font-bold block break-words',
                      honest.pastSurgeryText.includes('Not mentioned')
                        ? 'text-[#8A4D0B]'
                        : 'text-[#111815]'
                    )}
                  >
                    {honest.pastSurgeryText}
                  </span>
                </div>

                {memberProfile.baselineLabNotes && (
                  <div className="py-2 space-y-0.5">
                    <span className="font-semibold text-[#53645C] block">
                      Recent test reports
                    </span>
                    <span className="font-bold text-[#111815] block break-words">
                      {memberProfile.baselineLabNotes}
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Section 4: Medicines & Allergies (Separating tablets, inhalers/creams, non-prescribed remedies, adherence, and true allergy vs. intolerance) */}
            <section className="space-y-2">
              <h3 className="text-[15px] sm:text-[16px] font-bold text-[#133829] border-b border-[#133829]/30 pb-1">
                {language === 'bn'
                  ? 'ঔষধ ও অ্যালার্জির বিবরণ (Medicines & Allergies)'
                  : 'Medicines & Allergies'}
              </h3>

              <div className="divide-y divide-[#E4EAE6] text-[13px] sm:text-[14px]">
                <div className="py-2 space-y-0.5">
                  <span className="font-semibold text-[#53645C] block">
                    Regular tablets / oral medicines
                  </span>
                  <span
                    className={cn(
                      'font-bold block break-words',
                      honest.regularTabletsText.includes('Not mentioned')
                        ? 'text-[#8A4D0B]'
                        : 'text-[#111815]'
                    )}
                  >
                    {honest.regularTabletsText}
                  </span>
                </div>

                <div className="py-2 space-y-0.5">
                  <span className="font-semibold text-[#53645C] block">
                    Inhalers, drops & skin creams
                  </span>
                  <span
                    className={cn(
                      'font-bold block break-words',
                      honest.topicalInhalerDropsText.includes('None')
                        ? 'text-[#53645C]'
                        : 'text-[#111815]'
                    )}
                  >
                    {honest.topicalInhalerDropsText}
                  </span>
                </div>

                <div className="py-2 space-y-0.5">
                  <span className="font-semibold text-[#53645C] block">
                    Over-the-counter, herbal, homeopathic or vitamin remedies (this illness)
                  </span>
                  <span
                    className={cn(
                      'font-bold block break-words',
                      honest.episodeMedsText.includes('Not mentioned')
                        ? 'text-[#8A4D0B]'
                        : 'text-[#111815]'
                    )}
                  >
                    {honest.episodeMedsText}
                  </span>
                </div>

                {honest.medicationAdherenceText && (
                  <div className="py-2 space-y-0.5">
                    <span className="font-semibold text-[#53645C] block">
                      Dose adherence
                    </span>
                    <span className="font-bold text-[#111815] block break-words">
                      {honest.medicationAdherenceText}
                    </span>
                  </div>
                )}

                <div className="py-2 space-y-0.5">
                  <span className="font-semibold text-[#53645C] block">
                    Drug allergies & reaction type
                  </span>
                  <span
                    className={cn(
                      'font-bold block break-words',
                      honest.allergyStatus === 'HAS_ALLERGY'
                        ? 'text-[#B91C1C]'
                        : honest.allergyStatus === 'CONFIRMED_NKDA'
                          ? 'text-[#133829]'
                          : 'text-[#8A4D0B]'
                    )}
                  >
                    {honest.allergyText}
                  </span>
                </div>
              </div>
            </section>

            {/* Section 5: Personal, Work & Family History (Only Populated Sections) */}
            {honest.populatedPersonalWorkFamily.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-[15px] sm:text-[16px] font-bold text-[#133829] border-b border-[#133829]/30 pb-1">
                  {language === 'bn'
                    ? 'ব্যক্তিগত, কর্মক্ষেত্র ও পারিবারিক ইতিহাস (Personal, Work & Family History)'
                    : 'Personal, Work & Family History'}
                </h3>

                <div className="divide-y divide-[#E4EAE6] text-[13px] sm:text-[14px]">
                  {honest.populatedPersonalWorkFamily.map((item, idx) => (
                    <div key={idx} className="py-2 space-y-0.5">
                      <span className="font-semibold text-[#53645C] block">
                        {item.label}
                      </span>
                      <span className="font-bold text-[#111815] block break-words">
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Section 6: History of Menstruation & Obstetric History (Female Only, One After Another) */}
            {memberProfile.sex === 'Female' && (
              <section className="space-y-2">
                <h3 className="text-[15px] sm:text-[16px] font-bold text-[#133829] border-b border-[#133829]/30 pb-1">
                  {language === 'bn'
                    ? 'মাসিক ও প্রসূতি ইতিহাস (History of Menstruation)'
                    : 'History of Menstruation & Obstetric History'}
                </h3>

                <div className="divide-y divide-[#E4EAE6] text-[13px] sm:text-[14px]">
                  <div className="py-2 space-y-0.5">
                    <span className="font-semibold text-[#53645C] block">
                      Menstrual cycle
                    </span>
                    <span
                      className={cn(
                        'font-bold block',
                        vault.femaleHistory?.cycleRegularity
                          ? 'text-[#111815]'
                          : 'text-[#8A4D0B]'
                      )}
                    >
                      {vault.femaleHistory?.cycleRegularity || 'Not mentioned'}
                    </span>
                  </div>

                  <div className="py-2 space-y-0.5">
                    <span className="font-semibold text-[#53645C] block">
                      Last menstrual period
                    </span>
                    <span
                      className={cn(
                        'font-bold block',
                        vault.femaleHistory?.lmpDate
                          ? 'text-[#111815]'
                          : 'text-[#8A4D0B]'
                      )}
                    >
                      {vault.femaleHistory?.lmpDate || 'Not mentioned'}
                    </span>
                  </div>

                  <div className="py-2 space-y-0.5">
                    <span className="font-semibold text-[#53645C] block">
                      Flow duration & pattern
                    </span>
                    <span
                      className={cn(
                        'font-bold block',
                        vault.femaleHistory?.flowDurationDays
                          ? 'text-[#111815]'
                          : 'text-[#8A4D0B]'
                      )}
                    >
                      {vault.femaleHistory?.flowDurationDays || 'Not mentioned'}
                    </span>
                  </div>

                  <div className="py-2 space-y-0.5">
                    <span className="font-semibold text-[#53645C] block">
                      Currently pregnant or breastfeeding
                    </span>
                    <span className="font-bold text-[#111815] block">
                      {memberProfile.isPregnantOrBreastfeeding ? 'Yes' : 'No'}
                    </span>
                  </div>

                  {vault.femaleHistory?.ageOfMenarche && (
                    <div className="py-2 space-y-0.5">
                      <span className="font-semibold text-[#53645C] block">
                        Age at first period (Menarche)
                      </span>
                      <span className="font-bold text-[#111815] block">
                        {vault.femaleHistory.ageOfMenarche}
                      </span>
                    </div>
                  )}

                  {vault.femaleHistory?.ageOfLastChild && (
                    <div className="py-2 space-y-0.5">
                      <span className="font-semibold text-[#53645C] block">
                        Age of last child
                      </span>
                      <span className="font-bold text-[#111815] block">
                        {vault.femaleHistory.ageOfLastChild}
                      </span>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Section 5: On Examination (For Doctor) */}
            <section className="space-y-2.5">
              <h3 className="text-[15px] sm:text-[16px] font-bold text-[#133829] border-b border-[#133829]/30 pb-1">
                {language === 'bn'
                  ? 'ডাক্তারের পরীক্ষার ঘর (On Examination)'
                  : 'On Examination (For Doctor)'}
              </h3>

              <div className="text-[13px] sm:text-[14px] font-mono text-[#111815] space-y-2.5 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-dashed border-[#C8D6CE] pb-2">
                  <span>BP: ______/______ mmHg</span>
                  <span>Pulse: ______ /min</span>
                  <span>Temp: ______ °F</span>
                  <span>SpO2: ______ %</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-dashed border-[#C8D6CE] pb-2">
                  <span>Anemia / Jaundice / Edema: __________________</span>
                  <span>Heart / Lungs / Abdomen: __________________</span>
                </div>
              </div>
            </section>

            {/* Section 6: Clinical Impression & Suggested Tests */}
            <section className="space-y-2">
              <h3 className="text-[15px] sm:text-[16px] font-bold text-[#133829] border-b border-[#133829]/30 pb-1">
                {language === 'bn'
                  ? 'সম্ভাব্য কারণ ও প্রাথমিক পরীক্ষা'
                  : 'Clinical Impression & Suggested Tests'}
              </h3>

              <div className="divide-y divide-[#E4EAE6] text-[13px] sm:text-[14px]">
                <div className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#53645C]">
                    {language === 'bn'
                      ? 'পরামর্শকৃত বিশেষজ্ঞ'
                      : 'Recommended specialist'}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#133829] text-right">
                      {language === 'bn'
                        ? caseSheet.triageOutput.recommendedSpecialtyTitleBn
                        : caseSheet.triageOutput.recommendedSpecialtyTitleEn}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        window.setTimeout(() => {
                          const el = document.getElementById(
                            'specialist-finder-section'
                          );
                          if (el) {
                            el.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            });
                          }
                        }, 120);
                      }}
                      className="print:hidden px-2.5 py-1 bg-[#EAF0EC] hover:bg-[#133829] text-[#133829] hover:text-white text-[11px] font-semibold border border-[#133829]/20 transition-colors cursor-pointer"
                    >
                      {language === 'bn'
                        ? 'এই বিশেষজ্ঞ খুঁজুন →'
                        : 'Look for this specialist →'}
                    </button>
                  </div>
                </div>

                <div className="py-2 space-y-1">
                  <span className="font-semibold text-[#53645C] block">
                    Possible causes
                  </span>
                  <ul className="space-y-1 text-[#111815]">
                    {caseSheet.triageOutput.differentialDiagnoses.map(
                      (d, idx) => (
                        <li
                          key={idx}
                          className="flex items-baseline justify-between gap-2 break-words"
                        >
                          <span className="font-bold">{d.conditionNameEn}</span>
                          <span className="text-[12px] font-semibold text-[#53645C] shrink-0">
                            {d.likelihood}
                          </span>
                        </li>
                      )
                    )}
                  </ul>
                </div>

                <div className="py-2 space-y-1">
                  <span className="font-semibold text-[#53645C] block">
                    Suggested tests
                  </span>
                  <p className="font-bold text-[#111815] leading-relaxed">
                    {caseSheet.triageOutput.suggestedPreliminaryWorkup.join(
                      '  ·  '
                    )}
                  </p>
                </div>

                {caseSheet.usedProfileContext &&
                  caseSheet.usedProfileContext.length > 0 && (
                    <div className="pt-2.5">
                      <ProfileAttributionPill
                        facts={caseSheet.usedProfileContext}
                        language={language}
                      />
                    </div>
                  )}
              </div>
            </section>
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
