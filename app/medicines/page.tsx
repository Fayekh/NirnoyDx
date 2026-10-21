'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Pill,
  Building2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  BookOpen,
  ShieldAlert,
  Clock,
  ArrowRightLeft,
  X,
} from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import {
  GlassCard,
  GlassButton,
  GlassPill,
  GlassBadge,
  GlassSkeleton,
  LIQUID_SPRING,
} from '@/components/ui/liquid-glass';
import { DEFAULT_FAMILY_PROFILES } from '@/components/intake/family-profile-bar';
import type { PatientProfile } from '@/types/kurenix';
import type { MedicineExplorerItem } from '@/app/api/medicines/route';

interface CategoryFilterOption {
  key: string;
  labelBn: string;
  labelEn: string;
}

const CATEGORY_FILTERS: CategoryFilterOption[] = [
  { key: 'ALL', labelBn: 'সব / All', labelEn: 'All Medicines' },
  {
    key: 'FEVER_PAIN',
    labelBn: 'জ্বর ও ব্যথা / Fever & Pain',
    labelEn: 'Fever & Pain',
  },
  {
    key: 'GASTRIC',
    labelBn: 'গ্যাস্ট্রিক / Gastric',
    labelEn: 'Gastric & Ulcer',
  },
  {
    key: 'ANTIBIOTIC',
    labelBn: 'অ্যান্টিবায়োটিক / Antibiotic',
    labelEn: 'Antibiotic',
  },
  {
    key: 'DIABETES',
    labelBn: 'ডায়াবেটিস / Diabetes',
    labelEn: 'Diabetes',
  },
  {
    key: 'HIGH_BP',
    labelBn: 'প্রেশার / High BP',
    labelEn: 'High BP',
  },
  {
    key: 'ALLERGY_ASTHMA',
    labelBn: 'অ্যালার্জি ও হাঁপানি / Allergy & Asthma',
    labelEn: 'Allergy & Asthma',
  },
];

