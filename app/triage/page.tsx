'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FilePlus,
  FileText,
  FlaskConical,
  Globe,
  MapPin,
  Phone,
  Printer,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  GlassContainer,
  ProfileSelectorPill,
} from '@/components/ui/liquid-glass';
import { VoiceSymptomBar } from '@/components/intake/voice-symptom-bar';
import { DoctorCaseSheetModal } from '@/components/triage/DoctorCaseSheetModal';
import { usePatientStore } from '@/hooks/use-patient-store';
import { compressMedicalImages } from '@/lib/media-preprocessor';
import {
  sanitizeClinicalText,
  translateClinicalTag,
} from '@/lib/medex-normalizer';
import {
  createEmptyHpiStructured,
  filterSpecialistsByKeyAndCity,
  generateTriageAndCaseSheet,
  runDeterministicAdaptiveTriageStep,
} from '@/lib/clinical-triage-engine';
import type {
  ChiefComplaintEntry,
  ClinicalCaseSheet,
  ClinicalTriageResponsePayload,
  ExtractedEntityBadge,
  HPIStructured,
  SpecialistDoctorItem,
  SpecialtyKey,
  TapChipQuestion,
  TriageAnswerSubmission,
} from '@/types/clinical-case-sheet';
import type { CompressedMedicalImage } from '@/types/medical';
import { cn } from '@/lib/utils';

interface SymptomChip {
  id: string;
  labelEn: string;
  labelBn: string;
  samplePhraseEn: string;
  samplePhraseBn: string;
}

const SYMPTOM_CHIPS: SymptomChip[] = [
  {
    id: 'ruq_pain',
    labelEn: 'Right upper belly pain',
    labelBn: 'পেটের ডান দিকে ব্যথা',
    samplePhraseEn:
      'Severe pain in the right upper abdomen for 1 hour with bilious greenish vomiting',
    samplePhraseBn: '১ ঘণ্টা ধরে পেটের ডান দিকে তীব্র ব্যথা, সবুজ পিত্ত বমি',
  },
  {
    id: 'fever',
    labelEn: 'Fever',
    labelBn: 'জ্বর',
    samplePhraseEn: 'High fever for 3 days with body ache',
    samplePhraseBn: '৩ দিন ধরে জ্বর এবং শরীরে ব্যথা',
  },
  {
    id: 'stomach',
    labelEn: 'Stomach burning / gas',
    labelBn: 'পেট জ্বালাপোড়া / গ্যাস',
    samplePhraseEn: 'Burning pain in upper stomach worse when empty',
    samplePhraseBn: 'খালি পেটে উপরিভাগে জ্বালাপোড়া ও ব্যথা',
  },
  {
    id: 'cough',
    labelEn: 'Cough & cold',
    labelBn: 'কাশি ও সর্দি',
    samplePhraseEn: 'Cough for 4 days with throat irritation',
    samplePhraseBn: '৪ দিন ধরে কাশি ও গলা ব্যথা',
  },
  {
    id: 'headache',
    labelEn: 'Headache',
    labelBn: 'মাথাব্যথা',
    samplePhraseEn: 'Throbbing headache since morning',
    samplePhraseBn: 'সকাল থেকে তীব্র মাথাব্যথা',
  },
  {
    id: 'dizziness',
    labelEn: 'Dizziness',
    labelBn: 'মাথা ঘোরা',
    samplePhraseEn: 'Dizziness and weakness when standing up',
    samplePhraseBn: 'দাঁড়ালে মাথা ঘোরা এবং দুর্বলতা',
  },
  {
    id: 'chest',
    labelEn: 'Chest tightness',
    labelBn: 'বুক চাপ',
    samplePhraseEn: 'Central chest tightness and discomfort',
    samplePhraseBn: 'বুকের মাঝখানে চাপ ও অস্বস্তি',
  },
  {
    id: 'vomiting',
    labelEn: 'Vomiting / Nausea',
    labelBn: 'বমি ভাব',
    samplePhraseEn: 'Nausea and vomiting after meals',
    samplePhraseBn: 'খাবারের পর বমি ভাব ও বমি',
  },
];

const BD_DIVISIONS = [
  { value: 'Dhaka', labelEn: 'Dhaka', labelBn: 'ঢাকা' },
  { value: 'Chattogram', labelEn: 'Chattogram', labelBn: 'চট্টগ্রাম' },
  { value: 'Rajshahi', labelEn: 'Rajshahi', labelBn: 'রাজশাহী' },
  { value: 'Khulna', labelEn: 'Khulna', labelBn: 'খুলনা' },
  { value: 'Sylhet', labelEn: 'Sylhet', labelBn: 'সিলেট' },
  { value: 'Rangpur', labelEn: 'Rangpur', labelBn: 'রংপুর' },
  { value: 'Barishal', labelEn: 'Barishal', labelBn: 'বরিশাল' },
  { value: 'Mymensingh', labelEn: 'Mymensingh', labelBn: 'ময়মনসিংহ' },
];

const SPECIALTY_DEPARTMENT_TABS: {
  key: SpecialtyKey;
  labelEn: string;
  labelBn: string;
}[] = [
  {
    key: 'GASTROENTEROLOGY',
    labelEn: 'Gastroenterology',
    labelBn: 'গ্যাস্ট্রোএন্টারোলজি',
  },
  {
    key: 'HEPATOBILIARY_SURGERY',
    labelEn: 'Hepatobiliary Surgery',
    labelBn: 'পিত্তথলি ও লিভার সার্জারি',
  },
  {
    key: 'INTERNAL_MEDICINE',
    labelEn: 'Internal Medicine',
    labelBn: 'মেডিসিন বিশেষজ্ঞ',
  },
  {
    key: 'CARDIOLOGY',
    labelEn: 'Cardiology',
    labelBn: 'হৃদরোগ বিশেষজ্ঞ',
  },
  {
    key: 'GYNECOLOGY',
    labelEn: 'Gynecology & Obs',
    labelBn: 'স্ত্রীরোগ ও প্রসূতিবিদ্যা',
  },
  {
    key: 'NEPHROLOGY',
    labelEn: 'Nephrology',
    labelBn: 'কিডনি রোগ বিশেষজ্ঞ',
  },
  {
    key: 'PULMONOLOGY',
    labelEn: 'Respiratory Medicine',
    labelBn: 'বক্ষব্যাধি বিশেষজ্ঞ',
  },
  {
    key: 'NEUROMEDICINE',
    labelEn: 'Neuromedicine',
    labelBn: 'নিউরোমেডিসিন',
  },
];

