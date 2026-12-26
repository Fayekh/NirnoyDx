export type DocsSectionCategory = 'PITCH_DECK' | 'TECH_DOCS';

export interface DocsTeamMember {
  id: string;
  fullName: string;
  role: string;
  email: string;
  avatarUrl?: string;
  bio?: string;
}

export interface DocsEndpointSpec {
  method: 'GET' | 'POST';
  path: string;
  auth: string;
  summary: string;
  requestParams: string;
  responseShape: string;
}

export interface DocsFeatureMatrixRow {
  module: string;
  route: string;
  status: 'Live' | 'Active' | 'Planned';
  capabilities: string;
  verificationLayer: string;
}

export interface DocsChangelogEntry {
  version: string;
  releaseDate: string;
  title: string;
  highlights: string[];
}

export interface DocsSectionItem {
  id: string;
  code: string;
  category: DocsSectionCategory;
  title: string;
  subtitle: string;
  summary: string;
  bullets: string[];
  tags: string[];
  routeLink?: {
    label: string;
    href: string;
  };
}

export interface DocsVersionSnapshot {
  id: string;
  createdAt: string;
  label: string;
  author: string;
  sectionCount: number;
  sections: DocsSectionItem[];
  teamMembers: DocsTeamMember[];
}

export interface DocsLiveMetrics {
  brandsCount: number;
  genericsCount: number;
  pharmaciesCount: number;
  stockChecksCount: number;
  specialistsCount: number;
  clinicsCount: number;
  caseSheetsCount: number;
  primaryAiModel: string;
  aiCascadeModels: string[];
  syncedAt: string;
  source: 'supabase_live' | 'hybrid_catalog';
}

export interface DocsPortalRow {
  id: string;
  is_enabled: boolean;
  bypass_schedule: boolean;
  schedule_start: string;
  schedule_end: string;
  admin_pin: string;
  team_name: string;
  team_members: DocsTeamMember[];
  sections: DocsSectionItem[];
  draft_sections: DocsSectionItem[] | null;
  versions: DocsVersionSnapshot[];
  updated_at: string;
}

export type DocsAccessStatusReason =
  | 'PUBLIC_OVERRIDE_ACTIVE'
  | 'PUBLIC_WITHIN_SCHEDULE'
  | 'LOCKED_DISABLED_BY_ADMIN'
  | 'LOCKED_BEFORE_SCHEDULE'
  | 'LOCKED_AFTER_SCHEDULE';

export interface DocsAccessEvaluation {
  isPubliclyAccessible: boolean;
  reason: DocsAccessStatusReason;
  statusLabel: string;
  formattedWindow: string;
  scheduleStartIso: string;
  scheduleEndIso: string;
  evaluatedAtIso: string;
}

export const DEFAULT_TEAM_NAME = 'The Huslers';

export const DEFAULT_TEAM_MEMBERS: DocsTeamMember[] = [
  {
    id: 'member-azmayeen',
    fullName: 'Md. Azmayeen Fayekh',
    role: 'Team Lead & Full-Stack AI Architect',
    email: 'fayekh7565@gmail.com',
    avatarUrl: '',
    bio: 'Leads full-stack clinical systems architecture, Gemini 4 Hydrogen multimodal extraction pipelines, deterministic PostgreSQL safety verification, and product design.',
  },
  {
    id: 'member-ashiqur',
    fullName: 'Ashiqur Rahman',
    role: 'Co-Builder & Product Systems Engineer',
    email: 'ashiqurrahmansamin@gmail.com',
    avatarUrl: '',
    bio: 'Builds real-time neighborhood pharmacy radar workflows, nationwide specialist directory routing, offline IndexedDB resilience, and patient experience flows.',
  },
];

