'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Stethoscope,
  Sparkles,
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  HelpCircle,
  HeartPulse,
  Thermometer,
  Brain,
  Flame,
  Wind,
  Activity,
  FileText,
  Upload,
  Trash2,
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
import { DEFAULT_FAMILY_PROFILES } from '@/components/intake/family-profile-bar';
import { VoiceSymptomBar } from '@/components/intake/voice-symptom-bar';
import { compressMedicalImage, formatBytes } from '@/lib/media-preprocessor';
import type {
  PatientProfile,
  CompressedMediaItem,
  VoiceNotePayload,
  VerificationRequestPayload,
  VerificationResponse,
} from '@/types/kurenix';

interface QuickBodySymptomArea {
  id: string;
  titleBn: string;
  titleEn: string;
  promptBn: string;
  promptEn: string;
  specialistPreviewBn: string;
  icon: React.ComponentType<{ className?: string }>;
}

const BODY_SYMPTOM_AREAS: QuickBodySymptomArea[] = [
  {
    id: 'fever',
    titleBn: 'জ্বর ও দুর্বলতা / Fever',
    titleEn: 'Fever & Weakness',
    promptBn:
      'গত ৩ দিন ধরে জ্বর (১০১ ডিগ্রি), শরীর ব্যথা, মাথাব্যথা এবং প্রচণ্ড দুর্বলতা লাগছে।',
    promptEn:
      'Fever around 101F for the past 3 days with body ache, headache, and generalized weakness.',
    specialistPreviewBn: 'মেডিসিন বিশেষজ্ঞ / Internal Medicine',
    icon: Thermometer,
  },
  {
    id: 'headache',
    titleBn: 'মাথা ঘোরা বা ব্যথা / Headache & Vertigo',
    titleEn: 'Headache & Vertigo',
    promptBn:
      'মাথার একপাশে তীব্র ব্যথা (মাইগ্রেন), আলো দেখলে কষ্ট হয় এবং মাথা ঘুরছে।',
    promptEn:
      'Throbbing one-sided migraine headache with light sensitivity and episodic dizziness/vertigo.',
    specialistPreviewBn: 'নিউরোমেডিসিন বা নাক-কান-গলা বিশেষজ্ঞ',
    icon: Brain,
  },
  {
    id: 'gastric',
    titleBn: 'বুক জ্বালাপোড়া বা পেট ব্যথা / Gastric & Abdomen',
    titleEn: 'Gastric & Abdominal Pain',
    promptBn:
      'খাবার পর বুক জ্বালাপোড়া করে, পেটের উপরের দিকে ব্যথা এবং টক ঢেকুর উঠছে।',
    promptEn:
      'Burning sensation in the chest after meals, upper abdominal pain, bloating, and acid reflux.',
    specialistPreviewBn: 'গ্যাস্ট্রোএন্টারোলজি বা মেডিসিন বিশেষজ্ঞ',
    icon: Flame,
  },
  {
    id: 'breathing',
    titleBn: 'শ্বাসকষ্ট বা কাশি / Breathing & Cough',
    titleEn: 'Breathing & Cough',
    promptBn:
      'রাতে শুকনো কাশি বাড়ছে, শ্বাস নিতে গেলে বুকে বাঁশির মতো শব্দ হয় এবং ধুলাবালিতে হাঁচি হয়।',
    promptEn:
      'Worsening nighttime dry cough, mild wheezing, shortness of breath, and dust allergy.',
    specialistPreviewBn: 'বক্ষব্যাধি ও অ্যাজমা বিশেষজ্ঞ / Pulmonologist',
    icon: Wind,
  },
  {
    id: 'chest_bp',
    titleBn: 'বুক ধরফর বা প্রেশার / Chest & BP',
    titleEn: 'Palpitations & High BP',
    promptBn:
      'মাঝে মাঝে বুক ধরফর করে, ঘাড়ের পেছনে ব্যথা লাগে এবং প্রেশার ১৪৫/৯৫ পাওয়া গেছে।',
    promptEn:
      'Occasional heart palpitations, neck stiffness, and elevated blood pressure around 145/95 mmHg.',
    specialistPreviewBn: 'হৃদরোগ ও মেডিসিন বিশেষজ্ঞ / Cardiologist',
    icon: HeartPulse,
  },
  {
    id: 'nerve_joint',
    titleBn: 'হাত-পা ঝিনঝিন বা ব্যথা / Nerve & Joint Pain',
    titleEn: 'Nerve & Joint Pain',
    promptBn:
      'ডায়াবেটিস আছে, পায়ের পাতা ঝিনঝিন ও অবশ লাগে এবং হাঁটুতে ব্যথা করছে।',
    promptEn:
      'Tingling and numbness in both feet (diabetic neuropathy symptoms) along with knee joint pain.',
    specialistPreviewBn: 'নিউরোমেডিসিন বা হরমোন বিশেষজ্ঞ',
    icon: Activity,
  },
];

