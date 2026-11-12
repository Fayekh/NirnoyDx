'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Building2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Stethoscope,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type {
  ClinicDirectoryItem,
  DoctorBangladeshCitySlug,
  SpecialistDoctorItem,
  SpecialtyKey,
} from '@/types/clinical-case-sheet';
import {
  DOCTOR_BANGLADESH_CITIES,
  SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG,
  getCityHubMetadata,
  normalizeDoctorBangladeshCitySlug,
} from '@/lib/doctor-bangladesh-engine';
import { formatDistanceLabel } from '@/lib/pharmacy-radar-engine';
import { cn } from '@/lib/utils';

export interface DoctorBangladeshSectionProps {
  recommendedSpecialtyKey: SpecialtyKey;
  recommendedSpecialtyTitleEn: string;
  recommendedSpecialtyTitleBn: string;
  activeCitySlug: DoctorBangladeshCitySlug;
  onChangeCitySlug: (slug: DoctorBangladeshCitySlug) => void;
  language: 'bn' | 'en';
}

const POPULAR_SPECIALTY_PILLS: SpecialtyKey[] = [
  'INTERNAL_MEDICINE',
  'CARDIOLOGY',
  'GASTROENTEROLOGY',
  'HEPATOBILIARY_SURGERY',
  'GYNECOLOGY',
  'PEDIATRICS',
  'ORTHOPEDICS',
  'ENT',
  'NEUROMEDICINE',
  'NEPHROLOGY',
  'PULMONOLOGY',
  'ENDOCRINOLOGY',
  'DERMATOLOGY',
  'UROLOGY',
  'GENERAL_SURGERY',
  'OPHTHALMOLOGY',
  'ONCOLOGY',
  'PSYCHIATRY',
];