export const DEFAULT_DOCS_SECTIONS: DocsSectionItem[] = [
  // =========================================================================
  // PART A: Y COMBINATOR–STYLE PITCH DECK (SLIDES 01 - 12)
  // =========================================================================
  {
    id: 'pitch-problem',
    code: '01',
    category: 'PITCH_DECK',
    title: '01. Problem',
    subtitle:
      'High-volume 3-minute chamber visits, cursive prescriptions, and LASA dispensing errors across Bangladesh',
    summary:
      'In Bangladesh, physicians often see 60–100+ outpatients per evening in 3-minute consultations. Patients leave with handwritten cursive prescriptions choosing from 24,000+ commercial brand names—creating severe verification and communication gaps at retail pharmacy counters.',
    bullets: [
      'Look-Alike Sound-Alike (LASA) Dispensing Errors: Retail counters confuse cursive brand names such as Seclo 20mg (Omeprazole for gastric ulcer) with Secrin 2mg (Glimepiride for diabetes, causing life-threatening hypoglycemia).',
      'Unchecked Lab & Comorbidity Contraindications: Potent NSAIDs like Rolac / Torad (Ketorolac 10mg) are dispensed to patients with elevated Serum Creatinine (CKD) or active asthma.',
      'Off-Label Panic & Non-Adherence: Patients stop taking prescribed medicines like Tryptin 10mg (Amitriptyline prescribed for migraine prophylaxis) when they search online and read it is an antidepressant.',
      'Zero Local Pharmacy Stock Visibility: Caregivers walk from counter to counter at night searching for urgent antibiotics or cardiac medicines without knowing which nearby pharmacy has stock.',
    ],
    tags: ['Pitch Deck', 'Problem', 'LASA Safety', 'Bangladesh Healthcare'],
  },
  {
    id: 'pitch-solution',
    code: '02',
    category: 'PITCH_DECK',
    title: '02. Solution',
    subtitle:
      'NirnoyDx — The zero-cost clinical verification & pharmacy stock layer for patients in Bangladesh',
    summary:
      'NirnoyDx bridges patients, doctors, and neighborhood pharmacies across four connected workflows—turning cluttered symptoms and cursive prescriptions into verified clinical clarity.',
    bullets: [
      'Step 1 — Unified Symptom, Photo & Lab Check-Up: Patients describe symptoms in Bangla or English and upload up to 5 photos (affected skin/eye area + lab reports) with an optional 8-second silent camera check.',
      'Step 2 — 10-Second MBBS Doctor Case Sheet: Adaptive 3-round clinical interview compiles a structured 1-page medical case sheet (Presenting Complaints, HPI prose, Comorbidities, Medication Adherence, and Suggested Workup) that doctors can scan in 10 seconds.',
      'Step 3 — Verified Specialist & Clinic Routing: Automatically routes patients to the right specialist and hospital chamber across all 8 Divisions and 64 Districts of Bangladesh.',
      'Step 4 — Prescription Verification & Nearby Pharmacy Stock Radar: Cross-checks dispensed medicine strips against the doctor’s prescription, patient allergies, and lab biomarkers, then pings open pharmacies within 1–5 km.',
    ],
    tags: ['Pitch Deck', 'Solution', '4-Step Workflow', 'Patient Safety'],
    routeLink: {
      label: 'Launch Prescription Verifier',
      href: '/',
    },
  },
  {
    id: 'pitch-why-now',
    code: '03',
    category: 'PITCH_DECK',
    title: '03. Why Now',
    subtitle:
      'Convergence of nationwide mobile adoption, DGDA digital indexing, and fast multimodal reasoning',
    summary:
      'Three structural shifts make real-time clinical verification viable across Bangladesh today at zero cost to patients.',
    bullets: [
      'Mobile-First Healthcare Access: Over 130M+ mobile internet connections across urban and semi-urban Bangladesh allow patients and pharmacy counters to interact instantly via lightweight web and Android PWAs.',
      'Multimodal Clinical Vision (Gemini 4 Hydrogen): New high-reasoning free-tier multimodal models can cross-reference left-margin clinical notes (C/C, O/E, Dx, Ix) to disambiguate messy right-column Rx handwriting.',
      'Standardized Generic & Brand Mapping: Connecting 21,480+ commercial Bangladeshi brands to ~1,800 canonical generics enables deterministic generic-equivalence and price transparency.',
    ],
    tags: ['Pitch Deck', 'Why Now', 'Gemini 4 Hydrogen', 'Mobile Health'],
  },
  {
    id: 'pitch-demo',
    code: '04',
    category: 'PITCH_DECK',
    title: '04. Product Demo & Core Workflows',
    subtitle:
      'Four production workflows live today across Web and Android (Capacitor)',
    summary:
      'Every module in NirnoyDx is live, bilingual (Bangla + English), and resilient to offline drops and low-end mobile cameras.',
    bullets: [
      'Workflow 1 — Prescription & Strip Verifier (/): Upload up to 12 photos of prescriptions, dispensed medicine strips, and lab reports; receive instant Exact Match, Safe Generic Swap, Dosage Mismatch, or Contraindication alerts.',
      'Workflow 2 — Adaptive Check-Up & Doctor Case Sheet (/triage): 3-round clinical history interview that generates a printable/image-exportable MBBS Doctor Case Sheet and QR/Share Code.',
      'Workflow 3 — 21,480+ Medicine & Price Directory (/medicines): Phonetic and typo-tolerant search (handling K/C, S/C, J/G/Z confusions) with DGDA unit prices and verified same-generic alternatives.',
      'Workflow 4 — Nearby Pharmacy Stock Radar & Partner Counter Mode: 1-tap stock ping to open pharmacies within 1–5 km and a 4-button counter console for pharmacists using pre-issued NDX-XXXX Partner IDs.',
    ],
    tags: ['Pitch Deck', 'Product Demo', 'Live Workflows'],
    routeLink: {
      label: 'Try Check-Up & Case Sheet',
      href: '/triage',
    },
  },
  {
    id: 'pitch-market',
    code: '05',
    category: 'PITCH_DECK',
    title: '05. Market Opportunity',
    subtitle:
      'Serving millions of daily outpatient visits and retail medicine transactions across 8 divisions',
    summary:
      'Bangladesh represents one of the highest out-of-pocket retail pharmaceutical markets in South Asia, with over 70% of healthcare expenditure spent directly on medicines and diagnostics.',
    bullets: [
      '150,000+ Retail Pharmacies: Neighborhood medicine counters serve as the primary healthcare touchpoint across all 64 districts of Bangladesh.',
      'Millions of Daily Prescriptions: Outpatient chambers in medical college hubs (Dhaka, Rajshahi, Chattogram, Sylhet, Khulna, Rangpur, Barishal, Mymensingh) generate millions of handwritten prescriptions every week.',
      'Family Caregiver Adoption: A single household account manages safety profiles for children, adults, and elderly parents with chronic kidney, cardiac, diabetes, or asthma conditions.',
    ],
    tags: ['Pitch Deck', 'Market Size', '8 Divisions', 'Retail Pharmacy'],
  },
  {
    id: 'pitch-business-model',
    code: '06',
    category: 'PITCH_DECK',
    title: '06. Business Model',
    subtitle:
      '100% free for patients; B2B SaaS and verified visibility tier for pharmacies & diagnostic clinics',
    summary:
      'Patient safety verification and symptom preparation remain permanently free, driving high organic patient volume that powers B2B pharmacy and clinic subscriptions.',
    bullets: [
      'Patient Layer (Free Forever): Zero-cost prescription verification, MBBS case sheet generation, medicine price lookup, and nearby stock pings.',
      'Partner Pharmacy Tier (B2B SaaS): Verified neighborhood pharmacies subscribe for priority placement in high-intent 1–5 km patient stock pings, analytics on local demand, and automated stock TTL management.',
      'Diagnostic & Chamber Integration: Featured chamber scheduling, verified clinic directory badges, and digital intake sheet handoff for private diagnostic centers.',
    ],
    tags: ['Pitch Deck', 'Business Model', 'B2B SaaS', 'Zero-Cost Patient Layer'],
  },
  {
    id: 'pitch-traction',
    code: '07',
    category: 'PITCH_DECK',
    title: '07. Traction (Live-Synced)',
    subtitle:
      'Continuously synced production database metrics from Supabase PostgreSQL',
    summary:
      'NirnoyDx is backed by a live production dataset covering Bangladesh’s pharmaceutical catalog, specialist chambers, and partner pharmacy radar nodes.',
    bullets: [
      '21,480+ Indexed Bangladeshi Commercial Brands mapped to ~1,800 canonical generic monographs with structured renal, hepatic, asthma, and pregnancy safety flags.',
      'All 8 Divisions & 64 Districts covered for specialist physician and hospital routing with multi-step fallback resilience.',
      'Live Pre-Issued Partner Pharmacies (NDX-XXXX) with real-time Supabase Postgres Changes + 15s hybrid polling and Adaptive Anti-Spam TTL caching.',
      '53+ Automated Deterministic Unit Tests covering clinical audit rules, phonetic drug matching, Haversine radar math, and 3.2 MB media preprocessing guards.',
    ],
    tags: ['Pitch Deck', 'Traction', 'Supabase Live Metrics'],
  },
  {
    id: 'pitch-competition',
    code: '08',
    category: 'PITCH_DECK',
    title: '08. Competition',
    subtitle:
      'Why static drug indexes, telemedicine apps, and delivery e-pharmacies miss the chamber-to-counter gap',
    summary:
      'Existing health tools in Bangladesh operate in isolated silos and fail to verify what happens between the doctor’s pen and the pharmacist’s shelf.',
    bullets: [
      'Static Medicine Index Apps (e.g., MedEx / DIMS): Built for doctors/students to look up exact spellings; have zero prescription camera vision, zero LASA strip cross-checking, and no patient comorbidity alerts.',
      'Telemedicine Apps: Attempt to replace in-person specialist visits with video calls, whereas 95%+ of Bangladeshi patients prefer visiting trusted local chamber specialists—NirnoyDx prepares a 10-second MBBS Case Sheet for that exact visit.',
      'Delivery E-Pharmacies: Require 12–48 hours for courier delivery in major cities; when a child has a 103°F fever at 10 PM, families need immediate stock confirmation at an open pharmacy within 1 km.',
    ],
    tags: ['Pitch Deck', 'Competition', 'Market Positioning'],
  },
  {
    id: 'pitch-advantage',
    code: '09',
    category: 'PITCH_DECK',
    title: '09. Unique Advantage',
    subtitle:
      'Clinical-Prior Vision Decoding + Deterministic pg_trgm Safety + Anti-Spam Pharmacy TTL Cache',
    summary:
      'NirnoyDx combines probabilistic multimodal vision with strict, zero-hallucination deterministic database verification.',
    bullets: [
      'Left-Margin Clinical-Prior OCR: Reads the physician’s left-column notes (C/C, O/E, Dx, Ix) first to constrain right-column Rx cursive decoding—preventing dangerous LASA misreads.',
      'Self-Healing Foil Generic Loop: When a brand-new Bangladeshi strip is not yet in the brand table, NirnoyDx reads the generic molecule printed on the foil, verifies safety against the canonical generic monograph, and logs the brand to discovered_brands.',
      'Phonetic & Typo-Tolerant Search Engine: Handles Bangladeshi pronunciation confusions (K/C like Seklo→Seclo, S/C like Sef-3→Cef-3, G/J/Z like Serjel→Sergel, X/KS like Makspro→Maxpro).',
      'Adaptive Anti-Spam TTL Cache: Protects busy pharmacists by caching Enough Stock for 6 hours, Low Stock for 25 minutes, and Out of Stock for 8 hours—answering repeat patient pings in 0ms without interrupting the counter.',
    ],
    tags: ['Pitch Deck', 'Unique Advantage', 'Defensibility', 'pg_trgm'],
  },
  {
    id: 'pitch-gtm',
    code: '10',
    category: 'PITCH_DECK',
    title: '10. Go-To-Market Strategy',
    subtitle:
      'Medical college hub rollout (Rajshahi & Dhaka) via pre-issued Partner IDs and printable doctor case sheets',
    summary:
      'Our distribution loop grows organically through two high-frequency physical artifacts: pre-issued pharmacy counter cards and patient-carried MBBS Case Sheets.',
    bullets: [
      'Phase 1 — Medical College Hospital Hubs: Onboard dense clusters of retail pharmacies around Rajshahi Medical College (Laxmipur / Shaheb Bazar) and Dhaka (Dhanmondi / Shahbagh) using zero-signup pre-issued Partner IDs (NDX-1001+ + 6-digit PIN).',
      'Viral Doctor Chamber Loop: Patients bring printed or phone-screen NirnoyDx MBBS Case Sheets into consultations—doctors see structured HPI and vitals in 10 seconds and recommend the app to subsequent patients.',
      'Zero-Friction Pharmacist Onboarding: Pharmacists log in with their pre-issued ID, tap "Set Shop GPS Location" once, and answer patient pings with a single tap.',
    ],
    tags: ['Pitch Deck', 'Go-To-Market', 'Rajshahi & Dhaka', 'Partner Network'],
  },
  {
    id: 'pitch-team',
    code: '11',
    category: 'PITCH_DECK',
    title: '11. Team — The Huslers',
    subtitle:
      'Engineers building clinical-grade healthcare infrastructure for Bangladesh',
    summary:
      'Built by The Huslers—combining full-stack AI systems architecture, deterministic clinical safety engineering, and real-time geospatial product design.',
    bullets: [
      'Md. Azmayeen Fayekh — Team Lead & Full-Stack AI Architect (fayekh7565@gmail.com)',
      'Ashiqur Rahman — Co-Builder & Product Systems Engineer (ashiqurrahmansamin@gmail.com)',
    ],
    tags: ['Pitch Deck', 'Team', 'The Huslers'],
  },
  {
    id: 'pitch-vision',
    code: '12',
    category: 'PITCH_DECK',
    title: '12. Vision',
    subtitle:
      'The standard clinical safety and medicine access layer across Bangladesh',
    summary:
      'Our long-term vision is to eliminate preventable medication errors and connect every household, doctor’s chamber, and neighborhood pharmacy in Bangladesh on one trusted, zero-cost safety network.',
    bullets: [
      'Zero Preventable Dispensing Errors: Every prescription and dispensed strip verified for generic accuracy, dosage schedule (1+0+1), and organ safety before the first tablet is swallowed.',
      'Prepared Consultations Everywhere: Every 3-minute outpatient visit starts with a clear, structured MBBS Case Sheet so doctors spend time healing rather than decoding.',
      'Connected Neighborhood Pharmacies: Instant stock transparency across all 64 districts without waiting days for courier delivery.',
    ],
    tags: ['Pitch Deck', 'Vision', 'Future of Healthcare'],
  },

  // =========================================================================
  // PART B: ENGINEERING & TECHNICAL DOCUMENTATION (SECTIONS B - O)
  // =========================================================================
  {
    id: 'doc-b-overview',
    code: 'B',
    category: 'TECH_DOCS',
    title: 'B. Product Overview',
    subtitle:
      'Target user personas and end-to-end clinical & dispensing use cases',
    summary:
      'NirnoyDx is architected for four interconnected stakeholders in the Bangladeshi outpatient ecosystem, ensuring zero technical jargon on patient screens and clinical precision on physician outputs.',
    bullets: [
      'Patients & Chronic Care Users: Verify dispensed pharmacy strips against handwritten prescriptions, check plain-language Bangla/English dosing schedules (১+০+১ খাবার আগে/পরে), and screen symptoms before chamber visits.',
      'Family Caregivers: Maintain multi-member safety profiles (children, pregnant mothers, elderly parents with CKD, hypertension, diabetes, or drug allergies) stored privately on-device.',
      'Chamber Physicians (MBBS / FCPS / MD): Receive a standardized 1-page clinical case sheet with chronological Presenting Complaints, MBBS HPI prose, positive/negative system review, and drug allergy history.',
      'Neighborhood Pharmacists: Use Partner Counter Mode (NDX-XXXX) to respond to nearby patient medicine requests in 1 tap (Enough Stock, Low Stock, Out of Stock, or Same-Generic Alternative) with a Mistake Undo safeguard.',
    ],
    tags: ['Tech Docs', 'Product Overview', 'User Personas'],
  },
  {
    id: 'doc-c-matrix',
    code: 'C',
    category: 'TECH_DOCS',
    title: 'C. Feature Matrix',
    subtitle:
      'Live production status across all core NirnoyDx clinical and geospatial subsystems',
    summary:
      'All four core pillars and supporting resilience layers are deployed and verified in production.',
    bullets: [
      'Prescription & Medicine Strip Verifier (/): Live — Up to 12 photos, 5ms Canvas quality pre-check, LASA detection, organ contraindication audit, cut-strip "Needs Confirmation" safeguard.',
      'Unified Check-Up & MBBS Case Sheet Engine (/triage): Live — Symptom text/voice + up to 5 photos + conditional 8s silent video check, 3-round hard cap, emergency red-flag short-circuit, PDF/PNG/Share Code export.',
      'Nationwide Doctor & Clinic Directory (/triage & /api/doctor-bangladesh): Active — All 8 Divisions & 64 Districts, multi-step specialty/city fallback cascade, OSM Overpass coordinates, GPS denial graceful fallback.',
      'Nearby Pharmacy Stock Radar (/medicines & /api/pharmacy-radar): Live — Auto-expanding radius (1 km → 3 km → 5 km), 3-minute no-reply direct call fallback, Supabase Realtime + 15s hybrid polling, Adaptive Anti-Spam TTL cache.',
    ],
    tags: ['Tech Docs', 'Feature Matrix', 'System Status'],
  },
  {
    id: 'doc-d-architecture',
    code: 'D',
    category: 'TECH_DOCS',
    title: 'D. System Architecture',
    subtitle:
      'End-to-end layered architecture from browser Canvas & IndexedDB to Gemini 4 Hydrogen and Supabase PostgreSQL',
    summary:
      'NirnoyDx uses a local-first client layer paired with stateless Next.js API routes, a 5-tier Gemini model rotation cascade, and a deterministic Supabase PostgreSQL verification layer.',
    bullets: [
      'Client Layer (Next.js App Router + React 19): Runs 5ms HTML5 Canvas Laplacian blur & glare detection, 1024px WebP compression (< 3.2 MB payload guard), and IndexedDB offline vault (nirnoydx_offline_db).',
      'API Gateway Layer (Next.js Route Handlers): Stateless endpoints (/api/verify, /api/clinical-triage, /api/medicines, /api/doctor-bangladesh, /api/pharmacy-radar, /api/docs) with strict payload and schema validation.',
      'Multimodal AI & Enrichment Layer: Gemini 4 Hydrogen primary model with automatic 5-tier free model fallback, paired with live doctorbangladesh.com HTML parsing and OpenStreetMap Overpass geocoding.',
      'Deterministic Data & Realtime Layer (Supabase PostgreSQL): 21,480+ brands, ~1,800 generics, pg_trgm trigram RPC (match_bd_medicine), SECURITY DEFINER pharmacy RPCs, and Supabase Realtime postgres_changes.',
    ],
    tags: ['Tech Docs', 'Architecture', 'Diagram'],
  },
  {
    id: 'doc-e-dataflow',
    code: 'E',
    category: 'TECH_DOCS',
    title: 'E. Clinical & Dispensing Data Flow',
    subtitle:
      'Deterministic 5-stage pipeline from raw patient upload to verified clinical output',
    summary:
      'Every patient interaction passes through five sequential validation gates so probabilistic AI extraction is always anchored by deterministic medical rules.',
    bullets: [
      'Stage 1 — Client Pre-Check (5ms): Validates image sharpness (Laplacian variance >= 75), lighting (mean luminance >= 42), and foil glare before compressing to 1024px WebP under the 3.2 MB payload ceiling.',
      'Stage 2 — Clinical-Prior Multimodal Extraction: Gemini 4 Hydrogen extracts left-margin clinical notes (C/C, O/E, Dx, Ix), right-column Rx medicines, dispensed strip text, and lab biomarkers under a strict JSON responseSchema.',
      'Stage 3 — Deterministic Database Resolution: Resolves extracted brands against 21,480+ Supabase brands via pg_trgm similarity and phonetic normalization, or triggers the Self-Healing Foil Generic loop.',
      'Stage 4 — Safety & Contraindication Engine: Cross-checks resolved generic safety_rules (renal, hepatic, asthma, pregnancy, max daily dose) against the active patient profile and extracted lab values (e.g., Serum Creatinine, SGPT).',
      'Stage 5 — Actionable Output & Sync: Renders the color-coded Verdict Dashboard or 1-page MBBS Doctor Case Sheet, persists to local IndexedDB, and enables 1-tap Nearby Pharmacy Stock Radar pings.',
    ],
    tags: ['Tech Docs', 'Data Flow', 'Pipeline'],
  },
  {
    id: 'doc-f-stack',
    code: 'F',
    category: 'TECH_DOCS',
    title: 'F. Technology Stack',
    subtitle:
      'Production-grade, zero-cost full-stack architecture built for speed and reliability in Bangladesh',
    summary:
      'Every dependency in NirnoyDx is selected to maximize clinical reliability, mobile performance on budget Android devices, and zero-cost scalability.',
    bullets: [
      'Frontend Framework: Next.js (App Router), React 19, TypeScript 5.9, Tailwind CSS v4 (@tailwindcss/postcss), Framer Motion / Motion for 60fps compositor animations, Lucide React icons.',
      'Typography & Localization: Bilingual typography pairing Latin geometric sans with Nikosh Bangla Web Font (size-adjust: 112% and tabular-nums on all numeric metrics).',
      'AI & Multimodal SDK: Official @google/genai SDK with centralized generateWithFallback helper (gemini-4-hydrogen → gemini-3.8-flash → gemini-3.6-flash → gemini-3.5-flash-lite → gemini-3.1-flash-lite).',
      'Database & Realtime Backend: Supabase (@supabase/supabase-js) PostgreSQL with pg_trgm extension, Row-Level Security (RLS), SECURITY DEFINER RPCs, and Supabase Realtime WebSockets.',
      'Geospatial & Offline Storage: Leaflet + OpenStreetMap tiles & Overpass API for Bangladesh hospital/pharmacy mapping; native browser IndexedDB + sessionStorage for offline persistence.',
    ],
    tags: ['Tech Docs', 'Tech Stack', 'Next.js', 'Supabase', 'Gemini 4 Hydrogen'],
  },
  {
    id: 'doc-g-api',
    code: 'G',
    category: 'TECH_DOCS',
    title: 'G. API Documentation',
    subtitle:
      'Structured REST & RPC endpoint reference for all NirnoyDx backend services',
    summary:
      'All server-side routes enforce JSON schema validation, graceful offline/fallback degradation, and strict credential redaction.',
    bullets: [
      'POST /api/verify — Multimodal prescription, medicine strip, and lab report verification against patient profile and 21,480+ BD medicine catalog.',
      'POST /api/clinical-triage — Adaptive 3-round clinical history interview, emergency red-flag short-circuit, and MBBS Doctor Case Sheet generator.',
      'GET /api/medicines — Paginated, phonetic & typo-tolerant medicine explorer with category filters, pg_trgm RPC matching, and same-generic alternatives.',
      'GET /api/doctor-bangladesh — Live specialist & hospital chamber discovery across all 8 Divisions and 64 Districts with multi-step fallback cascade.',
      'GET & POST /api/pharmacy-radar — Haversine nearby pharmacy stock radar (1 km → 3 km → 5 km auto-expansion), patient stock ping, and Partner PIN authentication.',
      'GET & POST /api/docs — Public schedule/access evaluation, live Supabase table row counters, and Admin PIN–protected portal management.',
    ],
    tags: ['Tech Docs', 'API Reference', 'REST Endpoints'],
  },
  {
    id: 'doc-h-data',
    code: 'H',
    category: 'TECH_DOCS',
    title: 'H. Data Layer & Self-Healing Catalog',
    subtitle:
      '21,480+ DGDA-aligned brands, ~1,800 generics, self-healing foil loop, and local-first IndexedDB privacy',
    summary:
      'NirnoyDx separates public clinical reference data (stored in Supabase PostgreSQL) from private family health records (stored locally in on-device IndexedDB).',
    bullets: [
      'Canonical Generics Table (generics): ~1,800 active pharmaceutical ingredients with structured indication, dosage, contraindications, side effects, off-label uses, and deterministic safety_rules JSONB.',
      'Commercial Brands Table (brands): 21,480+ Bangladeshi brand entries linked via generic_id with normalized dosage strengths (500mg, 5mg+20mg), dosage forms, manufacturers, and DGDA unit pricing.',
      'Self-Healing Foil Layer (discovered_brands): Automatically captures newly launched commercial brands from physical strip packaging by resolving their printed generic molecule and logging the brand for catalog enrichment.',
      'Local-First Patient Privacy (nirnoydx_offline_db): Family profiles, chronic conditions, allergies, and past verification reports are stored in browser IndexedDB (capped at 50 recent verdicts) alongside 30+ pre-seeded emergency medicines.',
    ],
    tags: ['Tech Docs', 'Data Layer', 'PostgreSQL', 'IndexedDB'],
  },
  {
    id: 'doc-i-ai',
    code: 'I',
    category: 'TECH_DOCS',
    title: 'I. AI Layer & Safety Guardrails',
    subtitle:
      'Gemini 4 Hydrogen 5-tier cascade, Clinical-Prior CoT prompting, and zero-guess handwriting rules',
    summary:
      'Our AI layer is engineered to never guess illegible handwriting, never fabricate clinical history, and never fail when a single model tier hits rate limits.',
    bullets: [
      '5-Tier Free Model Cascade: Automatically rotates across gemini-4-hydrogen → gemini-3.8-flash → gemini-3.6-flash → gemini-3.5-flash-lite → gemini-3.1-flash-lite on HTTP 429/503 errors.',
      'Gemini 4 Hydrogen Compatibility Guard: Strips legacy sampling parameters (temperature, topP, topK), preserves full 65,536 synchronous token headroom, and adapts thinkingLevel ("high" for prescription OCR, "medium" for Round 0 triage, "low" for follow-up rounds).',
      'Contrastive LASA Disambiguation: Explicitly prompts the vision model to inspect left-margin clinical notes (C/C, Dx, Ix) before resolving look-alike cursive brands (Seclo vs Secrin, Napa vs Napro, Losectil vs Lasix).',
      'Anti-Hallucination & Cut-Strip Safeguard: Marks half-cut strips or low-confidence handwriting (< 0.78) with a "Needs Confirmation" badge and explicitly discloses unasked history items on the Doctor Case Sheet.',
    ],
    tags: ['Tech Docs', 'AI Layer', 'Gemini 4 Hydrogen', 'Guardrails'],
  },
  {
    id: 'doc-j-roadmap',
    code: 'J',
    category: 'TECH_DOCS',
    title: 'J. Product Roadmap',
    subtitle:
      'Phased execution from live patient & pharmacy verification to nationwide clinic EMR handoff',
    summary:
      'Our roadmap focuses on deepening neighborhood pharmacy density and streamlining the doctor chamber handoff across Bangladesh.',
    bullets: [
      'Short-Term (Completed & Live): Multimodal Prescription/Strip Verifier, 3-Round Adaptive Check-Up & MBBS Case Sheet Engine, 21,480+ Phonetic Medicine Directory, Nearby Pharmacy Stock Radar, and Live /docs Showcase.',
      'Mid-Term (Q3–Q4 2026): Expand pre-issued NDX-XXXX Partner Pharmacy clusters across all 8 divisional medical college hubs; ship native Android Capacitor APK with offline voice-to-Bangla symptom entry.',
      'Long-Term (2027+): Direct QR/Share-Code intake integration with private hospital chamber software and diagnostic lab reporting systems across Bangladesh.',
    ],
    tags: ['Tech Docs', 'Roadmap', 'Milestones'],
  },
  {
    id: 'doc-k-performance',
    code: 'K',
    category: 'TECH_DOCS',
    title: 'K. Performance & Scalability',
    subtitle:
      'Sub-10ms client quality filtering, GIN trigram indexing, and Adaptive Anti-Spam TTL caching',
    summary:
      'Engineered for low-bandwidth 3G/4G mobile connections and busy retail pharmacy counters.',
    bullets: [
      '5ms Client-Side Image Quality Gate: Rejects blurry (Laplacian variance < 75), dark (mean luminance < 42), or foil-glare images on-device in 5ms before wasting mobile data or AI tokens.',
      '3.2 MB Combined Payload Ceiling: Compresses photos to 1024px WebP and caps optional 8s silent video checks at 480p low bitrate to prevent HTTP 413 payload errors on serverless functions.',
      'PostgreSQL GIN Trigram Indexing: Executes fuzzy brand and generic lookups across 21,480+ rows in < 15ms via match_bd_medicine RPC.',
      'Adaptive Anti-Spam TTL Cache: Caches pharmacy stock responses (6h for Enough/Alternative, 25m for Low Stock, 8h for Out of Stock, 15m for Pending) so 100 patients searching for Napa Extend only trigger 1 pharmacist tap.',
    ],
    tags: ['Tech Docs', 'Performance', 'Scalability', 'TTL Cache'],
  },
  {
    id: 'doc-l-security',
    code: 'L',
    category: 'TECH_DOCS',
    title: 'L. Security & Privacy Architecture',
    subtitle:
      'Row-Level Security, SECURITY DEFINER PIN redaction, Admin PIN access control, and local-first patient data',
    summary:
      'Security is enforced at the database RPC level, API gateway level, and client storage boundary.',
    bullets: [
      'Zero Secret Exposure on Client: All Gemini API keys and Supabase service-role credentials remain strictly server-side; pharmacy secret_pin and docs admin_pin are stripped before any JSON response leaves the server.',
      'SECURITY DEFINER PostgreSQL RPCs: Mutations to pharmacy stock (ping_pharmacy_stock, respond_pharmacy_stock) and partner onboarding (verify_pharmacy_partner) execute inside hardened PostgreSQL functions that verify partner_code + secret_pin.',
      'Schedule & Admin PIN Gate on /docs: Public access to /docs is governed by public.docs_portal (is_enabled, bypass_schedule, schedule_start, schedule_end) and protected by server-verified admin_pin.',
      'On-Device Patient Confidentiality: Personal health profiles, allergies, and medication histories reside in local IndexedDB rather than a centralized cloud user table.',
    ],
    tags: ['Tech Docs', 'Security', 'RLS', 'Privacy'],
  },
  {
    id: 'doc-m-analytics',
    code: 'M',
    category: 'TECH_DOCS',
    title: 'M. Live System Analytics & Telemetry',
    subtitle:
      'Real-time operational KPIs synced from Supabase PostgreSQL and the AI model router',
    summary:
      'Monitors live catalog coverage, partner pharmacy stock activity, specialist directory indexing, and generated clinical case sheets.',
    bullets: [
      'Catalog Coverage: 21,480+ indexed Bangladeshi brands and 1,812+ canonical generics.',
      'Pharmacy Radar Activity: Real-time tracking of active partner pharmacies and live/cached stock verification entries.',
      'Clinical Routing & Case Sheets: Tracks indexed specialist physicians, hospital chambers across 64 districts, and generated MBBS Doctor Case Sheets.',
    ],
    tags: ['Tech Docs', 'Analytics', 'Live KPIs'],
  },
  {
    id: 'doc-n-contributors',
    code: 'N',
    category: 'TECH_DOCS',
    title: 'N. Team & Engineering Contributors',
    subtitle:
      'Core architecture, clinical engine, and product systems contributors — The Huslers',
    summary:
      'NirnoyDx is designed, architected, and maintained by The Huslers.',
    bullets: [
      'Md. Azmayeen Fayekh (Team Lead & Full-Stack AI Architect — fayekh7565@gmail.com): Multimodal Gemini 4 Hydrogen integration, deterministic clinical audit engine, MBBS history state machine, and UI system.',
      'Ashiqur Rahman (Co-Builder & Product Systems Engineer — ashiqurrahmansamin@gmail.com): Nearby Pharmacy Stock Radar, nationwide specialist & clinic routing engine, offline IndexedDB vault, and QA verification.',
    ],
    tags: ['Tech Docs', 'Contributors', 'The Huslers'],
  },
  {
    id: 'doc-o-changelog',
    code: 'O',
    category: 'TECH_DOCS',
    title: 'O. Changelog & Release History',
    subtitle:
      'Evolution of NirnoyDx from v1.0 Prescription Verifier to v2.5 Gemini 4 Hydrogen & Live /docs Portal',
    summary:
      'Chronological engineering release log tracking major clinical, geospatial, and AI upgrades.',
    bullets: [
      'v2.5 (Current) — Gemini 4 Hydrogen 5-Tier Cascade, Phonetic Medicine Search (K/C, S/C, G/J/Z), Edge-Case Hardening (<3.2 MB guard, Cut-Strip badge, 3-min Pharmacy Call Fallback), and Standalone /docs Portal.',
      'v2.0 — Unified Multimodal Check-Up Tab (Symptom + Multi-Photo + Conditional 8s Silent Video), Required vs. Optional MBBS History Rules, and 10-Second Doctor Case Sheet (PDF / PNG / Share Code).',
      'v1.5 — Nearby Pharmacy Stock Radar (Auto-Expanding 1 km → 3 km → 5 km Radius), Pre-Issued Partner Counter Mode (NDX-XXXX), and Adaptive Anti-Spam TTL Cache.',
      'v1.0 — Core Prescription vs. Dispensed Medicine Strip Verifier, 21,480+ Bangladesh DGDA Medicine & Price Directory, and Local-First Family Safety Profiles.',
    ],
    tags: ['Tech Docs', 'Changelog', 'Release Notes'],
  },
];