export default function MedicinesExplorerPage() {
  const [selectedProfile, setSelectedProfile] = useState<PatientProfile>(
    DEFAULT_FAMILY_PROFILES[1]
  );
  const [language, setLanguage] = useState<'bn' | 'en'>('bn');

  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [activeCategory, setActiveCategory] = useState<string>('ALL');

  const [medicines, setMedicines] = useState<MedicineExplorerItem[]>([]);
  const [selectedMedicine, setSelectedMedicine] =
    useState<MedicineExplorerItem | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Debounce search input (220ms)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchMedicines = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (debouncedQuery) params.set('q', debouncedQuery);
      if (activeCategory && activeCategory !== 'ALL') {
        params.set('category', activeCategory);
      }

      const res = await fetch(`/api/medicines?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch medicines');
      const data = await res.json();
      const list = Array.isArray(data.medicines)
        ? (data.medicines as MedicineExplorerItem[])
        : [];
      setMedicines(list);
      if (list.length > 0) {
        setSelectedMedicine((prev) => {
          if (prev && list.some((m) => m.brandId === prev.brandId)) {
            return list.find((m) => m.brandId === prev.brandId) || list[0];
          }
          return list[0];
        });
      } else {
        setSelectedMedicine(null);
      }
    } catch {
      setMedicines([]);
    } finally {
      setIsLoading(false);
    }
  }, [debouncedQuery, activeCategory]);

  useEffect(() => {
    fetchMedicines();
  }, [fetchMedicines]);

  return (
    <AppShell
      language={language}
      onLanguageChange={setLanguage}
      selectedProfile={selectedProfile}
      onSelectProfile={setSelectedProfile}
    >
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Search & Filter Header (White & Purple Liquid Glass) */}
        <GlassCard className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-700">
                <Pill className="h-4 w-4" />
                <span>
                  {language === 'bn'
                    ? 'বাংলাদেশ ওষুধ ও জেনেরিক এক্সপ্লোরার'
                    : 'Bangladesh Medicine & Generic Price Explorer'}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                {language === 'bn'
                  ? 'ওষুধের কাজ, দাম এবং সমমানের বিকল্প ব্র্যান্ড খুঁজুন'
                  : 'Compare Bangladeshi Brands, Generics, MRP Prices & Monographs'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600">
                {language === 'bn'
                  ? 'ফার্মেসি থেকে অন্য কোম্পানির ওষুধ দিলে তার জেনেরিক উপাদান ও পাওয়ার (mg) একই কি না এবং আসল খুচরা মূল্য (MRP ৳) তাৎক্ষণিক যাচাই করুন।'
                  : 'Verify if a pharmacy brand substitution shares the exact same generic molecule and milligram strength, and check official MRP unit prices.'}
              </p>
            </div>

            <GlassBadge tone="violet" className="dosage-num">
              DGDA Generic & Price Index
            </GlassBadge>
          </div>

          {/* Search Input Bar */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-violet-600" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={
                language === 'bn'
                  ? 'ওষুধের ব্র্যান্ড বা জেনেরিক নাম লিখুন... e.g., Sergel, Napa, Monas, Esomeprazole'
                  : 'Search by brand or generic name... e.g., Sergel, Napa, Monas, Esomeprazole'
              }
              aria-label="Search Bangladeshi medicines by brand or generic"
              className="w-full min-h-[50px] pl-12 pr-10 py-3 rounded-2xl liquid-glass-input text-sm sm:text-base font-medium"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchInput('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 h-8 w-8 rounded-xl flex items-center justify-center text-slate-500 hover:bg-violet-100 hover:text-violet-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Horizontal Scrollable Category Filter Pills */}
          <div
            role="group"
            aria-label="Medicine Category Filters"
            className="flex items-center gap-2 overflow-x-auto pb-1 gemini-scrollbar"
          >
            {CATEGORY_FILTERS.map((cat) => (
              <GlassPill
                key={cat.key}
                active={activeCategory === cat.key}
                tone="violet"
                onClick={() => setActiveCategory(cat.key)}
              >
                {language === 'bn' ? cat.labelBn : cat.labelEn}
              </GlassPill>
            ))}
          </div>
        </GlassCard>

        {/* Responsive Master-Detail Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left / Master Column: Medicine Cards List */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between px-1 text-xs font-semibold text-slate-600 dosage-num">
              <span>
                {language === 'bn'
                  ? `পাওয়া গেছে: ${medicines.length} টি ওষুধ`
                  : `Showing ${medicines.length} medicines`}
              </span>
              <span>
                {language === 'bn'
                  ? 'বিস্তারিত দেখতে যেকোনো ওষুধে ট্যাপ করুন'
                  : 'Tap any medicine for alternatives'}
              </span>
            </div>

            {isLoading ? (
              <div className="space-y-3">
                <GlassSkeleton className="h-28 w-full rounded-3xl" />
                <GlassSkeleton className="h-28 w-full rounded-3xl" />
                <GlassSkeleton className="h-28 w-full rounded-3xl" />
              </div>
            ) : medicines.length === 0 ? (
              <GlassCard className="p-6 text-center space-y-3">
                <p className="text-sm font-bold text-slate-900">
                  {language === 'bn'
                    ? 'এই নামে কোনো ওষুধ পাওয়া যায়নি'
                    : 'No matching medicine found'}
                </p>
                <p className="text-xs text-slate-600">
                  {language === 'bn'
                    ? 'বানান পরিবর্তন করে অথবা জেনেরিক নাম (যেমন Paracetamol, Esomeprazole, Montelukast) দিয়ে খুঁজুন।'
                    : 'Try searching by generic molecule (e.g. Paracetamol, Esomeprazole, Montelukast).'}
                </p>
                <GlassButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setSearchInput('');
                    setActiveCategory('ALL');
                  }}
                >
                  {language === 'bn' ? 'সব ওষুধ দেখুন' : 'Reset Filters'}
                </GlassButton>
              </GlassCard>
            ) : (
              <div className="space-y-3 max-h-[72vh] overflow-y-auto pr-1 gemini-scrollbar">
                {medicines.map((med) => {
                  const isSelected = selectedMedicine?.brandId === med.brandId;
                  return (
                    <motion.button
                      key={med.brandId}
                      type="button"
                      transition={LIQUID_SPRING}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.99 }}
                      onClick={() => setSelectedMedicine(med)}
                      className={`w-full text-left rounded-3xl p-4 sm:p-5 transition-all cursor-pointer border ${
                        isSelected
                          ? 'bg-gradient-to-br from-violet-600/12 via-purple-500/8 to-white/95 border-violet-500 ring-2 ring-violet-500/20 shadow-[0_16px_34px_-12px_rgba(124,58,237,0.22)]'
                          : 'liquid-glass-card hover:border-violet-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base sm:text-lg font-bold text-slate-900">
                              {med.brandName}
                            </span>
                            <span className="rounded-lg bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-900 dosage-num">
                              {med.strength}
                            </span>
                            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              {med.dosageForm}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm font-semibold text-violet-700 truncate">
                            {med.genericName}
                          </p>
                          <p className="text-xs text-slate-500 flex items-center gap-1.5 truncate">
                            <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span className="truncate">{med.manufacturer}</span>
                          </p>
                        </div>

                        <div className="text-right shrink-0 space-y-1">
                          <div className="rounded-2xl bg-violet-950 text-white px-3 py-1 text-xs sm:text-sm font-bold dosage-num">
                            ৳{med.unitPrice.toFixed(2)}
                          </div>
                          <span className="block text-[11px] font-medium text-slate-500">
                            {language === 'bn' ? 'প্রতি পিস MRP' : 'per unit'}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-purple-500/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-600">
                          {language === 'bn'
                            ? med.categoryLabelBn
                            : med.categoryLabelEn}
                        </span>
                        {med.sameGenericAlternatives.length > 0 && (
                          <span className="inline-flex items-center gap-1 font-semibold text-violet-700 dosage-num">
                            <ArrowRightLeft className="h-3.5 w-3.5" />
                            <span>
                              {language === 'bn'
                                ? `${med.sameGenericAlternatives.length} টি সমমানের বিকল্প ব্র্যান্ড`
                                : `${med.sameGenericAlternatives.length} same-generic brands`}
                            </span>
                          </span>
                        )}
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right / Detail Column: Monograph & Same-Generic Alternatives */}
          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              {selectedMedicine ? (
                <motion.div
                  key={selectedMedicine.brandId}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={LIQUID_SPRING}
                  className="space-y-5"
                >
                  {/* Main Selected Medicine Hero Card */}
                  <GlassCard className="p-5 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-purple-500/10 pb-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <GlassBadge tone="violet">
                            {language === 'bn'
                              ? selectedMedicine.categoryLabelBn
                              : selectedMedicine.categoryLabelEn}
                          </GlassBadge>
                          <GlassBadge tone="slate">
                            {selectedMedicine.dosageForm}
                          </GlassBadge>
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dosage-num">
                          {selectedMedicine.brandName}{' '}
                          <span className="text-violet-700">
                            {selectedMedicine.strength}
                          </span>
                        </h2>
                        <p className="text-sm sm:text-base font-semibold text-violet-800">
                          Generic: {selectedMedicine.genericName}
                        </p>
                        <p className="text-xs sm:text-sm text-slate-600 flex items-center gap-1.5">
                          <Building2 className="h-4 w-4 text-violet-600" />
                          <span>{selectedMedicine.manufacturer}</span>
                        </p>
                      </div>

                      <div className="rounded-3xl bg-gradient-to-br from-violet-600 to-purple-700 text-white px-5 py-3.5 text-right shadow-[0_12px_28px_-8px_rgba(124,58,237,0.45)] dosage-num">
                        <span className="block text-[11px] uppercase tracking-wider text-violet-100 font-semibold">
                          {language === 'bn'
                            ? 'খুচরা মূল্য (Official MRP)'
                            : 'Official Unit MRP'}
                        </span>
                        <span className="text-2xl sm:text-3xl font-bold">
                          ৳{selectedMedicine.unitPrice.toFixed(2)}
                        </span>
                        <span className="block text-[11px] text-violet-100">
                          10-strip: ৳
                          {(selectedMedicine.unitPrice * 10).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {/* Patient Profile Contextual Safety Check Banner */}
                    {(() => {
                      const hasKidneyRisk =
                        selectedMedicine.safetyRules?.renalCaution &&
                        selectedProfile.chronicConditions.some((c) =>
                          /kidney|renal|creatinine/i.test(c)
                        );
                      const hasPregnancyRisk =
                        selectedMedicine.safetyRules?.pregnancyCaution &&
                        selectedProfile.isPregnantOrLactating;

                      if (hasKidneyRisk || hasPregnancyRisk) {
                        return (
                          <div className="rounded-2xl bg-rose-500/12 border border-rose-500/35 p-4 flex items-start gap-3">
                            <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                            <div className="text-xs sm:text-sm text-rose-950 space-y-0.5">
                              <p className="font-bold">
                                {language === 'bn'
                                  ? `${selectedProfile.name}-এর প্রোফাইলের জন্য বিশেষ সতর্কতা (Safety Alert)`
                                  : `Clinical Warning for ${selectedProfile.name}`}
                              </p>
                              <p>
                                {hasKidneyRisk
                                  ? language === 'bn'
                                    ? `${selectedProfile.name}-এর কিডনির সমস্যা নথিভুক্ত আছে। এই ওষুধটি (${selectedMedicine.genericName}) কিডনির ওপর চাপ সৃষ্টি করতে পারে—ডাক্তারের পরামর্শ ছাড়া সেবন করবেন না।`
                                    : `${selectedProfile.name} has a recorded Kidney Issue. ${selectedMedicine.genericName} requires strict renal caution.`
                                  : language === 'bn'
                                  ? 'গর্ভাবস্থায় এই ওষুধটি ঝুঁকিপূর্ণ হতে পারে।'
                                  : 'Contraindicated during pregnancy.'}
                              </p>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-950">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          <span>
                            {language === 'bn'
                              ? `${selectedProfile.name} (${selectedProfile.age}Y)-এর নথিভুক্ত দীর্ঘমেয়াদী রোগের সাথে কোনো সরাসরি সংঘর্ষ পাওয়া যায়নি।`
                              : `No direct conflict flagged with ${selectedProfile.name}'s recorded chronic conditions.`}
                          </span>
                        </div>
                      );
                    })()}

                    {/* Same-Generic Bangladeshi Alternatives Comparator */}
                    <div className="space-y-3 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                          <ArrowRightLeft className="h-4 w-4 text-violet-600" />
                          <span>
                            {language === 'bn'
                              ? 'সমমানের জেনেরিক বিকল্প ব্র্যান্ড ও মূল্য তুলনা (Same-Generic Alternatives)'
                              : 'Verified Same-Generic Alternatives & Price Comparison'}
                          </span>
                        </h3>
                        <span className="text-xs font-semibold text-violet-700 dosage-num">
                          {selectedMedicine.genericName} ·{' '}
                          {selectedMedicine.strength}
                        </span>
                      </div>

                      {selectedMedicine.sameGenericAlternatives.length === 0 ? (
                        <div className="rounded-2xl bg-violet-50/70 border border-violet-200/70 p-3.5 text-xs text-slate-600">
                          {language === 'bn'
                            ? 'এই মুহূর্তে তালিকায় অন্য কোনো সমমানের ব্র্যান্ড দেখানো হচ্ছে না।'
                            : 'No other sibling brands in the quick comparison list.'}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {selectedMedicine.sameGenericAlternatives.map(
                            (alt) => {
                              const priceDiff =
                                alt.unitPrice - selectedMedicine.unitPrice;
                              return (
                                <button
                                  key={alt.brandId}
                                  type="button"
                                  onClick={() => {
                                    const found = medicines.find(
                                      (m) => m.brandId === alt.brandId
                                    );
                                    if (found) setSelectedMedicine(found);
                                    else setSearchInput(alt.brandName);
                                  }}
                                  className="rounded-2xl bg-white/85 border border-violet-200/80 p-3.5 text-left hover:border-violet-400 hover:bg-violet-50/50 transition-all flex items-center justify-between gap-3 cursor-pointer"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-bold text-sm text-slate-900">
                                        {alt.brandName}
                                      </span>
                                      <span className="text-xs font-semibold text-violet-700 dosage-num">
                                        {alt.strength}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 truncate">
                                      {alt.manufacturer}
                                    </p>
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                      <CheckCircle2 className="h-3 w-3" />
                                      {language === 'bn'
                                        ? 'একই জেনেরিক ও পাওয়ার'
                                        : '100% Same Generic & mg'}
                                    </span>
                                  </div>

                                  <div className="text-right shrink-0 dosage-num">
                                    <span className="block text-sm font-bold text-violet-950">
                                      ৳{alt.unitPrice.toFixed(2)}
                                    </span>
                                    <span className="block text-[11px] font-semibold text-slate-500">
                                      {Math.abs(priceDiff) < 0.01
                                        ? language === 'bn'
                                          ? 'একই দাম'
                                          : 'Same price'
                                        : priceDiff < 0
                                        ? `৳${Math.abs(priceDiff).toFixed(2)} সাশ্রয়ী`
                                        : `+৳${priceDiff.toFixed(2)}`}
                                    </span>
                                  </div>
                                </button>
                              );
                            }
                          )}
                        </div>
                      )}
                    </div>
                  </GlassCard>

                  {/* Plain-Language Clinical Monograph Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <GlassCard className="p-4 sm:p-5 space-y-2">
                      <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-violet-800 flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-violet-600" />
                        <span>
                          {language === 'bn'
                            ? 'কী কাজে ব্যবহৃত হয় (Indications)'
                            : 'Clinical Indications'}
                        </span>
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        {language === 'bn'
                          ? selectedMedicine.indicationBn
                          : selectedMedicine.indicationEn}
                      </p>
                    </GlassCard>

                    <GlassCard className="p-4 sm:p-5 space-y-2">
                      <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-violet-800 flex items-center gap-2">
                        <Clock className="h-4 w-4 text-violet-600" />
                        <span>
                          {language === 'bn'
                            ? 'সেবনবিধি (Standard Dosage)'
                            : 'Dosage & Administration'}
                        </span>
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed dosage-num">
                        {language === 'bn'
                          ? selectedMedicine.dosageGuideBn
                          : selectedMedicine.dosageGuideEn}
                      </p>
                    </GlassCard>

                    <GlassCard className="p-4 sm:p-5 space-y-2">
                      <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-rose-700 flex items-center gap-2">
                        <ShieldAlert className="h-4 w-4 text-rose-600" />
                        <span>
                          {language === 'bn'
                            ? 'সতর্কতা ও নিষেধাজ্ঞা (Contraindications)'
                            : 'Contraindications & Warnings'}
                        </span>
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        {language === 'bn'
                          ? selectedMedicine.contraindicationsBn
                          : selectedMedicine.contraindicationsEn}
                      </p>
                    </GlassCard>

                    <GlassCard className="p-4 sm:p-5 space-y-2">
                      <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-800 flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                        <span>
                          {language === 'bn'
                            ? 'পার্শ্বপ্রতিক্রিয়া (Side Effects)'
                            : 'Possible Side Effects'}
                        </span>
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        {language === 'bn'
                          ? selectedMedicine.sideEffectsBn
                          : selectedMedicine.sideEffectsEn}
                      </p>
                    </GlassCard>
                  </div>

                  {/* Off-Label Reassurance Notes (if applicable) */}
                  {selectedMedicine.offLabelUses.length > 0 && (
                    <GlassCard className="p-4 sm:p-5 bg-violet-50/75 border-violet-200/80 space-y-2">
                      <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-violet-900">
                        <Sparkles className="h-4 w-4 text-violet-600" />
                        <span>
                          {language === 'bn'
                            ? 'ক্লিনিক্যাল অফ-লেবেল ব্যবহার (Why Doctors Also Prescribe This)'
                            : 'Verified Clinical Off-Label & Secondary Uses'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        {language === 'bn'
                          ? 'প্যাকেটের গায়ে লেখা প্রধান কাজের বাইরেও বিশেষজ্ঞ ডাক্তারগণ নিচের সমস্যাগুলোতে নিরাপদে এই ওষুধটি দিয়ে থাকেন:'
                          : 'In addition to its primary package label, physicians routinely prescribe this medicine for:'}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {selectedMedicine.offLabelUses.map((use) => (
                          <GlassBadge key={use} tone="violet">
                            {use}
                          </GlassBadge>
                        ))}
                      </div>
                    </GlassCard>
                  )}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
