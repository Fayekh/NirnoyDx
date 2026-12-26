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
  version?: string;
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
  discoveredBrandsCount?: number;
  specialistsCount: number;
  clinicsCount: number;
  caseSheetsCount: number;
  unitTestSuitesCount?: number;
  unitTestCasesCount?: number;
  primaryAiModel: string;
  aiCascadeModels: string[];
  syncedAt: string;
  source: 'supabase_live' | 'hybrid_catalog';
}

export interface DocsPortalRow {
  id: string;
  version?: string;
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

export const DOCS_CONTENT_VERSION = 'v3.0-aibc2026';

export const DEFAULT_TEAM_NAME = 'The Hustlers';

export const DEFAULT_TEAM_MEMBERS: DocsTeamMember[] = [
  {
    id: 'member-azmayeen',
    fullName: 'Md. Azmayeen Fayekh',
    role: 'Team Lead & Full-Stack AI Architect',
    email: 'fayekh7565@gmail.com',
    avatarUrl: '',
    bio: 'Leads full-stack clinical systems architecture, multimodal Gemini extraction pipelines, deterministic PostgreSQL safety verification, PDPA 2026 analytics security, and product design.',
  },
  {
    id: 'member-ali-abrar',
    fullName: 'Ali Abrar Moin',
    role: 'App Tester',
    email: '',
    avatarUrl: '',
    bio: 'Leads QA, edge-case testing, clinical flow verification, and multi-device regression checks across Prescription Verification, Check-Up triage, Medicine Explorer, and Pharmacy Stock Radar.',
  },
  {
    id: 'member-al-mubin',
    fullName: 'Al Mubin',
    role: 'Presentation',
    email: '',
    avatarUrl: '',
    bio: 'Leads pitch delivery, demo storytelling, stakeholder communication, and live clinical walkthroughs for judges, clinicians, and pharmacy partners.',
  },
];

/**
 * Checks whether a persisted `public.docs_portal` row was created/saved at the current
 * `DOCS_CONTENT_VERSION` (`v3.0-aibc2026`). Older v2.5 rows in Supabase automatically
 * fall back to built-in v3.0 content and roster while preserving live schedule/PIN settings.
 */
export function isCurrentDocsPortalVersion(
  raw?: Partial<DocsPortalRow> | null
): boolean {
  if (!raw || typeof raw !== 'object') return false;
  if (raw.version === DOCS_CONTENT_VERSION) return true;
  if (
    Array.isArray(raw.versions) &&
    raw.versions.some(
      (v) =>
        v?.version === DOCS_CONTENT_VERSION ||
        v?.id === `ver-${DOCS_CONTENT_VERSION}`
    )
  ) {
    return true;
  }
  return false;
}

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
      'In Bangladesh, physicians often see 60–100+ outpatients per evening in 3-minute consultations. Patients leave with handwritten cursive prescriptions spanning {{BRANDS_COUNT}} commercial brands—creating severe verification, contraindication, and last-mile access gaps at retail pharmacy counters.',
    bullets: [
      'Look-Alike Sound-Alike (LASA) Dispensing Errors: Retail counters confuse cursive brand names such as Seclo 20mg (Omeprazole / Esomeprazole family for gastric ulcer) with Secrin 2mg (Glimepiride for diabetes, causing dangerous hypoglycemia).',
      'Unchecked Lab & Comorbidity Contraindications: Potent NSAIDs like Rolac / Torad (Ketorolac 10mg) are dispensed to patients with elevated Serum Creatinine (CKD), active peptic ulcer, or asthma when history is fragmented.',
      'Off-Label Panic & Non-Adherence: Patients stop taking prescribed medicines like Tryptin 10mg (Amitriptyline prescribed for migraine prophylaxis) when they search online without clinical context.',
      'Zero Local Pharmacy Stock Visibility: Caregivers walk from counter to counter at night searching for urgent medicines without knowing which open neighborhood pharmacy actually holds stock.',
    ],
    tags: ['Pitch Deck', 'Problem', 'LASA Safety', 'Bangladesh Healthcare'],
  },
  {
    id: 'pitch-solution',
    code: '02',
    category: 'PITCH_DECK',
    title: '02. Solution',
    subtitle:
      'NirnoyDx — PersonalMD clinical safety companion & real-time pharmacy stock network for Bangladesh',
    summary:
      'NirnoyDx connects longitudinal family health history, adaptive multimodal verification, structured MBBS doctor handoff, and live neighborhood pharmacy ops in one bilingual (Bangla + English) platform.',
    bullets: [
      'Longitudinal Family Health Vault (IndexedDB): Multi-member family profiles stored privately on-device with a 1-tap Rahim Uddin (Sample Profile) loader and plain-language history attribution (usedProfileContext) on every clinical warning.',
      'Adaptive Prescription & Strip Verifier (/): Supports full Rx + strip cross-checks (FULL_MATCH), prescription-only (RX_ONLY), strip-only (STRIPS_ONLY), and typed text-only (TEXT_ONLY) audits with server-enforced irrelevant-photo hard-stops and Bangla "ডাক্তারকে যা জিজ্ঞেস করবেন" questions.',
      'Adaptive Check-Up & 10-Second MBBS Case Sheet (/triage): 3-round clinical history interview with zero-latency emergency red-flag short-circuits, printable/shareable HPI case sheets, and 8-Division / 64-District specialist routing.',
      'Real-Time Pharmacy Stock Radar & Counter Ops (/medicines & Partner Mode): Multi-word tokenized medicine search, 30-minute patient stock holds over Supabase Realtime, expiry quarantine & MPO return buckets, DGDA antibiotic logging, and universal live demo shop NDX-DEMO.',
    ],
    tags: ['Pitch Deck', 'Solution', 'PersonalMD', 'Patient Safety'],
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
      'Convergence of mobile adoption, deterministic DGDA-aligned indexing, and fast multimodal reasoning',
    summary:
      'Three structural shifts make real-time prescription verification and longitudinal clinical safety viable across Bangladesh today at zero cost to patients.',
    bullets: [
      'Mobile-First Healthcare Access: High smartphone and mobile-data penetration across urban and semi-urban Bangladesh lets patients and independent pharmacy counters run lightweight web and Android PWAs with zero POS hardware.',
      'Fast Multimodal Clinical Reasoning ({{PRIMARY_AI_MODEL}}): Resilient multi-tier Gemini flash cascades cross-reference left-margin clinical notes (C/C, O/E, Dx, Ix) to disambiguate cursive prescriptions under strict JSON response schemas.',
      'Deterministic Generic & Brand Grounding: Mapping {{BRANDS_COUNT}} indexed Bangladeshi commercial brands to {{GENERICS_COUNT}} canonical generics prevents LLM hallucination on drug identities, strengths, and generic swaps.',
    ],
    tags: ['Pitch Deck', 'Why Now', 'Multimodal AI', 'Mobile Health'],
  },
  {
    id: 'pitch-demo',
    code: '04',
    category: 'PITCH_DECK',
    title: '04. Product Demo & Core Workflows',
    subtitle:
      'Production-ready bilingual workflows live today across Web and mobile',
    summary:
      'Every core workflow in NirnoyDx is live, bilingual (Bangla + English), grounded in Supabase PostgreSQL, and built for real-world clinical and pharmacy edge cases.',
    bullets: [
      'Workflow 1 — Adaptive Prescription & Strip Verifier (/): Accepts typed medicine lists (TEXT_ONLY) or up to 12 photos (FULL_MATCH, RX_ONLY, STRIPS_ONLY), blocks irrelevant photos (IRRELEVANT / WRONG_TAB_SYMPTOM), flags LASA/organ/lab conflicts with visible profile attribution, and renders Bangla "ডাক্তারকে যা জিজ্ঞেস করবেন".',
      'Workflow 2 — Check-Up & MBBS Doctor Case Sheet (/triage): 3-round adaptive history interview with deterministic emergency red-flag short-circuits, saved-profile attribution pills, 1-page printable/PNG MBBS Case Sheet, and 8-Division / 64-District specialist routing.',
      'Workflow 3 — Tokenized Medicine Explorer (/medicines): Multi-word tokenized search (e.g., Seclo 20, Sergel 20, Maxpro 20) across {{BRANDS_COUNT}} brands and {{GENERICS_COUNT}} generics with phonetic tolerance, AbortController race protection, atomic pagination, and same-generic price comparisons.',
      'Workflow 4 — Live Pharmacy Stock Radar & Partner Counter Ops: Real-time 30-minute stock holds over Supabase Realtime, dosage-form TTL decay presets, expiry quarantine & MPO return buckets, antibiotic sales logging, and universal live demo pharmacy NDX-DEMO ("Live Demo · Nationwide").',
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
      'Addressing high out-of-pocket outpatient medication spend across Bangladesh and South/Southeast Asia',
    summary:
      'Bangladesh has one of the highest out-of-pocket retail pharmaceutical shares in South Asia, with independent neighborhood counters acting as the everyday healthcare touchpoint for households.',
    bullets: [
      'Independent Retail Pharmacies: Neighborhood medicine counters across all 64 districts operate largely on paper challans and manual recall without affordable clinical safety or inventory software.',
      'High-Frequency Outpatient Prescriptions: Medical college hubs (Dhaka, Rajshahi, Chattogram, Sylhet, Khulna, Rangpur, Barishal, Mymensingh) generate dense daily prescription volume with repeated family refills.',
      'Multi-Member Family Adoption: One household vault tracks children, expectant mothers, and elderly parents with chronic kidney, cardiac, diabetes, or asthma profiles—driving repeat retention across every refill.',
    ],
    tags: ['Pitch Deck', 'Market Size', '8 Divisions', 'Retail Pharmacy'],
  },
  {
    id: 'pitch-business-model',
    code: '06',
    category: 'PITCH_DECK',
    title: '06. Business Model (Illustrative Scenario)',
    subtitle:
      'Free forever for patients; illustrative B2B SaaS, referral coordination, and de-identified insights model ($0 realized revenue today)',
    summary:
      'NirnoyDx is currently a pre-commercial prototype ($0 realized revenue). Our illustrative commercial model keeps patient safety permanently free while monetizing pharmacy operations, diagnostic/clinic coordination, and k-anonymized supply insights.',
    bullets: [
      'Patient Layer (Free Forever): Zero-cost prescription verification, longitudinal family vault, MBBS case sheets, medicine price lookup, and 30-minute pharmacy stock holds (< $0.08/family/yr estimated compute).',
      'Illustrative Stream 1 — Pharmacy Partner SaaS: Entry tier modeled at ৳500/mo (~$4.20/mo in BD) for zero-hardware counter ops (Challan OCR, expiry & MPO return tracking, DGDA antibiotic log, live stock radar visibility).',
      'Illustrative Stream 2 — Diagnostic & Clinic Handoff Coordination: Referral coordination fees with private diagnostic centers and specialist chambers integrated with structured Doctor Case Sheets.',
      'Illustrative Stream 3 — De-Identified Enterprise Insights: Strictly k-anonymized (k >= 20, zero PII, PDPA 2026 aligned) regional syndromic and stock-out analytics feeds for institutional planners.',
    ],
    tags: ['Pitch Deck', 'Business Model', 'Illustrative Economics'],
  },
  {
    id: 'pitch-traction',
    code: '07',
    category: 'PITCH_DECK',
    title: '07. Current Stage & Live Telemetry',
    subtitle:
      'Honest separation between live production systems, verified synthetic benchmarks, and seeded demo fixtures',
    summary:
      'NirnoyDx is a working pre-commercial prototype backed by a live Supabase PostgreSQL pharmaceutical catalog, real-time pharmacy operations, and an automated 20-case synthetic evaluation suite.',
    bullets: [
      'Live Supabase Catalog: {{BRANDS_COUNT}} indexed Bangladeshi commercial brands mapped to {{GENERICS_COUNT}} canonical generic monographs with structured renal, hepatic, asthma, and pregnancy safety flags.',
      'Automated PersonalMD Synthetic Benchmark: 20/20 (100%) passing across History Recall, Contraindication & ADR Safety, Emergency Escalation, and Drug Catalog Grounding (synthetic prototype test cases only — not clinical validation).',
      'Operational Partner & Analytics Stack: Live Pharmacy Partner Mode with 30-minute Realtime holds, universal live demo pharmacy NDX-DEMO ("Live Demo · Nationwide"), and PDPA 2026 /insights pipeline with k >= 20 suppression.',
      'Pre-Commercial Transparency: $0 realized revenue and no formal clinical validation or regulatory approval yet; next milestone is BMDC clinician-reviewed accuracy testing and a 20+ pharmacy pilot in Rajshahi.',
    ],
    tags: ['Pitch Deck', 'Traction', 'Live Telemetry', 'Honest Stage'],
  },
  {
    id: 'pitch-competition',
    code: '08',
    category: 'PITCH_DECK',
    title: '08. Competition',
    subtitle:
      'Why static drug indexes, generic AI chatbots, telemedicine apps, and desktop POS tools miss the chamber-to-counter gap',
    summary:
      'Existing tools operate in isolated silos and fail to carry longitudinal family history from symptom triage through prescription dispensing and nearby pharmacy fulfillment.',
    bullets: [
      'Static Medicine Directories (e.g., MedEx): Useful for manual spelling lookup, but offer zero multimodal prescription/strip verification, no longitudinal family vault, and no live nearby pharmacy inventory.',
      'Generic AI Chatbots: Session-bound with no structured family profile, no deterministic {{BRANDS_COUNT}}-brand BD catalog grounding, and high hallucination risk on LASA drug names.',
      'Telemedicine & Courier E-Pharmacies: Focus on remote video calls or 12–48h courier delivery, whereas Bangladeshi families predominantly visit local specialist chambers and need immediate local stock confirmation.',
      'Desktop Pharmacy POS Software: Requires PC hardware, barcode scanners, and licenses while offering zero patient-facing stock radar or dispensing safety audits.',
    ],
    tags: ['Pitch Deck', 'Competition', 'Market Positioning'],
  },
  {
    id: 'pitch-advantage',
    code: '09',
    category: 'PITCH_DECK',
    title: '09. Unique Advantage',
    subtitle:
      'Clinical-Prior Vision + Deterministic Catalog Grounding + Visible Profile Attribution + Zero-Hardware Pharmacy Ops',
    summary:
      'NirnoyDx pairs multimodal AI with deterministic database verification, strict safety short-circuits, and local-first privacy.',
    bullets: [
      'Left-Margin Clinical-Prior OCR & Relevance Gate: Inspects clinical notes (C/C, O/E, Dx, Ix) to disambiguate cursive Rx names while hard-stopping irrelevant uploads (IRRELEVANT / WRONG_TAB_SYMPTOM) before hallucinating advice.',
      'Deterministic Grounding & Self-Healing Foil Loop: Matches multi-word queries and extracted strips against {{BRANDS_COUNT}} Supabase brands via pg_trgm, or verifies unlisted strips via their printed foil generic molecule and logs to discovered_brands.',
      'Visible Saved-Profile Attribution: Plain-language usedProfileContext badges explicitly show patients and doctors which saved allergies, labs, or comorbidities triggered a specific warning.',
      'Zero-Hardware Counter Ops & Adaptive TTL Decay: Dosage-form TTL presets and 30-minute Realtime stock holds let busy independent pharmacies respond in 1 tap from any mobile browser.',
    ],
    tags: ['Pitch Deck', 'Unique Advantage', 'Defensibility', 'pg_trgm'],
  },
  {
    id: 'pitch-gtm',
    code: '10',
    category: 'PITCH_DECK',
    title: '10. Go-To-Market Strategy',
    subtitle:
      'Medical college hub pilot rollout via pre-issued Partner IDs and patient-carried MBBS Doctor Case Sheets',
    summary:
      'Our distribution strategy starts with dense 1 km² medical-hub clusters where patients, specialist chambers, and independent pharmacies sit within walking distance.',
    bullets: [
      'Phase 1 — Medical Hub Pilot (Laxmipur, Rajshahi & Dhaka): Onboard 20+ independent retail pharmacies around major medical college hospital gates using zero-signup pre-issued Partner IDs (NDX-XXXX + PIN).',
      'Clinician Handoff Loop: Patients bring structured 1-page MBBS Doctor Case Sheets into 3-minute outpatient visits; doctors review chronological HPI and saved allergies in 10 seconds.',
      'Zero-Hardware Counter Retention: Pharmacists use Challan OCR, expiry quarantine & MPO return buckets, and DGDA antibiotic logging daily—keeping stock signals fresh for nearby patients.',
    ],
    tags: ['Pitch Deck', 'Go-To-Market', 'Pilot Strategy', 'Partner Network'],
  },
  {
    id: 'pitch-team',
    code: '11',
    category: 'PITCH_DECK',
    title: '11. Team — The Hustlers',
    subtitle:
      'Full-stack AI engineering, clinical flow QA, and stakeholder storytelling for Bangladesh healthcare',
    summary:
      'Built by The Hustlers—combining full-stack clinical AI systems architecture, rigorous end-to-end edge-case QA, and clear product storytelling.',
    bullets: [
      'Md. Azmayeen Fayekh — Team Lead & Full-Stack AI Architect (fayekh7565@gmail.com)',
      'Ali Abrar Moin — App Tester (QA, edge-case testing, clinical flow verification)',
      'Al Mubin — Presentation (Pitch delivery, demo storytelling, stakeholder communication)',
    ],
    tags: ['Pitch Deck', 'Team', 'The Hustlers'],
  },
  {
    id: 'pitch-vision',
    code: '12',
    category: 'PITCH_DECK',
    title: '12. Vision',
    subtitle:
      'The trusted personal clinical safety and last-mile medicine access layer for South Asia',
    summary:
      'Our vision is to eliminate preventable dispensing errors and fragmented health history across households, chambers, and neighborhood pharmacies—starting in Bangladesh.',
    bullets: [
      'Zero Preventable Dispensing Errors: Every handwritten prescription, strip, or typed regimen verified for generic identity, dosage schedule (1+0+1), and personal organ/allergy safety before the first dose.',
      'Longitudinal Memory Owned by the Family: Private on-device family records that travel cleanly into every 3-minute outpatient consultation via structured MBBS Case Sheets.',
      'Connected Neighborhood Pharmacies: Real-time local stock visibility and zero-hardware counter operations across all 64 districts.',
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
      'Target user personas and PersonalMD (Challenge 1.3) end-to-end clinical & dispensing workflows',
    summary:
      'NirnoyDx serves patients, family caregivers, chamber physicians, and independent pharmacists with plain-language bilingual UX and deterministic clinical safety checks.',
    bullets: [
      'Patients & Caregivers: Maintain multi-member longitudinal family profiles in local IndexedDB (or explore immediately via the 1-tap Rahim Uddin Sample Profile), verify prescriptions/strips/typed regimens with Bangla "ডাক্তারকে যা জিজ্ঞেস করবেন" guidance, and check symptoms.',
      'Chamber Physicians (MBBS / FCPS / MD): Scan a structured 1-page MBBS Case Sheet with chronological Presenting Complaints, HPI prose, attributed family profile history, and suggested workup in 10 seconds.',
      'Independent Pharmacists: Operate zero-hardware Partner Counter Mode (NDX-XXXX, plus nationwide demo NDX-DEMO) for 30-minute Realtime stock holds, dosage-form TTL decay, expiry quarantine & MPO return buckets, and DGDA antibiotic sales logs.',
      'Public Health & Supply Analysts (/insights): Inspect de-identified, k-anonymized (k >= 20) symptom and stock-out signals gated by EARS C2 local health notices and PDPA 2026 controls.',
    ],
    tags: ['Tech Docs', 'Product Overview', 'PersonalMD', 'User Personas'],
  },
  {
    id: 'doc-c-matrix',
    code: 'C',
    category: 'TECH_DOCS',
    title: 'C. Feature Matrix',
    subtitle:
      'Live production status across all core NirnoyDx clinical, pharmacy ops, and privacy subsystems',
    summary:
      'All core PersonalMD workflows, pharmacy counter operations, and PDPA 2026 analytics pipelines are live and verified.',
    bullets: [
      'Adaptive Prescription & Strip Verifier (/): Live — FULL_MATCH, RX_ONLY, STRIPS_ONLY, and TEXT_ONLY modes, server-enforced IRRELEVANT / WRONG_TAB_SYMPTOM hard-stop, LASA & lab/allergy checks with visible profile attribution, and Bangla "ডাক্তারকে যা জিজ্ঞেস করবেন".',
      'Check-Up & MBBS Case Sheet Engine (/triage): Live — 3-round adaptive history interview, zero-latency emergency red-flag short-circuit, usedProfileContext attribution pills, PDF/PNG/Code Case Sheet export, and 8-Division / 64-District specialist routing.',
      'Tokenized Medicine Explorer & Stock Radar (/medicines): Live — Multi-word tokenized search (Seclo 20, Sergel 20, Maxpro 20) with AbortController and atomic pagination, 30-minute Realtime holds, and universal demo pharmacy NDX-DEMO ("Live Demo · Nationwide").',
      'Pharmacy Partner Mode & PDPA /insights (/profiles?mode=partner & /insights): Live — Challan OCR, expiry quarantine & MPO return buckets, antibiotic log, unexposed private_analytics schema, HMAC-SHA256 HttpOnly sessions, and k >= 20 suppression.',
    ],
    tags: ['Tech Docs', 'Feature Matrix', 'System Status'],
  },
  {
    id: 'doc-d-architecture',
    code: 'D',
    category: 'TECH_DOCS',
    title: 'D. System Architecture',
    subtitle:
      'Local-first IndexedDB client, stateless Next.js API routes, resilient Gemini cascade, and hardened Supabase PostgreSQL',
    summary:
      'NirnoyDx combines a private on-device client vault with server-side multimodal orchestration, deterministic drug catalog RPCs, Supabase Realtime stock holds, and an isolated private_analytics schema.',
    bullets: [
      'Client Layer (Next.js App Router + React 19): Runs 5ms HTML5 Canvas Laplacian sharpness & glare checks, 1024px WebP compression (< 3.2 MB payload guard), AbortController-protected medicine search, and local IndexedDB family vault (nirnoydx_offline_db).',
      'API Gateway Layer (Next.js Route Handlers): Stateless routes (/api/verify, /api/clinical-triage, /api/medicines, /api/doctor-bangladesh, /api/pharmacy-radar, /api/pharmacy-ops, /api/insights, /api/docs) with strict schema validation and per-attempt failover timeouts.',
      'Multimodal AI & Enrichment Layer: Primary {{PRIMARY_AI_MODEL}} with automatic multi-tier Gemini cascade and 18s per-model failover guard, paired with live doctorbangladesh.com parsing and OpenStreetMap Overpass geocoding.',
      'Deterministic Data, Realtime & Private Analytics (Supabase PostgreSQL): {{BRANDS_COUNT}} brands, {{GENERICS_COUNT}} generics, pg_trgm RPCs, Realtime 30-min stock holds, and unexposed private_analytics schema accessed strictly through SECURITY DEFINER RPCs with SET search_path = "".',
    ],
    tags: ['Tech Docs', 'Architecture', 'Diagram'],
  },
  {
    id: 'doc-e-dataflow',
    code: 'E',
    category: 'TECH_DOCS',
    title: 'E. Clinical & Dispensing Data Flow',
    subtitle:
      'Deterministic 5-stage pipeline from raw patient input to attributed clinical guidance',
    summary:
      'Every submission passes through strict relevance, grounding, and profile-attribution gates so AI outputs remain bounded by deterministic rules.',
    bullets: [
      'Stage 1 — Client Pre-Check & Input Normalization (5ms): Validates image sharpness (Laplacian >= 75), lighting, and glare, compresses to 1024px WebP (< 3.2 MB), or routes text-only medicine queries directly to TEXT_ONLY verification.',
      'Stage 2 — Relevance Gate & Clinical-Prior Extraction ({{PRIMARY_AI_MODEL}}): Hard-stops non-medical uploads (IRRELEVANT) or symptom-only queries on the Verifier tab (WRONG_TAB_SYMPTOM); otherwise extracts C/C, Dx, Rx, and strips under strict JSON responseSchema.',
      'Stage 3 — Deterministic Catalog Resolution: Matches extracted or typed medicines against {{BRANDS_COUNT}} Supabase brands via multi-word tokenized / pg_trgm search or resolves unlisted strips through the Self-Healing Foil Generic loop.',
      'Stage 4 — Longitudinal Profile & Safety Audit: Cross-checks resolved generic safety_rules (renal, hepatic, asthma, pregnancy, allergy) against the active IndexedDB family profile and emits explicit usedProfileContext attribution tags.',
      'Stage 5 — Bilingual Verdict, Handoff & Realtime Stock Hold: Renders adaptive verdicts (hiding unused strip-comparison cards when not FULL_MATCH), Bangla doctor questions, 1-page MBBS Case Sheets, and 30-minute pharmacy stock holds.',
    ],
    tags: ['Tech Docs', 'Data Flow', 'Pipeline'],
  },
  {
    id: 'doc-f-stack',
    code: 'F',
    category: 'TECH_DOCS',
    title: 'F. Technology Stack',
    subtitle:
      'Zero-cost, high-reliability web & mobile architecture built for Bangladesh network conditions',
    summary:
      'Every package and infrastructure layer is chosen for fast mobile rendering, deterministic safety, and seamless Vercel + Supabase deployment.',
    bullets: [
      'Frontend Framework: Next.js App Router, React 19, TypeScript, Tailwind CSS v4 (@tailwindcss/postcss), Motion / Framer Motion, Lucide React icons, and programmatic jsPDF multi-page export.',
      'Bilingual Typography: Poppins for English paired with Nikosh Bangla Web Font (size-adjust: 112%, tabular-nums enforced on all clinical and database numbers).',
      'AI & Multimodal SDK: Official @google/genai SDK with centralized multi-tier model rotation ({{PRIMARY_AI_MODEL}} primary) and strict per-attempt timeout failover.',
      'Database & Realtime Backend: Supabase (@supabase/supabase-js) PostgreSQL with pg_trgm trigram indexing, Row-Level Security, SECURITY DEFINER RPCs (SET search_path = ""), private_analytics schema, and Supabase Realtime.',
      'Geospatial & Local Privacy: Leaflet + OpenStreetMap tiles & Overpass API for pharmacy/clinic mapping (excluding distant universal demo pins from fitBounds), plus native browser IndexedDB for private family records.',
    ],
    tags: ['Tech Docs', 'Tech Stack', 'Next.js', 'Supabase'],
  },
  {
    id: 'doc-g-api',
    code: 'G',
    category: 'TECH_DOCS',
    title: 'G. API Documentation',
    subtitle:
      'Structured REST & RPC endpoint reference for all NirnoyDx backend services',
    summary:
      'All server-side routes enforce strict JSON schemas, server-only credential isolation, cache-control headers, and graceful fallback behavior.',
    bullets: [
      'POST /api/verify — Adaptive prescription, strip, lab, and text-only verification (FULL_MATCH | RX_ONLY | STRIPS_ONLY | TEXT_ONLY | IRRELEVANT | WRONG_TAB_SYMPTOM) grounded in {{BRANDS_COUNT}} BD brands.',
      'POST /api/clinical-triage — Adaptive 3-round MBBS history interview with maxDuration = 120, 18s per-model failover, zero-latency red-flag short-circuits, and usedProfileContext attribution.',
      'GET /api/medicines — Multi-word tokenized & phonetic medicine search (Seclo 20, Sergel 20, Maxpro 20) with unified exact count, Cache-Control: no-store, and atomic offset pagination.',
      'GET /api/doctor-bangladesh — Live specialist & hospital chamber discovery across all 8 Divisions and 64 Districts with multi-step fallback cascade.',
      'GET & POST /api/pharmacy-radar + /api/pharmacy-ops — Nearby stock radar (including is_universal_demo nationwide NDX-DEMO bypass), 30-min Realtime stock holds, dosage-form TTL decay, expiry/MPO buckets, and DGDA antibiotic logs.',
      'GET & POST /api/insights + /api/docs — PDPA 2026 k-anonymized analytics (HMAC-SHA256 HttpOnly cookie auth) and versioned /docs telemetry, benchmark loader, and Admin PIN controls.',
    ],
    tags: ['Tech Docs', 'API Reference', 'REST Endpoints'],
  },
  {
    id: 'doc-h-data',
    code: 'H',
    category: 'TECH_DOCS',
    title: 'H. Data Layer & Self-Healing Catalog',
    subtitle:
      '{{BRANDS_COUNT}} indexed BD brands, {{GENERICS_COUNT}} canonical generics, self-healing foil loop, and local-first IndexedDB vault',
    summary:
      'NirnoyDx separates public clinical reference catalogs (Supabase PostgreSQL) from private household health histories (on-device IndexedDB) and de-identified population signals (private_analytics).',
    bullets: [
      'Canonical Generics Table (generics): {{GENERICS_COUNT}} active pharmaceutical ingredients with structured indication, dosage, contraindications, side effects, off-label context, and deterministic safety_rules JSONB.',
      'Commercial Brands Table (brands): {{BRANDS_COUNT}} Bangladeshi brand entries linked via generic_id with normalized strengths, dosage forms, manufacturers, and DGDA unit pricing.',
      'Self-Healing Foil Layer (discovered_brands): Automatically resolves newly launched physical strip packaging via its printed generic molecule and logs unseen brands for catalog enrichment.',
      'Local-First Family Vault (nirnoydx_offline_db): Multi-member profiles, chronic conditions, allergies, lab biomarkers, and verification history stay on-device in browser IndexedDB, plus a 1-tap Rahim Uddin (Sample Profile) demo fixture.',
    ],
    tags: ['Tech Docs', 'Data Layer', 'PostgreSQL', 'IndexedDB'],
  },
  {
    id: 'doc-i-ai',
    code: 'I',
    category: 'TECH_DOCS',
    title: 'I. AI Layer & Clinical Safety Guardrails',
    subtitle:
      'Multi-tier Gemini failover, deterministic red-flag short-circuits, irrelevant-photo hard-stops, and visible history attribution',
    summary:
      'Probabilistic AI reasoning is strictly bounded by deterministic pre-checks, post-checks, and transparent attribution so the system never fabricates clinical history or answers non-medical photos.',
    bullets: [
      'Fast-Failover Multi-Tier Gemini Cascade: Rotates automatically across free-tier Gemini models ({{PRIMARY_AI_MODEL}} primary) with an 18-second per-attempt failover guard and maxDuration = 120 on /api/clinical-triage.',
      'Zero-Latency Red-Flag Short-Circuit: Deterministic clinical rules immediately escalate acute chest pain/ACS, stroke symptoms, anaphylaxis/angioedema, hematemesis, and meningococcal rash to RED emergency guidance before calling the LLM.',
      'Server-Enforced Irrelevant-Photo Hard-Stop: Blocks selfies, landscapes, food, and non-medical uploads with IRRELEVANT status (and redirects symptom-only Verifier text with WRONG_TAB_SYMPTOM) instead of emitting templated medical advice.',
      'Contrastive LASA & Cut-Strip Safeguards: Inspects left-margin clinical context to separate look-alike brands (Seclo vs Secrin), flags cut/low-confidence strips as "Needs Confirmation", and emits plain-language usedProfileContext attribution tags.',
    ],
    tags: ['Tech Docs', 'AI Layer', 'Safety Guardrails', 'PersonalMD'],
  },
  {
    id: 'doc-j-roadmap',
    code: 'J',
    category: 'TECH_DOCS',
    title: 'J. Product Roadmap',
    subtitle:
      'From validated working prototype to BMDC clinician review and 1 km² medical-hub pharmacy pilot',
    summary:
      'Our roadmap prioritizes clinical validation and dense neighborhood pharmacy liquidity before scaling geographically.',
    bullets: [
      'Completed & Live (v3.0 Prototype): Adaptive Verifier (4 input modes + irrelevant hard-stop + Bangla doctor questions), 3-round Check-Up & MBBS Case Sheet with visible profile attribution, tokenized {{BRANDS_COUNT}}-brand explorer, Realtime 30-min Pharmacy Ops + NDX-DEMO, PDPA 2026 /insights, and 20/20 synthetic benchmark.',
      'Next Milestone — Clinician Review & Rajshahi Hub Pilot: Formal accuracy review with BMDC-registered physicians paired with a 1 km² Laxmipur (Rajshahi) medical-hub pilot covering 20+ independent pharmacies.',
      'Mid-Term — Divisional Expansion & Native Android Packaging: Roll out pre-issued Partner Pharmacy clusters across divisional medical college hubs and package offline-resilient Android Capacitor builds.',
      'Long-Term — Diagnostic & Chamber Ecosystem Integration: Direct QR/Share-Code intake with private diagnostic centers and clinic chamber systems under formal regulatory compliance.',
    ],
    tags: ['Tech Docs', 'Roadmap', 'Milestones'],
  },
  {
    id: 'doc-k-performance',
    code: 'K',
    category: 'TECH_DOCS',
    title: 'K. Performance & Reliability Engineering',
    subtitle:
      '5ms client image gate, tokenized indexed search with AbortController, 18s AI failover, and dosage-form TTL decay',
    summary:
      'Engineered to stay responsive on low-bandwidth mobile networks and busy retail pharmacy counters.',
    bullets: [
      '5ms Client-Side Image Quality Gate & 3.2 MB Payload Guard: Rejects blurry, dark, or glared photos on-device before compressing to 1024px WebP to avoid serverless HTTP 413 errors.',
      'Race-Free Tokenized Medicine Search: Splits multi-word queries ("Seclo 20", "Sergel 20", "Maxpro 20") across searchable columns with unified exact counts, Cache-Control: no-store, AbortController cancellation, and atomic pagination state.',
      'Serverless Timeout Hardening: /api/clinical-triage enforces maxDuration = 120 with 18s per-model timeout failovers, preventing 504 hangs when an upstream AI tier stalls.',
      'Dosage-Form TTL Decay & Realtime Holds: Adaptive stock decay presets (e.g., high-turnover tablets/syrups vs. chronic strips) paired with 30-minute Realtime holds reduce repeat pings to busy counters.',
    ],
    tags: ['Tech Docs', 'Performance', 'Reliability', 'TTL Decay'],
  },
  {
    id: 'doc-l-security',
    code: 'L',
    category: 'TECH_DOCS',
    title: 'L. Security & PDPA 2026 Privacy Architecture',
    subtitle:
      'Unexposed private_analytics schema, SECURITY DEFINER RPCs, HMAC-SHA256 HttpOnly sessions, and k >= 20 suppression',
    summary:
      'Privacy and access control are enforced structurally at the PostgreSQL schema, API cookie, and client storage boundaries.',
    bullets: [
      'Unexposed private_analytics Schema & Hardened RPCs: Population telemetry resides in a non-exposed private_analytics schema accessed strictly via SECURITY DEFINER RPCs with SET search_path = "" to prevent search-path hijacking.',
      'HMAC-SHA256 HttpOnly Cookie Auth (timingSafeEqual): /insights analyst sessions and Partner Mode actions use server-verified cryptographic signatures with constant-time comparison; secret PINs and API keys never leave the server.',
      'PDPA 2026 De-Identification & Suppression Floor: Under-18 records are excluded from analytics ingestion at the gate, zero PII leaves the device, aggregate cells enforce a k >= 20 suppression floor, and local health notices require EARS C2 statistical gating.',
      'Versioned /docs Access Gate: Public /docs visibility and Admin PIN controls are backed by public.docs_portal with automatic v3.0 content versioning so stale rows never overwrite live production documentation.',
    ],
    tags: ['Tech Docs', 'Security', 'PDPA 2026', 'Privacy'],
  },
  {
    id: 'doc-m-analytics',
    code: 'M',
    category: 'TECH_DOCS',
    title: 'M. Live System Telemetry & Synthetic Evaluation',
    subtitle:
      'Real-time Supabase PostgreSQL row counts paired with automated 20-case PersonalMD benchmark results',
    summary:
      'Every counter on /docs is queried directly from live Supabase tables or loaded from eval/results.json—no fabricated production traction claims.',
    bullets: [
      'Live Pharmaceutical Catalog: {{BRANDS_COUNT}} indexed Bangladeshi commercial brands and {{GENERICS_COUNT}} canonical generics queried directly from Supabase PostgreSQL.',
      'Live Pharmacy Network Telemetry: Real-time counts of registered partner pharmacies, live/cached stock checks, and self-healed discovered_brands entries.',
      'Automated Synthetic Evaluation (eval/results.json): Timestamped 20/20 (100%) pass rate across History Recall, Contraindication & ADR Safety, Emergency Escalation, and Catalog Grounding—clearly marked as synthetic prototype evaluation, not clinical validation.',
    ],
    tags: ['Tech Docs', 'Telemetry', 'Synthetic Benchmark'],
  },
  {
    id: 'doc-n-contributors',
    code: 'N',
    category: 'TECH_DOCS',
    title: 'N. Team & Contributors — The Hustlers',
    subtitle:
      'Core architecture, clinical QA testing, and presentation team — The Hustlers',
    summary:
      'NirnoyDx is built, verified, and presented by The Hustlers.',
    bullets: [
      'Md. Azmayeen Fayekh (Team Lead & Full-Stack AI Architect — fayekh7565@gmail.com): Full-stack clinical systems architecture, multimodal Gemini pipelines, deterministic PostgreSQL safety engine, PDPA 2026 analytics security, and UI/UX engineering.',
      'Ali Abrar Moin (App Tester): QA, edge-case testing, clinical flow verification, and multi-device regression testing across prescription verification, Check-Up triage, and pharmacy radar.',
      'Al Mubin (Presentation): Pitch delivery, demo storytelling, stakeholder communication, and live product presentation.',
    ],
    tags: ['Tech Docs', 'Contributors', 'The Hustlers'],
  },
  {
    id: 'doc-o-changelog',
    code: 'O',
    category: 'TECH_DOCS',
    title: 'O. Changelog & Release History',
    subtitle:
      'Evolution of NirnoyDx from v1.0 Prescription Verifier to v3.0 PersonalMD & Real-Time Pharmacy Ops',
    summary:
      'Chronological engineering release log tracking clinical safety, pharmacy operations, privacy hardening, and verification upgrades.',
    bullets: [
      'v3.0 (Current — v3.0-aibc2026) — Full PersonalMD Challenge 1.3 alignment (longitudinal IndexedDB family profiles + visible usedProfileContext attribution + 1-tap Rahim Uddin sample), adaptive Verifier modes (FULL_MATCH / RX_ONLY / STRIPS_ONLY / TEXT_ONLY + irrelevant-photo hard-stop + Bangla doctor questions), tokenized multi-word medicine search, Realtime 30-min pharmacy holds + universal NDX-DEMO, PDPA 2026 /insights (k >= 20, EARS C2, HMAC-SHA256), 20/20 synthetic benchmark, and programmatic multi-page jsPDF export.',
      'v2.5 — Multi-tier Gemini cascade, phonetic medicine search (K/C, S/C, G/J/Z), 3.2 MB media payload guard, cut-strip "Needs Confirmation" badges, and standalone /docs portal.',
      'v2.0 — Unified Multimodal Check-Up Tab (Symptom + Multi-Photo + Conditional 8s Silent Video), 3-round MBBS history rules, and 10-second printable/PNG Doctor Case Sheet with 8-Division / 64-District specialist routing.',
      'v1.0 — Core Prescription vs. Dispensed Medicine Strip Verifier, {{BRANDS_COUNT}}-brand Bangladesh medicine directory, and local-first family safety profiles.',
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
      'Adaptive prescription, strip, lab, and text-only verification (FULL_MATCH | RX_ONLY | STRIPS_ONLY | TEXT_ONLY | IRRELEVANT | WRONG_TAB_SYMPTOM) grounded in {{BRANDS_COUNT}} BD brands with Bangla doctor questions and profile attribution.',
    requestParams:
      '{ images?: [{ id, base64Data, mimeType }], voiceAudio?, symptomsText?, patientProfile?, language: "bn" | "en" }',
    responseShape:
      '{ verificationMode, inputStatus, overallStatus, auditItems, usedProfileContext, doctorQuestions, clinicalAlerts, meta: { modelUsed } }',
  },
  {
    method: 'POST',
    path: '/api/clinical-triage',
    auth: 'Public (Server-side Gemini & Supabase keys; maxDuration=120)',
    summary:
      'Adaptive 3-round MBBS history interview with 18s per-model failover, deterministic emergency red-flag short-circuits, visible usedProfileContext attribution, and Doctor Case Sheet synthesis.',
    requestParams:
      '{ sessionState, symptomText, photos?, roundAnswers?, memberProfile?, respondentRelationship?, language }',
    responseShape:
      '{ status: "NEEDS_FOLLOWUP" | "COMPLETED", questions?, usedProfileContext, result?: { urgencyLevel, caseSheet, specialistRouting }, modelUsed }',
  },
  {
    method: 'GET',
    path: '/api/medicines',
    auth: 'Public (Cache-Control: no-store)',
    summary:
      'Multi-word tokenized & phonetic search across {{BRANDS_COUNT}} Bangladeshi brands and {{GENERICS_COUNT}} generics (e.g., Seclo 20, Sergel 20, Maxpro 20) with unified exact counts and atomic offset pagination.',
    requestParams:
      '?q=<query>&category=ALL|GASTRIC|FEVER_PAIN|ANTIBIOTIC|HIGH_BP|DIABETES|ALLERGY_ASTHMA&offset=0&limit=30',
    responseShape:
      '{ medicines: MedicineExplorerItem[], totalCount: number, offset: number, limit: number, hasMore: boolean, echoQuery: string }',
  },
  {
    method: 'GET',
    path: '/api/doctor-bangladesh',
    auth: 'Public',
    summary:
      'Resolves specialist doctors and hospital chambers across all 8 Divisions and 64 Districts with multi-step specialty/city fallback cascade.',
    requestParams: '?specialty=<slug>&city=<districtSlug>&lat=<number>&lng=<number>',
    responseShape:
      '{ specialists: SpecialistDoctorItem[], clinics: ClinicDirectoryItem[], effectiveCity, usedFallback, fallbackNote }',
  },
  {
    method: 'POST',
    path: '/api/pharmacy-radar',
    auth: 'Public for PING_STOCK / Partner ID + PIN for VERIFY_PARTNER & RESPOND_STOCK',
    summary:
      'Nearby pharmacy stock radar with universal demo bypass (is_universal_demo = true for NDX-DEMO -> "Live Demo · Nationwide"), dosage-form TTL decay, and Realtime stock pings.',
    requestParams:
      '{ action: "PING_STOCK" | "VERIFY_PARTNER" | "RESPOND_STOCK" | "TOGGLE_OPEN", pharmacyId?, partnerCode?, secretPin?, status? }',
    responseShape:
      '{ ok: true, pharmacies?: PublicPharmacy[], stockStatus?: PharmacyStockStatusRow } (secret_pin strictly stripped)',
  },
  {
    method: 'POST',
    path: '/api/pharmacy-ops',
    auth: 'Partner ID + PIN / Signed Partner Session',
    summary:
      'Zero-hardware Pharmacy Partner counter ops: 30-minute Realtime patient holds, Challan OCR intake, expiry quarantine & MPO return buckets, and DGDA antibiotic sales logs.',
    requestParams:
      '{ action: "HOLD_STOCK" | "RESOLVE_HOLD" | "CHALLAN_OCR" | "LOG_ANTIBIOTIC" | "EXPIRY_BUCKETS", partnerCode, ...payload }',
    responseShape:
      '{ ok: true, holds?, expiryBuckets?, antibioticLog?, challanItems? }',
  },
  {
    method: 'GET',
    path: '/api/insights',
    auth: 'HMAC-SHA256 HttpOnly Cookie Session (timingSafeEqual)',
    summary:
      'PDPA 2026 public health & supply analytics reading unexposed private_analytics via SECURITY DEFINER RPCs (SET search_path = ""), under-18 exclusion, k >= 20 suppression, and EARS C2 gating.',
    requestParams: '?division=<slug>&windowDays=14|30&previewMode=live|scale',
    responseShape:
      '{ ok: true, suppressedCells, earsNotices, symptomTrends, stockoutSignals, privacyGuarantees }',
  },
  {
    method: 'GET',
    path: '/api/docs',
    auth: 'Public (Schedule-gated) / Admin PIN for POST mutations',
    summary:
      'Serves versioned v3.0-aibc2026 documentation, live Supabase PostgreSQL table counts, bundled eval/results.json benchmark data, and Admin PIN portal management.',
    requestParams: 'GET /api/docs | POST { action: "VERIFY_PIN" | "UPDATE_ACCESS" | "SAVE_DRAFT" | "PUBLISH_CONTENT" | "RESTORE_VERSION" | "UPDATE_TEAM", adminPin }',
    responseShape:
      '{ ok: true, portal: RedactedDocsPortalRow, access, liveMetrics, featureMatrix, apiEndpoints, changelog, benchmarkResults }',
  },
];

export const DOCS_FEATURE_MATRIX_ROWS: DocsFeatureMatrixRow[] = [
  {
    module: 'Adaptive Prescription & Strip Verifier',
    route: '/',
    status: 'Live',
    capabilities:
      'FULL_MATCH, RX_ONLY, STRIPS_ONLY & TEXT_ONLY modes, irrelevant-photo hard-stop (IRRELEVANT / WRONG_TAB_SYMPTOM), LASA swap detection, visible profile attribution, and Bangla "ডাক্তারকে যা জিজ্ঞেস করবেন".',
    verificationLayer: '{{PRIMARY_AI_MODEL}} Cascade + Supabase pg_trgm + Deterministic Safety Rules',
  },
  {
    module: 'Check-Up & MBBS Case Sheet Engine',
    route: '/triage',
    status: 'Live',
    capabilities:
      '3-round adaptive history interview, zero-latency emergency red-flag short-circuit, usedProfileContext pills, printable/PNG MBBS Case Sheet, and 8-Division / 64-District specialist routing.',
    verificationLayer: 'Deterministic Red-Flag Gate + 18s Per-Model Failover + maxDuration=120',
  },
  {
    module: '{{BRANDS_COUNT}} Medicine & Price Directory',
    route: '/medicines',
    status: 'Live',
    capabilities:
      'Multi-word tokenized search (Seclo 20, Sergel 20, Maxpro 20), phonetic & typo tolerance, AbortController race guard, atomic pagination, DGDA unit prices, and same-generic swaps.',
    verificationLayer: 'Unified Supabase Exact-Count Token Query + IndexedDB Offline Vault',
  },
  {
    module: 'Pharmacy Stock Radar & Counter Ops',
    route: '/medicines & /profiles?mode=partner',
    status: 'Live',
    capabilities:
      '30-minute Realtime stock holds, dosage-form TTL decay presets, expiry quarantine & MPO return buckets, DGDA antibiotic logging, and universal live demo NDX-DEMO ("Live Demo · Nationwide").',
    verificationLayer: 'Supabase Realtime + SECURITY DEFINER RPCs + Haversine & Universal Demo Gate',
  },
  {
    module: 'Family Safety Profiles & Longitudinal Vault',
    route: '/profiles',
    status: 'Live',
    capabilities:
      'Local-first multi-member family records (conditions, allergies, labs, regular meds), 1-tap Rahim Uddin (Sample Profile) demo loader, and explicit saved-profile attribution across routes.',
    verificationLayer: 'Local-First Browser IndexedDB (nirnoydx_offline_db)',
  },
  {
    module: 'PDPA 2026 Analytics & Health Insights',
    route: '/insights',
    status: 'Live',
    capabilities:
      'De-identified regional symptom and stock-out analytics, EARS C2 local health notice gating, Scale Preview mode, and analyst session controls.',
    verificationLayer: 'private_analytics Schema + SECURITY DEFINER (SET search_path="") + HMAC-SHA256 + k>=20',
  },
];

export const DOCS_CHANGELOG_ENTRIES: DocsChangelogEntry[] = [
  {
    version: 'v3.0.0',
    releaseDate: 'December 2026',
    title: 'PersonalMD (Challenge 1.3) Alignment, Realtime Pharmacy Ops, PDPA 2026 /insights & Programmatic PDF Export',
    highlights: [
      'Added adaptive Verifier modes (FULL_MATCH, RX_ONLY, STRIPS_ONLY, TEXT_ONLY), server-enforced irrelevant-photo hard-stops (IRRELEVANT / WRONG_TAB_SYMPTOM), visible usedProfileContext attribution, and Bangla "ডাক্তারকে যা জিজ্ঞেস করবেন" output.',
      'Upgraded /api/medicines to multi-word tokenized search (Seclo 20, Sergel 20, Maxpro 20) with AbortController race protection, atomic pagination, and Cache-Control: no-store; hardened /api/clinical-triage with maxDuration=120 and 18s per-model failover.',
      'Shipped Realtime 30-minute pharmacy stock holds, dosage-form TTL decay, expiry quarantine & MPO return buckets, DGDA antibiotic logs, and universal live demo pharmacy NDX-DEMO ("Live Demo · Nationwide").',
      'Hardened /insights for PDPA 2026 (private_analytics schema, SECURITY DEFINER RPCs with SET search_path="", HMAC-SHA256 HttpOnly sessions, under-18 exclusion, k >= 20 suppression, EARS C2 gating) and verified 20/20 (100%) on the PersonalMD synthetic benchmark.',
      'Replaced print-capture export with programmatic multi-page jsPDF generation, synced full PersonalMD sections into Markdown exports, and versioned /docs content (v3.0-aibc2026) under The Hustlers.',
    ],
  },
  {
    version: 'v2.5.0',
    releaseDate: 'November 2026',
    title: 'Multi-Tier Gemini Cascade, Phonetic Search & Standalone /docs Portal',
    highlights: [
      'Built resilient multi-tier Gemini free-model rotation with strict JSON responseSchema validation.',
      'Added phonetic and typo-tolerant medicine search handling K/C, S/C, G/J/Z, X/KS, and PH/F confusions.',
      'Hardened media uploads with a 5ms Laplacian blur/glare gate, 3.2 MB payload ceiling, and cut-strip "Needs Confirmation" badges.',
    ],
  },
  {
    version: 'v2.0.0',
    releaseDate: 'October 2026',
    title: 'Unified Multimodal Check-Up & 10-Second MBBS Doctor Case Sheet',
    highlights: [
      'Combined symptom entry, multi-photo uploads, and 3-round adaptive clinical history rules with zero-latency red-flag short-circuits.',
      'Added 1-page printable/PNG MBBS Doctor Case Sheet and 8-Division / 64-District live specialist & hospital chamber routing.',
    ],
  },
  {
    version: 'v1.0.0',
    releaseDate: 'June 2026',
    title: 'Core Prescription & Dispensed Medicine Strip Verifier',
    highlights: [
      'Launched multi-image prescription vs. physical medicine strip cross-checking with bilingual Bangla/English verdicts.',
      'Indexed {{BRANDS_COUNT}} Bangladeshi commercial brands and {{GENERICS_COUNT}} canonical generics with deterministic renal, hepatic, asthma, and pregnancy safety rules.',
      'Built local-first IndexedDB offline vault for private multi-member family safety profiles.',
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
 * Ensures any `docs_portal` row loaded from Supabase has mandatory team members (`The Hustlers`)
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
    version: raw?.version || DOCS_CONTENT_VERSION,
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
      'Live Supabase PostgreSQL catalog with {{BRANDS_COUNT}} Bangladeshi commercial brands and {{GENERICS_COUNT}} canonical generics.',
      'Adaptive Verifier (FULL_MATCH, RX_ONLY, STRIPS_ONLY, TEXT_ONLY + irrelevant-photo hard-stop + Bangla "ডাক্তারকে যা জিজ্ঞেস করবেন") and bilingual Check-Up triage with deterministic red-flag short-circuits.',
      'Local-first IndexedDB family profiles with visible saved-profile attribution pills (usedProfileContext) on Check-Up results, Doctor Case Sheets, and prescription warnings.',
      'Operational Pharmacy Partner counter mode (Realtime 30-min stock holds, dosage-form TTL decay, Challan OCR, expiry quarantine & MPO return buckets, DGDA antibiotic log) and PDPA 2026 /insights pipeline (private_analytics, HMAC-SHA256, k >= 20, EARS C2).',
    ],
  },
  {
    id: 'seeded',
    title: 'Seeded / Simulated for Demo',
    bullets: [
      'One-tap Rahim Uddin (Sample Profile) longitudinal record stored locally with an explicit muted "Sample Profile" badge.',
      'Universal live demo pharmacy NDX-DEMO (Nirnoy Model Pharmacy, is_universal_demo = true) displaying "Live Demo · Nationwide" for live counter & stock-radar walkthroughs.',
      '/insights Scale Preview mode illustrating regional syndromic & stock-out dashboards alongside live k-anonymized telemetry.',
      '20 synthetic clinical scenarios in eval/personalmd-benchmark.json (results in eval/results.json) for automated prototype evaluation.',
    ],
  },
  {
    id: 'limitations',
    title: 'Current Limitations & Next Milestone',
    bullets: [
      '$0 realized revenue — pre-commercial working prototype built for HealthSphere AI.',
      'No formal clinical validation or regulatory approval yet — synthetic benchmark cases verify prototype guardrails only, never replacing an MBBS physician.',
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
 * Interpolates live production counts (`{{BRANDS_COUNT}}`, `{{GENERICS_COUNT}}`, `{{PRIMARY_AI_MODEL}}`)
 * and replaces any legacy hardcoded brand/generic numbers (`21,480+`, `21,000+`, `~1,800`, `1,812+`)
 * so rendered `/docs` copy and all exports stay 100% consistent with live Supabase telemetry.
 */
export function interpolateLiveMetricsCopy(
  text: string,
  metrics: DocsLiveMetrics
): string {
  if (!text) return text;
  const brandsStr = Number(metrics?.brandsCount || 0).toLocaleString('en-US');
  const genericsStr = Number(metrics?.genericsCount || 0).toLocaleString('en-US');
  const primaryModel = metrics?.primaryAiModel || 'gemini-3.8-flash';

  return text
    .replace(/\{\{BRANDS_COUNT\}\}/g, brandsStr)
    .replace(/\{\{GENERICS_COUNT\}\}/g, genericsStr)
    .replace(/\{\{PRIMARY_AI_MODEL\}\}/g, primaryModel)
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
  lines.push(`- **Content Version:** \`${DOCS_CONTENT_VERSION}\``);
  lines.push(`- **Last Updated:** ${new Date(portal.updated_at).toUTCString()}`);
  lines.push(
    `- **Primary AI Engine:** \`${metrics.primaryAiModel}\` (cascade: ${metrics.aiCascadeModels.join(' → ')})`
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
    `- **Self-Healed Discovered Brands:** ${Number(metrics.discoveredBrandsCount || 0).toLocaleString('en-US')}`
  );
  if (benchmark) {
    lines.push(
      `- **PersonalMD Synthetic Benchmark:** ${benchmark.summary.passed}/${benchmark.summary.total} passed (${benchmark.summary.passRate}%)`
    );
  }
  if (metrics.specialistsCount > 0 || metrics.clinicsCount > 0) {
    lines.push(
      `- **Indexed Specialists & Clinics:** ${metrics.specialistsCount.toLocaleString('en-US')} specialists · ${metrics.clinicsCount.toLocaleString('en-US')} clinics`
    );
  }
  if (metrics.caseSheetsCount > 0) {
    lines.push(
      `- **Generated Doctor Case Sheets:** ${metrics.caseSheetsCount.toLocaleString('en-US')}`
    );
  }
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
    const emailPart = member.email ? ` (\`${member.email}\`)` : '';
    lines.push(`- **${member.fullName}** — ${member.role}${emailPart}`);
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
    pharmaciesCount: 0,
    stockChecksCount: 0,
    discoveredBrandsCount: 0,
    specialistsCount: 0,
    clinicsCount: 0,
    caseSheetsCount: 0,
    unitTestSuitesCount: 0,
    unitTestCasesCount: 0,
    primaryAiModel: 'gemini-3.8-flash',
    aiCascadeModels: [
      'gemini-3.8-flash',
      'gemini-3.7-flash',
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash',
    ],
    syncedAt: '2026-12-26T00:00:00.000Z',
    source: 'hybrid_catalog',
  };
}
