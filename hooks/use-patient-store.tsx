'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import type { PatientProfile, ScanHistoryItem } from '@/types/medical';
import type {
  ClinicalCaseSheet,
  MemberProfile,
  ProfileAutoUpdatePayload,
} from '@/types/clinical-case-sheet';
import {
  normalizeToMemberProfile,
  mergeProfileAutoUpdates,
  createDefaultBackgroundVault,
} from '@/lib/clinical-triage-engine';
import { getCityHubMetadata } from '@/lib/doctor-bangladesh-engine';
import {
  saveOfflineMemberProfiles,
  getOfflineMemberProfiles,
  saveOfflineCaseSheet,
  getOfflineCaseSheets,
} from '@/lib/offline-cache';

export const FAMILY_PROFILES_STORAGE_KEY = 'kurenix_family_profiles_v3';
export const ACTIVE_PROFILE_ID_STORAGE_KEY = 'kurenix_active_profile_id_v3';
export const LANGUAGE_STORAGE_KEY = 'kurenix_language_v2';
export const SCAN_HISTORY_ITEMS_KEY = 'kurenix_scan_history_items_v2';
export const CASE_SHEETS_STORAGE_KEY = 'nirnoydx_case_sheets_v1';

export const DEFAULT_FAMILY_PROFILES: PatientProfile[] = [];

export const GENERAL_PATIENT_PROFILE: PatientProfile = {
  id: 'general_patient',
  name: 'General Patient',
  relation: 'Self',
  age: 30,
  gender: 'Other',
  sex: 'Other',
  isPregnantOrBreastfeeding: false,
  pregnancyOrLactation: false,
  chronicConditions: [],
  conditions: [],
  allergies: [],
  regularMedications: [],
  healthNotes: '',
  baselineLabNotes: '',
  backgroundVault: createDefaultBackgroundVault('Rajshahi'),
};

export type PageWashTone = 'none' | 'green' | 'amber' | 'rose';

function syncPatientAndMemberProfile(raw: Partial<PatientProfile>): PatientProfile {
  const member = normalizeToMemberProfile(raw);
  return {
    ...raw,
    id: member.id,
    name: member.name,
    relation: raw.relation || 'Self',
    age: member.age,
    gender: member.sex,
    sex: member.sex,
    bloodGroup: member.bloodGroup,
    weightKg: member.weightKg,
    heightCm: member.heightCm,
    preferredDivision: member.preferredDivision,
    preferredCitySlug: member.preferredCitySlug,
    pregnancyOrLactation: member.isPregnantOrBreastfeeding,
    isPregnantOrBreastfeeding: member.isPregnantOrBreastfeeding,
    chronicConditions: member.conditions,
    conditions: member.conditions,
    conditionsConfirmedNone: member.conditionsConfirmedNone,
    allergies: member.allergies,
    allergiesConfirmedNone: member.allergiesConfirmedNone,
    regularMedications: member.regularMedications,
    regularMedsConfirmedNone: member.regularMedsConfirmedNone,
    surgeriesConfirmedNone: member.surgeriesConfirmedNone,
    isProfileConfigured: member.isProfileConfigured,
    healthNotes: member.baselineLabNotes,
    baselineLabNotes: member.baselineLabNotes,
    backgroundVault: member.backgroundVault,
  };
}

interface PatientStoreContextValue {
  language: 'bn' | 'en';
  setLanguage: (lang: 'bn' | 'en') => void;
  profiles: PatientProfile[];
  setProfiles: React.Dispatch<React.SetStateAction<PatientProfile[]>>;
  activeProfile: PatientProfile;
  activeMemberProfile: MemberProfile;
  activeProfileId: string;
  setActiveProfileId: (id: string) => void;
  upsertProfile: (profile: PatientProfile) => void;
  deleteProfile: (id: string) => void;
  autoEnrichProfile: (
    profileId: string,
    updates?: ProfileAutoUpdatePayload
  ) => string[];
  updateMemberCity: (city: string) => void;
  caseSheets: ClinicalCaseSheet[];
  saveCaseSheet: (sheet: ClinicalCaseSheet) => void;
  scanHistory: ScanHistoryItem[];
  saveScanToHistory: (item: ScanHistoryItem) => void;
  clearScanHistory: () => void;
  pageWash: PageWashTone;
  setPageWash: (wash: PageWashTone) => void;
}