export default function SymptomTriagePage() {
  const [selectedProfile, setSelectedProfile] = useState<PatientProfile>(
    DEFAULT_FAMILY_PROFILES[1]
  );
  const [language, setLanguage] = useState<'bn' | 'en'>('bn');
  const [viewState, setViewState] = useState<'INTAKE' | 'TRIAGE_RESULT'>(
    'INTAKE'
  );

  const [selectedAreaId, setSelectedAreaId] = useState<string>('gastric');
  const [symptomText, setSymptomText] = useState<string>(
    BODY_SYMPTOM_AREAS[2].promptBn
  );
  const [voiceNote, setVoiceNote] = useState<VoiceNotePayload | null>(null);
  const [labPhoto, setLabPhoto] = useState<CompressedMediaItem | null>(null);
  const [isCompressingLab, setIsCompressingLab] = useState<boolean>(false);

  const [isRunningCheckup, setIsRunningCheckup] = useState<boolean>(false);
  const [checkupError, setCheckupError] = useState<string | null>(null);
  const [triageResponse, setTriageResponse] =
    useState<VerificationResponse | null>(null);
  const [checkedQuestions, setCheckedQuestions] = useState<
    Record<number, boolean>
  >({});

  const handleSelectBodyArea = (area: QuickBodySymptomArea) => {
    setSelectedAreaId(area.id);
    setSymptomText(language === 'bn' ? area.promptBn : area.promptEn);
  };

  const handleLabReportUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setIsCompressingLab(true);
    try {
      const compressed = await compressMedicalImage(file, 2);
      if (labPhoto) URL.revokeObjectURL(labPhoto.previewUrl);
      setLabPhoto(compressed);
    } catch {
      // Ignore compression error
    } finally {
      setIsCompressingLab(false);
    }
  };

  const handleRunTriageCheckup = async () => {
    setCheckupError(null);
    setIsRunningCheckup(true);

    try {
      const payload: VerificationRequestPayload = {
        profile: selectedProfile,
        images: labPhoto
          ? [{ base64Data: labPhoto.base64Data, mimeType: labPhoto.mimeType }]
          : [],
        voiceAudio: voiceNote
          ? {
              base64Data: voiceNote.base64Data,
              mimeType: voiceNote.mimeType,
            }
          : undefined,
        symptomText:
          symptomText.trim() ||
          'জ্বর, মাথাব্যথা এবং গ্যাস্ট্রিকের সমস্যা হচ্ছে। কোন বিশেষজ্ঞ ডাক্তার দেখাবো?',
        language,
      };

      const res = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || 'চেকআপ সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।'
        );
      }

      const typed = data as VerificationResponse;
      setTriageResponse(typed);
      setCheckedQuestions({});

      // Save to localStorage history so it shows up in /profiles
      try {
        const raw = window.localStorage.getItem(SCAN_HISTORY_STORAGE_KEY);
        const existing: SavedScanHistoryEntry[] = raw ? JSON.parse(raw) : [];
        const entry: SavedScanHistoryEntry = {
          id: `triage_${Date.now()}`,
          createdAt: new Date().toISOString(),
          profileId: selectedProfile.id,
          profileName: selectedProfile.name,
          scenarioMode: 'SYMPTOM_TRIAGE',
          verdictLevel: typed.verdictLevel,
          verdictTitleBn:
            typed.triage?.recommendedSpecialistBn || typed.verdictTitleBn,
          verdictTitleEn:
            typed.triage?.recommendedSpecialistEn || typed.verdictTitleEn,
          medicineCount: typed.auditedMedicines.length,
          medicineSummary: [
            typed.triage?.recommendedSpecialistEn || 'Primary Triage Checkup',
          ],
          fullResponse: typed,
        };
        window.localStorage.setItem(
          SCAN_HISTORY_STORAGE_KEY,
          JSON.stringify([entry, ...existing].slice(0, 25))
        );
      } catch {
        // Ignore storage quota errors
      }

      setViewState('TRIAGE_RESULT');
    } catch (err: unknown) {
      setCheckupError(
        err instanceof Error ? err.message : 'চেকআপ প্রক্রিয়ায় সমস্যা হয়েছে।'
      );
    } finally {
      setIsRunningCheckup(false);
    }
  };

  const triageData = triageResponse?.triage;
  const urgency = triageData?.urgencyLevel || 'ROUTINE';

  return (
    <AppShell
      language={language}
      onLanguageChange={setLanguage}
      selectedProfile={selectedProfile}
      onSelectProfile={setSelectedProfile}
    >
      <div className="max-w-4xl mx-auto space-y-6">
        <AnimatePresence mode="wait">
          {viewState === 'INTAKE' ? (
            <motion.div
              key="triage-intake"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={LIQUID_SPRING}
              className="space-y-6"
            >
              {/* Header & Active Family Profile Context */}
              <GlassCard className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-700">
                      <Stethoscope className="h-4 w-4" />
                      <span>
                        {language === 'bn'
                          ? 'প্রাথমিক স্বাস্থ্য চেকআপ ও বিশেষজ্ঞ গাইড'
                          : 'Primary Symptom Checkup & Specialist Finder'}
                      </span>
                    </div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                      {language === 'bn'
                        ? 'আপনার লক্ষণ বলুন — কোন বিশেষজ্ঞ ডাক্তার দেখাবেন জেনে নিন'
                        : 'Describe Your Symptoms & Find the Right Specialist Doctor'}
                      </h1>
                    <p className="text-xs sm:text-sm text-slate-600">
                      {language === 'bn'
                        ? 'বাংলা বা বাংলিশে আপনার শারীরিক সমস্যার কথা লিখুন বা ভয়েস দিন। KureNix আপনার বয়স ও দীর্ঘমেয়াদী রোগ অনুযায়ী সম্ভাব্য কারণ ও সঠিক বিশেষজ্ঞ ডাক্তারের বিভাগ জানিয়ে দেবে।'
                        : 'Speak or type your symptoms in Bangla, Banglish, or English. KureNix factors in your age and chronic history to recommend the right medical department.'}
                    </p>
                  </div>

                  <GlassBadge tone="violet" className="dosage-num">
                    {selectedProfile.name} ({selectedProfile.age}Y ·{' '}
                    {selectedProfile.gender})
                  </GlassBadge>
                </div>

                {/* Patient Chronic History Pill Strip */}
                <div className="rounded-2xl bg-violet-50/80 border border-violet-200/80 px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs text-violet-950 dosage-num">
                  <span className="font-bold">
                    {language === 'bn'
                      ? 'বিবেচনাধীন দীর্ঘমেয়াদী রোগ:'
                      : 'Active Clinical Context:'}
                  </span>
                  <span>
                    {selectedProfile.chronicConditions.length > 0
                      ? selectedProfile.chronicConditions.join(' · ')
                      : language === 'bn'
                      ? 'কোনো দীর্ঘমেয়াদী রোগ নথিভুক্ত নেই'
                      : 'No chronic conditions'}
                  </span>
                </div>
              </GlassCard>

              {/* Step 1: Body Area / Common Symptom Quick-Select Grid */}
              <GlassCard className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-violet-600" />
                    <span>
                      {language === 'bn'
                        ? '১. প্রধান সমস্যা বা শরীরের অংশ নির্বাচন করুন (Quick Select)'
                        : '1. Select Primary Symptom Area (1-Tap Fill)'}
                    </span>
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {BODY_SYMPTOM_AREAS.map((area) => {
                    const Icon = area.icon;
                    const isSelected = selectedAreaId === area.id;
                    return (
                      <motion.button
                        key={area.id}
                        type="button"
                        transition={LIQUID_SPRING}
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => handleSelectBodyArea(area)}
                        className={`rounded-2xl p-3.5 text-left transition-all cursor-pointer border flex flex-col justify-between gap-2 ${
                          isSelected
                            ? 'bg-gradient-to-br from-violet-600 to-purple-600 text-white border-violet-400 shadow-[0_12px_25px_-6px_rgba(124,58,237,0.40)]'
                            : 'bg-white/80 text-slate-800 border-violet-200/70 hover:bg-violet-50/70 hover:border-violet-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                              isSelected
                                ? 'bg-white/20 text-white'
                                : 'bg-violet-100 text-violet-700'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="text-xs sm:text-sm font-bold leading-snug">
                            {language === 'bn' ? area.titleBn : area.titleEn}
                          </span>
                        </div>
                        <span
                          className={`text-[11px] font-medium ${
                            isSelected ? 'text-violet-100' : 'text-slate-500'
                          }`}
                        >
                          → {area.specialistPreviewBn}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </GlassCard>

              {/* Step 2: Voice & Symptom Bar */}
              <VoiceSymptomBar
                symptomText={symptomText}
                onSymptomTextChange={setSymptomText}
                voiceNote={voiceNote}
                onVoiceNoteChange={setVoiceNote}
              />

              {/* Step 3: Optional Lab Report Photo Attachment */}
              <GlassCard className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
                    <FileText className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                      {language === 'bn'
                        ? 'ঐচ্ছিক: সাম্প্রতিক রক্ত বা ল্যাব টেস্ট রিপোর্ট যুক্ত করুন'
                        : 'Optional: Attach a Recent Blood or Lab Test Report'}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {language === 'bn'
                        ? 'CBC, Creatinine, SGPT বা RBS রিপোর্ট থাকলে ছবি দিন।'
                        : 'Upload CBC, Creatinine, SGPT, or RBS lab sheet for deeper triage.'}
                    </p>
                  </div>
                </div>

                {labPhoto ? (
                  <div className="flex items-center gap-3 bg-violet-50/90 border border-violet-200 rounded-2xl px-3.5 py-2">
                    <span className="text-xs font-bold text-violet-950 dosage-num">
                      Lab WebP ({formatBytes(labPhoto.compressedSizeBytes)})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(labPhoto.previewUrl);
                        setLabPhoto(null);
                      }}
                      className="text-rose-600 hover:text-rose-700 cursor-pointer"
                      aria-label="Remove lab photo"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <label className="inline-flex items-center gap-2 rounded-2xl bg-white/90 border border-violet-200/80 px-4 py-2.5 text-xs font-bold text-violet-900 hover:bg-violet-50 cursor-pointer shadow-sm">
                    <Upload className="h-4 w-4 text-violet-600" />
                    <span>
                      {isCompressingLab
                        ? 'কমপ্রেস হচ্ছে...'
                        : language === 'bn'
                        ? 'ল্যাব রিপোর্ট দিন'
                        : 'Attach Lab Report'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLabReportUpload}
                      className="sr-only"
                    />
                  </label>
                )}
              </GlassCard>

              {checkupError && (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-500/12 border border-rose-500/35 p-4 text-xs sm:text-sm font-semibold text-rose-900"
                >
                  {checkupError}
                </div>
              )}

              {/* Primary CTA Button */}
              <div className="rounded-3xl liquid-glass-card p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <p className="text-xs sm:text-sm font-bold text-slate-900">
                    {language === 'bn'
                      ? `${selectedProfile.name}-এর লক্ষণ ও ইতিহাস অনুযায়ী বিশেষজ্ঞ গাইড তৈরি করুন`
                      : `Ready to analyze symptoms for ${selectedProfile.name}`}
                  </p>
                  <p className="text-xs text-slate-600">
                    {language === 'bn'
                      ? 'কোনো ওষুধের নাম মুখস্থ না করে সঠিক বিভাগের বিশেষজ্ঞ ডাক্তার নির্বাচন করুন।'
                      : 'Non-alarmist clinical guidance and doctor chamber checklist.'}
                  </p>
                </div>

                <GlassButton
                  size="lg"
                  variant="primary"
                  isLoading={isRunningCheckup}
                  loadingText={
                    language === 'bn'
                      ? 'লক্ষণ বিশ্লেষণ হচ্ছে...'
                      : 'Analyzing Symptoms...'
                  }
                  leftIcon={<Stethoscope className="h-5 w-5" />}
                  onClick={handleRunTriageCheckup}
                  className="sm:min-w-[310px]"
                >
                  {language === 'bn'
                    ? 'প্রাথমিক চেকআপ ও বিশেষজ্ঞ ডাক্তার খুঁজুন (Run AI Checkup)'
                    : 'Run AI Checkup & Find Specialist'}
                </GlassButton>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="triage-result"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={LIQUID_SPRING}
              className="space-y-6"
            >
              {/* Top Back Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl liquid-glass-panel px-4 sm:px-5 py-3">
                <GlassButton
                  size="sm"
                  variant="secondary"
                  leftIcon={<ArrowLeft className="h-4 w-4" />}
                  onClick={() => setViewState('INTAKE')}
                >
                  {language === 'bn'
                    ? '← নতুন চেকআপ (Start Over)'
                    : '← Start New Checkup'}
                </GlassButton>

                <GlassBadge tone="violet" className="dosage-num">
                  Patient: {selectedProfile.name} ({selectedProfile.age}Y)
                </GlassBadge>
              </div>

              {/* 1. Urgency Level Banner */}
              <div
                className={`rounded-3xl p-5 sm:p-6 flex items-start gap-4 ${
                  urgency === 'URGENT_ER'
                    ? 'verdict-glass-danger text-rose-950'
                    : urgency === 'SOON'
                    ? 'verdict-glass-caution text-amber-950'
                    : 'verdict-glass-safe text-emerald-950'
                }`}
              >
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-md ${
                    urgency === 'URGENT_ER'
                      ? 'bg-rose-600'
                      : urgency === 'SOON'
                      ? 'bg-amber-500'
                      : 'bg-emerald-600'
                  }`}
                >
                  {urgency === 'URGENT_ER' ? (
                    <ShieldAlert className="h-6 w-6" />
                  ) : urgency === 'SOON' ? (
                    <AlertTriangle className="h-6 w-6" />
                  ) : (
                    <CheckCircle2 className="h-6 w-6" />
                  )}
                </div>

                <div className="space-y-1">
                  <span className="text-xs font-bold uppercase tracking-wider">
                    {urgency === 'URGENT_ER'
                      ? 'জরুরি চিকিৎসা প্রয়োজন · URGENT EMERGENCY CARE'
                      : urgency === 'SOON'
                      ? 'দ্রুত ডাক্তারের পরামর্শ নিন · CONSULT DOCTOR SOON'
                      : 'সাধারণ আউটডোর চেকআপ · ROUTINE CHAMBER VISIT'}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold">
                    {language === 'bn'
                      ? triageResponse?.verdictTitleBn
                      : triageResponse?.verdictTitleEn}
                  </h2>
                  <p className="text-xs sm:text-sm opacity-90">
                    {language === 'bn'
                      ? triageResponse?.verdictSummaryBn
                      : triageResponse?.verdictSummaryEn}
                  </p>
                </div>
              </div>

              {/* 2. Recommended Specialist Card */}
              <GlassCard className="p-5 sm:p-6 bg-gradient-to-br from-violet-600/12 via-purple-500/8 to-white/95 border-violet-300 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-700">
                  <Stethoscope className="h-4 w-4" />
                  <span>
                    {language === 'bn'
                      ? 'প্রস্তাবিত বিশেষজ্ঞ ডাক্তার (Recommended Specialist Department)'
                      : 'Recommended Specialist Department in Bangladesh'}
                  </span>
                </div>
                <h3 className="text-2xl sm:text-3xl font-bold text-violet-950">
                  {language === 'bn'
                    ? triageData?.recommendedSpecialistBn ||
                      'মেডিসিন বিশেষজ্ঞ (Internal Medicine Specialist)'
                    : triageData?.recommendedSpecialistEn ||
                      'Internal Medicine Specialist'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {language === 'bn'
                    ? `${selectedProfile.name}-এর বয়স (${selectedProfile.age} বছর), দীর্ঘমেয়াদী শারীরিক অবস্থা (${
                        selectedProfile.chronicConditions.join(', ') || 'সাধারণ'
                      }) এবং বর্ণিত লক্ষণগুলো বিবেচনা করে এই বিভাগের বিশেষজ্ঞ ডাক্তার দেখানো সবচেয়ে নিরাপদ ও কার্যকর হবে।`
                    : `Based on ${selectedProfile.name}'s age (${selectedProfile.age}Y), chronic profile, and reported symptoms, consulting this specialist department is recommended.`}
                </p>
              </GlassCard>

              {/* 3. Probable Condition Categories */}
              <div className="space-y-3">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 px-1">
                  {language === 'bn'
                    ? 'সম্ভাব্য কারণসমূহ (Probable Condition Categories — ভয়ের কিছু নেই)'
                    : 'Probable Condition Categories (Educational Overview)'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(triageData?.possibleConditionCategories || []).map(
                    (cat, idx) => (
                      <GlassCard key={idx} className="p-4 sm:p-5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm sm:text-base font-bold text-violet-950">
                            {language === 'bn' ? cat.nameBn : cat.nameEn}
                          </span>
                          <GlassBadge tone="violet" className="dosage-num">
                            #{idx + 1}
                          </GlassBadge>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                          {language === 'bn'
                            ? cat.probabilityNoteBn
                            : cat.probabilityNoteEn}
                        </p>
                      </GlassCard>
                    )
                  )}
                </div>
              </div>

              {/* 4. Interactive "Questions to Ask Your Doctor" Checklist */}
              <GlassCard className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="h-5 w-5 text-violet-600" />
                    <h3 className="text-base sm:text-lg font-bold text-slate-900">
                      {language === 'bn'
                        ? 'চেম্বারে ডাক্তারকে জিজ্ঞেস করার প্রশ্নাবলী (Checklist)'
                        : 'Questions to Ask Your Doctor in the Chamber'}
                    </h3>
                  </div>
                  <span className="text-xs text-slate-500">
                    {language === 'bn'
                      ? 'চেম্বারে যাওয়ার সময় টিক দিন'
                      : 'Tap to check off'}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {(language === 'bn'
                    ? triageData?.questionsForDoctorBn || []
                    : triageData?.questionsForDoctorEn || []
                  ).map((q, idx) => {
                    const isChecked = Boolean(checkedQuestions[idx]);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setCheckedQuestions((prev) => ({
                            ...prev,
                            [idx]: !prev[idx],
                          }))
                        }
                        className={`w-full text-left rounded-2xl p-3.5 border transition-all flex items-start gap-3 cursor-pointer ${
                          isChecked
                            ? 'bg-violet-50/90 border-violet-300 text-slate-500 line-through'
                            : 'bg-white/85 border-violet-200/70 text-slate-800 hover:border-violet-300'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-xs font-bold dosage-num ${
                            isChecked
                              ? 'bg-violet-600 text-white'
                              : 'bg-violet-100 text-violet-800'
                          }`}
                        >
                          {isChecked ? '✓' : idx + 1}
                        </span>
                        <span className="text-xs sm:text-sm font-medium leading-relaxed">
                          {q}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </GlassCard>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AppShell>
  );
}