export function DoctorBangladeshSection({
  recommendedSpecialtyKey,
  recommendedSpecialtyTitleEn,
  recommendedSpecialtyTitleBn,
  activeCitySlug,
  onChangeCitySlug,
  language,
}: DoctorBangladeshSectionProps) {
  const [customSpecialtyKey, setCustomSpecialtyKey] =
    useState<SpecialtyKey | null>(null);
  const selectedSpecialtyKey = customSpecialtyKey ?? recommendedSpecialtyKey;
  const setSelectedSpecialtyKey = (key: SpecialtyKey) =>
    setCustomSpecialtyKey(key);
  const [activeSubTab, setActiveSubTab] = useState<'doctors' | 'clinics'>(
    'doctors'
  );
  const [sortBy, setSortBy] = useState<'rating' | 'nearest'>('rating');

  // Patient GPS Coordinates
  const [patientCoords, setPatientCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [isLocatingGps, setIsLocatingGps] = useState(false);

  // Doctors state
  const [doctors, setDoctors] = useState<SpecialistDoctorItem[]>([]);
  const [isLoadingDoctors, setIsLoadingDoctors] = useState(false);
  const [expandedChambersDoctorId, setExpandedChambersDoctorId] = useState<
    string | null
  >(null);

  // Clinics state
  const [clinics, setClinics] = useState<ClinicDirectoryItem[]>([]);
  const [isLoadingClinics, setIsLoadingClinics] = useState(false);

  // Selected Clinic Deep-Dive Modal State
  const [selectedClinic, setSelectedClinic] =
    useState<ClinicDirectoryItem | null>(null);
  const [isLoadingClinicDetail, setIsLoadingClinicDetail] = useState(false);
  const [rosterSearchQuery, setRosterSearchQuery] = useState('');

  const activeCityMeta = useMemo(
    () => getCityHubMetadata(activeCitySlug),
    [activeCitySlug]
  );

  const specialtyFilterKeys = useMemo(() => {
    const keys = new Set<SpecialtyKey>([
      recommendedSpecialtyKey,
      ...POPULAR_SPECIALTY_PILLS,
    ]);
    return Array.from(keys);
  }, [recommendedSpecialtyKey]);

  const handleRequestGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setPatientCoords({
        lat: activeCityMeta.centerLat,
        lng: activeCityMeta.centerLng,
      });
      setSortBy('nearest');
      return;
    }

    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPatientCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setSortBy('nearest');
        setIsLocatingGps(false);
      },
      () => {
        setPatientCoords({
          lat: activeCityMeta.centerLat,
          lng: activeCityMeta.centerLng,
        });
        setSortBy('nearest');
        setIsLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 4500 }
    );
  }, [activeCityMeta]);

  const fetchDoctors = useCallback(
    async (
      specKey: SpecialtyKey,
      citySlug: DoctorBangladeshCitySlug,
      coords: { lat: number; lng: number } | null,
      forceRefresh = false
    ) => {
      setIsLoadingDoctors(true);
      try {
        const params = new URLSearchParams({
          mode: 'doctors',
          specialtyKey: specKey,
          citySlug,
          forceRefresh: forceRefresh ? 'true' : 'false',
        });
        if (coords) {
          params.set('lat', String(coords.lat));
          params.set('lng', String(coords.lng));
        }

        const res = await fetch(`/api/doctor-bangladesh?${params.toString()}`);
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.doctors)) {
          setDoctors(data.doctors);
        }
      } catch {
        // Keep current doctors on network error
      } finally {
        setIsLoadingDoctors(false);
      }
    },
    []
  );

  const fetchClinics = useCallback(
    async (
      citySlug: DoctorBangladeshCitySlug,
      coords: { lat: number; lng: number } | null,
      forceRefresh = false
    ) => {
      setIsLoadingClinics(true);
      try {
        const params = new URLSearchParams({
          mode: 'clinics',
          citySlug,
          forceRefresh: forceRefresh ? 'true' : 'false',
        });
        if (coords) {
          params.set('lat', String(coords.lat));
          params.set('lng', String(coords.lng));
        }

        const res = await fetch(`/api/doctor-bangladesh?${params.toString()}`);
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.clinics)) {
          setClinics(data.clinics);
        }
      } catch {
        // Keep current clinics
      } finally {
        setIsLoadingClinics(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchDoctors(
        selectedSpecialtyKey,
        activeCitySlug,
        patientCoords,
        false
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedSpecialtyKey, activeCitySlug, patientCoords, fetchDoctors]);

  useEffect(() => {
    if (activeSubTab !== 'clinics') return;
    const timer = window.setTimeout(() => {
      void fetchClinics(activeCitySlug, patientCoords, false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeSubTab, activeCitySlug, patientCoords, fetchClinics]);

  const handleOpenClinicRosterModal = async (clinic: ClinicDirectoryItem) => {
    setSelectedClinic(clinic);
    setRosterSearchQuery('');

    if (clinic.doctors_roster && clinic.doctors_roster.length > 0) {
      return;
    }

    setIsLoadingClinicDetail(true);
    try {
      const params = new URLSearchParams({
        mode: 'clinics',
        citySlug: String(clinic.city_slug || activeCitySlug),
        clinicUrl: clinic.clinic_url,
      });
      if (patientCoords) {
        params.set('lat', String(patientCoords.lat));
        params.set('lng', String(patientCoords.lng));
      }
      const res = await fetch(`/api/doctor-bangladesh?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.clinic) {
        setSelectedClinic(data.clinic);
        setClinics((prev) =>
          prev.map((c) =>
            c.clinic_url === clinic.clinic_url
              ? { ...c, ...data.clinic }
              : c
          )
        );
      }
    } catch {
      // Ignore error
    } finally {
      setIsLoadingClinicDetail(false);
    }
  };

  const sortedDoctors = useMemo(() => {
    const list = [...doctors];
    if (sortBy === 'nearest') {
      return list.sort(
        (a, b) =>
          (a.distance_meters ?? 999999) - (b.distance_meters ?? 999999)
      );
    }
    // Sort by rating / review count / senior professor designation
    return list.sort((a, b) => {
      const scoreA =
        (a.rating ?? 4.5) * 20 +
        Math.min(50, (a.review_count ?? 0) * 0.25) +
        ((a.doctor_name || a.nameEn).toLowerCase().includes('prof') ? 15 : 0);
      const scoreB =
        (b.rating ?? 4.5) * 20 +
        Math.min(50, (b.review_count ?? 0) * 0.25) +
        ((b.doctor_name || b.nameEn).toLowerCase().includes('prof') ? 15 : 0);
      return scoreB - scoreA;
    });
  }, [doctors, sortBy]);

  const filteredClinicRoster = useMemo(() => {
    const roster = selectedClinic?.doctors_roster || [];
    const q = rosterSearchQuery.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter(
      (doc) =>
        doc.doctor_name.toLowerCase().includes(q) ||
        (doc.specialty_summary || '').toLowerCase().includes(q) ||
        doc.qualifications.toLowerCase().includes(q) ||
        (doc.designation || '').toLowerCase().includes(q)
    );
  }, [selectedClinic, rosterSearchQuery]);

  const activeSpecMeta =
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG[selectedSpecialtyKey] ||
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG.INTERNAL_MEDICINE;

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E4EAE6] space-y-4">
      {/* Top Header: Title + Refresh Button */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#133829] flex items-center gap-1.5">
            <Stethoscope className="w-3.5 h-3.5" />
            <span>
              {language === 'bn'
                ? 'বিশেষজ্ঞ ডাক্তার ও নিকটস্থ ডায়াগনস্টিক সেন্টার'
                : 'Recommended Specialists & Nearby Diagnostic Centers'}
            </span>
          </p>
          <h2 className="text-[19px] sm:text-[21px] font-bold text-[#111815] mt-0.5">
            {selectedSpecialtyKey === recommendedSpecialtyKey
              ? language === 'bn'
                ? recommendedSpecialtyTitleBn
                : recommendedSpecialtyTitleEn
              : language === 'bn'
                ? activeSpecMeta.titleBn
                : activeSpecMeta.titleEn}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (activeSubTab === 'doctors') {
                void fetchDoctors(
                  selectedSpecialtyKey,
                  activeCitySlug,
                  patientCoords,
                  true
                );
              } else {
                void fetchClinics(activeCitySlug, patientCoords, true);
              }
            }}
            disabled={isLoadingDoctors || isLoadingClinics}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EAF0EC] hover:bg-[#133829] text-[#133829] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw
              className={cn(
                'w-3 h-3',
                (isLoadingDoctors || isLoadingClinics) && 'animate-spin'
              )}
            />
            <span>
              {language === 'bn' ? 'তালিকা রিফ্রেশ করুন' : 'Refresh Directory'}
            </span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs: Recommended Specialist Doctors vs Nearby Clinics & Hospitals */}
      <div className="bg-[#F4F6F4] p-1 rounded-2xl border border-[#E4EAE6] grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => setActiveSubTab('doctors')}
          className={cn(
            'py-2 px-3 rounded-xl text-[12px] sm:text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer',
            activeSubTab === 'doctors'
              ? 'bg-[#133829] text-white shadow-2xs'
              : 'text-[#53645C] hover:text-[#111815]'
          )}
        >
          <Stethoscope className="w-3.5 h-3.5" />
          <span>
            {language === 'bn'
              ? 'বিশেষজ্ঞ ডাক্তার তালিকা'
              : 'Recommended Doctors'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('clinics')}
          className={cn(
            'py-2 px-3 rounded-xl text-[12px] sm:text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer',
            activeSubTab === 'clinics'
              ? 'bg-[#133829] text-white shadow-2xs'
              : 'text-[#53645C] hover:text-[#111815]'
          )}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>
            {language === 'bn'
              ? 'নিকটস্থ ক্লিনিক ও হাসপাতাল'
              : 'Nearby Clinics & Diagnostic Centers'}
          </span>
        </button>
      </div>

      {/* Division & District Medical Hub Selector Bar (8 Divisions + 5 District Hubs) */}
      <div className="bg-[#F4F6F4] rounded-2xl p-3 border border-[#E4EAE6] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#53645C]">
            <MapPin className="w-3.5 h-3.5 text-[#133829]" />
            <span>
              {language === 'bn'
                ? 'চেম্বার ও হাসপাতালের বিভাগ / শহর নির্বাচন করুন:'
                : 'Select Division or Medical Hub (switch anytime to travel for treatment):'}
            </span>
          </div>
          <span className="text-[11px] font-bold text-[#133829]">
            {language === 'bn'
              ? activeCityMeta.labelBn
              : activeCityMeta.labelEn}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {DOCTOR_BANGLADESH_CITIES.map((cityItem) => {
            const isSelected = activeCitySlug === cityItem.slug;
            return (
              <button
                key={cityItem.slug}
                type="button"
                onClick={() =>
                  onChangeCitySlug(
                    normalizeDoctorBangladeshCitySlug(cityItem.slug)
                  )
                }
                className={cn(
                  'px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer border',
                  isSelected
                    ? 'bg-[#133829] text-white border-[#133829]'
                    : 'bg-white text-[#53645C] border-[#E4EAE6] hover:border-[#133829]/40'
                )}
              >
                {language === 'bn' ? cityItem.labelBn : cityItem.labelEn}
              </button>
            );
          })}
        </div>
      </div>

      {activeSubTab === 'doctors' ? (
        <div className="space-y-4">
          {/* Specialty Chip Selector + Sort Toggle Bar */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {specialtyFilterKeys.map((specKey) => {
                const meta = SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG[specKey];
                if (!meta) return null;
                const active = selectedSpecialtyKey === specKey;
                const isRecommended = specKey === recommendedSpecialtyKey;
                return (
                  <button
                    key={specKey}
                    type="button"
                    onClick={() => setSelectedSpecialtyKey(specKey)}
                    className={cn(
                      'px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition-all cursor-pointer shrink-0',
                      active
                        ? 'bg-[#133829] text-white border-[#133829]'
                        : 'bg-[#F4F6F4] text-[#53645C] border-[#E4EAE6] hover:border-[#133829]/40'
                    )}
                  >
                    {isRecommended ? '★ ' : ''}
                    {language === 'bn' ? meta.titleBn : meta.titleEn}
                  </button>
                );
              })}
            </div>

            {/* Sort Toggle: Top Rated / Senior Specialists vs Nearest Chamber to Me (GPS) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="inline-flex items-center gap-1.5 bg-[#F4F6F4] p-1 rounded-full border border-[#E4EAE6]">
                <button
                  type="button"
                  onClick={() => setSortBy('rating')}
                  className={cn(
                    'px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1',
                    sortBy === 'rating'
                      ? 'bg-[#133829] text-white'
                      : 'text-[#53645C] hover:text-[#111815]'
                  )}
                >
                  <Award className="w-3 h-3" />
                  <span>
                    {language === 'bn'
                      ? 'শীর্ষ অভিজ্ঞ ও রেটিংপ্রাপ্ত'
                      : 'Top Rated / Senior Specialists'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!patientCoords) {
                      handleRequestGps();
                    } else {
                      setSortBy('nearest');
                    }
                  }}
                  className={cn(
                    'px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1',
                    sortBy === 'nearest'
                      ? 'bg-[#133829] text-white'
                      : 'text-[#53645C] hover:text-[#111815]'
                  )}
                >
                  <Navigation
                    className={cn('w-3 h-3', isLocatingGps && 'animate-spin')}
                  />
                  <span>
                    {language === 'bn'
                      ? 'আমার সবচেয়ে কাছে (GPS)'
                      : 'Nearest Chamber to Me (GPS)'}
                  </span>
                </button>
              </div>

              <a
                href={`https://www.doctorbangladesh.com/${activeSpecMeta.slug}-${activeCityMeta.urlSlugsToTry[0]}/`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#133829] hover:underline"
              >
                <span>
                  {language === 'bn'
                    ? 'DoctorBangladesh-এ সম্পূর্ণ তালিকা'
                    : 'Full list on DoctorBangladesh'}
                </span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Doctors List */}
          {isLoadingDoctors && sortedDoctors.length === 0 ? (
            <div className="rounded-2xl bg-[#F4F6F4] p-5 border border-[#E4EAE6] flex items-center gap-3 text-[13px] font-medium text-[#53645C]">
              <RefreshCw className="w-4 h-4 text-[#133829] animate-spin shrink-0" />
              <span>
                {language === 'bn'
                  ? `${activeCityMeta.labelBn}-এর বিশেষজ্ঞ ডাক্তার ও চেম্বার সিরিয়াল নম্বর লোড হচ্ছে...`
                  : `Fetching verified specialists & chamber serial numbers in ${activeCityMeta.labelEn} from DoctorBangladesh...`}
              </span>
            </div>
          ) : (
            <div className="space-y-3">
              {sortedDoctors.map((doc) => {
                const allChambers =
                  doc.chambers && doc.chambers.length > 0
                    ? doc.chambers
                    : [
                        {
                          chamberName:
                            doc.chamber_name || doc.chamberNameAndAddressEn,
                          address: doc.chamber_address || doc.city,
                          visitingHours:
                            doc.visiting_hours || doc.visitingHoursEn,
                          appointmentPhone:
                            doc.appointment_phone || doc.serialPhone,
                          distanceMeters: doc.distance_meters,
                        },
                      ];
                const primaryChamber = allChambers[0];
                const extraChambers = allChambers.slice(1);
                const isChambersExpanded = expandedChambersDoctorId === doc.id;
                const callPhone = (
                  primaryChamber?.appointmentPhone ||
                  doc.appointment_phone ||
                  doc.serialPhone ||
                  ''
                ).replace(/[^0-9+]/g, '');

                return (
                  <div
                    key={doc.id}
                    className="rounded-2xl bg-[#F4F6F4] p-4 border border-[#E4EAE6] space-y-3"
                  >
                    {/* Top Row: Doctor Name, BMDC Badge, Qualifications, Experience, Rating, Distance */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[16px] font-bold text-[#111815]">
                            {language === 'bn' ? doc.nameBn : doc.nameEn}
                          </h3>
                          {doc.bmdc_reg_no && (
                            <span className="px-2 py-0.5 rounded-full bg-white border border-[#E4EAE6] text-[#133829] text-[10px] font-bold tabular-nums">
                              BMDC: {doc.bmdc_reg_no}
                            </span>
                          )}
                          {doc.experience_years && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#DFF5E8] text-[#157F4B] text-[10px] font-bold">
                              {doc.experience_years}
                            </span>
                          )}
                        </div>

                        <p className="text-[12px] font-semibold text-[#133829]">
                          {doc.qualifications}
                        </p>

                        <p className="text-[12px] text-[#53645C]">
                          {language === 'bn'
                            ? doc.designationAndHospitalBn
                            : doc.designationAndHospitalEn}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <div className="flex items-center gap-1.5">
                          {typeof doc.rating === 'number' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FBF0D1] text-[#8A4D0B] text-[11px] font-bold tabular-nums">
                              <Star className="w-3 h-3 fill-[#B46914] text-[#B46914]" />
                              <span>{doc.rating.toFixed(1)}</span>
                              {typeof doc.review_count === 'number' && (
                                <span className="opacity-80">
                                  ({doc.review_count})
                                </span>
                              )}
                            </span>
                          )}
                          <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E4EAE6] text-[#133829] text-[11px] font-bold">
                            {doc.city}
                          </span>
                        </div>

                        {typeof doc.distance_meters === 'number' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#157F4B] tabular-nums">
                            <MapPin className="w-3 h-3" />
                            <span>
                              {formatDistanceLabel(
                                doc.distance_meters,
                                language
                              )}{' '}
                              {language === 'bn' ? 'দূরে' : 'away'}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Primary Chamber & Visiting Hours Box */}
                    {primaryChamber && (
                      <div className="bg-white rounded-xl p-3 border border-[#E4EAE6] space-y-1.5 text-[12px]">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="font-bold text-[#111815] flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-[#133829] shrink-0" />
                            <span>{primaryChamber.chamberName}</span>
                          </div>
                          {typeof primaryChamber.distanceMeters === 'number' && (
                            <span className="text-[11px] font-semibold text-[#53645C] tabular-nums">
                              {formatDistanceLabel(
                                primaryChamber.distanceMeters,
                                language
                              )}
                            </span>
                          )}
                        </div>

                        {primaryChamber.address && (
                          <p className="text-[#53645C] flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#64706A] shrink-0 mt-0.5" />
                            <span>
                              <strong className="text-[#111815]">
                                {language === 'bn' ? 'ঠিকানা: ' : 'Address: '}
                              </strong>
                              {primaryChamber.address}
                            </span>
                          </p>
                        )}

                        <p className="text-[#53645C] flex items-start gap-1.5 tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-[#133829] shrink-0 mt-0.5" />
                          <span>
                            <strong className="text-[#111815]">
                              {language === 'bn'
                                ? 'রোগী দেখার সময়: '
                                : 'Visiting Hours: '}
                            </strong>
                            {primaryChamber.visitingHours}
                          </span>
                        </p>
                      </div>
                    )}

                    {/* Multiple Chambers Accordion (if doctor sits in >1 chamber) */}
                    {extraChambers.length > 0 && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedChambersDoctorId(
                              isChambersExpanded ? null : doc.id
                            )
                          }
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#133829] hover:underline cursor-pointer"
                        >
                          {isChambersExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {language === 'bn'
                              ? `আরও ${extraChambers.length}টি চেম্বার দেখুন`
                              : `View all ${allChambers.length} chambers`}
                          </span>
                        </button>

                        {isChambersExpanded && (
                          <div className="space-y-2 pt-1">
                            {extraChambers.map((ch, cIdx) => {
                              const chPhone = (
                                ch.appointmentPhone || ''
                              ).replace(/[^0-9+]/g, '');
                              return (
                                <div
                                  key={cIdx}
                                  className="bg-white rounded-xl p-3 border border-[#E4EAE6] space-y-1.5 text-[12px]"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold text-[#111815]">
                                      {ch.chamberName}
                                    </span>
                                    {chPhone && (
                                      <a
                                        href={`tel:${chPhone}`}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EAF0EC] text-[#133829] text-[11px] font-bold tabular-nums"
                                      >
                                        <Phone className="w-3 h-3" />
                                        <span>{ch.appointmentPhone}</span>
                                      </a>
                                    )}
                                  </div>
                                  <p className="text-[#53645C]">{ch.address}</p>
                                  <p className="text-[#53645C] tabular-nums">
                                    <strong className="text-[#111815]">
                                      {language === 'bn'
                                        ? 'সময়: '
                                        : 'Visiting Hours: '}
                                    </strong>
                                    {ch.visitingHours}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action Row: 1-Tap Call Chamber for Serial + Verified on DoctorBangladesh Link */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {callPhone ? (
                        <a
                          href={`tel:${callPhone}`}
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[12px] font-semibold transition-colors cursor-pointer tabular-nums"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>
                            {language === 'bn'
                              ? `সিরিয়ালের জন্য কল করুন: ${primaryChamber?.appointmentPhone || doc.serialPhone}`
                              : `Call Chamber for Serial: ${primaryChamber?.appointmentPhone || doc.serialPhone}`}
                          </span>
                        </a>
                      ) : (
                        <span className="text-[11px] text-[#64706A]">
                          {language === 'bn'
                            ? 'চেম্বার কাউন্টারে সরাসরি যোগাযোগ করুন'
                            : 'Contact chamber counter directly for serial'}
                        </span>
                      )}

                      {(doc.profile_url || doc.source_url) && (
                        <a
                          href={doc.profile_url || doc.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-[#E4EAE6] text-[#133829] hover:bg-[#EAF0EC] text-[11px] font-semibold transition-colors"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-[#157F4B]" />
                          <span>
                            {language === 'bn'
                              ? 'DoctorBangladesh প্রোফাইল ↗'
                              : 'Verified on DoctorBangladesh ↗'}
                          </span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ====================================================================
           SUB-TAB 2: NEARBY CLINICS & DIAGNOSTIC CENTERS (`mode=clinics`)
           ==================================================================== */
        <div className="space-y-4">
          {/* GPS Proximity Bar */}
          <div className="bg-[#F4F6F4] rounded-2xl p-3.5 border border-[#E4EAE6] flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-[12px] text-[#53645C]">
              <Compass className="w-4 h-4 text-[#133829] shrink-0" />
              <span>
                {language === 'bn'
                  ? `${activeCityMeta.labelBn}-এর অনুমোদিত হাসপাতাল ও ডায়াগনস্টিক সেন্টার দূরত্ব অনুযায়ী সাজানো`
                  : `Hospitals & diagnostic centers in ${activeCityMeta.labelEn} sorted by proximity`}
              </span>
            </div>

            <button
              type="button"
              onClick={handleRequestGps}
              disabled={isLocatingGps}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#133829] text-white text-[11px] font-semibold hover:bg-[#0e2a1f] transition-colors cursor-pointer"
            >
              <Navigation
                className={cn('w-3 h-3', isLocatingGps && 'animate-spin')}
              />
              <span>
                {patientCoords
                  ? language === 'bn'
                    ? 'জিপিএস সক্রিয়'
                    : 'GPS Locked · Nearest First'
                  : language === 'bn'
                    ? 'আমার জিপিএস লোকেশন নিন'
                    : 'Use My Live GPS'}
              </span>
            </button>
          </div>

          {isLoadingClinics && clinics.length === 0 ? (
            <div className="rounded-2xl bg-[#F4F6F4] p-5 border border-[#E4EAE6] flex items-center gap-3 text-[13px] font-medium text-[#53645C]">
              <RefreshCw className="w-4 h-4 text-[#133829] animate-spin shrink-0" />
              <span>
                {language === 'bn'
                  ? `${activeCityMeta.labelBn}-এর হাসপাতাল ও ডায়াগনস্টিক সেন্টার তালিকা লোড হচ্ছে...`
                  : `Loading hospitals & diagnostic centers in ${activeCityMeta.labelEn}...`}
              </span>
            </div>
          ) : clinics.length === 0 ? (
            <div className="rounded-2xl bg-[#F4F6F4] p-5 border border-[#E4EAE6] text-center text-[13px] text-[#53645C]">
              {language === 'bn'
                ? 'এই শহরের ক্লিনিক তালিকা লোড করা যায়নি।'
                : 'No diagnostic centers found for this city.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {clinics.map((clinic) => {
                const cleanPhone = (clinic.contact_phone || '').replace(
                  /[^0-9+]/g,
                  ''
                );
                return (
                  <div
                    key={clinic.clinic_url || clinic.id}
                    className="rounded-2xl bg-[#F4F6F4] p-4 border border-[#E4EAE6] flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[15px] font-bold text-[#111815] leading-snug">
                          {clinic.name}
                        </h3>
                        {typeof clinic.distance_meters === 'number' && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#DFF5E8] text-[#157F4B] text-[11px] font-bold shrink-0 tabular-nums">
                            {formatDistanceLabel(
                              clinic.distance_meters,
                              language
                            )}{' '}
                            {language === 'bn' ? 'দূরে' : 'away'}
                          </span>
                        )}
                      </div>

                      <p className="text-[12px] text-[#53645C] flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#133829] shrink-0 mt-0.5" />
                        <span>{clinic.address}</span>
                      </p>

                      {clinic.contact_phone && (
                        <p className="text-[12px] text-[#133829] font-semibold tabular-nums flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 shrink-0" />
                          <span>{clinic.contact_phone}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E4EAE6]">
                      <button
                        type="button"
                        onClick={() => void handleOpenClinicRosterModal(clinic)}
                        className="flex-1 px-3 py-2 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[11px] font-semibold transition-colors cursor-pointer text-center"
                      >
                        {language === 'bn'
                          ? 'ডাক্তার তালিকা ও সিরিয়াল নম্বর দেখুন'
                          : 'View Clinic Doctors & Contact'}
                      </button>

                      {cleanPhone && (
                        <a
                          href={`tel:${cleanPhone}`}
                          className="p-2 rounded-xl bg-white border border-[#E4EAE6] text-[#133829] hover:bg-[#EAF0EC] transition-colors"
                          title="Call Clinic Hotline"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          SINGLE CLINIC DEEP-DIVE MODAL (`clinicUrl` Doctors Roster & Contact)
         ==================================================================== */}
      <AnimatePresence>
        {selectedClinic && (
          <motion.div
            key="clinic-roster-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] bg-black/50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
            onClick={() => setSelectedClinic(null)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl bg-white rounded-3xl border border-[#E4EAE6] shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
            >
              {/* Modal Header */}
              <div className="p-4 sm:p-5 bg-[#F4F6F4] border-b border-[#E4EAE6] flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#133829] text-white text-[10px] font-bold uppercase tracking-wider">
                      {selectedClinic.city_label_en || activeCityMeta.labelEn}
                    </span>
                    {typeof selectedClinic.distance_meters === 'number' && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#DFF5E8] text-[#157F4B] text-[11px] font-bold tabular-nums">
                        {formatDistanceLabel(
                          selectedClinic.distance_meters,
                          language
                        )}{' '}
                        {language === 'bn' ? 'দূরে' : 'away'}
                      </span>
                    )}
                  </div>
                  <h3 className="text-[18px] sm:text-[20px] font-bold text-[#111815]">
                    {selectedClinic.name}
                  </h3>
                  <p className="text-[12px] text-[#53645C] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#133829] shrink-0" />
                    <span>{selectedClinic.address}</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedClinic(null)}
                  className="p-2 rounded-full bg-white border border-[#E4EAE6] text-[#53645C] hover:text-[#111815] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Clinic Contact & Search Bar */}
              <div className="p-4 border-b border-[#E4EAE6] bg-white flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {selectedClinic.contact_phone && (
                    <a
                      href={`tel:${selectedClinic.contact_phone.replace(/[^0-9+]/g, '')}`}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#133829] text-white text-[12px] font-semibold hover:bg-[#0e2a1f] transition-colors tabular-nums"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>
                        {language === 'bn'
                          ? `হটলাইন ও সিরিয়াল: ${selectedClinic.contact_phone}`
                          : `Call Clinic Serial Hotline: ${selectedClinic.contact_phone}`}
                      </span>
                    </a>
                  )}

                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${selectedClinic.name} ${selectedClinic.address}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold hover:bg-[#dce6e0] transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>
                      {language === 'bn' ? 'ম্যাপে দেখুন' : 'Open in Maps'}
                    </span>
                  </a>

                  {selectedClinic.clinic_url && (
                    <a
                      href={selectedClinic.clinic_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-[#E4EAE6] text-[#53645C] hover:text-[#111815] text-[11px] font-semibold"
                    >
                      <span>DoctorBangladesh ↗</span>
                    </a>
                  )}
                </div>

                <div className="flex items-center gap-2 bg-[#F4F6F4] rounded-xl px-3 py-1.5 border border-[#E4EAE6] flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-[#64706A]" />
                  <input
                    type="text"
                    value={rosterSearchQuery}
                    onChange={(e) => setRosterSearchQuery(e.target.value)}
                    placeholder={
                      language === 'bn'
                        ? 'এই ক্লিনিকের ডাক্তার বা বিভাগ খুঁজুন...'
                        : 'Filter doctors by name or specialty...'
                    }
                    className="w-full bg-transparent text-[12px] text-[#111815] focus:outline-none"
                  />
                </div>
              </div>

              {/* Clinic Doctors Roster */}
              <div className="p-4 sm:p-5 overflow-y-auto space-y-3 flex-1">
                {isLoadingClinicDetail ? (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-[#53645C] text-[13px]">
                    <RefreshCw className="w-5 h-5 text-[#133829] animate-spin" />
                    <span>
                      {language === 'bn'
                        ? `${selectedClinic.name}-এর বিশেষজ্ঞ ডাক্তারদের তালিকা লোড হচ্ছে...`
                        : `Fetching full specialist roster for ${selectedClinic.name}...`}
                    </span>
                  </div>
                ) : filteredClinicRoster.length === 0 ? (
                  <div className="py-8 text-center text-[13px] text-[#53645C]">
                    {language === 'bn'
                      ? 'কোনো ডাক্তার পাওয়া যায়নি।'
                      : 'No matching doctors found in this clinic roster.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filteredClinicRoster.map((doc, idx) => (
                      <div
                        key={`${doc.doctor_name}-${idx}`}
                        className="rounded-2xl bg-[#F4F6F4] p-3.5 border border-[#E4EAE6] space-y-1.5 flex flex-col justify-between"
                      >
                        <div className="space-y-1">
                          <h4 className="text-[14px] font-bold text-[#111815]">
                            {doc.doctor_name}
                          </h4>
                          <p className="text-[11px] font-semibold text-[#133829]">
                            {doc.qualifications}
                          </p>
                          {doc.specialty_summary && (
                            <span className="inline-block px-2 py-0.5 rounded-full bg-white border border-[#E4EAE6] text-[#133829] text-[10px] font-semibold">
                              {doc.specialty_summary}
                            </span>
                          )}
                          {(doc.designation || doc.institute) && (
                            <p className="text-[11px] text-[#53645C]">
                              {[doc.designation, doc.institute]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </div>

                        {doc.profile_url && (
                          <div className="pt-2 flex items-center justify-between border-t border-[#E4EAE6]">
                            <a
                              href={doc.profile_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-semibold text-[#133829] hover:underline inline-flex items-center gap-1"
                            >
                              <span>
                                {language === 'bn'
                                  ? 'চেম্বার সময় ও প্রোফাইল ↗'
                                  : 'Visiting Hours & Profile ↗'}
                              </span>
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
