'use client';

import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Clock,
  FilePlus,
  X,
  AlertTriangle,
  Stethoscope,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  GlassContainer,
  ProfileSelectorPill,
} from '@/components/ui/liquid-glass';
import { VoiceSymptomBar } from '@/components/intake/voice-symptom-bar';
import { usePatientStore } from '@/hooks/use-patient-store';
import { compressMedicalImages } from '@/lib/media-preprocessor';
import {
  sanitizeClinicalText,
  translateClinicalTag,
} from '@/lib/medex-normalizer';
import { CompressedMedicalImage } from '@/types/medical';
import { cn } from '@/lib/utils';

interface SymptomChip {
  id: string;
  labelEn: string;
  labelBn: string;
}

const SYMPTOM_CHIPS: SymptomChip[] = [
  { id: 'fever', labelEn: 'Fever', labelBn: 'জ্বর' },
  { id: 'cough', labelEn: 'Cough', labelBn: 'কাশি' },
  { id: 'stomach', labelEn: 'Stomach pain', labelBn: 'পেট ব্যথা' },
  { id: 'headache', labelEn: 'Headache', labelBn: 'মাথাব্যথা' },
  { id: 'dizziness', labelEn: 'Dizziness', labelBn: 'মাথা ঘোরা' },
  { id: 'chest', labelEn: 'Chest tightness', labelBn: 'বুক চাপ' },
  { id: 'nausea', labelEn: 'Nausea', labelBn: 'বমি ভাব' },
  { id: 'weakness', labelEn: 'Weakness', labelBn: 'দুর্বলতা' },
];

interface TriageLabItem {
  testName: string;
  valueText: string;
  status: 'NORMAL' | 'HIGH' | 'LOW' | 'CRITICAL';
  noteBn: string;
  noteEn: string;
}

interface TriageResultData {
  urgency: 'SEE_DOCTOR_SOON' | 'EMERGENCY' | 'SELF_CARE';
  headlineEn: string;
  headlineBn: string;
  subheadlineEn: string;
  subheadlineBn: string;
  specialistEn: string;
  specialistBn: string;
  causes: {
    nameEn: string;
    nameBn: string;
    likelihood: 'Common' | 'Possible' | 'Less likely';
    likelihoodBn: string;
    noteEn: string;
    noteBn: string;
  }[];
  labFindings?: TriageLabItem[];
  questionsEn: string[];
  questionsBn: string[];
}

