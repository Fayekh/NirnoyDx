'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  UserCheck,
  UserPlus,
  Pencil,
  Trash2,
  X,
  Check,
  HeartPulse,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  GlassCard,
  GlassButton,
  GlassPill,
  GlassInput,
  LIQUID_SPRING,
} from '@/components/ui/liquid-glass';
import type { PatientProfile, PatientGender } from '@/types/kurenix';

export const FAMILY_PROFILES_STORAGE_KEY = 'kurenix_family_profiles';

export interface BilingualConditionOption {
  id: string;
  value: string;
  labelBn: string;
  labelEn: string;
}

export const COMMON_BD_CONDITIONS: BilingualConditionOption[] = [
  { id: 'diabetes', value: 'Diabetes', labelBn: 'ডায়াবেটিস', labelEn: 'Diabetes' },
  { id: 'high_bp', value: 'High BP', labelBn: 'উচ্চ রক্তচাপ', labelEn: 'High BP' },
  { id: 'kidney', value: 'Kidney Issue', labelBn: 'কিডনির সমস্যা', labelEn: 'Kidney Issue' },
  { id: 'asthma', value: 'Asthma', labelBn: 'হাঁপানি', labelEn: 'Asthma' },
  {
    id: 'gastric',
    value: 'Gastric/Ulcer',
    labelBn: 'গ্যাস্ট্রিক বা আলসার',
    labelEn: 'Gastric/Ulcer',
  },
  { id: 'liver', value: 'Liver Issue', labelBn: 'লিভারের সমস্যা', labelEn: 'Liver Issue' },
  { id: 'heart', value: 'Heart Disease', labelBn: 'হৃদরোগ', labelEn: 'Heart Disease' },
];

export const COMMON_DRUG_ALLERGIES: string[] = [
  'Penicillin / Amoxicillin',
  'Sulfa Drugs',
  'NSAIDs (Naproxen / Ibuprofen)',
  'Aspirin',
  'Cephalosporins',
  'Azithromycin',
];

export const DEFAULT_FAMILY_PROFILES: PatientProfile[] = [
  {
    id: 'profile_me',
    name: 'Me',
    age: 23,
    gender: 'Male',
    weightKg: 68,
    chronicConditions: ['Gastric/Ulcer'],
    allergies: [],
    isPregnantOrLactating: false,
  },
  {
    id: 'profile_amma',
    name: 'Amma',
    age: 52,
    gender: 'Female',
    weightKg: 62,
    chronicConditions: ['Diabetes', 'High BP', 'Kidney Issue'],
    allergies: ['NSAIDs (Naproxen / Ibuprofen)'],
    isPregnantOrLactating: false,
  },
  {
    id: 'profile_abba',
    name: 'Abba',
    age: 61,
    gender: 'Male',
    weightKg: 71,
    chronicConditions: ['High BP', 'Asthma'],
    allergies: ['Penicillin / Amoxicillin'],
    isPregnantOrLactating: false,
  },
];

export interface FamilyProfileBarProps {
  selectedProfile: PatientProfile;
  onSelectProfile: (profile: PatientProfile) => void;
}

