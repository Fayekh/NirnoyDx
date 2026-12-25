'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileCode2,
  FlaskConical,
  Scale,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';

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

export const PERSONALMD_NAV_ITEMS = [
  { id: 'personalmd-traceability', code: 'P1', label: 'Traceability Matrix' },
  { id: 'personalmd-benchmark', code: 'P2', label: 'Synthetic Benchmark' },
  { id: 'personalmd-competition', code: 'P3', label: 'Competitive Matrix' },
  { id: 'personalmd-provenance', code: 'P4', label: 'Stage & Limitations' },
  { id: 'personalmd-economics', code: 'P5', label: 'Unit Economics & Scale' },
] as const;

const TRACEABILITY_ROWS = [
  {
    criterion: 'Onboarding & Consent',
    files: [
      'components/QuickProfileModal.tsx',
      'app/profiles/page.tsx',
      'components/layout/app-shell.tsx',
      'lib/analytics-ingest.ts',
    ],
    routes: '/profiles, /',
    status: 'VERIFIED' as const,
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
    status: 'VERIFIED' as const,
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
    status: 'VERIFIED' as const,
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
    status: 'VERIFIED' as const,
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
    status: 'VERIFIED' as const,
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
    status: 'SUPPORTED' as const,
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
    status: 'VERIFIED' as const,
  },
];