export default function TriagePage() {
  const {
    profiles,
    activeProfile,
    activeMemberProfile,
    setActiveProfileId,
    upsertProfile,
    autoEnrichProfile,
    updateMemberCity,
    saveCaseSheet,
    saveScanToHistory,
    language,
    setPageWash,
  } = usePatientStore();

  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [symptomsText, setSymptomsText] = useState('');
  const [audioBase64, setAudioBase64] = useState<string | undefined>(undefined);
  const [audioMimeType, setAudioMimeType] = useState<string | undefined>(
    undefined
  );
  const [labImages, setLabImages] = useState<CompressedMedicalImage[]>([]);

  // Adaptive Interview State (Step 3 & Step 4)
  const [interviewStep, setInterviewStep] = useState<
    'INTAKE' | 'INTERVIEW' | 'RESULT'
  >('INTAKE');
  const [currentRound, setCurrentRound] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [extractedBadges, setExtractedBadges] = useState<
    ExtractedEntityBadge[]
  >([]);
  const [accumulatedChiefComplaints, setAccumulatedChiefComplaints] = useState<
    ChiefComplaintEntry[]
  >([]);
  const [accumulatedHPI, setAccumulatedHPI] = useState<HPIStructured>(
    createEmptyHpiStructured
  );
  const [accumulatedAnsweredFields, setAccumulatedAnsweredFields] = useState<
    string[]
  >([]);
  const [currentQuestions, setCurrentQuestions] = useState<TapChipQuestion[]>(
    []
  );
  const [selectedAnswersForRound, setSelectedAnswersForRound] = useState<
    Record<string, string[]>
  >({});
  const [customTextForQuestion, setCustomTextForQuestion] = useState<
    Record<string, string>
  >({});

  // Step 5: Auto-Save Profile Toast
  const [profileSavedToast, setProfileSavedToast] = useState<string | null>(
    null
  );

  // Step 6: Dual Output State
  const [completedCaseSheet, setCompletedCaseSheet] =
    useState<ClinicalCaseSheet | null>(null);
  const [selectedSpecialtyKey, setSelectedSpecialtyKey] =
    useState<SpecialtyKey | null>(null);
  const [specialists, setSpecialists] = useState<SpecialistDoctorItem[]>([]);
  const [specialistSource, setSpecialistSource] = useState<string>('');
  const [isLoadingSpecialists, setIsLoadingSpecialists] = useState(false);
  const [isCaseSheetModalOpen, setIsCaseSheetModalOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeCity =
    activeMemberProfile.preferredDivision ||
    activeMemberProfile.backgroundVault.city ||
    'Rajshahi';

  const effectiveSpecialtyKey: SpecialtyKey =
    selectedSpecialtyKey ||
    completedCaseSheet?.triageOutput.recommendedSpecialtyKey ||
    'INTERNAL_MEDICINE';

  const effectiveSpecialtyTitleEn =
    SPECIALTY_DEPARTMENT_TABS.find((t) => t.key === effectiveSpecialtyKey)
      ?.labelEn ||
    completedCaseSheet?.triageOutput.recommendedSpecialtyTitleEn ||
    'Internal Medicine Specialist';

  // Contextual Top Wash based on completed triage urgency
  useEffect(() => {
    if (interviewStep !== 'RESULT' || !completedCaseSheet) {
      setPageWash('none');
      return;
    }
    const urg = completedCaseSheet.triageOutput.urgency;
    setPageWash(urg === 'RED' ? 'rose' : urg === 'GREEN' ? 'green' : 'amber');
  }, [interviewStep, completedCaseSheet, setPageWash]);

  // Fetch specialists whenever completedCaseSheet, selectedSpecialtyKey, or activeCity changes
  const fetchSpecialistsForOutput = useCallback(
    async (
      specialtyKey: SpecialtyKey,
      specialtyTitleEn: string,
      division: string,
      forceRefresh = false
    ) => {
      setIsLoadingSpecialists(true);
      try {
        const res = await fetch(
          `/api/specialists?specialtyKey=${encodeURIComponent(specialtyKey)}&specialtyTitleEn=${encodeURIComponent(specialtyTitleEn)}&division=${encodeURIComponent(division)}&forceRefresh=${forceRefresh ? 'true' : 'false'}`
        );
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data.doctors)
            ? data.doctors
            : Array.isArray(data.specialists)
              ? data.specialists
              : [];
          if (list.length > 0) {
            setSpecialists(list);
            setSpecialistSource(String(data.source || ''));
            setIsLoadingSpecialists(false);
            return;
          }
        }
      } catch {
        // Fallback to local verified Bangladeshi directory
      }
      setSpecialists(filterSpecialistsByKeyAndCity(specialtyKey, division));
      setSpecialistSource('verified_bd_directory');
      setIsLoadingSpecialists(false);
    },
    []
  );

  useEffect(() => {
    if (interviewStep === 'RESULT' && completedCaseSheet) {
      const timer = window.setTimeout(() => {
        void fetchSpecialistsForOutput(
          effectiveSpecialtyKey,
          effectiveSpecialtyTitleEn,
          activeCity,
          false
        );
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [
    interviewStep,
    completedCaseSheet,
    effectiveSpecialtyKey,
    effectiveSpecialtyTitleEn,
    activeCity,
    fetchSpecialistsForOutput,
  ]);

  const toggleSymptomChip = (chip: SymptomChip) => {
    const isAlreadySelected = selectedSymptoms.includes(chip.id);
    const nextIds = isAlreadySelected
      ? selectedSymptoms.filter((item) => item !== chip.id)
      : [...selectedSymptoms, chip.id];
    setSelectedSymptoms(nextIds);

    if (!isAlreadySelected && !symptomsText.trim()) {
      setSymptomsText(
        language === 'bn' ? chip.samplePhraseBn : chip.samplePhraseEn
      );
    }
  };

  const handleLabFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const compressed = await compressMedicalImages(Array.from(files), 12);
    setLabImages((prev) => [...prev, ...compressed].slice(0, 12));
  };

  const canStartInterview =
    selectedSymptoms.length > 0 ||
    symptomsText.trim().length > 0 ||
    Boolean(audioBase64) ||
    labImages.length > 0;

  const buildCombinedInitialStatement = () => {
    const selectedLabels = selectedSymptoms
      .map((id) => SYMPTOM_CHIPS.find((c) => c.id === id)?.labelEn || '')
      .filter(Boolean);
    const parts = [symptomsText.trim(), ...selectedLabels].filter(Boolean);
    return Array.from(new Set(parts)).join('. ');
  };

  const processTriageApiResult = (
    payload: ClinicalTriageResponsePayload,
    statement: string,
    forceDone: boolean
  ) => {
    setExtractedBadges(payload.extractedEntityBadges || []);
    setAccumulatedChiefComplaints(payload.chiefComplaints || []);
    setAccumulatedHPI(payload.hpiStructured);
    setAccumulatedAnsweredFields(payload.answeredFields || []);

    // Step 5: Auto-save discovered permanent profile facts
    if (payload.profileAutoUpdates) {
      const addedFields = autoEnrichProfile(
        activeMemberProfile.id,
        payload.profileAutoUpdates
      );
      if (addedFields.length > 0) {
        const memberName = activeMemberProfile.name || 'Patient';
        setProfileSavedToast(
          language === 'bn'
            ? `${memberName}-এর প্রোফাইল আপডেট করা হয়েছে`
            : `Updated ${memberName}'s medical profile`
        );
      }
    }

    const shouldFinalize =
      payload.isComplete ||
      forceDone ||
      payload.currentRound > 3 ||
      !payload.nextQuestions ||
      payload.nextQuestions.length === 0;

    if (shouldFinalize) {
      const sheet =
        payload.caseSheet ||
        generateTriageAndCaseSheet(
          activeMemberProfile,
          statement,
          payload.chiefComplaints,
          payload.hpiStructured,
          payload.redFlagShortCircuit
        );

      setCompletedCaseSheet(sheet);
      saveCaseSheet(sheet);
      saveScanToHistory({
        id: sheet.id,
        timestamp: sheet.examinedAt,
        profileId: activeMemberProfile.id,
        profileName: activeMemberProfile.name,
        mode: 'CLINICAL_TRIAGE',
        verdict:
          sheet.triageOutput.urgency === 'RED'
            ? 'HIGH_RISK_ALERT'
            : sheet.triageOutput.urgency === 'GREEN'
              ? 'ALL_CLEAR'
              : 'NEEDS_DOCTOR_REVIEW',
        summaryBn: sheet.triageOutput.urgencyHeadlineBn,
        summaryEn: sheet.triageOutput.urgencyHeadlineEn,
        medicineCount: 0,
      });
      setInterviewStep('RESULT');
    } else {
      setCurrentRound(payload.currentRound);
      setCurrentQuestions(payload.nextQuestions.slice(0, 3));
      setSelectedAnswersForRound({});
      setCustomTextForQuestion({});
      setInterviewStep('INTERVIEW');
    }
  };

  const executeClinicalTriageRound = async (
    targetRound: number,
    roundAnswers: TriageAnswerSubmission[],
    forceComplete: boolean
  ) => {
    setIsProcessing(true);
    const statement = buildCombinedInitialStatement();

    const requestBody = {
      memberProfile: activeMemberProfile,
      initialStatement: statement,
      currentRound: targetRound,
      forceComplete,
      accumulatedState:
        targetRound > 0
          ? {
              chiefComplaints: accumulatedChiefComplaints,
              hpiStructured: accumulatedHPI,
              answeredFields: accumulatedAnsweredFields,
            }
          : undefined,
      roundAnswers,
      voiceAudio:
        targetRound === 0 && audioBase64
          ? {
              base64Data: audioBase64,
              mimeType: audioMimeType || 'audio/webm',
            }
          : undefined,
      language,
    };

    try {
      const res = await fetch('/api/clinical-triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      if (res.ok) {
        const data = (await res.json()) as ClinicalTriageResponsePayload;
        processTriageApiResult(data, statement, forceComplete);
        setIsProcessing(false);
        return;
      }
    } catch {
      // Offline / network fallback
    }

    const fallback = runDeterministicAdaptiveTriageStep(requestBody);
    processTriageApiResult(fallback, statement, forceComplete);
    setIsProcessing(false);
  };

  const handleStartAdaptiveCheckup = async () => {
    if (!canStartInterview || isProcessing) return;
    setProfileSavedToast(null);
    await executeClinicalTriageRound(0, [], false);
  };

  const toggleQuestionOption = (questionId: string, optionValue: string) => {
    setSelectedAnswersForRound((prev) => {
      const existing = prev[questionId] || [];
      const isSelected = existing.includes(optionValue);
      return {
        ...prev,
        [questionId]: isSelected
          ? existing.filter((v) => v !== optionValue)
          : [...existing, optionValue],
      };
    });
  };

  const collectRoundAnswers = (): TriageAnswerSubmission[] => {
    const newEntries: TriageAnswerSubmission[] = [];

    for (const q of currentQuestions) {
      const picked = selectedAnswersForRound[q.id] || [];
      const custom = (customTextForQuestion[q.id] || '').trim();
      if (picked.length > 0 || custom) {
        newEntries.push({
          questionId: q.id,
          targetField: q.targetField,
          targetTier: q.targetTier,
          selectedValues: picked,
          customText: custom || undefined,
        });
      }
    }
    return newEntries;
  };

  const handleNextRound = async () => {
    if (isProcessing) return;
    const roundAnswers = collectRoundAnswers();
    await executeClinicalTriageRound(
      currentRound,
      roundAnswers,
      currentRound >= 3
    );
  };

  const handleSkipAndGenerateNow = async () => {
    if (isProcessing) return;
    const roundAnswers = collectRoundAnswers();
    await executeClinicalTriageRound(currentRound, roundAnswers, true);
  };

  const handleResetAll = () => {
    setInterviewStep('INTAKE');
    setCompletedCaseSheet(null);
    setCurrentRound(0);
    setCurrentQuestions([]);
    setExtractedBadges([]);
    setAccumulatedChiefComplaints([]);
    setAccumulatedHPI(createEmptyHpiStructured());
    setAccumulatedAnsweredFields([]);
    setSelectedAnswersForRound({});
    setCustomTextForQuestion({});
    setProfileSavedToast(null);
  };

  const handleUpdateParticularsFromModal = (patch: {
    occupation?: string;
    maritalStatus?: 'Unmarried' | 'Married' | 'Widowed' | 'Divorced' | '';
    address?: string;
  }) => {
    upsertProfile({
      ...activeProfile,
      backgroundVault: {
        ...activeMemberProfile.backgroundVault,
        occupation:
          patch.occupation !== undefined
            ? patch.occupation
            : activeMemberProfile.backgroundVault.occupation,
        maritalStatus:
          patch.maritalStatus !== undefined
            ? patch.maritalStatus
            : activeMemberProfile.backgroundVault.maritalStatus,
        address:
          patch.address !== undefined
            ? patch.address
            : activeMemberProfile.backgroundVault.address,
      },
    });
  };

  return (
    <GlassContainer>
      <AnimatePresence>
        {profileSavedToast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mb-4 px-4 py-2.5 rounded-2xl bg-[#EAF0EC] border border-[#133829]/20 flex items-center justify-between gap-3 text-[12px] font-semibold text-[#133829]"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#157F4B] shrink-0" />
              <span>{profileSavedToast}</span>
            </div>
            <button
              type="button"
              onClick={() => setProfileSavedToast(null)}
              className="text-[#53645C] hover:text-[#111815] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {interviewStep === 'RESULT' && completedCaseSheet ? (
          <motion.div
            key="triage-result-view"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-5 pb-10"
          >
            <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-2 text-[14px] font-medium text-[#111815] hover:opacity-80 transition-opacity cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>
                  {language === 'bn' ? 'ফিরে যান' : 'Back'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setIsCaseSheetModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#133829] hover:bg-[#0e2a1f] text-white text-[13px] font-semibold shadow-xs transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>
                  {language === 'bn'
                    ? 'ডাক্তারের কেস শিট'
                    : 'Doctor Case Sheet'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] tabular-nums">
                  {completedCaseSheet.shareCode}
                </span>
              </button>
            </div>

            {extractedBadges.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {extractedBadges.map((badge, i) => (
                  <span
                    key={i}
                    className="px-3 py-1 rounded-full bg-[#EAF0EC] text-[#133829] text-[11px] font-semibold border border-[#133829]/15"
                  >
                    {language === 'bn' ? badge.labelBn : badge.labelEn}:{' '}
                    {badge.value}
                  </span>
                ))}
              </div>
            )}

            <div className="space-y-5 md:space-y-0 md:grid md:grid-cols-12 md:gap-6 lg:gap-7 md:items-start">
              <div className="md:col-span-5 space-y-4 md:sticky md:top-6">
                {(() => {
                  const urg = completedCaseSheet.triageOutput.urgency;
                  const accentColor =
                    urg === 'RED'
                      ? '#C53030'
                      : urg === 'GREEN'
                        ? '#157F4B'
                        : '#B46914';

                  return (
                    <div className="bg-white rounded-3xl p-6 border border-[#E4EAE6] shadow-2xs space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div
                          className="w-12 h-12 rounded-full flex items-center justify-center text-white shadow-xs"
                          style={{ backgroundColor: accentColor }}
                        >
                          {urg === 'RED' ? (
                            <AlertTriangle className="w-6 h-6" />
                          ) : urg === 'GREEN' ? (
                            <Check className="w-6 h-6" />
                          ) : (
                            <Clock className="w-6 h-6" />
                          )}
                        </div>
                        <span
                          className="px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider"
                          style={{
                            backgroundColor:
                              urg === 'RED'
                                ? '#FDE2E2'
                                : urg === 'GREEN'
                                  ? '#DFF5E8'
                                  : '#FBF0D1',
                            color: accentColor,
                          }}
                        >
                          {urg === 'RED'
                            ? language === 'bn'
                              ? 'জরুরি চিকিৎসা প্রয়োজন'
                              : 'Emergency Care'
                            : urg === 'GREEN'
                              ? language === 'bn'
                                ? 'সাধারণ পর্যবেক্ষণ'
                                : 'Routine Care'
                              : language === 'bn'
                                ? 'ডাক্তারের পরামর্শ নিন'
                                : 'See a Doctor Soon'}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <h1 className="text-[26px] leading-[1.15] font-bold tracking-tight text-[#111815]">
                          {sanitizeClinicalText(
                            language === 'bn'
                              ? completedCaseSheet.triageOutput
                                  .urgencyHeadlineBn
                              : completedCaseSheet.triageOutput
                                  .urgencyHeadlineEn,
                            140
                          )}
                        </h1>
                        <p className="text-[13px] text-[#53645C]">
                          {language === 'bn'
                            ? `রোগী: ${activeMemberProfile.name} (${activeMemberProfile.age} বছর, ${activeMemberProfile.sex})`
                            : `Patient: ${activeMemberProfile.name} (${activeMemberProfile.age}y, ${activeMemberProfile.sex})`}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <div className="h-1.5 rounded-full bg-[#E4EAE6] overflow-hidden">
                          <div
                            className="h-full w-full rounded-full"
                            style={{ backgroundColor: accentColor }}
                          />
                        </div>
                        <div className="h-1.5 rounded-full bg-[#E4EAE6] overflow-hidden">
                          {urg !== 'GREEN' && (
                            <div
                              className="h-full w-full rounded-full"
                              style={{ backgroundColor: accentColor }}
                            />
                          )}
                        </div>
                        <div className="h-1.5 rounded-full bg-[#E4EAE6] overflow-hidden">
                          {urg === 'RED' && (
                            <div
                              className="h-full w-full rounded-full"
                              style={{ backgroundColor: accentColor }}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="bg-white rounded-3xl p-5 border border-[#B46914]/35 space-y-3">
                  <div className="flex items-center gap-2 text-[#B46914]">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <p className="text-[11px] font-bold uppercase tracking-wider">
                      {language === 'bn'
                        ? 'ডাক্তার দেখানোর আগে করণীয়'
                        : 'Important Safety Advice'}
                    </p>
                  </div>
                  <ul className="space-y-2 text-[13px] text-[#111815] leading-snug">
                    {(language === 'bn'
                      ? completedCaseSheet.triageOutput
                          .preConsultationSafetyNotesBn
                      : completedCaseSheet.triageOutput
                          .preConsultationSafetyNotesEn
                    ).map((note, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#B46914] mt-1.5 shrink-0" />
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-[#133829] text-white rounded-3xl p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#DFF5E8]" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-white/75">
                        {language === 'bn'
                          ? 'ডাক্তারের জন্য কেস শিট'
                          : 'Doctor Case Sheet'}
                      </span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-bold tabular-nums">
                      {completedCaseSheet.shareCode}
                    </span>
                  </div>

                  <p className="text-[12px] text-white/90 leading-relaxed line-clamp-4 bg-white/10 rounded-2xl p-3 border border-white/10">
                    {completedCaseSheet.hpiClinicalProse}
                  </p>

                  <button
                    type="button"
                    onClick={() => setIsCaseSheetModalOpen(true)}
                    className="w-full py-2.5 px-4 rounded-2xl bg-white text-[#133829] text-[13px] font-bold flex items-center justify-center gap-2 hover:bg-[#EAF0EC] transition-colors cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>
                      {language === 'bn'
                        ? 'কেস শিট দেখুন ও প্রিন্ট করুন'
                        : 'View & Print Case Sheet'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="md:col-span-7 space-y-4">
                <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E4EAE6] space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64706A]">
                      {language === 'bn'
                        ? 'সম্ভাব্য কারণসমূহ'
                        : 'Possible causes'}
                    </p>
                  </div>

                  <div className="divide-y divide-[#EFF3F0]">
                    {completedCaseSheet.triageOutput.differentialDiagnoses.map(
                      (diff, idx) => (
                        <div
                          key={idx}
                          className="py-3.5 first:pt-1 last:pb-1 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-[15px] font-bold text-[#111815]">
                              {language === 'bn'
                                ? `${diff.conditionNameBn} (${diff.conditionNameEn})`
                                : diff.conditionNameEn}
                            </h3>
                            <span
                              className={cn(
                                'px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0',
                                diff.likelihood === 'High'
                                  ? 'bg-[#FBF0D1] text-[#B46914]'
                                  : 'bg-[#EAF0EC] text-[#133829]'
                              )}
                            >
                              {diff.likelihood}
                            </span>
                          </div>
                          <p className="text-[13px] text-[#53645C] leading-relaxed">
                            {language === 'bn'
                              ? diff.explanationBn
                              : diff.explanationEn}
                          </p>
                        </div>
                      )
                    )}
                  </div>
                </div>

                <div className="bg-white rounded-3xl p-5 border border-[#E4EAE6] space-y-3">
                  <div className="flex items-center gap-2 text-[#133829]">
                    <FlaskConical className="w-4 h-4" />
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64706A]">
                      {language === 'bn'
                        ? 'সম্ভাব্য প্রাথমিক পরীক্ষা'
                        : 'Suggested tests to discuss with your doctor'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {completedCaseSheet.triageOutput.suggestedPreliminaryWorkup.map(
                      (testName, i) => (
                        <span
                          key={i}
                          className="px-3.5 py-1.5 rounded-full bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold border border-[#133829]/15"
                        >
                          {testName}
                        </span>
                      )
                    )}
                  </div>
                </div>

                <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E4EAE6] space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#64706A]">
                        {language === 'bn'
                          ? 'পরামর্শকৃত বিশেষজ্ঞ ডাক্তার'
                          : 'Recommended specialists'}
                      </p>
                      <h2 className="text-[18px] font-bold text-[#133829] mt-0.5">
                        {language === 'bn'
                          ? SPECIALTY_DEPARTMENT_TABS.find(
                              (t) => t.key === effectiveSpecialtyKey
                            )?.labelBn ||
                            completedCaseSheet.triageOutput
                              .recommendedSpecialtyTitleBn
                          : SPECIALTY_DEPARTMENT_TABS.find(
                              (t) => t.key === effectiveSpecialtyKey
                            )?.labelEn ||
                            completedCaseSheet.triageOutput
                              .recommendedSpecialtyTitleEn}
                      </h2>
                    </div>

                    <button
                      type="button"
                      disabled={isLoadingSpecialists}
                      onClick={() =>
                        void fetchSpecialistsForOutput(
                          effectiveSpecialtyKey,
                          effectiveSpecialtyTitleEn,
                          activeCity,
                          true
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EAF0EC] hover:bg-[#dce6e0] text-[#133829] text-[12px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={cn(
                          'w-3.5 h-3.5',
                          isLoadingSpecialists && 'animate-spin'
                        )}
                      />
                      <span>
                        {language === 'bn'
                          ? 'আরও বিশেষজ্ঞ খুঁজুন'
                          : 'Find more doctors'}
                      </span>
                    </button>
                  </div>

                  {/* Specialty Department Switcher Tabs */}
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {SPECIALTY_DEPARTMENT_TABS.filter((tab) => {
                      const rec =
                        completedCaseSheet.triageOutput.recommendedSpecialtyKey;
                      if (tab.key === rec || tab.key === 'INTERNAL_MEDICINE') {
                        return true;
                      }
                      if (
                        (rec === 'GASTROENTEROLOGY' ||
                          rec === 'HEPATOBILIARY_SURGERY') &&
                        (tab.key === 'GASTROENTEROLOGY' ||
                          tab.key === 'HEPATOBILIARY_SURGERY')
                      ) {
                        return true;
                      }
                      return tab.key === selectedSpecialtyKey;
                    }).map((tab) => {
                      const isActive = effectiveSpecialtyKey === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setSelectedSpecialtyKey(tab.key)}
                          className={cn(
                            'px-3 py-1.5 rounded-full text-[12px] font-semibold whitespace-nowrap border transition-colors cursor-pointer',
                            isActive
                              ? 'bg-[#133829] text-white border-[#133829]'
                              : 'bg-white text-[#53645C] border-[#E4EAE6] hover:border-[#133829]/40'
                          )}
                        >
                          {language === 'bn' ? tab.labelBn : tab.labelEn}
                        </button>
                      );
                    })}
                  </div>

                  {/* Interactive 8-Division Selector Pill Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#64706A]">
                      <MapPin className="w-3.5 h-3.5 text-[#133829]" />
                      <span>
                        {language === 'bn'
                          ? 'বিভাগ অনুযায়ী বিশেষজ্ঞ চেম্বার:'
                          : 'Select division for chamber details:'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {BD_DIVISIONS.map((div) => {
                        const isCurrent =
                          activeCity.toLowerCase() === div.value.toLowerCase();
                        return (
                          <button
                            key={div.value}
                            type="button"
                            onClick={() => updateMemberCity(div.value)}
                            className={cn(
                              'px-3 py-1 rounded-full text-[12px] font-semibold border transition-colors cursor-pointer',
                              isCurrent
                                ? 'bg-[#133829] text-white border-[#133829]'
                                : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6] hover:text-[#111815]'
                            )}
                          >
                            {language === 'bn' ? div.labelBn : div.labelEn}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {isLoadingSpecialists ? (
                    <div className="py-8 text-center text-[13px] text-[#53645C] flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 text-[#133829] animate-spin" />
                      <span>
                        {language === 'bn'
                          ? `${activeCity} বিভাগের বিশেষজ্ঞ ডাক্তারের তালিকা খোঁজা হচ্ছে...`
                          : `Finding top specialists in ${activeCity}...`}
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {specialists.map((doc) => {
                        const displayName =
                          language === 'bn'
                            ? doc.nameBn || doc.doctor_name || doc.nameEn
                            : doc.doctor_name || doc.nameEn;
                        const displayDesignation =
                          doc.designation && doc.institute
                            ? `${doc.designation} · ${doc.institute}`
                            : language === 'bn'
                              ? doc.designationAndHospitalBn
                              : doc.designationAndHospitalEn;
                        const displayChamber =
                          doc.chamber_name && doc.chamber_address
                            ? doc.chamber_name
                                .toLowerCase()
                                .includes(doc.chamber_address.toLowerCase())
                              ? doc.chamber_name
                              : `${doc.chamber_name}, ${doc.chamber_address}`
                            : language === 'bn'
                              ? doc.chamberNameAndAddressBn
                              : doc.chamberNameAndAddressEn;
                        const displayHours =
                          doc.visiting_hours ||
                          (language === 'bn'
                            ? doc.visitingHoursBn
                            : doc.visitingHoursEn);
                        const phone = doc.appointment_phone || doc.serialPhone;

                        return (
                          <div
                            key={doc.id}
                            className="p-4 rounded-2xl bg-[#F4F6F4] border border-[#E4EAE6] space-y-2.5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <h3 className="text-[15px] font-bold text-[#111815]">
                                  {displayName}
                                </h3>
                                <p className="text-[12px] font-semibold text-[#133829]">
                                  {doc.qualifications}
                                </p>
                                <p className="text-[12px] text-[#53645C]">
                                  {displayDesignation}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {doc.source_url && (
                                  <a
                                    href={doc.source_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EAF0EC] text-[#133829] text-[11px] font-semibold border border-[#133829]/15 hover:bg-[#dce6e0]"
                                  >
                                    <Globe className="w-3 h-3" />
                                    <span>
                                      {language === 'bn' ? 'ডিরেক্টরি' : 'Directory'}
                                    </span>
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </a>
                                )}
                                <span className="px-2.5 py-1 rounded-full bg-white text-[#133829] text-[11px] font-semibold border border-[#E4EAE6]">
                                  {doc.division || doc.city}
                                </span>
                              </div>
                            </div>

                            <div className="text-[12px] text-[#53645C] space-y-0.5 pt-1 border-t border-[#E4EAE6]">
                              <p>
                                <strong className="text-[#111815]">
                                  {language === 'bn' ? 'চেম্বার: ' : 'Chamber: '}
                                </strong>
                                {displayChamber}
                              </p>
                              <p>
                                <strong className="text-[#111815]">
                                  {language === 'bn'
                                    ? 'রোগী দেখার সময়: '
                                    : 'Visiting Hours: '}
                                </strong>
                                {displayHours}
                              </p>
                            </div>

                            {phone && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <a
                                  href={`tel:${phone}`}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#133829] text-white text-[12px] font-semibold hover:bg-[#0e2a1f] transition-colors tabular-nums"
                                >
                                  <Phone className="w-3.5 h-3.5" />
                                  <span>
                                    {language === 'bn'
                                      ? `সিরিয়ালের জন্য কল: ${phone}`
                                      : `Call Chamber for Serial: ${phone}`}
                                  </span>
                                </a>

                                {specialistSource === 'live_web_search' && (
                                  <span className="text-[11px] text-[#53645C] inline-flex items-center gap-1">
                                    <CheckCircle2 className="w-3 h-3 text-[#157F4B]" />
                                    <span>
                                      {language === 'bn'
                                        ? 'অনলাইন ডিরেক্টরি থেকে প্রাপ্ত'
                                        : 'Verified online directory'}
                                    </span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <DoctorCaseSheetModal
              isOpen={isCaseSheetModalOpen}
              onClose={() => setIsCaseSheetModalOpen(false)}
              caseSheet={completedCaseSheet}
              memberProfile={activeMemberProfile}
              language={language}
              onUpdateParticulars={handleUpdateParticularsFromModal}
              onShareCodeSaved={(updatedSheet) => {
                setCompletedCaseSheet(updatedSheet);
                saveCaseSheet(updatedSheet);
              }}
            />
          </motion.div>
        ) : interviewStep === 'INTERVIEW' ? (
          <motion.div
            key="triage-adaptive-interview"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
            className="max-w-3xl mx-auto space-y-5 pb-10 pt-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#53645C] hover:text-[#111815] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>
                  {language === 'bn' ? 'ফিরে যান' : 'Back'}
                </span>
              </button>

              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[#EAF0EC] text-[#133829] text-[12px] font-bold tabular-nums">
                  {language === 'bn'
                    ? `ধাপ ${currentRound} / ৩`
                    : `Step ${currentRound} of 3`}
                </span>
                <button
                  type="button"
                  onClick={handleSkipAndGenerateNow}
                  disabled={isProcessing}
                  className="px-3.5 py-1.5 rounded-full bg-white border border-[#133829] text-[#133829] hover:bg-[#EAF0EC] text-[12px] font-semibold transition-colors cursor-pointer"
                >
                  {language === 'bn'
                    ? 'ফলাফল দেখুন →'
                    : 'Skip to results →'}
                </button>
              </div>
            </div>

            <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#E4EAE6] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12px] font-bold text-[#133829]">
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {language === 'bn'
                      ? 'শনাক্তকৃত লক্ষণসমূহ'
                      : 'Noted symptoms'}
                  </span>
                </div>
                <span className="text-[11px] text-[#53645C] tabular-nums">
                  {activeMemberProfile.name} · {activeMemberProfile.age}y ·{' '}
                  {activeMemberProfile.sex}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {extractedBadges.map((badge, idx) => (
                  <span
                    key={idx}
                    className="px-3 py-1 rounded-full bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold"
                  >
                    {language === 'bn' ? badge.labelBn : badge.labelEn}:{' '}
                    {badge.value}
                  </span>
                ))}
                {activeMemberProfile.conditions.map((cond) => (
                  <span
                    key={cond}
                    className="px-3 py-1 rounded-full bg-[#F4F6F4] text-[#53645C] text-[12px] font-medium border border-[#E4EAE6]"
                  >
                    {cond}
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {currentQuestions.map((q, qIdx) => {
                const pickedValues = selectedAnswersForRound[q.id] || [];
                return (
                  <div
                    key={q.id}
                    className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E4EAE6] shadow-2xs space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-[16px] sm:text-[17px] font-bold text-[#111815] leading-snug">
                        <span className="text-[#133829] mr-1.5 tabular-nums">
                          {qIdx + 1}.
                        </span>
                        {language === 'bn' ? q.questionBn : q.questionEn}
                      </h2>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {q.options.map((opt) => {
                        const isSelected = pickedValues.includes(opt.value);
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => toggleQuestionOption(q.id, opt.value)}
                            className={cn(
                              'px-4 py-2.5 rounded-2xl text-[13px] font-medium border transition-all cursor-pointer select-none',
                              isSelected
                                ? 'bg-[#133829] text-white border-[#133829] font-semibold shadow-2xs'
                                : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6] hover:bg-[#EAF0EC]/70 hover:border-[#133829]/40'
                            )}
                          >
                            {language === 'bn' ? opt.labelBn : opt.labelEn}
                          </button>
                        );
                      })}
                    </div>

                    {q.allowCustomText && (
                      <div className="pt-1">
                        <input
                          type="text"
                          value={customTextForQuestion[q.id] || ''}
                          onChange={(e) =>
                            setCustomTextForQuestion((prev) => ({
                              ...prev,
                              [q.id]: e.target.value,
                            }))
                          }
                          placeholder={
                            language === 'bn'
                              ? 'অন্য কিছু হলে এখানে লিখুন (ঐচ্ছিক)...'
                              : 'Other details (optional)...'
                          }
                          className="w-full px-3.5 py-2 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815] focus:outline-none focus:border-[#133829]"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={handleSkipAndGenerateNow}
                disabled={isProcessing}
                className="py-3.5 px-5 rounded-2xl bg-white border border-[#E4EAE6] text-[#133829] font-semibold text-[14px] hover:bg-[#EAF0EC] transition-colors cursor-pointer"
              >
                {language === 'bn'
                  ? 'এখনই ফলাফল দেখুন'
                  : 'View results now'}
              </button>

              <button
                type="button"
                onClick={handleNextRound}
                disabled={isProcessing}
                className="py-3.5 px-6 rounded-2xl bg-[#133829] hover:bg-[#0e2a1f] text-white font-semibold text-[14px] inline-flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
              >
                <span>
                  {isProcessing
                    ? language === 'bn'
                      ? 'বিশ্লেষণ করা হচ্ছে...'
                      : 'Checking...'
                    : currentRound >= 3
                      ? language === 'bn'
                        ? 'ফলাফল দেখুন'
                        : 'Finish & view results'
                      : language === 'bn'
                        ? 'পরবর্তী'
                        : 'Continue'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="triage-intake"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6 md:space-y-0 md:grid md:grid-cols-12 md:gap-6 lg:gap-8 md:items-start md:pt-2"
          >
            <div className="md:col-span-6 space-y-5">
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <ProfileSelectorPill
                  profiles={profiles}
                  activeProfile={activeProfile}
                  onSelectProfile={setActiveProfileId}
                  language={language}
                />

                <div className="bg-white rounded-full px-3 py-1.5 border border-[#E4EAE6] inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#133829]">
                  <MapPin className="w-3.5 h-3.5 text-[#133829]" />
                  <select
                    aria-label="Select Division"
                    value={activeCity}
                    onChange={(e) => updateMemberCity(e.target.value)}
                    className="bg-transparent text-[#111815] font-semibold focus:outline-none cursor-pointer"
                  >
                    {BD_DIVISIONS.map((div) => (
                      <option key={div.value} value={div.value}>
                        {language === 'bn' ? div.labelBn : div.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <h1 className="text-[34px] lg:text-[42px] leading-[1.12] font-bold tracking-tight text-[#111815] whitespace-pre-line">
                  {language === 'bn'
                    ? 'আপনার কেমন\nলাগছে?'
                    : 'How are\nyou feeling?'}
                </h1>
              </div>

              <div className="space-y-2.5">
                <p className="text-[12px] font-semibold uppercase tracking-wider text-[#64706A]">
                  {language === 'bn'
                    ? 'প্রধান লক্ষণ নির্বাচন করুন'
                    : 'Select primary symptoms'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {SYMPTOM_CHIPS.map((chip) => {
                    const active = selectedSymptoms.includes(chip.id);
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => toggleSymptomChip(chip)}
                        className={cn(
                          'px-4 py-2 rounded-full text-[13px] font-medium whitespace-nowrap border transition-all duration-150 cursor-pointer shrink-0 select-none',
                          active
                            ? 'bg-[#133829] text-white border-[#133829] font-semibold shadow-2xs'
                            : 'bg-white text-[#111815] border-[#E4EAE6] hover:border-[#133829]/40 hover:bg-[#EAF0EC]/50'
                        )}
                      >
                        {language === 'bn' ? chip.labelBn : chip.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white rounded-3xl p-5 border border-[#E4EAE6] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[12px] font-bold text-[#133829]">
                    <Stethoscope className="w-4 h-4" />
                    <span>
                      {language === 'bn'
                        ? `${activeMemberProfile.name} · ${activeMemberProfile.age} বছর · ${activeMemberProfile.sex}`
                        : `${activeMemberProfile.name} · ${activeMemberProfile.age}y · ${activeMemberProfile.sex}`}
                    </span>
                  </div>
                  <a
                    href="/profiles"
                    className="text-[12px] font-semibold text-[#133829] hover:underline"
                  >
                    {language === 'bn' ? 'প্রোফাইল সম্পাদনা' : 'Edit profile'}
                  </a>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {activeMemberProfile.conditions.length > 0 ? (
                    activeMemberProfile.conditions.map((cond) => (
                      <span
                        key={cond}
                        className="px-3 py-1 rounded-full bg-[#EAF0EC] text-[#133829] text-[12px] font-medium"
                      >
                        {translateClinicalTag(cond, language)}
                      </span>
                    ))
                  ) : (
                    <span className="text-[12px] text-[#64706A]">
                      {language === 'bn'
                        ? 'কোনো দীর্ঘমেয়াদী রোগ উল্লেখ করা নেই'
                        : 'No chronic conditions listed'}
                    </span>
                  )}
                  {activeMemberProfile.allergies.map((allergy) => (
                    <span
                      key={allergy}
                      className="px-3 py-1 rounded-full bg-[#FDE2E2] text-[#C53030] text-[12px] font-medium"
                    >
                      {language === 'bn' ? 'অ্যালার্জি: ' : 'Allergy: '}
                      {translateClinicalTag(allergy, language)}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="md:col-span-6 space-y-4 bg-white p-4 sm:p-6 rounded-3xl border border-[#E4EAE6] shadow-2xs">
              <div className="space-y-2">
                <label className="block text-[12px] font-semibold uppercase tracking-wider text-[#64706A]">
                  {language === 'bn'
                    ? 'বিস্তারিত লক্ষণ বলুন বা লিখুন'
                    : 'Describe symptoms or duration'}
                </label>
                <VoiceSymptomBar
                  value={symptomsText}
                  onChange={setSymptomsText}
                  audioBase64={audioBase64}
                  audioMimeType={audioMimeType}
                  onAudioChange={(b64, mime) => {
                    setAudioBase64(b64);
                    setAudioMimeType(mime);
                  }}
                  language={language}
                  showSymptomPills={false}
                  placeholder={
                    language === 'bn'
                      ? 'আপনার লক্ষণ লিখুন বা বলুন...'
                      : 'Describe how you feel...'
                  }
                />
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3.5 px-4 rounded-2xl border border-dashed border-[#C8D4CE] bg-[#F4F6F4] hover:bg-[#EAF0EC]/60 hover:border-[#133829]/40 transition-all duration-150 flex items-center justify-center gap-2 text-[13px] font-medium text-[#53645C] cursor-pointer"
                >
                  <FilePlus className="w-4 h-4 text-[#133829]" />
                  <span>
                    {language === 'bn'
                      ? '+ ল্যাব রিপোর্ট যোগ করুন (ঐচ্ছিক)'
                      : '+ Add lab report (optional)'}
                  </span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => {
                    void handleLabFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                {labImages.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {labImages.map((img) => (
                      <div
                        key={img.id}
                        className="relative w-14 h-14 rounded-xl overflow-hidden border border-[#E4EAE6] bg-white shrink-0"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.previewUrl}
                          alt="Lab sheet"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setLabImages((prev) =>
                              prev.filter((item) => item.id !== img.id)
                            )
                          }
                          className="absolute top-1 right-1 w-4 h-4 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  disabled={!canStartInterview || isProcessing}
                  onClick={handleStartAdaptiveCheckup}
                  className={cn(
                    'w-full py-4 px-5 rounded-2xl text-[15px] font-semibold flex items-center justify-center gap-2 transition-all duration-150',
                    canStartInterview && !isProcessing
                      ? 'bg-[#133829] text-white cursor-pointer hover:bg-[#0e2a1f] shadow-xs'
                      : 'bg-[#DCE2DF] text-[#53645C] cursor-not-allowed'
                  )}
                >
                  <span>
                    {isProcessing
                      ? language === 'bn'
                        ? 'বিশ্লেষণ করা হচ্ছে...'
                        : 'Checking...'
                      : language === 'bn'
                        ? 'লক্ষণ যাচাই করুন'
                        : 'Check symptoms'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </GlassContainer>
  );
}
