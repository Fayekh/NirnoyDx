'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Droplets,
  FileText,
  Pill,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Store,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GlassContainer } from '@/components/ui/liquid-glass';
import { DivisionSelector } from '@/components/ui/DivisionSelector';
import { VerdictDashboard } from '@/components/results/verdict-dashboard';
import { PharmacyPartnerMode } from '@/components/PharmacyPartnerMode';
import { DoctorCaseSheetModal } from '@/components/triage/DoctorCaseSheetModal';
import { usePatientStore } from '@/hooks/use-patient-store';
import {
  getOfflineVerdicts,
  clearOfflineVerdicts,
  type OfflineVerdictRecord,
} from '@/lib/offline-cache';
import {
  sanitizeClinicalText,
  translateClinicalTag,
} from '@/lib/medex-normalizer';
import {
  caseSheetToClinicalAuditResponse,
  createDefaultBackgroundVault,
  formatRephrasedSymptomsSummary,
  normalizeToMemberProfile,
  rephraseAndEnsureChiefComplaints,
  translateSymptomPhraseBn,
} from '@/lib/clinical-triage-engine';
import {
  getCityHubMetadata,
  normalizeDoctorBangladeshCitySlug,
} from '@/lib/doctor-bangladesh-engine';
import type { ClinicalAuditResponse, PatientProfile } from '@/types/medical';
import type {
  BloodGroupOption,
  ClinicalCaseSheet,
} from '@/types/clinical-case-sheet';
import {
  createSampleLongitudinalProfile,
  isSampleLongitudinalProfile,
} from '@/lib/sample-profile';
import { cn } from '@/lib/utils';

const BLOOD_GROUP_OPTIONS: Exclude<BloodGroupOption, ''>[] = [
  'A+',
  'A-',
  'B+',
  'B-',
  'O+',
  'O-',
  'AB+',
  'AB-',
];

const RELATION_OPTIONS: {
  value: PatientProfile['relation'];
  labelEn: string;
  labelBn: string;
}[] = [
  { value: 'Self', labelEn: 'Self', labelBn: 'নিজ' },
  { value: 'Mother', labelEn: 'Mother', labelBn: 'মা' },
  { value: 'Father', labelEn: 'Father', labelBn: 'বাবা' },
  { value: 'Spouse', labelEn: 'Spouse', labelBn: 'স্বামী/স্ত্রী' },
  { value: 'Child', labelEn: 'Child', labelBn: 'সন্তান' },
  { value: 'Sibling', labelEn: 'Sibling', labelBn: 'ভাই/বোন' },
  { value: 'Other', labelEn: 'Other', labelBn: 'অন্যান্য' },
];

const CONDITION_PRESETS = [
  {
    labelEn: 'Gastric/PUD',
    labelBn: 'গ্যাস্ট্রিক / আলসার',
    value: 'Gastric/PUD',
  },
  {
    labelEn: 'Hypertension (HTN)',
    labelBn: 'উচ্চ রক্তচাপ (HTN)',
    value: 'Hypertension (HTN)',
  },
  {
    labelEn: 'Type-2 Diabetes (DM)',
    labelBn: 'ডায়াবেটিস (DM)',
    value: 'Type-2 Diabetes (DM)',
  },
  {
    labelEn: 'Asthma/COPD',
    labelBn: 'অ্যাজমা / শ্বাসকষ্ট',
    value: 'Asthma/COPD',
  },
  {
    labelEn: 'Kidney Disease (CKD)',
    labelBn: 'কিডনি রোগ (CKD)',
    value: 'Kidney Disease (CKD)',
  },
  {
    labelEn: 'Ischemic Heart Disease (IHD)',
    labelBn: 'হৃদরোগ (IHD)',
    value: 'Ischemic Heart Disease (IHD)',
  },
  {
    labelEn: 'Tuberculosis (TB)',
    labelBn: 'যক্ষ্মা (TB)',
    value: 'Tuberculosis (TB)',
  },
  {
    labelEn: 'Liver Disease',
    labelBn: 'লিভারের রোগ',
    value: 'Liver Disease',
  },
];

const ALLERGY_PRESETS = [
  { labelEn: 'Penicillin', labelBn: 'পেনিসিলিন', value: 'Penicillin' },
  { labelEn: 'Sulfa', labelBn: 'সালফা ড্রাগ', value: 'Sulfa' },
  {
    labelEn: 'Aspirin/NSAIDs',
    labelBn: 'ব্যথার ঔষধ (NSAIDs)',
    value: 'Aspirin/NSAIDs',
  },
  {
    labelEn: 'Cephalosporin',
    labelBn: 'সেফালোস্পোরিন',
    value: 'Cephalosporin',
  },
  {
    labelEn: 'Azithromycin',
    labelBn: 'অ্যাজিথ্রোমাইসিন',
    value: 'Azithromycin',
  },
];

const REGULAR_MED_PRESETS = [
  'Sergel 20',
  'Bizoran 5/20',
  'Comet 500',
  'Monas 10',
  'Bislol 2.5',
  'Maxpro 20',
  'Ecosprin 75',
];

const SURGERY_PRESETS = [
  'Appendectomy',
  'Cholecystectomy (Gallbladder)',
  'LUCS (C-Section)',
  'Hernia Repair',
  'Coronary Stent / CABG',
];

const FAMILY_HX_PRESETS = [
  'Diabetes (DM)',
  'Hypertension (HTN)',
  'Heart Disease / Stroke',
  'Asthma / Allergy',
];

const HABIT_PRESETS = [
  'Non-smoker',
  'Smoking',
  'Betel leaf (Paan/Jorda)',
  'Alcohol',
];