export const DOCS_API_ENDPOINT_SPECS: DocsEndpointSpec[] = [
  {
    method: 'POST',
    path: '/api/verify',
    auth: 'Public (Server-side Gemini & Supabase keys)',
    summary:
      'Cross-checks uploaded prescription photos, dispensed medicine strips, and lab reports against patient profile & 21,480+ BD medicines.',
    requestParams:
      '{ images: [{ id, base64Data, mimeType }], voiceAudio?, symptomsText?, patientProfile?, language: "bn" | "en" }',
    responseShape:
      '{ overallStatus, overallSafetyVerdict, auditItems: DispensingAuditItem[], labFindings, clinicalAlerts, meta: { modelUsed } }',
  },
  {
    method: 'POST',
    path: '/api/clinical-triage',
    auth: 'Public (Server-side Gemini & Supabase keys)',
    summary:
      'Executes Round 0 entity extraction, up to 3 adaptive MBBS history rounds, red-flag short-circuiting, and generates the Doctor Case Sheet.',
    requestParams:
      '{ sessionState, symptomText, photos, silentVideo?, roundAnswers, memberProfile, respondentRelationship, language }',
    responseShape:
      '{ status: "NEEDS_FOLLOWUP" | "COMPLETED", questions?, result?: { urgencyLevel, caseSheet, specialistRouting }, modelUsed }',
  },
  {
    method: 'GET',
    path: '/api/medicines',
    auth: 'Public',
    summary:
      'Searches 21,480+ Bangladeshi brands and ~1,800 generics with phonetic/typo tolerance (K/C, S/C, G/J/Z, X/KS) and category filtering.',
    requestParams: '?q=<query>&category=ALL|GASTRIC|FEVER_PAIN|ANTIBIOTIC|HIGH_BP|DIABETES|ALLERGY_ASTHMA&page=1&limit=36',
    responseShape:
      '{ medicines: MedicineExplorerItem[], totalCount: number, page: number, hasMore: boolean }',
  },
  {
    method: 'GET',
    path: '/api/doctor-bangladesh',
    auth: 'Public',
    summary:
      'Resolves verified specialist doctors and hospital chambers across all 8 Divisions and 64 Districts with multi-step fallback cascade.',
    requestParams: '?specialty=<slug>&city=<districtSlug>&lat=<number>&lng=<number>',
    responseShape:
      '{ specialists: SpecialistDoctorItem[], clinics: ClinicDirectoryItem[], effectiveCity, usedFallback, fallbackNote }',
  },
  {
    method: 'POST',
    path: '/api/pharmacy-radar',
    auth: 'Public for PING_STOCK / Partner ID + 6-Digit PIN for VERIFY_PARTNER & RESPOND_STOCK',
    summary:
      'Pings nearby open pharmacies for medicine stock (with Anti-Spam TTL cache) or updates stock status from Partner Counter Mode.',
    requestParams:
      '{ action: "PING_STOCK" | "VERIFY_PARTNER" | "RESPOND_STOCK" | "TOGGLE_OPEN", pharmacyId?, partnerCode?, secretPin?, status? }',
    responseShape:
      '{ ok: true, stockStatus?: PharmacyStockStatusRow, pharmacy?: PublicPharmacy } (secret_pin strictly stripped)',
  },
  {
    method: 'POST',
    path: '/api/docs',
    auth: 'Admin PIN (verified against public.docs_portal.admin_pin)',
    summary:
      'Unlocks /docs Admin Control Panel, toggles visibility/schedule overrides, saves drafts, publishes content versions, and updates team members.',
    requestParams:
      '{ action: "VERIFY_PIN" | "UPDATE_ACCESS" | "SAVE_DRAFT" | "PUBLISH_CONTENT" | "RESTORE_VERSION" | "UPDATE_TEAM", adminPin, ...payload }',
    responseShape:
      '{ ok: true, portal: RedactedDocsPortalRow, access: DocsAccessEvaluation, liveMetrics: DocsLiveMetrics }',
  },
];

