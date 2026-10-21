'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ShieldCheck,
  Sparkles,
  ChevronDown,
  ChevronUp,
  UserCheck,
  HeartPulse,
  ShieldAlert,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import {
  AppShell,
  SCAN_HISTORY_STORAGE_KEY,
  type SavedScanHistoryEntry,
} from '@/components/layout/app-shell';
import {
  GlassCard,
  GlassButton,
  GlassBadge,
  LIQUID_SPRING,
} from '@/components/ui/liquid-glass';
import {
  DEFAULT_FAMILY_PROFILES,
  FAMILY_PROFILES_STORAGE_KEY,
} from '@/components/intake/family-profile-bar';
import { SmartUploadTray } from '@/components/intake/smart-upload-tray';
import { VoiceSymptomBar } from '@/components/intake/voice-symptom-bar';
import { VerdictDashboard } from '@/components/results/verdict-dashboard';
import { formatBytes } from '@/lib/media-preprocessor';
import type {
  PatientProfile,
  CompressedMediaItem,
  VoiceNotePayload,
  VerificationRequestPayload,
  VerificationResponse,
} from '@/types/kurenix';

const PROGRESS_STEPS_BN = [
  '১. প্রেসক্রিপশন ও ওষুধের পাতার লেখা (OCR) পড়া হচ্ছে...',
  '২. বাংলাদেশের ওষুধ ডাটাবেসে (pg_trgm) জেনেরিক ও পাওয়ার মিলানো হচ্ছে...',
  '৩. রোগীর কিডনি, লিভার ও অ্যালার্জির সাথে নিরাপত্তা যাচাই করা হচ্ছে...',
];

const PROGRESS_STEPS_EN = [
  '1. Reading prescription handwriting & foil strip milligram text...',
  '2. Matching brand & strength against Bangladesh MedEx pg_trgm database...',
  '3. Auditing dosage safety against patient chronic conditions & allergies...',
];