const PatientStoreContext = createContext<PatientStoreContextValue | null>(
  null
);

export function PatientStoreProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [language, setLanguageState] = useState<'bn' | 'en'>('en');
  const [profiles, setProfiles] = useState<PatientProfile[]>([]);
  const [activeProfileId, setActiveProfileIdState] = useState<string>('');
  const [scanHistory, setScanHistory] = useState<ScanHistoryItem[]>([]);
  const [caseSheets, setCaseSheets] = useState<ClinicalCaseSheet[]>([]);
  const [pageWash, setPageWash] = useState<PageWashTone>('none');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      try {
        const savedLang = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
        if (savedLang === 'bn' || savedLang === 'en') {
          setLanguageState(savedLang);
        }

        let loadedProfiles: PatientProfile[] = [];
        const rawProfiles = window.localStorage.getItem(
          FAMILY_PROFILES_STORAGE_KEY
        );
        if (rawProfiles) {
          const parsed = JSON.parse(rawProfiles) as PatientProfile[];
          if (Array.isArray(parsed)) {
            loadedProfiles = parsed.map(syncPatientAndMemberProfile);
            setProfiles(loadedProfiles);
          }
        }

        // Also check IndexedDB profiles store for any offline-persisted profiles
        void getOfflineMemberProfiles().then((idbProfiles) => {
          if (idbProfiles.length > 0 && loadedProfiles.length === 0) {
            setProfiles(idbProfiles.map(syncPatientAndMemberProfile));
          }
        });

        const savedActiveId = window.localStorage.getItem(
          ACTIVE_PROFILE_ID_STORAGE_KEY
        );
        if (savedActiveId) {
          setActiveProfileIdState(savedActiveId);
        }

        const rawHistory = window.localStorage.getItem(SCAN_HISTORY_ITEMS_KEY);
        if (rawHistory) {
          const parsedHistory = JSON.parse(rawHistory) as ScanHistoryItem[];
          if (Array.isArray(parsedHistory)) {
            setScanHistory(parsedHistory);
          }
        }

        const rawCaseSheets = window.localStorage.getItem(
          CASE_SHEETS_STORAGE_KEY
        );
        if (rawCaseSheets) {
          const parsedSheets = JSON.parse(rawCaseSheets) as ClinicalCaseSheet[];
          if (Array.isArray(parsedSheets)) {
            setCaseSheets(parsedSheets);
          }
        }

        void getOfflineCaseSheets().then((idbSheets) => {
          if (idbSheets.length > 0) {
            setCaseSheets((prev) => {
              const map = new Map<string, ClinicalCaseSheet>();
              for (const s of [...idbSheets, ...prev]) {
                map.set(s.id, s);
              }
              return Array.from(map.values()).sort((a, b) =>
                b.examinedAt.localeCompare(a.examinedAt)
              );
            });
          }
        });
      } catch {
        // Ignore storage errors
      } finally {
        setHydrated(true);
      }
    });
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        FAMILY_PROFILES_STORAGE_KEY,
        JSON.stringify(profiles)
      );
      void saveOfflineMemberProfiles(
        profiles.map((p) => normalizeToMemberProfile(p))
      );
    } catch {
      // Ignore quota errors
    }
  }, [profiles, hydrated]);

  const setLanguage = useCallback((lang: 'bn' | 'en') => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // Ignore
    }
  }, []);

  const setActiveProfileId = useCallback((id: string) => {
    setActiveProfileIdState(id);
    try {
      window.localStorage.setItem(ACTIVE_PROFILE_ID_STORAGE_KEY, id);
    } catch {
      // Ignore
    }
  }, []);

  const upsertProfile = useCallback((profile: PatientProfile) => {
    const synced = syncPatientAndMemberProfile(profile);
    setProfiles((prev) => {
      const exists = prev.some((p) => p.id === synced.id);
      if (exists) {
        return prev.map((p) => (p.id === synced.id ? synced : p));
      }
      return [...prev, synced];
    });
  }, []);

  const deleteProfile = useCallback((id: string) => {
    setProfiles((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const autoEnrichProfile = useCallback(
    (profileId: string, updates?: ProfileAutoUpdatePayload): string[] => {
      if (!updates) return [];
      let addedFieldsOut: string[] = [];

      setProfiles((prev) => {
        const target =
          prev.find((p) => p.id === profileId) ||
          prev[0] ||
          GENERAL_PATIENT_PROFILE;
        const normalizedTarget = normalizeToMemberProfile(target);
        const { updatedProfile, updatedFieldsLabels } = mergeProfileAutoUpdates(
          normalizedTarget,
          updates
        );
        addedFieldsOut = updatedFieldsLabels;
        if (updatedFieldsLabels.length === 0) return prev;

        const syncedUpdated = syncPatientAndMemberProfile({
          ...target,
          ...updatedProfile,
        });

        if (prev.length === 0) {
          return [syncedUpdated];
        }
        const exists = prev.some((p) => p.id === syncedUpdated.id);
        if (exists) {
          return prev.map((p) =>
            p.id === syncedUpdated.id ? syncedUpdated : p
          );
        }
        return [...prev, syncedUpdated];
      });

      return addedFieldsOut;
    },
    []
  );

  const updateMemberCity = useCallback(
    (city: string) => {
      const cityMeta = getCityHubMetadata(city);
      setProfiles((prev) => {
        if (prev.length === 0) {
          const seeded = syncPatientAndMemberProfile({
            ...GENERAL_PATIENT_PROFILE,
            preferredDivision: cityMeta.division,
            preferredCitySlug: cityMeta.slug,
            backgroundVault: {
              ...createDefaultBackgroundVault(cityMeta.labelEn),
              city: cityMeta.labelEn,
            },
          });
          return [seeded];
        }
        const targetId = activeProfileId || prev[0].id;
        return prev.map((p) => {
          if (p.id !== targetId) return p;
          const member = normalizeToMemberProfile(p);
          return syncPatientAndMemberProfile({
            ...p,
            preferredDivision: cityMeta.division,
            preferredCitySlug: cityMeta.slug,
            backgroundVault: {
              ...member.backgroundVault,
              city: cityMeta.labelEn,
            },
          });
        });
      });
    },
    [activeProfileId]
  );

  const saveCaseSheet = useCallback((sheet: ClinicalCaseSheet) => {
    setCaseSheets((prev) => {
      const filtered = prev.filter((s) => s.id !== sheet.id);
      const next = [sheet, ...filtered].slice(0, 50);
      try {
        window.localStorage.setItem(
          CASE_SHEETS_STORAGE_KEY,
          JSON.stringify(next)
        );
      } catch {
        // Ignore
      }
      void saveOfflineCaseSheet(sheet);
      return next;
    });
  }, []);

  const saveScanToHistory = useCallback((item: ScanHistoryItem) => {
    setScanHistory((prev) => {
      const next = [item, ...prev].slice(0, 30);
      try {
        window.localStorage.setItem(
          SCAN_HISTORY_ITEMS_KEY,
          JSON.stringify(next)
        );
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const clearScanHistory = useCallback(() => {
    setScanHistory([]);
    try {
      window.localStorage.removeItem(SCAN_HISTORY_ITEMS_KEY);
    } catch {
      // Ignore
    }
  }, []);

  const rawActiveProfile =
    profiles.find((p) => p.id === activeProfileId) ||
    profiles[0] ||
    GENERAL_PATIENT_PROFILE;

  const activeProfile = syncPatientAndMemberProfile(rawActiveProfile);
  const activeMemberProfile = normalizeToMemberProfile(activeProfile);

  return (
    <PatientStoreContext.Provider
      value={{
        language,
        setLanguage,
        profiles,
        setProfiles,
        activeProfile,
        activeMemberProfile,
        activeProfileId: profiles.length > 0 ? activeProfile.id : '',
        setActiveProfileId,
        upsertProfile,
        deleteProfile,
        autoEnrichProfile,
        updateMemberCity,
        caseSheets,
        saveCaseSheet,
        scanHistory,
        saveScanToHistory,
        clearScanHistory,
        pageWash,
        setPageWash,
      }}
    >
      {children}
    </PatientStoreContext.Provider>
  );
}

export function usePatientStore(): PatientStoreContextValue {
  const ctx = useContext(PatientStoreContext);
  if (!ctx) {
    throw new Error(
      'usePatientStore must be used within a PatientStoreProvider'
    );
  }
  return ctx;
}
