'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import type { PatientProfile, ScanHistoryItem } from '@/types/medical';

export const FAMILY_PROFILES_STORAGE_KEY = 'kurenix_family_profiles_v3';
export const ACTIVE_PROFILE_ID_STORAGE_KEY = 'kurenix_active_profile_id_v3';
export const LANGUAGE_STORAGE_KEY = 'kurenix_language_v2';
export const SCAN_HISTORY_ITEMS_KEY = 'kurenix_scan_history_items_v2';

export const DEFAULT_FAMILY_PROFILES: PatientProfile[] = [];

export const GENERAL_PATIENT_PROFILE: PatientProfile = {
  id: 'general_patient',
  name: 'General Patient',
  relation: 'Self',
  age: 30,
  gender: 'Other',
  chronicConditions: [],
  allergies: [],
  healthNotes: '',
};

export type PageWashTone = 'none' | 'green' | 'amber' | 'rose';

interface PatientStoreContextValue {
  language: 'bn' | 'en';
  setLanguage: (lang: 'bn' | 'en') => void;
  profiles: PatientProfile[];
  setProfiles: React.Dispatch<React.SetStateAction<PatientProfile[]>>;
  activeProfile: PatientProfile;
  activeProfileId: string;
  setActiveProfileId: (id: string) => void;
  upsertProfile: (profile: PatientProfile) => void;
  deleteProfile: (id: string) => void;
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
  const [pageWash, setPageWash] = useState<PageWashTone>('none');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      try {
        const savedLang = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
        if (savedLang === 'bn' || savedLang === 'en') {
          setLanguageState(savedLang);
        }

        const rawProfiles = window.localStorage.getItem(
          FAMILY_PROFILES_STORAGE_KEY
        );
        if (rawProfiles) {
          const parsed = JSON.parse(rawProfiles) as PatientProfile[];
          if (Array.isArray(parsed)) {
            setProfiles(parsed);
          }
        }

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
    setProfiles((prev) => {
      const exists = prev.some((p) => p.id === profile.id);
      if (exists) {
        return prev.map((p) => (p.id === profile.id ? profile : p));
      }
      return [...prev, profile];
    });
  }, []);

  const deleteProfile = useCallback((id: string) => {
    setProfiles((prev) => prev.filter((p) => p.id !== id));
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

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) ||
    profiles[0] ||
    GENERAL_PATIENT_PROFILE;

  return (
    <PatientStoreContext.Provider
      value={{
        language,
        setLanguage,
        profiles,
        setProfiles,
        activeProfile,
        activeProfileId: profiles.length > 0 ? activeProfile.id : '',
        setActiveProfileId,
        upsertProfile,
        deleteProfile,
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