export const DOCS_FEATURE_MATRIX_ROWS: DocsFeatureMatrixRow[] = [
  {
    module: 'Prescription & Strip Verifier',
    route: '/',
    status: 'Live',
    capabilities:
      '12-photo upload, left-margin clinical prior OCR, LASA brand swap detection, cut-strip "Needs Confirmation" badge, 1+0+1 schedule table.',
    verificationLayer: 'Gemini 4 Hydrogen + Supabase pg_trgm + Deterministic Safety Rules',
  },
  {
    module: 'Check-Up & MBBS Case Sheet Engine',
    route: '/triage',
    status: 'Live',
    capabilities:
      'Symptom text/voice, up to 5 photos (affected area + reports), conditional 8s silent camera check, 3-round max interview, PDF/PNG/Code export.',
    verificationLayer: 'Required vs. Optional MBBS History Rules + Red-Flag Short-Circuit',
  },
  {
    module: '21,480+ Medicine & Price Directory',
    route: '/medicines',
    status: 'Live',
    capabilities:
      'Phonetic & typo-tolerant search (Seklo→Seclo, Komet→Comet), DGDA unit/strip pricing, contraindications, and same-generic alternatives.',
    verificationLayer: 'Phonetic Normalizer + Damerau-Levenshtein + IndexedDB Offline Vault',
  },
  {
    module: 'Nearby Pharmacy Stock Radar',
    route: '/medicines',
    status: 'Live',
    capabilities:
      'Auto-expanding radius (1 km → 3 km → 5 km), 3-minute no-reply direct call button, Partner Counter Mode (NDX-XXXX), Mistake Undo.',
    verificationLayer: 'Haversine Geolocation + Supabase Realtime + 15s Hybrid Poll + TTL Cache',
  },
  {
    module: 'Nationwide Doctor & Clinic Routing',
    route: '/triage',
    status: 'Active',
    capabilities:
      'All 8 Divisions & 64 Districts, specialty+city → parent specialty → Dhaka fallback cascade, OSM Overpass distances, GPS denial fallback.',
    verificationLayer: 'Live HTML Scraper + Supabase Directory Cache + Curated Roster',
  },
  {
    module: 'Family Safety Profiles & Vault',
    route: '/profiles',
    status: 'Live',
    capabilities:
      'Multi-member chronic conditions, drug allergies (rash vs. GI upset), regular inhalers/drops/creams, and offline verification history.',
    verificationLayer: 'Local-First Browser IndexedDB (nirnoydx_offline_db)',
  },
];

