'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Sunrise,
  Sun,
  Moon,
  Clock,
  Sparkles,
  FlaskConical,
  HelpCircle,
  Check,
  Building2,
  Pill,
  Info,
  Stethoscope,
} from 'lucide-react';
import {
  GlassCard,
  GlassButton,
  GlassPill,
  GlassBadge,
  LIQUID_SPRING,
} from '@/components/ui/liquid-glass';
import type {
  VerificationResponse,
  PatientProfile,
  AuditedMedicineItem,
  BinaryMicroPrompt,
} from '@/types/kurenix';

export interface VerdictDashboardProps {
  result: VerificationResponse;
  profile: PatientProfile;
  language: 'bn' | 'en';
  onStartNewCheck: () => void;
  onUpdateProfileCondition?: (conditionTag: string) => void;
}

export function VerdictDashboard({
  result,
  profile,
  language,
  onStartNewCheck,
  onUpdateProfileCondition,
}: VerdictDashboardProps) {
  const [promptAnswers, setPromptAnswers] = useState<
    Record<string, 'yes' | 'no'>
  >({});

  const handleAnswerPrompt = (
    prompt: BinaryMicroPrompt,
    answer: 'yes' | 'no'
  ) => {
    setPromptAnswers((prev) => ({ ...prev, [prompt.id]: answer }));
    if (answer === 'yes' && prompt.conditionTag && onUpdateProfileCondition) {
      onUpdateProfileCondition(prompt.conditionTag);
    }
  };

  // Elevate displayed banner if user answers "Yes" to any safety micro-prompt
  const hasTriggeredMicroWarning = result.microPrompts.some(
    (p) => promptAnswers[p.id] === 'yes'
  );
  const effectiveVerdict = hasTriggeredMicroWarning
    ? 'DANGER_ROSE'
    : result.verdictLevel;

  const processingSeconds = (result.meta.processingTimeMs / 1000).toFixed(2);

  const getStatusBadgeProps = (
    status: AuditedMedicineItem['status']
  ): {
    tone: 'emerald' | 'amber' | 'rose' | 'violet';
    labelBn: string;
    labelEn: string;
  } => {
    switch (status) {
      case 'MATCH_EXACT':
        return {
          tone: 'emerald',
          labelBn: 'হুবহু মিলেছে (Exact Match)',
          labelEn: 'Exact Match Verified',
        };
      case 'SAFE_BRAND_SWAP':
        return {
          tone: 'emerald',
          labelBn: 'নিরাপদ ব্র্যান্ড পরিবর্তন (Same Generic)',
          labelEn: 'Safe Brand Swap (Same Generic)',
        };
      case 'DOSAGE_MISMATCH':
        return {
          tone: 'rose',
          labelBn: 'মাত্রা বা পাওয়ার ভুল! (Dosage Mismatch)',
          labelEn: 'Dosage Strength Mismatch!',
        };
      case 'WRONG_DRUG_LASA':
        return {
          tone: 'rose',
          labelBn: 'ভুল ওষুধ! (Different Generic)',
          labelEn: 'Wrong Medicine Dispensed!',
        };
      case 'CLINICAL_CONTRAINDICATION':
        return {
          tone: 'rose',
          labelBn: 'শারীরিক ঝুঁকি সতর্কতা (Contraindicated)',
          labelEn: 'Clinical Contraindication Alert',
        };
      case 'DUPLICATE_GENERIC':
        return {
          tone: 'amber',
          labelBn: 'ডাবল ডোজ সতর্কতা (Duplicate Generic)',
          labelEn: 'Duplicate Generic Warning',
        };
      case 'UNCLEAR_HANDWRITING':
        return {
          tone: 'amber',
          labelBn: 'অস্পষ্ট হাতের লেখা (Verify Rx)',
          labelEn: 'Unclear Handwriting — Verify',
        };
      default:
        return {
          tone: 'violet',
          labelBn: 'যাচাইকৃত ওষুধ (Verified)',
          labelEn: 'Verified Medication',
        };
    }
  };

  const politeQuestionsBn =
    result.triage?.questionsForDoctorBn &&
    result.triage.questionsForDoctorBn.length > 0
      ? result.triage.questionsForDoctorBn
      : [
          'ডাক্তার সাহেব / ফার্মাসিস্ট ভাই, এই ওষুধটির জেনেরিক উপাদান ও পাওয়ার (mg) কি প্রেসক্রিপশনের সাথে পুরোপুরি মিল আছে?',
          `${profile.name}-এর দীর্ঘমেয়াদী শারীরিক অবস্থার (${
            profile.chronicConditions.join(', ') || 'সাধারণ স্বাস্থ্য'
          }) সাথে এই ওষুধটি কি সম্পূর্ণ নিরাপদ?`,
        ];

  const politeQuestionsEn =
    result.triage?.questionsForDoctorEn &&
    result.triage.questionsForDoctorEn.length > 0
      ? result.triage.questionsForDoctorEn
      : [
          'Could you please confirm if the active generic and milligram strength on this strip match the prescription?',
          `Is this medication safe given ${profile.name}'s clinical profile (${
            profile.chronicConditions.join(', ') || 'general health'
          })?`,
        ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={LIQUID_SPRING}
      className="space-y-6"
    >
      {/* =====================================================================
       * 1. TOP ACTION BAR (Back to Scanner + Processing Metadata)
       * ===================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl liquid-glass-panel px-4 sm:px-6 py-3.5">
        <GlassButton
          variant="secondary"
          size="sm"
          leftIcon={<ArrowLeft className="h-4 w-4 text-violet-700" />}
          onClick={onStartNewCheck}
        >
          {language === 'bn'
            ? 'স্ক্যান পরিবর্তন করুন / Start New Check'
            : 'Start New Check / স্ক্যান পরিবর্তন করুন'}
        </GlassButton>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dosage-num">
          <GlassBadge tone="violet">
            {result.auditedMedicines.length}{' '}
            {language === 'bn' ? 'টি ওষুধ যাচাইকৃত' : 'Items Audited'}
          </GlassBadge>
          <span>·</span>
          <span className="font-medium">
            {processingSeconds}s ({result.meta.modelUsed})
          </span>
        </div>
      </div>

      {/* =====================================================================
       * 2. CARD 1 — TRAFFIC-LIGHT VERDICT BANNER
       * ===================================================================== */}
      <GlassCard
        variant={
          effectiveVerdict === 'DANGER_ROSE'
            ? 'rose'
            : effectiveVerdict === 'CAUTION_AMBER'
            ? 'amber'
            : 'emerald'
        }
        className="p-6 sm:p-7 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-sm ${
                effectiveVerdict === 'DANGER_ROSE'
                  ? 'bg-rose-600 text-white'
                  : effectiveVerdict === 'CAUTION_AMBER'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              {effectiveVerdict === 'DANGER_ROSE' ? (
                <ShieldAlert className="h-7 w-7" />
              ) : effectiveVerdict === 'CAUTION_AMBER' ? (
                <AlertTriangle className="h-7 w-7" />
              ) : (
                <CheckCircle2 className="h-7 w-7" />
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider opacity-80">
                  {effectiveVerdict === 'DANGER_ROSE'
                    ? language === 'bn'
                      ? 'জরুরি সতর্কতা · DANGER ALERT'
                      : 'CRITICAL CLINICAL OR DISPENSING ALERT'
                    : effectiveVerdict === 'CAUTION_AMBER'
                    ? language === 'bn'
                      ? 'সতর্কতা · CAUTION ADVISED'
                      : 'CAUTION ADVISED · PLEASE REVIEW'
                    : language === 'bn'
                    ? 'নিরাপদ ও যাচাইকৃত · VERIFIED SAFE'
                    : 'SAFE & VERIFIED BY KURENIX'}
                </span>
                <span>·</span>
                <span className="text-xs font-semibold dosage-num">
                  {profile.name} ({profile.age}
                  {profile.gender[0]})
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-bold tracking-tight leading-snug">
                {language === 'bn'
                  ? result.verdictTitleBn
                  : result.verdictTitleEn}
              </h1>

              <p className="text-sm sm:text-base opacity-90 leading-relaxed max-w-3xl">
                {language === 'bn'
                  ? result.verdictSummaryBn
                  : result.verdictSummaryEn}
              </p>
            </div>
          </div>
        </div>

        {/* High-Priority Clinical Alerts Inside Banner (if any) */}
        {result.clinicalAlerts.length > 0 && (
          <div className="space-y-2.5 pt-3 border-t border-current/15">
            {result.clinicalAlerts.map((alert) => (
              <div
                key={alert.id}
                className="rounded-2xl bg-white/80 p-4 border border-rose-300/80 text-rose-950 space-y-1"
              >
                <p className="text-xs sm:text-sm font-bold flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0" />
                  <span>
                    {language === 'bn' ? alert.titleBn : alert.titleEn}
                  </span>
                </p>
                <p className="text-xs sm:text-sm text-rose-900 leading-relaxed pl-6">
                  {language === 'bn' ? alert.detailBn : alert.detailEn}
                </p>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      {/* =====================================================================
       * 3. INTERACTIVE 1-TAP BINARY MICRO-PROMPTS (BinaryMicroPrompt[])
       * ===================================================================== */}
      {result.microPrompts.length > 0 && (
        <GlassCard variant="violet" className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-violet-700 shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-violet-950">
              {language === 'bn'
                ? '১-ট্যাপ নিরাপত্তা নিশ্চিতকরণ · Quick Clinical Safety Check'
                : '1-Tap Clinical Safety Confirmation'}
            </h2>
          </div>

          <div className="space-y-3">
            {result.microPrompts.map((prompt) => {
              const currentAns = promptAnswers[prompt.id];
              return (
                <div
                  key={prompt.id}
                  className="rounded-2xl bg-white/85 border border-violet-200/80 p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-violet-700">
                        {prompt.relatedDrugName} · {prompt.conditionTag}
                      </span>
                      <p className="text-sm sm:text-base font-semibold text-slate-900">
                        {language === 'bn'
                          ? prompt.questionBn
                          : prompt.questionEn}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <GlassPill
                        tone="rose"
                        active={currentAns === 'yes'}
                        icon={
                          currentAns === 'yes' ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : undefined
                        }
                        onClick={() => handleAnswerPrompt(prompt, 'yes')}
                      >
                        হ্যাঁ / Yes
                      </GlassPill>
                      <GlassPill
                        tone="emerald"
                        active={currentAns === 'no'}
                        icon={
                          currentAns === 'no' ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : undefined
                        }
                        onClick={() => handleAnswerPrompt(prompt, 'no')}
                      >
                        না / No
                      </GlassPill>
                    </div>
                  </div>

                  {currentAns === 'yes' && (
                    <div className="rounded-xl bg-rose-50 border border-rose-300 p-3 text-xs sm:text-sm font-semibold text-rose-900 flex items-start gap-2">
                      <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>
                        {language === 'bn'
                          ? prompt.warningIfYesBn
                          : prompt.warningIfYesEn}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </GlassCard>
      )}

      {/* =====================================================================
       * 4. CARD 2 — MEDICINE-BY-MEDICINE BREAKDOWN & VISUAL 1+0+1 SCHEDULE
       * ===================================================================== */}
      {result.auditedMedicines.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
              <Pill className="h-5 w-5 text-violet-600" />
              <span>
                {language === 'bn'
                  ? 'ওষুধ ভিত্তিক বিশ্লেষণ ও খাওয়ার নিয়ম (1+0+1 Schedule)'
                  : 'Medicine-by-Medicine Audit & Visual Dosing Schedule'}
              </span>
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5">
            {result.auditedMedicines.map((item) => {
              const badge = getStatusBadgeProps(item.status);
              const activeDb = item.dbDispensed || item.dbPrescribed;

              return (
                <GlassCard
                  key={item.id}
                  variant={
                    item.verdictLevel === 'DANGER_ROSE'
                      ? 'rose'
                      : item.verdictLevel === 'CAUTION_AMBER'
                      ? 'amber'
                      : 'default'
                  }
                  className="p-5 sm:p-6 space-y-5"
                >
                  {/* Top Row: Status Badge + Plain-Language Purpose Badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <GlassBadge tone={badge.tone}>
                      {language === 'bn' ? badge.labelBn : badge.labelEn}
                    </GlassBadge>

                    <GlassBadge tone="violet">
                      {language === 'bn'
                        ? item.purposePlainBn
                        : item.purposePlainEn}
                    </GlassBadge>
                  </div>

                  {/* Headline & Explanation */}
                  <div className="space-y-1.5">
                    <h3 className="text-lg sm:text-xl font-bold text-slate-900 dosage-num">
                      {language === 'bn' ? item.headlineBn : item.headlineEn}
                    </h3>
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {language === 'bn'
                        ? item.explanationBn
                        : item.explanationEn}
                    </p>
                  </div>

                  {/* Prescribed vs. Dispensed Comparison Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-2xl bg-white/80 border border-violet-200/70 p-4 text-xs sm:text-sm dosage-num">
                    <div className="space-y-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                        {language === 'bn'
                          ? 'ডাক্তারের প্রেসক্রিপশন (Prescribed Rx)'
                          : 'Doctor Prescribed (Rx)'}
                      </span>
                      <p className="font-bold text-slate-900">
                        {item.prescribed
                          ? `${item.prescribed.brandNameRaw} ${
                              item.prescribed.strengthRaw ||
                              item.dbPrescribed?.strength ||
                              ''
                            }`
                          : language === 'bn'
                          ? 'শুধু ওষুধের পাতা স্ক্যান করা হয়েছে'
                          : 'Direct Strip Scan'}
                      </p>
                      {item.dbPrescribed && (
                        <p className="text-xs text-slate-600">
                          {item.dbPrescribed.manufacturer}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1 border-t md:border-t-0 md:border-l border-violet-200/60 pt-2.5 md:pt-0 md:pl-4">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                        {language === 'bn'
                          ? 'ফার্মেসি থেকে দেওয়া (Dispensed Strip)'
                          : 'Pharmacy Dispensed Strip'}
                      </span>
                      <p className="font-bold text-violet-950">
                        {item.dispensed
                          ? `${item.dispensed.brandNameOnStrip} ${
                              item.dispensed.strengthOnStrip ||
                              item.dbDispensed?.strength ||
                              ''
                            }`
                          : language === 'bn'
                          ? 'পাতার ছবি দেওয়া হয়নি (Rx Audit)'
                          : 'No Strip Uploaded (Rx Only)'}
                      </p>
                      {item.dbDispensed && (
                        <p className="text-xs text-slate-600">
                          {item.dbDispensed.manufacturer}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1 border-t md:border-t-0 md:border-l border-violet-200/60 pt-2.5 md:pt-0 md:pl-4">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                        {language === 'bn'
                          ? 'মূল জেনেরিক ও মূল্য (Generic & MRP)'
                          : 'Active Generic & MRP'}
                      </span>
                      <p className="font-bold text-violet-800">
                        {activeDb?.genericName ||
                          item.dispensed?.genericNamePrintedOnStrip ||
                          item.prescribed?.genericHint ||
                          'Verified Generic'}
                      </p>
                      <p className="text-xs text-slate-600 flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5 text-violet-500 shrink-0" />
                        <span>{activeDb?.unitPrice || '৳ MRP Verified'}</span>
                      </p>
                    </div>
                  </div>

                  {/* VISUAL 1+0+1 DOSING PILL BAR */}
                  <div className="rounded-2xl bg-violet-50/75 border border-violet-200/80 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-violet-950 flex items-center gap-1.5">
                        <Clock className="h-4 w-4 text-violet-600" />
                        <span>
                          {language === 'bn'
                            ? 'ওষুধ খাওয়ার সময়সূচি (Visual Dosing Schedule)'
                            : 'Visual 1+0+1 Dosing Schedule'}
                        </span>
                      </span>

                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-violet-900 dosage-num">
                        <span className="rounded-full bg-white/90 border border-violet-200 px-3 py-1">
                          {language === 'bn'
                            ? item.schedule.mealInstructionBn
                            : item.schedule.mealInstructionEn}
                        </span>
                        <span className="rounded-full bg-violet-200/60 px-3 py-1">
                          {item.schedule.durationText}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 sm:gap-4 dosage-num">
                      {/* Morning Pill */}
                      <div
                        className={`rounded-2xl p-3 flex items-center gap-2.5 border ${
                          item.schedule.morning !== '0'
                            ? 'bg-white border-violet-300 shadow-xs text-violet-950'
                            : 'bg-white/45 border-violet-100 text-slate-400'
                        }`}
                      >
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            item.schedule.morning !== '0'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          <Sunrise className="h-5 w-5" />
                        </span>
                        <div>
                          <span className="text-[11px] font-semibold block">
                            {language === 'bn' ? 'সকাল (Morning)' : 'Morning'}
                          </span>
                          <span className="text-sm sm:text-base font-extrabold">
                            {item.schedule.morning !== '0'
                              ? `${item.schedule.morning} টি`
                              : '—'}
                          </span>
                        </div>
                      </div>

                      {/* Noon Pill */}
                      <div
                        className={`rounded-2xl p-3 flex items-center gap-2.5 border ${
                          item.schedule.noon !== '0'
                            ? 'bg-white border-violet-300 shadow-xs text-violet-950'
                            : 'bg-white/45 border-violet-100 text-slate-400'
                        }`}
                      >
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            item.schedule.noon !== '0'
                              ? 'bg-orange-100 text-orange-700'
                              : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          <Sun className="h-5 w-5" />
                        </span>
                        <div>
                          <span className="text-[11px] font-semibold block">
                            {language === 'bn' ? 'দুপুর (Noon)' : 'Noon'}
                          </span>
                          <span className="text-sm sm:text-base font-extrabold">
                            {item.schedule.noon !== '0'
                              ? `${item.schedule.noon} টি`
                              : '—'}
                          </span>
                        </div>
                      </div>

                      {/* Night Pill */}
                      <div
                        className={`rounded-2xl p-3 flex items-center gap-2.5 border ${
                          item.schedule.night !== '0'
                            ? 'bg-white border-violet-300 shadow-xs text-violet-950'
                            : 'bg-white/45 border-violet-100 text-slate-400'
                        }`}
                      >
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            item.schedule.night !== '0'
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          <Moon className="h-5 w-5" />
                        </span>
                        <div>
                          <span className="text-[11px] font-semibold block">
                            {language === 'bn' ? 'রাত (Night)' : 'Night'}
                          </span>
                          <span className="text-sm sm:text-base font-extrabold">
                            {item.schedule.night !== '0'
                              ? `${item.schedule.night} টি`
                              : '—'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Calming Off-Label Reassurance Box */}
                  {(item.offLabelNoteBn || item.offLabelNoteEn) && (
                    <div className="rounded-2xl bg-violet-100/75 border border-violet-300/80 p-4 flex items-start gap-3 text-violet-950">
                      <Info className="h-5 w-5 text-violet-700 shrink-0 mt-0.5" />
                      <div className="text-xs sm:text-sm leading-relaxed">
                        <p className="font-semibold">
                          {language === 'bn'
                            ? item.offLabelNoteBn
                            : item.offLabelNoteEn}
                        </p>
                      </div>
                    </div>
                  )}
                </GlassCard>
              );
            })}
          </div>
        </section>
      )}

      {/* =====================================================================
       * 5. CARD 3 — LAB FINDINGS & POLITE DOCTOR / PHARMACIST QUESTIONS
       * ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Extracted Lab Biomarkers */}
        <GlassCard className="lg:col-span-6 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-violet-600" />
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {language === 'bn'
                ? 'ল্যাব টেস্ট ও বায়োমার্কার নোট (Lab Findings)'
                : 'Extracted Lab Biomarkers & Clinical Notes'}
            </h3>
          </div>

          {result.labFindings.length === 0 ? (
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {language === 'bn'
                ? 'এই স্ক্যানে কোনো আলাদা ল্যাব রিপোর্টের মান পাওয়া যায়নি। ভবিষ্যতে ক্রিয়েটিনিন, SGPT বা HbA1c রিপোর্ট যুক্ত করলে স্বয়ংক্রিয়ভাবে ডোজ চেক হবে।'
                : 'No abnormal lab biomarkers were detected in this scan. Upload a lab report anytime to cross-check renal (Creatinine) or hepatic (SGPT) dosing.'}
            </p>
          ) : (
            <div className="space-y-3">
              {result.labFindings.map((lab, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-white/85 border border-violet-200/80 p-3.5 space-y-1.5 dosage-num"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {lab.testName}: {lab.value} {lab.unit}
                    </span>
                    <GlassBadge
                      tone={
                        lab.flag === 'HIGH' || lab.flag === 'CRITICAL'
                          ? 'rose'
                          : lab.flag === 'LOW'
                          ? 'amber'
                          : 'emerald'
                      }
                    >
                      {lab.flag}
                    </GlassBadge>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {language === 'bn' ? lab.clinicalNoteBn : lab.clinicalNoteEn}
                  </p>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        {/* Polite Doctor / Pharmacist Verification Prompts */}
        <GlassCard className="lg:col-span-6 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-violet-600" />
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {language === 'bn'
                ? 'ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞেস করার প্রশ্ন'
                : 'Polite Questions for Your Doctor or Pharmacist'}
            </h3>
          </div>

          {result.triage && (
            <div className="rounded-2xl bg-violet-50/90 border border-violet-200 p-3.5 flex items-center gap-3">
              <Stethoscope className="h-5 w-5 text-violet-700 shrink-0" />
              <div className="text-xs sm:text-sm">
                <span className="text-slate-600 block">
                  {language === 'bn'
                    ? 'প্রস্তাবিত বিশেষজ্ঞ ডাক্তার:'
                    : 'Recommended Specialist:'}
                </span>
                <strong className="text-violet-950">
                  {language === 'bn'
                    ? result.triage.recommendedSpecialistBn
                    : result.triage.recommendedSpecialistEn}
                </strong>
              </div>
            </div>
          )}

          <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700">
            {(language === 'bn' ? politeQuestionsBn : politeQuestionsEn).map(
              (q, idx) => (
                <li
                  key={idx}
                  className="rounded-2xl bg-white/85 border border-violet-200/70 p-3.5 leading-relaxed flex items-start gap-2.5"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white text-[11px] font-bold dosage-num">
                    {idx + 1}
                  </span>
                  <span>{q}</span>
                </li>
              )
            )}
          </ul>
        </GlassCard>
      </div>
    </motion.div>
  );
}
