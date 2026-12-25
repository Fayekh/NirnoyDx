'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  AlertTriangle,
  ShieldAlert,
  ArrowLeft,
  ChevronRight,
  Stethoscope,
  Camera,
  Info,
  Store,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  PharmacyRadarDrawer,
  type RadarTargetMedicine,
} from '@/components/PharmacyRadarDrawer';
import { DoctorBangladeshSection } from '@/components/triage/DoctorBangladeshSection';
import { ProfileAttributionPill } from '@/components/ui/ProfileAttributionPill';
import { usePatientStore } from '@/hooks/use-patient-store';
import { normalizeDoctorBangladeshCitySlug } from '@/lib/doctor-bangladesh-engine';
import {
  translateClinicalAssumptionBn,
  translateSymptomPhraseBn,
} from '@/lib/clinical-triage-engine';
import { ClinicalAuditResponse, DispensingAuditItem } from '@/types/medical';
import { sanitizeClinicalText } from '@/lib/medex-normalizer';
import { cn } from '@/lib/utils';

interface VerdictDashboardProps {
  result: ClinicalAuditResponse;
  language: 'bn' | 'en';
  onReset: () => void;
}

export function VerdictDashboard({
  result,
  language,
  onReset,
}: VerdictDashboardProps) {
  const router = useRouter();
  const { activeMemberProfile, updateMemberCity } = usePatientStore();
  const [binaryAnswer, setBinaryAnswer] = useState<'YES' | 'NO' | null>(null);
  const [radarMedicine, setRadarMedicine] =
    useState<RadarTargetMedicine | null>(null);
  const [radarBatchMedicines, setRadarBatchMedicines] = useState<
    RadarTargetMedicine[] | null
  >(null);
  const [showSpecialistFinder, setShowSpecialistFinder] = useState(false);

  const activeCitySlug = normalizeDoctorBangladeshCitySlug(
    activeMemberProfile.preferredCitySlug ||
      activeMemberProfile.backgroundVault.city ||
      activeMemberProfile.preferredDivision ||
      'rajshahi'
  );

  // Strict early-return guard for IRRELEVANT or WRONG_TAB_SYMPTOM inputs:
  // Render ONLY a clean retry card — zero clinical cards, zero Ask Your Doctor, zero Stock Radar.
  const isWrongTabSymptom =
    result.inputStatus === 'WRONG_TAB_SYMPTOM' ||
    result.verificationMode === 'WRONG_TAB_SYMPTOM';
  const isIrrelevantInput =
    isWrongTabSymptom ||
    result.inputStatus === 'IRRELEVANT' ||
    result.verificationMode === 'IRRELEVANT' ||
    Boolean(result.isIrrelevant) ||
    Boolean(result.isIrrelevantPhoto);

  if (isIrrelevantInput) {
    const retryMessage = sanitizeClinicalText(
      language === 'bn'
        ? result.userMessageBn ||
            (isWrongTabSymptom
              ? 'এই ছবিটি প্রেসক্রিপশন বা ঔষধের পাতার বদলে শারীরিক লক্ষণের ছবি মনে হচ্ছে। লক্ষণ যাচাই ও বিশেষজ্ঞ ডাক্তারের পরামর্শের জন্য চেক-আপ ব্যবহার করুন।'
              : 'এই ছবিতে কোনো প্রেসক্রিপশন, ঔষধের পাতা বা টেস্ট রিপোর্ট দেখা যাচ্ছে না। অনুগ্রহ করে প্রেসক্রিপশন বা ঔষধের পাতার পরিষ্কার ছবি দিন, অথবা নিচে ঔষধের নাম লিখুন।')
        : result.userMessageEn ||
            (isWrongTabSymptom
              ? 'This photo looks like a physical symptom rather than a prescription or medicine strip. Switch to Check-Up to review symptoms and get specialist guidance.'
              : "This photo doesn't show a prescription, medicine strip, or lab report. Please upload a clear photo of your prescription or medicine strip, or type the medicine names below."),
      320
    );

    const retryTitle = isWrongTabSymptom
      ? language === 'bn'
        ? 'শারীরিক লক্ষণের ছবি শনাক্ত হয়েছে'
        : 'This looks like a symptom photo'
      : language === 'bn'
        ? 'কোনো প্রেসক্রিপশন বা ঔষধ পাওয়া যায়নি'
        : 'No prescription or medicine found';

    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="space-y-5 pb-10"
      >
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-2 text-[14px] font-medium text-[#111815] hover:opacity-80 transition-opacity cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{language === 'bn' ? 'ফিরে যান' : 'Back'}</span>
          </button>
        </div>

        <div className="max-w-lg mx-auto bg-white rounded-3xl p-6 sm:p-8 border border-[#E4EAE6] shadow-2xs text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#FBF0D1] text-[#B46914] flex items-center justify-center">
            {isWrongTabSymptom ? (
              <Stethoscope className="w-7 h-7" />
            ) : (
              <Camera className="w-7 h-7" />
            )}
          </div>

          <div className="space-y-2">
            <h1 className="text-[22px] sm:text-[24px] font-bold tracking-tight text-[#111815] leading-snug">
              {retryTitle}
            </h1>
            <p className="text-[14px] text-[#53645C] leading-relaxed">
              {retryMessage}
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            {isWrongTabSymptom && (
              <button
                type="button"
                onClick={() => router.push('/triage')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[14px] font-semibold transition-colors cursor-pointer shadow-xs"
              >
                <Stethoscope className="w-4 h-4" />
                <span>
                  {language === 'bn' ? 'চেক-আপে যান' : 'Go to Check-Up'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onReset}
              className={cn(
                'w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-[14px] font-semibold transition-colors cursor-pointer',
                isWrongTabSymptom
                  ? 'bg-[#EAF0EC] hover:bg-[#DCE6E0] text-[#133829]'
                  : 'bg-[#133829] hover:bg-[#0e2a1f] text-white shadow-xs'
              )}
            >
              <span>
                {language === 'bn' ? 'আবার চেষ্টা করুন' : 'Try again'}
              </span>
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  const isFullMatch =
    result.verificationMode === 'FULL_MATCH' ||
    (!result.verificationMode &&
      result.detectedMode === 'PRESCRIPTION_PLUS_STRIPS');

  const isDanger =
    result.overallSafetyVerdict === 'HIGH_RISK_ALERT' ||
    result.overallStatus === 'DANGER_ALERT';
  const isCaution =
    result.overallSafetyVerdict === 'NEEDS_DOCTOR_REVIEW' ||
    result.overallStatus === 'CAUTION_NEEDED';

  const accentColor = isDanger
    ? '#C53030'
    : isCaution
      ? '#B46914'
      : '#157F4B';

  const medicinesList = result.auditedMedicines || result.auditItems || [];

  // Readable verified medicines for prescription-wide pharmacy stock lookup (exclude unclear/unreadable items)
  const readableMedicinesForRadar: RadarTargetMedicine[] = medicinesList
    .filter((item) => {
      const isUnclear =
        Boolean(item.needsConfirmation) ||
        item.status === 'UNCLEAR_NEED_CONFIRMATION' ||
        item.verdict === 'NEEDS_CONFIRMATION';
      if (isUnclear) return false;
      const candidateBrand = (
        item.prescribed?.brandName ||
        item.dispensed?.brandName ||
        item.resolvedGeneric?.matchedBrandName ||
        ''
      ).trim();
      return candidateBrand.length > 0;
    })
    .map((item) => ({
      brandName: sanitizeClinicalText(
        item.prescribed?.brandName ||
          item.dispensed?.brandName ||
          item.resolvedGeneric?.matchedBrandName ||
          '',
        80
      ),
      genericName: sanitizeClinicalText(
        item.resolvedGeneric?.genericName ||
          item.canonicalGenericName ||
          item.prescribed?.genericName ||
          item.dispensed?.genericName ||
          '',
        100
      ),
      strength: sanitizeClinicalText(
        item.prescribed?.strength ||
          item.dispensed?.strength ||
          item.resolvedGeneric?.matchedStrength ||
          '',
        40
      ),
      dosageForm:
        item.prescribed?.dosageForm || item.dispensed?.dosageForm || 'Tablet',
    }));

  const heroTitle =
    medicinesList.length === 0 &&
    (result.overallTitleBn || result.overallTitleEn)
      ? sanitizeClinicalText(
          language === 'bn'
            ? result.overallTitleBn || 'ডাক্তারের পরামর্শ নিন'
            : result.overallTitleEn || 'Review with doctor',
          120
        )
      : isDanger
        ? isFullMatch
          ? language === 'bn'
            ? 'ঔষধে গরমিল পাওয়া গেছে'
            : 'Mismatch detected'
          : language === 'bn'
            ? 'নিরাপত্তা সতর্কতা পাওয়া গেছে'
            : 'Safety alert detected'
        : isCaution
          ? language === 'bn'
            ? 'ডাক্তারের পরামর্শ নিন'
            : 'Review with doctor'
          : isFullMatch
            ? language === 'bn'
              ? 'প্রেসক্রিপশনের সাথে মিলেছে'
              : 'Matches prescription'
            : sanitizeClinicalText(
                language === 'bn'
                  ? result.overallTitleBn || 'ঔষধ যাচাই সম্পন্ন হয়েছে'
                  : result.overallTitleEn || 'Medicine check complete',
                120
              );

  const rawSub =
    language === 'bn'
      ? result.patientSummaryBn || result.overallSummaryBn || ''
      : result.patientSummaryEn || result.overallSummaryEn || '';
  const heroSub = sanitizeClinicalText(rawSub, 260);

  const matchCount = medicinesList.filter(
    (m) =>
      m.verdict === 'SAFE_MATCH' ||
      m.verdict === 'SAFE_GENERIC_EQUIVALENT' ||
      m.status === 'EXACT_MATCH' ||
      m.status === 'SAFE_BRAND_SWAP' ||
      m.status === 'PRESCRIPTION_ONLY_VERIFIED'
  ).length;
  const totalCount = medicinesList.length;
  const mismatchCount = Math.max(0, totalCount - matchCount);

  const summaryRightLabel =
    totalCount > 0
      ? isDanger || mismatchCount > 0
        ? language === 'bn'
          ? `${mismatchCount}টি গরমিল`
          : `${mismatchCount} ${mismatchCount === 1 ? 'mismatch' : 'mismatches'}`
        : isCaution
          ? language === 'bn'
            ? 'যাচাই প্রয়োজন'
            : 'Review needed'
          : language === 'bn'
            ? 'সব মিলেছে'
            : 'All match'
      : '';

  const doctorQuestions =
    language === 'bn'
      ? result.questionsForDoctorBn?.length
        ? result.questionsForDoctorBn
        : result.questionsForDoctor || []
      : result.questionsForDoctorEn?.length
        ? result.questionsForDoctorEn
        : result.questionsForDoctor || [];

  const normalizedLabs =
    result.labAnalysis && result.labAnalysis.length > 0
      ? result.labAnalysis
      : (result.labSummary || []).map((l) => ({
          testName: l.testName,
          observedValue: l.valueText,
          unit: '',
          status: l.status,
          plainMeaningBn: l.noteBn,
          plainMeaningEn: l.noteEn,
        }));

  const triageCategories =
    result.triage?.possibleConditionCategories ||
    result.triage?.likelyCauses ||
    [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-5 pb-8"
    >
      {/* Top Action Row */}
      <div className="flex items-center justify-between pt-1">
        <motion.button
          whileHover={{ x: -3 }}
          whileTap={{ scale: 0.96 }}
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-2 text-[14px] font-medium text-[#111815] hover:opacity-80 transition-opacity cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{language === 'bn' ? 'ফিরে যান' : 'Back'}</span>
        </motion.button>
      </div>

      {/* Compact muted notice when accidental non-medical photo(s) were skipped alongside valid medical input */}
      {result.skippedPhotoCount && result.skippedPhotoCount > 0 ? (
        <div className="rounded-2xl bg-[#EAF0EC]/85 border border-[#D5DFDA] px-4 py-2.5 flex items-center gap-2 text-[12.5px] font-medium text-[#3E5047]">
          <Info className="w-4 h-4 text-[#133829] shrink-0" />
          <span>
            {language === 'bn'
              ? `${result.skippedPhotoCount}টি অপ্রাসঙ্গিক ছবি বাদ দিয়ে আপনার মেডিকেল তথ্য যাচাই করা হয়েছে।`
              : `${result.skippedPhotoCount} non-medical ${result.skippedPhotoCount === 1 ? 'photo was' : 'photos were'} skipped — showing results from your medical input.`}
          </span>
        </div>
      ) : null}

      {/* Horizontal Tablet & Desktop Split Layout: 5 cols Summary / 7 cols Medicine or Check-Up Cards */}
      <div className="space-y-4 md:space-y-0 md:grid md:grid-cols-12 md:gap-6 lg:gap-7 md:items-start">
        {/* Left Column: Verdict Hero, Summary Banner, Safety Question, Lab Findings, Doctor Questions */}
        <div className="md:col-span-5 space-y-4 md:sticky md:top-6">
          {/* Hero Verdict Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35 }}
            className="bg-white rounded-2xl p-6 border border-[#E4EAE6] shadow-2xs space-y-4"
          >
            <motion.div
              initial={{ scale: 0.75, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{
                type: 'spring',
                stiffness: 360,
                damping: 22,
                delay: 0.08,
              }}
              className="w-12 h-12 rounded-full flex items-center justify-center text-white shadow-xs"
              style={{ backgroundColor: accentColor }}
            >
              {isDanger ? (
                <ShieldAlert className="w-6 h-6" strokeWidth={2.3} />
              ) : isCaution ? (
                <AlertTriangle className="w-6 h-6" strokeWidth={2.3} />
              ) : (
                <Check className="w-6 h-6" strokeWidth={2.6} />
              )}
            </motion.div>

            <div className="space-y-1.5">
              <h1 className="text-[28px] leading-[1.15] font-bold tracking-tight text-[#111815]">
                {heroTitle}
              </h1>
              <p className="text-[14px] text-[#5C6862] leading-relaxed">
                {heroSub}
              </p>
              <ProfileAttributionPill
                facts={result.usedProfileContext}
                language={language}
                className="mt-2"
              />
            </div>

            {/* 3-Segment Horizontal Status Bar */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="h-1.5 rounded-full bg-[#E4EAE6] overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 0.45, delay: 0.1 }}
                  className="h-full rounded-full"
                  style={{ backgroundColor: accentColor }}
                />
              </div>
              <div className="h-1.5 rounded-full bg-[#E4EAE6] overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 0.45, delay: 0.22 }}
                  className="h-full rounded-full"
                  style={{ backgroundColor: accentColor }}
                />
              </div>
              <div className="h-1.5 rounded-full bg-[#E4EAE6] overflow-hidden">
                {(isDanger || (!isDanger && !isCaution)) && (
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: '100%' }}
                    transition={{ duration: 0.45, delay: 0.34 }}
                    className="h-full rounded-full"
                    style={{ backgroundColor: accentColor }}
                  />
                )}
              </div>
            </div>
          </motion.div>

          {/* Dark Forest Green Dispensing Summary Card (ONLY when FULL_MATCH comparing Rx + Strips) */}
          {isFullMatch && totalCount > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12 }}
              className="bg-[#133829] text-white rounded-2xl p-5 flex items-center justify-between gap-4"
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/65">
                  {language === 'bn'
                    ? 'প্রেসক্রিপশন বনাম স্ট্রিপ'
                    : 'Dispensing check'}
                </p>
                <p className="text-[18px] font-bold mt-0.5 tabular-nums">
                  {language === 'bn'
                    ? `${totalCount}টির মধ্যে ${matchCount}টি ঔষধ মিলেছে`
                    : `${matchCount} of ${totalCount} medicines verified`}
                </p>
              </div>
              <div className="inline-flex items-center gap-1 text-[13px] font-semibold text-white/90 shrink-0">
                <span>{summaryRightLabel}</span>
                <ChevronRight className="w-4 h-4" />
              </div>
            </motion.div>
          )}

          {/* Optional Binary Safety Check Question */}
          {result.binarySafetyCheck && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.16 }}
              className="bg-white rounded-2xl p-5 border border-[#E4EAE6] space-y-3"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B46914]">
                {language === 'bn'
                  ? 'নিরাপত্তা যাচাই প্রশ্ন'
                  : 'Safety Check'}
              </p>
              <p className="text-[15px] font-semibold text-[#111815]">
                {sanitizeClinicalText(
                  language === 'bn'
                    ? result.binarySafetyCheck.questionBn
                    : result.binarySafetyCheck.questionEn,
                  200
                )}
              </p>
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setBinaryAnswer('YES')}
                  className={cn(
                    'flex-1 py-2.5 rounded-xl text-[13px] font-semibold border transition-all cursor-pointer',
                    binaryAnswer === 'YES'
                      ? 'bg-[#B46914] text-white border-[#B46914]'
                      : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6] hover:bg-[#EAF0EC]'
                  )}
                >
                  {language === 'bn' ? 'হ্যাঁ' : 'Yes'}
                </button>
                <button
                  type="button"
                  onClick={() => setBinaryAnswer('NO')}
                  className={cn(
                    'flex-1 py-2.5 rounded-xl text-[13px] font-semibold border transition-all cursor-pointer',
                    binaryAnswer === 'NO'
                      ? 'bg-[#133829] text-white border-[#133829]'
                      : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6] hover:bg-[#EAF0EC]'
                  )}
                >
                  {language === 'bn' ? 'না' : 'No'}
                </button>
              </div>
              <AnimatePresence mode="wait">
                {binaryAnswer === 'YES' && (
                  <motion.p
                    key="yes-msg"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="text-[13px] text-[#B46914] bg-[#FBF0D1]/60 p-3 rounded-xl leading-relaxed"
                  >
                    {sanitizeClinicalText(
                      language === 'bn'
                        ? result.binarySafetyCheck.warningIfYesBn
                        : result.binarySafetyCheck.warningIfYesEn,
                      220
                    )}
                  </motion.p>
                )}
                {binaryAnswer === 'NO' && (
                  <motion.p
                    key="no-msg"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="text-[13px] text-[#157F4B] bg-[#DFF5E8]/60 p-3 rounded-xl leading-relaxed"
                  >
                    {sanitizeClinicalText(
                      language === 'bn'
                        ? result.binarySafetyCheck.reassuranceIfNoBn
                        : result.binarySafetyCheck.reassuranceIfNoEn,
                      220
                    )}
                  </motion.p>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* Lab Findings (if present) */}
          {normalizedLabs.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="bg-white rounded-2xl p-5 border border-[#E4EAE6] space-y-3"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                {language === 'bn'
                  ? 'টেস্ট রিপোর্টের ফলাফল'
                  : 'Test report findings'}
              </p>
              <div className="divide-y divide-[#EFF3F0]">
                {normalizedLabs.map((lab, idx) => {
                  const isNormal = lab.status === 'NORMAL';
                  const isCrit = lab.status === 'CRITICAL';
                  return (
                    <div
                      key={idx}
                      className="py-3 first:pt-1 last:pb-1 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] font-bold text-[#111815]">
                          {sanitizeClinicalText(lab.testName, 90)}
                        </span>
                        <span
                          className={cn(
                            'text-[12px] font-semibold px-2.5 py-0.5 rounded-full tabular-nums',
                            isNormal
                              ? 'bg-[#DFF5E8] text-[#157F4B]'
                              : isCrit
                                ? 'bg-[#FDE2E2] text-[#C53030]'
                                : 'bg-[#FBF0D1] text-[#B46914]'
                          )}
                        >
                          {sanitizeClinicalText(lab.observedValue, 50)}{' '}
                          {sanitizeClinicalText(lab.unit, 25)}
                        </span>
                      </div>
                      <p className="text-[13px] text-[#5C6862]">
                        {sanitizeClinicalText(
                          language === 'bn'
                            ? lab.plainMeaningBn
                            : lab.plainMeaningEn,
                          200
                        )}
                      </p>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* Questions for Doctor */}
          {doctorQuestions.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.24 }}
              className="bg-white rounded-2xl p-5 border border-[#E4EAE6] space-y-3"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                {language === 'bn'
                  ? 'ডাক্তারকে যা জিজ্ঞেস করবেন'
                  : 'Ask your doctor'}
              </p>
              <div className="divide-y divide-[#EFF3F0]">
                {doctorQuestions.map((q, idx) => (
                  <div
                    key={idx}
                    className="py-3 first:pt-1 last:pb-1 flex items-start gap-3"
                  >
                    <span className="text-[13px] font-bold text-[#133829] tabular-nums mt-0.5">
                      {idx + 1}.
                    </span>
                    <p className="text-[14px] text-[#111815] leading-snug">
                      {sanitizeClinicalText(q, 200)}
                    </p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </div>

        {/* Right Column: Audited Medicine Comparison Cards OR Symptom Check-Up / Photo Guidance */}
        <div className="md:col-span-7 space-y-3.5">
          {medicinesList.length > 0 ? (
            <>
              {readableMedicinesForRadar.length > 0 && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.99 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  onClick={() => {
                    setRadarMedicine(null);
                    setRadarBatchMedicines(readableMedicinesForRadar);
                  }}
                  className="w-full bg-[#133829] hover:bg-[#0e2a1f] text-white rounded-2xl px-5 py-4 flex items-center justify-between gap-3 shadow-xs transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0 text-left">
                    <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                      <Store className="w-5 h-5 text-white" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[14.5px] sm:text-[15px] font-bold block leading-snug">
                        {language === 'bn'
                          ? 'কাছের ফার্মেসিতে সব ওষুধ খুঁজুন'
                          : 'Look for these medicines nearby'}
                      </span>
                      <span className="text-[12px] text-white/75 block tabular-nums">
                        {language === 'bn'
                          ? `${readableMedicinesForRadar.length}টি ঔষধ একসাথে নিকটস্থ ফার্মেসিতে যাচাই করুন`
                          : `Check stock for ${readableMedicinesForRadar.length} ${
                              readableMedicinesForRadar.length === 1
                                ? 'medicine'
                                : 'medicines'
                            } at nearby pharmacies`}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-white/85 shrink-0" />
                </motion.button>
              )}

              {medicinesList.map((item, idx) => (
                <motion.div
                  key={item.id || idx}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.32,
                    delay: Math.min(idx * 0.06, 0.36),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  <AuditedMedicineCard
                    item={item}
                    language={language}
                    showDispensingComparison={isFullMatch}
                    onCheckNearbyStock={(med) => {
                      setRadarBatchMedicines(null);
                      setRadarMedicine(med);
                    }}
                  />
                </motion.div>
              ))}
            </>
          ) : triageCategories.length > 0 ? (
            <div className="space-y-4">
              {/* Problems / Symptoms */}
              <div className="bg-white rounded-2xl p-5 border-2 border-[#133829]/25 space-y-2.5 shadow-2xs">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#133829]">
                  {language === 'bn' ? 'সমস্যা ও লক্ষণ' : 'Problems / Symptoms'}
                </p>
                {(() => {
                  const reportedList = (
                    result.triage?.reportedSymptoms || []
                  ).filter((s) => s && s.trim().length > 0);
                  const primaryText =
                    reportedList.join(' · ') ||
                    result.triage?.patientStatement ||
                    result.overallTitleEn ||
                    'General symptom & health check-up';

                  return (
                    <>
                      <p className="text-[16px] font-bold text-[#111815] leading-snug">
                        {language === 'bn'
                          ? translateSymptomPhraseBn(primaryText)
                          : primaryText}
                      </p>
                      {reportedList.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-0.5">
                          {reportedList.map((sym, idx) => (
                            <span
                              key={idx}
                              className="px-3 py-1 rounded-xl bg-[#EAF0EC] border border-[#133829]/20 text-[13px] font-bold text-[#133829]"
                            >
                              {language === 'bn'
                                ? translateSymptomPhraseBn(sym)
                                : sym}
                            </span>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              {/* Simple-Words Assumptions First */}
              {result.triage?.clinicalAssumptions &&
                result.triage.clinicalAssumptions.length > 0 && (
                  <div className="bg-[#FFF8E6] rounded-2xl p-5 border-2 border-[#D9822B]/50 space-y-2.5">
                    <div className="flex items-center gap-2 text-[#6E3B04]">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-[#B46914]" />
                      <p className="text-[12px] font-bold uppercase tracking-wider">
                        {language === 'bn'
                          ? 'আমরা যা ধরে নিয়েছি'
                          : 'What we assumed'}
                      </p>
                    </div>
                    <ul className="space-y-1.5 text-[13px] sm:text-[14px] font-medium text-[#5C3000] leading-relaxed">
                      {result.triage.clinicalAssumptions.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#B46914] mt-2 shrink-0" />
                          <span>
                            {language === 'bn'
                              ? translateClinicalAssumptionBn(item)
                              : item}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

              {(result.triage?.recommendedSpecialistBn ||
                result.triage?.recommendedSpecialistEn) && (
                <div className="bg-[#133829] text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-white/65">
                      {language === 'bn'
                        ? 'পরামর্শকৃত বিশেষজ্ঞ'
                        : 'Recommended specialist'}
                    </p>
                    <p className="text-[18px] font-bold mt-0.5">
                      {sanitizeClinicalText(
                        language === 'bn'
                          ? result.triage?.recommendedSpecialistBn
                          : result.triage?.recommendedSpecialistEn,
                        90
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSpecialistFinder(true);
                      window.setTimeout(() => {
                        document
                          .getElementById('specialist-finder-section')
                          ?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'start',
                          });
                      }, 80);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-[#133829] hover:bg-[#EAF0EC] text-[12px] font-bold transition-colors cursor-pointer shrink-0"
                  >
                    <Stethoscope className="w-4 h-4 text-[#133829]" />
                    <span>
                      {language === 'bn'
                        ? 'এই বিশেষজ্ঞ খুঁজুন →'
                        : 'Look for this specialist →'}
                    </span>
                  </button>
                </div>
              )}

              <div className="bg-white rounded-2xl p-5 border border-[#E4EAE6] space-y-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                  {language === 'bn'
                    ? 'সম্ভাব্য কারণসমূহ'
                    : 'Possible causes'}
                </p>
                <div className="divide-y divide-[#EFF3F0]">
                  {triageCategories.map((cat: any, idx: number) => (
                    <div
                      key={idx}
                      className="py-3.5 first:pt-1 last:pb-1 space-y-1"
                    >
                      <h3 className="text-[15px] font-bold text-[#111815]">
                        {sanitizeClinicalText(
                          language === 'bn'
                            ? cat.nameBn || cat.conditionBn
                            : cat.nameEn || cat.conditionEn,
                          110
                        )}
                      </h3>
                      <p className="text-[13px] text-[#5C6862] leading-relaxed">
                        {sanitizeClinicalText(
                          language === 'bn'
                            ? cat.probabilityNoteBn || cat.explanationBn
                            : cat.probabilityNoteEn || cat.explanationEn,
                          240
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {showSpecialistFinder && (
                <DoctorBangladeshSection
                  recommendedSpecialtyKey={
                    result.triage?.recommendedSpecialtyKey ||
                    'INTERNAL_MEDICINE'
                  }
                  recommendedSpecialtyTitleEn={
                    result.triage?.recommendedSpecialistEn ||
                    'Medicine Specialist'
                  }
                  recommendedSpecialtyTitleBn={
                    result.triage?.recommendedSpecialistBn || 'মেডিসিন বিশেষজ্ঞ'
                  }
                  activeCitySlug={activeCitySlug}
                  onChangeCitySlug={(nextSlug) => updateMemberCity(nextSlug)}
                  language={language}
                />
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-6 border border-[#E4EAE6] space-y-4">
              <div className="w-10 h-10 rounded-full bg-[#EAF0EC] text-[#133829] flex items-center justify-center">
                <Camera className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-[17px] font-bold text-[#111815]">
                  {result.isIrrelevantPhoto
                    ? language === 'bn'
                      ? 'কোনো ঔষধ, রিপোর্ট বা লক্ষণ পাওয়া যায়নি'
                      : 'No medicine, report, or symptom found'
                    : language === 'bn'
                      ? 'পরিষ্কার ছবি তোলার নির্দেশনা'
                      : 'Tips for a clear verification'}
                </h3>
                <p className="text-[13px] text-[#5C6862] leading-relaxed">
                  {result.isIrrelevantPhoto
                    ? language === 'bn'
                      ? 'আমরা এই ছবিতে কোনো ঔষধ, টেস্ট রিপোর্ট বা শারীরিক লক্ষণ খুঁজে পাইনি। অনুগ্রহ করে আপনার প্রেসক্রিপশন, ঔষধের পাতা বা আক্রান্ত স্থানের স্পষ্ট ছবি আপলোড করুন।'
                      : "We couldn't find any medicine, report, or symptom in this photo. Please upload a clear photo of your prescription, medicine strip, or affected area."
                    : language === 'bn'
                      ? 'প্রেসক্রিপশনের Rx অংশ বা ঔষধের পাতার পেছনের লেখা পর্যাপ্ত আলোতে ফোকাস করে ছবি তুলুন, অথবা ঔষধের ব্র্যান্ড নাম সরাসরি লিখে যাচাই করুন।'
                      : 'Capture the Rx section of the prescription or the printed back of the medicine strip in good lighting, or type the brand name directly.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onReset}
                className="px-4 py-2.5 rounded-xl bg-[#133829] text-white text-[13px] font-semibold cursor-pointer"
              >
                {language === 'bn' ? 'আবার চেষ্টা করুন' : 'Try again'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Nearby Pharmacy Stock Radar Drawer (Single or Prescription Batch Mode) */}
      <PharmacyRadarDrawer
        isOpen={Boolean(radarMedicine) || Boolean(radarBatchMedicines?.length)}
        onClose={() => {
          setRadarMedicine(null);
          setRadarBatchMedicines(null);
        }}
        medicine={radarMedicine}
        medicines={radarBatchMedicines}
        language={language}
        onOpenPartnerMode={() => router.push('/profiles?mode=partner')}
      />
    </motion.div>
  );
}

function AuditedMedicineCard({
  item,
  language,
  showDispensingComparison,
  onCheckNearbyStock,
}: {
  item: DispensingAuditItem;
  language: 'bn' | 'en';
  showDispensingComparison: boolean;
  onCheckNearbyStock: (med: RadarTargetMedicine) => void;
}) {
  const isNeedsConfirmation =
    Boolean(item.needsConfirmation) ||
    item.status === 'UNCLEAR_NEED_CONFIRMATION' ||
    item.verdict === 'NEEDS_CONFIRMATION';
  const isContraindication =
    item.status === 'PATIENT_CONTRAINDICATION' ||
    item.verdict === 'PATIENT_CONTRAINDICATION';
  const isDanger =
    item.verdict === 'WRONG_GENERIC_DANGER' ||
    isContraindication ||
    item.status === 'WRONG_GENERIC';
  const isWarn =
    isNeedsConfirmation ||
    item.verdict === 'STRENGTH_MISMATCH' ||
    item.verdict === 'UNVERIFIED_STRIP' ||
    item.status === 'DOSAGE_MISMATCH' ||
    item.status === 'UNVERIFIED_DB_MISS';

  const isBrandSwap =
    item.verdict === 'SAFE_GENERIC_EQUIVALENT' ||
    item.status === 'SAFE_BRAND_SWAP';

  const badgeLabel = isNeedsConfirmation
    ? language === 'bn'
      ? 'নিশ্চিতকরণ প্রয়োজন'
      : 'Needs Confirmation'
    : isDanger
      ? isContraindication || !showDispensingComparison
        ? language === 'bn'
          ? 'নিরাপত্তা সতর্কতা'
          : 'Safety alert'
        : language === 'bn'
          ? 'ভুল ঔষধ'
          : 'Mismatch'
      : isWarn
        ? language === 'bn'
          ? 'ডোজ ভিন্ন'
          : 'Dose check'
        : isBrandSwap && showDispensingComparison
          ? language === 'bn'
            ? 'একই জেনেরিক'
            : 'Same generic'
          : showDispensingComparison
            ? language === 'bn'
              ? 'সঠিক'
              : 'Matches'
            : language === 'bn'
              ? 'যাচাইকৃত'
              : 'Verified';

  const rxTitle = sanitizeClinicalText(
    [item.prescribed?.brandName, item.prescribed?.strength]
      .filter(Boolean)
      .join(' ') ||
      item.prescribed?.genericName ||
      '—',
    90
  );

  const stripTitle = sanitizeClinicalText(
    [item.dispensed?.brandName, item.dispensed?.strength]
      .filter(Boolean)
      .join(' ') ||
      item.dispensed?.genericName ||
      rxTitle,
    90
  );

  const genericLabel = sanitizeClinicalText(
    item.resolvedGeneric?.genericName ||
      item.canonicalGenericName ||
      item.dispensed?.genericName ||
      item.prescribed?.genericName ||
      (language === 'bn' ? 'জেনেরিক যাচাইকৃত' : 'Verified generic'),
    100
  );

  const scheduleCode = sanitizeClinicalText(
    item.prescribed?.dosageSchedule || item.schedule?.rawNotation || '1+0+1',
    30
  );
  const mealTiming = item.prescribed?.mealInstruction
    ? sanitizeClinicalText(item.prescribed.mealInstruction, 50)
    : item.schedule?.instructionsBn && language === 'bn'
      ? sanitizeClinicalText(item.schedule.instructionsBn, 50)
      : item.schedule?.mealTiming === 'BEFORE_MEAL'
        ? language === 'bn'
          ? 'খাবারের আগে'
          : 'Before meals'
        : language === 'bn'
          ? 'খাবারের পর'
          : 'After meals';

  const explanationText = sanitizeClinicalText(
    language === 'bn' ? item.explanationBn : item.explanationEn,
    260
  );

  const offLabelNote = sanitizeClinicalText(
    language === 'bn' ? item.offLabelNoteBn : item.offLabelNoteEn,
    240
  );

  const contraindicationAlerts =
    language === 'bn'
      ? item.contraindicationAlertsBn?.length
        ? item.contraindicationAlertsBn
        : item.contraindicationAlerts || []
      : item.contraindicationAlertsEn?.length
        ? item.contraindicationAlertsEn
        : item.contraindicationAlerts || [];

  const unitPrice =
    item.resolvedGeneric?.unitPriceBdt ?? item.estimatedUnitPriceBdt;

  const targetBrandName =
    item.prescribed?.brandName ||
    item.dispensed?.brandName ||
    item.resolvedGeneric?.matchedBrandName ||
    stripTitle;
  const targetStrength =
    item.prescribed?.strength ||
    item.dispensed?.strength ||
    item.resolvedGeneric?.matchedStrength ||
    '';

  return (
    <div
      className={cn(
        'card-hover-slick bg-white rounded-2xl p-5 border space-y-3.5',
        isDanger
          ? 'border-[#F2B8B8]'
          : isWarn
            ? 'border-[#EDD096]'
            : 'border-[#E4EAE6]'
      )}
    >
      {/* Top Row: Brand/Generic + Verdict Pill */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[17px] font-bold text-[#111815] leading-snug">
            {stripTitle}
          </h3>
          <p className="text-[13px] text-[#64706A] mt-0.5">{genericLabel}</p>
        </div>

        <span
          className={cn(
            'px-3 py-1 rounded-full text-[12px] font-semibold shrink-0',
            isDanger
              ? 'bg-[#FDE2E2] text-[#C53030]'
              : isWarn
                ? 'bg-[#FBF0D1] text-[#B46914]'
                : 'bg-[#DFF5E8] text-[#157F4B]'
          )}
        >
          {badgeLabel}
        </span>
      </div>

      {/* Rx vs Strip Comparison Box — ONLY shown when FULL_MATCH comparing Prescription + Strip */}
      {showDispensingComparison && item.prescribed && item.dispensed && (
        <div className="grid grid-cols-2 gap-2.5 bg-[#F4F6F4] rounded-xl p-3 border border-[#E6ECE8]">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64706A] block">
              {language === 'bn' ? 'প্রেসক্রিপশন (Rx)' : 'Prescribed (Rx)'}
            </span>
            <span className="text-[13px] font-semibold text-[#111815] mt-0.5 block truncate">
              {rxTitle}
            </span>
          </div>
          <div className="border-l border-[#DCE4DF] pl-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64706A] block">
              {language === 'bn' ? 'হাতের পাতা (Strip)' : 'Dispensed (Strip)'}
            </span>
            <span
              className={cn(
                'text-[13px] font-semibold mt-0.5 block truncate',
                isDanger ? 'text-[#C53030]' : 'text-[#111815]'
              )}
            >
              {stripTitle}
            </span>
          </div>
        </div>
      )}

      {/* Short Plain Explanation */}
      <p className="text-[13px] text-[#4E5A54] leading-relaxed">
        {explanationText}
      </p>

      {/* Off-Label Clinical Reassurance Note (e.g. Low-dose Amitriptyline for migraine/nerve pain) */}
      {offLabelNote && (
        <div className="bg-[#EAF0EC]/80 rounded-xl p-3 flex items-start gap-2 text-[12px] text-[#133829] leading-relaxed">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{offLabelNote}</span>
        </div>
      )}

      {/* Contraindication Warnings */}
      {contraindicationAlerts.length > 0 && (
        <div className="bg-[#FDE2E2]/70 rounded-xl p-3 space-y-2">
          <div className="space-y-1">
            {contraindicationAlerts.map((alert, i) => (
              <p
                key={i}
                className="text-[12px] font-medium text-[#C53030] leading-snug"
              >
                • {sanitizeClinicalText(alert, 190)}
              </p>
            ))}
          </div>
          <ProfileAttributionPill
            facts={item.usedProfileContext}
            language={language}
            className="bg-white/90"
          />
        </div>
      )}

      {/* Same-Generic Bangladeshi Brand Alternatives (from Supabase brands + generics) */}
      {item.sameGenericAlternatives && item.sameGenericAlternatives.length > 0 && (
        <div className="bg-[#F4F6F4] rounded-xl p-3 border border-[#E6ECE8] space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#53645C]">
            {language === 'bn'
              ? 'একই জেনেরিকের বিকল্প ব্র্যান্ড'
              : 'Same-generic alternatives'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {item.sameGenericAlternatives.slice(0, 4).map((alt) => (
              <span
                key={alt.brandId}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#DCE4DF] text-[11.5px] font-medium text-[#133829]"
              >
                <span className="font-semibold">{alt.brandName}</span>
                {alt.strength ? (
                  <span className="text-[#53645C] tabular-nums">
                    {alt.strength}
                  </span>
                ) : null}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Row: Dosage Schedule, Price & Nearby Stock Radar Button */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#EFF3F0] text-[12px]">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full bg-[#EAF0EC] text-[#133829] font-semibold tabular-nums">
            {scheduleCode}
          </span>
          <span className="text-[#64706A]">{mealTiming}</span>
          {typeof unitPrice === 'number' && unitPrice > 0 ? (
            <span className="font-semibold text-[#133829] tabular-nums ml-1">
              · ৳{unitPrice.toFixed(2)}
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() =>
            onCheckNearbyStock({
              brandName: targetBrandName,
              genericName: genericLabel,
              strength: targetStrength,
              dosageForm:
                item.prescribed?.dosageForm ||
                item.dispensed?.dosageForm ||
                'Tablet',
            })
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EAF0EC] hover:bg-[#133829] text-[#133829] hover:text-white text-[12px] font-semibold transition-colors cursor-pointer"
        >
          <Store className="w-3.5 h-3.5" />
          <span>
            {language === 'bn'
              ? 'নিকটস্থ ফার্মেসি'
              : 'Nearby Pharmacy'}
          </span>
        </button>
      </div>
    </div>
  );
}