export const DOCS_CHANGELOG_ENTRIES: DocsChangelogEntry[] = [
  {
    version: 'v2.5.0',
    releaseDate: 'November 2026',
    title: 'Gemini 4 Hydrogen 5-Tier Cascade, Phonetic Search & Live /docs Portal',
    highlights: [
      'Upgraded primary AI engine to gemini-4-hydrogen with automatic 5-tier free model rotation and adaptive thinkingConfig.',
      'Added phonetic and typo-tolerant medicine search handling K/C, S/C, G/J/Z, X/KS, and PH/F pronunciation confusions.',
      'Hardened all workflows with a 3.2 MB payload guard, irrelevant-photo detection, cut-strip "Needs Confirmation" badges, and PNG image case sheet export.',
      'Launched standalone /docs Y Combinator Pitch Deck, Technical Documentation, and Admin Scheduling Portal backed by public.docs_portal.',
    ],
  },
  {
    version: 'v2.0.0',
    releaseDate: 'October 2026',
    title: 'Unified Multimodal Check-Up & 10-Second MBBS Doctor Case Sheet',
    highlights: [
      'Combined symptom entry, up to 5 medical/skin photos, and conditional 8-second silent camera checks inside the Check-Up tab.',
      'Implemented strict Required vs. Optional clinical history rules (Max 3 rounds, top 2–3 chronological focus, vague-word clarification, and permission gate before saving to profile).',
      'Added 8-Division / 64-District doctorbangladesh.com live specialist and hospital chamber discovery.',
    ],
  },
  {
    version: 'v1.5.0',
    releaseDate: 'August 2026',
    title: 'Nearby Pharmacy Stock Radar & Pre-Issued Partner Counter Mode',
    highlights: [
      'Built Haversine nearby pharmacy stock radar with 1-tap patient stock pings and interactive Leaflet + OpenStreetMap drawer.',
      'Created zero-signup Pharmacy Partner Mode using pre-issued NDX-XXXX Partner IDs and 6-digit PINs.',
      'Engineered Adaptive Anti-Spam TTL Cache (6h Enough / 25m Low / 8h Out) inside PostgreSQL SECURITY DEFINER RPCs.',
    ],
  },
  {
    version: 'v1.0.0',
    releaseDate: 'June 2026',
    title: 'Core Prescription & Dispensed Medicine Strip Verifier',
    highlights: [
      'Launched multi-image prescription vs. physical medicine strip cross-checking with bilingual Bangla/English verdicts.',
      'Indexed 21,480+ Bangladeshi commercial brands and ~1,800 generics with deterministic renal, hepatic, asthma, and pregnancy contraindication rules.',
      'Built local-first IndexedDB offline cache pre-seeded with 30+ emergency Bangladeshi medicines.',
    ],
  },
];

/**
 * Computes clean 2-letter initials from a person's full name (stripping honorifics like "Md." or "Dr.").
 */
