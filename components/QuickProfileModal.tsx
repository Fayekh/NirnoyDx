'use client';

import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  MapPin,
  Plus,
  Search,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { createDefaultBackgroundVault } from '@/lib/clinical-triage-engine';
import {
  DOCTOR_BANGLADESH_CITIES,
  getCityHubMetadata,
  normalizeDoctorBangladeshCitySlug,
} from '@/lib/doctor-bangladesh-engine';
import { translateClinicalTag } from '@/lib/medex-normalizer';
import type { PatientProfile } from '@/types/medical';
import type { DoctorBangladeshCitySlug } from '@/types/clinical-case-sheet';
import { FloatingModalCloseButton } from '@/components/ui/FloatingModalCloseButton';
import {
  SAMPLE_PROFILE_ID,
  createSampleLongitudinalProfile,
  isSampleLongitudinalProfile,
} from '@/lib/sample-profile';
import { cn } from '@/lib/utils';

const QUICK_CONDITIONS = [
  { value: 'Gastric/PUD', labelEn: 'Gastric/PUD', labelBn: 'গ্যাস্ট্রিক / আলসার' },
  {
    value: 'Hypertension (HTN)',
    labelEn: 'Hypertension (HTN)',
    labelBn: 'উচ্চ রক্তচাপ',
  },
  {
    value: 'Type-2 Diabetes (DM)',
    labelEn: 'Type-2 Diabetes (DM)',
    labelBn: 'ডায়াবেটিস',
  },
  { value: 'Asthma/COPD', labelEn: 'Asthma/COPD', labelBn: 'অ্যাজমা / শ্বাসকষ্ট' },
  {
    value: 'Kidney Disease (CKD)',
    labelEn: 'Kidney Disease (CKD)',
    labelBn: 'কিডনি রোগ',
  },
  {
    value: 'Ischemic Heart Disease (IHD)',
    labelEn: 'Heart Disease (IHD)',
    labelBn: 'হৃদরোগ',
  },
];

const QUICK_ALLERGIES = [
  { value: 'Penicillin', labelEn: 'Penicillin', labelBn: 'পেনিসিলিন' },
  { value: 'Sulfa', labelEn: 'Sulfa', labelBn: 'সালফা ড্রাগ' },
  {
    value: 'Aspirin/NSAIDs',
    labelEn: 'Aspirin/NSAIDs',
    labelBn: 'ব্যথার ঔষধ (NSAIDs)',
  },
];

interface QuickProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profiles: PatientProfile[];
  activeProfileId?: string;
  onSelectExistingProfile: (profileId: string) => void;
  onSaveNewProfile: (profile: PatientProfile) => void;
  language: 'bn' | 'en';
  reasonMessageEn?: string;
  reasonMessageBn?: string;
}

