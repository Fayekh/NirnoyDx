'use client';

import React, { useRef, useState, useEffect } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  FilePlus,
  FileText,
  FlaskConical,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Video,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  GlassContainer,
  ProfileSelectorPill,
} from '@/components/ui/liquid-glass';
import { VoiceSymptomBar } from '@/components/intake/voice-symptom-bar';
import { DoctorCaseSheetModal } from '@/components/triage/DoctorCaseSheetModal';
import { DoctorBangladeshSection } from '@/components/triage/DoctorBangladeshSection';
import { RegionalHealthNoticeBanner } from '@/components/triage/RegionalHealthNoticeBanner';
import { DivisionSelector } from '@/components/ui/DivisionSelector';
import { QuickProfileModal } from '@/components/QuickProfileModal';
import { ClinicalWaitLoader } from '@/components/ClinicalWaitLoader';
import { ProfileAttributionPill } from '@/components/ui/ProfileAttributionPill';
import { usePatientStore } from '@/hooks/use-patient-store';
import {
  compressMedicalImageFile,
  compressMedicalImages,
  detectSupportedVideoMimeType,
  ensureJsonPayloadUnderLimit,
  validateCombinedPayloadSize,
  validateUploadFileCandidate,
} from '@/lib/media-preprocessor';
import { safeSessionStorage } from '@/lib/safe-storage';
import {
  sanitizeClinicalText,
  translateClinicalTag,
} from '@/lib/medex-normalizer';
import {
  caseSheetToClinicalAuditResponse,
  createEmptyHpiStructured,
  detectSilentVideoCheckTrigger,
  formatRephrasedSymptomsSummary,
  generateTriageAndCaseSheet,
  normalizeToMemberProfile,
  rephraseAndEnsureChiefComplaints,
  runDeterministicAdaptiveTriageStep,
  translateClinicalAssumptionBn,
  translateSymptomPhraseBn,
} from '@/lib/clinical-triage-engine';
import { normalizeDoctorBangladeshCitySlug } from '@/lib/doctor-bangladesh-engine';
import { saveOfflineVerdict } from '@/lib/offline-cache';
import type {
  ChiefComplaintEntry,
  ClinicalCaseSheet,
  ClinicalTriageResponsePayload,
  ExtractedEntityBadge,
  ExtractedLabReportValue,
  HPIStructured,
  MedicineReactionAlert,
  SilentVideoAttachment,
  TapChipQuestion,
  TriageAnswerSubmission,
  TriagePhotoAttachment,
  VisualClinicalFinding,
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
    samplePhraseEn: 'Pain in the right upper abdomen',
    samplePhraseBn: 'পেটের ডান দিকে উপরিভাগে ব্যথা',
  },
  {
    id: 'fever',
    labelEn: 'Fever',
    labelBn: 'জ্বর',
    samplePhraseEn: 'Fever',
    samplePhraseBn: 'জ্বর',
  },
  {
    id: 'stomach',
    labelEn: 'Stomach burning / gas',
    labelBn: 'পেট জ্বালাপোড়া / গ্যাস',
    samplePhraseEn: 'Burning pain and gas in upper stomach',
    samplePhraseBn: 'পেটের উপরিভাগে জ্বালাপোড়া ও গ্যাস',
  },
  {
    id: 'skin_rash',
    labelEn: 'Skin rash / itching',
    labelBn: 'ত্বকে র‍্যাশ বা চুলকানি',
    samplePhraseEn: 'Skin rash and itching',
    samplePhraseBn: 'ত্বকে র‍্যাশ ও চুলকানি',
  },
  {
    id: 'cough',
    labelEn: 'Cough & cold',
    labelBn: 'কাশি ও সর্দি',
    samplePhraseEn: 'Cough and cold',
    samplePhraseBn: 'কাশি ও সর্দি',
  },
  {
    id: 'headache',
    labelEn: 'Headache',
    labelBn: 'মাথাব্যথা',
    samplePhraseEn: 'Headache',
    samplePhraseBn: 'মাথাব্যথা',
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
    samplePhraseEn: 'Nausea and vomiting',
    samplePhraseBn: 'বমি ভাব ও বমি',
  },
];