export function FamilyProfileBar({
  selectedProfile,
  onSelectProfile,
}: FamilyProfileBarProps) {
  const [profiles, setProfiles] = useState<PatientProfile[]>(DEFAULT_FAMILY_PROFILES);
  const [hasLoadedStorage, setHasLoadedStorage] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);

  // Modal Form State
  const [formName, setFormName] = useState('');
  const [formAge, setFormAge] = useState('30');
  const [formGender, setFormGender] = useState<PatientGender>('Male');
  const [formWeightKg, setFormWeightKg] = useState('');
  const [formConditions, setFormConditions] = useState<string[]>([]);
  const [formAllergies, setFormAllergies] = useState<string[]>([]);
  const [formPregnant, setFormPregnant] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Load saved family profiles from localStorage on mount
  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      try {
        const raw = window.localStorage.getItem(FAMILY_PROFILES_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as PatientProfile[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setProfiles(parsed);
            const matched =
              parsed.find((p) => p.id === selectedProfile.id) || parsed[0];
            onSelectProfile(matched);
          }
        } else {
          window.localStorage.setItem(
            FAMILY_PROFILES_STORAGE_KEY,
            JSON.stringify(DEFAULT_FAMILY_PROFILES)
          );
        }
      } catch {
        // Fallback to default in-memory profiles if localStorage is blocked
      } finally {
        setHasLoadedStorage(true);
      }
    });
    return () => window.cancelAnimationFrame(frameId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistProfiles = (nextProfiles: PatientProfile[]) => {
    setProfiles(nextProfiles);
    try {
      window.localStorage.setItem(
        FAMILY_PROFILES_STORAGE_KEY,
        JSON.stringify(nextProfiles)
      );
    } catch {
      // Ignore storage quota errors
    }
  };

  const openAddModal = (preset?: Partial<PatientProfile>) => {
    setEditingProfileId(null);
    setFormName(preset?.name || '');
    setFormAge(String(preset?.age || 35));
    setFormGender(preset?.gender || 'Female');
    setFormWeightKg(preset?.weightKg ? String(preset.weightKg) : '');
    setFormConditions(preset?.chronicConditions || []);
    setFormAllergies(preset?.allergies || []);
    setFormPregnant(Boolean(preset?.isPregnantOrLactating));
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (profile: PatientProfile) => {
    setEditingProfileId(profile.id);
    setFormName(profile.name);
    setFormAge(String(profile.age));
    setFormGender(profile.gender);
    setFormWeightKg(profile.weightKg ? String(profile.weightKg) : '');
    setFormConditions([...profile.chronicConditions]);
    setFormAllergies([...profile.allergies]);
    setFormPregnant(Boolean(profile.isPregnantOrLactating));
    setFormError(null);
    setIsModalOpen(true);
  };

  const toggleCondition = (conditionValue: string) => {
    setFormConditions((prev) =>
      prev.includes(conditionValue)
        ? prev.filter((c) => c !== conditionValue)
        : [...prev, conditionValue]
    );
  };

  const toggleAllergy = (allergyValue: string) => {
    setFormAllergies((prev) =>
      prev.includes(allergyValue)
        ? prev.filter((a) => a !== allergyValue)
        : [...prev, allergyValue]
    );
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formName.trim();
    if (!trimmedName) {
      setFormError('অনুগ্রহ করে রোগীর নাম লিখুন (Please enter a profile name).');
      return;
    }

    const parsedAge = Number.parseInt(formAge, 10);
    if (!Number.isFinite(parsedAge) || parsedAge < 0 || parsedAge > 120) {
      setFormError('সঠিক বয়স লিখুন (Please enter a valid age between 0 and 120).');
      return;
    }

    const parsedWeight = formWeightKg.trim()
      ? Number.parseFloat(formWeightKg)
      : undefined;

    const updatedProfile: PatientProfile = {
      id: editingProfileId || `profile_${Date.now()}`,
      name: trimmedName,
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
      ? profiles.map((p) => (p.id === editingProfileId ? updatedProfile : p))
      : [...profiles, updatedProfile];

    persistProfiles(nextProfiles);
    onSelectProfile(updatedProfile);
    setIsModalOpen(false);
  };

  const handleDeleteProfile = () => {
    if (!editingProfileId || profiles.length <= 1) return;
    const nextProfiles = profiles.filter((p) => p.id !== editingProfileId);
    persistProfiles(nextProfiles);
    if (selectedProfile.id === editingProfileId) {
      onSelectProfile(nextProfiles[0]);
    }
    setIsModalOpen(false);
  };

  const formatGenderShort = (g: PatientGender) =>
    g === 'Male' ? 'M' : g === 'Female' ? 'F' : 'O';

  return (
    <>
      <GlassCard className="p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-violet-700 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-slate-900">
              Family Patient Vault · কার জন্য ঔষধ যাচাই করছেন?
            </span>
          </div>

          <div className="flex items-center gap-2">
            <GlassButton
              size="sm"
              variant="secondary"
              leftIcon={<Pencil className="h-3.5 w-3.5" />}
              onClick={() => openEditModal(selectedProfile)}
            >
              Edit {selectedProfile.name}
            </GlassButton>
            <GlassButton
              size="sm"
              variant="primary"
              leftIcon={<UserPlus className="h-3.5 w-3.5" />}
              onClick={() => openAddModal()}
            >
              + Add Member
            </GlassButton>
          </div>
        </div>

        {/* Horizontal Scrollable Strip of Frosted GlassPill Chips */}
        <div
          role="group"
          aria-label="Select Family Member Profile"
          className="flex items-center gap-2.5 overflow-x-auto pb-1 gemini-scrollbar"
        >
          {profiles.map((profile) => {
            const isActive = profile.id === selectedProfile.id;
            const genderCode = formatGenderShort(profile.gender);
            const conditionBadge =
              profile.chronicConditions.length > 0
                ? profile.chronicConditions.slice(0, 2).join(', ')
                : 'No Chronic Issues';

            return (
              <GlassPill
                key={profile.id}
                active={isActive}
                tone="purple"
                badgeText={
                  profile.isPregnantOrLactating
                    ? `${conditionBadge} · Pregnant`
                    : conditionBadge
                }
                onClick={() => onSelectProfile(profile)}
                className="dosage-num"
              >
                <span>
                  {profile.name}: {profile.age}
                  {genderCode}
                </span>
              </GlassPill>
            );
          })}
        </div>

        {/* Active Profile Clinical Summary Strip (Unboxed clean metadata with middot separators) */}
        {hasLoadedStorage && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-purple-500/10 text-xs text-slate-700 dosage-num">
            <div className="flex flex-wrap items-center gap-1.5">
              <HeartPulse className="h-3.5 w-3.5 text-violet-600 shrink-0" />
              <span>
                Active: <strong>{selectedProfile.name}</strong> ({selectedProfile.age}Y ·{' '}
                {selectedProfile.gender}
                {selectedProfile.weightKg ? ` · ${selectedProfile.weightKg} kg` : ''})
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Conditions:{' '}
                <strong>
                  {selectedProfile.chronicConditions.length > 0
                    ? selectedProfile.chronicConditions.join(', ')
                    : 'None reported'}
                </strong>
              </span>
              {selectedProfile.isPregnantOrLactating && (
                <>
                  <span aria-hidden="true">·</span>
                  <strong className="text-amber-700">
                    গর্ভাবস্থা / স্তন্যদানকারী (Pregnancy Safety Active)
                  </strong>
                </>
              )}
            </div>

            {selectedProfile.allergies.length > 0 && (
              <div className="flex items-center gap-1 text-rose-700 font-medium">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                <span>Allergy: {selectedProfile.allergies.join(', ')}</span>
              </div>
            )}
          </div>
        )}
      </GlassCard>

      {/* 1-Tap Add / Edit Family Member Liquid Glass Modal (Portaled to document.body) */}
      {hasLoadedStorage &&
        typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isModalOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/45 backdrop-blur-md overflow-y-auto"
                onClick={() => setIsModalOpen(false)}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 12 }}
                  transition={LIQUID_SPRING}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="family-profile-modal-title"
                  className="w-full max-w-xl rounded-3xl bg-white/95 backdrop-blur-3xl border border-white/90 ring-1 ring-purple-500/15 shadow-[0_24px_48px_-15px_rgba(124,58,237,0.22)] p-5 sm:p-6 space-y-4 my-auto max-h-[90vh] overflow-y-auto gemini-scrollbar"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-start justify-between gap-4 border-b border-purple-500/10 pb-3">
                    <div>
                      <h2
                        id="family-profile-modal-title"
                        className="text-lg sm:text-xl font-bold text-slate-900"
                      >
                        {editingProfileId
                          ? `Edit Family Profile · ${formName}`
                          : 'Add Family Member · নতুন প্রোফাইল যোগ করুন'}
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        1-tap clinical history so NirnoyMed automatically checks kidney, liver, asthma,
                        and allergy contraindications.
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Close modal"
                      onClick={() => setIsModalOpen(false)}
                      className="min-h-[40px] min-w-[40px] rounded-2xl flex items-center justify-center text-slate-600 hover:bg-purple-50 transition-colors cursor-pointer"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  {/* Quick Family Presets when adding a new profile */}
                  {!editingProfileId && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                        Quick Family Presets (১-ট্যাপে প্রিসেট নিন):
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <GlassButton
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            openAddModal({
                              name: 'Amma',
                              age: 52,
                              gender: 'Female',
                              weightKg: 62,
                              chronicConditions: ['Diabetes', 'High BP'],
                            })
                          }
                        >
                          Preset: Amma (52F · Diabetes, BP)
                        </GlassButton>
                        <GlassButton
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            openAddModal({
                              name: 'Abba',
                              age: 61,
                              gender: 'Male',
                              weightKg: 70,
                              chronicConditions: ['High BP', 'Asthma'],
                            })
                          }
                        >
                          Preset: Abba (61M · BP, Asthma)
                        </GlassButton>
                        <GlassButton
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            openAddModal({
                              name: 'Child / বাবু',
                              age: 7,
                              gender: 'Male',
                              weightKg: 22,
                              chronicConditions: ['Asthma'],
                            })
                          }
                        >
                          Preset: Child (7M · 22kg)
                        </GlassButton>
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleSaveProfile} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-1">
                        <GlassInput
                          label="Name (নাম)"
                          placeholder="e.g. Amma, Abba, Me"
                          value={formName}
                          onChange={(e) => setFormName(e.target.value)}
                          required
                        />
                      </div>
                      <div>
                        <GlassInput
                          label="Age (বয়স)"
                          type="number"
                          min={0}
                          max={120}
                          value={formAge}
                          onChange={(e) => setFormAge(e.target.value)}
                          className="dosage-num"
                          required
                        />
                      </div>
                      <div>
                        <GlassInput
                          label="Weight kg (ওজন - ঐচ্ছিক)"
                          type="number"
                          min={2}
                          max={250}
                          placeholder="e.g. 64"
                          value={formWeightKg}
                          onChange={(e) => setFormWeightKg(e.target.value)}
                          className="dosage-num"
                        />
                      </div>
                    </div>

                    {/* Gender Selector */}
                    <div className="space-y-1.5">
                      <span className="block text-xs sm:text-sm font-semibold text-slate-800">
                        Gender (লিঙ্গ)
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {(['Male', 'Female', 'Other'] as PatientGender[]).map((g) => (
                          <GlassPill
                            key={g}
                            active={formGender === g}
                            tone="purple"
                            onClick={() => setFormGender(g)}
                          >
                            {g === 'Male'
                              ? 'পুরুষ / Male'
                              : g === 'Female'
                              ? 'নারী / Female'
                              : 'অন্যান্য / Other'}
                          </GlassPill>
                        ))}
                      </div>
                    </div>

                    {/* 1-Tap Chronic Conditions */}
                    <div className="space-y-2">
                      <span className="block text-xs sm:text-sm font-semibold text-slate-800">
                        Chronic Conditions · দীর্ঘমেয়াদী রোগ (১-ট্যাপে সিলেক্ট করুন)
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {COMMON_BD_CONDITIONS.map((cond) => {
                          const isSelected = formConditions.includes(cond.value);
                          return (
                            <GlassPill
                              key={cond.id}
                              active={isSelected}
                              tone="purple"
                              icon={isSelected ? <Check className="h-3.5 w-3.5" /> : undefined}
                              onClick={() => toggleCondition(cond.value)}
                            >
                              {cond.labelBn} / {cond.labelEn}
                            </GlassPill>
                          );
                        })}
                      </div>
                    </div>

                    {/* Pregnancy / Lactation toggle if Female */}
                    {formGender === 'Female' && (
                      <div className="space-y-1.5">
                        <span className="block text-xs sm:text-sm font-semibold text-slate-800">
                          Maternal Safety · গর্ভাবস্থা বা স্তন্যদানকারী মা?
                        </span>
                        <GlassPill
                          active={formPregnant}
                          tone="amber"
                          icon={formPregnant ? <Check className="h-3.5 w-3.5" /> : undefined}
                          onClick={() => setFormPregnant((prev) => !prev)}
                        >
                          গর্ভাবস্থা বা স্তন্যদানকারী / Pregnant or Lactating
                        </GlassPill>
                      </div>
                    )}

                    {/* 1-Tap Drug Allergies */}
                    <div className="space-y-2">
                      <span className="block text-xs sm:text-sm font-semibold text-slate-800">
                        Known Drug Allergies · ঔষধের অ্যালার্জি (যদি থাকে)
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {COMMON_DRUG_ALLERGIES.map((allergy) => {
                          const isSelected = formAllergies.includes(allergy);
                          return (
                            <GlassPill
                              key={allergy}
                              active={isSelected}
                              tone="rose"
                              icon={isSelected ? <Check className="h-3.5 w-3.5" /> : undefined}
                              onClick={() => toggleAllergy(allergy)}
                            >
                              {allergy}
                            </GlassPill>
                          );
                        })}
                      </div>
                    </div>

                    {formError && (
                      <p role="alert" className="text-xs font-semibold text-rose-600">
                        {formError}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-3 pt-3 border-t border-purple-500/10">
                      {editingProfileId && profiles.length > 1 ? (
                        <GlassButton
                          type="button"
                          variant="danger"
                          size="sm"
                          leftIcon={<Trash2 className="h-4 w-4" />}
                          onClick={handleDeleteProfile}
                        >
                          Delete
                        </GlassButton>
                      ) : (
                        <div />
                      )}

                      <div className="flex items-center gap-2.5">
                        <GlassButton
                          type="button"
                          variant="secondary"
                          onClick={() => setIsModalOpen(false)}
                        >
                          Cancel
                        </GlassButton>
                        <GlassButton type="submit" variant="primary">
                          Save Profile
                        </GlassButton>
                      </div>
                    </div>
                  </form>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
