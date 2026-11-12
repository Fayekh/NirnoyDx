'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FileText,
  Pill,
  Plus,
  Printer,
  ShieldCheck,
  Store,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GlassContainer } from '@/components/ui/liquid-glass';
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
  normalizeToMemberProfile,
} from '@/lib/clinical-triage-engine';
import type { ClinicalAuditResponse, PatientProfile } from '@/types/medical';
import type { ClinicalCaseSheet } from '@/types/clinical-case-sheet';
import { cn } from '@/lib/utils';

const CONDITION_PRESETS = [
  { labelEn: 'Gastric/PUD', labelBn: 'গ্যাস্ট্রিক / আলসার', value: 'Gastric/PUD' },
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
  { labelEn: 'Asthma/COPD', labelBn: 'অ্যাজমা / শ্বাসকষ্ট', value: 'Asthma/COPD' },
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
  { labelEn: 'Tuberculosis (TB)', labelBn: 'যক্ষ্মা (TB)', value: 'Tuberculosis (TB)' },
  { labelEn: 'Liver Disease', labelBn: 'লিভারের রোগ', value: 'Liver Disease' },
];

const ALLERGY_PRESETS = [
  { labelEn: 'Penicillin', labelBn: 'পেনিসিলিন', value: 'Penicillin' },
  { labelEn: 'Sulfa', labelBn: 'সালফা ড্রাগ', value: 'Sulfa' },
  {
    labelEn: 'Aspirin/NSAIDs',
    labelBn: 'ব্যথার ঔষধ (NSAIDs)',
    value: 'Aspirin/NSAIDs',
  },
];

