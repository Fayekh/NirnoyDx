'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  UserPlus,
  Pencil,
  Trash2,
  Check,
  HeartPulse,
  ShieldAlert,
  History,
  Clock,
  Eye,
  CheckCircle2,
  AlertTriangle,
  ScanLine,
  Stethoscope,
} from 'lucide-react';
import {
  AppShell,
  SCAN_HISTORY_STORAGE_KEY,
  ACTIVE_PROFILE_ID_STORAGE_KEY,
  type SavedScanHistoryEntry,
} from '@/components/layout/app-shell';
import {
  GlassCard,
  GlassButton,
  GlassPill,
  GlassBadge,
  GlassInput,
  LIQUID_SPRING,
} from '@/components/ui/liquid-glass';
import {
  DEFAULT_FAMILY_PROFILES,
  FAMILY_PROFILES_STORAGE_KEY,
  COMMON_BD_CONDITIONS,
  COMMON_DRUG_ALLERGIES,
} from '@/components/intake/family-profile-bar';
import { VerdictDashboard } from '@/components/results/verdict-dashboard';
import type {
  PatientProfile,
  PatientGender,
  VerificationResponse,
} from '@/types/kurenix';

function buildFallbackHistoryResponse(
  entry: SavedScanHistoryEntry
): VerificationResponse {
  if (entry.fullResponse) {
    return entry.fullResponse;
  }
  return {
    scenarioMode: entry.scenarioMode,
    verdictLevel: entry.verdictLevel,
    verdictTitleBn: entry.verdictTitleBn,
    verdictTitleEn: entry.verdictTitleEn,
    verdictSummaryBn: `${entry.profileName}-এর সংরক্ষিত প্রেসক্রিপশন ও ওষুধ যাচাইয়ের রিপোর্ট।`,
    verdictSummaryEn: `Saved clinical verification report for ${entry.profileName}.`,
    auditedMedicines: [],
    clinicalAlerts: [],
    microPrompts: [],
    labFindings: [],
    structuredSymptoms: {
      normalizedSymptoms: [],
    },
    meta: {
      modelUsed: 'saved-vault-record',
      processingTimeMs: 420,
      imagesAnalyzed: 0,
    },
  };
}