const COMPETITIVE_ROWS = [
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

const SCALE_STREAMS = [
  {
    stream: '1. Pharmacy Partner SaaS',
    footprint: 'Independent pharmacies across South & Southeast Asia (BD, India, Pakistan, Indonesia, Philippines)',
    assumptions: '~500,000 active shops at ~$6/mo blended regional ARPU (BD entry tier ৳500/mo ≈ $4.20/mo)',
    annualRevenue: '$36.0M',
  },
  {
    stream: '2. Diagnostic & Clinic Booking / Case-Sheet Handoff Fees',
    footprint: 'High-volume diagnostic centers & specialist chambers integrated with Doctor Case Sheet referrals',
    assumptions: '~13M completed lab/clinic referrals/yr at ~$3.00 blended platform coordination fee',
    annualRevenue: '$39.0M',
  },
  {
    stream: '3. De-Identified Regional Health & Supply Insights (Enterprise)',
    footprint: 'Public health agencies, NGOs, and pharma supply-chain planners (strictly k-anonymized, zero PII)',
    assumptions: '~250 enterprise & institutional annual licenses across multi-country syndromic + stock-out feeds',
    annualRevenue: '$25.0M',
  },
];

interface PersonalMdEvidenceSectionsProps {
  benchmarkResults: BenchmarkResultsPayload | null;
}

export function PersonalMdEvidenceSections({
  benchmarkResults,
}: PersonalMdEvidenceSectionsProps) {
  const [showAllCases, setShowAllCases] = useState(false);

  return (
    <div className="space-y-6 pt-2">
      {/* Banner Header for Part C */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#133829]">
            Part C · Challenge 1.3 (PersonalMD) Evaluation Evidence
          </span>
          <h2 className="text-2xl font-bold text-[#111815] tracking-tight">
            Traceability, Reproducible Benchmark &amp; Honest Economics
          </h2>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#EAF0EC] border border-[#133829]/15 text-[#133829] text-xs font-semibold">
          5 Verification Sections
        </span>
      </div>

      {/* =====================================================================
          P1: PERSONALMD TRACEABILITY MATRIX
      ===================================================================== */}
      <article
        id="personalmd-traceability"
        className="scroll-mt-24 bg-white rounded-3xl border border-[#E4EAE6] p-5 sm:p-7 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-[#133829] text-white text-[11px] font-bold tabular-nums">
                P1
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#53645C]">
                Codebase Verification
              </span>
            </div>
            <h3 className="text-xl font-bold text-[#111815]">
              PersonalMD (Challenge 1.3) Traceability Matrix
            </h3>
            <p className="text-sm text-[#53645C] mt-1">
              Direct mapping from Challenge 1.3 evaluation criteria to inspected repository source files and live application routes.
            </p>
          </div>
          <FileCode2 className="w-5 h-5 text-[#133829] shrink-0 hidden sm:block" />
        </div>

        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full min-w-[680px] text-left border-collapse text-xs sm:text-[13px]">
            <thead>
              <tr className="border-b border-[#E4EAE6] text-[#53645C] uppercase text-[11px] tracking-wider">
                <th className="py-2.5 pr-3 font-bold">PersonalMD Criterion</th>
                <th className="py-2.5 px-3 font-bold">Inspected Source Files</th>
                <th className="py-2.5 px-3 font-bold">Live Route(s)</th>
                <th className="py-2.5 pl-3 font-bold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF3F0]">
              {TRACEABILITY_ROWS.map((row) => (
                <tr key={row.criterion} className="align-top">
                  <td className="py-3 pr-3 font-bold text-[#111815] whitespace-nowrap">
                    {row.criterion}
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex flex-wrap gap-1.5">
                      {row.files.map((file) => (
                        <code
                          key={file}
                          className="px-2 py-0.5 rounded-lg bg-[#F4F6F4] border border-[#E4EAE6] text-[11px] text-[#36453E]"
                        >
                          {file}
                        </code>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono text-[11.5px] text-[#133829] whitespace-nowrap">
                    {row.routes}
                  </td>
                  <td className="py-3 pl-3 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        row.status === 'VERIFIED'
                          ? 'bg-[#DFF5E8] text-[#157F4B]'
                          : 'bg-[#FBF0D1] text-[#B46914]'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>

      {/* =====================================================================
          P2: SYNTHETIC BENCHMARK & EVALUATION PROOF (LIVE FILE READER)
      ===================================================================== */}
      <article
        id="personalmd-benchmark"
        className="scroll-mt-24 bg-white rounded-3xl border border-[#E4EAE6] p-5 sm:p-7 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-[#133829] text-white text-[11px] font-bold tabular-nums">
                P2
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#53645C]">
                Reproducible Live Evaluation
              </span>
            </div>
            <h3 className="text-xl font-bold text-[#111815]">
              Synthetic Benchmark &amp; Evaluation Proof
            </h3>
            <p className="text-sm text-[#53645C] mt-1">
              Live output read directly from <code className="px-1.5 py-0.5 rounded bg-[#F4F6F4] text-[#133829] text-xs">eval/results.json</code> — never hardcoded or fabricated.
            </p>
          </div>
          <FlaskConical className="w-5 h-5 text-[#133829] shrink-0 hidden sm:block" />
        </div>

        {/* Mandatory Prototype Evaluation Disclaimer */}
        <div className="rounded-2xl bg-[#FBF0D1]/70 border border-[#B46914]/25 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-[13px] text-[#7A440B]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B46914]" />
          <p className="font-medium leading-relaxed">
            Evaluated on 20 labeled synthetic clinical scenarios; not a clinical trial, medical device, or regulatory approval.
          </p>
        </div>

        {!benchmarkResults ? (
          <div className="rounded-2xl bg-[#F4F6F4] border border-[#E4EAE6] p-5 space-y-2">
            <p className="text-sm font-semibold text-[#111815]">
              No live benchmark artifact found yet.
            </p>
            <p className="text-xs sm:text-sm text-[#53645C] leading-relaxed">
              Benchmark suite committed at{' '}
              <code className="px-1.5 py-0.5 rounded bg-white border border-[#E4EAE6] text-[#133829]">
                eval/personalmd-benchmark.json
              </code>{' '}
              — run{' '}
              <code className="px-1.5 py-0.5 rounded bg-white border border-[#E4EAE6] text-[#133829]">
                node eval/run-eval.mjs &lt;base_url&gt;
              </code>{' '}
              to generate timestamped results.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Run Metadata Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-[#EAF0EC] border border-[#133829]/15 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#53645C]">
                  Overall Pass Rate
                </div>
                <div className="text-2xl font-bold text-[#133829] tabular-nums mt-1">
                  {benchmarkResults.summary.passed}/{benchmarkResults.summary.total}{' '}
                  <span className="text-sm font-semibold">
                    ({benchmarkResults.summary.passRate}%)
                  </span>
                </div>
              </div>
              <div className="rounded-2xl bg-[#F4F6F4] border border-[#E4EAE6] p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#53645C]">
                  Avg Latency
                </div>
                <div className="text-2xl font-bold text-[#111815] tabular-nums mt-1">
                  {benchmarkResults.summary.avgLatencyMs} ms
                </div>
              </div>
              <div className="rounded-2xl bg-[#F4F6F4] border border-[#E4EAE6] p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#53645C]">
                  Model(s) Used
                </div>
                <div className="text-xs font-bold text-[#111815] mt-1.5 break-words">
                  {(benchmarkResults.modelsUsed && benchmarkResults.modelsUsed.length > 0
                    ? benchmarkResults.modelsUsed.join(', ')
                    : benchmarkResults.modelUsed) || 'deterministic'}
                </div>
              </div>
              <div className="rounded-2xl bg-[#F4F6F4] border border-[#E4EAE6] p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#53645C]">
                  Executed At
                </div>
                <div className="text-xs font-semibold text-[#111815] tabular-nums mt-1.5">
                  {new Date(benchmarkResults.runAt).toLocaleString()}
                </div>
                <div className="text-[11px] text-[#53645C] truncate mt-0.5">
                  {benchmarkResults.targetUrl}
                </div>
              </div>
            </div>

            {/* 4-Category Breakdown Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {benchmarkResults.categories.map((cat) => {
                const allPassed = cat.passed === cat.total && cat.total > 0;
                return (
                  <div
                    key={cat.id}
                    className="rounded-2xl bg-white border border-[#E4EAE6] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                          allPassed
                            ? 'bg-[#DFF5E8] text-[#157F4B]'
                            : 'bg-[#FBF0D1] text-[#B46914]'
                        }`}
                      >
                        {cat.passed}/{cat.total} ({cat.passRate}%)
                      </span>
                      <span className="text-[11px] text-[#53645C] tabular-nums">
                        {cat.avgLatencyMs}ms avg
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#111815] leading-snug">
                      {cat.label}
                    </p>
                    <div className="h-1.5 rounded-full bg-[#EFF3F0] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, Math.max(0, cat.passRate))}%`,
                          backgroundColor: allPassed ? '#157F4B' : '#B46914',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Toggleable Detailed Per-Case Outcomes */}
            <div className="border-t border-[#EFF3F0] pt-3">
              <button
                type="button"
                onClick={() => setShowAllCases((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#133829] hover:underline cursor-pointer"
              >
                {showAllCases ? (
                  <>
                    <ChevronUp className="w-4 h-4" />
                    Hide 20 individual case outcomes
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4" />
                    Inspect all {benchmarkResults.cases.length} synthetic case outcomes
                  </>
                )}
              </button>

              {showAllCases && (
                <div className="overflow-x-auto mt-3">
                  <table className="w-full min-w-[640px] text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E4EAE6] text-[#53645C] uppercase text-[10.5px] tracking-wider">
                        <th className="py-2 pr-2 font-bold">Case</th>
                        <th className="py-2 px-2 font-bold">Scenario</th>
                        <th className="py-2 px-2 font-bold">Observed</th>
                        <th className="py-2 px-2 font-bold text-right">Latency</th>
                        <th className="py-2 pl-2 font-bold text-right">Result</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFF3F0]">
                      {benchmarkResults.cases.map((c) => (
                        <tr key={c.id}>
                          <td className="py-2 pr-2 font-bold tabular-nums text-[#133829]">
                            {c.id}
                          </td>
                          <td className="py-2 px-2 text-[#111815] font-medium">
                            {c.title}
                          </td>
                          <td className="py-2 px-2 text-[#53645C] font-mono text-[11px]">
                            {c.failureReason || c.summaryNote || `HTTP ${c.httpStatus}`}
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums text-[#53645C]">
                            {c.latencyMs}ms
                          </td>
                          <td className="py-2 pl-2 text-right">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                c.passed
                                  ? 'bg-[#DFF5E8] text-[#157F4B]'
                                  : 'bg-[#FDE2E2] text-[#C53030]'
                              }`}
                            >
                              {c.passed ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <X className="w-3 h-3" />
                              )}
                              {c.passed ? 'PASS' : 'FAIL'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </article>

      {/* =====================================================================
          P3: COMPETITIVE COMPARISON MATRIX
      ===================================================================== */}
      <article
        id="personalmd-competition"
        className="scroll-mt-24 bg-white rounded-3xl border border-[#E4EAE6] p-5 sm:p-7 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-[#133829] text-white text-[11px] font-bold tabular-nums">
                P3
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#53645C]">
                Market Positioning
              </span>
            </div>
            <h3 className="text-xl font-bold text-[#111815]">
              Competitive Comparison Matrix
            </h3>
            <p className="text-sm text-[#53645C] mt-1">
              How NirnoyDx bridges patient longitudinal safety, clinical handoff, and neighborhood pharmacy execution compared to existing tools in Bangladesh.
            </p>
          </div>
          <Scale className="w-5 h-5 text-[#133829] shrink-0 hidden sm:block" />
        </div>

        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full min-w-[780px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E4EAE6] text-[#53645C] uppercase text-[10.5px] tracking-wider">
                <th className="py-2.5 pr-3 font-bold">Capability</th>
                <th className="py-2.5 px-3 font-bold bg-[#EAF0EC] text-[#133829] rounded-t-xl">
                  NirnoyDx
                </th>
                <th className="py-2.5 px-3 font-bold">MedEx</th>
                <th className="py-2.5 px-3 font-bold">Generic AI Chatbots</th>
                <th className="py-2.5 px-3 font-bold">Telemedicine Apps</th>
                <th className="py-2.5 pl-3 font-bold">Desktop Pharmacy POS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF3F0]">
              {COMPETITIVE_ROWS.map((row) => (
                <tr key={row.dimension} className="align-top">
                  <td className="py-3 pr-3 font-bold text-[#111815]">
                    {row.dimension}
                  </td>
                  <td className="py-3 px-3 bg-[#EAF0EC]/50 font-semibold text-[#133829]">
                    {row.nirnoy}
                  </td>
                  <td className="py-3 px-3 text-[#53645C]">{row.medex}</td>
                  <td className="py-3 px-3 text-[#53645C]">{row.chatbots}</td>
                  <td className="py-3 px-3 text-[#53645C]">{row.telemed}</td>
                  <td className="py-3 pl-3 text-[#53645C]">{row.pos}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>

      {/* =====================================================================
          P4: HONEST STAGE, DATA PROVENANCE & LIMITATIONS
      ===================================================================== */}
      <article
        id="personalmd-provenance"
        className="scroll-mt-24 bg-white rounded-3xl border border-[#E4EAE6] p-5 sm:p-7 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-[#133829] text-white text-[11px] font-bold tabular-nums">
                P4
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#53645C]">
                Transparency &amp; Clinical Boundaries
              </span>
            </div>
            <h3 className="text-xl font-bold text-[#111815]">
              Honest Stage, Data Provenance &amp; Limitations
            </h3>
            <p className="text-sm text-[#53645C] mt-1">
              Clear separation between live production systems, demo fixtures, and open validation milestones.
            </p>
          </div>
          <ShieldCheck className="w-5 h-5 text-[#133829] shrink-0 hidden sm:block" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1: Real & Live */}
          <div className="rounded-2xl bg-[#DFF5E8]/45 border border-[#157F4B]/20 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-[#157F4B] font-bold text-xs uppercase tracking-wider">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Real &amp; Live Today
            </div>
            <ul className="space-y-1.5 text-xs text-[#111815] leading-relaxed">
              <li>
                • Live Supabase PostgreSQL catalog with 21,000+ Bangladeshi commercial brands and ~1,800 canonical generics.
              </li>
              <li>
                • Live Gemini multimodal prescription/strip verification, bilingual Check-Up triage, and deterministic red-flag short-circuits.
              </li>
              <li>
                • Local-first IndexedDB family profiles with visible saved-profile attribution pills on warnings and Doctor Case Sheets.
              </li>
              <li>
                • Operational Pharmacy Partner counter mode (Challan OCR, expiry &amp; MPO return sheets, DGDA antibiotic log, 30-min stock holds) and live <code className="px-1 rounded bg-white/80">/insights</code> pipeline.
              </li>
            </ul>
          </div>

          {/* Card 2: Seeded / Simulated for Demo */}
          <div className="rounded-2xl bg-[#FBF0D1]/55 border border-[#B46914]/20 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-[#B46914] font-bold text-xs uppercase tracking-wider">
              <FlaskConical className="w-4 h-4 shrink-0" />
              Seeded / Simulated for Demo
            </div>
            <ul className="space-y-1.5 text-xs text-[#111815] leading-relaxed">
              <li>
                • One-tap <strong>Rahim Uddin (Sample Profile)</strong> longitudinal record stored locally with an explicit muted &ldquo;Sample Profile&rdquo; badge.
              </li>
              <li>
                • Demo Pharmacy Partner account (<code className="px-1 rounded bg-white/80">NDX-DEMO</code>) seeded for live counter &amp; stock-radar walkthroughs.
              </li>
              <li>
                • 20 synthetic clinical scenarios in <code className="px-1 rounded bg-white/80">eval/personalmd-benchmark.json</code> for deterministic regression testing.
              </li>
            </ul>
          </div>

          {/* Card 3: Current Limitations & Next Milestone */}
          <div className="rounded-2xl bg-[#F4F6F4] border border-[#E4EAE6] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-[#111815] font-bold text-xs uppercase tracking-wider">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#C53030]" />
              Current Limitations &amp; Next Milestone
            </div>
            <ul className="space-y-1.5 text-xs text-[#36453E] leading-relaxed">
              <li>
                • <strong>$0 realized revenue</strong> — pre-commercial working prototype built for HealthSphere AI.
              </li>
              <li>
                • <strong>No formal clinical validation or regulatory approval yet</strong> — informational safety companion only, never a replacement for an MBBS physician.
              </li>
              <li>
                • Heavily smudged cursive handwriting or low-light foil glare still triggers &ldquo;Confirm with pharmacist&rdquo; caution states.
              </li>
              <li>
                • <strong>Next milestone:</strong> Clinician-reviewed accuracy validation (BMDC physicians) paired with a 1 km² medical-hub pilot (Laxmipur, Rajshahi) covering 20+ independent pharmacies.
              </li>
            </ul>
          </div>
        </div>
      </article>

      {/* =====================================================================
          P5: UNIT ECONOMICS & ILLUSTRATIVE USD 100M ANNUAL REVENUE SCENARIO
      ===================================================================== */}
      <article
        id="personalmd-economics"
        className="scroll-mt-24 bg-white rounded-3xl border border-[#E4EAE6] p-5 sm:p-7 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-[#133829] text-white text-[11px] font-bold tabular-nums">
                P5
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#53645C]">
                Economic Viability Model
              </span>
            </div>
            <h3 className="text-xl font-bold text-[#111815]">
              Unit Economics &amp; Illustrative USD 100M Annual Revenue Scenario
            </h3>
          </div>
          <TrendingUp className="w-5 h-5 text-[#133829] shrink-0 hidden sm:block" />
        </div>

        {/* Prominent Non-Realized Revenue Badge */}
        <div className="rounded-2xl bg-[#FBF0D1] border border-[#B46914]/35 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-bold text-[#7A440B]">
          <AlertCircle className="w-4 h-4 shrink-0 text-[#B46914]" />
          <span>
            Illustrative Multi-Market Scenario Analysis — Not Realized Revenue.
          </span>
        </div>

        {/* Unit Economics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-[#F4F6F4] border border-[#E4EAE6] p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#53645C]">
              Direct Compute Cost
            </div>
            <div className="text-xl font-bold text-[#111815] tabular-nums mt-1">
              ~$0.004 – $0.012
            </div>
            <p className="text-xs text-[#53645C] mt-1">
              Per multimodal encounter (client WebP compression + single-language structured JSON + local IndexedDB state).
            </p>
          </div>
          <div className="rounded-2xl bg-[#F4F6F4] border border-[#E4EAE6] p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#53645C]">
              Annual Family Serving Cost
            </div>
            <div className="text-xl font-bold text-[#157F4B] tabular-nums mt-1">
              &lt; $0.08 / family / yr
            </div>
            <p className="text-xs text-[#53645C] mt-1">
              Enables a permanently free patient tier supported by pharmacy and clinical-referral monetization.
            </p>
          </div>
          <div className="rounded-2xl bg-[#EAF0EC] border border-[#133829]/15 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#53645C]">
              BD Pharmacy SaaS Entry Tier
            </div>
            <div className="text-xl font-bold text-[#133829] tabular-nums mt-1">
              ৳500 / mo (~$4.20 / mo)
            </div>
            <p className="text-xs text-[#36453E] mt-1">
              ~77%–81% estimated gross margin after OCR/API compute, payment fees, and Supabase hosting.
            </p>
          </div>
        </div>

        {/* 3-Stream Multi-Country Scale Table */}
        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full min-w-[660px] text-left border-collapse text-xs sm:text-[13px]">
            <thead>
              <tr className="border-b border-[#E4EAE6] text-[#53645C] uppercase text-[11px] tracking-wider">
                <th className="py-2.5 pr-3 font-bold">Revenue Stream</th>
                <th className="py-2.5 px-3 font-bold">Multi-Country Footprint</th>
                <th className="py-2.5 px-3 font-bold">Illustrative Volume &amp; Pricing</th>
                <th className="py-2.5 pl-3 font-bold text-right">Annual Run-Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF3F0]">
              {SCALE_STREAMS.map((row) => (
                <tr key={row.stream} className="align-top">
                  <td className="py-3 pr-3 font-bold text-[#111815]">
                    {row.stream}
                  </td>
                  <td className="py-3 px-3 text-[#36453E]">{row.footprint}</td>
                  <td className="py-3 px-3 text-[#53645C]">{row.assumptions}</td>
                  <td className="py-3 pl-3 text-right font-bold tabular-nums text-[#133829]">
                    {row.annualRevenue}
                  </td>
                </tr>
              ))}
              <tr className="bg-[#EAF0EC]/60 font-bold">
                <td className="py-3 pr-3 text-[#111815]" colSpan={3}>
                  Combined Multi-Country Illustrative Scenario (Requires $15M–$25M multi-year capital across Seed–Series B)
                </td>
                <td className="py-3 pl-3 text-right text-base tabular-nums text-[#133829]">
                  $100.0M / yr
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Explicit Scaling Friction */}
        <div className="rounded-2xl bg-[#F4F6F4] border border-[#E4EAE6] p-4 space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[#111815]">
            Explicit Scaling Friction &amp; Execution Risks
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-[#53645C] leading-relaxed">
            <li>
              • <strong>Clinical &amp; Regulatory Hurdles:</strong> Requires formal clinician validation studies and country-by-country health-tech / SaMD boundary compliance before scaling diagnostic claims.
            </li>
            <li>
              • <strong>Fragmented Pharmacy Onboarding CAC:</strong> Converting independent pharmacies to monthly SaaS requires field distribution (MPO / distributor partnerships) and strict churn control.
            </li>
            <li>
              • <strong>Two-Sided Liquidity &amp; Settlement:</strong> Diagnostic &amp; clinic referral fees require reliable partner reconciliation and anti-leakage booking flows.
            </li>
            <li>
              • <strong>Data Residency &amp; Privacy Governance:</strong> Multi-country rollout must comply with Bangladesh PDPA 2026 and local health-data localization rules while preserving zero-PII analytics guarantees.
            </li>
          </ul>
        </div>
      </article>
    </div>
  );
}