export default function TriagePage() {
  const {
    profiles,
    activeProfile,
    activeMemberProfile,
    hasConfiguredProfile,
    setActiveProfileId,
    upsertProfile,
    autoEnrichProfile,
    updateMemberCity,
    saveCaseSheet,
    deleteCaseSheet,
    saveScanToHistory,
    language,
    setPageWash,
  } = usePatientStore();

  const [isQuickProfileOpen, setIsQuickProfileOpen] = useState(false);
  const [pendingStartAfterProfile, setPendingStartAfterProfile] =
    useState(false);

  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [symptomsText, setSymptomsText] = useState('');
  const [informantChoice, setInformantChoice] =
    useState<string>('Self (Patient)');
  const [patientMainConcern, setPatientMainConcern] = useState<string>('');
  const [grantedPermissionQuestions, setGrantedPermissionQuestions] = useState<
    Record<string, boolean>
  >({});
  const [audioBase64, setAudioBase64] = useState<string | undefined>(undefined);
  const [audioMimeType, setAudioMimeType] = useState<string | undefined>(
    undefined
  );
  const [labImages, setLabImages] = useState<CompressedMedicalImage[]>([]);
  const [isCompressingPhotos, setIsCompressingPhotos] = useState(false);
  const [replacingPhotoId, setReplacingPhotoId] = useState<string | null>(null);

  // Conditional 8-Second Silent Camera Check State
  const [silentVideo, setSilentVideo] = useState<SilentVideoAttachment | null>(
    null
  );
  const [isRecordingSilentVideo, setIsRecordingSilentVideo] = useState(false);
  const [silentVideoCountdown, setSilentVideoCountdown] = useState<number>(8);
  const [silentVideoError, setSilentVideoError] = useState<string | null>(null);
  const [cameraUnsupportedOrDenied, setCameraUnsupportedOrDenied] =
    useState<boolean>(false);
  const [uploadSizeError, setUploadSizeError] = useState<string | null>(null);
  const [irrelevantPhotoNotice, setIrrelevantPhotoNotice] = useState<
    string | null
  >(null);
  const [irrelevantRetryState, setIrrelevantRetryState] = useState<{
    messageEn: string;
    messageBn: string;
  } | null>(null);
  const [skippedPhotoCountNotice, setSkippedPhotoCountNotice] =
    useState<number>(0);
  const [roundNetworkError, setRoundNetworkError] = useState<{
    targetRound: number;
    roundAnswers: TriageAnswerSubmission[];
    forceComplete: boolean;
  } | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);

  // Adaptive Interview State (Step 3 & Step 4)
  const [interviewStep, setInterviewStep] = useState<
    'INTAKE' | 'INTERVIEW' | 'RESULT'
  >('INTAKE');
  const [currentRound, setCurrentRound] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [triageStageIndex, setTriageStageIndex] = useState<number>(0);
  const triageStageTimersRef = useRef<number[]>([]);

  const clearTriageStageTimers = () => {
    triageStageTimersRef.current.forEach((id) => window.clearTimeout(id));
    triageStageTimersRef.current = [];
  };

  useEffect(() => {
    return () => {
      triageStageTimersRef.current.forEach((id) => window.clearTimeout(id));
      triageStageTimersRef.current = [];
    };
  }, []);
  const [extractedBadges, setExtractedBadges] = useState<
    ExtractedEntityBadge[]
  >([]);
  const [accumulatedChiefComplaints, setAccumulatedChiefComplaints] = useState<
    ChiefComplaintEntry[]
  >([]);
  const [accumulatedStatement, setAccumulatedStatement] = useState<string>('');
  const [accumulatedHPI, setAccumulatedHPI] = useState<HPIStructured>(
    createEmptyHpiStructured
  );
  const [accumulatedAnsweredFields, setAccumulatedAnsweredFields] = useState<
    string[]
  >([]);
  const [accumulatedVisualFindings, setAccumulatedVisualFindings] = useState<
    VisualClinicalFinding[]
  >([]);
  const [accumulatedLabValues, setAccumulatedLabValues] = useState<
    ExtractedLabReportValue[]
  >([]);
  const [accumulatedMedicineReaction, setAccumulatedMedicineReaction] =
    useState<MedicineReactionAlert | null>(null);
  const [accumulatedPrescriptionMeds, setAccumulatedPrescriptionMeds] =
    useState<string[]>([]);
  const [accumulatedPadDiagnosis, setAccumulatedPadDiagnosis] =
    useState<string>('');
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
  const [isCaseSheetModalOpen, setIsCaseSheetModalOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceFileInputRef = useRef<HTMLInputElement>(null);
  const sessionRestoredRef = useRef<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);

  const activeCitySlug = normalizeDoctorBangladeshCitySlug(
    activeMemberProfile.preferredCitySlug ||
      activeMemberProfile.backgroundVault.city ||
      activeMemberProfile.preferredDivision ||
      'rajshahi'
  );

  // Contextual Top Wash based on completed triage urgency
  useEffect(() => {
    if (interviewStep !== 'RESULT' || !completedCaseSheet) {
      setPageWash('none');
      return;
    }
    const urg = completedCaseSheet.triageOutput.urgency;
    setPageWash(urg === 'RED' ? 'rose' : urg === 'GREEN' ? 'green' : 'amber');
  }, [interviewStep, completedCaseSheet, setPageWash]);

  // Clean up any active camera stream on unmount
  useEffect(() => {
    return () => {
      if (countdownIntervalRef.current) {
        window.clearInterval(countdownIntervalRef.current);
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Restore in-progress Check-Up session from sessionStorage if interrupted
  useEffect(() => {
    if (sessionRestoredRef.current || typeof window === 'undefined') return;
    sessionRestoredRef.current = true;
    const timer = window.setTimeout(() => {
      try {
        const savedRaw = safeSessionStorage.getItem('nirnoydx_triage_session_v1');
        if (!savedRaw) return;
        const saved = JSON.parse(savedRaw);
        if (saved && saved.interviewStep === 'INTERVIEW' && saved.currentRound >= 1) {
          setInterviewStep('INTERVIEW');
          setCurrentRound(saved.currentRound);
          setSymptomsText(saved.symptomsText || '');
          setSelectedSymptoms(Array.isArray(saved.selectedSymptoms) ? saved.selectedSymptoms : []);
          setInformantChoice(saved.informantChoice || 'Self (Patient)');
          setPatientMainConcern(saved.patientMainConcern || '');
          setExtractedBadges(Array.isArray(saved.extractedBadges) ? saved.extractedBadges : []);
          setAccumulatedChiefComplaints(
            Array.isArray(saved.accumulatedChiefComplaints)
              ? saved.accumulatedChiefComplaints
              : []
          );
          setAccumulatedStatement(saved.accumulatedStatement || '');
          if (saved.accumulatedHPI) setAccumulatedHPI(saved.accumulatedHPI);
          setAccumulatedAnsweredFields(
            Array.isArray(saved.accumulatedAnsweredFields)
              ? saved.accumulatedAnsweredFields
              : []
          );
          setAccumulatedVisualFindings(
            Array.isArray(saved.accumulatedVisualFindings)
              ? saved.accumulatedVisualFindings
              : []
          );
          setAccumulatedLabValues(
            Array.isArray(saved.accumulatedLabValues) ? saved.accumulatedLabValues : []
          );
          if (saved.accumulatedMedicineReaction) {
            setAccumulatedMedicineReaction(saved.accumulatedMedicineReaction);
          }
          if (Array.isArray(saved.accumulatedPrescriptionMeds)) {
            setAccumulatedPrescriptionMeds(saved.accumulatedPrescriptionMeds);
          }
          if (saved.accumulatedPadDiagnosis) {
            setAccumulatedPadDiagnosis(saved.accumulatedPadDiagnosis);
          }
          setCurrentQuestions(
            Array.isArray(saved.currentQuestions) ? saved.currentQuestions : []
          );
          setSelectedAnswersForRound(saved.selectedAnswersForRound || {});
          setCustomTextForQuestion(saved.customTextForQuestion || {});
        }
      } catch {
        // Ignore corrupt sessionStorage state
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Persist in-progress Check-Up interview answers in sessionStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (interviewStep === 'INTERVIEW') {
        safeSessionStorage.setItem(
          'nirnoydx_triage_session_v1',
          JSON.stringify({
            interviewStep,
            currentRound,
            symptomsText,
            selectedSymptoms,
            informantChoice,
            patientMainConcern,
            extractedBadges,
            accumulatedChiefComplaints,
            accumulatedStatement,
            accumulatedHPI,
            accumulatedAnsweredFields,
            accumulatedVisualFindings,
            accumulatedLabValues,
            accumulatedMedicineReaction,
            accumulatedPrescriptionMeds,
            accumulatedPadDiagnosis,
            currentQuestions,
            selectedAnswersForRound,
            customTextForQuestion,
          })
        );
      } else {
        safeSessionStorage.removeItem('nirnoydx_triage_session_v1');
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [
    interviewStep,
    currentRound,
    symptomsText,
    selectedSymptoms,
    informantChoice,
    patientMainConcern,
    extractedBadges,
    accumulatedChiefComplaints,
    accumulatedStatement,
    accumulatedHPI,
    accumulatedAnsweredFields,
    accumulatedVisualFindings,
    accumulatedLabValues,
    accumulatedMedicineReaction,
    accumulatedPrescriptionMeds,
    accumulatedPadDiagnosis,
    currentQuestions,
    selectedAnswersForRound,
    customTextForQuestion,
  ]);

  const selectedSymptomPhrases = selectedSymptoms
    .map((id) => SYMPTOM_CHIPS.find((c) => c.id === id))
    .filter((c): c is SymptomChip => Boolean(c))
    .map((c) => `${c.samplePhraseEn} ${c.samplePhraseBn}`);

  const silentVideoTrigger = detectSilentVideoCheckTrigger(
    symptomsText,
    selectedSymptomPhrases
  );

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

  // Multi-Photo Upload (Up to 5 Photos per Check-Up) with eager client blur/glare & WebP compression on selection
  const handleLabFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadSizeError(null);
    setIrrelevantPhotoNotice(null);
    const remainingSlots = Math.max(0, 5 - labImages.length);
    if (remainingSlots === 0) return;
    const candidates = Array.from(files).slice(0, remainingSlots);
    for (const file of candidates) {
      const check = validateUploadFileCandidate(file, language);
      if (!check.valid) {
        setUploadSizeError(check.errorMessage || null);
        return;
      }
    }
    setIsCompressingPhotos(true);
    try {
      const compressed = await compressMedicalImages(candidates, remainingSlots);
      const nextList = [...labImages, ...compressed].slice(0, 5);
      const payloadCheck = validateCombinedPayloadSize(
        nextList,
        silentVideo?.base64Data,
        language
      );
      if (!payloadCheck.valid) {
        setUploadSizeError(payloadCheck.errorMessage || null);
        return;
      }
      setLabImages(nextList);
    } finally {
      setIsCompressingPhotos(false);
    }
  };

  const handleReplaceSinglePhoto = async (files: FileList | null) => {
    if (!files || files.length === 0 || !replacingPhotoId) return;
    setUploadSizeError(null);
    setIrrelevantPhotoNotice(null);
    const candidate = files[0];
    const check = validateUploadFileCandidate(candidate, language);
    if (!check.valid) {
      setReplacingPhotoId(null);
      setUploadSizeError(check.errorMessage || null);
      return;
    }
    const targetId = replacingPhotoId;
    setReplacingPhotoId(null);
    setIsCompressingPhotos(true);
    try {
      const replacement = await compressMedicalImageFile(candidate);
      const nextList = labImages.map((item) =>
        item.id === targetId ? replacement : item
      );
      const payloadCheck = validateCombinedPayloadSize(
        nextList,
        silentVideo?.base64Data,
        language
      );
      if (!payloadCheck.valid) {
        setUploadSizeError(payloadCheck.errorMessage || null);
        return;
      }
      setLabImages(nextList);
    } finally {
      setIsCompressingPhotos(false);
    }
  };

  const stopSilentVideoStream = () => {
    if (countdownIntervalRef.current) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setIsRecordingSilentVideo(false);
  };

  const startSilentVideoRecording = async () => {
    setSilentVideoError(null);
    setUploadSizeError(null);
    const supportedMime = detectSupportedVideoMimeType();
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      !supportedMime
    ) {
      setCameraUnsupportedOrDenied(true);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640, max: 640 },
          height: { ideal: 480, max: 480 },
          facingMode: 'user',
        },
        audio: false,
      });

      mediaStreamRef.current = stream;
      setIsRecordingSilentVideo(true);
      setSilentVideoCountdown(8);

      window.setTimeout(() => {
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
          void videoPreviewRef.current.play().catch(() => {});
        }
      }, 60);

      const recorder = new MediaRecorder(stream, {
        mimeType: supportedMime,
        videoBitsPerSecond: 250000,
      });
      mediaRecorderRef.current = recorder;

      const normalizedMime: 'video/webm' | 'video/mp4' = supportedMime.includes(
        'mp4'
      )
        ? 'video/mp4'
        : 'video/webm';

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: normalizedMime });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          const base64Data = dataUrl.includes(',')
            ? dataUrl.split(',')[1]
            : '';
          if (base64Data) {
            const payloadCheck = validateCombinedPayloadSize(
              labImages,
              base64Data,
              language
            );
            if (!payloadCheck.valid) {
              setUploadSizeError(payloadCheck.errorMessage || null);
              return;
            }
            setSilentVideo({
              base64Data,
              mimeType: normalizedMime,
              durationSeconds: 8,
              checkType: silentVideoTrigger.checkType,
              fps: silentVideoTrigger.fps,
            });
          }
        };
        reader.readAsDataURL(blob);
        stopSilentVideoStream();
      };

      recorder.start(250);

      let secondsLeft = 8;
      countdownIntervalRef.current = window.setInterval(() => {
        secondsLeft -= 1;
        setSilentVideoCountdown(Math.max(0, secondsLeft));
        if (secondsLeft <= 0) {
          if (mediaRecorderRef.current?.state === 'recording') {
            mediaRecorderRef.current.stop();
          }
        }
      }, 1000);
    } catch {
      stopSilentVideoStream();
      setCameraUnsupportedOrDenied(true);
    }
  };

  // Input Validation: Require either 3+ characters of symptom text, a selected symptom chip, voice audio, or at least 1 valid photo
  const canStartInterview =
    selectedSymptoms.length > 0 ||
    symptomsText.trim().length >= 3 ||
    Boolean(audioBase64) ||
    labImages.length > 0;

  const buildCombinedInitialStatement = () => {
    const text = symptomsText.trim();
    const selectedLabels = selectedSymptoms
      .map((id) => SYMPTOM_CHIPS.find((c) => c.id === id))
      .filter((c): c is SymptomChip => Boolean(c))
      .filter(
        (c) =>
          !text.toLowerCase().includes(c.samplePhraseEn.toLowerCase()) &&
          !text.toLowerCase().includes(c.samplePhraseBn.toLowerCase()) &&
          !text.toLowerCase().includes(c.labelEn.toLowerCase())
      )
      .map((c) => (language === 'bn' ? c.labelBn : c.labelEn));
    const parts = [text, ...selectedLabels].filter(Boolean);
    const combined = Array.from(new Set(parts)).join('. ');
    return combined || accumulatedStatement;
  };

  const processTriageApiResult = (
    payload: ClinicalTriageResponsePayload,
    statement: string,
    forceDone: boolean
  ) => {
    const resolvedVisualFindings =
      payload.visualFindings || accumulatedVisualFindings;
    const resolvedLabValues =
      payload.extractedLabValues || accumulatedLabValues;
    const ensuredComplaints = rephraseAndEnsureChiefComplaints({
      statement,
      chiefComplaints:
        payload.chiefComplaints && payload.chiefComplaints.length > 0
          ? payload.chiefComplaints
          : accumulatedChiefComplaints,
      hpi: payload.hpiStructured,
      visualFindings: resolvedVisualFindings,
      extractedLabValues: resolvedLabValues,
      hasVoiceAudio: Boolean(audioBase64),
      hasPhotos: labImages.length > 0,
    });

    setExtractedBadges(payload.extractedEntityBadges || []);
    setAccumulatedChiefComplaints(ensuredComplaints);
    if (statement.trim()) {
      setAccumulatedStatement(statement.trim());
    } else if (!accumulatedStatement && ensuredComplaints.length > 0) {
      setAccumulatedStatement(
        formatRephrasedSymptomsSummary(ensuredComplaints, 'en')
      );
    }
    setAccumulatedHPI(payload.hpiStructured);
    setAccumulatedAnsweredFields(payload.answeredFields || []);
    if (payload.visualFindings) {
      setAccumulatedVisualFindings(payload.visualFindings);
    }
    if (payload.extractedLabValues) {
      setAccumulatedLabValues(payload.extractedLabValues);
    }
    if (payload.medicineReactionAlert !== undefined) {
      setAccumulatedMedicineReaction(payload.medicineReactionAlert);
    }

    // Early hard-stop for Check-Up when all uploaded photos are irrelevant and no symptom text/voice exists
    const isHardIrrelevant =
      payload.inputStatus === 'IRRELEVANT' ||
      Boolean(payload.isIrrelevant) ||
      (Boolean(payload.isIrrelevantPhoto) && !statement.trim() && !audioBase64);

    if (isHardIrrelevant) {
      setCompletedCaseSheet(null);
      setCurrentQuestions([]);
      setExtractedBadges([]);
      setSkippedPhotoCountNotice(0);
      setIrrelevantRetryState({
        messageEn:
          payload.userMessageEn ||
          payload.irrelevantPhotoWarningEn ||
          "We couldn't find any medical symptom, affected area, or test report in this photo. Please upload a clearer medical photo or describe how you're feeling.",
        messageBn:
          payload.userMessageBn ||
          payload.irrelevantPhotoWarningBn ||
          'এই ছবিতে কোনো শারীরিক লক্ষণ, আক্রান্ত স্থান বা টেস্ট রিপোর্ট পাওয়া যায়নি। অনুগ্রহ করে পরিষ্কার ছবি দিন অথবা আপনার সমস্যাটি লিখে জানান।',
      });
      setIrrelevantPhotoNotice(null);
      return;
    }

    setIrrelevantRetryState(null);
    setSkippedPhotoCountNotice(
      typeof payload.skippedPhotoCount === 'number' &&
        payload.skippedPhotoCount > 0
        ? payload.skippedPhotoCount
        : 0
    );

    if (payload.isIrrelevantPhoto) {
      setIrrelevantPhotoNotice(
        language === 'bn'
          ? payload.irrelevantPhotoWarningBn ||
              'এই ছবিতে কোনো ঔষধ, রিপোর্ট বা শারীরিক লক্ষণ পাওয়া যায়নি। অনুগ্রহ করে আপনার প্রেসক্রিপশন, ঔষধের পাতা বা আক্রান্ত স্থানের পরিষ্কার ছবি আপলোড করুন।'
          : payload.irrelevantPhotoWarningEn ||
              "We couldn't find any medicine, report, or symptom in this photo. Please upload a clear photo of your prescription, medicine strip, or affected area."
      );
    } else {
      setIrrelevantPhotoNotice(null);
    }

    const resolvedPrescriptionMeds =
      payload.extractedPrescriptionMedicines &&
      payload.extractedPrescriptionMedicines.length > 0
        ? payload.extractedPrescriptionMedicines
        : accumulatedPrescriptionMeds;
    const resolvedPadDiagnosis =
      payload.doctorDiagnosisOnPad || accumulatedPadDiagnosis;

    if (resolvedPrescriptionMeds.length > 0) {
      setAccumulatedPrescriptionMeds(resolvedPrescriptionMeds);
    }
    if (resolvedPadDiagnosis) {
      setAccumulatedPadDiagnosis(resolvedPadDiagnosis);
    }

    // Step 5: Auto-save discovered permanent profile facts (including newly read test report values)
    if (payload.profileAutoUpdates) {
      const addedFields = autoEnrichProfile(
        activeMemberProfile.id,
        payload.profileAutoUpdates
      );
      if (addedFields.length > 0) {
        const memberName = activeMemberProfile.name || 'Patient';
        setProfileSavedToast(
          language === 'bn'
            ? `${memberName}-এর প্রোফাইলে তথ্য সংরক্ষিত হয়েছে`
            : `Saved to ${memberName}'s profile`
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
      const uploadedPhotoThumbnails = labImages
        .slice(0, 5)
        .map((img) => img.base64DataUrl || img.previewUrl);

      const baseSheet =
        payload.caseSheet ||
        generateTriageAndCaseSheet(
          activeMemberProfile,
          statement,
          ensuredComplaints,
          payload.hpiStructured,
          payload.redFlagShortCircuit,
          payload.answeredFields || [],
          {
            uploadedPhotoThumbnails:
              uploadedPhotoThumbnails.length > 0
                ? uploadedPhotoThumbnails
                : undefined,
            visualFindings: resolvedVisualFindings,
            extractedLabValues: resolvedLabValues,
            medicineReactionAlert:
              payload.medicineReactionAlert ?? accumulatedMedicineReaction,
            extractedPrescriptionMedicines:
              resolvedPrescriptionMeds.length > 0
                ? resolvedPrescriptionMeds
                : undefined,
            doctorDiagnosisOnPad: resolvedPadDiagnosis || undefined,
          }
        );

      const finalSheetComplaints = rephraseAndEnsureChiefComplaints({
        statement: statement || baseSheet.patientStatement,
        chiefComplaints:
          baseSheet.chiefComplaints && baseSheet.chiefComplaints.length > 0
            ? baseSheet.chiefComplaints
            : ensuredComplaints,
        hpi: baseSheet.hpiStructured || payload.hpiStructured,
        visualFindings: baseSheet.visualFindings || resolvedVisualFindings,
        extractedLabValues: baseSheet.extractedLabValues || resolvedLabValues,
        hasVoiceAudio: Boolean(audioBase64),
        hasPhotos: labImages.length > 0,
      });

      const rephrasedSummaryEn = formatRephrasedSymptomsSummary(
        finalSheetComplaints,
        'en'
      );

      const sheet: ClinicalCaseSheet = {
        ...baseSheet,
        chiefComplaints: finalSheetComplaints,
        uploadedPhotoThumbnails:
          baseSheet.uploadedPhotoThumbnails ||
          (uploadedPhotoThumbnails.length > 0
            ? uploadedPhotoThumbnails
            : undefined),
        visualFindings:
          baseSheet.visualFindings ||
          payload.visualFindings ||
          (accumulatedVisualFindings.length > 0
            ? accumulatedVisualFindings
            : undefined),
        extractedLabValues:
          baseSheet.extractedLabValues ||
          payload.extractedLabValues ||
          (accumulatedLabValues.length > 0 ? accumulatedLabValues : undefined),
        medicineReactionAlert:
          baseSheet.medicineReactionAlert ??
          payload.medicineReactionAlert ??
          accumulatedMedicineReaction,
        extractedPrescriptionMedicines:
          baseSheet.extractedPrescriptionMedicines ||
          (resolvedPrescriptionMeds.length > 0
            ? resolvedPrescriptionMeds
            : undefined),
        doctorDiagnosisOnPad:
          baseSheet.doctorDiagnosisOnPad || resolvedPadDiagnosis || undefined,
        patientStatement:
          statement.trim() ||
          baseSheet.patientStatement ||
          rephrasedSummaryEn,
        triageOutput: {
          ...baseSheet.triageOutput,
          questionsForDoctorEn:
            baseSheet.triageOutput.questionsForDoctorEn?.length
              ? baseSheet.triageOutput.questionsForDoctorEn
              : payload.questionsForDoctorEn,
          questionsForDoctorBn:
            baseSheet.triageOutput.questionsForDoctorBn?.length
              ? baseSheet.triageOutput.questionsForDoctorBn
              : payload.questionsForDoctorBn,
        },
        usedProfileContext:
          baseSheet.usedProfileContext && baseSheet.usedProfileContext.length > 0
            ? baseSheet.usedProfileContext
            : payload.usedProfileContext && payload.usedProfileContext.length > 0
              ? payload.usedProfileContext
              : undefined,
      };

      setCompletedCaseSheet(sheet);
      saveCaseSheet(sheet);
      const symptomTitle = formatRephrasedSymptomsSummary(
        sheet.chiefComplaints,
        'en'
      );
      const statedSummary =
        sheet.patientStatement &&
        sheet.patientStatement.toLowerCase() !== symptomTitle.toLowerCase()
          ? `${sheet.patientStatement} — ${symptomTitle}`
          : symptomTitle || sheet.patientStatement;
      const triageAuditReport = caseSheetToClinicalAuditResponse(
        sheet,
        activeProfile
      );
      void saveOfflineVerdict(
        sheet.id,
        activeMemberProfile.name,
        triageAuditReport as any
      );
      saveScanToHistory({
        id: sheet.id,
        timestamp: sheet.examinedAt,
        profileId: activeMemberProfile.id,
        profileName: activeMemberProfile.name,
        mode: 'SYMPTOM_TRIAGE',
        verdict:
          sheet.triageOutput.urgency === 'RED'
            ? 'HIGH_RISK_ALERT'
            : sheet.triageOutput.urgency === 'GREEN'
              ? 'ALL_CLEAR'
              : 'NEEDS_DOCTOR_REVIEW',
        summaryBn:
          statedSummary || sheet.triageOutput.urgencyHeadlineBn,
        summaryEn:
          statedSummary || sheet.triageOutput.urgencyHeadlineEn,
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
    forceComplete: boolean,
    overrideProfile?: typeof activeMemberProfile
  ) => {
    if (isSubmittingRef.current) return;

    setUploadSizeError(null);
    setRoundNetworkError(null);

    const payloadCheck = validateCombinedPayloadSize(
      labImages,
      silentVideo?.base64Data,
      language
    );
    if (!payloadCheck.valid) {
      setUploadSizeError(payloadCheck.errorMessage || null);
      return;
    }

    isSubmittingRef.current = true;
    clearTriageStageTimers();
    setTriageStageIndex(0);
    setIsProcessing(true);
    const statement = buildCombinedInitialStatement();
    const effectiveMemberProfile = overrideProfile || activeMemberProfile;

    const photoAttachments: TriagePhotoAttachment[] = labImages
      .slice(0, 5)
      .map((img) => ({
        id: img.id,
        base64Data:
          img.base64Data ||
          (img.base64DataUrl?.includes(',')
            ? img.base64DataUrl.split(',')[1]
            : '') ||
          '',
        mimeType: img.mimeType || 'image/webp',
      }));

    const buildRequestBody = (fittedPhotos: TriagePhotoAttachment[]) => ({
      memberProfile: effectiveMemberProfile,
      initialStatement: statement,
      symptomsText: statement,
      informant: informantChoice,
      patientMainConcern: patientMainConcern.trim() || undefined,
      currentRound: targetRound,
      forceComplete,
      accumulatedState:
        targetRound > 0
          ? {
              chiefComplaints: accumulatedChiefComplaints,
              hpiStructured: accumulatedHPI,
              answeredFields: accumulatedAnsweredFields,
              visualFindings: accumulatedVisualFindings,
              extractedLabValues: accumulatedLabValues,
              medicineReactionAlert: accumulatedMedicineReaction,
              extractedPrescriptionMedicines: accumulatedPrescriptionMeds,
              doctorDiagnosisOnPad: accumulatedPadDiagnosis || undefined,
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
      photos:
        targetRound === 0 && fittedPhotos.length > 0
          ? fittedPhotos
          : undefined,
      silentVideo:
        targetRound === 0 && silentVideo ? silentVideo : undefined,
      language,
      uiLang: language,
    });

    const requestBody = buildRequestBody(photoAttachments);

    const controller = new AbortController();
    const timeoutMs = 60000;
    const timerId = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const jsonCheck = await ensureJsonPayloadUnderLimit({
        photos: targetRound === 0 ? photoAttachments : [],
        buildBody: (fitted) =>
          buildRequestBody(
            targetRound === 0 ? (fitted as TriagePhotoAttachment[]) : []
          ),
      });

      if (!jsonCheck.ok) {
        setUploadSizeError(
          language === 'bn'
            ? jsonCheck.errorBn ||
                'ফাইলের আকার অনেক বড়। অনুগ্রহ করে সর্বোচ্চ ১২টি ছবি বা ৮ সেকেন্ডের ছোট ভিডিও আপলোড করুন।'
            : jsonCheck.errorEn ||
                'File is too large. Please upload up to 12 photos or a short 8-second clip.'
        );
        return;
      }

      // Stage 1: Reviewing your symptoms & reports
      setTriageStageIndex(1);
      triageStageTimersRef.current.push(
        window.setTimeout(
          () => setTriageStageIndex((prev) => Math.max(prev, 2)),
          2200
        ),
        window.setTimeout(
          () => setTriageStageIndex((prev) => Math.max(prev, 3)),
          4800
        )
      );

      const res = await fetch('/api/clinical-triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: jsonCheck.jsonBody,
        signal: controller.signal,
      });

      if (res.status === 413) {
        const errData = await res.json().catch(() => ({}));
        setUploadSizeError(
          language === 'bn'
            ? errData.errorBn ||
                'ফাইলের আকার অনেক বড়। অনুগ্রহ করে সর্বোচ্চ ১২টি ছবি বা ৮ সেকেন্ডের ছোট ভিডিও আপলোড করুন।'
            : errData.errorEn ||
                'File is too large. Please upload up to 12 photos or a short 8-second clip.'
        );
        return;
      }

      if (res.ok) {
        setTriageStageIndex(3);
        const data = (await res.json()) as ClinicalTriageResponsePayload;
        processTriageApiResult(data, statement, forceComplete);
        return;
      }

      const fallback = runDeterministicAdaptiveTriageStep(requestBody);
      processTriageApiResult(fallback, statement, forceComplete);
    } catch {
      // Network drop on Round 1–3: allow mid-interview Retry without losing answers or photos
      if (targetRound >= 1 && !forceComplete) {
        setRoundNetworkError({
          targetRound,
          roundAnswers,
          forceComplete,
        });
        return;
      }
      const fallback = runDeterministicAdaptiveTriageStep(requestBody);
      processTriageApiResult(fallback, statement, forceComplete);
    } finally {
      window.clearTimeout(timerId);
      clearTriageStageTimers();
      isSubmittingRef.current = false;
      setIsProcessing(false);
    }
  };

  const handleRetryFailedRound = async () => {
    if (!roundNetworkError || isSubmittingRef.current || isProcessing) return;
    await executeClinicalTriageRound(
      roundNetworkError.targetRound,
      roundNetworkError.roundAnswers,
      roundNetworkError.forceComplete
    );
  };

  const handleStartAdaptiveCheckup = async () => {
    if (!canStartInterview || isSubmittingRef.current || isProcessing) return;
    if (!hasConfiguredProfile) {
      setPendingStartAfterProfile(true);
      setIsQuickProfileOpen(true);
      return;
    }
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
    if (isSubmittingRef.current || isProcessing) return;
    const roundAnswers = collectRoundAnswers();
    await executeClinicalTriageRound(
      currentRound,
      roundAnswers,
      currentRound >= 3
    );
  };

  const handleSkipAndGenerateNow = async () => {
    if (isSubmittingRef.current || isProcessing) return;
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
    setAccumulatedStatement('');
    setAccumulatedHPI(createEmptyHpiStructured());
    setAccumulatedAnsweredFields([]);
    setAccumulatedVisualFindings([]);
    setAccumulatedLabValues([]);
    setAccumulatedMedicineReaction(null);
    setAccumulatedPrescriptionMeds([]);
    setAccumulatedPadDiagnosis('');
    setSelectedAnswersForRound({});
    setCustomTextForQuestion({});
    setPatientMainConcern('');
    setGrantedPermissionQuestions({});
    setProfileSavedToast(null);
    setIrrelevantPhotoNotice(null);
    setIrrelevantRetryState(null);
    setSkippedPhotoCountNotice(0);
    setUploadSizeError(null);
    setRoundNetworkError(null);
    safeSessionStorage.removeItem('nirnoydx_triage_session_v1');
  };

  const handleUpdateParticularsFromModal = (patch: {
    occupation?: string;
    maritalStatus?: 'Unmarried' | 'Married' | 'Widowed' | 'Divorced' | '';
    address?: string;
    lmpDate?: string;
    cycleRegularity?: string;
    flowDurationDays?: string;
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
        femaleHistory: {
          ...activeMemberProfile.backgroundVault.femaleHistory,
          lmpDate:
            patch.lmpDate !== undefined
              ? patch.lmpDate
              : activeMemberProfile.backgroundVault.femaleHistory?.lmpDate,
          cycleRegularity:
            patch.cycleRegularity !== undefined
              ? patch.cycleRegularity
              : activeMemberProfile.backgroundVault.femaleHistory
                ?.cycleRegularity,
          flowDurationDays:
            patch.flowDurationDays !== undefined
              ? patch.flowDurationDays
              : activeMemberProfile.backgroundVault.femaleHistory
                ?.flowDurationDays,
        },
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
        {isProcessing ? (
          <motion.div
            key="triage-waiting-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-lg mx-auto py-8 sm:py-14"
          >
            <ClinicalWaitLoader
              mode="checkup"
              language={language}
              activeStageIndex={triageStageIndex}
            />
          </motion.div>
        ) : irrelevantRetryState ? (
          <motion.div
            key="triage-irrelevant-retry-view"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-5 pb-10"
          >
            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  setIrrelevantRetryState(null);
                  setLabImages([]);
                }}
                className="inline-flex items-center gap-2 text-[14px] font-medium text-[#111815] hover:opacity-80 transition-opacity cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{language === 'bn' ? 'ফিরে যান' : 'Back'}</span>
              </button>
            </div>

            <div className="max-w-lg mx-auto bg-white rounded-3xl p-6 sm:p-8 border border-[#E4EAE6] shadow-2xs text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#FBF0D1] text-[#B46914] flex items-center justify-center">
                <Camera className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <h1 className="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#111815] leading-snug">
                  {language === 'bn'
                    ? 'কোনো মেডিকেল তথ্য পাওয়া যায়নি'
                    : 'No medical symptom or report found'}
                </h1>
                <p className="text-[14px] text-[#53645C] leading-relaxed">
                  {language === 'bn'
                    ? irrelevantRetryState.messageBn
                    : irrelevantRetryState.messageEn}
                </p>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIrrelevantRetryState(null);
                    setLabImages([]);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[14px] font-semibold transition-colors cursor-pointer shadow-xs"
                >
                  <span>
                    {language === 'bn' ? 'আবার চেষ্টা করুন' : 'Try again'}
                  </span>
                </button>
              </div>
            </div>
          </motion.div>
        ) : interviewStep === 'RESULT' && completedCaseSheet ? (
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
                <span>{language === 'bn' ? 'ফিরে যান' : 'Back'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsCaseSheetModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#133829] hover:bg-[#0e2a1f] text-white text-[13px] font-semibold shadow-xs transition-all cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>
                  {language === 'bn'
                    ? 'ডাক্তারের শিট দেখুন'
                    : 'View Doctor Sheet'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] tabular-nums">
                  {completedCaseSheet.shareCode}
                </span>
              </button>
            </div>

            {skippedPhotoCountNotice > 0 && (
              <div className="rounded-2xl bg-[#EAF0EC]/85 border border-[#D5DFDA] px-4 py-2.5 flex items-center gap-2 text-[12.5px] font-medium text-[#3E5047]">
                <AlertTriangle className="w-4 h-4 text-[#133829] shrink-0" />
                <span>
                  {language === 'bn'
                    ? `${skippedPhotoCountNotice}টি অপ্রাসঙ্গিক ছবি বাদ দিয়ে আপনার মেডিকেল তথ্য যাচাই করা হয়েছে।`
                    : `${skippedPhotoCountNotice} non-medical ${skippedPhotoCountNotice === 1 ? 'photo was' : 'photos were'} skipped — showing results from your medical input.`}
                </span>
              </div>
            )}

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
                {/* Medicine Reaction Warning Banner (if triggered) */}
                {completedCaseSheet.medicineReactionAlert?.triggered && (
                  <div
                    className={cn(
                      'rounded-3xl p-5 border space-y-2.5 shadow-2xs',
                      completedCaseSheet.medicineReactionAlert.severity ===
                        'RED'
                        ? 'bg-[#FDE2E2] border-[#C53030]/40 text-[#7F1D1D]'
                        : 'bg-[#FBF0D1] border-[#B46914]/40 text-[#5C3406]'
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle
                        className={cn(
                          'w-5 h-5 shrink-0',
                          completedCaseSheet.medicineReactionAlert.severity ===
                            'RED'
                            ? 'text-[#C53030]'
                            : 'text-[#B46914]'
                        )}
                      />
                      <h2 className="text-[14px] font-bold">
                        {language === 'bn'
                          ? completedCaseSheet.medicineReactionAlert.headlineBn
                          : completedCaseSheet.medicineReactionAlert.headlineEn}
                      </h2>
                    </div>
                    <p className="text-[13px] leading-relaxed font-medium">
                      {language === 'bn'
                        ? completedCaseSheet.medicineReactionAlert.detailBn
                        : completedCaseSheet.medicineReactionAlert.detailEn}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {completedCaseSheet.medicineReactionAlert.culpritMedicines.map(
                        (med, idx) => (
                          <span
                            key={idx}
                            className="px-2.5 py-0.5 rounded-full bg-white/80 text-[11px] font-bold border border-current/20"
                          >
                            {med}
                          </span>
                        )
                      )}
                    </div>
                    <ProfileAttributionPill
                      facts={completedCaseSheet.usedProfileContext}
                      language={language}
                      className="mt-2 bg-white/85"
                    />
                  </div>
                )}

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
                        <ProfileAttributionPill
                          facts={completedCaseSheet.usedProfileContext}
                          language={language}
                          className="mt-2"
                        />
                      </div>

                      {/* Problems / Symptoms (Rephrased & Structured) */}
                      {(() => {
                        const displayComplaints =
                          rephraseAndEnsureChiefComplaints({
                            statement: completedCaseSheet.patientStatement,
                            chiefComplaints: completedCaseSheet.chiefComplaints,
                            hpi: completedCaseSheet.hpiStructured,
                            visualFindings: completedCaseSheet.visualFindings,
                            extractedLabValues:
                              completedCaseSheet.extractedLabValues,
                          });
                        const rephrasedSummaryText =
                          formatRephrasedSymptomsSummary(
                            displayComplaints,
                            language
                          );

                        return (
                          <div className="rounded-2xl bg-[#F4F6F4] border border-[#DCE5DF] p-3.5 space-y-2">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[#133829]">
                              {language === 'bn'
                                ? 'সমস্যা ও লক্ষণ'
                                : 'Problems / Symptoms'}
                            </p>
                            <p className="text-[14px] font-bold text-[#111815] leading-snug">
                              {rephrasedSummaryText}
                            </p>
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {displayComplaints.map((cc, idx) => (
                                <span
                                  key={idx}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-[#D0DDD6] text-[12px] font-semibold text-[#133829]"
                                >
                                  {language === 'bn'
                                    ? translateSymptomPhraseBn(cc.symptom)
                                    : cc.symptom}
                                  {!cc.durationAssumed && cc.duration
                                    ? ` · ${
                                        language === 'bn'
                                          ? translateSymptomPhraseBn(
                                              cc.duration
                                            )
                                          : cc.duration
                                      }`
                                    : ''}
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Recommended Specialist + Direct Look Option */}
                      <div className="rounded-2xl bg-[#EAF0EC]/85 border border-[#133829]/15 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#53645C]">
                            {language === 'bn'
                              ? 'পরামর্শকৃত বিশেষজ্ঞ'
                              : 'Recommended Specialist'}
                          </p>
                          <p className="text-[14px] font-bold text-[#133829] leading-snug">
                            {language === 'bn'
                              ? completedCaseSheet.triageOutput
                                  .recommendedSpecialtyTitleBn
                              : completedCaseSheet.triageOutput
                                  .recommendedSpecialtyTitleEn}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const el = document.getElementById(
                              'specialist-finder-section'
                            );
                            el?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#133829] hover:bg-[#0e2a1f] text-white text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                        >
                          <Stethoscope className="w-3.5 h-3.5" />
                          <span>
                            {language === 'bn'
                              ? 'এই বিশেষজ্ঞ খুঁজুন →'
                              : 'Look for this specialist →'}
                          </span>
                        </button>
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

                {/* Uploaded Photos & Test Report Findings Card (when present) */}
                {((completedCaseSheet.uploadedPhotoThumbnails &&
                  completedCaseSheet.uploadedPhotoThumbnails.length > 0) ||
                  (completedCaseSheet.visualFindings &&
                    completedCaseSheet.visualFindings.length > 0) ||
                  (completedCaseSheet.extractedLabValues &&
                    completedCaseSheet.extractedLabValues.length > 0)) && (
                  <div className="bg-white rounded-3xl p-5 border border-[#E4EAE6] space-y-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#133829]">
                      {language === 'bn'
                        ? 'ছবি ও টেস্ট রিপোর্টের পর্যবেক্ষণ'
                        : 'Photo & Test Report Findings'}
                    </p>

                    {completedCaseSheet.uploadedPhotoThumbnails &&
                      completedCaseSheet.uploadedPhotoThumbnails.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {completedCaseSheet.uploadedPhotoThumbnails.map(
                            (src, idx) => (
                              <div
                                key={idx}
                                className="w-14 h-14 rounded-xl overflow-hidden border border-[#D5DFDA] bg-[#F4F6F4] shrink-0"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={src}
                                  alt={`Uploaded photo ${idx + 1}`}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )
                          )}
                        </div>
                      )}

                    {completedCaseSheet.visualFindings &&
                      completedCaseSheet.visualFindings.length > 0 && (
                        <ul className="space-y-1.5 text-[13px] text-[#111815]">
                          {completedCaseSheet.visualFindings.map((vf, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#133829] mt-2 shrink-0" />
                              <span>
                                {language === 'bn'
                                  ? vf.findingBn || vf.findingEn
                                  : vf.findingEn}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                    {completedCaseSheet.extractedLabValues &&
                      completedCaseSheet.extractedLabValues.length > 0 && (
                        <div className="space-y-1.5 pt-1 border-t border-[#E4EAE6]">
                          {completedCaseSheet.extractedLabValues.map(
                            (lab, idx) => (
                              <div
                                key={idx}
                                className="flex items-center justify-between gap-2 text-[13px]"
                              >
                                <span className="font-semibold text-[#111815]">
                                  {lab.testName}:{' '}
                                  <strong className="tabular-nums">
                                    {lab.value} {lab.unit}
                                  </strong>
                                </span>
                                <span
                                  className={cn(
                                    'px-2 py-0.5 rounded-full text-[11px] font-bold',
                                    lab.flag === 'CRITICAL' ||
                                      lab.flag === 'HIGH'
                                      ? 'bg-[#FDE2E2] text-[#C53030]'
                                      : lab.flag === 'LOW'
                                        ? 'bg-[#FBF0D1] text-[#8A4D0B]'
                                        : 'bg-[#EAF0EC] text-[#133829]'
                                  )}
                                >
                                  {language === 'bn'
                                    ? lab.summaryBn || lab.flag
                                    : lab.summaryEn || lab.flag}
                                </span>
                              </div>
                            )
                          )}
                        </div>
                      )}
                  </div>
                )}

                {/* Prescription Uploaded Inside Check-Up: Summary & Quick Medicine Verification Button */}
                {((completedCaseSheet.extractedPrescriptionMedicines &&
                  completedCaseSheet.extractedPrescriptionMedicines.length >
                    0) ||
                  completedCaseSheet.doctorDiagnosisOnPad) && (
                  <div className="bg-white rounded-3xl p-5 border border-[#133829]/25 space-y-3">
                    <div className="space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#133829]">
                        {language === 'bn'
                          ? 'প্রেসক্রিপশন থেকে পাওয়া তথ্য'
                          : 'Read from Uploaded Prescription'}
                      </p>
                      {completedCaseSheet.doctorDiagnosisOnPad && (
                        <p className="text-[13px] font-semibold text-[#111815]">
                          {language === 'bn' ? 'রোগ নির্ণয়: ' : 'Diagnosis: '}
                          {completedCaseSheet.doctorDiagnosisOnPad}
                        </p>
                      )}
                    </div>

                    {completedCaseSheet.extractedPrescriptionMedicines &&
                      completedCaseSheet.extractedPrescriptionMedicines.length >
                        0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {completedCaseSheet.extractedPrescriptionMedicines.map(
                            (med, idx) => (
                              <span
                                key={idx}
                                className="px-2.5 py-1 rounded-xl bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold border border-[#133829]/15"
                              >
                                {med}
                              </span>
                            )
                          )}
                        </div>
                      )}

                    {completedCaseSheet.extractedPrescriptionMedicines &&
                      completedCaseSheet.extractedPrescriptionMedicines.length >
                        0 && (
                        <a
                          href={`/?medicines=${encodeURIComponent(
                            completedCaseSheet.extractedPrescriptionMedicines.join(
                              ','
                            )
                          )}`}
                          className="w-full py-2.5 px-4 rounded-2xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
                        >
                          <span>
                            {language === 'bn'
                              ? 'এই ঔষধগুলো যাচাই করুন'
                              : 'Verify These Medicines'}
                          </span>
                          <ArrowRight className="w-4 h-4" />
                        </a>
                      )}
                  </div>
                )}

                {completedCaseSheet.clinicalAssumptions &&
                  completedCaseSheet.clinicalAssumptions.length > 0 && (
                    <div className="bg-[#FBF0D1]/75 rounded-3xl p-5 border border-[#B46914]/30 space-y-2.5">
                      <div className="flex items-center gap-2 text-[#8A4D0B]">
                        <AlertTriangle className="w-4 h-4 shrink-0 text-[#B46914]" />
                        <p className="text-[12px] font-bold">
                          {language === 'bn'
                            ? 'আমরা যা ধরে নিয়েছি (সহজ ভাষায়)'
                            : 'What we assumed'}
                        </p>
                      </div>
                      <ul className="space-y-2 text-[13px] text-[#5C3406] leading-relaxed">
                        {completedCaseSheet.clinicalAssumptions.map(
                          (item, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#B46914] mt-2 shrink-0" />
                              <span>
                                {language === 'bn'
                                  ? translateClinicalAssumptionBn(item)
                                  : item}
                              </span>
                            </li>
                          )
                        )}
                      </ul>
                    </div>
                  )}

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
                  <ProfileAttributionPill
                    facts={completedCaseSheet.usedProfileContext}
                    language={language}
                  />
                </div>

                {/* Ask Your Doctor Card (Bilingual EN / Bangla strictly bound to active language) */}
                {(() => {
                  const checkupDoctorQuestions =
                    language === 'bn'
                      ? completedCaseSheet.triageOutput.questionsForDoctorBn
                          ?.length
                        ? completedCaseSheet.triageOutput.questionsForDoctorBn
                        : []
                      : completedCaseSheet.triageOutput.questionsForDoctorEn
                          ?.length
                        ? completedCaseSheet.triageOutput.questionsForDoctorEn
                        : [];

                  if (checkupDoctorQuestions.length === 0) return null;

                  return (
                    <div className="bg-white rounded-3xl p-5 border border-[#E4EAE6] space-y-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#64706A]">
                        {language === 'bn'
                          ? 'ডাক্তারকে যা জিজ্ঞেস করবেন'
                          : 'Ask your doctor'}
                      </p>
                      <div className="divide-y divide-[#EFF3F0]">
                        {checkupDoctorQuestions.map((q, idx) => (
                          <div
                            key={idx}
                            className="py-2.5 first:pt-0.5 last:pb-0.5 flex items-start gap-2.5"
                          >
                            <span className="text-[13px] font-bold text-[#133829] tabular-nums mt-0.5">
                              {idx + 1}.
                            </span>
                            <p className="text-[13.5px] text-[#111815] leading-snug">
                              {sanitizeClinicalText(q, 200)}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div className="bg-[#133829] text-white rounded-3xl p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#DFF5E8]" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-white/75">
                        {language === 'bn'
                          ? 'ডাক্তারের জন্য শিট'
                          : 'Doctor Sheet'}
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
                    <FileText className="w-4 h-4" />
                    <span>
                      {language === 'bn'
                        ? 'ডাক্তারের শিট দেখুন'
                        : 'View Doctor Sheet'}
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

                <DoctorBangladeshSection
                  recommendedSpecialtyKey={
                    completedCaseSheet.triageOutput.recommendedSpecialtyKey
                  }
                  recommendedSpecialtyTitleEn={
                    completedCaseSheet.triageOutput.recommendedSpecialtyTitleEn
                  }
                  recommendedSpecialtyTitleBn={
                    completedCaseSheet.triageOutput.recommendedSpecialtyTitleBn
                  }
                  activeCitySlug={activeCitySlug}
                  onChangeCitySlug={(nextSlug) => updateMemberCity(nextSlug)}
                  language={language}
                />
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
              onDeleteCaseSheet={(sheetId) => {
                deleteCaseSheet(sheetId);
                setIsCaseSheetModalOpen(false);
                handleResetAll();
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
                <span>{language === 'bn' ? 'ফিরে যান' : 'Back'}</span>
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
                    ? 'স্কিপ করে এখনই ফলাফল দেখুন →'
                    : 'Skip & View Result Now →'}
                </button>
              </div>
            </div>

            {roundNetworkError && (
              <div className="rounded-2xl bg-[#FBF0D1] border border-[#B46914]/40 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-[#5C3406] text-[13px] font-medium">
                  <AlertTriangle className="w-4 h-4 text-[#B46914] shrink-0" />
                  <span>
                    {language === 'bn'
                      ? 'ইন্টারনেট সংযোগ বিঘ্নিত হয়েছে। আপনার উত্তর ও ছবি সংরক্ষিত আছে।'
                      : 'Connection interrupted. Your uploaded photos and answers are saved.'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleRetryFailedRound()}
                    disabled={isProcessing}
                    className="px-3.5 py-1.5 rounded-xl bg-[#133829] text-white text-[12px] font-semibold hover:bg-[#0e2a1f] cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      {language === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSkipAndGenerateNow}
                    disabled={isProcessing}
                    className="px-3 py-1.5 rounded-xl bg-white border border-[#B46914]/40 text-[#5C3406] text-[12px] font-semibold cursor-pointer"
                  >
                    {language === 'bn'
                      ? 'এখনই ফলাফল দেখুন'
                      : 'Skip & View Result Now'}
                  </button>
                </div>
              </div>
            )}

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
                const needsPermission =
                  Boolean(q.requiresPermissionFirst) &&
                  !grantedPermissionQuestions[q.id];

                if (needsPermission) {
                  const isSkipped = pickedValues.includes('Skipped by patient');
                  return (
                    <div
                      key={q.id}
                      className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E4EAE6] shadow-2xs space-y-3.5"
                    >
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#53645C]">
                          {language === 'bn'
                            ? `প্রশ্ন ${qIdx + 1}`
                            : `Question ${qIdx + 1}`}
                        </p>
                        <h2 className="text-[16px] sm:text-[17px] font-bold text-[#111815] leading-snug">
                          {language === 'bn'
                            ? q.permissionPromptBn ||
                              'আপনার লক্ষণগুলোর কারণে কয়েকটি ব্যক্তিগত প্রশ্ন করা প্রয়োজন—তা কি ঠিক আছে?'
                            : q.permissionPromptEn ||
                              'Because of your symptoms, I need to ask a few personal questions—is that okay?'}
                        </h2>
                      </div>

                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setGrantedPermissionQuestions((prev) => ({
                              ...prev,
                              [q.id]: true,
                            }))
                          }
                          className="px-4 py-2.5 rounded-2xl bg-[#133829] text-white text-[13px] font-semibold hover:bg-[#0e2a1f] transition-colors cursor-pointer"
                        >
                          {language === 'bn'
                            ? 'হ্যাঁ, প্রশ্ন করুন'
                            : 'Yes, that is okay'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedAnswersForRound((prev) => ({
                              ...prev,
                              [q.id]: ['Skipped by patient'],
                            }))
                          }
                          className={cn(
                            'px-4 py-2.5 rounded-2xl text-[13px] font-semibold border transition-colors cursor-pointer',
                            isSkipped
                              ? 'bg-[#EAF0EC] text-[#133829] border-[#133829]'
                              : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6] hover:text-[#111815]'
                          )}
                        >
                          {language === 'bn'
                            ? isSkipped
                              ? 'এড়িয়ে যাওয়া হয়েছে (Skipped)'
                              : 'এড়িয়ে যান (Skip)'
                            : isSkipped
                              ? 'Skipped'
                              : 'Skip'}
                        </button>
                      </div>
                    </div>
                  );
                }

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

              {/* Final Open Check (Optional prompt before generating report) */}
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E4EAE6] shadow-2xs space-y-2.5">
                <label className="block text-[14px] font-bold text-[#111815]">
                  {language === 'bn'
                    ? 'ডাক্তারকে জানানোর মতো আর কোনো বিষয় বা প্রধান কোনো দুশ্চিন্তা আছে কি? (ঐচ্ছিক)'
                    : 'Anything else you want the doctor to know, or any main worry?'}
                </label>
                <input
                  type="text"
                  value={patientMainConcern}
                  onChange={(e) => setPatientMainConcern(e.target.value)}
                  placeholder={
                    language === 'bn'
                      ? 'এখানে সংক্ষেপে লিখতে পারেন (ঐচ্ছিক)...'
                      : 'Optional note or main worry for your doctor...'
                  }
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#F4F6F4] border border-[#E4EAE6] text-[13px] text-[#111815] focus:outline-none focus:border-[#133829]"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={handleSkipAndGenerateNow}
                disabled={isProcessing}
                className="py-3.5 px-5 rounded-2xl bg-white border border-[#E4EAE6] text-[#133829] font-semibold text-[14px] hover:bg-[#EAF0EC] transition-colors cursor-pointer"
              >
                {language === 'bn'
                  ? 'স্কিপ করে এখনই ফলাফল দেখুন'
                  : 'Skip & View Result Now'}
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
                      ? 'যাচাই করা হচ্ছে...'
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
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6 md:space-y-0 md:grid md:grid-cols-12 md:gap-6 lg:gap-8 md:items-start md:pt-2"
          >
            <div className="md:col-span-6 space-y-5">
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <ProfileSelectorPill
                  profiles={profiles}
                  activeProfile={activeProfile}
                  onSelectProfile={setActiveProfileId}
                  onOpenQuickProfile={() => {
                    setPendingStartAfterProfile(false);
                    setIsQuickProfileOpen(true);
                  }}
                  language={language}
                />

                <DivisionSelector
                  value={activeCitySlug}
                  onChange={(nextSlug) => updateMemberCity(nextSlug)}
                  language={language}
                  includeDistrictHubs
                  autoDetectOnMount
                  variant="pill"
                />
              </div>

              <RegionalHealthNoticeBanner
                division={activeMemberProfile.preferredDivision || activeCitySlug}
                language={language}
              />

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
                    ? 'সাধারণ লক্ষণসমূহ'
                    : 'Common symptoms'}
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
                {hasConfiguredProfile ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[12px] font-bold text-[#133829]">
                        <Stethoscope className="w-4 h-4" />
                        <span>
                          {language === 'bn'
                            ? `${activeMemberProfile.name} · ${activeMemberProfile.age} বছর · ${activeMemberProfile.sex}`
                            : `${activeMemberProfile.name} · ${activeMemberProfile.age}y · ${activeMemberProfile.sex}`}
                          {activeMemberProfile.bloodGroup
                            ? ` · ${activeMemberProfile.bloodGroup}`
                            : ''}
                        </span>
                      </div>
                      <a
                        href="/profiles"
                        className="text-[12px] font-semibold text-[#133829] hover:underline"
                      >
                        {language === 'bn'
                          ? 'প্রোফাইল সম্পাদনা →'
                          : 'Edit profile →'}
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
                      ) : activeMemberProfile.conditionsConfirmedNone ? (
                        <span className="px-3 py-1 rounded-full bg-[#EAF0EC] text-[#133829] text-[12px] font-medium">
                          {language === 'bn'
                            ? 'দীর্ঘমেয়াদী রোগ নেই'
                            : 'No Chronic Conditions'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            upsertProfile({
                              ...activeProfile,
                              conditionsConfirmedNone: true,
                            })
                          }
                          className="px-3 py-1 rounded-full bg-[#FBF0D1]/80 hover:bg-[#FBF0D1] text-[#8A4D0B] border border-[#B46914]/25 text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          {language === 'bn'
                            ? 'দীর্ঘমেয়াদী রোগ নেই'
                            : 'No Chronic Conditions'}
                        </button>
                      )}

                      {activeMemberProfile.allergies.length > 0 ? (
                        activeMemberProfile.allergies.map((allergy) => (
                          <span
                            key={allergy}
                            className="px-3 py-1 rounded-full bg-[#FDE2E2] text-[#C53030] text-[12px] font-medium"
                          >
                            {language === 'bn' ? 'অ্যালার্জি: ' : 'Allergy: '}
                            {translateClinicalTag(allergy, language)}
                          </span>
                        ))
                      ) : activeMemberProfile.allergiesConfirmedNone ? (
                        <span className="px-3 py-1 rounded-full bg-[#EAF0EC] text-[#133829] text-[12px] font-medium">
                          {language === 'bn'
                            ? 'ঔষধে অ্যালার্জি নেই'
                            : 'No Drug Allergies'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            upsertProfile({
                              ...activeProfile,
                              allergiesConfirmedNone: true,
                            })
                          }
                          className="px-3 py-1 rounded-full bg-[#FBF0D1]/80 hover:bg-[#FBF0D1] text-[#8A4D0B] border border-[#B46914]/25 text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          {language === 'bn'
                            ? 'ঔষধে অ্যালার্জি নেই'
                            : 'No Drug Allergies'}
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[13px] font-bold text-[#133829]">
                        <Stethoscope className="w-4 h-4" />
                        <span>
                          {language === 'bn'
                            ? 'লক্ষণ যাচাইয়ের আগে প্রোফাইল নির্বাচন করুন'
                            : 'Select or create a profile before checking'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingStartAfterProfile(false);
                          setIsQuickProfileOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-full bg-[#133829] text-white text-[11px] font-semibold hover:bg-[#0e2a1f] cursor-pointer shrink-0"
                      >
                        {language === 'bn'
                          ? '+ প্রোফাইল তৈরি করুন'
                          : '+ Create Profile'}
                      </button>
                    </div>
                    <p className="text-[12px] text-[#53645C] leading-relaxed">
                      {language === 'bn'
                        ? 'সঠিক পরামর্শের জন্য রোগীর নাম, বয়স ও লিঙ্গ জানা প্রয়োজন। সব তথ্য পূরণ করার দরকার নেই—শুধু ন্যূনতম তথ্য দিয়েই শুরু করতে পারবেন।'
                        : 'Age and biological sex are needed for accurate symptom checks. You only need bare-minimum details to start.'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="md:col-span-6 space-y-4 bg-white p-4 sm:p-6 rounded-3xl border border-[#E4EAE6] shadow-2xs">
              {/* Who is answering selector */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                  {language === 'bn'
                    ? 'এই চেকআপটি কার জন্য?'
                    : 'Who is this check-up for?'}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    {
                      value: 'Self (Patient)',
                      labelEn: 'Myself',
                      labelBn: 'নিজের জন্য',
                    },
                    {
                      value: 'Parent / Carer (for child)',
                      labelEn: 'Child',
                      labelBn: 'সন্তান / শিশু',
                    },
                    {
                      value: 'Family member / Carer (for elderly parent)',
                      labelEn: 'Elderly Parent',
                      labelBn: 'বয়স্ক বাবা / মা',
                    },
                    {
                      value: 'Family member / Carer',
                      labelEn: 'Family Member',
                      labelBn: 'পরিবারের সদস্য',
                    },
                  ].map((item) => {
                    const isSelected = informantChoice === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setInformantChoice(item.value)}
                        className={cn(
                          'px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors cursor-pointer',
                          isSelected
                            ? 'bg-[#133829] text-white border-[#133829]'
                            : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6] hover:text-[#111815]'
                        )}
                      >
                        {language === 'bn' ? item.labelBn : item.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-[12px] font-semibold uppercase tracking-wider text-[#64706A]">
                  {language === 'bn'
                    ? 'আপনার লক্ষণ লিখুন অথবা ছবি যুক্ত করুন'
                    : 'Describe your symptoms or upload photos'}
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

              {/* Conditional 8-Second Silent Camera Check (Hidden by Default, and hidden smoothly if camera is denied/unsupported) */}
              {silentVideoTrigger.shouldShow && !cameraUnsupportedOrDenied && (
                <div className="rounded-2xl bg-[#EAF0EC] border border-[#133829]/20 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-[13px] font-bold text-[#133829] flex items-center gap-1.5">
                        <Video className="w-4 h-4 shrink-0" />
                        <span>
                          {language === 'bn'
                            ? silentVideoTrigger.promptTitleBn
                            : silentVideoTrigger.promptTitleEn}
                        </span>
                      </p>
                      <p className="text-[12px] text-[#33423B] leading-snug">
                        {language === 'bn'
                          ? silentVideoTrigger.instructionBn
                          : silentVideoTrigger.instructionEn}
                      </p>
                    </div>
                    {silentVideo && !isRecordingSilentVideo && (
                      <button
                        type="button"
                        onClick={() => setSilentVideo(null)}
                        className="text-[11px] font-semibold text-[#C53030] hover:underline shrink-0 cursor-pointer"
                      >
                        {language === 'bn' ? 'মুছুন' : 'Remove'}
                      </button>
                    )}
                  </div>

                  {isRecordingSilentVideo ? (
                    <div className="space-y-2">
                      <div className="relative w-full h-44 rounded-xl overflow-hidden bg-black border border-[#133829]/30">
                        <video
                          ref={videoPreviewRef}
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-[#C53030] text-white text-[12px] font-bold tabular-nums">
                          {silentVideoCountdown}s
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (mediaRecorderRef.current?.state === 'recording') {
                            mediaRecorderRef.current.stop();
                          } else {
                            stopSilentVideoStream();
                          }
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-white border border-[#D5DFDA] text-[#111815] text-[12px] font-semibold cursor-pointer"
                      >
                        {language === 'bn' ? 'রেকর্ডিং শেষ করুন' : 'Stop recording'}
                      </button>
                    </div>
                  ) : silentVideo ? (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-[#157F4B]/30 text-[12px] font-semibold text-[#157F4B]">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        {language === 'bn'
                          ? '৮ সেকেন্ডের নীরব ভিডিও যুক্ত হয়েছে'
                          : '8-second silent check attached'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void startSilentVideoRecording()}
                        className="text-[#133829] underline cursor-pointer"
                      >
                        {language === 'bn' ? 'আবার করুন' : 'Retake'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startSilentVideoRecording()}
                      className="w-full py-2.5 px-3.5 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[12px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>
                        {language === 'bn'
                          ? '৮ সেকেন্ডের নীরব ভিডিও শুরু করুন'
                          : 'Record 8-second silent check'}
                      </span>
                    </button>
                  )}

                  {silentVideoError && (
                    <p className="text-[11px] font-medium text-[#C53030]">
                      {silentVideoError}
                    </p>
                  )}
                </div>
              )}

              {/* Multi-Photo Upload (Up to 5 Photos: Affected Area or Test Reports) */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={labImages.length >= 5 || isCompressingPhotos}
                  onClick={() => fileInputRef.current?.click()}
                  className={cn(
                    'w-full py-3.5 px-4 rounded-2xl border border-dashed transition-all duration-150 flex items-center justify-center gap-2 text-[13px] font-medium',
                    labImages.length >= 5 || isCompressingPhotos
                      ? 'border-[#DCE2DF] bg-[#F4F6F4] text-[#8E9B94] cursor-not-allowed'
                      : 'border-[#C8D4CE] bg-[#F4F6F4] hover:bg-[#EAF0EC]/60 hover:border-[#133829]/40 text-[#133829] cursor-pointer'
                  )}
                >
                  <FilePlus className="w-4 h-4 text-[#133829] shrink-0" />
                  <span>
                    {isCompressingPhotos
                      ? language === 'bn'
                        ? 'ছবি প্রস্তুত হচ্ছে...'
                        : 'Preparing photos...'
                      : language === 'bn'
                        ? 'ছবি যোগ করুন (আক্রান্ত স্থান বা টেস্ট রিপোর্ট)'
                        : 'Add Photos (Affected Area or Test Reports)'}
                  </span>
                  {labImages.length > 0 && !isCompressingPhotos && (
                    <span className="text-[11px] text-[#53645C] tabular-nums">
                      ({labImages.length}/5)
                    </span>
                  )}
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
                <input
                  ref={replaceFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    void handleReplaceSinglePhoto(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                {labImages.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {labImages.map((img) => {
                      const isUnclear =
                        img.qualityCheck && img.qualityCheck.status !== 'GOOD';
                      return (
                        <div
                          key={img.id}
                          className={cn(
                            'flex items-center justify-between gap-3 p-2.5 rounded-2xl border bg-[#F4F6F4]',
                            isUnclear
                              ? 'border-[#B46914]/50 bg-[#FBF0D1]/45'
                              : 'border-[#E4EAE6]'
                          )}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="relative w-14 h-14 rounded-xl overflow-hidden border border-[#D5DFDA] bg-white shrink-0">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={img.previewUrl}
                                alt="Uploaded photo"
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 space-y-1">
                              {isUnclear ? (
                                <p className="text-[12px] font-semibold text-[#8A4D0B] leading-snug">
                                  {language === 'bn'
                                    ? 'ছবিটি ঝাপসা বা অন্ধকার দেখাচ্ছে — ভালো আলোতে আবার তুলুন'
                                    : 'Photo looks blurry or dark — please retake in better light'}
                                </p>
                              ) : (
                                <p className="text-[12px] font-semibold text-[#133829] flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#157F4B] shrink-0" />
                                  <span>
                                    {language === 'bn'
                                      ? 'ছবিটি পরিষ্কার আছে'
                                      : 'Photo is clear'}
                                  </span>
                                </p>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setReplacingPhotoId(img.id);
                                  replaceFileInputRef.current?.click();
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#133829] underline cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>
                                  {language === 'bn'
                                    ? 'ছবি পরিবর্তন করুন'
                                    : 'Retake / Replace'}
                                </span>
                              </button>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setLabImages((prev) =>
                                prev.filter((item) => item.id !== img.id)
                              )
                            }
                            aria-label="Remove photo"
                            className="w-7 h-7 rounded-full bg-white border border-[#D5DFDA] text-[#53645C] hover:text-[#111815] flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {uploadSizeError && (
                <div className="rounded-2xl bg-[#FDE2E2] border border-[#C53030]/35 px-4 py-3 flex items-start gap-2.5 text-[13px] font-medium text-[#7F1D1D]">
                  <AlertTriangle className="w-4 h-4 text-[#C53030] shrink-0 mt-0.5" />
                  <span>{uploadSizeError}</span>
                </div>
              )}

              {irrelevantPhotoNotice && (
                <div className="rounded-2xl bg-[#FBF0D1] border border-[#B46914]/40 px-4 py-3 flex items-start gap-2.5 text-[13px] font-medium text-[#5C3406]">
                  <AlertTriangle className="w-4 h-4 text-[#B46914] shrink-0 mt-0.5" />
                  <span>{irrelevantPhotoNotice}</span>
                </div>
              )}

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
                        ? 'যাচাই করা হচ্ছে...'
                        : 'Checking...'
                      : language === 'bn'
                        ? 'লক্ষণ যাচাই করুন'
                        : 'Quick Check'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <QuickProfileModal
        isOpen={isQuickProfileOpen}
        onClose={() => {
          setIsQuickProfileOpen(false);
          setPendingStartAfterProfile(false);
        }}
        profiles={profiles}
        language={language}
        onSelectExistingProfile={(id) => {
          setActiveProfileId(id);
          setIsQuickProfileOpen(false);
          const chosen = profiles.find((p) => p.id === id);
          if (pendingStartAfterProfile && chosen) {
            setPendingStartAfterProfile(false);
            void executeClinicalTriageRound(
              0,
              [],
              false,
              normalizeToMemberProfile(chosen)
            );
          }
        }}
        onSaveNewProfile={(newProfile) => {
          upsertProfile(newProfile);
          setActiveProfileId(newProfile.id);
          setIsQuickProfileOpen(false);
          if (pendingStartAfterProfile) {
            setPendingStartAfterProfile(false);
            void executeClinicalTriageRound(
              0,
              [],
              false,
              normalizeToMemberProfile(newProfile)
            );
          }
        }}
      />
    </GlassContainer>
  );
}