export function QuickProfileModal({
  isOpen,
  onClose,
  profiles,
  activeProfileId,
  onSelectExistingProfile,
  onSaveNewProfile,
  language,
}: QuickProfileModalProps) {
  const isMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const [mode, setMode] = useState<'select' | 'create'>(
    profiles.length > 0 ? 'select' : 'create'
  );
  const [name, setName] = useState('');
  const [age, setAge] = useState<string>('');
  const [gender, setGender] = useState<'Female' | 'Male' | 'Other'>('Female');
  const [citySlug, setCitySlug] =
    useState<DoctorBangladeshCitySlug>('rajshahi');
  const [isDistrictPickerOpen, setIsDistrictPickerOpen] = useState(false);
  const [districtSearchQuery, setDistrictSearchQuery] = useState('');
  const [isPregnant, setIsPregnant] = useState(false);
  const [cycleRegularity, setCycleRegularity] = useState<string>('');
  const [conditions, setConditions] = useState<string[]>([]);
  const [conditionsConfirmedNone, setConditionsConfirmedNone] = useState(false);
  const [customConditionInput, setCustomConditionInput] = useState('');
  const [allergies, setAllergies] = useState<string[]>([]);
  const [allergiesConfirmedNone, setAllergiesConfirmedNone] = useState(false);
  const [customAllergyInput, setCustomAllergyInput] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleClose = useCallback(() => {
    setIsDistrictPickerOpen(false);
    setDistrictSearchQuery('');
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, handleClose]);

  const activeDistrictMeta = useMemo(
    () => getCityHubMetadata(normalizeDoctorBangladeshCitySlug(citySlug)),
    [citySlug]
  );

  const filteredDistricts = useMemo(() => {
    const q = districtSearchQuery.trim().toLowerCase();
    if (!q) return DOCTOR_BANGLADESH_CITIES;
    return DOCTOR_BANGLADESH_CITIES.filter(
      (item) =>
        item.labelEn.toLowerCase().includes(q) ||
        item.labelBn.includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.division.toLowerCase().includes(q) ||
        (item.aliases &&
          item.aliases.some((alias) => alias.toLowerCase().includes(q)))
    );
  }, [districtSearchQuery]);

  const effectiveMode = profiles.length === 0 ? 'create' : mode;
  const trimmedAge = age.trim();
  const numericAge = trimmedAge ? Number(trimmedAge) : 0;

  const toggleCondition = (val: string) => {
    setConditionsConfirmedNone(false);
    if (errorText) setErrorText(null);
    setConditions((prev) =>
      prev.includes(val) ? prev.filter((c) => c !== val) : [...prev, val]
    );
  };

  const handleAddCustomCondition = () => {
    const val = customConditionInput.trim();
    if (!val) return;
    setConditionsConfirmedNone(false);
    if (errorText) setErrorText(null);
    setConditions((prev) => (prev.includes(val) ? prev : [...prev, val]));
    setCustomConditionInput('');
  };

  const toggleAllergy = (val: string) => {
    setAllergiesConfirmedNone(false);
    if (errorText) setErrorText(null);
    setAllergies((prev) =>
      prev.includes(val) ? prev.filter((a) => a !== val) : [...prev, val]
    );
  };

  const handleAddCustomAllergy = () => {
    const val = customAllergyInput.trim();
    if (!val) return;
    setAllergiesConfirmedNone(false);
    if (errorText) setErrorText(null);
    setAllergies((prev) => (prev.includes(val) ? prev : [...prev, val]));
    setCustomAllergyInput('');
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorText(
        language === 'bn'
          ? 'অনুগ্রহ করে রোগীর নাম লিখুন'
          : 'Please enter the patient name'
      );
      return;
    }
    if (!trimmedAge || Number.isNaN(numericAge) || numericAge <= 0 || numericAge > 120) {
      setErrorText(
        language === 'bn'
          ? 'অনুগ্রহ করে সঠিক বয়স লিখুন'
          : 'Please enter a valid age'
      );
      return;
    }

    const finalConditions = [...conditions];
    if (
      customConditionInput.trim() &&
      !finalConditions.includes(customConditionInput.trim())
    ) {
      finalConditions.push(customConditionInput.trim());
    }

    const finalAllergies = [...allergies];
    if (
      customAllergyInput.trim() &&
      !finalAllergies.includes(customAllergyInput.trim())
    ) {
      finalAllergies.push(customAllergyInput.trim());
    }

    if (finalConditions.length === 0 && !conditionsConfirmedNone) {
      setErrorText(
        language === 'bn'
          ? 'অনুগ্রহ করে দীর্ঘমেয়াদী রোগ নির্বাচন করুন অথবা "দীর্ঘমেয়াদী রোগ নেই" চাপুন'
          : 'Please select chronic conditions or tap "No Chronic Conditions"'
      );
      return;
    }

    if (finalAllergies.length === 0 && !allergiesConfirmedNone) {
      setErrorText(
        language === 'bn'
          ? 'অনুগ্রহ করে ঔষধে অ্যালার্জি নির্বাচন করুন অথবা "ঔষধে অ্যালার্জি নেই" চাপুন'
          : 'Please select drug allergies or tap "No Drug Allergies"'
      );
      return;
    }

    const cityMeta = getCityHubMetadata(citySlug);
    const defaultVault = createDefaultBackgroundVault(cityMeta.labelEn);
    if (gender === 'Female' && cycleRegularity) {
      defaultVault.femaleHistory = {
        ...defaultVault.femaleHistory,
        cycleRegularity,
      };
    }

    const newProfile: PatientProfile = {
      id: `member-${Date.now()}`,
      name: trimmedName,
      relation: 'Self',
      age: numericAge,
      gender,
      sex: gender,
      preferredDivision: cityMeta.division,
      preferredCitySlug: cityMeta.slug,
      pregnancyOrLactation: gender === 'Female' ? isPregnant : false,
      isPregnantOrBreastfeeding: gender === 'Female' ? isPregnant : false,
      chronicConditions: finalConditions,
      conditions: finalConditions,
      conditionsConfirmedNone:
        finalConditions.length === 0 ? conditionsConfirmedNone : false,
      allergies: finalAllergies,
      allergiesConfirmedNone:
        finalAllergies.length === 0 ? allergiesConfirmedNone : false,
      regularMedications: [],
      regularMedsConfirmedNone: false,
      surgeriesConfirmedNone: false,
      isProfileConfigured: true,
      healthNotes: '',
      baselineLabNotes: '',
      backgroundVault: defaultVault,
    };

    onSaveNewProfile(newProfile);
    setName('');
    setAge('');
    setCustomConditionInput('');
    setCustomAllergyInput('');
    setErrorText(null);
  };

  const customConditionsList = conditions.filter(
    (c) => !QUICK_CONDITIONS.some((preset) => preset.value === c)
  );
  const customAllergiesList = allergies.filter(
    (a) => !QUICK_ALLERGIES.some((preset) => preset.value === a)
  );

  const modalBody = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="quick-profile-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="fixed inset-0 z-[130] bg-black/50 flex items-center justify-center p-3 sm:p-5 overflow-hidden"
          onClick={handleClose}
        >
          <motion.div
            key="quick-profile-card"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg max-h-[90dvh] bg-white rounded-3xl border border-[#E4EAE6] shadow-2xl flex flex-col overflow-hidden"
          >
        <FloatingModalCloseButton
          onClick={handleClose}
          ariaLabel="Close modal"
        />
        {/* Header */}
        <div className="px-5 py-4 pr-14 bg-[#133829] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              {effectiveMode === 'select' ? (
                <UserCheck className="w-4 h-4 text-[#DFF5E8]" />
              ) : (
                <UserPlus className="w-4 h-4 text-[#DFF5E8]" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold leading-tight truncate">
                {effectiveMode === 'select'
                  ? language === 'bn'
                    ? 'রোগীর প্রোফাইল নির্বাচন করুন'
                    : 'Select Patient Profile'
                  : language === 'bn'
                    ? 'রোগীর প্রোফাইল তৈরি করুন'
                    : 'Create Patient Profile'}
              </h3>
            </div>
          </div>
        </div>

        {/* Mode Switcher if profiles exist */}
        {profiles.length > 0 && (
          <div className="px-5 pt-3 pb-2 bg-[#F4F6F4] border-b border-[#E4EAE6] flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMode('select')}
              className={cn(
                'flex-1 py-2 px-3 rounded-xl text-[12px] font-bold transition-colors cursor-pointer',
                effectiveMode === 'select'
                  ? 'bg-[#133829] text-white'
                  : 'bg-white text-[#53645C] border border-[#E4EAE6]'
              )}
            >
              {language === 'bn'
                ? `বিদ্যমান প্রোফাইল (${profiles.length})`
                : `Saved Profiles (${profiles.length})`}
            </button>
            <button
              type="button"
              onClick={() => setMode('create')}
              className={cn(
                'flex-1 py-2 px-3 rounded-xl text-[12px] font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5',
                effectiveMode === 'create'
                  ? 'bg-[#133829] text-white'
                  : 'bg-white text-[#53645C] border border-[#E4EAE6]'
              )}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {language === 'bn' ? 'নতুন প্রোফাইল' : 'New Profile'}
              </span>
            </button>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-5">
          {effectiveMode === 'select' ? (
            <div className="space-y-2.5">
              {profiles.map((p) => {
                const isSelected = p.id === activeProfileId;
                const initial = p.name.trim().charAt(0).toUpperCase() || 'P';
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelectExistingProfile(p.id);
                      onClose();
                    }}
                    className={cn(
                      'w-full p-4 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer',
                      isSelected
                        ? 'bg-[#EAF0EC] border-[#133829] shadow-2xs'
                        : 'bg-[#F4F6F4] border-[#E4EAE6] hover:bg-[#EAF0EC]/60'
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#133829] text-white font-bold text-[14px] flex items-center justify-center shrink-0">
                        {initial}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-[15px] font-bold text-[#111815] truncate">
                            {p.name}
                          </p>
                          {isSampleLongitudinalProfile(p) && (
                            <span className="px-2 py-0.5 rounded-full bg-[#EAF0EC] border border-[#133829]/15 text-[#53645C] text-[10px] font-semibold shrink-0">
                              {language === 'bn' ? 'নমুনা প্রোফাইল' : 'Sample Profile'}
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-[#53645C] tabular-nums">
                          {p.age} {language === 'bn' ? 'বছর' : 'y'} ·{' '}
                          {p.gender}
                          {p.backgroundVault?.city
                            ? ` · ${p.backgroundVault.city}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <span className="px-3 py-1.5 rounded-full bg-[#133829] text-white text-[12px] font-semibold shrink-0 inline-flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {language === 'bn' ? 'নির্বাচন' : 'Select'}
                      </span>
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  const existingSample = profiles.find(
                    (p) => p.id === SAMPLE_PROFILE_ID || isSampleLongitudinalProfile(p)
                  );
                  if (existingSample) {
                    onSelectExistingProfile(existingSample.id);
                  } else {
                    onSaveNewProfile(createSampleLongitudinalProfile());
                  }
                  onClose();
                }}
                className="w-full py-3 px-4 rounded-2xl border border-[#E4EAE6] bg-white hover:bg-[#EAF0EC]/60 transition-colors text-[13px] font-semibold text-[#53645C] hover:text-[#133829] flex items-center justify-center gap-2 cursor-pointer"
              >
                <UserCheck className="w-4 h-4 text-[#133829]" />
                <span>
                  {language === 'bn'
                    ? 'নমুনা প্রোফাইল লোড করুন (ডেমো)'
                    : 'Load Sample Profile (Demo)'}
                </span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#F4F6F4] border border-[#E4EAE6] px-3.5 py-2.5">
                <span className="text-[12px] text-[#53645C]">
                  {language === 'bn'
                    ? 'দ্রুত যাচাই করে দেখতে চান?'
                    : 'Want to try with a ready-made health history?'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onSaveNewProfile(createSampleLongitudinalProfile());
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-full bg-white border border-[#D5DFDA] hover:bg-[#EAF0EC] text-[11.5px] font-semibold text-[#133829] shrink-0 transition-colors cursor-pointer"
                >
                  {language === 'bn'
                    ? 'নমুনা প্রোফাইল লোড করুন (ডেমো)'
                    : 'Load Sample Profile (Demo)'}
                </button>
              </div>
              {errorText && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#FDE2E2] text-[#C53030] text-[12px] font-semibold">
                  {errorText}
                </div>
              )}

              {/* Required: Name + Age */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1">
                    {language === 'bn'
                      ? 'রোগীর নাম *'
                      : 'Patient Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (errorText) setErrorText(null);
                    }}
                    placeholder={
                      language === 'bn'
                        ? 'যেমন: আয়েশা সিদ্দিকা'
                        : 'e.g. Ayesha Siddiqua'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[14px] text-[#111815] focus:outline-none focus:border-[#133829]"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1">
                    {language === 'bn' ? 'বয়স (বছর) *' : 'Age (Years) *'}
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={120}
                    value={age}
                    onChange={(e) => {
                      setAge(e.target.value);
                      if (errorText) setErrorText(null);
                    }}
                    placeholder={language === 'bn' ? 'যেমন: ৩০' : 'e.g. 30'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[14px] text-[#111815] tabular-nums focus:outline-none focus:border-[#133829]"
                  />
                </div>
              </div>

              {/* Required: Biological Sex */}
              <div>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A] block mb-1.5">
                  {language === 'bn'
                    ? 'জৈবিক লিঙ্গ (Biological Sex) *'
                    : 'Biological Sex *'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Female', 'Male', 'Other'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        setGender(g);
                        if (g !== 'Female') setIsPregnant(false);
                      }}
                      className={cn(
                        'py-2.5 rounded-xl text-[13px] font-semibold border transition-colors cursor-pointer',
                        gender === g
                          ? 'bg-[#133829] text-white border-[#133829]'
                          : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6]'
                      )}
                    >
                      {g === 'Female'
                        ? language === 'bn'
                          ? 'নারী (Female)'
                          : 'Female'
                        : g === 'Male'
                          ? language === 'bn'
                            ? 'পুরুষ (Male)'
                            : 'Male'
                          : language === 'bn'
                            ? 'অন্যান্য'
                            : 'Other'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Premium Scrollable & Searchable District Selector (All 64 Districts) */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                    {language === 'bn' ? 'জেলা' : 'District'}
                  </label>
                  <span className="text-[11px] font-medium text-[#64706A]">
                    {language === 'bn'
                      ? activeDistrictMeta.division
                      : `${activeDistrictMeta.division} Division`}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsDistrictPickerOpen((prev) => !prev);
                    if (isDistrictPickerOpen) setDistrictSearchQuery('');
                  }}
                  aria-expanded={isDistrictPickerOpen}
                  aria-label="Select district"
                  className={cn(
                    'w-full px-3.5 py-2.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer',
                    isDistrictPickerOpen
                      ? 'bg-white border-[#133829] shadow-2xs'
                      : 'bg-[#F4F6F4] border-[#E4EAE6] hover:border-[#133829]/40'
                  )}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-[#EAF0EC] text-[#133829] flex items-center justify-center shrink-0">
                      <MapPin className="w-3.5 h-3.5" />
                    </span>
                    <span className="min-w-0 truncate">
                      <span className="text-[14px] font-bold text-[#111815]">
                        {language === 'bn'
                          ? activeDistrictMeta.labelBn
                          : activeDistrictMeta.labelEn}
                      </span>
                      <span className="text-[12px] text-[#64706A] ml-1.5">
                        {language === 'bn'
                          ? activeDistrictMeta.labelEn
                          : activeDistrictMeta.labelBn}
                      </span>
                    </span>
                  </span>
                  <ChevronDown
                    className={cn(
                      'w-4 h-4 text-[#64706A] shrink-0 transition-transform duration-200',
                      isDistrictPickerOpen && 'rotate-180 text-[#133829]'
                    )}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {isDistrictPickerOpen && (
                    <motion.div
                      key="inline-district-picker"
                      initial={{ opacity: 0, y: -6, scale: 0.99 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.99 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className="rounded-2xl bg-white border border-[#DCE5DF] shadow-md overflow-hidden"
                    >
                      {/* Search Input */}
                      <div className="p-2.5 border-b border-[#E4EAE6] bg-[#F4F6F4]/70">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-[#64706A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={districtSearchQuery}
                            onChange={(e) =>
                              setDistrictSearchQuery(e.target.value)
                            }
                            placeholder={
                              language === 'bn'
                                ? 'জেলার নাম লিখে খুঁজুন...'
                                : 'Search district (e.g. Dhaka, Rajshahi, Sylhet)...'
                            }
                            className="w-full pl-8 pr-8 py-2 rounded-xl bg-white border border-[#E4EAE6] text-[13px] text-[#111815] placeholder:text-[#64706A] focus:outline-none focus:border-[#133829]"
                          />
                          {districtSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setDistrictSearchQuery('')}
                              aria-label="Clear district search"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64706A] hover:text-[#111815] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Scrollable District Rows */}
                      <div className="max-h-52 overflow-y-auto divide-y divide-[#F0F3F1] p-1.5">
                        {filteredDistricts.length === 0 ? (
                          <div className="py-5 text-center text-[12px] text-[#64706A]">
                            {language === 'bn'
                              ? 'কোনো জেলা পাওয়া যায়নি'
                              : 'No matching district found'}
                          </div>
                        ) : (
                          filteredDistricts.map((item) => {
                            const isSelected =
                              activeDistrictMeta.slug === item.slug;
                            return (
                              <button
                                key={item.slug}
                                type="button"
                                onClick={() => {
                                  setCitySlug(item.slug);
                                  setIsDistrictPickerOpen(false);
                                  setDistrictSearchQuery('');
                                }}
                                className={cn(
                                  'w-full px-3 py-2.5 rounded-xl text-left transition-colors flex items-center justify-between gap-2 cursor-pointer',
                                  isSelected
                                    ? 'bg-[#133829] text-white'
                                    : 'hover:bg-[#EAF0EC]/75 text-[#111815]'
                                )}
                              >
                                <div className="min-w-0 flex items-baseline gap-2">
                                  <span className="text-[13px] font-bold truncate">
                                    {language === 'bn'
                                      ? item.labelBn
                                      : item.labelEn}
                                  </span>
                                  <span
                                    className={cn(
                                      'text-[11px] truncate',
                                      isSelected
                                        ? 'text-white/75'
                                        : 'text-[#64706A]'
                                    )}
                                  >
                                    {language === 'bn'
                                      ? item.labelEn
                                      : item.labelBn}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={cn(
                                      'text-[10px] font-semibold px-2 py-0.5 rounded-full',
                                      isSelected
                                        ? 'bg-white/15 text-white'
                                        : 'bg-[#F4F6F4] text-[#53645C]'
                                    )}
                                  >
                                    {item.division}
                                  </span>
                                  {isSelected && (
                                    <Check className="w-3.5 h-3.5 text-[#DFF5E8] shrink-0" />
                                  )}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Female-specific quick toggle */}
              {gender === 'Female' &&
                (!trimmedAge || (numericAge >= 12 && numericAge <= 55)) && (
                  <div className="rounded-2xl bg-[#F4F6F4] p-3.5 border border-[#E4EAE6] space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setIsPregnant(!isPregnant)}
                      className={cn(
                        'w-full flex items-center justify-between px-3 py-2 rounded-xl border text-[12px] font-semibold transition-colors cursor-pointer',
                        isPregnant
                          ? 'bg-[#FBF0D1] border-[#B46914] text-[#111815]'
                          : 'bg-white border-[#E4EAE6] text-[#53645C]'
                      )}
                    >
                      <span>
                        {language === 'bn'
                          ? 'বর্তমানে গর্ভবতী বা স্তন্যদানকারী মা?'
                          : 'Currently pregnant or breastfeeding?'}
                      </span>
                      <span
                        className={cn(
                          'px-2.5 py-0.5 rounded-full text-[11px] font-bold',
                          isPregnant
                            ? 'bg-[#B46914] text-white'
                            : 'bg-[#F4F6F4] text-[#64706A]'
                        )}
                      >
                        {isPregnant
                          ? language === 'bn'
                            ? 'হ্যাঁ'
                            : 'Yes'
                          : language === 'bn'
                            ? 'না'
                            : 'No'}
                      </span>
                    </button>

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold text-[#53645C]">
                        {language === 'bn'
                          ? 'মাসিক চক্র (ঐচ্ছিক):'
                          : 'Menstrual cycle (optional):'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {(['Regular', 'Irregular', 'Menopause'] as const).map(
                          (cyc) => (
                            <button
                              key={cyc}
                              type="button"
                              onClick={() =>
                                setCycleRegularity(
                                  cycleRegularity === cyc ? '' : cyc
                                )
                              }
                              className={cn(
                                'px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer',
                                cycleRegularity === cyc
                                  ? 'bg-[#133829] text-white border-[#133829]'
                                  : 'bg-white text-[#53645C] border-[#E4EAE6]'
                              )}
                            >
                              {cyc}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                )}

              {/* Required: Chronic Conditions */}
              <div className="space-y-2.5 border-t border-[#E4EAE6] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                    {language === 'bn'
                      ? 'দীর্ঘমেয়াদী রোগ *'
                      : 'Chronic Conditions *'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setConditions([]);
                      setCustomConditionInput('');
                      setConditionsConfirmedNone(!conditionsConfirmedNone);
                      if (errorText) setErrorText(null);
                    }}
                    className={cn(
                      'px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer inline-flex items-center gap-1',
                      conditionsConfirmedNone && conditions.length === 0
                        ? 'bg-[#157F4B] text-white border-[#157F4B]'
                        : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6]'
                    )}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>
                      {language === 'bn'
                        ? 'দীর্ঘমেয়াদী রোগ নেই'
                        : 'No Chronic Conditions'}
                    </span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_CONDITIONS.map((c) => {
                    const active = conditions.includes(c.value);
                    return (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => toggleCondition(c.value)}
                        className={cn(
                          'px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer',
                          active
                            ? 'bg-[#133829] text-white border-[#133829]'
                            : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6]'
                        )}
                      >
                        {language === 'bn'
                          ? c.labelBn
                          : translateClinicalTag(c.value, language)}
                      </button>
                    );
                  })}
                  {customConditionsList.map((customCond) => (
                    <button
                      key={customCond}
                      type="button"
                      onClick={() => toggleCondition(customCond)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-medium border bg-[#133829] text-white border-[#133829] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{customCond}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customConditionInput}
                    onChange={(e) => {
                      setCustomConditionInput(e.target.value);
                      if (errorText) setErrorText(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomCondition();
                      }
                    }}
                    placeholder={
                      language === 'bn'
                        ? 'অন্যান্য দীর্ঘমেয়াদী রোগ লিখুন...'
                        : 'Add other chronic condition...'
                    }
                    className="flex-1 px-3 py-1.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] text-[#111815] focus:outline-none focus:border-[#133829]"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomCondition}
                    className="px-3 py-1.5 rounded-xl bg-[#EAF0EC] hover:bg-[#133829] text-[#133829] hover:text-white text-[12px] font-semibold transition-colors cursor-pointer shrink-0"
                  >
                    {language === 'bn' ? '+ যোগ করুন' : '+ Add'}
                  </button>
                </div>
              </div>

              {/* Required: Drug Allergies */}
              <div className="space-y-2.5 border-t border-[#E4EAE6] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                    {language === 'bn'
                      ? 'ঔষধে অ্যালার্জি *'
                      : 'Drug Allergies *'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAllergies([]);
                      setCustomAllergyInput('');
                      setAllergiesConfirmedNone(!allergiesConfirmedNone);
                      if (errorText) setErrorText(null);
                    }}
                    className={cn(
                      'px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer inline-flex items-center gap-1',
                      allergiesConfirmedNone && allergies.length === 0
                        ? 'bg-[#157F4B] text-white border-[#157F4B]'
                        : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6]'
                    )}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>
                      {language === 'bn'
                        ? 'ঔষধে অ্যালার্জি নেই'
                        : 'No Drug Allergies'}
                    </span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_ALLERGIES.map((a) => {
                    const active = allergies.includes(a.value);
                    return (
                      <button
                        key={a.value}
                        type="button"
                        onClick={() => toggleAllergy(a.value)}
                        className={cn(
                          'px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer',
                          active
                            ? 'bg-[#C53030] text-white border-[#C53030]'
                            : 'bg-[#F4F6F4] text-[#111815] border-[#E4EAE6]'
                        )}
                      >
                        {language === 'bn' ? a.labelBn : a.labelEn}
                      </button>
                    );
                  })}
                  {customAllergiesList.map((customAllergy) => (
                    <button
                      key={customAllergy}
                      type="button"
                      onClick={() => toggleAllergy(customAllergy)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-medium border bg-[#C53030] text-white border-[#C53030] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{customAllergy}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customAllergyInput}
                    onChange={(e) => {
                      setCustomAllergyInput(e.target.value);
                      if (errorText) setErrorText(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomAllergy();
                      }
                    }}
                    placeholder={
                      language === 'bn'
                        ? 'অন্যান্য ঔষধের অ্যালার্জি লিখুন...'
                        : 'Add other drug allergy...'
                    }
                    className="flex-1 px-3 py-1.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] text-[#111815] focus:outline-none focus:border-[#133829]"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomAllergy}
                    className="px-3 py-1.5 rounded-xl bg-[#EAF0EC] hover:bg-[#133829] text-[#133829] hover:text-white text-[12px] font-semibold transition-colors cursor-pointer shrink-0"
                  >
                    {language === 'bn' ? '+ যোগ করুন' : '+ Add'}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-3.5 px-5 rounded-2xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[14px] font-bold transition-colors cursor-pointer shadow-xs"
                >
                  {language === 'bn'
                    ? 'প্রোফাইল সংরক্ষণ করুন ও এগিয়ে যান'
                    : 'Save Profile & Continue'}
                </button>
              </div>
            </form>
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (isMounted && typeof document !== 'undefined') {
    return createPortal(modalBody, document.body);
  }
  return null;
}