function buildContextualTriageResult(
  selectedIds: string[],
  freeText: string,
  profileAge: number,
  chronicConditions: string[],
  healthNotes?: string
): TriageResultData {
  const combined = `${selectedIds.join(' ')} ${freeText}`.toLowerCase();
  const notesLower = (healthNotes || '').toLowerCase();
  const hasChest =
    combined.includes('chest') ||
    combined.includes('বুক') ||
    combined.includes('শ্বাস');
  const hasStomach =
    combined.includes('stomach') ||
    combined.includes('পেট') ||
    combined.includes('গ্যাস');
  const hasFever =
    combined.includes('fever') ||
    combined.includes('জ্বর') ||
    combined.includes('cough') ||
    combined.includes('কাশি');

  const isHighRiskProfile =
    profileAge >= 50 ||
    chronicConditions.length >= 2 ||
    /creatinine|kidney|heart|insulin|ক্রিয়েটিনিন|কিডনি/i.test(notesLower);

  if (hasChest) {
    return {
      urgency: 'EMERGENCY',
      headlineEn: 'Seek care immediately',
      headlineBn: 'দ্রুত জরুরি চিকিৎসা নিন',
      subheadlineEn: 'Today · Emergency or Cardiology evaluation',
      subheadlineBn: 'আজই · জরুরি বিভাগ বা হৃদরোগ বিশেষজ্ঞের পরামর্শ নিন',
      specialistEn: 'Cardiologist / Emergency',
      specialistBn: 'হৃদরোগ বিশেষজ্ঞ / জরুরি বিভাগ',
      causes: [
        {
          nameEn: 'Acute coronary or cardiac strain',
          nameBn: 'হৃদযন্ত্রের রক্তপ্রবাহজনিত চাপ',
          likelihood: 'Possible',
          likelihoodBn: 'সম্ভাব্য',
          noteEn:
            'Important to rule out with an ECG, especially with blood pressure history',
          noteBn:
            'ইসিজি (ECG) করে দ্রুত নিশ্চিত হওয়া জরুরি, বিশেষ করে উচ্চ রক্তচাপ থাকলে',
        },
        {
          nameEn: 'Severe gastroesophageal reflux',
          nameBn: 'তীব্র গ্যাস্ট্রিক বা এসিড রিফ্লাক্স',
          likelihood: 'Common',
          likelihoodBn: 'সাধারণ',
          noteEn: 'Can mimic chest tightness after meals',
          noteBn: 'খাবারের পর বুক জ্বালাপোড়া বা চাপ সৃষ্টি করতে পারে',
        },
      ],
      questionsEn: [
        'Do I need a 12-lead ECG and Troponin test right now?',
        'Are my current blood pressure medicines adjusted properly?',
        'What warning signs mean I should go to the emergency room?',
      ],
      questionsBn: [
        'আমার কি এখনই ইসিজি (ECG) এবং ট্রপোনিন পরীক্ষা করা প্রয়োজন?',
        'আমার বর্তমান রক্তচাপের ঔষধের মাত্রা কি ঠিক আছে?',
        'কোন লক্ষণগুলো দেখলে সাথে সাথে জরুরি বিভাগে যেতে হবে?',
      ],
    };
  }

  if (hasStomach) {
    return {
      urgency: 'SEE_DOCTOR_SOON',
      headlineEn: 'See a doctor soon',
      headlineBn: 'দ্রুত ডাক্তারের পরামর্শ নিন',
      subheadlineEn: 'Within 24–48 hours · Avoid painkillers on empty stomach',
      subheadlineBn: '২৪–৪৮ ঘণ্টার মধ্যে · খালি পেটে ব্যথার ঔষধ এড়িয়ে চলুন',
      specialistEn: 'Internal Medicine / Gastroenterology',
      specialistBn: 'মেডিসিন অথবা পরিপাকতন্ত্র বিশেষজ্ঞ',
      causes: [
        {
          nameEn: 'Acute gastritis or peptic irritation',
          nameBn: 'অ্যাকিউট গ্যাস্ট্রাইটিস বা এসিডিটি',
          likelihood: 'Common',
          likelihoodBn: 'সাধারণ',
          noteEn:
            'Upper abdominal burning or cramping triggered by spicy food or NSAIDs',
          noteBn:
            'ভাজাপোড়া খাবার বা ব্যথার ঔষধ থেকে পেটের উপরিভাগে ব্যথা হতে পারে',
        },
        {
          nameEn: 'Foodborne enteric infection',
          nameBn: 'খাদ্যজনিত পেটের সংক্রমণ',
          likelihood: 'Possible',
          likelihoodBn: 'সম্ভাব্য',
          noteEn:
            'Keep hydrated with oral rehydration salts (ORS) if loose motion occurs',
          noteBn: 'পানিশূন্যতা রোধে পর্যাপ্ত পানি ও ওরস্যালাইন পান করুন',
        },
      ],
      questionsEn: [
        'Should I take a proton pump inhibitor before meals?',
        'Could any of my regular medicines be irritating my stomach?',
        'Do I need an ultrasound or H. pylori test?',
      ],
      questionsBn: [
        'খাবারের আগে কি গ্যাস্ট্রিকের ঔষধ খাওয়া শুরু করব?',
        'আমার নিয়মিত কোনো ঔষধের কারণে কি পেটে এই সমস্যা হচ্ছে?',
        'আলট্রাসনোগ্রাম বা এইচ. পাইলোরি পরীক্ষা করার প্রয়োজন আছে কি?',
      ],
    };
  }

  if (hasFever) {
    return {
      urgency: 'SEE_DOCTOR_SOON',
      headlineEn: 'See a doctor soon',
      headlineBn: 'দ্রুত ডাক্তারের পরামর্শ নিন',
      subheadlineEn: 'Within 24–48 hours · Monitor temperature & hydration',
      subheadlineBn: '২৪–৪৮ ঘণ্টার মধ্যে · জ্বর ও পানিশূন্যতা খেয়াল রাখুন',
      specialistEn: 'Internal Medicine',
      specialistBn: 'মেডিসিন বিশেষজ্ঞ',
      causes: [
        {
          nameEn: 'Viral upper respiratory infection',
          nameBn: 'ভাইরাল জ্বর ও শ্বাসনালীর সংক্রমণ',
          likelihood: 'Common',
          likelihoodBn: 'সাধারণ',
          noteEn:
            'Matches fever + cough pattern; rest and fluids are essential',
          noteBn: 'জ্বর ও কাশির লক্ষণের সাথে মিলে যায়; বিশ্রাম ও তরল খাবার জরুরি',
        },
        {
          nameEn: 'Seasonal dengue or mosquito-borne fever',
          nameBn: 'মৌসুমি ডেঙ্গু বা ভাইরাসজনিত জ্বর',
          likelihood: 'Possible',
          likelihoodBn: 'সম্ভাব্য',
          noteEn:
            'Avoid aspirin/ibuprofen; only use Paracetamol until platelet count is known',
          noteBn:
            'ব্যথার ঔষধ (NSAIDs) খাবেন না; ডাক্তারের পরামর্শে শুধুমাত্র প্যারাসিটামল নিন',
        },
        {
          nameEn: 'Secondary bacterial bronchitis',
          nameBn: 'ব্যাকটেরিয়াজনিত ব্রঙ্কাইটিস',
          likelihood: 'Less likely',
          likelihoodBn: 'কম সম্ভাব্য',
          noteEn:
            'Consider if fever persists beyond 4 days with productive cough',
          noteBn: 'জ্বর ৪ দিনের বেশি থাকলে এবং কফ হলে ডাক্তার দেখানো জরুরি',
        },
      ],
      questionsEn: [
        'Should I do a CBC and Dengue NS1 antigen test?',
        'Is Paracetamol safe at my current dosage schedule?',
        'What symptoms mean I should come back immediately?',
      ],
      questionsBn: [
        'আমার কি সিবিসি (CBC) এবং ডেঙ্গু NS1 পরীক্ষা করা উচিত?',
        'জ্বরের জন্য প্যারাসিটামল কতটুকু মাত্রায় খাওয়া নিরাপদ?',
        'কোন লক্ষণগুলো দেখা দিলে দ্রুত হাসপাতালে যেতে হবে?',
      ],
    };
  }

  return {
    urgency: isHighRiskProfile ? 'SEE_DOCTOR_SOON' : 'SEE_DOCTOR_SOON',
    headlineEn: 'See a doctor soon',
    headlineBn: 'দ্রুত ডাক্তারের পরামর্শ নিন',
    subheadlineEn: 'Within 24–48 hours · Track your symptoms closely',
    subheadlineBn: '২৪–৪৮ ঘণ্টার মধ্যে · লক্ষণগুলো খেয়াল রাখুন',
    specialistEn: 'Internal Medicine',
    specialistBn: 'মেডিসিন বিশেষজ্ঞ',
    causes: [
      {
        nameEn: 'Systemic viral or metabolic fatigue',
        nameBn: 'ভাইরাল সংক্রমণ বা শারীরিক দুর্বলতা',
        likelihood: 'Common',
        likelihoodBn: 'সাধারণ',
        noteEn: 'Matches reported symptoms and patient profile history',
        noteBn: 'উল্লেখিত লক্ষণ এবং রোগীর স্বাস্থ্য তথ্যের সাথে সামঞ্জস্যপূর্ণ',
      },
      {
        nameEn: 'Blood pressure or glucose fluctuation',
        nameBn: 'রক্তচাপ বা রক্তের সুগার ওঠানামা',
        likelihood: 'Possible',
        likelihoodBn: 'সম্ভাব্য',
        noteEn:
          'Check BP and fasting blood glucose if dizziness or headache persists',
        noteBn: 'মাথা ঘোরা বা দুর্বলতা থাকলে রক্তচাপ এবং ডায়াবেটিস পরীক্ষা করুন',
      },
    ],
    questionsEn: [
      'Do I need a basic blood panel (CBC, Creatinine, RBS)?',
      'Should any of my current medicines be adjusted?',
      'What symptoms mean I should come back sooner?',
    ],
    questionsBn: [
      'আমার কি সাধারণ রক্ত পরীক্ষা (CBC, Creatinine, RBS) করা প্রয়োজন?',
      'বর্তমান ঔষধের মাত্রায় কোনো পরিবর্তন আনতে হবে কি?',
      'কোন লক্ষণ দেখা দিলে দ্রুত পুনরায় যোগাযোগ করব?',
    ],
  };
}