export default function KureNixVerifierPage() {
  const [selectedProfile, setSelectedProfile] = useState<PatientProfile>(
    DEFAULT_FAMILY_PROFILES[1]
  );
  const [language, setLanguage] = useState<'bn' | 'en'>('bn');
  const [viewMode, setViewMode] = useState<'INTAKE' | 'RESULTS'>('INTAKE');

  const [mediaItems, setMediaItems] = useState<CompressedMediaItem[]>([]);
  const [symptomText, setSymptomText] = useState<string>(
    'ডাক্তারের প্রেসক্রিপশনের সাথে ফার্মেসি থেকে দেওয়া ওষুধের পাতাগুলো মিলিয়ে দেখুন।'
  );
  const [voiceNote, setVoiceNote] = useState<VoiceNotePayload | null>(null);
  const [isSymptomExpanded, setIsSymptomExpanded] = useState<boolean>(false);

  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [progressStepIndex, setProgressStepIndex] = useState<number>(0);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verificationResult, setVerificationResult] =
    useState<VerificationResponse | null>(null);

  const assembledPayload: VerificationRequestPayload = useMemo(() => {
    const trimmedSymptom = symptomText.trim();
    const effectiveSymptomText =
      mediaItems.length === 0
        ? `${trimmedSymptom} [Sample Dhaka Rx & Strip Context: Doctor prescribed 1) Cap. Sergel 20 mg (Esomeprazole) — 1+0+1 before meal for 30 days, 2) Tab. Napa Extend 665 mg (Paracetamol) — 1+0+1 after meal for 5 days, 3) Tab. Tryptin 10 mg (Amitriptyline) — 0+0+1 at night for migraine prophylaxis. Dispensed Foil Strip from Pharmacy: Maxpro 20 mg Tablet (Esomeprazole 20 mg, Renata Limited). Lab Report: S. Creatinine 1.6 mg/dL (HIGH).]`
        : trimmedSymptom || undefined;

    return {
      profile: selectedProfile,
      images: mediaItems.map((item) => ({
        base64Data: item.base64Data,
        mimeType: item.mimeType,
      })),
      voiceAudio: voiceNote
        ? {
            base64Data: voiceNote.base64Data,
            mimeType: voiceNote.mimeType,
          }
        : undefined,
      symptomText: effectiveSymptomText,
      language,
    };
  }, [selectedProfile, mediaItems, voiceNote, symptomText, language]);

  const saveResultToLocalHistory = (
    res: VerificationResponse,
    prof: PatientProfile
  ) => {
    try {
      const raw = window.localStorage.getItem(SCAN_HISTORY_STORAGE_KEY);
      const existing: SavedScanHistoryEntry[] = raw ? JSON.parse(raw) : [];
      const medicineSummary = res.auditedMedicines.map(
        (m) =>
          m.dbDispensed?.brandName ||
          m.dbPrescribed?.brandName ||
          m.dispensed?.brandNameOnStrip ||
          m.prescribed?.brandNameRaw ||
          'Medicine'
      );
      const entry: SavedScanHistoryEntry = {
        id: `scan_${Date.now()}`,
        createdAt: new Date().toISOString(),
        profileId: prof.id,
        profileName: prof.name,
        scenarioMode: res.scenarioMode,
        verdictLevel: res.verdictLevel,
        verdictTitleBn: res.verdictTitleBn,
        verdictTitleEn: res.verdictTitleEn,
        medicineCount: res.auditedMedicines.length,
        medicineSummary,
        fullResponse: res,
      };
      const updated = [entry, ...existing].slice(0, 25);
      window.localStorage.setItem(
        SCAN_HISTORY_STORAGE_KEY,
        JSON.stringify(updated)
      );
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleUpdateProfileConditionFromPrompt = (conditionTag: string) => {
    if (selectedProfile.chronicConditions.includes(conditionTag)) return;

    const updatedProfile: PatientProfile = {
      ...selectedProfile,
      chronicConditions: [...selectedProfile.chronicConditions, conditionTag],
    };
    setSelectedProfile(updatedProfile);

    try {
      const raw = window.localStorage.getItem(FAMILY_PROFILES_STORAGE_KEY);
      if (raw) {
        const list = JSON.parse(raw) as PatientProfile[];
        const nextList = list.map((p) =>
          p.id === updatedProfile.id ? updatedProfile : p
        );
        window.localStorage.setItem(
          FAMILY_PROFILES_STORAGE_KEY,
          JSON.stringify(nextList)
        );
      }
    } catch {
      // Ignore storage errors
    }
  };

  const handleRunVerification = async () => {
    setVerifyError(null);
    setIsVerifying(true);
    setProgressStepIndex(0);

    const stepInterval = window.setInterval(() => {
      setProgressStepIndex((prev) => (prev < 2 ? prev + 1 : prev));
    }, 650);

    try {
      const response = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(assembledPayload),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          data.error ||
            'যাচাইকরণ সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
        );
      }

      const typedResult = data as VerificationResponse;
      setVerificationResult(typedResult);
      saveResultToLocalHistory(typedResult, selectedProfile);
      setViewMode('RESULTS');
    } catch (err: unknown) {
      setVerifyError(
        err instanceof Error
          ? err.message
          : 'যাচাইকরণ প্রক্রিয়ায় ত্রুটি হয়েছে।'
      );
    } finally {
      window.clearInterval(stepInterval);
      setIsVerifying(false);
    }
  };

  const totalCompressedBytes = mediaItems.reduce(
    (sum, item) => sum + item.compressedSizeBytes,
    0
  );

  return (
    <AppShell
      language={language}
      onLanguageChange={setLanguage}
      selectedProfile={selectedProfile}
      onSelectProfile={setSelectedProfile}
    >
      <AnimatePresence mode="wait">
        {viewMode === 'INTAKE' ? (
          <motion.div
            key="intake-workspace"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={LIQUID_SPRING}
            className="max-w-4xl mx-auto space-y-6"
          >
            {/* Compact Hero & Active Family Member Strip */}
            <div className="space-y-4">
              <div className="space-y-1.5">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                  {language === 'bn'
                    ? 'প্রেসক্রিপশন ও ওষুধের পাতা যাচাই করুন'
                    : 'Verify Prescriptions & Medicine Strips in One Tap'}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600">
                  {language === 'bn'
                    ? 'ডাক্তারের লেখা প্রেসক্রিপশন এবং ফার্মেসি থেকে দেওয়া ওষুধের পাতা একসাথে আপলোড করে মিলিয়ে নিন।'
                    : 'Upload your doctor prescription and dispensed pharmacy foil strips together to verify generic equivalence and dosage safety.'}
                </p>
              </div>

              {/* Compact Active Patient Context Strip (Links to /profiles for full management) */}
              <div className="rounded-3xl liquid-glass-panel px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm dosage-num">
                <div className="flex flex-wrap items-center gap-2 text-slate-800">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                    <UserCheck className="h-4 w-4" />
                  </span>
                  <span>
                    {language === 'bn' ? 'রোগী:' : 'Patient:'}{' '}
                    <strong className="text-violet-950">
                      {selectedProfile.name}
                    </strong>{' '}
                    ({selectedProfile.age}Y · {selectedProfile.gender})
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="inline-flex items-center gap-1 text-slate-700">
                    <HeartPulse className="h-3.5 w-3.5 text-violet-600" />
                    <strong>
                      {selectedProfile.chronicConditions.length > 0
                        ? selectedProfile.chronicConditions.join(', ')
                        : language === 'bn'
                        ? 'কোনো দীর্ঘমেয়াদী রোগ নেই'
                        : 'No chronic issues'}
                    </strong>
                  </span>
                  {selectedProfile.allergies.length > 0 && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        <span>
                          Allergy: {selectedProfile.allergies.join(', ')}
                        </span>
                      </span>
                    </>
                  )}
                </div>

                <Link
                  href="/profiles"
                  className="inline-flex items-center gap-1 text-xs font-bold text-violet-700 hover:text-violet-950 transition-colors"
                >
                  <span>
                    {language === 'bn'
                      ? 'প্রোফাইল এডিট করুন'
                      : 'Edit Family Vault'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {/* STEP 1 CARD: Unified Smart Photo Tray */}
            <SmartUploadTray items={mediaItems} onItemsChange={setMediaItems} />

            {/* STEP 2 CARD: Collapsible / Compact Voice & Symptom Context */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setIsSymptomExpanded((prev) => !prev)}
                className="w-full rounded-3xl liquid-glass-panel px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:border-violet-300 transition-all cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Sparkles className="h-4 w-4 text-violet-600 shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                    {language === 'bn'
                      ? 'ঐচ্ছিক: লক্ষণ বা ভয়েস নোট যোগ করুন (Add Symptoms or Bangla Voice Note)'
                      : 'Optional: Add Symptoms or Bangla Voice Note'}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-violet-700 shrink-0">
                  <span>{isSymptomExpanded ? 'সংক্ষিপ্ত করুন' : 'খুলুন'}</span>
                  {isSymptomExpanded ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </span>
              </button>

              <AnimatePresence initial={false}>
                {isSymptomExpanded && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={LIQUID_SPRING}
                    className="overflow-hidden"
                  >
                    <VoiceSymptomBar
                      symptomText={symptomText}
                      onSymptomTextChange={setSymptomText}
                      voiceNote={voiceNote}
                      onVoiceNoteChange={setVoiceNote}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* PROMINENT ROYAL PURPLE LIQUID GLASS VERIFY CTA & PROGRESS STATE */}
            <GlassCard variant="violet" className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <GlassBadge tone="violet">
                      {mediaItems.length > 0
                        ? `${mediaItems.length} WebP Photo(s) · ${formatBytes(
                            totalCompressedBytes
                          )}`
                        : language === 'bn'
                        ? 'ডেমো বা নতুন ছবি স্ক্যানের জন্য প্রস্তুত'
                        : 'Ready for Verification'}
                    </GlassBadge>
                  </div>
                  <p className="text-xs sm:text-sm text-violet-950 font-medium">
                    {language === 'bn'
                      ? `${selectedProfile.name}-এর প্রোফাইল ও বাংলাদেশের ওষুধ ডাটাবেস অনুযায়ী তাৎক্ষণিক যাচাই করুন।`
                      : `Cross-check against Bangladesh MedEx database and ${selectedProfile.name}'s clinical profile.`}
                  </p>
                </div>

                <GlassButton
                  variant="primary"
                  size="lg"
                  isLoading={isVerifying}
                  loadingText={
                    language === 'bn'
                      ? 'যাচাই করা হচ্ছে...'
                      : 'Verifying Safety...'
                  }
                  leftIcon={<ShieldCheck className="h-5 w-5" />}
                  onClick={handleRunVerification}
                  className="w-full sm:w-auto min-w-[260px]"
                >
                  {language === 'bn'
                    ? 'ওষুধ ও প্রেসক্রিপশন যাচাই করুন (Verify Now)'
                    : 'Verify Prescription & Strips Now'}
                </GlassButton>
              </div>

              {/* Multi-Step Animated Glass Progress Bar while /api/verify runs */}
              {isVerifying && (
                <div className="rounded-2xl bg-white/85 border border-violet-200 p-4 space-y-2.5">
                  {(language === 'bn'
                    ? PROGRESS_STEPS_BN
                    : PROGRESS_STEPS_EN
                  ).map((stepText, idx) => {
                    const isDone = idx < progressStepIndex;
                    const isCurrent = idx === progressStepIndex;
                    return (
                      <div
                        key={idx}
                        className={`flex items-center gap-2.5 text-xs sm:text-sm transition-opacity ${
                          isDone || isCurrent
                            ? 'text-violet-950 font-semibold opacity-100'
                            : 'text-slate-400 opacity-60'
                        }`}
                      >
                        <CheckCircle2
                          className={`h-4 w-4 shrink-0 ${
                            isDone
                              ? 'text-emerald-600'
                              : isCurrent
                              ? 'text-violet-600 animate-pulse'
                              : 'text-slate-300'
                          }`}
                        />
                        <span>{stepText}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {verifyError && (
                <p
                  role="alert"
                  className="text-xs sm:text-sm font-semibold text-rose-700 bg-rose-50/90 border border-rose-200 rounded-xl px-3.5 py-2.5"
                >
                  {verifyError}
                </p>
              )}
            </GlassCard>
          </motion.div>
        ) : (
          verificationResult && (
            <motion.div
              key="results-workspace"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={LIQUID_SPRING}
              className="max-w-4xl mx-auto"
            >
              <VerdictDashboard
                result={verificationResult}
                profile={selectedProfile}
                language={language}
                onStartNewCheck={() => setViewMode('INTAKE')}
                onUpdateProfileCondition={
                  handleUpdateProfileConditionFromPrompt
                }
              />
            </motion.div>
          )
        )}
      </AnimatePresence>
    </AppShell>
  );
}