export default function FamilyProfilesAndHistoryPage() {
  const [profiles, setProfiles] = useState<PatientProfile[]>(
    DEFAULT_FAMILY_PROFILES
  );
  const [selectedProfile, setSelectedProfile] = useState<PatientProfile>(
    DEFAULT_FAMILY_PROFILES[1]
  );
  const [language, setLanguage] = useState<'bn' | 'en'>('bn');

  const [scanHistory, setScanHistory] = useState<SavedScanHistoryEntry[]>([]);
  const [viewingHistoryEntry, setViewingHistoryEntry] =
    useState<SavedScanHistoryEntry | null>(null);

  // Profile Editor Form State
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [formName, setFormName] = useState<string>('');
  const [formAge, setFormAge] = useState<string>('35');
  const [formGender, setFormGender] = useState<PatientGender>('Female');
  const [formWeightKg, setFormWeightKg] = useState<string>('');
  const [formConditions, setFormConditions] = useState<string[]>([]);
  const [formAllergies, setFormAllergies] = useState<string[]>([]);
  const [formPregnant, setFormPregnant] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const rawProfiles = window.localStorage.getItem(
        FAMILY_PROFILES_STORAGE_KEY
      );
      if (rawProfiles) {
        const parsed = JSON.parse(rawProfiles) as PatientProfile[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setProfiles(parsed);
          const activeId = window.localStorage.getItem(
            ACTIVE_PROFILE_ID_STORAGE_KEY
          );
          const matched =
            parsed.find((p) => p.id === activeId) ||
            parsed.find((p) => p.id === selectedProfile.id) ||
            parsed[0];
          setSelectedProfile(matched);
        }
      }

      const rawHistory = window.localStorage.getItem(SCAN_HISTORY_STORAGE_KEY);
      if (rawHistory) {
        const parsedHist = JSON.parse(rawHistory) as SavedScanHistoryEntry[];
        if (Array.isArray(parsedHist)) {
          setScanHistory(parsedHist);
        }
      }
    } catch {
      // Ignore storage read errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistProfiles = (nextList: PatientProfile[]) => {
    setProfiles(nextList);
    try {
      window.localStorage.setItem(
        FAMILY_PROFILES_STORAGE_KEY,
        JSON.stringify(nextList)
      );
    } catch {
      // Ignore storage errors
    }
  };

  const openCreateForm = () => {
    setEditingProfileId(null);
    setFormName('');
    setFormAge('40');
    setFormGender('Female');
    setFormWeightKg('60');
    setFormConditions([]);
    setFormAllergies([]);
    setFormPregnant(false);
    setFormError(null);
    setIsEditorOpen(true);
  };

  const openEditForm = (profile: PatientProfile) => {
    setEditingProfileId(profile.id);
    setFormName(profile.name);
    setFormAge(String(profile.age));
    setFormGender(profile.gender);
    setFormWeightKg(profile.weightKg ? String(profile.weightKg) : '');
    setFormConditions([...profile.chronicConditions]);
    setFormAllergies([...profile.allergies]);
    setFormPregnant(Boolean(profile.isPregnantOrLactating));
    setFormError(null);
    setIsEditorOpen(true);
  };

  const toggleCondition = (val: string) => {
    setFormConditions((prev) =>
      prev.includes(val) ? prev.filter((c) => c !== val) : [...prev, val]
    );
  };

  const toggleAllergy = (val: string) => {
    setFormAllergies((prev) =>
      prev.includes(val) ? prev.filter((a) => a !== val) : [...prev, val]
    );
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = formName.trim();
    if (!trimmed) {
      setFormError(
        language === 'bn'
          ? 'অনুগ্রহ করে পরিবারের সদস্যের নাম লিখুন।'
          : 'Please enter a family member name.'
      );
      return;
    }

    const parsedAge = Number.parseInt(formAge, 10);
    if (!Number.isFinite(parsedAge) || parsedAge < 0 || parsedAge > 120) {
      setFormError(
        language === 'bn'
          ? 'সঠিক বয়স (০–১২০) লিখুন।'
          : 'Please enter a valid age between 0 and 120.'
      );
      return;
    }

    const parsedWeight = formWeightKg.trim()
      ? Number.parseFloat(formWeightKg)
      : undefined;

    const savedProfile: PatientProfile = {
      id: editingProfileId || `profile_${Date.now()}`,
      name: trimmed,
      age: parsedAge,
      gender: formGender,
      weightKg:
        parsedWeight && Number.isFinite(parsedWeight) && parsedWeight > 0
          ? parsedWeight
          : undefined,
      chronicConditions: formConditions,
      allergies: formAllergies,
      isPregnantOrLactating: formGender === 'Female' ? formPregnant : false,
    };

    const nextProfiles = editingProfileId
      ? profiles.map((p) => (p.id === editingProfileId ? savedProfile : p))
      : [...profiles, savedProfile];

    persistProfiles(nextProfiles);
    setSelectedProfile(savedProfile);
    setIsEditorOpen(false);
  };

  const handleDeleteProfile = (id: string) => {
    if (profiles.length <= 1) return;
    const nextProfiles = profiles.filter((p) => p.id !== id);
    persistProfiles(nextProfiles);
    if (selectedProfile.id === id) {
      setSelectedProfile(nextProfiles[0]);
    }
    if (editingProfileId === id) {
      setIsEditorOpen(false);
    }
  };

  const handleClearHistory = () => {
    setScanHistory([]);
    try {
      window.localStorage.removeItem(SCAN_HISTORY_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <AppShell
      language={language}
      onLanguageChange={setLanguage}
      selectedProfile={selectedProfile}
      onSelectProfile={setSelectedProfile}
    >
      <div className="max-w-5xl mx-auto space-y-8">
        <AnimatePresence mode="wait">
          {viewingHistoryEntry ? (
            <motion.div
              key="history-verdict-view"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={LIQUID_SPRING}
            >
              <VerdictDashboard
                result={buildFallbackHistoryResponse(viewingHistoryEntry)}
                profile={
                  profiles.find(
                    (p) => p.id === viewingHistoryEntry.profileId
                  ) || selectedProfile
                }
                language={language}
                onStartNewCheck={() => setViewingHistoryEntry(null)}
              />
            </motion.div>
          ) : (
            <motion.div
              key="vault-main-view"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={LIQUID_SPRING}
              className="space-y-8"
            >
              {/* SECTION 1: Family Health Profiles */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-700">
                      <Users className="h-4 w-4" />
                      <span>
                        {language === 'bn'
                          ? 'পরিবারের হেলথ প্রোফাইল (Family Health Vault)'
                          : 'Family Health Vault & Medical Profiles'}
                      </span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                      {language === 'bn'
                        ? 'পরিবারের সদস্যদের স্বাস্থ্য প্রোফাইল ও পূর্ববর্তী ইতিহাস'
                        : 'Manage Family Profiles & Past Verification History'}
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-600">
                      {language === 'bn'
                        ? 'মা, বাবা ও পরিবারের সবার বয়স, দীর্ঘমেয়াদী রোগ (ডায়াবেটিস, প্রেশার, কিডনি) ও অ্যালার্জি একবার সেভ করে রাখুন—প্রতিটি স্ক্যানে স্বয়ংক্রিয়ভাবে চেক হবে।'
                        : 'Save chronic conditions and drug allergies once for Me, Amma, and Abba so every scan checks contraindications automatically.'}
                    </p>
                  </div>

                  <GlassButton
                    variant="primary"
                    leftIcon={<UserPlus className="h-4 w-4" />}
                    onClick={openCreateForm}
                  >
                    {language === 'bn'
                      ? '+ নতুন সদস্য যোগ করুন'
                      : '+ Add Family Member'}
                  </GlassButton>
                </div>

                {/* Inline Editor Drawer when Adding or Editing a Family Member */}
                <AnimatePresence>
                  {isEditorOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={LIQUID_SPRING}
                      className="overflow-hidden"
                    >
                      <GlassCard className="p-5 sm:p-6 border-violet-300 space-y-5">
                        <div className="flex items-center justify-between border-b border-purple-500/10 pb-3">
                          <h2 className="text-lg font-bold text-slate-900">
                            {editingProfileId
                              ? language === 'bn'
                                ? `প্রোফাইল আপডেট করুন: ${formName}`
                                : `Edit Profile: ${formName}`
                              : language === 'bn'
                              ? 'নতুন পরিবারের সদস্য যোগ করুন'
                              : 'Create Family Member Profile'}
                          </h2>
                          <GlassButton
                            size="sm"
                            variant="ghost"
                            onClick={() => setIsEditorOpen(false)}
                          >
                            {language === 'bn' ? 'বন্ধ করুন' : 'Close'}
                          </GlassButton>
                        </div>

                        <form
                          onSubmit={handleSaveProfile}
                          className="space-y-4"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <GlassInput
                              label={
                                language === 'bn'
                                  ? 'সদস্যের নাম (Name)'
                                  : 'Profile Name'
                              }
                              placeholder="e.g. Amma, Abba, Me"
                              value={formName}
                              onChange={(e) => setFormName(e.target.value)}
                              required
                            />
                            <GlassInput
                              label={
                                language === 'bn' ? 'বয়স (Age)' : 'Age (Years)'
                              }
                              type="number"
                              min={0}
                              max={120}
                              value={formAge}
                              onChange={(e) => setFormAge(e.target.value)}
                              className="dosage-num"
                              required
                            />
                            <GlassInput
                              label={
                                language === 'bn'
                                  ? 'ওজন কেজি (Weight kg)'
                                  : 'Weight (kg)'
                              }
                              type="number"
                              min={2}
                              max={250}
                              value={formWeightKg}
                              onChange={(e) => setFormWeightKg(e.target.value)}
                              className="dosage-num"
                            />
                          </div>

                          {/* Gender Pills */}
                          <div className="space-y-1.5">
                            <span className="block text-xs sm:text-sm font-semibold text-slate-800">
                              {language === 'bn' ? 'লিঙ্গ (Gender)' : 'Gender'}
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {(['Male', 'Female', 'Other'] as PatientGender[]).map(
                                (g) => (
                                  <GlassPill
                                    key={g}
                                    active={formGender === g}
                                    tone="violet"
                                    onClick={() => setFormGender(g)}
                                  >
                                    {g === 'Male'
                                      ? 'পুরুষ / Male'
                                      : g === 'Female'
                                      ? 'নারী / Female'
                                      : 'অন্যান্য / Other'}
                                  </GlassPill>
                                )
                              )}
                            </div>
                          </div>

                          {/* 1-Tap Chronic Conditions */}
                          <div className="space-y-2">
                            <span className="block text-xs sm:text-sm font-semibold text-slate-800">
                              {language === 'bn'
                                ? 'দীর্ঘমেয়াদী রোগ (১-ট্যাপে সিলেক্ট করুন)'
                                : 'Chronic Conditions (1-Tap Toggle)'}
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {COMMON_BD_CONDITIONS.map((cond) => {
                                const isSel = formConditions.includes(
                                  cond.value
                                );
                                return (
                                  <GlassPill
                                    key={cond.id}
                                    active={isSel}
                                    tone="violet"
                                    icon={
                                      isSel ? (
                                        <Check className="h-3.5 w-3.5" />
                                      ) : undefined
                                    }
                                    onClick={() => toggleCondition(cond.value)}
                                  >
                                    {cond.labelBn} / {cond.labelEn}
                                  </GlassPill>
                                );
                              })}
                            </div>
                          </div>

                          {/* Pregnancy Safety Pill */}
                          {formGender === 'Female' && (
                            <div className="space-y-1.5">
                              <span className="block text-xs sm:text-sm font-semibold text-slate-800">
                                {language === 'bn'
                                  ? 'মাতৃত্বকালীন নিরাপত্তা (Pregnancy / Lactation)'
                                  : 'Maternal Safety'}
                              </span>
                              <GlassPill
                                active={formPregnant}
                                tone="amber"
                                icon={
                                  formPregnant ? (
                                    <Check className="h-3.5 w-3.5" />
                                  ) : undefined
                                }
                                onClick={() => setFormPregnant((prev) => !prev)}
                              >
                                গর্ভাবস্থা বা স্তন্যদানকারী মা / Pregnant or
                                Lactating
                              </GlassPill>
                            </div>
                          )}

                          {/* Drug Allergies */}
                          <div className="space-y-2">
                            <span className="block text-xs sm:text-sm font-semibold text-slate-800">
                              {language === 'bn'
                                ? 'ওষুধের অ্যালার্জি (Known Drug Allergies)'
                                : 'Known Drug Allergies'}
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {COMMON_DRUG_ALLERGIES.map((allergy) => {
                                const isSel = formAllergies.includes(allergy);
                                return (
                                  <GlassPill
                                    key={allergy}
                                    active={isSel}
                                    tone="rose"
                                    icon={
                                      isSel ? (
                                        <Check className="h-3.5 w-3.5" />
                                      ) : undefined
                                    }
                                    onClick={() => toggleAllergy(allergy)}
                                  >
                                    {allergy}
                                  </GlassPill>
                                );
                              })}
                            </div>
                          </div>

                          {formError && (
                            <p
                              role="alert"
                              className="text-xs font-semibold text-rose-600"
                            >
                              {formError}
                            </p>
                          )}

                          <div className="flex items-center justify-end gap-3 pt-2">
                            <GlassButton
                              type="button"
                              variant="secondary"
                              onClick={() => setIsEditorOpen(false)}
                            >
                              {language === 'bn' ? 'বাতিল' : 'Cancel'}
                            </GlassButton>
                            <GlassButton type="submit" variant="primary">
                              {language === 'bn'
                                ? 'প্রোফাইল সেভ করুন'
                                : 'Save Profile'}
                            </GlassButton>
                          </div>
                        </form>
                      </GlassCard>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Family Member Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {profiles.map((prof) => {
                    const isActive = prof.id === selectedProfile.id;
                    return (
                      <GlassCard
                        key={prof.id}
                        interactive
                        onClick={() => setSelectedProfile(prof)}
                        className={`p-5 flex flex-col justify-between gap-4 transition-all ${
                          isActive
                            ? 'ring-2 ring-violet-600 border-violet-500 bg-gradient-to-br from-violet-600/10 via-purple-500/5 to-white/95'
                            : ''
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className="text-lg font-bold text-slate-900">
                                  {prof.name}
                                </h3>
                                {isActive && (
                                  <GlassBadge tone="violet">
                                    {language === 'bn' ? 'সক্রিয়' : 'Active'}
                                  </GlassBadge>
                                )}
                              </div>
                              <p className="text-xs font-semibold text-slate-600 dosage-num mt-0.5">
                                {prof.age} Years · {prof.gender}
                                {prof.weightKg ? ` · ${prof.weightKg} kg` : ''}
                              </p>
                            </div>

                            <div
                              className="flex items-center gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                aria-label={`Edit ${prof.name}`}
                                onClick={() => openEditForm(prof)}
                                className="h-8 w-8 rounded-xl bg-violet-100/80 text-violet-800 flex items-center justify-center hover:bg-violet-200 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              {profiles.length > 1 && (
                                <button
                                  type="button"
                                  aria-label={`Delete ${prof.name}`}
                                  onClick={() => handleDeleteProfile(prof.id)}
                                  className="h-8 w-8 rounded-xl bg-rose-100/80 text-rose-700 flex items-center justify-center hover:bg-rose-200 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                              <HeartPulse className="h-3.5 w-3.5 text-violet-600" />
                              <span>Chronic Conditions</span>
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {prof.chronicConditions.length > 0 ? (
                                prof.chronicConditions.map((c) => (
                                  <span
                                    key={c}
                                    className="rounded-full bg-violet-100/90 px-2.5 py-0.5 text-xs font-semibold text-violet-950"
                                  >
                                    {c}
                                  </span>
                                ))
                              ) : (
                                <span className="text-xs text-slate-500">
                                  None reported
                                </span>
                              )}
                            </div>
                          </div>

                          {prof.allergies.length > 0 && (
                            <div className="space-y-1">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 flex items-center gap-1">
                                <ShieldAlert className="h-3.5 w-3.5" />
                                <span>Drug Allergies</span>
                              </span>
                              <p className="text-xs font-semibold text-rose-800">
                                {prof.allergies.join(', ')}
                              </p>
                            </div>
                          )}
                        </div>

                        <div className="pt-2 border-t border-purple-500/10 flex items-center justify-between text-xs font-bold text-violet-700">
                          <span>
                            {isActive
                              ? language === 'bn'
                                ? '✓ বর্তমান স্ক্যানিং প্রোফাইল'
                                : '✓ Currently Active Profile'
                              : language === 'bn'
                              ? 'সিলেক্ট করতে ট্যাপ করুন'
                              : 'Tap to set active'}
                          </span>
                        </div>
                      </GlassCard>
                    );
                  })}
                </div>
              </div>

              {/* SECTION 2: Past Verification & Triage History */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                      <History className="h-5 w-5 text-violet-600" />
                      <span>
                        {language === 'bn'
                          ? 'পূর্ববর্তী যাচাইয়ের ইতিহাস (Past Verification & Triage History)'
                          : 'Past Prescription Audits & Symptom Triage History'}
                      </span>
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600">
                      {language === 'bn'
                        ? 'যেকোনো পুরনো রেকর্ডে ক্লিক করে পুনরায় ১+০+১ ওষুধ খাওয়ার রুটিন ও রিপোর্ট দেখুন।'
                        : 'Click any saved scan to re-open its full 1+0+1 dosing schedule and clinical verdict.'}
                    </p>
                  </div>

                  {scanHistory.length > 0 && (
                    <GlassButton
                      size="sm"
                      variant="secondary"
                      onClick={handleClearHistory}
                    >
                      {language === 'bn'
                        ? 'ইতিহাস মুছে ফেলুন'
                        : 'Clear History'}
                    </GlassButton>
                  )}
                </div>

                {scanHistory.length === 0 ? (
                  <GlassCard className="p-8 text-center space-y-3">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
                      <Clock className="h-6 w-6" />
                    </div>
                    <h3 className="text-base font-bold text-slate-900">
                      {language === 'bn'
                        ? 'এখনো কোনো স্ক্যান ইতিহাস জমা হয়নি'
                        : 'No Saved Verification Scans Yet'}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                      {language === 'bn'
                        ? 'প্রেসক্রিপশন বা ওষুধের পাতা যাচাই করলে তার রিপোর্ট এবং ১+০+১ রুটিন এখানে স্বয়ংক্রিয়ভাবে সংরক্ষিত থাকবে।'
                        : 'Whenever you verify a prescription or run a symptom checkup, your report and 1+0+1 schedule will be saved here automatically.'}
                    </p>
                  </GlassCard>
                ) : (
                  <div className="space-y-3">
                    {scanHistory.map((item) => {
                      const formattedDate = new Date(
                        item.createdAt
                      ).toLocaleString(language === 'bn' ? 'bn-BD' : 'en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      });

                      const badgeTone =
                        item.verdictLevel === 'DANGER_ROSE'
                          ? 'rose'
                          : item.verdictLevel === 'CAUTION_AMBER'
                          ? 'amber'
                          : 'emerald';

                      return (
                        <GlassCard
                          key={item.id}
                          interactive
                          onClick={() => setViewingHistoryEntry(item)}
                          className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 hover:border-violet-400"
                        >
                          <div className="flex items-start gap-3.5 min-w-0">
                            <span
                              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm ${
                                item.verdictLevel === 'DANGER_ROSE'
                                  ? 'bg-rose-600'
                                  : item.verdictLevel === 'CAUTION_AMBER'
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-600'
                              }`}
                            >
                              {item.scenarioMode === 'SYMPTOM_TRIAGE' ? (
                                <Stethoscope className="h-5 w-5" />
                              ) : item.verdictLevel === 'SAFE_GREEN' ? (
                                <CheckCircle2 className="h-5 w-5" />
                              ) : (
                                <AlertTriangle className="h-5 w-5" />
                              )}
                            </span>

                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <GlassBadge tone="violet">
                                  {item.profileName}
                                </GlassBadge>
                                <GlassBadge tone={badgeTone}>
                                  {item.verdictLevel === 'DANGER_ROSE'
                                    ? 'DANGER'
                                    : item.verdictLevel === 'CAUTION_AMBER'
                                    ? 'CAUTION'
                                    : 'SAFE'}
                                </GlassBadge>
                                <span className="text-xs text-slate-500 dosage-num">
                                  {formattedDate}
                                </span>
                              </div>

                              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                                {language === 'bn'
                                  ? item.verdictTitleBn
                                  : item.verdictTitleEn}
                              </h3>

                              <p className="text-xs text-slate-600 dosage-num flex items-center gap-1.5">
                                <ScanLine className="h-3.5 w-3.5 text-violet-600" />
                                <span>
                                  {item.medicineSummary &&
                                  item.medicineSummary.length > 0
                                    ? item.medicineSummary.join(', ')
                                    : `${item.medicineCount} medicines audited`}
                                </span>
                              </p>
                            </div>
                          </div>

                          <GlassButton
                            size="sm"
                            variant="secondary"
                            leftIcon={<Eye className="h-4 w-4" />}
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewingHistoryEntry(item);
                            }}
                          >
                            {language === 'bn'
                              ? '১+০+১ রুটিন ও রিপোর্ট দেখুন'
                              : 'View Full Schedule'}
                          </GlassButton>
                        </GlassCard>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AppShell>
  );
}