export default function TriagePage() {
  const {
    profiles,
    activeProfile,
    setActiveProfileId,
    language,
    saveScanToHistory,
    setPageWash,
  } = usePatientStore();

  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [symptomsText, setSymptomsText] = useState('');
  const [audioBase64, setAudioBase64] = useState<string | undefined>(undefined);
  const [audioMimeType, setAudioMimeType] = useState<string | undefined>(
    undefined
  );
  const [labImages, setLabImages] = useState<CompressedMedicalImage[]>([]);
  const [isChecking, setIsChecking] = useState(false);
  const [triageResult, setTriageResult] = useState<TriageResultData | null>(
    null
  );

  React.useEffect(() => {
    if (!triageResult) {
      setPageWash('none');
      return;
    }
    setPageWash(triageResult.urgency === 'EMERGENCY' ? 'rose' : 'amber');
  }, [triageResult, setPageWash]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const toggleSymptom = (id: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleLabFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const compressed = await compressMedicalImages(Array.from(files), 12);
    setLabImages((prev) => [...prev, ...compressed].slice(0, 12));
  };

  const canCheck =
    selectedSymptoms.length > 0 ||
    symptomsText.trim().length > 0 ||
    Boolean(audioBase64) ||
    labImages.length > 0;

  const handleRunCheck = async () => {
    if (!canCheck || isChecking) return;
    setIsChecking(true);

    const selectedChipLabels = selectedSymptoms
      .map((id) => SYMPTOM_CHIPS.find((c) => c.id === id)?.labelEn || id)
      .filter(Boolean);
    const combinedSymptomQuery = [
      ...selectedChipLabels,
      symptomsText.trim(),
    ]
      .filter(Boolean)
      .join(', ');

    const localBaseline = buildContextualTriageResult(
      selectedSymptoms,
      symptomsText,
      activeProfile.age,
      activeProfile.chronicConditions,
      activeProfile.healthNotes
    );

    try {
      const response = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          images: labImages.map((img) => ({
            id: img.id,
            base64Data:
              img.base64Data ||
              (img.base64DataUrl?.includes(',')
                ? img.base64DataUrl.split(',')[1]
                : img.base64DataUrl) ||
              '',
            mimeType: img.mimeType,
          })),
          voiceAudio: audioBase64
            ? {
                base64Data: audioBase64,
                mimeType: audioMimeType || 'audio/webm',
              }
            : undefined,
          patientProfile: activeProfile,
          symptomsText:
            combinedSymptomQuery ||
            (labImages.length > 0 ? 'Lab report safety check-up' : ''),
          language,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const apiTriage = data?.triage;
        const apiCategories =
          apiTriage?.possibleConditionCategories ||
          apiTriage?.likelyCauses ||
          [];
        const apiLabs: TriageLabItem[] = Array.isArray(data?.labSummary)
          ? data.labSummary
          : [];

        const isApiEmergency =
          apiTriage?.urgencyLevel === 'URGENT_ER' ||
          apiTriage?.urgency === 'EMERGENCY' ||
          data?.overallSafetyVerdict === 'HIGH_RISK_ALERT';

        const finalResult: TriageResultData = {
          urgency: isApiEmergency ? 'EMERGENCY' : localBaseline.urgency,
          headlineEn: isApiEmergency
            ? 'Seek care immediately'
            : localBaseline.headlineEn,
          headlineBn: isApiEmergency
            ? 'দ্রুত জরুরি চিকিৎসা নিন'
            : localBaseline.headlineBn,
          subheadlineEn: isApiEmergency
            ? 'Today · Emergency or specialist evaluation'
            : localBaseline.subheadlineEn,
          subheadlineBn: isApiEmergency
            ? 'আজই · জরুরি বিভাগ বা বিশেষজ্ঞ ডাক্তারের পরামর্শ নিন'
            : localBaseline.subheadlineBn,
          specialistEn:
            apiTriage?.recommendedSpecialistEn ||
            apiTriage?.recommendedDepartmentEn ||
            localBaseline.specialistEn,
          specialistBn:
            apiTriage?.recommendedSpecialistBn ||
            apiTriage?.recommendedDepartmentBn ||
            localBaseline.specialistBn,
          causes:
            apiCategories.length > 0
              ? apiCategories.map((c: any, idx: number) => ({
                  nameEn: c.nameEn || c.conditionEn || 'Clinical consideration',
                  nameBn: c.nameBn || c.conditionBn || 'সম্ভাব্য কারণ',
                  likelihood:
                    idx === 0
                      ? 'Common'
                      : idx === 1
                        ? 'Possible'
                        : 'Less likely',
                  likelihoodBn:
                    idx === 0
                      ? 'সাধারণ'
                      : idx === 1
                        ? 'সম্ভাব্য'
                        : 'কম সম্ভাব্য',
                  noteEn: c.probabilityNoteEn || c.explanationEn || '',
                  noteBn: c.probabilityNoteBn || c.explanationBn || '',
                }))
              : localBaseline.causes,
          labFindings: apiLabs.length > 0 ? apiLabs : undefined,
          questionsEn:
            Array.isArray(data?.questionsForDoctorEn) &&
            data.questionsForDoctorEn.length > 0
              ? data.questionsForDoctorEn
              : localBaseline.questionsEn,
          questionsBn:
            Array.isArray(data?.questionsForDoctorBn) &&
            data.questionsForDoctorBn.length > 0
              ? data.questionsForDoctorBn
              : localBaseline.questionsBn,
        };

        setTriageResult(finalResult);
        saveScanToHistory({
          id: `checkup-${Date.now()}`,
          timestamp: new Date().toISOString(),
          profileId: activeProfile.id,
          profileName: activeProfile.name,
          mode: 'CLINICAL_TRIAGE',
          verdict:
            finalResult.urgency === 'EMERGENCY'
              ? 'HIGH_RISK_ALERT'
              : 'NEEDS_DOCTOR_REVIEW',
          summaryBn:
            combinedSymptomQuery || finalResult.headlineBn || 'স্বাস্থ্য চেকআপ',
          summaryEn:
            combinedSymptomQuery || finalResult.headlineEn || 'Health check-up',
          medicineCount: 0,
        });
        setIsChecking(false);
        return;
      }
    } catch {
      // Fall back to deterministic contextual check-up if offline
    }

    setTriageResult(localBaseline);
    saveScanToHistory({
      id: `checkup-${Date.now()}`,
      timestamp: new Date().toISOString(),
      profileId: activeProfile.id,
      profileName: activeProfile.name,
      mode: 'CLINICAL_TRIAGE',
      verdict:
        localBaseline.urgency === 'EMERGENCY'
          ? 'HIGH_RISK_ALERT'
          : 'NEEDS_DOCTOR_REVIEW',
      summaryBn: localBaseline.headlineBn,
      summaryEn: localBaseline.headlineEn,
      medicineCount: 0,
    });
    setIsChecking(false);
  };

  return (
    <GlassContainer>
      <AnimatePresence mode="wait">
        {triageResult ? (
          <motion.div
            key="triage-result"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-5 pb-8"
          >
            {/* Back Action */}
            <div className="pt-1">
              <motion.button
                whileHover={{ x: -3 }}
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => setTriageResult(null)}
                className="inline-flex items-center gap-2 text-[14px] font-medium text-[#111815] hover:opacity-80 transition-opacity cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{language === 'bn' ? 'ফিরে যান' : 'Back'}</span>
              </motion.button>
            </div>

            {/* Tablet & Desktop Horizontal Side-by-Side Result Split (5 cols Urgency & Specialist / 7 cols Causes, Labs & Questions) */}
            <div className="space-y-4 md:space-y-0 md:grid md:grid-cols-12 md:gap-6 lg:gap-7 md:items-start">
              {/* Left Column: Urgency Hero Card + Dark Forest Green Specialist Card */}
              <div className="md:col-span-5 space-y-4 md:sticky md:top-6">
                {/* Urgency Hero Card */}
                <div className="bg-white rounded-2xl p-6 border border-[#E4EAE6] shadow-2xs space-y-4">
                  <motion.div
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 22 }}
                    className="w-12 h-12 rounded-full flex items-center justify-center text-white shadow-xs"
                    style={{
                      backgroundColor:
                        triageResult.urgency === 'EMERGENCY'
                          ? '#C53030'
                          : '#B46914',
                    }}
                  >
                    {triageResult.urgency === 'EMERGENCY' ? (
                      <AlertTriangle className="w-6 h-6" strokeWidth={2.3} />
                    ) : (
                      <Clock className="w-6 h-6" strokeWidth={2.3} />
                    )}
                  </motion.div>

                  <div className="space-y-1">
                    <h1 className="text-[28px] leading-[1.15] font-bold tracking-tight text-[#111815]">
                      {sanitizeClinicalText(
                        language === 'bn'
                          ? triageResult.headlineBn
                          : triageResult.headlineEn,
                        120
                      )}
                    </h1>
                    <p className="text-[14px] text-[#5C6862]">
                      {sanitizeClinicalText(
                        language === 'bn'
                          ? triageResult.subheadlineBn
                          : triageResult.subheadlineEn,
                        160
                      )}
                    </p>
                  </div>

                  {/* 3-Segment Urgency Bar */}
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div className="h-1.5 rounded-full bg-[#E4EAE6] overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: '100%' }}
                        transition={{ duration: 0.4, delay: 0.08 }}
                        className="h-full rounded-full"
                        style={{
                          backgroundColor:
                            triageResult.urgency === 'EMERGENCY'
                              ? '#C53030'
                              : '#B46914',
                        }}
                      />
                    </div>
                    <div className="h-1.5 rounded-full bg-[#E4EAE6] overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: '100%' }}
                        transition={{ duration: 0.4, delay: 0.2 }}
                        className="h-full rounded-full"
                        style={{
                          backgroundColor:
                            triageResult.urgency === 'EMERGENCY'
                              ? '#C53030'
                              : '#B46914',
                        }}
                      />
                    </div>
                    <div className="h-1.5 rounded-full bg-[#E4EAE6] overflow-hidden">
                      {triageResult.urgency === 'EMERGENCY' && (
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: '100%' }}
                          transition={{ duration: 0.4, delay: 0.32 }}
                          className="h-full rounded-full bg-[#C53030]"
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Dark Forest Green Specialist Card */}
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="bg-[#133829] text-white rounded-2xl p-5 flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-white/65">
                      {language === 'bn'
                        ? 'পরামর্শকৃত বিশেষজ্ঞ'
                        : 'Recommended specialist'}
                    </p>
                    <p className="text-[18px] font-bold mt-0.5">
                      {sanitizeClinicalText(
                        language === 'bn'
                          ? triageResult.specialistBn
                          : triageResult.specialistEn,
                        90
                      )}
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-white/80 shrink-0" />
                </motion.div>
              </div>

              {/* Right Column: Lab Findings (if any), Possible Causes Card & Ask Your Doctor Card */}
              <div className="md:col-span-7 space-y-4">
                {triageResult.labFindings &&
                  triageResult.labFindings.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.12 }}
                      className="bg-white rounded-2xl p-5 border border-[#E4EAE6] space-y-3"
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                        {language === 'bn'
                          ? 'ল্যাব রিপোর্ট ফলাফল'
                          : 'Lab report findings'}
                      </p>
                      <div className="divide-y divide-[#EFF3F0]">
                        {triageResult.labFindings.map((lab, idx) => {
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
                                  {sanitizeClinicalText(lab.valueText, 50)}
                                </span>
                              </div>
                              <p className="text-[13px] text-[#5C6862]">
                                {sanitizeClinicalText(
                                  language === 'bn' ? lab.noteBn : lab.noteEn,
                                  200
                                )}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}

                {/* Possible Causes Card */}
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.14 }}
                  className="bg-white rounded-2xl p-5 border border-[#E4EAE6] space-y-4"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                    {language === 'bn'
                      ? 'সম্ভাব্য কারণসমূহ'
                      : 'Possible causes'}
                  </p>

                  <div className="divide-y divide-[#EFF3F0]">
                    {triageResult.causes.map((cause, idx) => (
                      <div
                        key={idx}
                        className="py-3.5 first:pt-1 last:pb-1 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-[15px] font-bold text-[#111815]">
                            {sanitizeClinicalText(
                              language === 'bn' ? cause.nameBn : cause.nameEn,
                              90
                            )}
                          </h3>
                          <span
                            className={cn(
                              'px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0',
                              cause.likelihood === 'Common'
                                ? 'bg-[#FBF0D1] text-[#B46914]'
                                : 'bg-[#F4F6F4] text-[#53645C]'
                            )}
                          >
                            {language === 'bn'
                              ? cause.likelihoodBn
                              : cause.likelihood}
                          </span>
                        </div>
                        <p className="text-[13px] text-[#5C6862] leading-relaxed">
                          {sanitizeClinicalText(
                            language === 'bn' ? cause.noteBn : cause.noteEn,
                            200
                          )}
                        </p>
                      </div>
                    ))}
                  </div>
                </motion.div>

                {/* Ask Your Doctor Card */}
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.18 }}
                  className="bg-white rounded-2xl p-5 border border-[#E4EAE6] space-y-3"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64706A]">
                    {language === 'bn'
                      ? 'ডাক্তারকে জিজ্ঞাসা করুন'
                      : 'Ask your doctor'}
                  </p>
                  <div className="divide-y divide-[#EFF3F0]">
                    {(language === 'bn'
                      ? triageResult.questionsBn
                      : triageResult.questionsEn
                    ).map((q, idx) => (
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
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="triage-intake"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6 md:space-y-0 md:grid md:grid-cols-12 md:gap-6 lg:gap-8 md:items-start md:pt-2"
          >
            {/* Left Column on Tablet & Desktop: Patient Selector, Editorial Heading & Interactive Symptom Chips */}
            <div className="md:col-span-6 space-y-5">
              <div className="pt-1">
                <ProfileSelectorPill
                  profiles={profiles}
                  activeProfile={activeProfile}
                  onSelectProfile={setActiveProfileId}
                  language={language}
                />
              </div>

              {/* Editorial Two-Line Heading */}
              <h1 className="text-[34px] lg:text-[42px] leading-[1.12] font-bold tracking-tight text-[#111815] whitespace-pre-line">
                {language === 'bn'
                  ? 'আপনার কেমন\nলাগছে?'
                  : 'How are\nyou feeling?'}
              </h1>

              {/* Symptom Quick-Select Pills (Wrapped so all 8 are always visible & clickable) */}
              <div className="space-y-2.5">
                <p className="text-[12px] font-semibold uppercase tracking-wider text-[#64706A]">
                  {language === 'bn'
                    ? 'প্রধান লক্ষণ নির্বাচন করুন'
                    : 'Select primary symptoms'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {SYMPTOM_CHIPS.map((chip) => {
                    const active = selectedSymptoms.includes(chip.id);
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => toggleSymptom(chip.id)}
                        className={cn(
                          'px-4 py-2 rounded-full text-[13px] font-medium whitespace-nowrap border transition-all duration-150 cursor-pointer shrink-0 select-none',
                          active
                            ? 'bg-[#133829] text-white border-[#133829] font-semibold shadow-2xs'
                            : 'bg-white text-[#111815] border-[#E4EAE6] hover:border-[#133829]/40 hover:bg-[#EAF0EC]/50'
                        )}
                      >
                        {language === 'bn' ? chip.labelBn : chip.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tablet & Desktop Patient Risk Factors Card */}
              <div className="hidden md:block glass-card p-5 space-y-3">
                {profiles.length > 0 ? (
                  <>
                    <div className="relative z-10 flex items-center gap-2 text-[12px] font-semibold text-[#133829]">
                      <Stethoscope className="w-4 h-4" />
                      <span>
                        {language === 'bn'
                          ? `${activeProfile.name}-এর স্বাস্থ্য প্রোফাইল বিবেচনায় নেওয়া হবে`
                          : `Calibrated for ${activeProfile.name} (${activeProfile.age} y)`}
                      </span>
                    </div>
                    <div className="relative z-10 flex flex-wrap gap-1.5">
                      {activeProfile.chronicConditions.map((cond) => (
                        <span
                          key={cond}
                          className="px-3 py-1 rounded-full bg-[#EAF0EC] text-[#133829] text-[12px] font-medium"
                        >
                          {translateClinicalTag(cond, language)}
                        </span>
                      ))}
                      {activeProfile.allergies.map((allergy) => (
                        <span
                          key={allergy}
                          className="px-3 py-1 rounded-full bg-[#FDE2E2] text-[#C53030] text-[12px] font-medium"
                        >
                          {language === 'bn' ? 'অ্যালার্জি: ' : 'Allergy: '}
                          {translateClinicalTag(allergy, language)}
                        </span>
                      ))}
                    </div>
                    {activeProfile.healthNotes && (
                      <p className="relative z-10 text-[12px] text-[#53645C] bg-white/70 rounded-xl px-3.5 py-2 border border-white/60 leading-snug">
                        {activeProfile.healthNotes}
                      </p>
                    )}
                  </>
                ) : (
                  <div className="relative z-10 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-[12px] font-semibold text-[#133829]">
                        <Stethoscope className="w-4 h-4" />
                        <span>
                          {language === 'bn'
                            ? 'সাধারণ স্বাস্থ্য মূল্যায়ন'
                            : 'General symptom check-up'}
                        </span>
                      </div>
                      <a
                        href="/profiles"
                        className="text-[12px] font-semibold text-[#133829] hover:underline"
                      >
                        {language === 'bn'
                          ? '+ প্রোফাইল যোগ করুন'
                          : '+ Add profile'}
                      </a>
                    </div>
                    <p className="text-[12px] text-[#53645C] leading-snug">
                      {language === 'bn'
                        ? 'বয়স ও দীর্ঘমেয়াদী রোগের তথ্যের ভিত্তিতে আরও নিখুঁত পরামর্শ পেতে পরিবারের সদস্য যোগ করুন।'
                        : 'Add a family member profile to calibrate check-ups for age and existing health conditions.'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column on Tablet & Desktop (Also Crisp White Card on Mobile): Symptom Description Input, Lab Report Uploader & Check Button */}
            <div className="md:col-span-6 space-y-4 bg-white p-4 sm:p-6 rounded-2xl border border-[#E4EAE6] shadow-2xs">
              <div className="space-y-2">
                <label className="block text-[12px] font-semibold uppercase tracking-wider text-[#64706A]">
                  {language === 'bn'
                    ? 'বিস্তারিত লক্ষণ বলুন বা লিখুন'
                    : 'Describe symptoms or duration'}
                </label>
                <VoiceSymptomBar
                  value={symptomsText}
                  onChange={setSymptomsText}
                  audioBase64={audioBase64}
                  audioMimeType={audioMimeType}
                  onAudioChange={(b64, mime) => {
                    setAudioBase64(b64);
                    setAudioMimeType(mime);
                  }}
                  language={language}
                  showSymptomPills={false}
                  placeholder={
                    language === 'bn'
                      ? 'আপনার লক্ষণ লিখুন বা বলুন...'
                      : 'Describe how you feel...'
                  }
                />
              </div>

              {/* Dashed Add Lab Report Box */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-4 px-4 rounded-xl border border-dashed border-[#C8D4CE] bg-[#F6F8F7] hover:bg-[#EAF0EC]/60 hover:border-[#133829]/40 transition-all duration-150 flex items-center justify-center gap-2 text-[14px] font-medium text-[#53645C] cursor-pointer"
                >
                  <FilePlus className="w-4 h-4 text-[#133829]" />
                  <span>
                    {language === 'bn'
                      ? '+ ল্যাব রিপোর্ট যোগ করুন (ঐচ্ছিক)'
                      : '+ Add lab report (optional)'}
                  </span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => {
                    handleLabFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                {labImages.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {labImages.map((img) => (
                      <div
                        key={img.id}
                        className="relative w-14 h-14 rounded-xl overflow-hidden border border-[#E4EAE6] bg-white shrink-0"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.previewUrl}
                          alt="Lab sheet"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setLabImages((prev) =>
                              prev.filter((item) => item.id !== img.id)
                            )
                          }
                          className="absolute top-1 right-1 w-4 h-4 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Primary Check CTA Button */}
              <button
                type="button"
                disabled={!canCheck || isChecking}
                onClick={handleRunCheck}
                className={cn(
                  'w-full py-4 rounded-xl text-[15px] font-semibold flex items-center justify-center gap-2 transition-all duration-150',
                  canCheck && !isChecking
                    ? 'bg-[#133829] text-white hover:bg-[#0f2d21] cursor-pointer shadow-xs'
                    : 'bg-[#DCE2DF] text-[#53645C] cursor-not-allowed'
                )}
              >
                {isChecking ? (
                  <>
                    <motion.span
                      animate={{ scale: [0.92, 1.12, 0.92], rotate: [-8, 8, -8] }}
                      transition={{
                        duration: 1.0,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                      className="inline-flex"
                    >
                      <Stethoscope className="w-4 h-4" />
                    </motion.span>
                    <span>
                      {language === 'bn' ? 'বিশ্লেষণ হচ্ছে...' : 'Checking...'}
                    </span>
                  </>
                ) : (
                  <>
                    <span>{language === 'bn' ? 'যাচাই করুন' : 'Check'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </GlassContainer>
  );
}