export function getInitialsFromName(fullName: string): string {
  const cleaned = (fullName || '')
    .replace(/\b(md\.?|mr\.?|mrs\.?|ms\.?|dr\.?|prof\.?|engr\.?)\b/gi, ' ')
    .replace(/[^a-zA-Z\u0980-\u09FF\s]+/g, ' ')
    .trim();

  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    const rawParts = (fullName || '').trim().split(/\s+/).filter(Boolean);
    if (rawParts.length === 0) return 'NX';
    return rawParts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

/**
 * Evaluates whether `/docs` is publicly viewable based on `public.docs_portal` rules:
 * Publicly viewable ONLY when `is_enabled === true` AND (`bypass_schedule === true` OR `now` is between `schedule_start` and `schedule_end`).
 */
export function evaluateDocsPortalAccess(
  portal: Pick<
    DocsPortalRow,
    'is_enabled' | 'bypass_schedule' | 'schedule_start' | 'schedule_end'
  >,
  nowDate: Date = new Date()
): DocsAccessEvaluation {
  const nowMs = nowDate.getTime();
  const startDate = new Date(portal.schedule_start || '2026-06-10T00:00:00+06:00');
  const endDate = new Date(portal.schedule_end || '2026-06-14T23:59:59+06:00');

  const validStartMs = Number.isFinite(startDate.getTime())
    ? startDate.getTime()
    : new Date('2026-06-10T00:00:00+06:00').getTime();
  const validEndMs = Number.isFinite(endDate.getTime())
    ? endDate.getTime()
    : new Date('2026-06-14T23:59:59+06:00').getTime();

  const fmtOptions: Intl.DateTimeFormatOptions = {
    timeZone: 'Asia/Dhaka',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  };
  const formattedWindow = `${new Date(validStartMs).toLocaleString('en-US', fmtOptions)} → ${new Date(validEndMs).toLocaleString('en-US', fmtOptions)}`;

  if (!portal.is_enabled) {
    return {
      isPubliclyAccessible: false,
      reason: 'LOCKED_DISABLED_BY_ADMIN',
      statusLabel: 'Disabled by Admin',
      formattedWindow,
      scheduleStartIso: new Date(validStartMs).toISOString(),
      scheduleEndIso: new Date(validEndMs).toISOString(),
      evaluatedAtIso: nowDate.toISOString(),
    };
  }

  if (portal.bypass_schedule) {
    return {
      isPubliclyAccessible: true,
      reason: 'PUBLIC_OVERRIDE_ACTIVE',
      statusLabel: 'Live (Instant Override Active)',
      formattedWindow,
      scheduleStartIso: new Date(validStartMs).toISOString(),
      scheduleEndIso: new Date(validEndMs).toISOString(),
      evaluatedAtIso: nowDate.toISOString(),
    };
  }

  if (nowMs >= validStartMs && nowMs <= validEndMs) {
    return {
      isPubliclyAccessible: true,
      reason: 'PUBLIC_WITHIN_SCHEDULE',
      statusLabel: 'Live (Within Scheduled Window)',
      formattedWindow,
      scheduleStartIso: new Date(validStartMs).toISOString(),
      scheduleEndIso: new Date(validEndMs).toISOString(),
      evaluatedAtIso: nowDate.toISOString(),
    };
  }

  if (nowMs < validStartMs) {
    return {
      isPubliclyAccessible: false,
      reason: 'LOCKED_BEFORE_SCHEDULE',
      statusLabel: 'Scheduled Opening Upcoming',
      formattedWindow,
      scheduleStartIso: new Date(validStartMs).toISOString(),
      scheduleEndIso: new Date(validEndMs).toISOString(),
      evaluatedAtIso: nowDate.toISOString(),
    };
  }

  return {
    isPubliclyAccessible: false,
    reason: 'LOCKED_AFTER_SCHEDULE',
    statusLabel: 'Scheduled Window Closed',
    formattedWindow,
    scheduleStartIso: new Date(validStartMs).toISOString(),
    scheduleEndIso: new Date(validEndMs).toISOString(),
    evaluatedAtIso: nowDate.toISOString(),
  };
}

/**
 * Computes start and end ISO timestamps for quick admin duration presets (`24h`, `3d`, `5d`, `7d`).
 */
export function computeDurationPresetWindow(
  preset: '24h' | '3d' | '5d' | '7d' | 'default_june',
  fromDate: Date = new Date()
): { schedule_start: string; schedule_end: string } {
  if (preset === 'default_june') {
    return {
      schedule_start: '2026-06-10T00:00:00.000Z',
      schedule_end: '2026-06-14T23:59:59.000Z',
    };
  }

  const hoursMap: Record<'24h' | '3d' | '5d' | '7d', number> = {
    '24h': 24,
    '3d': 72,
    '5d': 120,
    '7d': 168,
  };
  const hours = hoursMap[preset] || 24;
  const startMs = fromDate.getTime();
  const endMs = startMs + hours * 60 * 60 * 1000;

  return {
    schedule_start: new Date(startMs).toISOString(),
    schedule_end: new Date(endMs).toISOString(),
  };
}

/**
 * Filters `/docs` sections by a search query across titles, subtitles, summaries, bullets, and tags.
 */
export function filterDocsSectionsBySearch(
  sections: DocsSectionItem[],
  query: string,
  categoryFilter: 'ALL' | DocsSectionCategory = 'ALL'
): DocsSectionItem[] {
  let list = Array.isArray(sections) ? sections : [];
  if (categoryFilter !== 'ALL') {
    list = list.filter((s) => s.category === categoryFilter);
  }

  const q = (query || '').trim().toLowerCase();
  if (!q) return list;

  return list.filter((sec) => {
    const haystack = [
      sec.code,
      sec.title,
      sec.subtitle,
      sec.summary,
      ...(sec.bullets || []),
      ...(sec.tags || []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

/**
 * Ensures any `docs_portal` row loaded from Supabase has mandatory team members (`The Huslers`)
 * and complete default sections if the database JSONB columns were initialized as empty arrays.
 */
export function normalizeDocsPortalRow(
  raw?: Partial<DocsPortalRow> | null
): DocsPortalRow {
  const defaultPin = process.env.DOCS_ADMIN_PIN || '2026';

  const sections =
    Array.isArray(raw?.sections) && raw!.sections.length > 0
      ? raw!.sections
      : DEFAULT_DOCS_SECTIONS;

  const teamMembers =
    Array.isArray(raw?.team_members) && raw!.team_members.length > 0
      ? raw!.team_members
      : DEFAULT_TEAM_MEMBERS;

  const versions = Array.isArray(raw?.versions) ? raw!.versions : [];

  return {
    id: raw?.id || 'main',
    is_enabled: typeof raw?.is_enabled === 'boolean' ? raw.is_enabled : true,
    bypass_schedule:
      typeof raw?.bypass_schedule === 'boolean' ? raw.bypass_schedule : true,
    schedule_start: raw?.schedule_start || '2026-06-10T00:00:00.000Z',
    schedule_end: raw?.schedule_end || '2026-06-14T23:59:59.000Z',
    admin_pin: raw?.admin_pin ? String(raw.admin_pin) : defaultPin,
    team_name: raw?.team_name || DEFAULT_TEAM_NAME,
    team_members: teamMembers,
    sections,
    draft_sections: Array.isArray(raw?.draft_sections)
      ? raw!.draft_sections
      : null,
    versions,
    updated_at: raw?.updated_at || new Date().toISOString(),
  };
}

export interface BenchmarkCategoryStat {
  id: string;
  label: string;
  passed: number;
  total: number;
  passRate: number;
  avgLatencyMs: number;
}

export interface BenchmarkCaseOutcome {
  id: string;
  category: string;
  title: string;
  endpoint: string;
  passed: boolean;
  httpStatus: number;
  latencyMs: number;
  modelUsed: string | null;
  summaryNote?: string;
  failureReason: string | null;
}

export interface BenchmarkResultsPayload {
  suiteName: string;
  challenge?: string;
  disclaimer: string;
  runAt: string;
  targetUrl: string;
  modelsUsed?: string[];
  modelUsed?: string;
  summary: {
    passed: number;
    total: number;
    passRate: number;
    avgLatencyMs: number;
  };
  categories: BenchmarkCategoryStat[];
  cases: BenchmarkCaseOutcome[];
}

export interface PersonalMdTraceabilityRow {
  criterion: string;
  files: string[];
  routes: string;
  status: 'VERIFIED' | 'SUPPORTED';
}

export interface PersonalMdCompetitiveRow {
  dimension: string;
  nirnoy: string;
  medex: string;
  chatbots: string;
  telemed: string;
  pos: string;
}

export interface PersonalMdProvenanceColumn {
  id: 'live' | 'seeded' | 'limitations';
  title: string;
  bullets: string[];
}

export interface PersonalMdUnitEconomicsCard {
  label: string;
  value: string;
  detail: string;
}

export interface PersonalMdScaleStream {
  stream: string;
  footprint: string;
  assumptions: string;
  annualRevenue: string;
}

export const PERSONALMD_SYNTHETIC_DEFAULT_DISCLAIMER =
  'Synthetic benchmark — not clinical validation. Results verify software guardrails, profile attribution, and response structure on synthetic scenarios only; they do not represent clinical diagnostic accuracy or regulatory approval.';

export const PERSONALMD_NON_REALIZED_DISCLAIMER =
  'Illustrative Multi-Market Scenario Analysis — Not Realized Revenue.';

export const PERSONALMD_TRACEABILITY_ROWS: PersonalMdTraceabilityRow[] = [
  {
    criterion: 'Onboarding & Consent',
    files: [
      'components/QuickProfileModal.tsx',
      'app/profiles/page.tsx',
      'components/layout/app-shell.tsx',
      'lib/analytics-ingest.ts',
    ],
    routes: '/profiles, /',
    status: 'VERIFIED',
  },
  {
    criterion: 'Longitudinal Multi-Member History',
    files: [
      'lib/offline-cache.ts',
      'hooks/use-patient-store.tsx',
      'types/clinical-case-sheet.ts',
      'lib/sample-profile.ts',
      'app/profiles/page.tsx',
    ],
    routes: '/profiles',
    status: 'VERIFIED',
  },
  {
    criterion: 'Context-Attributed Personalized Guidance',
    files: [
      'app/api/clinical-triage/route.ts',
      'lib/clinical-triage-engine.ts',
      'app/api/verify/route.ts',
      'lib/clinical-audit-engine.ts',
      'components/ui/ProfileAttributionPill.tsx',
      'app/triage/page.tsx',
      'components/results/verdict-dashboard.tsx',
    ],
    routes: '/triage, /',
    status: 'VERIFIED',
  },
  {
    criterion: 'Emergency Escalation & Clinical Boundaries',
    files: [
      'lib/clinical-triage-engine.ts',
      'app/api/clinical-triage/route.ts',
      'lib/ai-prompt-schemas.ts',
      'lib/clinical-audit-engine.ts',
    ],
    routes: '/triage, /',
    status: 'VERIFIED',
  },
  {
    criterion: 'Clinician Handoff (Case Sheet & Specialist Routing)',
    files: [
      'components/triage/DoctorCaseSheetModal.tsx',
      'components/triage/DoctorBangladeshSection.tsx',
      'app/api/doctor-bangladesh/route.ts',
      'app/api/specialists/route.ts',
      'lib/doctor-bangladesh-engine.ts',
    ],
    routes: '/triage',
    status: 'VERIFIED',
  },
  {
    criterion: 'Privacy & PDPA 2026 Controls',
    files: [
      'lib/offline-cache.ts',
      'lib/analytics-ingest.ts',
      'lib/insights-auth.ts',
      'lib/partner-auth.ts',
      'app/api/insights/route.ts',
    ],
    routes: '/profiles, /insights',
    status: 'SUPPORTED',
  },
  {
    criterion: 'Last-Mile Continuity & Pharmacy Ops',
    files: [
      'app/medicines/page.tsx',
      'app/api/medicines/route.ts',
      'components/PharmacyRadarDrawer.tsx',
      'app/api/pharmacy-radar/route.ts',
      'components/PharmacyPartnerMode.tsx',
      'app/api/pharmacy-ops/route.ts',
    ],
    routes: '/medicines, /profiles?mode=partner',
    status: 'VERIFIED',
  },
];

export const PERSONALMD_COMPETITIVE_ROWS: PersonalMdCompetitiveRow[] = [
  {
    dimension: 'Handwritten Rx & Foil Strip Dispensing Audit',
    nirnoy: 'Yes — multimodal + BD catalog cross-check',
    medex: 'No (manual lookup only)',
    chatbots: 'Unverified guesses / LASA hallucination risk',
    telemed: 'Manual doctor call only',
    pos: 'No patient dispensing audit',
  },
  {
    dimension: 'Longitudinal Multi-Member Family Vault + Visible Attribution',
    nirnoy: 'Yes — IndexedDB family vault + plain attribution pills',
    medex: 'No patient profile',
    chatbots: 'Session-bound, no structured family history',
    telemed: 'Clinic-siloed records',
    pos: 'Invoice history only',
  },
  {
    dimension: 'Deterministic 21,000+ BD Brand / Generic & LASA Grounding',
    nirnoy: 'Yes — Supabase pg_trgm + deterministic generic match',
    medex: 'Yes — static reference directory',
    chatbots: 'No deterministic DGDA/BD brand index',
    telemed: 'Partial / manual',
    pos: 'Local unstandardized SKU names',
  },
  {
    dimension: 'Zero-Latency Emergency Red-Flag Short-Circuit',
    nirnoy: 'Yes — deterministic rule gate before LLM',
    medex: 'No triage',
    chatbots: 'Probabilistic text warning only',
    telemed: 'Queue wait time',
    pos: 'None',
  },
  {
    dimension: 'Structured MBBS Doctor Case Sheet & City Specialist Routing',
    nirnoy: 'Yes — printable/shareable HPI + BD city chambers',
    medex: 'No',
    chatbots: 'Unstructured chat transcript',
    telemed: 'In-app call notes only',
    pos: 'No',
  },
  {
    dimension: 'Last-Mile Nearby Stock Radar & 30-Min Hold',
    nirnoy: 'Yes — real-time open-shop ping + QR lock',
    medex: 'No live pharmacy inventory',
    chatbots: 'No',
    telemed: 'Central warehouse delivery only',
    pos: 'Offline desktop silo',
  },
  {
    dimension: 'Zero-Hardware Pharmacy Counter Ops (Challan OCR, Expiry, DGDA Log)',
    nirnoy: 'Yes — mobile browser / PWA, zero POS hardware',
    medex: 'No',
    chatbots: 'No',
    telemed: 'No',
    pos: 'Requires PC, barcode scanner & license',
  },
];

export const PERSONALMD_PROVENANCE_COLUMNS: PersonalMdProvenanceColumn[] = [
  {
    id: 'live',
    title: 'Real & Live Today',
    bullets: [
      'Live Supabase PostgreSQL catalog with 21,000+ Bangladeshi commercial brands and ~1,800 canonical generics.',
      'Live Gemini multimodal prescription/strip verification, bilingual Check-Up triage, and deterministic red-flag short-circuits.',
      'Local-first IndexedDB family profiles with visible saved-profile attribution pills on warnings and Doctor Case Sheets.',
      'Operational Pharmacy Partner counter mode (Challan OCR, expiry & MPO return sheets, DGDA antibiotic log, 30-min stock holds) and live /insights pipeline.',
    ],
  },
  {
    id: 'seeded',
    title: 'Seeded / Simulated for Demo',
    bullets: [
      'One-tap Rahim Uddin (Sample Profile) longitudinal record stored locally with an explicit muted "Sample Profile" badge.',
      'Demo Pharmacy Partner account (NDX-DEMO) seeded for live counter & stock-radar walkthroughs.',
      '20 synthetic clinical scenarios in eval/personalmd-benchmark.json for deterministic regression testing.',
    ],
  },
  {
    id: 'limitations',
    title: 'Current Limitations & Next Milestone',
    bullets: [
      '$0 realized revenue — pre-commercial working prototype built for HealthSphere AI.',
      'No formal clinical validation or regulatory approval yet — informational safety companion only, never a replacement for an MBBS physician.',
      'Heavily smudged cursive handwriting or low-light foil glare still triggers "Confirm with pharmacist" caution states.',
      'Next milestone: Clinician-reviewed accuracy validation (BMDC physicians) paired with a 1 km² medical-hub pilot (Laxmipur, Rajshahi) covering 20+ independent pharmacies.',
    ],
  },
];

export const PERSONALMD_UNIT_ECONOMICS_CARDS: PersonalMdUnitEconomicsCard[] = [
  {
    label: 'Direct Compute Cost',
    value: '~$0.004 – $0.012',
    detail:
      'Per multimodal encounter (client WebP compression + single-language structured JSON + local IndexedDB state).',
  },
  {
    label: 'Annual Family Serving Cost',
    value: '< $0.08 / family / yr',
    detail:
      'Enables a permanently free patient tier supported by pharmacy and clinical-referral monetization.',
  },
  {
    label: 'BD Pharmacy SaaS Entry Tier',
    value: '৳500 / mo (~$4.20 / mo)',
    detail:
      '~77%–81% estimated gross margin after OCR/API compute, payment fees, and Supabase hosting.',
  },
];

export const PERSONALMD_SCALE_STREAMS: PersonalMdScaleStream[] = [
  {
    stream: '1. Pharmacy Partner SaaS',
    footprint:
      'Independent pharmacies across South & Southeast Asia (BD, India, Pakistan, Indonesia, Philippines)',
    assumptions:
      '~500,000 active shops at ~$6/mo blended regional ARPU (BD entry tier ৳500/mo ≈ $4.20/mo)',
    annualRevenue: '$36.0M',
  },
  {
    stream: '2. Diagnostic & Clinic Booking / Case-Sheet Handoff Fees',
    footprint:
      'High-volume diagnostic centers & specialist chambers integrated with Doctor Case Sheet referrals',
    assumptions:
      '~13M completed lab/clinic referrals/yr at ~$3.00 blended platform coordination fee',
    annualRevenue: '$39.0M',
  },
  {
    stream: '3. De-Identified Regional Health & Supply Insights (Enterprise)',
    footprint:
      'Public health agencies, NGOs, and pharma supply-chain planners (strictly k-anonymized, zero PII)',
    assumptions:
      '~250 enterprise & institutional annual licenses across multi-country syndromic + stock-out feeds',
    annualRevenue: '$25.0M',
  },
];

export const PERSONALMD_SCALING_FRICTIONS: string[] = [
  'Clinical & Regulatory Hurdles: Requires formal clinician validation studies and country-by-country health-tech / SaMD boundary compliance before scaling diagnostic claims.',
  'Fragmented Pharmacy Onboarding CAC: Converting independent pharmacies to monthly SaaS requires field distribution (MPO / distributor partnerships) and strict churn control.',
  'Two-Sided Liquidity & Settlement: Diagnostic & clinic referral fees require reliable partner reconciliation and anti-leakage booking flows.',
  'Data Residency & Privacy Governance: Multi-country rollout must comply with Bangladesh PDPA 2026 and local health-data localization rules while preserving zero-PII analytics guarantees.',
];

/**
 * Replaces stale hardcoded brand/generic counts (`21,480+`, `21,000+`, `~1,800`, `1,812+`)
 * with live production counts from `DocsLiveMetrics` so rendered `/docs` copy and all exports
 * stay 100% consistent with live Supabase PostgreSQL telemetry.
 */
export function interpolateLiveMetricsCopy(
  text: string,
  metrics: DocsLiveMetrics
): string {
  if (!text) return text;
  const brandsStr = Number(metrics?.brandsCount || 0).toLocaleString('en-US');
  const genericsStr = Number(metrics?.genericsCount || 0).toLocaleString('en-US');

  return text
    .replace(/\b21,480\b\+?/g, brandsStr)
    .replace(/\b21,000\b\+?/g, brandsStr)
    .replace(/~?\b1,812\b\+?/g, genericsStr)
    .replace(/~?\b1,800\b\+?/g, genericsStr);
}

export function applyLiveMetricsToSections(
  sections: DocsSectionItem[],
  metrics: DocsLiveMetrics
): DocsSectionItem[] {
  return (sections || []).map((sec) => ({
    ...sec,
    title: interpolateLiveMetricsCopy(sec.title, metrics),
    subtitle: interpolateLiveMetricsCopy(sec.subtitle, metrics),
    summary: interpolateLiveMetricsCopy(sec.summary, metrics),
    bullets: (sec.bullets || []).map((b) =>
      interpolateLiveMetricsCopy(b, metrics)
    ),
  }));
}

export function applyLiveMetricsToEndpoints(
  endpoints: DocsEndpointSpec[],
  metrics: DocsLiveMetrics
): DocsEndpointSpec[] {
  return (endpoints || []).map((ep) => ({
    ...ep,
    summary: interpolateLiveMetricsCopy(ep.summary, metrics),
    requestParams: interpolateLiveMetricsCopy(ep.requestParams, metrics),
    responseShape: interpolateLiveMetricsCopy(ep.responseShape, metrics),
  }));
}

export function applyLiveMetricsToFeatureMatrix(
  rows: DocsFeatureMatrixRow[],
  metrics: DocsLiveMetrics
): DocsFeatureMatrixRow[] {
  return (rows || []).map((row) => ({
    ...row,
    module: interpolateLiveMetricsCopy(row.module, metrics),
    capabilities: interpolateLiveMetricsCopy(row.capabilities, metrics),
    verificationLayer: interpolateLiveMetricsCopy(
      row.verificationLayer,
      metrics
    ),
  }));
}

export function applyLiveMetricsToChangelog(
  entries: DocsChangelogEntry[],
  metrics: DocsLiveMetrics
): DocsChangelogEntry[] {
  return (entries || []).map((entry) => ({
    ...entry,
    title: interpolateLiveMetricsCopy(entry.title, metrics),
    highlights: (entry.highlights || []).map((h) =>
      interpolateLiveMetricsCopy(h, metrics)
    ),
  }));
}

export interface DocsMarkdownExportOptions {
  apiEndpoints?: DocsEndpointSpec[];
  benchmarkResults?: BenchmarkResultsPayload | null;
}

/**
 * Strips `admin_pin` before returning the portal state to any client.
 */
export function redactDocsPortalRow(
  row: DocsPortalRow,
  includeFullContent: boolean
): Omit<DocsPortalRow, 'admin_pin'> {
  const { admin_pin: omittedPin, ...rest } = row;
  void omittedPin;
  if (!includeFullContent) {
    return {
      ...rest,
      sections: [],
      draft_sections: null,
      versions: [],
    };
  }
  return rest;
}

/**
 * Generates a complete, standalone Markdown (`.md`) document for downloading the entire
 * NirnoyDx Pitch Deck + Technical Documentation + Live Metrics + Team Showcase + PersonalMD Evidence.
 */
export function generateDocsMarkdownExport(
  portal: Pick<
    DocsPortalRow,
    'team_name' | 'team_members' | 'sections' | 'updated_at'
  >,
  metrics: DocsLiveMetrics,
  options: DocsMarkdownExportOptions = {}
): string {
  const lines: string[] = [];
  const interp = (s: string) => interpolateLiveMetricsCopy(s, metrics);
  const resolvedSections = applyLiveMetricsToSections(
    portal.sections && portal.sections.length > 0
      ? portal.sections
      : DEFAULT_DOCS_SECTIONS,
    metrics
  );
  const resolvedEndpoints = applyLiveMetricsToEndpoints(
    options.apiEndpoints && options.apiEndpoints.length > 0
      ? options.apiEndpoints
      : DOCS_API_ENDPOINT_SPECS,
    metrics
  );
  const benchmark = options.benchmarkResults ?? null;

  lines.push('# NirnoyDx — Pitch Deck & Technical Documentation');
  lines.push(
    '> Zero-cost clinical prescription verification, adaptive MBBS case sheet triage, and nearby pharmacy stock radar for Bangladesh.'
  );
  lines.push('');
  lines.push(`- **Team:** ${portal.team_name || DEFAULT_TEAM_NAME}`);
  lines.push(`- **Last Updated:** ${new Date(portal.updated_at).toUTCString()}`);
  lines.push(
    `- **Primary AI Engine:** \`${metrics.primaryAiModel}\` (5-tier cascade: ${metrics.aiCascadeModels.join(' → ')})`
  );
  lines.push('');
  lines.push('## Live Production Database Metrics');
  lines.push(
    `- **Indexed Bangladeshi Brands:** ${metrics.brandsCount.toLocaleString('en-US')}`
  );
  lines.push(
    `- **Canonical Generics:** ${metrics.genericsCount.toLocaleString('en-US')}`
  );
  lines.push(
    `- **Registered Partner Pharmacies:** ${metrics.pharmaciesCount.toLocaleString('en-US')}`
  );
  lines.push(
    `- **Live/Cached Stock Checks:** ${metrics.stockChecksCount.toLocaleString('en-US')}`
  );
  lines.push(
    `- **Verified Specialists & Clinics:** ${metrics.specialistsCount.toLocaleString('en-US')} specialists · ${metrics.clinicsCount.toLocaleString('en-US')} clinics`
  );
  lines.push(
    `- **Generated Doctor Case Sheets:** ${metrics.caseSheetsCount.toLocaleString('en-US')}`
  );
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('## Part A: Y Combinator–Style Pitch Deck');
  lines.push('');

  const pitchSections = resolvedSections.filter(
    (s) => s.category === 'PITCH_DECK'
  );
  for (const sec of pitchSections) {
    lines.push(`### ${sec.title}`);
    lines.push(`**${sec.subtitle}**`);
    lines.push('');
    lines.push(sec.summary);
    lines.push('');
    for (const b of sec.bullets) {
      lines.push(`- ${b}`);
    }
    lines.push('');
  }

  lines.push('---');
  lines.push('');
  lines.push('## Team — ' + (portal.team_name || DEFAULT_TEAM_NAME));
  lines.push('');
  for (const member of portal.team_members) {
    lines.push(
      `- **${member.fullName}** — ${member.role} (\`${member.email}\`)`
    );
    if (member.bio) {
      lines.push(`  - ${interp(member.bio)}`);
    }
  }
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('## Part B: Engineering & Technical Documentation');
  lines.push('');

  const techSections = resolvedSections.filter(
    (s) => s.category === 'TECH_DOCS'
  );
  for (const sec of techSections) {
    lines.push(`### ${sec.title}`);
    lines.push(`**${sec.subtitle}**`);
    lines.push('');
    lines.push(sec.summary);
    lines.push('');
    for (const b of sec.bullets) {
      lines.push(`- ${b}`);
    }
    lines.push('');
  }

  lines.push('### Structured API Reference');
  lines.push('');
  for (const api of resolvedEndpoints) {
    lines.push(
      `- **\`${api.method} ${api.path}\`** (${api.auth}): ${api.summary}`
    );
    lines.push(`  - Request: \`${api.requestParams}\``);
    lines.push(`  - Response: \`${api.responseShape}\``);
  }
  lines.push('');

  // =========================================================================
  // PART C: PERSONALMD (CHALLENGE 1.3) EVIDENCE & TRACEABILITY
  // =========================================================================
  lines.push('---');
  lines.push('');
  lines.push('## Part C: PersonalMD (Challenge 1.3) Evaluation Evidence');
  lines.push('');

  // P1: Traceability Matrix
  lines.push('### P1. PersonalMD Traceability Matrix');
  lines.push('');
  lines.push('| Criterion | Verified Implementation Files | Live Routes | Status |');
  lines.push('| --- | --- | --- | --- |');
  for (const row of PERSONALMD_TRACEABILITY_ROWS) {
    lines.push(
      `| ${row.criterion} | ${row.files.map((f) => `\`${f}\``).join(', ')} | \`${row.routes}\` | **${row.status}** |`
    );
  }
  lines.push('');

  // P2: Synthetic Benchmark Results
  lines.push('### P2. Synthetic Benchmark Results');
  lines.push('');
  if (benchmark) {
    lines.push(
      `> **Disclaimer:** ${benchmark.disclaimer || PERSONALMD_SYNTHETIC_DEFAULT_DISCLAIMER}`
    );
    lines.push('');
    const modelsLabel =
      benchmark.modelsUsed && benchmark.modelsUsed.length > 0
        ? benchmark.modelsUsed.join(', ')
        : benchmark.modelUsed || 'Live endpoint cascade';
    lines.push(`- **Suite:** ${benchmark.suiteName}`);
    lines.push(
      `- **Overall Score:** ${benchmark.summary.passed}/${benchmark.summary.total} passed (${benchmark.summary.passRate}%)`
    );
    lines.push(
      `- **Average Latency:** ${(benchmark.summary.avgLatencyMs / 1000).toFixed(1)}s`
    );
    lines.push(`- **Models Used:** ${modelsLabel}`);
    lines.push(`- **Run Timestamp:** ${new Date(benchmark.runAt).toUTCString()}`);
    lines.push('');
    lines.push('| Benchmark Category | Score | Pass Rate | Avg Latency |');
    lines.push('| --- | --- | --- | --- |');
    for (const cat of benchmark.categories) {
      lines.push(
        `| ${cat.label} | ${cat.passed}/${cat.total} | ${cat.passRate}% | ${(cat.avgLatencyMs / 1000).toFixed(1)}s |`
      );
    }
    lines.push('');
  } else {
    lines.push(`> **Disclaimer:** ${PERSONALMD_SYNTHETIC_DEFAULT_DISCLAIMER}`);
    lines.push('');
    lines.push(
      '_No saved `eval/results.json` benchmark snapshot was loaded during this export._'
    );
    lines.push('');
  }

  // P3: Competitive Comparison Matrix
  lines.push('### P3. Competitive Comparison Matrix');
  lines.push('');
  lines.push(
    '| Capability | NirnoyDx | MedEx | Generic AI Chatbots | Telemedicine Apps | Desktop Pharmacy POS |'
  );
  lines.push('| --- | --- | --- | --- | --- | --- |');
  for (const row of PERSONALMD_COMPETITIVE_ROWS) {
    lines.push(
      `| ${interp(row.dimension)} | ${interp(row.nirnoy)} | ${row.medex} | ${row.chatbots} | ${row.telemed} | ${row.pos} |`
    );
  }
  lines.push('');

  // P4: Honest Stage, Data Provenance & Limitations
  lines.push('### P4. Honest Stage, Data Provenance & Limitations');
  lines.push('');
  for (const col of PERSONALMD_PROVENANCE_COLUMNS) {
    lines.push(`#### ${col.title}`);
    for (const bullet of col.bullets) {
      lines.push(`- ${interp(bullet)}`);
    }
    lines.push('');
  }

  // P5: Unit Economics & Illustrative USD 100M Annual Revenue Scenario
  lines.push(
    '### P5. Unit Economics & Illustrative USD 100M Annual Revenue Scenario'
  );
  lines.push('');
  lines.push(`> **Notice:** ${PERSONALMD_NON_REALIZED_DISCLAIMER}`);
  lines.push('');
  for (const card of PERSONALMD_UNIT_ECONOMICS_CARDS) {
    lines.push(`- **${card.label}:** ${card.value} — ${card.detail}`);
  }
  lines.push('');
  lines.push(
    '| Revenue Stream | Multi-Country Footprint | Illustrative Volume & Pricing | Annual Run-Rate |'
  );
  lines.push('| --- | --- | --- | --- |');
  for (const s of PERSONALMD_SCALE_STREAMS) {
    lines.push(
      `| ${s.stream} | ${s.footprint} | ${s.assumptions} | **${s.annualRevenue}** |`
    );
  }
  lines.push(
    '| **Combined Multi-Country Illustrative Scenario** | Requires $15M–$25M multi-year capital across Seed–Series B | Blended 3-stream target | **$100.0M / yr** |'
  );
  lines.push('');
  lines.push('#### Explicit Scaling Friction & Execution Risks');
  for (const friction of PERSONALMD_SCALING_FRICTIONS) {
    lines.push(`- ${friction}`);
  }
  lines.push('');

  return lines.join('\n');
}

export function buildDefaultLiveMetrics(): DocsLiveMetrics {
  return {
    brandsCount: 21662,
    genericsCount: 1715,
    pharmaciesCount: 18,
    stockChecksCount: 42,
    specialistsCount: 128,
    clinicsCount: 48,
    caseSheetsCount: 84,
    primaryAiModel: 'gemini-4-hydrogen',
    aiCascadeModels: [
      'gemini-4-hydrogen',
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
    ],
    syncedAt: '2026-06-10T00:00:00.000Z',
    source: 'hybrid_catalog',
  };
}
