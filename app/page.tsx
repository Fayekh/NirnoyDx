'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  GlassContainer,
  ProfileSelectorPill,
} from '@/components/ui/liquid-glass';
import { SmartUploadTray } from '@/components/intake/smart-upload-tray';
import { VoiceSymptomBar } from '@/components/intake/voice-symptom-bar';
import { VerdictDashboard } from '@/components/results/verdict-dashboard';
import { QuickProfileModal } from '@/components/QuickProfileModal';
import { ClinicalWaitLoader } from '@/components/ClinicalWaitLoader';
import { usePatientStore } from '@/hooks/use-patient-store';
import { saveOfflineVerdict } from '@/lib/offline-cache';
import { translateClinicalTag } from '@/lib/medex-normalizer';
import {
  ensureJsonPayloadUnderLimit,
  validateCombinedPayloadSize,
  FILE_TOO_LARGE_MESSAGE_EN,
  FILE_TOO_LARGE_MESSAGE_BN,
} from '@/lib/media-preprocessor';
import {
  CompressedMedicalImage,
  ClinicalAuditResponse,
  PatientProfile,
} from '@/types/medical';
import { cn } from '@/lib/utils';

export default function VerifyMedicinePage() {
  const {
    profiles,
    activeProfile,
    hasConfiguredProfile,
    setActiveProfileId,
    upsertProfile,
    language,
    saveScanToHistory,
    setPageWash,
  } = usePatientStore();

  const [images, setImages] = useState<CompressedMedicalImage[]>([]);
  const [symptomsText, setSymptomsText] = useState('');
  const [audioBase64, setAudioBase64] = useState<string | undefined>(undefined);
  const [audioMimeType, setAudioMimeType] = useState<string | undefined>(
    undefined
  );
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyStageIndex, setVerifyStageIndex] = useState<number>(0);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [auditResult, setAuditResult] = useState<ClinicalAuditResponse | null>(
    null
  );
  const [isQuickProfileOpen, setIsQuickProfileOpen] = useState(false);
  const [pendingVerifyAfterProfile, setPendingVerifyAfterProfile] =
    useState(false);
  const isSubmittingRef = useRef<boolean>(false);
  const verifyStageTimersRef = useRef<number[]>([]);

  const clearVerifyStageTimers = () => {
    verifyStageTimersRef.current.forEach((id) => window.clearTimeout(id));
    verifyStageTimersRef.current = [];
  };

  React.useEffect(() => {
    return () => {
      verifyStageTimersRef.current.forEach((id) => window.clearTimeout(id));
      verifyStageTimersRef.current = [];
    };
  }, []);

  // Support pre-filling medicines from Check-Up (?medicines=...)
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const medsParam = sp.get('medicines');
    if (medsParam && medsParam.trim()) {
      const cleanMeds = medsParam.trim();
      const timer = window.setTimeout(() => {
        setSymptomsText(cleanMeds);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, []);

  const flaggedImage = images.find(
    (img) => img.qualityCheck && img.qualityCheck.status !== 'GOOD'
  );

  React.useEffect(() => {
    if (
      !auditResult ||
      auditResult.inputStatus === 'IRRELEVANT' ||
      auditResult.inputStatus === 'WRONG_TAB_SYMPTOM' ||
      auditResult.isIrrelevant ||
      auditResult.isIrrelevantPhoto
    ) {
      setPageWash('none');
      return;
    }
    const isDanger =
      auditResult.overallSafetyVerdict === 'HIGH_RISK_ALERT' ||
      auditResult.overallStatus === 'DANGER_ALERT';
    const isCaution =
      auditResult.overallSafetyVerdict === 'NEEDS_DOCTOR_REVIEW' ||
      auditResult.overallStatus === 'CAUTION_NEEDED';
    setPageWash(isDanger ? 'rose' : isCaution ? 'amber' : 'green');
  }, [auditResult, setPageWash]);

  const hasTextInput =
    symptomsText.trim().length >= 3 || Boolean(audioBase64);
  const canVerify = images.length > 0 || hasTextInput;

  const executeVerification = async (overrideProfile?: PatientProfile) => {
    if (!canVerify || isVerifying || isSubmittingRef.current) return;

    const rawPhotoPayloads = images.map((img) => ({
      id: img.id,
      base64Data:
        img.base64Data ||
        (img.base64DataUrl?.includes(',')
          ? img.base64DataUrl.split(',')[1]
          : img.base64DataUrl) ||
        '',
      mimeType: img.mimeType || 'image/webp',
      compressedSizeBytes: img.compressedSizeBytes,
    }));

    const payloadSizeCheck = validateCombinedPayloadSize({
      photos: rawPhotoPayloads,
      voiceAudio: audioBase64 ? { base64Data: audioBase64 } : undefined,
    });
    if (!payloadSizeCheck.valid) {
      setVerifyError(
        language === 'bn'
          ? payloadSizeCheck.errorBn || FILE_TOO_LARGE_MESSAGE_BN
          : payloadSizeCheck.errorEn || FILE_TOO_LARGE_MESSAGE_EN
      );
      return;
    }

    const effectiveProfile =
      overrideProfile || (hasConfiguredProfile ? activeProfile : undefined);

    isSubmittingRef.current = true;
    clearVerifyStageTimers();
    setVerifyStageIndex(0);
    setIsVerifying(true);
    setVerifyError(null);

    const controller = new AbortController();
    const timerId = window.setTimeout(() => controller.abort(), 60000);

    try {
      const jsonCheck = await ensureJsonPayloadUnderLimit({
        photos: rawPhotoPayloads.map(({ id, base64Data, mimeType }) => ({
          id,
          base64Data,
          mimeType,
        })),
        buildBody: (fittedPhotos) => ({
          images: fittedPhotos,
          voiceAudio: audioBase64
            ? {
                base64Data: audioBase64,
                mimeType: audioMimeType || 'audio/webm',
              }
            : undefined,
          patientProfile: effectiveProfile,
          symptomsText,
          language,
          uiLang: language,
        }),
      });

      if (!jsonCheck.ok) {
        setVerifyError(
          language === 'bn'
            ? jsonCheck.errorBn || FILE_TOO_LARGE_MESSAGE_BN
            : jsonCheck.errorEn || FILE_TOO_LARGE_MESSAGE_EN
        );
        return;
      }

      // Stage 1: Reading prescription & strips
      setVerifyStageIndex(1);
      verifyStageTimersRef.current.push(
        window.setTimeout(() => setVerifyStageIndex((prev) => Math.max(prev, 2)), 2400),
        window.setTimeout(() => setVerifyStageIndex((prev) => Math.max(prev, 3)), 5200)
      );

      const response = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: jsonCheck.jsonBody,
        signal: controller.signal,
      });

      setVerifyStageIndex(3);
      const data = await response.json();
      if (!response.ok) {
        setVerifyError(
          data?.error ||
            (language === 'bn'
              ? 'যাচাই প্রক্রিয়ায় ত্রুটি হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Verification could not be completed. Please try again.')
        );
      } else {
        setAuditResult(data);
        const isIrrelevantResult =
          data.inputStatus === 'IRRELEVANT' ||
          data.inputStatus === 'WRONG_TAB_SYMPTOM' ||
          Boolean(data.isIrrelevant) ||
          Boolean(data.isIrrelevantPhoto);

        if (!isIrrelevantResult) {
          const scanId = `scan-${Date.now()}`;
          const medList = data.auditedMedicines || data.auditItems || [];
          const medNames = medList
            .map(
              (m: any) =>
                m.dispensed?.brandName ||
                m.prescribed?.brandName ||
                m.canonicalGenericName
            )
            .filter(Boolean)
            .slice(0, 3)
            .join(' · ');

          const displayProfileName =
            effectiveProfile?.name ||
            (language === 'bn' ? 'প্রেসক্রিপশন যাচাই' : 'Prescription Check');

          void saveOfflineVerdict(scanId, displayProfileName, data);

          saveScanToHistory({
            id: scanId,
            timestamp: new Date().toISOString(),
            profileId: effectiveProfile?.id || '',
            profileName: displayProfileName,
            mode:
              data.verificationMode || data.detectedMode || 'DISPENSING_CHECK',
            verdict:
              data.overallSafetyVerdict ||
              (data.overallStatus === 'DANGER_ALERT'
                ? 'HIGH_RISK_ALERT'
                : data.overallStatus === 'CAUTION_NEEDED'
                  ? 'NEEDS_DOCTOR_REVIEW'
                  : 'ALL_CLEAR'),
            summaryBn:
              medNames ||
              data.overallTitleBn ||
              data.patientSummaryBn ||
              'ঔষধ যাচাই',
            summaryEn:
              medNames ||
              data.overallTitleEn ||
              data.patientSummaryEn ||
              'Medicine verification',
            medicineCount: medList.length,
          });
        }
      }
    } catch {
      setVerifyError(
        language === 'bn'
          ? 'ইন্টারনেট সংযোগ যাচাই করে আবার চেষ্টা করুন।'
          : 'Network error. Please check your connection and try again.'
      );
    } finally {
      window.clearTimeout(timerId);
      clearVerifyStageTimers();
      isSubmittingRef.current = false;
      setIsVerifying(false);
    }
  };

  const handleRunVerification = async () => {
    if (!canVerify || isVerifying || isSubmittingRef.current) return;
    await executeVerification();
  };

  const handleReset = () => {
    setAuditResult(null);
    setImages([]);
    setSymptomsText('');
    setAudioBase64(undefined);
    setAudioMimeType(undefined);
    setVerifyError(null);
  };

  return (
    <GlassContainer>
      <AnimatePresence mode="wait">
        {isVerifying ? (
          <motion.div
            key="verify-waiting"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-lg mx-auto py-8 sm:py-14"
          >
            <ClinicalWaitLoader
              mode="prescription"
              language={language}
              activeStageIndex={verifyStageIndex}
            />
          </motion.div>
        ) : auditResult ? (
          <motion.div
            key="verdict-results"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <VerdictDashboard
              result={auditResult}
              language={language}
              onReset={handleReset}
            />
          </motion.div>
        ) : (
          <motion.div
            key="verify-intake"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6 md:space-y-0 md:grid md:grid-cols-12 md:gap-6 lg:gap-8 md:items-stretch md:pt-2"
          >
            {/* Left Column on Tablet & Desktop: Patient Selector, Editorial Heading, Clinical Context & Verify CTA */}
            <div className="md:col-span-6 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                {/* Top Row: Patient Profile Selector Pill */}
                <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                  <ProfileSelectorPill
                    profiles={profiles}
                    activeProfile={activeProfile}
                    onSelectProfile={setActiveProfileId}
                    onOpenQuickProfile={() => {
                      setPendingVerifyAfterProfile(false);
                      setIsQuickProfileOpen(true);
                    }}
                    language={language}
                  />
                </div>

                {/* Editorial Two-Line Heading */}
                <h1 className="text-[34px] lg:text-[42px] leading-[1.12] font-bold tracking-tight text-[#111815] whitespace-pre-line">
                  {language === 'bn'
                    ? 'নিজের ঔষধ\nযাচাই করুন'
                    : 'Check before\nyou take.'}
                </h1>

                {/* Mobile-only Concentric Camera Upload Tray (Above the Verify your Medicines card on mobile) */}
                <div className="md:hidden pt-1">
                  <SmartUploadTray
                    images={images}
                    onImagesChange={setImages}
                    language={language}
                    maxImages={12}
                  />
                </div>

                {/* Active Patient Profile & Medicine Check Card (Below upload logo on Mobile, Left column on Tablet & Desktop) */}
                <div className="block glass-card p-4 sm:p-5 space-y-3">
                  {hasConfiguredProfile ? (
                    <>
                      <div className="relative z-10 flex items-center justify-between">
                        <div className="flex items-center gap-2 text-[13px] font-semibold text-[#133829]">
                          <UserCheck className="w-4 h-4 shrink-0" />
                          <span>
                            {language === 'bn'
                              ? 'সক্রিয় রোগীর প্রোফাইল'
                              : 'Active Patient Profile'}
                          </span>
                        </div>
                        <span className="text-[12px] text-[#64706A] font-medium tabular-nums">
                          {activeProfile.name} · {activeProfile.age}{' '}
                          {language === 'bn' ? 'বছর' : 'y'}
                        </span>
                      </div>

                      <div className="relative z-10 flex flex-wrap gap-1.5">
                        {activeProfile.chronicConditions.map((cond) => (
                          <span
                            key={cond}
                            className="px-3 py-1 rounded-full bg-[#EAF0EC] text-[#133829] text-[12px] font-medium"
                          >
                            {translateClinicalTag(cond, language)}
                          </span>
                        ))}
                        {activeProfile.allergies.map((allergy) => (
                          <span
                            key={allergy}
                            className="px-3 py-1 rounded-full bg-[#FDE2E2] text-[#C53030] text-[12px] font-medium"
                          >
                            {language === 'bn' ? 'অ্যালার্জি: ' : 'Allergy: '}
                            {translateClinicalTag(allergy, language)}
                          </span>
                        ))}
                        {activeProfile.pregnancyOrLactation && (
                          <span className="px-3 py-1 rounded-full bg-[#FBF0D1] text-[#B46914] text-[12px] font-medium">
                            {language === 'bn'
                              ? 'গর্ভাবস্থা / স্তন্যদান'
                              : 'Pregnant / Nursing'}
                          </span>
                        )}
                        {activeProfile.chronicConditions.length === 0 &&
                          activeProfile.allergies.length === 0 &&
                          !activeProfile.pregnancyOrLactation && (
                            <span className="text-[12px] text-[#64706A]">
                              {language === 'bn'
                                ? 'কোনো দীর্ঘমেয়াদী রোগ বা অ্যালার্জি যুক্ত করা নেই'
                                : 'No chronic conditions or allergies recorded'}
                            </span>
                          )}
                      </div>

                      {activeProfile.healthNotes && (
                        <p className="relative z-10 text-[12px] text-[#53645C] bg-white/70 rounded-xl px-3.5 py-2 border border-white/60 leading-snug">
                          {activeProfile.healthNotes}
                        </p>
                      )}
                    </>
                  ) : (
                    <div className="relative z-10 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-[13px] font-semibold text-[#133829]">
                          <UserCheck className="w-4 h-4 shrink-0" />
                          <span>
                            {language === 'bn'
                              ? 'আপনার ঔষধ যাচাই করুন'
                              : 'Verify your Medicines'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPendingVerifyAfterProfile(false);
                            setIsQuickProfileOpen(true);
                          }}
                          className="text-[12px] font-semibold text-[#133829] hover:underline cursor-pointer shrink-0"
                        >
                          {language === 'bn'
                            ? '+ প্রোফাইল তৈরি করুন'
                            : '+ Create profile'}
                        </button>
                      </div>
                      <p className="text-[12px] text-[#53645C] leading-snug">
                        {language === 'bn'
                          ? 'প্রেসক্রিপশনের সাথে ঔষধ মেলানোর জন্য কোনো প্রোফাইল লাগবে না। তবে লক্ষণ যাচাই করতে সংক্ষিপ্ত প্রোফাইল নির্বাচন করুন।'
                          : 'You can verify your medicines with your prescription directly without a profile. To check symptoms, select or create a profile.'}
                      </p>
                    </div>
                  )}

                  <div className="relative z-10 pt-2 border-t border-[#EFF3F0] flex items-center justify-between gap-2 text-[12px] text-[#64706A]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#157F4B] shrink-0" />
                      {language === 'bn'
                        ? '২১,০০০+ ঔষধের সাথে যাচাই করুন'
                        : 'Check across 21,000+ Medicines'}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {flaggedImage && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FBF0D1] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A4D0B]">
                          <AlertTriangle className="w-3 h-3 text-[#B46914]" />
                          {language === 'bn' ? 'ছবি যাচাই করুন' : 'Check photo quality'}
                        </span>
                      )}
                      <span className="font-semibold text-[#133829] tabular-nums">
                        {images.length}/12 {language === 'bn' ? 'ছবি' : 'photos'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Controls: Voice/Text Input Bar + Primary Verify CTA in Crisp White Card on Mobile & Desktop */}
              <div className="space-y-3 bg-white p-4 sm:p-5 rounded-2xl border border-[#E4EAE6] shadow-2xs">
                <p className="block text-[13px] font-semibold tracking-tight text-[#111815]">
                  {language === 'bn'
                    ? 'ঔষধের নাম বা লক্ষণ লিখুন (ছবি ছাড়াও যাচাই করা যাবে)'
                    : 'Type medicine names or symptoms (works with or without photos)'}
                </p>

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
                  placeholder={
                    language === 'bn'
                      ? 'যেমন: Napa 500mg, Sergel 20mg বা আপনার লক্ষণ লিখুন...'
                      : 'e.g. Napa 500mg, Sergel 20mg, or your symptoms...'
                  }
                />

                {verifyError && (
                  <div className="flex items-start gap-2 rounded-xl bg-[#FDE2E2]/80 border border-[#F5C2C2] px-3.5 py-2.5 text-[12px] font-medium text-[#C53030]">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{verifyError}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canVerify || isVerifying}
                  onClick={handleRunVerification}
                  className={cn(
                    'w-full py-4 rounded-xl text-[15px] font-semibold flex items-center justify-center gap-2 transition-all duration-150',
                    canVerify && !isVerifying
                      ? 'bg-[#133829] text-white hover:bg-[#0f2d21] cursor-pointer shadow-xs'
                      : 'bg-[#DCE2DF] text-[#53645C] cursor-not-allowed'
                  )}
                >
                  <span>{language === 'bn' ? 'যাচাই করুন' : 'Verify'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Right Column on Tablet & Desktop: Concentric Circle Camera & 12-Image Upload Studio */}
            <div className="hidden md:flex md:col-span-6 flex-col justify-center min-h-[430px]">
              <SmartUploadTray
                images={images}
                onImagesChange={setImages}
                language={language}
                maxImages={12}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <QuickProfileModal
        isOpen={isQuickProfileOpen}
        onClose={() => {
          setIsQuickProfileOpen(false);
          setPendingVerifyAfterProfile(false);
        }}
        profiles={profiles}
        language={language}
        onSelectExistingProfile={(id) => {
          setActiveProfileId(id);
          setIsQuickProfileOpen(false);
          const chosen = profiles.find((p) => p.id === id);
          if (pendingVerifyAfterProfile && chosen) {
            setPendingVerifyAfterProfile(false);
            void executeVerification(chosen);
          }
        }}
        onSaveNewProfile={(newProfile) => {
          upsertProfile(newProfile);
          setActiveProfileId(newProfile.id);
          setIsQuickProfileOpen(false);
          if (pendingVerifyAfterProfile) {
            setPendingVerifyAfterProfile(false);
            void executeVerification(newProfile);
          }
        }}
      />
    </GlassContainer>
  );
}