const SURGERY_PRESETS = [
  'Appendectomy',
  'Cholecystectomy (Gallbladder)',
  'LUCS (C-Section)',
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
  const [showVaultAdvanced, setShowVaultAdvanced] = useState(false);
  const [customConditionInput, setCustomConditionInput] = useState('');
  const [customAllergyInput, setCustomAllergyInput] = useState('');
  const [customRegularMedInput, setCustomRegularMedInput] = useState('');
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
        report: ClinicalAuditResponse;
        caseSheet?: ClinicalCaseSheet;
      }
    >();

    // 1. Add all completed Check-Ups from caseSheets so check-up histories always appear in Recent Checks
    for (const sheet of caseSheets) {
      const matchedProfile = profiles.find((p) => p.id === sheet.memberId);
      const profileName =
        sheet.memberName || matchedProfile?.name || 'General Patient';
      const symptomTitle = sheet.chiefComplaints
        .map((c) => `${c.symptom} (${c.duration})`)
        .join(' · ');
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
        summaryBn: symptomTitle || sheet.triageOutput.urgencyHeadlineBn,
        summaryEn: symptomTitle || sheet.triageOutput.urgencyHeadlineEn,
        report: caseSheetToClinicalAuditResponse(sheet, matchedProfile),
        caseSheet: sheet,
      });
    }

    // 2. Merge offlineVerdicts (Medicine verifications + Symptom Check-Ups)
    for (const ov of offlineVerdicts) {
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

      const existing = map.get(ov.id);
      map.set(ov.id, {
        id: ov.id,
        timestamp: ov.createdAt,
        profileId: resp.patientContextUsed?.id || existing?.profileId,
        profileName: ov.profileName || existing?.profileName || 'General Patient',
        checkType: isCheckup ? 'CHECKUP' : 'MEDICINE',
        verdict,
        summaryBn:
          medNames ||
          resp.overallTitleBn ||
          resp.patientSummaryBn ||
          (isCheckup ? 'লক্ষণ চেকআপ' : 'ঔষধ যাচাই'),
        summaryEn:
          medNames ||
          resp.overallTitleEn ||
          resp.patientSummaryEn ||
          (isCheckup ? 'Symptom check-up' : 'Medicine verification'),
        report: existing?.caseSheet ? existing.report : resp,
        caseSheet: existing?.caseSheet,
      });
    }

    // 3. Merge scanHistory items
    for (const item of scanHistory) {
      if (!map.has(item.id)) {
        const isCheckup =
          item.mode === 'SYMPTOM_TRIAGE' || item.mode === 'CLINICAL_TRIAGE';
        const matchedSheet = caseSheets.find((s) => s.id === item.id);
        map.set(item.id, {
          id: item.id,
          timestamp: item.timestamp,
          profileId: item.profileId,
          profileName: item.profileName,
          checkType: isCheckup ? 'CHECKUP' : 'MEDICINE',
          verdict: item.verdict,
          summaryBn: item.summaryBn,
          summaryEn: item.summaryEn,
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
                overallTitleBn: item.summaryBn,
                overallTitleEn: item.summaryEn,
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
  }, [offlineVerdicts, scanHistory, caseSheets, profiles]);

  const handleClearAllHistory = () => {
    clearScanHistory();
    void clearOfflineVerdicts();
    setOfflineVerdicts([]);
  };

  const handleCreateNew = () => {
    setCustomConditionInput('');
    setCustomAllergyInput('');
    setCustomRegularMedInput('');
    setShowVaultAdvanced(false);
    setEditingProfile({
      id: `member-${new Date().getTime()}`,
      name: '',
      relation: 'Other',
      age: 30,
      gender: 'Female',
      sex: 'Female',
      weightKg: 60,
      pregnancyOrLactation: false,
      isPregnantOrBreastfeeding: false,
      chronicConditions: [],
      conditions: [],
      allergies: [],
      regularMedications: [],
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
      });
    }
    setCustomAllergyInput('');
  };

  const handleAddRegularMed = () => {
    if (!editingProfile || !customRegularMedInput.trim()) return;
    const val = customRegularMedInput.trim();
    const existing = editingProfile.regularMedications || [];
    if (!existing.includes(val)) {
      setEditingProfile({
        ...editingProfile,
        regularMedications: [...existing, val],
      });
    }
    setCustomRegularMedInput('');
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
      allergies: nextAllergies,
      regularMedications: nextRegMeds,
      healthNotes: notes,
      baselineLabNotes: notes,
    });
    setActiveProfileId(editingProfile.id);
    setEditingProfile(null);
    setCustomConditionInput('');
    setCustomAllergyInput('');
    setCustomRegularMedInput('');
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
    });
  };

  const toggleAllergy = (val: string) => {
    if (!editingProfile) return;
    const exists = editingProfile.allergies.includes(val);
    setEditingProfile({
      ...editingProfile,
      allergies: exists
        ? editingProfile.allergies.filter((a) => a !== val)
        : [...editingProfile.allergies, val],
    });
  };

  const toggleVaultArrayItem = (
    field: 'pastSurgicalHistory' | 'personalHabits',
    val: string
  ) => {
    if (!editingProfile) return;
    const vault =
      editingProfile.backgroundVault || createDefaultBackgroundVault('Rajshahi');
    const arr = vault[field] || [];
    const exists = arr.includes(val);
    setEditingProfile({
      ...editingProfile,
      backgroundVault: {
        ...vault,
        [field]: exists ? arr.filter((i) => i !== val) : [...arr, val],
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
                    <Printer className="w-3.5 h-3.5" />
                    <span>
                      {language === 'bn'
                        ? 'ডাক্তারের কেস শিট দেখুন (A4)'
                        : 'View & Print Case Sheet (A4)'}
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
              <h1 className="text-[34px] lg:text-[40px] leading-[1.12] font-bold tracking-tight text-[#111815]">
                {activeViewTab === 'partner'
                  ? language === 'bn'
                    ? 'ফার্মেসি পার্টনার'
                    : 'Pharmacy Partner'
                  : language === 'bn'
                    ? 'পরিবারের প্রোফাইল'
                    : 'Family profiles'}
              </h1>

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
                    {language === 'bn' ? 'রোগী প্রোফাইল' : 'Family Profiles'}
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
                {/* Left Column (7 cols): Profile Cards Grid + Add Member Button + Editor */}
                <div className="md:col-span-7 space-y-4 relative">
                  {profiles.length === 0 && !editingProfile && (
                    <div className="relative z-10 glass-card p-6 text-center space-y-2">
                      <p className="text-[15px] font-bold text-[#111815]">
                        {language === 'bn'
                          ? 'এখনও কোনো পরিবারের সদস্য যোগ করা হয়নি'
                          : 'No family members added yet'}
                      </p>
                      <p className="text-[13px] text-[#53645C] max-w-md mx-auto">
                        {language === 'bn'
                          ? 'বয়স, দীর্ঘমেয়াদী রোগ, অ্যালার্জি ও স্বাস্থ্য নোট অনুযায়ী ঔষধ যাচাই করতে নিচের বাটনে ক্লিক করে সদস্য যোগ করুন।'
                          : 'Add yourself or a family member below to personalize medicine and clinical check-ups.'}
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
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3.5">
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
                                    <h2 className="text-[17px] font-bold text-[#111815] leading-snug">
                                      {sanitizeClinicalText(profile.name, 50)}
                                    </h2>
                                    <p className="text-[13px] text-[#64706A] tabular-nums">
                                      {profile.age}{' '}
                                      {language === 'bn' ? 'বছর' : 'y'} ·{' '}
                                      {genderLabel}
                                      {profile.backgroundVault?.city
                                        ? ` · ${profile.backgroundVault.city}`
                                        : ''}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setCustomConditionInput('');
                                      setCustomAllergyInput('');
                                      setCustomRegularMedInput('');
                                      setEditingProfile(profile);
                                    }}
                                    className="text-[12px] font-semibold text-[#53645C] hover:text-[#111815] hover:bg-[#EAF0EC] px-2.5 py-1 rounded-full bg-white/75 border border-white/60 transition-colors duration-150 cursor-pointer"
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

                              {(tags.length > 0 ||
                                profile.pregnancyOrLactation) && (
                                <div className="flex flex-wrap gap-1.5">
                                  {tags.map((tag, idx2) => (
                                    <span
                                      key={idx2}
                                      className="px-3 py-1 rounded-full bg-[#EAF0EC]/90 text-[#133829] text-[12px] font-medium"
                                    >
                                      {sanitizeClinicalText(tag.label, 50)}
                                    </span>
                                  ))}
                                  {profile.pregnancyOrLactation && (
                                    <span className="px-3 py-1 rounded-full bg-[#FBF0D1] text-[#B46914] text-[12px] font-medium">
                                      {language === 'bn'
                                        ? 'গর্ভাবস্থা / স্তন্যদান'
                                        : 'Pregnant / Nursing'}
                                    </span>
                                  )}
                                </div>
                              )}

                              {(regMeds.length > 0 || surgeries.length > 0) && (
                                <div className="text-[11px] text-[#53645C] space-y-0.5">
                                  {regMeds.length > 0 && (
                                    <p>
                                      <strong className="text-[#133829]">
                                        Regular Rx:{' '}
                                      </strong>
                                      {regMeds.join(', ')}
                                    </p>
                                  )}
                                  {surgeries.length > 0 && (
                                    <p>
                                      <strong className="text-[#133829]">
                                        Surgery Hx:{' '}
                                      </strong>
                                      {surgeries.join(', ')}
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

                  {/* Dashed Add Family Member Button */}
                  <button
                    type="button"
                    onClick={handleCreateNew}
                    className="card-hover-slick w-full py-4 px-4 rounded-xl border border-dashed border-[#C8D4CE] bg-white hover:bg-[#EAF0EC]/40 flex items-center justify-center gap-2 text-[14px] font-medium text-[#53645C] cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#133829]" />
                    <span>
                      {language === 'bn'
                        ? 'পরিবারের সদস্য যোগ করুন'
                        : 'Add family member'}
                    </span>
                  </button>

                  {/* Profile Editor Form */}
                  <AnimatePresence>
                    {editingProfile && (
                      <motion.form
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        onSubmit={handleSaveProfile}
                        className="bg-white rounded-3xl p-5 lg:p-6 border border-[#133829] space-y-4 shadow-sm"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-[16px] font-bold text-[#111815]">
                            {language === 'bn'
                              ? 'সদস্যের তথ্য'
                              : 'Member details'}
                          </h3>
                          <button
                            type="button"
                            onClick={() => setEditingProfile(null)}
                            className="w-8 h-8 rounded-full bg-[#F4F6F4] hover:bg-[#EAF0EC] transition-colors duration-150 flex items-center justify-center text-[#53645C] cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                          <div className="sm:col-span-2">
                            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1">
                              {language === 'bn' ? 'নাম' : 'Name'}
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
                                  ? 'যেমন: আয়েশা'
                                  : 'e.g. Ayesha'
                              }
                              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[14px] text-[#111815] focus:outline-none focus:border-[#133829]"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1">
                              {language === 'bn' ? 'বয়স' : 'Age'}
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={120}
                              required
                              value={editingProfile.age}
                              onChange={(e) =>
                                setEditingProfile({
                                  ...editingProfile,
                                  age: Number(e.target.value) || 0,
                                })
                              }
                              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[14px] text-[#111815] tabular-nums focus:outline-none focus:border-[#133829]"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1">
                              {language === 'bn' ? 'বিভাগ' : 'Division'}
                            </label>
                            <select
                              value={
                                editingProfile.preferredDivision ||
                                editingProfile.backgroundVault?.city ||
                                'Rajshahi'
                              }
                              onChange={(e) => {
                                const divVal = e.target
                                  .value as PatientProfile['preferredDivision'];
                                setEditingProfile({
                                  ...editingProfile,
                                  preferredDivision: divVal,
                                  backgroundVault: {
                                    ...(editingProfile.backgroundVault ||
                                      createDefaultBackgroundVault()),
                                    city: divVal || 'Rajshahi',
                                  },
                                });
                              }}
                              className="w-full px-3 py-2.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] font-medium text-[#111815] focus:outline-none focus:border-[#133829]"
                            >
                              <option value="Dhaka">
                                {language === 'bn' ? 'ঢাকা' : 'Dhaka'}
                              </option>
                              <option value="Chattogram">
                                {language === 'bn' ? 'চট্টগ্রাম' : 'Chattogram'}
                              </option>
                              <option value="Rajshahi">
                                {language === 'bn' ? 'রাজশাহী' : 'Rajshahi'}
                              </option>
                              <option value="Khulna">
                                {language === 'bn' ? 'খুলনা' : 'Khulna'}
                              </option>
                              <option value="Sylhet">
                                {language === 'bn' ? 'সিলেট' : 'Sylhet'}
                              </option>
                              <option value="Rangpur">
                                {language === 'bn' ? 'রংপুর' : 'Rangpur'}
                              </option>
                              <option value="Barishal">
                                {language === 'bn' ? 'বরিশাল' : 'Barishal'}
                              </option>
                              <option value="Mymensingh">
                                {language === 'bn' ? 'ময়মনসিংহ' : 'Mymensingh'}
                              </option>
                            </select>
                          </div>
                        </div>

                        {/* Sex selector */}
                        <div className="flex items-center gap-2">
                          {(['Female', 'Male', 'Other'] as const).map((g) => (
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
                                'flex-1 py-2 rounded-xl text-[13px] font-semibold border transition-colors duration-150 cursor-pointer',
                                editingProfile.gender === g
                                  ? 'bg-[#133829] text-white border-[#133829]'
                                  : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6]'
                              )}
                            >
                              {g === 'Female'
                                ? language === 'bn'
                                  ? 'নারী'
                                  : 'Female'
                                : g === 'Male'
                                  ? language === 'bn'
                                    ? 'পুরুষ'
                                    : 'Male'
                                  : language === 'bn'
                                    ? 'অন্যান্য'
                                    : 'Other'}
                            </button>
                          ))}
                        </div>

                        {/* Pregnancy / Lactation toggle for female members aged 15-50 */}
                        {editingProfile.gender === 'Female' &&
                          editingProfile.age >= 15 &&
                          editingProfile.age <= 50 && (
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
                                'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-[13px] font-medium transition-colors duration-150 cursor-pointer',
                                editingProfile.pregnancyOrLactation
                                  ? 'bg-[#FBF0D1] border-[#B46914] text-[#111815]'
                                  : 'bg-[#F4F6F4] border-[#E4EAE6] text-[#53645C]'
                              )}
                            >
                              <span>
                                {language === 'bn'
                                  ? 'গর্ভাবস্থা বা স্তন্যদানকারী মা'
                                  : 'Pregnant or breastfeeding'}
                              </span>
                              <span
                                className={cn(
                                  'px-2.5 py-0.5 rounded-full text-[11px] font-semibold',
                                  editingProfile.pregnancyOrLactation
                                    ? 'bg-[#B46914] text-white'
                                    : 'bg-white text-[#64706A]'
                                )}
                              >
                                {editingProfile.pregnancyOrLactation
                                  ? language === 'bn'
                                    ? 'হ্যাঁ'
                                    : 'Yes'
                                  : language === 'bn'
                                    ? 'না'
                                    : 'No'}
                              </span>
                            </button>
                          )}

                        {/* Chronic Conditions */}
                        <div className="space-y-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block">
                            {language === 'bn'
                              ? 'দীর্ঘমেয়াদী রোগ'
                              : 'Chronic conditions'}
                          </span>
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
                                  ? 'অন্যান্য রোগ যোগ করুন...'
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

                        {/* Regular Medications */}
                        <div className="space-y-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block">
                            {language === 'bn'
                              ? 'নিয়মিত চলমান ঔষধ'
                              : 'Regular medications'}
                          </span>
                          {(editingProfile.regularMedications || []).length >
                            0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {(editingProfile.regularMedications || []).map(
                                (med) => (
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
                                )
                              )}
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
                                  ? 'যেমন: Bizoran 5/20, Comet 500, Sergel 20...'
                                  : 'e.g. Bizoran 5/20, Comet 500, Sergel 20...'
                              }
                              className="flex-1 px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] text-[#111815] focus:outline-none focus:border-[#133829]"
                            />
                            <button
                              type="button"
                              onClick={handleAddRegularMed}
                              className="px-3 py-2 rounded-xl bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold hover:bg-[#dce6e0] cursor-pointer"
                            >
                              + {language === 'bn' ? 'যোগ' : 'Add'}
                            </button>
                          </div>
                        </div>

                        {/* Allergies */}
                        <div className="space-y-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block">
                            {language === 'bn'
                              ? 'ঔষধে অ্যালার্জি'
                              : 'Drug allergies'}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {ALLERGY_PRESETS.map((a) => {
                              const active = editingProfile.allergies.includes(
                                a.value
                              );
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
                                  !ALLERGY_PRESETS.some((p) => p.value === val)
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
                                  ? 'অন্যান্য অ্যালার্জি যোগ করুন...'
                                  : 'Add other allergy (e.g. Azithromycin)...'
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

                        {/* Medical & Lab Notes */}
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block">
                            {language === 'bn'
                              ? 'স্বাস্থ্য ও ল্যাব নোট (ঐচ্ছিক)'
                              : 'Medical & lab notes (optional)'}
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
                                ? 'যেমন: ক্রিয়েটিনিন ১.৪, ফ্যাটি লিভার...'
                                : 'e.g. Serum Creatinine 1.4 mg/dL, Mild Fatty Liver...'
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815] placeholder:text-[#7B8982] focus:outline-none focus:border-[#133829] resize-none leading-relaxed"
                          />
                        </div>

                        {/* Additional Details (Occupation, Past Surgery & Habits) */}
                        <div className="border-t border-[#E4EAE6] pt-3">
                          <button
                            type="button"
                            onClick={() =>
                              setShowVaultAdvanced((prev) => !prev)
                            }
                            className="w-full flex items-center justify-between text-[12px] font-bold text-[#133829] py-1 cursor-pointer"
                          >
                            <span>
                              {language === 'bn'
                                ? 'অতিরিক্ত তথ্য (পেশা, অস্ত্রোপচার ও অভ্যাস)'
                                : 'Additional details (Occupation, Past Surgery & Habits)'}
                            </span>
                            {showVaultAdvanced ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>

                          {showVaultAdvanced && (
                            <div className="space-y-3 pt-3">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <div>
                                  <label className="text-[10px] font-semibold uppercase text-[#64706A] block mb-1">
                                    {language === 'bn' ? 'বিভাগ / শহর' : 'Division / City'}
                                  </label>
                                  <select
                                    value={
                                      editingProfile.backgroundVault?.city ||
                                      'Rajshahi'
                                    }
                                    onChange={(e) =>
                                      setEditingProfile({
                                        ...editingProfile,
                                        backgroundVault: {
                                          ...(editingProfile.backgroundVault ||
                                            createDefaultBackgroundVault()),
                                          city: e.target.value,
                                        },
                                      })
                                    }
                                    className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px]"
                                  >
                                    <option value="Rajshahi">
                                      {language === 'bn' ? 'রাজশাহী' : 'Rajshahi'}
                                    </option>
                                    <option value="Dhaka">
                                      {language === 'bn' ? 'ঢাকা' : 'Dhaka'}
                                    </option>
                                    <option value="Chattogram">
                                      {language === 'bn' ? 'চট্টগ্রাম' : 'Chattogram'}
                                    </option>
                                    <option value="Sylhet">
                                      {language === 'bn' ? 'সিলেট' : 'Sylhet'}
                                    </option>
                                    <option value="Khulna">
                                      {language === 'bn' ? 'খুলনা' : 'Khulna'}
                                    </option>
                                    <option value="Barishal">
                                      {language === 'bn' ? 'বরিশাল' : 'Barishal'}
                                    </option>
                                    <option value="Rangpur">
                                      {language === 'bn' ? 'রংপুর' : 'Rangpur'}
                                    </option>
                                    <option value="Mymensingh">
                                      {language === 'bn' ? 'ময়মনসিংহ' : 'Mymensingh'}
                                    </option>
                                  </select>
                                </div>

                                <div>
                                  <label className="text-[10px] font-semibold uppercase text-[#64706A] block mb-1">
                                    Occupation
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
                                    placeholder="e.g. Teacher"
                                    className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px]"
                                  />
                                </div>

                                <div>
                                  <label className="text-[10px] font-semibold uppercase text-[#64706A] block mb-1">
                                    Marital Status
                                  </label>
                                  <select
                                    value={
                                      editingProfile.backgroundVault
                                        ?.maritalStatus || ''
                                    }
                                    onChange={(e) =>
                                      setEditingProfile({
                                        ...editingProfile,
                                        backgroundVault: {
                                          ...(editingProfile.backgroundVault ||
                                            createDefaultBackgroundVault()),
                                          maritalStatus: e.target.value as any,
                                        },
                                      })
                                    }
                                    className="w-full px-3 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px]"
                                  >
                                    <option value="">Not specified</option>
                                    <option value="Married">Married</option>
                                    <option value="Unmarried">Unmarried</option>
                                    <option value="Widowed">Widowed</option>
                                    <option value="Divorced">Divorced</option>
                                  </select>
                                </div>
                              </div>

                              <div>
                                <span className="text-[10px] font-semibold uppercase text-[#64706A] block mb-1">
                                  Past Surgical History
                                </span>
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
                              </div>

                              <div>
                                <span className="text-[10px] font-semibold uppercase text-[#64706A] block mb-1">
                                  Personal Habits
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
                                          'px-3 py-1 rounded-full text-[11px] font-medium border cursor-pointer',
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
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2">
                          {profiles.some((p) => p.id === editingProfile.id) && (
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
                            className="ml-auto px-5 py-2.5 rounded-xl bg-[#133829] text-white text-[13px] font-semibold cursor-pointer"
                          >
                            {language === 'bn'
                              ? 'সংরক্ষণ করুন'
                              : 'Save profile'}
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

                      <div className="space-y-2">
                        {caseSheets.slice(0, 5).map((sheet) => {
                          const urg = sheet.triageOutput.urgency;
                          const badgeColor =
                            urg === 'RED'
                              ? '#C53030'
                              : urg === 'GREEN'
                                ? '#157F4B'
                                : '#B46914';

                          return (
                            <button
                              key={sheet.id}
                              type="button"
                              onClick={() => setSelectedCaseSheetForModal(sheet)}
                              className="card-hover-slick w-full text-left bg-white rounded-2xl p-4 border border-[#E4EAE6] flex items-center justify-between gap-3 cursor-pointer"
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: badgeColor }}
                                  />
                                  <span className="text-[11px] font-bold text-[#133829] bg-[#EAF0EC] px-2 py-0.5 rounded-md tabular-nums">
                                    {sheet.shareCode}
                                  </span>
                                  <span className="text-[11px] text-[#64706A] tabular-nums">
                                    {formatRelativeTimestamp(sheet.examinedAt)}
                                  </span>
                                </div>
                                <p className="text-[13px] font-bold text-[#111815] truncate">
                                  {sheet.chiefComplaints
                                    .map((c) => `${c.symptom} (${c.duration})`)
                                    .join(', ')}
                                </p>
                              </div>
                              <Printer className="w-4 h-4 text-[#133829] shrink-0" />
                            </button>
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
                          ? 'পূর্ববর্তী যাচাই'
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
                          const title = sanitizeClinicalText(rawTitle, 90);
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
                              className="card-hover-slick w-full text-left bg-white rounded-xl px-4 py-3.5 border border-[#E4EAE6] flex items-center justify-between gap-3 cursor-pointer"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: dotColor }}
                                />
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={cn(
                                        'px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider shrink-0',
                                        isCheckup
                                          ? 'bg-[#EAF0EC] text-[#133829]'
                                          : 'bg-[#F4F6F4] text-[#53645C]'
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
                                    <p className="text-[14px] font-bold text-[#111815] truncate">
                                      {title}
                                    </p>
                                  </div>
                                  <p className="text-[12px] text-[#64706A]">
                                    {sanitizeClinicalText(
                                      check.profileName,
                                      40
                                    )}{' '}
                                    · {formatRelativeTimestamp(check.timestamp)}
                                  </p>
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-[#64706A] shrink-0" />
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
          onUpdateParticulars={() => {}}
          onShareCodeSaved={(updated) => {
            saveCaseSheet(updated);
            setSelectedCaseSheetForModal(updated);
          }}
        />
      )}
    </GlassContainer>
  );
}
