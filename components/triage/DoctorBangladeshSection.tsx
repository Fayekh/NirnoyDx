'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Building2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Stethoscope,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { FloatingModalCloseButton } from '@/components/ui/FloatingModalCloseButton';
import type {
  ClinicDirectoryItem,
  DoctorBangladeshCitySlug,
  SpecialistDoctorItem,
  SpecialtyKey,
} from '@/types/clinical-case-sheet';
import {
  SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG,
  detectLiveUserDivisionAndCoords,
  getCityHubMetadata,
} from '@/lib/doctor-bangladesh-engine';
import { DivisionSelector } from '@/components/ui/DivisionSelector';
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

type SimplifiedViewMode = 'top_doctors' | 'nearby_doctors' | 'nearby_clinics';

export function DoctorBangladeshSection({
  recommendedSpecialtyKey,
  recommendedSpecialtyTitleEn,
  recommendedSpecialtyTitleBn,
  activeCitySlug,
  onChangeCitySlug,
  language,
}: DoctorBangladeshSectionProps) {
  const [viewMode, setViewMode] = useState<SimplifiedViewMode>('top_doctors');

  // Patient GPS Coordinates & Auto-Detected Area Label
  const [patientCoords, setPatientCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [detectedAreaLabel, setDetectedAreaLabel] = useState<string>('');
  const [locationSource, setLocationSource] = useState<
    'gps' | 'ip' | 'default'
  >('default');
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const autoDetectedOnceRef = useRef(false);

  // Doctors state (starts true so subtle skeleton placeholders appear immediately while loading asynchronously)
  const [doctors, setDoctors] = useState<SpecialistDoctorItem[]>([]);
  const [isLoadingDoctors, setIsLoadingDoctors] = useState(true);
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

  const activeSpecMeta =
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG[recommendedSpecialtyKey] ||
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG.INTERNAL_MEDICINE;

  const handleAutoDetectDivisionAndGps = useCallback(
    async (updateCitySlug = true) => {
      setIsLocatingGps(true);
      try {
        const res = await detectLiveUserDivisionAndCoords(
          activeCitySlug,
          false
        );
        if (
          Number.isFinite(res.coords?.lat) &&
          Number.isFinite(res.coords?.lng)
        ) {
          setPatientCoords({ lat: res.coords.lat, lng: res.coords.lng });
        } else {
          setPatientCoords({
            lat: activeCityMeta.centerLat,
            lng: activeCityMeta.centerLng,
          });
        }
        setDetectedAreaLabel(
          (language === 'bn' ? res.areaLabelBn : res.areaLabelEn) ||
            (language === 'bn'
              ? activeCityMeta.labelBn
              : activeCityMeta.labelEn)
        );
        setLocationSource(res.source === 'fallback' ? 'default' : res.source);
        if (updateCitySlug && res.cityMeta.slug !== activeCitySlug) {
          onChangeCitySlug(res.cityMeta.slug);
        }
      } catch {
        setPatientCoords({
          lat: activeCityMeta.centerLat,
          lng: activeCityMeta.centerLng,
        });
        setDetectedAreaLabel(
          language === 'bn' ? activeCityMeta.labelBn : activeCityMeta.labelEn
        );
        setLocationSource('default');
      } finally {
        setIsLocatingGps(false);
      }
    },
    [activeCitySlug, activeCityMeta, language, onChangeCitySlug]
  );

  // Automatically detect user's division & location on mount
  useEffect(() => {
    if (autoDetectedOnceRef.current) return;
    autoDetectedOnceRef.current = true;
    const timer = window.setTimeout(() => {
      void handleAutoDetectDivisionAndGps(true);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [handleAutoDetectDivisionAndGps]);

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
        recommendedSpecialtyKey,
        activeCitySlug,
        patientCoords,
        false
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [recommendedSpecialtyKey, activeCitySlug, patientCoords, fetchDoctors]);

  useEffect(() => {
    if (viewMode !== 'nearby_clinics') return;
    const timer = window.setTimeout(() => {
      void fetchClinics(activeCitySlug, patientCoords, false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [viewMode, activeCitySlug, patientCoords, fetchClinics]);

  const handleSelectTab = (nextMode: SimplifiedViewMode) => {
    setViewMode(nextMode);
    if (nextMode === 'nearby_doctors' || nextMode === 'nearby_clinics') {
      void handleAutoDetectDivisionAndGps(true);
    }
  };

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
    if (viewMode === 'nearby_doctors') {
      return list.sort(
        (a, b) =>
          (a.distance_meters ?? 999999) - (b.distance_meters ?? 999999)
      );
    }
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
  }, [doctors, viewMode]);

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

  const displaySpecialtyTitle =
    language === 'bn'
      ? recommendedSpecialtyTitleBn || activeSpecMeta.titleBn
      : recommendedSpecialtyTitleEn || activeSpecMeta.titleEn;

  return (
    <div
      id="specialist-finder-section"
      className="bg-white rounded-3xl p-4 sm:p-6 border border-[#E4EAE6] space-y-4 scroll-mt-20"
    >
      {/* STEP 1: Clear Callout — Which Specialist to Consult */}
      <div className="rounded-2xl bg-[#EAF0EC] p-4 sm:p-5 border border-[#133829]/15 flex items-center justify-between gap-3.5">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#133829] text-white flex items-center justify-center shrink-0 mt-0.5">
            <Stethoscope className="w-5 h-5" />
          </div>
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#53645C]">
              {language === 'bn'
                ? 'পরামর্শকৃত বিশেষজ্ঞ (Recommended Specialist)'
                : 'Recommended Specialist'}
            </p>
            <h2 className="text-[18px] sm:text-[21px] font-bold text-[#133829] leading-snug break-words">
              {displaySpecialtyTitle}
            </h2>
          </div>
        </div>

        {/* Location Selector (only when Nearby Doctors / Nearby Clinics is selected) + Refresh */}
        <div className="flex items-center gap-2 shrink-0">
          {viewMode !== 'top_doctors' && (
            <DivisionSelector
              value={activeCitySlug}
              onChange={(slug, _division, detectedResult) => {
                onChangeCitySlug(slug);
                const meta = getCityHubMetadata(slug);
                if (detectedResult?.coords) {
                  setPatientCoords(detectedResult.coords);
                  setDetectedAreaLabel(
                    language === 'bn'
                      ? detectedResult.areaLabelBn
                      : detectedResult.areaLabelEn
                  );
                  setLocationSource(
                    detectedResult.source === 'fallback'
                      ? 'default'
                      : detectedResult.source
                  );
                } else {
                  setPatientCoords({ lat: meta.centerLat, lng: meta.centerLng });
                  setDetectedAreaLabel(
                    language === 'bn' ? meta.labelBn : meta.labelEn
                  );
                }
              }}
              language={language}
              includeDistrictHubs
              variant="pill"
            />
          )}

          <button
            type="button"
            onClick={() => {
              if (viewMode === 'nearby_clinics') {
                void fetchClinics(activeCitySlug, patientCoords, true);
              } else {
                void fetchDoctors(
                  recommendedSpecialtyKey,
                  activeCitySlug,
                  patientCoords,
                  true
                );
              }
            }}
            disabled={isLoadingDoctors || isLoadingClinics}
            title={language === 'bn' ? 'তালিকা রিফ্রেশ করুন' : 'Refresh list'}
            className="p-2.5 rounded-2xl bg-white border border-[#E4EAE6] text-[#133829] hover:bg-[#133829] hover:text-white transition-colors cursor-pointer"
          >
            <RefreshCw
              className={cn(
                'w-4 h-4',
                (isLoadingDoctors || isLoadingClinics) && 'animate-spin'
              )}
            />
          </button>
        </div>
      </div>

      {/* STEP 2: Simple 3-Option Segmented Switcher (Top Doctors | Nearby Doctors | Nearby Clinics) */}
      <div className="bg-[#F4F6F4] p-1 rounded-2xl border border-[#E4EAE6] grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => handleSelectTab('top_doctors')}
          className={cn(
            'py-2 sm:py-2.5 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-[13px] font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer text-center leading-tight',
            viewMode === 'top_doctors'
              ? 'bg-[#133829] text-white shadow-2xs'
              : 'text-[#53645C] hover:text-[#111815]'
          )}
        >
          <Award className="w-3.5 h-3.5 shrink-0" />
          <span>{language === 'bn' ? 'শীর্ষ ডাক্তার' : 'Top Doctors'}</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectTab('nearby_doctors')}
          className={cn(
            'py-2 sm:py-2.5 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-[13px] font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer text-center leading-tight',
            viewMode === 'nearby_doctors'
              ? 'bg-[#133829] text-white shadow-2xs'
              : 'text-[#53645C] hover:text-[#111815]'
          )}
        >
          <Navigation
            className={cn(
              'w-3.5 h-3.5 shrink-0',
              isLocatingGps && viewMode === 'nearby_doctors' && 'animate-spin'
            )}
          />
          <span>
            {language === 'bn' ? 'নিকটস্থ ডাক্তার' : 'Nearby Doctors'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectTab('nearby_clinics')}
          className={cn(
            'py-2 sm:py-2.5 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-[13px] font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer text-center leading-tight',
            viewMode === 'nearby_clinics'
              ? 'bg-[#133829] text-white shadow-2xs'
              : 'text-[#53645C] hover:text-[#111815]'
          )}
        >
          <Building2 className="w-3.5 h-3.5 shrink-0" />
          <span>
            {language === 'bn' ? 'নিকটস্থ ক্লিনিক' : 'Nearby Clinics'}
          </span>
        </button>
      </div>

      {/* Live Auto-Detected Location Banner (Only shown for Nearby Doctors & Nearby Clinics) */}
      {viewMode !== 'top_doctors' && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#F4F6F4] border border-[#E4EAE6] text-[11px] text-[#53645C]">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={cn(
                'w-2 h-2 rounded-full shrink-0',
                locationSource === 'gps' || locationSource === 'ip'
                  ? 'bg-[#157F4B]'
                  : 'bg-[#B46914]'
              )}
            />
            <span className="font-semibold text-[#111815] truncate">
              {detectedAreaLabel ||
                (language === 'bn'
                  ? activeCityMeta.labelBn
                  : activeCityMeta.labelEn)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => void handleAutoDetectDivisionAndGps(true)}
            disabled={isLocatingGps}
            className="text-[#133829] font-bold hover:underline cursor-pointer inline-flex items-center gap-1 shrink-0"
          >
            {isLocatingGps ? (
              <RefreshCw className="w-3 h-3 animate-spin" />
            ) : (
              <LocateFixed className="w-3 h-3" />
            )}
            <span>
              {isLocatingGps
                ? language === 'bn'
                  ? 'লোকেশন খোঁজা হচ্ছে...'
                  : 'Detecting location...'
                : language === 'bn'
                  ? 'আমার বর্তমান লোকেশন ব্যবহার করুন'
                  : 'Auto-detect my location'}
            </span>
          </button>
        </div>
      )}

      {/* STEP 3: Content List Based on Selected Option */}
      {viewMode !== 'nearby_clinics' ? (
        <div className="space-y-3">
          {isLoadingDoctors && sortedDoctors.length === 0 ? (
            <div
              className="space-y-3"
              aria-label={
                language === 'bn'
                  ? 'বিশেষজ্ঞ ডাক্তারদের তালিকা লোড হচ্ছে'
                  : 'Loading specialist doctors'
              }
            >
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-[#F4F6F4] p-4 border border-[#E4EAE6] space-y-3 animate-pulse"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-2 flex-1">
                      <div className="h-4 w-44 rounded-full bg-[#DCE4DF]" />
                      <div className="h-3 w-32 rounded-full bg-[#E4ECE7]" />
                      <div className="h-3 w-56 rounded-full bg-[#E8EFEA]" />
                    </div>
                    <div className="h-5 w-12 rounded-full bg-[#E4ECE7] shrink-0" />
                  </div>
                  <div className="rounded-xl bg-white p-3 border border-[#E4EAE6] space-y-2">
                    <div className="h-3.5 w-48 rounded-full bg-[#E4ECE7]" />
                    <div className="h-3 w-64 max-w-full rounded-full bg-[#EDF2EF]" />
                  </div>
                  <div className="h-9 w-44 rounded-xl bg-[#DCE4DF]" />
                </div>
              ))}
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
                    {/* Top Row: Doctor Name, Qualifications, Rating & Distance */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-[15px] sm:text-[16px] font-bold text-[#111815]">
                            {language === 'bn' ? doc.nameBn : doc.nameEn}
                          </h3>
                          {doc.bmdc_reg_no && (
                            <span className="px-2 py-0.5 rounded-full bg-white border border-[#E4EAE6] text-[#133829] text-[10px] font-bold tabular-nums">
                              BMDC: {doc.bmdc_reg_no}
                            </span>
                          )}
                        </div>

                        <p className="text-[12px] font-semibold text-[#133829] break-words">
                          {doc.qualifications}
                        </p>

                        <p className="text-[12px] text-[#53645C] break-words">
                          {language === 'bn'
                            ? doc.designationAndHospitalBn
                            : doc.designationAndHospitalEn}
                        </p>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0">
                        <div className="flex items-center gap-1.5">
                          {typeof doc.rating === 'number' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FBF0D1] text-[#8A4D0B] text-[11px] font-bold tabular-nums">
                              <Star className="w-3 h-3 fill-[#B46914] text-[#B46914]" />
                              <span>{doc.rating.toFixed(1)}</span>
                            </span>
                          )}
                          {viewMode !== 'top_doctors' && (
                            <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E4EAE6] text-[#133829] text-[11px] font-bold">
                              {doc.city}
                            </span>
                          )}
                        </div>

                        {viewMode === 'nearby_doctors' &&
                          typeof doc.distance_meters === 'number' &&
                          Number.isFinite(doc.distance_meters) && (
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
                          {viewMode === 'nearby_doctors' &&
                            typeof primaryChamber.distanceMeters === 'number' &&
                            Number.isFinite(primaryChamber.distanceMeters) && (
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
                            <span>{primaryChamber.address}</span>
                          </p>
                        )}

                        <p className="text-[#53645C] flex items-start gap-1.5 tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-[#133829] shrink-0 mt-0.5" />
                          <span>{primaryChamber.visitingHours}</span>
                        </p>
                      </div>
                    )}

                    {/* Multiple Chambers Accordion */}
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
                              : `View ${extraChambers.length} more chamber${extraChambers.length > 1 ? 's' : ''}`}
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
                                  className="bg-white rounded-xl p-3 border border-[#E4EAE6] space-y-1 text-[12px]"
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
                                    {ch.visitingHours}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action Row: Call Chamber for Serial */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {callPhone ? (
                        <a
                          href={`tel:${callPhone}`}
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[12px] font-semibold transition-colors cursor-pointer tabular-nums w-full sm:w-auto"
                        >
                          <Phone className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {language === 'bn'
                              ? `সিরিয়ালের জন্য কল: ${primaryChamber?.appointmentPhone || doc.serialPhone}`
                              : `Call for Serial: ${primaryChamber?.appointmentPhone || doc.serialPhone}`}
                          </span>
                        </a>
                      ) : (
                        <span className="text-[11px] text-[#64706A]">
                          {language === 'bn'
                            ? 'চেম্বার কাউন্টারে সরাসরি যোগাযোগ করুন'
                            : 'Contact chamber counter directly'}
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
                            {language === 'bn' ? 'প্রোফাইল ↗' : 'Profile ↗'}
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
        /* NEARBY CLINICS & DIAGNOSTIC CENTERS */
        <div className="space-y-3">
          {isLoadingClinics && clinics.length === 0 ? (
            <div
              className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              aria-label={
                language === 'bn'
                  ? 'নিকটস্থ ক্লিনিকের তালিকা লোড হচ্ছে'
                  : 'Loading nearby clinics'
              }
            >
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-[#F4F6F4] p-4 border border-[#E4EAE6] space-y-3 animate-pulse"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="h-4 w-40 rounded-full bg-[#DCE4DF]" />
                    <div className="h-5 w-14 rounded-full bg-[#E4ECE7]" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-3 w-full rounded-full bg-[#E8EFEA]" />
                    <div className="h-3 w-28 rounded-full bg-[#E4ECE7]" />
                  </div>
                  <div className="pt-2 border-t border-[#E4EAE6] flex items-center gap-2">
                    <div className="h-8 flex-1 rounded-xl bg-[#DCE4DF]" />
                    <div className="h-8 w-8 rounded-xl bg-white border border-[#E4EAE6]" />
                  </div>
                </div>
              ))}
            </div>
          ) : clinics.length === 0 ? (
            <div className="rounded-2xl bg-[#F4F6F4] p-5 border border-[#E4EAE6] text-center text-[13px] text-[#53645C]">
              {language === 'bn'
                ? 'এই শহরের ক্লিনিক তালিকা পাওয়া যায়নি।'
                : 'No clinics found for this city.'}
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
                        {typeof clinic.distance_meters === 'number' &&
                          Number.isFinite(clinic.distance_meters) && (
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

                    <div className="flex items-center gap-2 pt-2 border-t border-[#E4EAE6]">
                      <button
                        type="button"
                        onClick={() => void handleOpenClinicRosterModal(clinic)}
                        className="flex-1 px-3 py-2 rounded-xl bg-[#133829] hover:bg-[#0e2a1f] text-white text-[11px] font-semibold transition-colors cursor-pointer text-center"
                      >
                        {language === 'bn'
                          ? 'ডাক্তার তালিকা দেখুন'
                          : 'View Doctors'}
                      </button>

                      {cleanPhone && (
                        <a
                          href={`tel:${cleanPhone}`}
                          className="p-2 rounded-xl bg-white border border-[#E4EAE6] text-[#133829] hover:bg-[#EAF0EC] transition-colors"
                          title="Call Clinic"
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

      {/* SINGLE CLINIC DEEP-DIVE MODAL (Portaled to document.body) */}
      {typeof document !== 'undefined' &&
        selectedClinic &&
        createPortal(
          <AnimatePresence>
            <motion.div
              key="clinic-roster-modal"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[1000] bg-black/50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto no-scrollbar"
              onClick={() => setSelectedClinic(null)}
            >
              <motion.div
                initial={{ scale: 0.96, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.96, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-3xl bg-white rounded-3xl border border-[#E4EAE6] shadow-2xl overflow-hidden max-h-[88vh] flex flex-col my-auto"
              >
                <FloatingModalCloseButton
                  onClick={() => setSelectedClinic(null)}
                  ariaLabel="Close clinic details"
                />
                {/* Modal Header */}
                <div className="p-4 sm:p-5 pr-14 bg-[#F4F6F4] border-b border-[#E4EAE6] flex items-start justify-between gap-3 shrink-0">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#133829] text-white text-[10px] font-bold uppercase tracking-wider">
                        {selectedClinic.city_label_en || activeCityMeta.labelEn}
                      </span>
                      {typeof selectedClinic.distance_meters === 'number' &&
                        Number.isFinite(selectedClinic.distance_meters) && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#DFF5E8] text-[#157F4B] text-[11px] font-bold tabular-nums">
                            {formatDistanceLabel(
                              selectedClinic.distance_meters,
                              language
                            )}{' '}
                            {language === 'bn' ? 'দূরে' : 'away'}
                          </span>
                        )}
                    </div>
                    <h3 className="text-[17px] sm:text-[20px] font-bold text-[#111815] break-words">
                      {selectedClinic.name}
                    </h3>
                    <p className="text-[12px] text-[#53645C] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#133829] shrink-0" />
                      <span>{selectedClinic.address}</span>
                    </p>
                  </div>
                </div>

                {/* Clinic Contact & Search Bar */}
                <div className="p-4 border-b border-[#E4EAE6] bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedClinic.contact_phone && (
                      <a
                        href={`tel:${selectedClinic.contact_phone.replace(/[^0-9+]/g, '')}`}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#133829] text-white text-[12px] font-semibold hover:bg-[#0e2a1f] transition-colors tabular-nums"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>
                          {language === 'bn'
                            ? `হটলাইন: ${selectedClinic.contact_phone}`
                            : `Call Hotline: ${selectedClinic.contact_phone}`}
                        </span>
                      </a>
                    )}

                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${selectedClinic.name} ${selectedClinic.address}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EAF0EC] text-[#133829] text-[12px] font-semibold hover:bg-[#dce6df] transition-colors"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>
                        {language === 'bn' ? 'গুগল ম্যাপস ↗' : 'Google Maps ↗'}
                      </span>
                    </a>
                  </div>

                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-[#64706A] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={rosterSearchQuery}
                      onChange={(e) => setRosterSearchQuery(e.target.value)}
                      placeholder={
                        language === 'bn'
                          ? 'ডাক্তারের নাম বা বিশেষজ্ঞতা খুঁজুন...'
                          : 'Search doctors in this clinic...'
                      }
                      className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#F4F6F4] border border-[#E4EAE6] text-[12px] text-[#111815] focus:outline-none focus:border-[#133829]"
                    />
                  </div>
                </div>

                {/* Doctors Roster Body */}
                <div className="p-4 sm:p-5 overflow-y-auto no-scrollbar space-y-2.5 flex-1">
                  {isLoadingClinicDetail ? (
                    <div className="py-10 flex flex-col items-center justify-center gap-2 text-[#53645C] text-[13px]">
                      <RefreshCw className="w-5 h-5 text-[#133829] animate-spin" />
                      <span>
                        {language === 'bn'
                          ? 'এই ক্লিনিকের বিশেষজ্ঞ ডাক্তারদের তালিকা লোড হচ্ছে...'
                          : 'Loading specialist doctors practicing at this clinic...'}
                      </span>
                    </div>
                  ) : filteredClinicRoster.length === 0 ? (
                    <div className="py-8 text-center text-[13px] text-[#53645C]">
                      {language === 'bn'
                        ? 'কোনো ডাক্তার পাওয়া যায়নি।'
                        : 'No matching doctors found for this clinic.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {filteredClinicRoster.map((doc, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl bg-[#F4F6F4] p-3.5 border border-[#E4EAE6] flex flex-col justify-between space-y-2"
                        >
                          <div className="space-y-1">
                            <h4 className="text-[14px] font-bold text-[#111815]">
                              {doc.doctor_name}
                            </h4>
                            {doc.specialty_summary && (
                              <p className="text-[11px] font-bold text-[#133829]">
                                {doc.specialty_summary}
                              </p>
                            )}
                            {doc.qualifications && (
                              <p className="text-[11px] text-[#53645C]">
                                {doc.qualifications}
                              </p>
                            )}
                            {doc.designation && (
                              <p className="text-[11px] text-[#64706A]">
                                {doc.designation}
                              </p>
                            )}
                          </div>

                          {doc.profile_url && (
                            <div className="pt-1">
                              <a
                                href={doc.profile_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#133829] hover:underline"
                              >
                                <span>
                                  {language === 'bn'
                                    ? 'চেম্বার সময় ও প্রোফাইল'
                                    : 'Visiting Hours & Profile'}
                                </span>
                                <ExternalLink className="w-3 h-3" />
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
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