export default function FamilyProfilesPage() {
  const {
    profiles,
    activeProfileId,
    setActiveProfileId,
    upsertProfile,
    deleteProfile,
    caseSheets,
    saveCaseSheet,
    deleteCaseSheet,
    scanHistory,
    clearScanHistory,
    language,
    setPageWash,
  } = usePatientStore();

  const [activeViewTab, setActiveViewTab] = useState<'patient' | 'partner'>(
    'patient'
  );
  const [editingProfile, setEditingProfile] = useState<PatientProfile | null>(
    null
  );
  const [customConditionInput, setCustomConditionInput] = useState('');
  const [customAllergyInput, setCustomAllergyInput] = useState('');
  const [customRegularMedInput, setCustomRegularMedInput] = useState('');
  const [customSurgeryInput, setCustomSurgeryInput] = useState('');
  const [offlineVerdicts, setOfflineVerdicts] = useState<
    OfflineVerdictRecord[]
  >([]);
  const [selectedVerdictReport, setSelectedVerdictReport] =
    useState<ClinicalAuditResponse | null>(null);
  const [selectedCaseSheetForModal, setSelectedCaseSheetForModal] =
    useState<ClinicalCaseSheet | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'partner' || params.get('partner') === '1') {
      const timer = window.setTimeout(() => {
        setActiveViewTab('partner');
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void getOfflineVerdicts().then((records) => {
      if (active) {
        setOfflineVerdicts(records);
      }
    });
    return () => {
      active = false;
    };
  }, [scanHistory, caseSheets]);

  React.useEffect(() => {
    if (!selectedVerdictReport) {
      setPageWash('none');
      return;
    }
    const isDanger =
      selectedVerdictReport.overallSafetyVerdict === 'HIGH_RISK_ALERT' ||
      selectedVerdictReport.overallStatus === 'DANGER_ALERT';
    const isCaution =
      selectedVerdictReport.overallSafetyVerdict === 'NEEDS_DOCTOR_REVIEW' ||
      selectedVerdictReport.overallStatus === 'CAUTION_NEEDED';
    setPageWash(isDanger ? 'rose' : isCaution ? 'amber' : 'green');
  }, [selectedVerdictReport, setPageWash]);

  const mergedRecentChecks = React.useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        timestamp: string;
        profileId?: string;
        profileName: string;
        checkType: 'CHECKUP' | 'MEDICINE';
        verdict: 'ALL_CLEAR' | 'NEEDS_DOCTOR_REVIEW' | 'HIGH_RISK_ALERT';
        summaryBn: string;
        summaryEn: string;
        problemsSaidEn?: string;
        problemsSaidBn?: string;
        symptomChipsEn?: string[];
        symptomChipsBn?: string[];
        recommendedSpecialistEn?: string;
        recommendedSpecialistBn?: string;
        report: ClinicalAuditResponse;
        caseSheet?: ClinicalCaseSheet;
      }
    >();

    // 1. Add all completed Check-Ups from caseSheets so check-up histories always appear in Recent Checks with stated symptoms
    for (const sheet of caseSheets) {
      const matchedProfile = profiles.find((p) => p.id === sheet.memberId);
      const rawName = sheet.memberName || matchedProfile?.name || '';
      const profileName =
        rawName && rawName !== 'General Patient'
          ? rawName
          : language === 'bn'
            ? 'রোগী'
            : 'Patient';
      const ensuredComplaints = rephraseAndEnsureChiefComplaints({
        statement: sheet.patientStatement,
        chiefComplaints: sheet.chiefComplaints,
        hpi: sheet.hpiStructured,
        visualFindings: sheet.visualFindings,
        extractedLabValues: sheet.extractedLabValues,
      });
      const symptomChipsEn = ensuredComplaints.map((c) =>
        c.durationAssumed ? c.symptom : `${c.symptom} (${c.duration})`
      );
      const symptomChipsBn = ensuredComplaints.map((c) =>
        c.durationAssumed
          ? translateSymptomPhraseBn(c.symptom)
          : `${translateSymptomPhraseBn(c.symptom)} (${translateSymptomPhraseBn(c.duration)})`
      );
      const symptomTitleEn = symptomChipsEn.join(' · ');
      const symptomTitleBn = symptomChipsBn.join(' · ');
      const problemsSaidEn =
        formatRephrasedSymptomsSummary(ensuredComplaints, 'en') ||
        sheet.patientStatement;
      const problemsSaidBn =
        formatRephrasedSymptomsSummary(ensuredComplaints, 'bn') ||
        (sheet.patientStatement
          ? translateSymptomPhraseBn(sheet.patientStatement)
          : '');
      const urg = sheet.triageOutput.urgency;
      const verdict =
        urg === 'RED'
          ? 'HIGH_RISK_ALERT'
          : urg === 'GREEN'
            ? 'ALL_CLEAR'
            : 'NEEDS_DOCTOR_REVIEW';

      map.set(sheet.id, {
        id: sheet.id,
        timestamp: sheet.examinedAt,
        profileId: sheet.memberId,
        profileName,
        checkType: 'CHECKUP',
        verdict,
        summaryBn:
          problemsSaidBn ||
          symptomTitleBn ||
          sheet.triageOutput.urgencyHeadlineBn,
        summaryEn:
          problemsSaidEn ||
          symptomTitleEn ||
          sheet.triageOutput.urgencyHeadlineEn,
        problemsSaidEn,
        problemsSaidBn,
        symptomChipsEn,
        symptomChipsBn,
        recommendedSpecialistEn:
          sheet.triageOutput.recommendedSpecialtyTitleEn,
        recommendedSpecialistBn:
          sheet.triageOutput.recommendedSpecialtyTitleBn,
        report: caseSheetToClinicalAuditResponse(sheet, matchedProfile),
        caseSheet: sheet,
      });
    }

    // 2. Merge offlineVerdicts (Medicine verifications + Symptom Check-Ups)
    for (const ov of offlineVerdicts) {
      const existing = map.get(ov.id);
      if (existing?.caseSheet) {
        // Already populated with full ClinicalCaseSheet & stated symptoms from step 1
        continue;
      }

      const resp = ov.response as ClinicalAuditResponse;
      const medList = resp.auditedMedicines || resp.auditItems || [];
      const medNames = medList
        .map(
          (m: any) =>
            m?.dispensed?.brandName ||
            m?.prescribed?.brandName ||
            m?.canonicalGenericName
        )
        .filter(Boolean)
        .slice(0, 3)
        .join(' · ');

      const isCheckup =
        resp.detectedMode === 'SYMPTOM_TRIAGE' ||
        resp.detectedMode === 'CLINICAL_TRIAGE' ||
        (medList.length === 0 && Boolean(resp.triage));

      const verdict =
        resp.overallSafetyVerdict ||
        (resp.overallStatus === 'DANGER_ALERT'
          ? 'HIGH_RISK_ALERT'
          : resp.overallStatus === 'CAUTION_NEEDED'
            ? 'NEEDS_DOCTOR_REVIEW'
            : 'ALL_CLEAR');

      const problemsSaidEn =
        resp.triage?.patientStatement ||
        (resp.triage?.reportedSymptoms || []).join(' · ') ||
        (isCheckup ? resp.overallTitleEn : undefined);
      const problemsSaidBn = problemsSaidEn
        ? translateSymptomPhraseBn(problemsSaidEn)
        : isCheckup
          ? resp.overallTitleBn
          : undefined;

      const rawName = ov.profileName || existing?.profileName || '';
      const cleanProfileName =
        rawName && rawName !== 'General Patient'
          ? rawName
          : isCheckup
            ? language === 'bn'
              ? 'রোগী'
              : 'Patient'
            : language === 'bn'
              ? 'প্রেসক্রিপশন যাচাই'
              : 'Prescription Check';

      map.set(ov.id, {
        id: ov.id,
        timestamp: ov.createdAt,
        profileId: resp.patientContextUsed?.id || existing?.profileId,
        profileName: cleanProfileName,
        checkType: isCheckup ? 'CHECKUP' : 'MEDICINE',
        verdict,
        summaryBn:
          problemsSaidBn ||
          medNames ||
          resp.overallTitleBn ||
          resp.patientSummaryBn ||
          (isCheckup ? 'লক্ষণ চেকআপ' : 'ঔষধ যাচাই'),
        summaryEn:
          problemsSaidEn ||
          medNames ||
          resp.overallTitleEn ||
          resp.patientSummaryEn ||
          (isCheckup ? 'Symptom check-up' : 'Medicine verification'),
        problemsSaidEn,
        problemsSaidBn,
        symptomChipsEn: resp.triage?.reportedSymptoms,
        symptomChipsBn: (resp.triage?.reportedSymptoms || []).map((s) =>
          translateSymptomPhraseBn(s)
        ),
        recommendedSpecialistEn: resp.triage?.recommendedSpecialistEn,
        recommendedSpecialistBn: resp.triage?.recommendedSpecialistBn,
        report: resp,
        caseSheet: undefined,
      });
    }

    // 3. Merge scanHistory items
    for (const item of scanHistory) {
      if (!map.has(item.id)) {
        const isCheckup =
          item.mode === 'SYMPTOM_TRIAGE' || item.mode === 'CLINICAL_TRIAGE';
        const matchedSheet = caseSheets.find((s) => s.id === item.id);
        const symptomChipsEn = matchedSheet?.chiefComplaints.map((c) =>
          c.durationAssumed ? c.symptom : `${c.symptom} (${c.duration})`
        );
        const symptomChipsBn = matchedSheet?.chiefComplaints.map((c) =>
          c.durationAssumed
            ? translateSymptomPhraseBn(c.symptom)
            : `${translateSymptomPhraseBn(c.symptom)} (${translateSymptomPhraseBn(c.duration)})`
        );
        const problemsSaidEn =
          matchedSheet?.patientStatement ||
          symptomChipsEn?.join(' · ') ||
          (isCheckup ? item.summaryEn : undefined);
        const problemsSaidBn = problemsSaidEn
          ? translateSymptomPhraseBn(problemsSaidEn)
          : isCheckup
            ? translateSymptomPhraseBn(item.summaryBn)
            : undefined;

        const cleanProfileName =
          item.profileName && item.profileName !== 'General Patient'
            ? item.profileName
            : isCheckup
              ? language === 'bn'
                ? 'রোগী'
                : 'Patient'
              : language === 'bn'
                ? 'প্রেসক্রিপশন যাচাই'
                : 'Prescription Check';

        map.set(item.id, {
          id: item.id,
          timestamp: item.timestamp,
          profileId: item.profileId,
          profileName: cleanProfileName,
          checkType: isCheckup ? 'CHECKUP' : 'MEDICINE',
          verdict: item.verdict,
          summaryBn: problemsSaidBn || item.summaryBn,
          summaryEn: problemsSaidEn || item.summaryEn,
          problemsSaidEn,
          problemsSaidBn,
          symptomChipsEn,
          symptomChipsBn,
          recommendedSpecialistEn:
            matchedSheet?.triageOutput.recommendedSpecialtyTitleEn,
          recommendedSpecialistBn:
            matchedSheet?.triageOutput.recommendedSpecialtyTitleBn,
          caseSheet: matchedSheet,
          report: matchedSheet
            ? caseSheetToClinicalAuditResponse(matchedSheet)
            : {
                detectedMode: item.mode,
                overallStatus:
                  item.verdict === 'HIGH_RISK_ALERT'
                    ? 'DANGER_ALERT'
                    : item.verdict === 'NEEDS_DOCTOR_REVIEW'
                      ? 'CAUTION_NEEDED'
                      : 'ALL_SAFE',
                overallSafetyVerdict: item.verdict,
                overallTitleBn: problemsSaidBn || item.summaryBn,
                overallTitleEn: problemsSaidEn || item.summaryEn,
                patientSummaryBn: item.summaryBn,
                patientSummaryEn: item.summaryEn,
                auditItems: [],
                auditedMedicines: [],
                questionsForDoctor: [],
                triage: isCheckup
                  ? {
                      urgency:
                        item.verdict === 'HIGH_RISK_ALERT'
                          ? 'EMERGENCY'
                          : item.verdict === 'ALL_CLEAR'
                            ? 'ROUTINE'
                            : 'SOON',
                      urgencyLevel:
                        item.verdict === 'HIGH_RISK_ALERT'
                          ? 'EMERGENCY'
                          : item.verdict === 'ALL_CLEAR'
                            ? 'ROUTINE'
                            : 'SOON',
                      reasoningBn: item.summaryBn,
                      reasoningEn: item.summaryEn,
                      patientStatement: problemsSaidEn || item.summaryEn,
                      reportedSymptoms: [problemsSaidEn || item.summaryEn],
                    }
                  : undefined,
                timestamp: item.timestamp,
              },
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [offlineVerdicts, scanHistory, caseSheets, profiles, language]);

  const handleClearAllHistory = () => {
    clearScanHistory();
    void clearOfflineVerdicts();
    setOfflineVerdicts([]);
  };

  const handleCreateNew = () => {
    setCustomConditionInput('');
    setCustomAllergyInput('');
    setCustomRegularMedInput('');
    setCustomSurgeryInput('');
    setEditingProfile({
      id: `member-${new Date().getTime()}`,
      name: '',
      relation: 'Self',
      age: 0,
      gender: 'Female',
      sex: 'Female',
      bloodGroup: '',
      weightKg: undefined,
      heightCm: undefined,
      preferredDivision: 'Rajshahi',
      preferredCitySlug: 'rajshahi',
      pregnancyOrLactation: false,
      isPregnantOrBreastfeeding: false,
      chronicConditions: [],
      conditions: [],
      conditionsConfirmedNone: false,
      allergies: [],
      allergiesConfirmedNone: false,
      regularMedications: [],
      regularMedsConfirmedNone: false,
      surgeriesConfirmedNone: false,
      isProfileConfigured: true,
      healthNotes: '',
      baselineLabNotes: '',
      backgroundVault: createDefaultBackgroundVault('Rajshahi'),
    });
  };

  const handleAddCustomCondition = () => {
    if (!editingProfile || !customConditionInput.trim()) return;
    const val = customConditionInput.trim();
    if (!editingProfile.chronicConditions.includes(val)) {
      const updated = [...editingProfile.chronicConditions, val];
      setEditingProfile({
        ...editingProfile,
        chronicConditions: updated,
        conditions: updated,
        conditionsConfirmedNone: false,
      });
    }
    setCustomConditionInput('');
  };

  const handleAddCustomAllergy = () => {
    if (!editingProfile || !customAllergyInput.trim()) return;
    const val = customAllergyInput.trim();
    if (!editingProfile.allergies.includes(val)) {
      setEditingProfile({
        ...editingProfile,
        allergies: [...editingProfile.allergies, val],
        allergiesConfirmedNone: false,
      });
    }
    setCustomAllergyInput('');
  };

  const handleAddRegularMed = (medToAdd?: string) => {
    if (!editingProfile) return;
    const val = (medToAdd ?? customRegularMedInput).trim();
    if (!val) return;
    const existing = editingProfile.regularMedications || [];
    if (!existing.includes(val)) {
      setEditingProfile({
        ...editingProfile,
        regularMedications: [...existing, val],
        regularMedsConfirmedNone: false,
      });
    }
    if (!medToAdd) {
      setCustomRegularMedInput('');
    }
  };

  const handleAddCustomSurgery = () => {
    if (!editingProfile || !customSurgeryInput.trim()) return;
    const val = customSurgeryInput.trim();
    const vault =
      editingProfile.backgroundVault || createDefaultBackgroundVault('Rajshahi');
    const existing = vault.pastSurgicalHistory || [];
    if (!existing.includes(val)) {
      setEditingProfile({
        ...editingProfile,
        surgeriesConfirmedNone: false,
        backgroundVault: {
          ...vault,
          pastSurgicalHistory: [...existing, val],
        },
      });
    }
    setCustomSurgeryInput('');
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProfile || !editingProfile.name.trim()) return;

    const nextConditions = [...editingProfile.chronicConditions];
    if (
      customConditionInput.trim() &&
      !nextConditions.includes(customConditionInput.trim())
    ) {
      nextConditions.push(customConditionInput.trim());
    }

    const nextAllergies = [...editingProfile.allergies];
    if (
      customAllergyInput.trim() &&
      !nextAllergies.includes(customAllergyInput.trim())
    ) {
      nextAllergies.push(customAllergyInput.trim());
    }

    const nextRegMeds = [...(editingProfile.regularMedications || [])];
    if (
      customRegularMedInput.trim() &&
      !nextRegMeds.includes(customRegularMedInput.trim())
    ) {
      nextRegMeds.push(customRegularMedInput.trim());
    }

    const notes =
      editingProfile.baselineLabNotes?.trim() ||
      editingProfile.healthNotes?.trim() ||
      '';

    upsertProfile({
      ...editingProfile,
      sex: editingProfile.gender,
      isPregnantOrBreastfeeding: Boolean(editingProfile.pregnancyOrLactation),
      chronicConditions: nextConditions,
      conditions: nextConditions,
      conditionsConfirmedNone:
        nextConditions.length === 0
          ? Boolean(editingProfile.conditionsConfirmedNone)
          : false,
      allergies: nextAllergies,
      allergiesConfirmedNone:
        nextAllergies.length === 0
          ? Boolean(editingProfile.allergiesConfirmedNone)
          : false,
      regularMedications: nextRegMeds,
      regularMedsConfirmedNone:
        nextRegMeds.length === 0
          ? Boolean(editingProfile.regularMedsConfirmedNone)
          : false,
      isProfileConfigured: true,
      healthNotes: notes,
      baselineLabNotes: notes,
    });
    setActiveProfileId(editingProfile.id);
    setEditingProfile(null);
    setCustomConditionInput('');
    setCustomAllergyInput('');
    setCustomRegularMedInput('');
    setCustomSurgeryInput('');
  };

  const toggleCondition = (val: string) => {
    if (!editingProfile) return;
    const exists = editingProfile.chronicConditions.includes(val);
    const updated = exists
      ? editingProfile.chronicConditions.filter((c) => c !== val)
      : [...editingProfile.chronicConditions, val];
    setEditingProfile({
      ...editingProfile,
      chronicConditions: updated,
      conditions: updated,
      conditionsConfirmedNone: false,
    });
  };

  const toggleAllergy = (val: string) => {
    if (!editingProfile) return;
    const exists = editingProfile.allergies.includes(val);
    const updated = exists
      ? editingProfile.allergies.filter((a) => a !== val)
      : [...editingProfile.allergies, val];
    setEditingProfile({
      ...editingProfile,
      allergies: updated,
      allergiesConfirmedNone: false,
    });
  };

  const toggleVaultArrayItem = (
    field: 'pastSurgicalHistory' | 'personalHabits' | 'familyHistory',
    val: string
  ) => {
    if (!editingProfile) return;
    const vault =
      editingProfile.backgroundVault || createDefaultBackgroundVault('Rajshahi');
    const arr = vault[field] || [];
    const exists = arr.includes(val);
    const nextArr = exists ? arr.filter((i) => i !== val) : [...arr, val];
    setEditingProfile({
      ...editingProfile,
      surgeriesConfirmedNone:
        field === 'pastSurgicalHistory' && nextArr.length > 0
          ? false
          : editingProfile.surgeriesConfirmedNone,
      backgroundVault: {
        ...vault,
        [field]: nextArr,
      },
    });
  };

  const formatRelativeTimestamp = (iso: string) => {
    try {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) {
        return language === 'bn' ? 'সম্প্রতি' : 'Recent';
      }
      return date.toLocaleDateString(language === 'bn' ? 'bn-BD' : 'en-GB', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return language === 'bn' ? 'সম্প্রতি' : 'Recent';
    }
  };

  return (
    <GlassContainer>
      <AnimatePresence mode="wait">
        {selectedVerdictReport ? (
          <motion.div
            key="offline-verdict-dashboard"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="space-y-3"
          >
            {(() => {
              const linkedCheck = mergedRecentChecks.find(
                (c) => c.report === selectedVerdictReport && c.caseSheet
              );
              if (!linkedCheck?.caseSheet) return null;
              return (
                <div className="flex items-center justify-end pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedCaseSheetForModal(linkedCheck.caseSheet!)
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#133829] text-white text-[12px] font-semibold hover:bg-[#0e2a1f] transition-colors cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>
                      {language === 'bn'
                        ? 'ডাক্তারের কেস শিট দেখুন ও ডাউনলোড করুন'
                        : 'View & Download Case Sheet'}
                    </span>
                  </button>
                </div>
              );
            })()}
            <VerdictDashboard
              result={selectedVerdictReport}
              language={language}
              onReset={() => setSelectedVerdictReport(null)}
            />
          </motion.div>
        ) : (
          <motion.div
            key="family-profiles-overview"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="space-y-6 pb-8"
          >
            {/* Editorial Heading + Patient / Pharmacy Partner Switcher */}
            <div className="pt-2 flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <h1 className="text-[34px] lg:text-[40px] leading-[1.12] font-bold tracking-tight text-[#111815]">
                  {activeViewTab === 'partner'
                    ? language === 'bn'
                      ? 'ফার্মেসি পার্টনার'
                      : 'Pharmacy Partner'
                    : language === 'bn'
                      ? 'পরিবারের প্রোফাইল'
                      : 'Family Profiles'}
                </h1>
                {activeViewTab === 'patient' && (
                  <p className="text-[13px] text-[#53645C]">
                    {language === 'bn'
                      ? 'নিজের ও পরিবারের সদস্যদের স্বাস্থ্য তথ্য সংরক্ষণ করুন।'
                      : 'Save health details for yourself and your family.'}
                  </p>
                )}
              </div>

              {/* Clean Segmented Switcher with Animated Pill: Family Profiles vs Pharmacy Partner */}
              <div className="bg-white rounded-full p-1 border border-[#E4EAE6] inline-flex items-center gap-1 shadow-2xs relative">
                <button
                  type="button"
                  onClick={() => setActiveViewTab('patient')}
                  className={cn(
                    'relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-semibold transition-colors cursor-pointer z-10',
                    activeViewTab === 'patient'
                      ? 'text-white'
                      : 'text-[#53645C] hover:text-[#111815]'
                  )}
                >
                  {activeViewTab === 'patient' && (
                    <motion.span
                      layoutId="profiles-partner-switcher-pill"
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="absolute inset-0 rounded-full bg-[#133829] -z-10"
                    />
                  )}
                  <Users className="w-3.5 h-3.5" />
                  <span>
                    {language === 'bn' ? 'রোগী প্রোফাইল' : 'Medical Profiles'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveViewTab('partner')}
                  className={cn(
                    'relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-semibold transition-colors cursor-pointer z-10',
                    activeViewTab === 'partner'
                      ? 'text-white'
                      : 'text-[#53645C] hover:text-[#111815]'
                  )}
                >
                  {activeViewTab === 'partner' && (
                    <motion.span
                      layoutId="profiles-partner-switcher-pill"
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="absolute inset-0 rounded-full bg-[#133829] -z-10"
                    />
                  )}
                  <Store className="w-3.5 h-3.5" />
                  <span>
                    {language === 'bn'
                      ? 'ফার্মেসি পার্টনার'
                      : 'Pharmacy Partner'}
                  </span>
                </button>
              </div>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {activeViewTab === 'partner' ? (
                <motion.div
                  key="pharmacy-partner-view"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                >
                  <PharmacyPartnerMode
                    language={language}
                    onClosePartnerMode={() => setActiveViewTab('patient')}
                  />
                </motion.div>
              ) : (
                /* Horizontal Tablet & Desktop Split Layout: 7 cols Profiles & Editor / 5 cols Saved Case Sheets & Recent Checks */
                <motion.div
                  key="family-profiles-view"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-6 md:space-y-0 md:grid md:grid-cols-12 md:gap-6 lg:gap-8 md:items-start"
                >
                  {/* Left Column (7 cols): Profile Cards Grid + Add Member Button + Comprehensive Clinical Editor */}
                  <div className="md:col-span-7 space-y-4 relative">
                    {profiles.length === 0 && !editingProfile && (
                      <div className="relative z-10 glass-card p-6 text-center space-y-2.5">
                        <p className="text-[16px] font-bold text-[#111815]">
                          {language === 'bn'
                            ? 'এখনও কোনো প্রোফাইল যোগ করা হয়নি'
                            : 'No profiles added yet'}
                        </p>
                        <p className="text-[13px] text-[#53645C] max-w-md mx-auto">
                          {language === 'bn'
                            ? 'বয়স, রক্তের গ্রুপ, দীর্ঘমেয়াদী রোগ, অ্যালার্জি ও নিয়মিত ঔষধের তথ্য যোগ করুন।'
                            : 'Add age, blood group, health conditions, allergies, and regular medicines.'}
                        </p>
                      </div>
                    )}

                    {profiles.length > 0 && (
                      <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {profiles.map((profile) => {
                          const isSelected = profile.id === activeProfileId;
                          const initial =
                            profile.name.trim().charAt(0).toUpperCase() || 'P';
                          const genderLabel =
                            profile.gender === 'Female'
                              ? language === 'bn'
                                ? 'নারী'
                                : 'Female'
                              : profile.gender === 'Male'
                                ? language === 'bn'
                                  ? 'পুরুষ'
                                  : 'Male'
                                : language === 'bn'
                                  ? 'অন্যান্য'
                                  : 'Other';

                          const tags = [
                            ...profile.chronicConditions.map((c) => ({
                              label: translateClinicalTag(c, language),
                              type: 'condition' as const,
                            })),
                            ...profile.allergies.map((a) => ({
                              label:
                                language === 'bn'
                                  ? `${translateClinicalTag(a, language)} অ্যালার্জি`
                                  : `${translateClinicalTag(a, language)} allergy`,
                              type: 'allergy' as const,
                            })),
                          ];

                          const regMeds = profile.regularMedications || [];
                          const surgeries =
                            profile.backgroundVault?.pastSurgicalHistory || [];

                          return (
                            <div
                              key={profile.id}
                              onClick={() => setActiveProfileId(profile.id)}
                              className={cn(
                                'glass-card card-hover-slick p-5 cursor-pointer space-y-3.5 flex flex-col justify-between',
                                isSelected && 'glass-card-selected'
                              )}
                            >
                              <div className="relative z-10 space-y-3">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-center gap-3">
                                    <div
                                      className={cn(
                                        'w-12 h-12 rounded-full flex items-center justify-center text-[16px] font-bold shrink-0 transition-colors duration-150',
                                        isSelected
                                          ? 'bg-[#133829] text-white'
                                          : 'bg-[#EAF0EC] text-[#133829]'
                                      )}
                                    >
                                      {initial}
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <h2 className="text-[17px] font-bold text-[#111815] leading-snug">
                                          {sanitizeClinicalText(
                                            profile.name,
                                            50
                                          )}
                                        </h2>
                                        {isSampleLongitudinalProfile(profile) && (
                                          <span className="px-2 py-0.5 rounded-full bg-[#EAF0EC] border border-[#133829]/15 text-[#53645C] text-[10px] font-semibold">
                                            {language === 'bn'
                                              ? 'নমুনা প্রোফাইল'
                                              : 'Sample Profile'}
                                          </span>
                                        )}
                                        {profile.bloodGroup && (
                                          <span className="px-2 py-0.5 rounded-full bg-[#FDE2E2] text-[#C53030] text-[10px] font-bold tabular-nums">
                                            {profile.bloodGroup}
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[12px] text-[#64706A] tabular-nums">
                                        {profile.age}{' '}
                                        {language === 'bn' ? 'বছর' : 'y'} ·{' '}
                                        {genderLabel}
                                        {profile.weightKg
                                          ? ` · ${profile.weightKg}kg`
                                          : ''}
                                        {profile.backgroundVault?.city
                                          ? ` · ${profile.backgroundVault.city}`
                                          : ''}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setCustomConditionInput('');
                                        setCustomAllergyInput('');
                                        setCustomRegularMedInput('');
                                        setCustomSurgeryInput('');
                                        setEditingProfile(profile);
                                      }}
                                      className="text-[12px] font-semibold text-[#133829] hover:bg-[#EAF0EC] px-2.5 py-1 rounded-full bg-white border border-[#E4EAE6] transition-colors duration-150 cursor-pointer"
                                    >
                                      {language === 'bn' ? 'সম্পাদনা' : 'Edit'}
                                    </button>

                                    {isSelected && (
                                      <div className="w-7 h-7 rounded-full bg-[#133829] text-white flex items-center justify-center">
                                        <Check
                                          className="w-4 h-4"
                                          strokeWidth={2.5}
                                        />
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-wrap gap-1.5">
                                  {tags.map((tag, idx2) => (
                                    <span
                                      key={idx2}
                                      className={cn(
                                        'px-2.5 py-1 rounded-full text-[11px] font-semibold',
                                        tag.type === 'allergy'
                                          ? 'bg-[#FDE2E2] text-[#C53030]'
                                          : 'bg-[#EAF0EC] text-[#133829]'
                                      )}
                                    >
                                      {sanitizeClinicalText(tag.label, 50)}
                                    </span>
                                  ))}
                                  {profile.chronicConditions.length === 0 &&
                                    profile.conditionsConfirmedNone && (
                                      <span className="px-2.5 py-1 rounded-full bg-[#EAF0EC] text-[#133829] text-[11px] font-medium">
                                        {language === 'bn'
                                          ? 'দীর্ঘমেয়াদী রোগ নেই'
                                          : 'No Chronic Conditions'}
                                      </span>
                                    )}
                                  {profile.allergies.length === 0 &&
                                    profile.allergiesConfirmedNone && (
                                      <span className="px-2.5 py-1 rounded-full bg-[#EAF0EC] text-[#133829] text-[11px] font-medium">
                                        {language === 'bn'
                                          ? 'ঔষধে অ্যালার্জি নেই'
                                          : 'No Drug Allergies'}
                                      </span>
                                    )}
                                  {profile.pregnancyOrLactation && (
                                    <span className="px-2.5 py-1 rounded-full bg-[#FBF0D1] text-[#B46914] text-[11px] font-semibold">
                                      {language === 'bn'
                                        ? 'গর্ভাবস্থা / স্তন্যদান'
                                        : 'Pregnant / Nursing'}
                                    </span>
                                  )}
                                </div>

                                {(regMeds.length > 0 ||
                                  surgeries.length > 0 ||
                                  (profile.gender === 'Female' &&
                                    (profile.backgroundVault?.femaleHistory
                                      ?.cycleRegularity ||
                                      profile.backgroundVault?.femaleHistory
                                        ?.lmpDate ||
                                      profile.backgroundVault?.femaleHistory
                                        ?.flowDurationDays))) && (
                                  <div className="text-[11px] text-[#53645C] space-y-0.5">
                                    {regMeds.length > 0 && (
                                      <p>
                                        <strong className="text-[#133829]">
                                          {language === 'bn'
                                            ? 'নিয়মিত ঔষধ: '
                                            : 'Regular Medicines: '}
                                        </strong>
                                        {regMeds.join(', ')}
                                      </p>
                                    )}
                                    {surgeries.length > 0 && (
                                      <p>
                                        <strong className="text-[#133829]">
                                          {language === 'bn'
                                            ? 'অপারেশন: '
                                            : 'Past Surgery: '}
                                        </strong>
                                        {surgeries.join(', ')}
                                      </p>
                                    )}
                                    {profile.gender === 'Female' &&
                                      (profile.backgroundVault?.femaleHistory
                                        ?.cycleRegularity ||
                                        profile.backgroundVault?.femaleHistory
                                          ?.lmpDate ||
                                        profile.backgroundVault?.femaleHistory
                                          ?.flowDurationDays) && (
                                        <p>
                                          <strong className="text-[#133829]">
                                            {language === 'bn'
                                              ? 'মাসিকের ইতিহাস: '
                                              : 'Menstrual History: '}
                                          </strong>
                                          {[
                                            profile.backgroundVault
                                              ?.femaleHistory?.cycleRegularity,
                                            profile.backgroundVault
                                              ?.femaleHistory?.lmpDate
                                              ? `LMP: ${profile.backgroundVault.femaleHistory.lmpDate}`
                                              : '',
                                            profile.backgroundVault
                                              ?.femaleHistory?.flowDurationDays,
                                          ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                        </p>
                                      )}
                                  </div>
                                )}

                                {profile.healthNotes &&
                                  profile.healthNotes.trim() && (
                                    <div className="flex items-start gap-2 rounded-xl bg-white/65 border border-white/60 px-3 py-2 text-[12px] text-[#53645C] leading-snug">
                                      <FileText className="w-3.5 h-3.5 text-[#133829] shrink-0 mt-0.5" />
                                      <span className="line-clamp-2">
                                        {sanitizeClinicalText(
                                          profile.healthNotes,
                                          140
                                        )}
                                      </span>
                                    </div>
                                  )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Dashed Add Member Button + Subtle Sample Profile Loader */}
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <button
                        type="button"
                        onClick={handleCreateNew}
                        className="card-hover-slick flex-1 py-4 px-4 rounded-2xl border border-dashed border-[#133829]/35 bg-white hover:bg-[#EAF0EC]/40 flex items-center justify-center gap-2 text-[14px] font-semibold text-[#133829] cursor-pointer"
                      >
                        <Plus className="w-4 h-4 text-[#133829]" />
                        <span>
                          {language === 'bn'
                            ? 'নতুন প্রোফাইল যোগ করুন'
                            : 'Add Profile'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const sample = createSampleLongitudinalProfile();
                          upsertProfile(sample);
                          setActiveProfileId(sample.id);
                          setEditingProfile(null);
                        }}
                        className="py-3.5 px-4 rounded-2xl border border-[#E4EAE6] bg-white hover:bg-[#EAF0EC]/60 transition-colors flex items-center justify-center gap-2 text-[13px] font-semibold text-[#53645C] hover:text-[#133829] cursor-pointer shrink-0"
                      >
                        <Users className="w-4 h-4 text-[#133829]" />
                        <span>
                          {language === 'bn'
                            ? 'নমুনা প্রোফাইল লোড করুন (ডেমো)'
                            : 'Load Sample Profile (Demo)'}
                        </span>
                      </button>
                    </div>

                    {/* Profile Form */}
                    <AnimatePresence>
                      {editingProfile && (
                        <motion.form
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.18 }}
                          onSubmit={handleSaveProfile}
                          className="bg-white rounded-3xl p-5 sm:p-6 border-2 border-[#133829] space-y-5 shadow-md"
                        >
                          <div className="flex items-center justify-between gap-3">
                            {editingProfile.name.trim() ? (
                              <h3 className="text-[18px] font-bold text-[#111815]">
                                {editingProfile.name}
                              </h3>
                            ) : (
                              <span />
                            )}
                            <button
                              type="button"
                              onClick={() => setEditingProfile(null)}
                              aria-label="Close form"
                              className="w-8 h-8 rounded-full bg-[#F4F6F4] hover:bg-[#EAF0EC] transition-colors duration-150 flex items-center justify-center text-[#53645C] cursor-pointer shrink-0 ml-auto"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Identity, Relation & Vitals (No numbered sub-heading) */}
                          <div className="space-y-3.5">

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div className="sm:col-span-2">
                                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1">
                                  {language === 'bn'
                                    ? 'রোগীর পূর্ণ নাম *'
                                    : 'Patient Full Name *'}
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={editingProfile.name}
                                  onChange={(e) =>
                                    setEditingProfile({
                                      ...editingProfile,
                                      name: e.target.value,
                                    })
                                  }
                                  placeholder={
                                    language === 'bn'
                                      ? 'যেমন: আয়েশা সিদ্দিকা'
                                      : 'e.g. Ayesha Siddiqua'
                                  }
                                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[14px] text-[#111815] focus:outline-none focus:border-[#133829]"
                                />
                              </div>

                              <div>
                                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1">
                                  {language === 'bn'
                                    ? 'বয়স (বছর) *'
                                    : 'Age (Years) *'}
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={120}
                                  required
                                  value={
                                    editingProfile.age > 0
                                      ? editingProfile.age
                                      : ''
                                  }
                                  placeholder={
                                    language === 'bn' ? 'যেমন: ৩০' : 'e.g. 30'
                                  }
                                  onChange={(e) =>
                                    setEditingProfile({
                                      ...editingProfile,
                                      age: Number(e.target.value) || 0,
                                    })
                                  }
                                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[14px] text-[#111815] tabular-nums focus:outline-none focus:border-[#133829]"
                                />
                              </div>
                            </div>

                            {/* Relation Chips */}
                            <div>
                              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1.5">
                                {language === 'bn' ? 'সম্পর্ক' : 'Relation'}
                              </label>
                              <div className="flex flex-wrap gap-1.5">
                                {RELATION_OPTIONS.map((rel) => {
                                  const active =
                                    editingProfile.relation === rel.value;
                                  return (
                                    <button
                                      key={rel.value}
                                      type="button"
                                      onClick={() =>
                                        setEditingProfile({
                                          ...editingProfile,
                                          relation: rel.value,
                                        })
                                      }
                                      className={cn(
                                        'px-3 py-1.5 rounded-xl text-[12px] font-semibold border transition-colors cursor-pointer',
                                        active
                                          ? 'bg-[#133829] text-white border-[#133829]'
                                          : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6] hover:text-[#111815]'
                                      )}
                                    >
                                      {language === 'bn'
                                        ? rel.labelBn
                                        : rel.labelEn}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Biological Sex */}
                            <div>
                              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1.5">
                                {language === 'bn'
                                  ? 'জৈবিক লিঙ্গ (Biological Sex)'
                                  : 'Biological Sex'}
                              </label>
                              <div className="grid grid-cols-3 gap-2">
                                {(['Female', 'Male', 'Other'] as const).map(
                                  (g) => (
                                    <button
                                      key={g}
                                      type="button"
                                      onClick={() =>
                                        setEditingProfile({
                                          ...editingProfile,
                                          gender: g,
                                          sex: g,
                                          pregnancyOrLactation:
                                            g === 'Female'
                                              ? editingProfile.pregnancyOrLactation
                                              : false,
                                          isPregnantOrBreastfeeding:
                                            g === 'Female'
                                              ? editingProfile.isPregnantOrBreastfeeding
                                              : false,
                                        })
                                      }
                                      className={cn(
                                        'py-2.5 rounded-xl text-[13px] font-semibold border transition-colors duration-150 cursor-pointer',
                                        editingProfile.gender === g
                                          ? 'bg-[#133829] text-white border-[#133829]'
                                          : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6]'
                                      )}
                                    >
                                      {g === 'Female'
                                        ? language === 'bn'
                                          ? 'নারী (Female)'
                                          : 'Female'
                                        : g === 'Male'
                                          ? language === 'bn'
                                            ? 'পুরুষ (Male)'
                                            : 'Male'
                                          : language === 'bn'
                                            ? 'অন্যান্য'
                                            : 'Other'}
                                    </button>
                                  )
                                )}
                              </div>
                            </div>

                            {/* Blood Group + Weight (kg) + Height (cm) */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                              <div className="sm:col-span-7">
                                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] flex items-center gap-1 mb-1.5">
                                  <Droplets className="w-3.5 h-3.5 text-[#C53030]" />
                                  <span>
                                    {language === 'bn'
                                      ? 'রক্তের গ্রুপ (Blood Group)'
                                      : 'Blood Group'}
                                  </span>
                                </label>
                                <div className="grid grid-cols-4 gap-1.5">
                                  {BLOOD_GROUP_OPTIONS.map((bg) => {
                                    const active =
                                      editingProfile.bloodGroup === bg;
                                    return (
                                      <button
                                        key={bg}
                                        type="button"
                                        onClick={() =>
                                          setEditingProfile({
                                            ...editingProfile,
                                            bloodGroup: active ? '' : bg,
                                          })
                                        }
                                        className={cn(
                                          'py-1.5 rounded-xl text-[12px] font-bold border tabular-nums transition-colors cursor-pointer',
                                          active
                                            ? 'bg-[#C53030] text-white border-[#C53030]'
                                            : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6] hover:border-[#C53030]/40'
                                        )}
                                      >
                                        {bg}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="sm:col-span-5 grid grid-cols-2 gap-2">
                                <div>
                                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1.5">
                                    {language === 'bn'
                                      ? 'ওজন (কেজি)'
                                      : 'Weight (kg)'}
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    max={250}
                                    value={editingProfile.weightKg ?? ''}
                                    onChange={(e) =>
                                      setEditingProfile({
                                        ...editingProfile,
                                        weightKg: e.target.value
                                          ? Number(e.target.value)
                                          : undefined,
                                      })
                                    }
                                    placeholder="e.g. 62"
                                    className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815] tabular-nums focus:outline-none focus:border-[#133829]"
                                  />
                                </div>
                                <div>
                                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1.5">
                                    {language === 'bn'
                                      ? 'উচ্চতা (সে.মি.)'
                                      : 'Height (cm)'}
                                  </label>
                                  <input
                                    type="number"
                                    min={30}
                                    max={240}
                                    value={editingProfile.heightCm ?? ''}
                                    onChange={(e) =>
                                      setEditingProfile({
                                        ...editingProfile,
                                        heightCm: e.target.value
                                          ? Number(e.target.value)
                                          : undefined,
                                      })
                                    }
                                    placeholder="e.g. 164"
                                    className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815] tabular-nums focus:outline-none focus:border-[#133829]"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* SECTION 2: Custom Designed Division Selection + GPS Auto-Detect */}
                          <div className="space-y-3 border-t border-[#E4EAE6] pt-4">
                            <DivisionSelector
                              value={normalizeDoctorBangladeshCitySlug(
                                editingProfile.preferredCitySlug ||
                                  editingProfile.preferredDivision ||
                                  editingProfile.backgroundVault?.city ||
                                  'rajshahi'
                              )}
                              onChange={(slug) => {
                                const meta = getCityHubMetadata(slug);
                                setEditingProfile({
                                  ...editingProfile,
                                  preferredDivision: meta.division,
                                  preferredCitySlug: slug,
                                  backgroundVault: {
                                    ...(editingProfile.backgroundVault ||
                                      createDefaultBackgroundVault()),
                                    city: meta.labelEn,
                                  },
                                });
                              }}
                              language={language}
                              variant="inline-grid"
                            />
                          </div>

                          {/* Chronic Conditions */}
                          <div className="space-y-2.5 border-t border-[#E4EAE6] pt-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                                {language === 'bn'
                                  ? 'দীর্ঘমেয়াদী রোগ'
                                  : 'Chronic Conditions'}
                              </span>

                              <button
                                type="button"
                                onClick={() =>
                                  setEditingProfile({
                                    ...editingProfile,
                                    chronicConditions: [],
                                    conditions: [],
                                    conditionsConfirmedNone:
                                      !editingProfile.conditionsConfirmedNone,
                                  })
                                }
                                className={cn(
                                  'px-3 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer inline-flex items-center gap-1',
                                  editingProfile.conditionsConfirmedNone &&
                                    editingProfile.chronicConditions.length ===
                                      0
                                    ? 'bg-[#157F4B] text-white border-[#157F4B]'
                                    : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6] hover:border-[#133829]'
                                )}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>
                                  {language === 'bn'
                                    ? 'দীর্ঘমেয়াদী রোগ নেই'
                                    : 'No Chronic Conditions'}
                                </span>
                              </button>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {CONDITION_PRESETS.map((c) => {
                                const active =
                                  editingProfile.chronicConditions.includes(
                                    c.value
                                  );
                                return (
                                  <button
                                    key={c.value}
                                    type="button"
                                    onClick={() => toggleCondition(c.value)}
                                    className={cn(
                                      'px-3 py-1.5 rounded-full text-[12px] font-medium border transition-colors duration-150 cursor-pointer',
                                      active
                                        ? 'bg-[#133829] text-white border-[#133829]'
                                        : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6]'
                                    )}
                                  >
                                    {language === 'bn' ? c.labelBn : c.labelEn}
                                  </button>
                                );
                              })}
                              {editingProfile.chronicConditions
                                .filter(
                                  (val) =>
                                    !CONDITION_PRESETS.some(
                                      (p) => p.value === val
                                    )
                                )
                                .map((customVal) => (
                                  <button
                                    key={customVal}
                                    type="button"
                                    onClick={() => toggleCondition(customVal)}
                                    className="px-3 py-1.5 rounded-full text-[12px] font-medium border bg-[#133829] text-white border-[#133829] cursor-pointer"
                                  >
                                    {customVal} ×
                                  </button>
                                ))}
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={customConditionInput}
                                onChange={(e) =>
                                  setCustomConditionInput(e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddCustomCondition();
                                  }
                                }}
                                placeholder={
                                  language === 'bn'
                                    ? 'অন্যান্য দীর্ঘমেয়াদী রোগ যোগ করুন (যেমন: থাইরয়েড)...'
                                    : 'Add other condition (e.g. Hypothyroidism)...'
                                }
                                className="flex-1 px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] text-[#111815] focus:outline-none focus:border-[#133829]"
                              />
                              <button
                                type="button"
                                onClick={handleAddCustomCondition}
                                className="px-3 py-2 rounded-xl bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold hover:bg-[#dce6e0] cursor-pointer"
                              >
                                + {language === 'bn' ? 'যোগ' : 'Add'}
                              </button>
                            </div>
                          </div>

                          {/* Drug Allergies */}
                          <div className="space-y-2.5 border-t border-[#E4EAE6] pt-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                                {language === 'bn'
                                  ? 'ঔষধে অ্যালার্জি'
                                  : 'Drug Allergies'}
                              </span>

                              <button
                                type="button"
                                onClick={() =>
                                  setEditingProfile({
                                    ...editingProfile,
                                    allergies: [],
                                    allergiesConfirmedNone:
                                      !editingProfile.allergiesConfirmedNone,
                                  })
                                }
                                className={cn(
                                  'px-3 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer inline-flex items-center gap-1',
                                  editingProfile.allergiesConfirmedNone &&
                                    editingProfile.allergies.length === 0
                                    ? 'bg-[#157F4B] text-white border-[#157F4B]'
                                    : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6] hover:border-[#133829]'
                                )}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>
                                  {language === 'bn'
                                    ? 'ঔষধে অ্যালার্জি নেই'
                                    : 'No Drug Allergies'}
                                </span>
                              </button>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {ALLERGY_PRESETS.map((a) => {
                                const active =
                                  editingProfile.allergies.includes(a.value);
                                return (
                                  <button
                                    key={a.value}
                                    type="button"
                                    onClick={() => toggleAllergy(a.value)}
                                    className={cn(
                                      'px-3 py-1.5 rounded-full text-[12px] font-medium border transition-colors duration-150 cursor-pointer',
                                      active
                                        ? 'bg-[#C53030] text-white border-[#C53030]'
                                        : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6]'
                                    )}
                                  >
                                    {language === 'bn' ? a.labelBn : a.labelEn}
                                  </button>
                                );
                              })}
                              {editingProfile.allergies
                                .filter(
                                  (val) =>
                                    !ALLERGY_PRESETS.some(
                                      (p) => p.value === val
                                    )
                                )
                                .map((customVal) => (
                                  <button
                                    key={customVal}
                                    type="button"
                                    onClick={() => toggleAllergy(customVal)}
                                    className="px-3 py-1.5 rounded-full text-[12px] font-medium border bg-[#C53030] text-white border-[#C53030] cursor-pointer"
                                  >
                                    {customVal} ×
                                  </button>
                                ))}
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={customAllergyInput}
                                onChange={(e) =>
                                  setCustomAllergyInput(e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddCustomAllergy();
                                  }
                                }}
                                placeholder={
                                  language === 'bn'
                                    ? 'অন্যান্য ঔষধের অ্যালার্জি যোগ করুন...'
                                    : 'Add specific drug allergy...'
                                }
                                className="flex-1 px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] text-[#111815] focus:outline-none focus:border-[#133829]"
                              />
                              <button
                                type="button"
                                onClick={handleAddCustomAllergy}
                                className="px-3 py-2 rounded-xl bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold hover:bg-[#dce6e0] cursor-pointer"
                              >
                                + {language === 'bn' ? 'যোগ' : 'Add'}
                              </button>
                            </div>
                          </div>

                          {/* Regular Medicines */}
                          <div className="space-y-2.5 border-t border-[#E4EAE6] pt-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                                {language === 'bn'
                                  ? 'নিয়মিত ঔষধ'
                                  : 'Regular Medicines'}
                              </span>

                              <button
                                type="button"
                                onClick={() =>
                                  setEditingProfile({
                                    ...editingProfile,
                                    regularMedications: [],
                                    regularMedsConfirmedNone:
                                      !editingProfile.regularMedsConfirmedNone,
                                  })
                                }
                                className={cn(
                                  'px-3 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer inline-flex items-center gap-1',
                                  editingProfile.regularMedsConfirmedNone &&
                                    (editingProfile.regularMedications || [])
                                      .length === 0
                                    ? 'bg-[#157F4B] text-white border-[#157F4B]'
                                    : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6] hover:border-[#133829]'
                                )}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>
                                  {language === 'bn'
                                    ? 'নিয়মিত ঔষধ নেই'
                                    : 'No Regular Medicines'}
                                </span>
                              </button>
                            </div>

                            {/* Quick-Tap Common BD Chronic Meds */}
                            <div className="flex flex-wrap gap-1.5">
                              {REGULAR_MED_PRESETS.map((medName) => {
                                const active = (
                                  editingProfile.regularMedications || []
                                ).includes(medName);
                                return (
                                  <button
                                    key={medName}
                                    type="button"
                                    onClick={() => {
                                      if (active) {
                                        setEditingProfile({
                                          ...editingProfile,
                                          regularMedications: (
                                            editingProfile.regularMedications ||
                                            []
                                          ).filter((m) => m !== medName),
                                        });
                                      } else {
                                        handleAddRegularMed(medName);
                                      }
                                    }}
                                    className={cn(
                                      'px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer',
                                      active
                                        ? 'bg-[#133829] text-white border-[#133829]'
                                        : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6] hover:text-[#111815]'
                                    )}
                                  >
                                    {active ? `${medName} ✓` : `+ ${medName}`}
                                  </button>
                                );
                              })}
                            </div>

                            {(editingProfile.regularMedications || []).filter(
                              (m) => !REGULAR_MED_PRESETS.includes(m)
                            ).length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {(editingProfile.regularMedications || [])
                                  .filter(
                                    (m) => !REGULAR_MED_PRESETS.includes(m)
                                  )
                                  .map((med) => (
                                    <button
                                      key={med}
                                      type="button"
                                      onClick={() =>
                                        setEditingProfile({
                                          ...editingProfile,
                                          regularMedications: (
                                            editingProfile.regularMedications ||
                                            []
                                          ).filter((m) => m !== med),
                                        })
                                      }
                                      className="px-3 py-1 rounded-full bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold border border-[#133829]/20 cursor-pointer"
                                    >
                                      <Pill className="w-3 h-3 inline mr-1" />
                                      {med} ×
                                    </button>
                                  ))}
                              </div>
                            )}

                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={customRegularMedInput}
                                onChange={(e) =>
                                  setCustomRegularMedInput(e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddRegularMed();
                                  }
                                }}
                                placeholder={
                                  language === 'bn'
                                    ? 'অন্যান্য নিয়মিত ঔষধের নাম ও পাওয়ার লিখুন...'
                                    : 'Type ongoing medicine & strength (e.g. Losart 50)...'
                                }
                                className="flex-1 px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] text-[#111815] focus:outline-none focus:border-[#133829]"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddRegularMed()}
                                className="px-3 py-2 rounded-xl bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold hover:bg-[#dce6e0] cursor-pointer"
                              >
                                + {language === 'bn' ? 'যোগ' : 'Add'}
                              </button>
                            </div>
                          </div>

                          {/* Recent Test Reports */}
                          <div className="space-y-1.5 border-t border-[#E4EAE6] pt-4">
                            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block">
                              {language === 'bn'
                                ? 'সাম্প্রতিক পরীক্ষার রিপোর্ট'
                                : 'Recent Test Reports'}
                            </label>
                            <textarea
                              rows={2}
                              value={
                                editingProfile.baselineLabNotes ??
                                editingProfile.healthNotes ??
                                ''
                              }
                              onChange={(e) =>
                                setEditingProfile({
                                  ...editingProfile,
                                  healthNotes: e.target.value,
                                  baselineLabNotes: e.target.value,
                                })
                              }
                              placeholder={
                                language === 'bn'
                                  ? 'যেমন: Serum Creatinine 1.4 mg/dL, Mild Fatty Liver on USG...'
                                  : 'e.g. Serum Creatinine 1.4 mg/dL, Mild Fatty Liver on USG...'
                              }
                              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815] placeholder:text-[#7B8982] focus:outline-none focus:border-[#133829] resize-none leading-relaxed"
                            />
                          </div>

                          {/* Surgical, Social, Family & Women's Health Details (No numbered sub-heading) */}
                          <div className="space-y-4 border-t border-[#E4EAE6] pt-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1">
                                  {language === 'bn' ? 'পেশা' : 'Occupation'}
                                </label>
                                <input
                                  type="text"
                                  value={
                                    editingProfile.backgroundVault
                                      ?.occupation || ''
                                  }
                                  onChange={(e) =>
                                    setEditingProfile({
                                      ...editingProfile,
                                      backgroundVault: {
                                        ...(editingProfile.backgroundVault ||
                                          createDefaultBackgroundVault()),
                                        occupation: e.target.value,
                                      },
                                    })
                                  }
                                  placeholder="e.g. Teacher / Homemaker / Engineer"
                                  className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] text-[#111815]"
                                />
                              </div>

                              <div>
                                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1">
                                  {language === 'bn'
                                    ? 'এলাকা / বাসা'
                                    : 'Area / Street Address'}
                                </label>
                                <input
                                  type="text"
                                  value={
                                    editingProfile.backgroundVault?.address ||
                                    ''
                                  }
                                  onChange={(e) =>
                                    setEditingProfile({
                                      ...editingProfile,
                                      backgroundVault: {
                                        ...(editingProfile.backgroundVault ||
                                          createDefaultBackgroundVault()),
                                        address: e.target.value,
                                      },
                                    })
                                  }
                                  placeholder="e.g. Laxmipur, Rajshahi"
                                  className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] text-[#111815]"
                                />
                              </div>
                            </div>

                            {/* Marital Status Buttons */}
                            <div>
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1.5">
                                {language === 'bn'
                                  ? 'বৈবাহিক অবস্থা'
                                  : 'Marital Status'}
                              </span>
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                {(
                                  [
                                    'Married',
                                    'Unmarried',
                                    'Widowed',
                                    'Divorced',
                                  ] as const
                                ).map((ms) => {
                                  const active =
                                    editingProfile.backgroundVault
                                      ?.maritalStatus === ms;
                                  return (
                                    <button
                                      key={ms}
                                      type="button"
                                      onClick={() =>
                                        setEditingProfile({
                                          ...editingProfile,
                                          backgroundVault: {
                                            ...(editingProfile.backgroundVault ||
                                              createDefaultBackgroundVault()),
                                            maritalStatus: active ? '' : ms,
                                          },
                                        })
                                      }
                                      className={cn(
                                        'py-1.5 px-2.5 rounded-xl text-[12px] font-semibold border cursor-pointer transition-colors',
                                        active
                                          ? 'bg-[#133829] text-white border-[#133829]'
                                          : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6]'
                                      )}
                                    >
                                      {ms}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Past Surgery */}
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                                  {language === 'bn'
                                    ? 'পূর্বে অপারেশন'
                                    : 'Past Surgery'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingProfile({
                                      ...editingProfile,
                                      surgeriesConfirmedNone:
                                        !editingProfile.surgeriesConfirmedNone,
                                      backgroundVault: {
                                        ...(editingProfile.backgroundVault ||
                                          createDefaultBackgroundVault()),
                                        pastSurgicalHistory: [],
                                      },
                                    })
                                  }
                                  className={cn(
                                    'px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer inline-flex items-center gap-1',
                                    editingProfile.surgeriesConfirmedNone &&
                                      (
                                        editingProfile.backgroundVault
                                          ?.pastSurgicalHistory || []
                                      ).length === 0
                                      ? 'bg-[#157F4B] text-white border-[#157F4B]'
                                      : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6]'
                                  )}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>
                                    {language === 'bn'
                                      ? 'পূর্বে অপারেশন হয়নি'
                                      : 'No Past Surgery'}
                                  </span>
                                </button>
                              </div>

                                  <div className="flex flex-wrap gap-1.5">
                                    {SURGERY_PRESETS.map((surg) => {
                                      const active = (
                                        editingProfile.backgroundVault
                                          ?.pastSurgicalHistory || []
                                      ).includes(surg);
                                      return (
                                        <button
                                          key={surg}
                                          type="button"
                                          onClick={() =>
                                            toggleVaultArrayItem(
                                              'pastSurgicalHistory',
                                              surg
                                            )
                                          }
                                          className={cn(
                                            'px-3 py-1 rounded-full text-[11px] font-medium border cursor-pointer',
                                            active
                                              ? 'bg-[#133829] text-white border-[#133829]'
                                              : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6]'
                                          )}
                                        >
                                          {surg}
                                        </button>
                                      );
                                    })}
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <input
                                      type="text"
                                      value={customSurgeryInput}
                                      onChange={(e) =>
                                        setCustomSurgeryInput(e.target.value)
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          handleAddCustomSurgery();
                                        }
                                      }}
                                      placeholder={
                                        language === 'bn'
                                          ? 'অন্যান্য অপারেশন থাকলে লিখুন...'
                                          : 'Add other surgery...'
                                      }
                                      className="flex-1 px-3 py-1.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] text-[#111815]"
                                    />
                                    <button
                                      type="button"
                                      onClick={handleAddCustomSurgery}
                                      className="px-3 py-1.5 rounded-xl bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold cursor-pointer"
                                    >
                                      + {language === 'bn' ? 'যোগ' : 'Add'}
                                    </button>
                                  </div>
                                </div>

                                {/* Family History & Personal Habits */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div>
                                    <span className="text-[10px] font-semibold uppercase text-[#64706A] block mb-1">
                                      {language === 'bn'
                                        ? 'পারিবারিক রোগের ইতিহাস (Family History)'
                                        : 'Family Medical History'}
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                      {FAMILY_HX_PRESETS.map((fh) => {
                                        const active = (
                                          editingProfile.backgroundVault
                                            ?.familyHistory || []
                                        ).includes(fh);
                                        return (
                                          <button
                                            key={fh}
                                            type="button"
                                            onClick={() =>
                                              toggleVaultArrayItem(
                                                'familyHistory',
                                                fh
                                              )
                                            }
                                            className={cn(
                                              'px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer',
                                              active
                                                ? 'bg-[#133829] text-white border-[#133829]'
                                                : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6]'
                                            )}
                                          >
                                            {fh}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  <div>
                                    <span className="text-[10px] font-semibold uppercase text-[#64706A] block mb-1">
                                      {language === 'bn'
                                        ? 'ব্যক্তিগত অভ্যাস (Personal Habits)'
                                        : 'Personal Habits'}
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                      {HABIT_PRESETS.map((hab) => {
                                        const active = (
                                          editingProfile.backgroundVault
                                            ?.personalHabits || []
                                        ).includes(hab);
                                        return (
                                          <button
                                            key={hab}
                                            type="button"
                                            onClick={() =>
                                              toggleVaultArrayItem(
                                                'personalHabits',
                                                hab
                                              )
                                            }
                                            className={cn(
                                              'px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer',
                                              active
                                                ? 'bg-[#133829] text-white border-[#133829]'
                                                : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6]'
                                            )}
                                          >
                                            {hab}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                </div>

                                {/* History of Menstruation & Women's Health (Only when Female) */}
                                {editingProfile.gender === 'Female' && (
                                  <div className="rounded-2xl bg-[#F4F6F4] p-4 border border-[#E4EAE6] space-y-3">
                                    <span className="text-[12px] font-bold text-[#133829] block">
                                      {language === 'bn'
                                        ? 'মাসিক ও প্রসূতি ইতিহাস (History of Menstruation)'
                                        : 'History of Menstruation & Obstetric History'}
                                    </span>

                                    {editingProfile.age >= 12 &&
                                      editingProfile.age <= 55 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEditingProfile({
                                              ...editingProfile,
                                              pregnancyOrLactation:
                                                !editingProfile.pregnancyOrLactation,
                                              isPregnantOrBreastfeeding:
                                                !editingProfile.pregnancyOrLactation,
                                            })
                                          }
                                          className={cn(
                                            'w-full flex items-center justify-between px-3.5 py-2 rounded-xl border text-[12px] font-semibold transition-colors cursor-pointer',
                                            editingProfile.pregnancyOrLactation
                                              ? 'bg-[#FBF0D1] border-[#B46914] text-[#111815]'
                                              : 'bg-white border-[#E4EAE6] text-[#53645C]'
                                          )}
                                        >
                                          <span>
                                            {language === 'bn'
                                              ? 'বর্তমানে গর্ভবতী বা স্তন্যদানকারী মা?'
                                              : 'Currently pregnant or breastfeeding?'}
                                          </span>
                                          <span
                                            className={cn(
                                              'px-2.5 py-0.5 rounded-full text-[11px] font-bold',
                                              editingProfile.pregnancyOrLactation
                                                ? 'bg-[#B46914] text-white'
                                                : 'bg-[#F4F6F4] text-[#64706A]'
                                            )}
                                          >
                                            {editingProfile.pregnancyOrLactation
                                              ? language === 'bn'
                                                ? 'হ্যাঁ (Yes)'
                                                : 'Yes'
                                              : language === 'bn'
                                                ? 'না (No)'
                                                : 'No'}
                                          </span>
                                        </button>
                                      )}

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                      <div>
                                        <span className="text-[11px] font-semibold text-[#53645C] block mb-1">
                                          {language === 'bn'
                                            ? 'মাসিক চক্র (Menstrual Cycle)'
                                            : 'Menstrual Cycle'}
                                        </span>
                                        <div className="flex flex-wrap gap-1.5">
                                          {(
                                            [
                                              'Regular',
                                              'Irregular',
                                              'Menopause',
                                            ] as const
                                          ).map((cyc) => {
                                            const active =
                                              editingProfile.backgroundVault
                                                ?.femaleHistory
                                                ?.cycleRegularity === cyc;
                                            return (
                                              <button
                                                key={cyc}
                                                type="button"
                                                onClick={() => {
                                                  const vault =
                                                    editingProfile.backgroundVault ||
                                                    createDefaultBackgroundVault();
                                                  setEditingProfile({
                                                    ...editingProfile,
                                                    backgroundVault: {
                                                      ...vault,
                                                      femaleHistory: {
                                                        ...vault.femaleHistory,
                                                        cycleRegularity: active
                                                          ? ''
                                                          : cyc,
                                                      },
                                                    },
                                                  });
                                                }}
                                                className={cn(
                                                  'px-3 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer',
                                                  active
                                                    ? 'bg-[#133829] text-white border-[#133829]'
                                                    : 'bg-white text-[#53645C] border-[#E4EAE6]'
                                                )}
                                              >
                                                {cyc}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>

                                      <div>
                                        <label className="text-[11px] font-semibold text-[#53645C] block mb-1">
                                          {language === 'bn'
                                            ? 'সর্বশেষ মাসিক (Last Menstrual Period)'
                                            : 'Last Menstrual Period (LMP)'}
                                        </label>
                                        <input
                                          type="text"
                                          value={
                                            editingProfile.backgroundVault
                                              ?.femaleHistory?.lmpDate || ''
                                          }
                                          onChange={(e) => {
                                            const vault =
                                              editingProfile.backgroundVault ||
                                              createDefaultBackgroundVault();
                                            setEditingProfile({
                                              ...editingProfile,
                                              backgroundVault: {
                                                ...vault,
                                                femaleHistory: {
                                                  ...vault.femaleHistory,
                                                  lmpDate: e.target.value,
                                                },
                                              },
                                            });
                                          }}
                                          placeholder="e.g. 2 weeks ago / Delayed"
                                          className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#E4EAE6] text-[12px] text-[#111815]"
                                        />
                                      </div>
                                    </div>

                                    {/* Flow Duration & Pattern */}
                                    <div className="space-y-1.5">
                                      <span className="text-[11px] font-semibold text-[#53645C] block">
                                        {language === 'bn'
                                          ? 'মাসিকের স্থায়িত্ব ও প্রবাহ (Flow Duration & Pattern)'
                                          : 'Flow Duration & Pattern'}
                                      </span>
                                      <div className="flex flex-wrap gap-1.5">
                                        {(
                                          [
                                            '3–5 days (Normal)',
                                            'Heavy flow (> 7 days)',
                                            'Light / Scanty flow',
                                            'Painful periods (Cramping)',
                                          ] as const
                                        ).map((flowOpt) => {
                                          const currentFlow =
                                            editingProfile.backgroundVault
                                              ?.femaleHistory
                                              ?.flowDurationDays || '';
                                          const active =
                                            currentFlow === flowOpt;
                                          return (
                                            <button
                                              key={flowOpt}
                                              type="button"
                                              onClick={() => {
                                                const vault =
                                                  editingProfile.backgroundVault ||
                                                  createDefaultBackgroundVault();
                                                setEditingProfile({
                                                  ...editingProfile,
                                                  backgroundVault: {
                                                    ...vault,
                                                    femaleHistory: {
                                                      ...vault.femaleHistory,
                                                      flowDurationDays: active
                                                        ? ''
                                                        : flowOpt,
                                                    },
                                                  },
                                                });
                                              }}
                                              className={cn(
                                                'px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer',
                                                active
                                                  ? 'bg-[#133829] text-white border-[#133829]'
                                                  : 'bg-white text-[#53645C] border-[#E4EAE6]'
                                              )}
                                            >
                                              {flowOpt}
                                            </button>
                                          );
                                        })}
                                      </div>
                                      <input
                                        type="text"
                                        value={
                                          editingProfile.backgroundVault
                                            ?.femaleHistory?.flowDurationDays ||
                                          ''
                                        }
                                        onChange={(e) => {
                                          const vault =
                                            editingProfile.backgroundVault ||
                                            createDefaultBackgroundVault();
                                          setEditingProfile({
                                            ...editingProfile,
                                            backgroundVault: {
                                              ...vault,
                                              femaleHistory: {
                                                ...vault.femaleHistory,
                                                flowDurationDays: e.target.value,
                                              },
                                            },
                                          });
                                        }}
                                        placeholder={
                                          language === 'bn'
                                            ? 'যেমন: ৪-৫ দিন, স্বাভাবিক প্রবাহ...'
                                            : 'Or type custom flow duration & notes...'
                                        }
                                        className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#E4EAE6] text-[12px] text-[#111815]"
                                      />
                                    </div>

                                    {/* Optional Menarche & Last Child Age */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                      <div>
                                        <label className="text-[11px] font-semibold text-[#53645C] block mb-1">
                                          {language === 'bn'
                                            ? 'প্রথম মাসিকের বয়স (ঐচ্ছিক)'
                                            : 'Age at First Period (Optional)'}
                                        </label>
                                        <input
                                          type="text"
                                          value={
                                            editingProfile.backgroundVault
                                              ?.femaleHistory?.ageOfMenarche ||
                                            ''
                                          }
                                          onChange={(e) => {
                                            const vault =
                                              editingProfile.backgroundVault ||
                                              createDefaultBackgroundVault();
                                            setEditingProfile({
                                              ...editingProfile,
                                              backgroundVault: {
                                                ...vault,
                                                femaleHistory: {
                                                  ...vault.femaleHistory,
                                                  ageOfMenarche: e.target.value,
                                                },
                                              },
                                            });
                                          }}
                                          placeholder="e.g. 13 years"
                                          className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#E4EAE6] text-[12px] text-[#111815]"
                                        />
                                      </div>

                                      <div>
                                        <label className="text-[11px] font-semibold text-[#53645C] block mb-1">
                                          {language === 'bn'
                                            ? 'ছোট সন্তানের বয়স (ঐচ্ছিক)'
                                            : 'Age of Last Child (Optional)'}
                                        </label>
                                        <input
                                          type="text"
                                          value={
                                            editingProfile.backgroundVault
                                              ?.femaleHistory?.ageOfLastChild ||
                                            ''
                                          }
                                          onChange={(e) => {
                                            const vault =
                                              editingProfile.backgroundVault ||
                                              createDefaultBackgroundVault();
                                            setEditingProfile({
                                              ...editingProfile,
                                              backgroundVault: {
                                                ...vault,
                                                femaleHistory: {
                                                  ...vault.femaleHistory,
                                                  ageOfLastChild: e.target.value,
                                                },
                                              },
                                            });
                                          }}
                                          placeholder="e.g. 4 years"
                                          className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#E4EAE6] text-[12px] text-[#111815]"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E4EAE6]">
                            {profiles.some(
                              (p) => p.id === editingProfile.id
                            ) && (
                              <button
                                type="button"
                                onClick={() => {
                                  deleteProfile(editingProfile.id);
                                  setEditingProfile(null);
                                }}
                                className="px-3.5 py-2.5 rounded-xl bg-[#FDE2E2] text-[#C53030] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                                <span>
                                  {language === 'bn' ? 'মুছে ফেলুন' : 'Remove'}
                                </span>
                              </button>
                            )}
                            <button
                              type="submit"
                              className="ml-auto px-6 py-3 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[13px] font-bold cursor-pointer shadow-xs transition-colors"
                            >
                              {language === 'bn'
                                ? 'সংরক্ষণ করুন'
                                : 'Save Profile'}
                            </button>
                          </div>
                        </motion.form>
                      )}
                    </AnimatePresence>
                  </div>

                {/* Right Column (5 cols): Medical Case Sheets + Recent Checks */}
                <div className="md:col-span-5 space-y-5 md:sticky md:top-6">
                  {/* Medical Case Sheets Section */}
                  {caseSheets.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between px-1">
                        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                          {language === 'bn'
                            ? 'কেস শিট'
                            : 'Medical case sheets'}
                        </h2>
                      </div>

                      <div className="space-y-2.5">
                        {caseSheets.slice(0, 5).map((sheet) => {
                          const urg = sheet.triageOutput.urgency;
                          const badgeColor =
                            urg === 'RED'
                              ? '#C53030'
                              : urg === 'GREEN'
                                ? '#157F4B'
                                : '#B46914';
                          const ensuredComplaints =
                            rephraseAndEnsureChiefComplaints({
                              statement: sheet.patientStatement,
                              chiefComplaints: sheet.chiefComplaints,
                              hpi: sheet.hpiStructured,
                              visualFindings: sheet.visualFindings,
                              extractedLabValues: sheet.extractedLabValues,
                            });
                          const symptomList = ensuredComplaints.map((c) =>
                            c.durationAssumed
                              ? c.symptom
                              : `${c.symptom} (${c.duration})`
                          );
                          const rephrasedSummaryText =
                            formatRephrasedSymptomsSummary(
                              ensuredComplaints,
                              language
                            );

                          return (
                            <div
                              key={sheet.id}
                              onClick={() => setSelectedCaseSheetForModal(sheet)}
                              className="card-hover-slick w-full text-left bg-white rounded-2xl p-4 border border-[#E4EAE6] flex items-start justify-between gap-3 cursor-pointer"
                            >
                              <div className="space-y-1.5 min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: badgeColor }}
                                  />
                                  <span className="text-[11px] font-bold text-white bg-[#133829] px-2 py-0.5 rounded-md tabular-nums">
                                    {sheet.shareCode}
                                  </span>
                                  {sheet.memberName &&
                                    sheet.memberName !== 'General Patient' && (
                                      <span className="text-[11px] font-semibold text-[#133829] bg-[#EAF0EC] px-2 py-0.5 rounded-md">
                                        {sheet.memberName}
                                      </span>
                                    )}
                                  <span className="text-[11px] text-[#53645C] tabular-nums">
                                    {formatRelativeTimestamp(sheet.examinedAt)}
                                  </span>
                                </div>

                                <p className="text-[13px] font-bold text-[#111815] leading-snug break-words">
                                  <span className="text-[#133829]">
                                    {language === 'bn'
                                      ? 'সমস্যা ও লক্ষণ: '
                                      : 'Problems / Symptoms: '}
                                  </span>
                                  {rephrasedSummaryText}
                                </p>

                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                  {symptomList.map((sym, idx) => (
                                    <span
                                      key={idx}
                                      className="px-2.5 py-0.5 rounded-md bg-[#F4F6F4] border border-[#D5DFDA] text-[12px] font-semibold text-[#111815]"
                                    >
                                      {language === 'bn'
                                        ? translateSymptomPhraseBn(sym)
                                        : sym}
                                    </span>
                                  ))}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteCaseSheet(sheet.id);
                                    if (
                                      selectedCaseSheetForModal?.id === sheet.id
                                    ) {
                                      setSelectedCaseSheetForModal(null);
                                    }
                                  }}
                                  title={
                                    language === 'bn'
                                      ? 'কেস শিট মুছে ফেলুন'
                                      : 'Delete case sheet'
                                  }
                                  aria-label="Delete case sheet"
                                  className="p-1.5 rounded-lg bg-[#F4F6F4] hover:bg-[#FDE2E2] text-[#64706A] hover:text-[#C53030] transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                                <FileText className="w-4 h-4 text-[#133829]" />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Recent Prescription & Triage Checks */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                        {language === 'bn'
                          ? 'পূর্ববর্তী যাচাই ও চেকআপ'
                          : 'Recent checks'}
                      </h2>
                      {mergedRecentChecks.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearAllHistory}
                          className="text-[11px] font-semibold text-[#64706A] hover:text-[#C53030] transition-colors cursor-pointer"
                        >
                          {language === 'bn' ? 'ইতিহাস মুছুন' : 'Clear'}
                        </button>
                      )}
                    </div>

                    {mergedRecentChecks.length === 0 ? (
                      <div className="bg-white rounded-2xl p-6 border border-[#E4EAE6] text-center space-y-3">
                        <div className="w-10 h-10 rounded-full bg-[#EAF0EC] text-[#133829] flex items-center justify-center mx-auto">
                          <ShieldCheck className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                          <p className="text-[14px] font-bold text-[#111815]">
                            {language === 'bn'
                              ? 'এখনও কোনো যাচাই করা হয়নি'
                              : 'No checks yet'}
                          </p>
                          <p className="text-[12px] text-[#64706A]">
                            {language === 'bn'
                              ? 'আপনার যাচাই করা প্রেসক্রিপশন ও চেকআপ এখানে সংরক্ষিত থাকবে।'
                              : 'Your verified prescriptions and check-ups are saved here for quick access.'}
                          </p>
                        </div>
                        <Link
                          href="/"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#133829] text-white text-[12px] font-semibold"
                        >
                          <span>
                            {language === 'bn'
                              ? 'ঔষধ যাচাই করুন'
                              : 'Start a check'}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {mergedRecentChecks.slice(0, 12).map((check) => {
                          const isSafe = check.verdict === 'ALL_CLEAR';
                          const isDanger = check.verdict === 'HIGH_RISK_ALERT';
                          const dotColor = isDanger
                            ? '#C53030'
                            : isSafe
                              ? '#157F4B'
                              : '#B46914';

                          const rawTitle =
                            language === 'bn'
                              ? check.summaryBn
                              : check.summaryEn;
                          const title = sanitizeClinicalText(rawTitle, 110);
                          const isCheckup = check.checkType === 'CHECKUP';

                          return (
                            <button
                              type="button"
                              key={check.id}
                              onClick={() => {
                                if (check.profileId) {
                                  setActiveProfileId(check.profileId);
                                }
                                setSelectedVerdictReport(check.report);
                              }}
                              className="card-hover-slick w-full text-left bg-white rounded-2xl px-4 py-3.5 border border-[#E4EAE6] flex items-start justify-between gap-3 cursor-pointer"
                            >
                              <div className="flex items-start gap-3 min-w-0 flex-1">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0 mt-1.5"
                                  style={{ backgroundColor: dotColor }}
                                />
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span
                                      className={cn(
                                        'px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider shrink-0',
                                        isCheckup
                                          ? 'bg-[#133829] text-white'
                                          : 'bg-[#EAF0EC] text-[#133829]'
                                      )}
                                    >
                                      {isCheckup
                                        ? language === 'bn'
                                          ? 'চেকআপ'
                                          : 'Check-Up'
                                        : language === 'bn'
                                          ? 'ঔষধ যাচাই'
                                          : 'Medicine'}
                                    </span>
                                    <span className="text-[12px] font-semibold text-[#53645C]">
                                      {sanitizeClinicalText(
                                        check.profileName,
                                        40
                                      )}{' '}
                                      · {formatRelativeTimestamp(check.timestamp)}
                                    </span>
                                  </div>

                                  {isCheckup ? (
                                    <div className="space-y-1.5">
                                      <p className="text-[13px] sm:text-[14px] font-bold text-[#111815] leading-snug break-words">
                                        <span className="text-[#133829]">
                                          {language === 'bn'
                                            ? 'সমস্যা ও লক্ষণ: '
                                            : 'Problems / Symptoms: '}
                                        </span>
                                        {language === 'bn'
                                          ? check.problemsSaidBn || title
                                          : check.problemsSaidEn || title}
                                      </p>
                                      {((language === 'bn'
                                        ? check.symptomChipsBn
                                        : check.symptomChipsEn) || []).length >
                                        0 && (
                                        <div className="flex flex-wrap gap-1">
                                          {(language === 'bn'
                                            ? check.symptomChipsBn || []
                                            : check.symptomChipsEn || []
                                          ).map((chip, idx) => (
                                            <span
                                              key={idx}
                                              className="px-2 py-0.5 rounded-md bg-[#F4F6F4] border border-[#D5DFDA] text-[11px] font-semibold text-[#133829]"
                                            >
                                              {chip}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                      {(check.recommendedSpecialistEn ||
                                        check.recommendedSpecialistBn) && (
                                        <p className="text-[11px] font-semibold text-[#53645C]">
                                          {language === 'bn'
                                            ? `পরামর্শকৃত বিশেষজ্ঞ: ${check.recommendedSpecialistBn || check.recommendedSpecialistEn}`
                                            : `Recommended: ${check.recommendedSpecialistEn}`}
                                        </p>
                                      )}
                                    </div>
                                  ) : (
                                    <p className="text-[14px] font-bold text-[#111815] truncate">
                                      {title}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-[#64706A] shrink-0 mt-1.5" />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Printable & Shareable Case Sheet Modal from Profile History */}
      {selectedCaseSheetForModal && (
        <DoctorCaseSheetModal
          isOpen={Boolean(selectedCaseSheetForModal)}
          onClose={() => setSelectedCaseSheetForModal(null)}
          caseSheet={selectedCaseSheetForModal}
          memberProfile={normalizeToMemberProfile(
            profiles.find(
              (p) => p.id === selectedCaseSheetForModal.memberId
            ) || profiles[0]
          )}
          language={language}
          onUpdateParticulars={(patch) => {
            const targetProfile =
              profiles.find(
                (p) => p.id === selectedCaseSheetForModal.memberId
              ) || profiles[0];
            if (!targetProfile) return;
            const vault =
              targetProfile.backgroundVault || createDefaultBackgroundVault();
            upsertProfile({
              ...targetProfile,
              backgroundVault: {
                ...vault,
                occupation:
                  patch.occupation !== undefined
                    ? patch.occupation
                    : vault.occupation,
                maritalStatus:
                  patch.maritalStatus !== undefined
                    ? patch.maritalStatus
                    : vault.maritalStatus,
                address:
                  patch.address !== undefined ? patch.address : vault.address,
                femaleHistory: {
                  ...vault.femaleHistory,
                  lmpDate:
                    patch.lmpDate !== undefined
                      ? patch.lmpDate
                      : vault.femaleHistory?.lmpDate,
                  cycleRegularity:
                    patch.cycleRegularity !== undefined
                      ? patch.cycleRegularity
                      : vault.femaleHistory?.cycleRegularity,
                  flowDurationDays:
                    patch.flowDurationDays !== undefined
                      ? patch.flowDurationDays
                      : vault.femaleHistory?.flowDurationDays,
                },
              },
            });
          }}
          onShareCodeSaved={(updated) => {
            saveCaseSheet(updated);
            setSelectedCaseSheetForModal(updated);
          }}
          onDeleteCaseSheet={(sheetId) => {
            deleteCaseSheet(sheetId);
            setSelectedCaseSheetForModal(null);
          }}
        />
      )}
    </GlassContainer>
  );
}
