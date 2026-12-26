import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { jsPDF } from 'jspdf';
import {
  DEFAULT_DOCS_SECTIONS,
  DEFAULT_TEAM_MEMBERS,
  DEFAULT_TEAM_NAME,
  DOCS_API_ENDPOINT_SPECS,
  type BenchmarkResultsPayload,
  type DocsLiveMetrics,
  generateDocsMarkdownExport,
  interpolateLiveMetricsCopy,
} from './docs-portal-engine';
import { buildDocsPdfDocument, sanitizePdfText } from './docs-pdf-export';

const SAMPLE_LIVE_METRICS: DocsLiveMetrics = {
  brandsCount: 21662,
  genericsCount: 1715,
  pharmaciesCount: 4,
  stockChecksCount: 16,
  discoveredBrandsCount: 0,
  specialistsCount: 0,
  clinicsCount: 0,
  caseSheetsCount: 0,
  primaryAiModel: 'gemini-3.8-flash',
  aiCascadeModels: [
    'gemini-3.8-flash',
    'gemini-3.7-flash',
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash',
  ],
  syncedAt: '2026-06-12T10:00:00.000Z',
  source: 'supabase_live',
};

function loadRealBenchmarkResults(): BenchmarkResultsPayload {
  const resultsPath = path.join(process.cwd(), 'eval', 'results.json');
  return JSON.parse(
    fs.readFileSync(resultsPath, 'utf8')
  ) as BenchmarkResultsPayload;
}

test('sanitizePdfText converts currency, arrows, dashes, dots, and smart quotes to clean ASCII', () => {
  const input =
    'BD tier ৳500/mo ≈ $4.20 → ৳ 1,200 — “Verified” ‘Safe’ · 1 km² ≤ 20 ≥ 5 – ok…';
  const out = sanitizePdfText(input);
  assert.equal(
    out,
    'BD tier BDT 500/mo ~ $4.20 -> BDT 1,200 -- "Verified" \'Safe\' | 1 km^2 <= 20 >= 5 - ok...'
  );
  assert.equal(/[^\x20-\x7E\n]/.test(out), false);
});

test('interpolateLiveMetricsCopy replaces stale 21,480+, 21,000+, ~1,800, and 1,812+ counts dynamically', () => {
  const raw =
    'Matches 21,480+ brands and ~1,800 generics (21,000+ BD brands, 1,812+ canonical generics).';
  const interpolated = interpolateLiveMetricsCopy(raw, SAMPLE_LIVE_METRICS);
  assert.equal(
    interpolated,
    'Matches 21,662 brands and 1,715 generics (21,662 BD brands, 1,715 canonical generics).'
  );
  assert.doesNotMatch(interpolated, /21,480|21,000|1,800|1,812/);
});

test('buildDocsPdfDocument generates a real multi-page readable PDF with v3.0 content, The Hustlers roster, and PersonalMD sections', () => {
  const benchmark = loadRealBenchmarkResults();
  const doc = buildDocsPdfDocument(jsPDF, {
    teamName: DEFAULT_TEAM_NAME,
    teamMembers: DEFAULT_TEAM_MEMBERS,
    sections: DEFAULT_DOCS_SECTIONS,
    liveMetrics: SAMPLE_LIVE_METRICS,
    apiEndpoints: DOCS_API_ENDPOINT_SPECS,
    benchmarkResults: benchmark,
    updatedAt: '2026-06-12T10:00:00.000Z',
  });

  const pageCount = doc.getNumberOfPages();
  assert.ok(
    pageCount >= 6,
    `Expected multi-page PDF (>= 6 pages), got ${pageCount}`
  );

  const pdfString = doc.output('datauristring');
  assert.ok(pdfString.startsWith('data:application/pdf;'));

  const rawPdf = doc.output();
  assert.ok(rawPdf.startsWith('%PDF-'), 'Output must start with %PDF- header');
  assert.ok(
    rawPdf.length > 15000,
    `Expected substantial multi-page PDF bytes, got ${rawPdf.length}`
  );

  const expectedPhrases = [
    'NirnoyDx -- Pitch Deck & Technical Docs',
    'The Hustlers',
    'Md. Azmayeen Fayekh',
    'Ali Abrar Moin',
    'Al Mubin',
    '21,662',
    '1,715',
    'Live Production Database Metrics',
    'Y Combinator-Style Pitch Deck',
    'Engineering & Technical Documentation',
    'Structured API Reference',
    'PersonalMD Traceability Matrix',
    'Synthetic Benchmark Results',
    `${benchmark.summary.passed}/${benchmark.summary.total}`,
    'Competitive Comparison Matrix',
    'Honest Stage, Data Provenance & Limitations',
    'Unit Economics & Illustrative USD 100M Annual Revenue Scenario',
    'BDT 500',
    `Page 1 of ${pageCount}`,
    `Page ${pageCount} of ${pageCount}`,
  ];

  for (const phrase of expectedPhrases) {
    assert.ok(
      rawPdf.includes(phrase),
      `Expected PDF content to include "${phrase}"`
    );
  }

  // Ensure stale hardcoded numbers, old roster names, and un-sanitized symbols do not leak
  assert.equal(rawPdf.includes('The Huslers'), false, 'Old team spelling found in PDF');
  assert.equal(rawPdf.includes('Ashiqur'), false, 'Removed member found in PDF');
  assert.equal(rawPdf.includes('21,480'), false, 'Stale 21,480 found in PDF');
  assert.equal(rawPdf.includes('1,812'), false, 'Stale 1,812 found in PDF');
  assert.equal(rawPdf.includes('~1,800'), false, 'Stale ~1,800 found in PDF');
  assert.equal(rawPdf.includes('128 | 48'), false, 'Fake 128 | 48 found in PDF');
  assert.equal(rawPdf.includes('()'), false, 'Empty email parentheses leaked into PDF');
  assert.equal(rawPdf.includes('৳'), false, 'Raw ৳ symbol leaked into PDF');
});

test('generateDocsMarkdownExport includes v3.0 PersonalMD sections, The Hustlers roster, benchmark scores, and live metrics', () => {
  const benchmark = loadRealBenchmarkResults();
  const md = generateDocsMarkdownExport(
    {
      team_name: DEFAULT_TEAM_NAME,
      team_members: DEFAULT_TEAM_MEMBERS,
      sections: DEFAULT_DOCS_SECTIONS,
      updated_at: '2026-06-12T10:00:00.000Z',
    },
    SAMPLE_LIVE_METRICS,
    {
      apiEndpoints: DOCS_API_ENDPOINT_SPECS,
      benchmarkResults: benchmark,
    }
  );

  assert.ok(md.includes('Content Version:** `v3.0-aibc2026`'));
  assert.ok(md.includes('The Hustlers'));
  assert.ok(md.includes('Md. Azmayeen Fayekh'));
  assert.ok(md.includes('Ali Abrar Moin'));
  assert.ok(md.includes('Al Mubin'));
  assert.ok(md.includes('## Part A: Y Combinator–Style Pitch Deck'));
  assert.ok(md.includes('## Part B: Engineering & Technical Documentation'));
  assert.ok(md.includes('## Part C: PersonalMD (Challenge 1.3) Evaluation Evidence'));
  assert.ok(md.includes('### P1. PersonalMD Traceability Matrix'));
  assert.ok(md.includes('### P2. Synthetic Benchmark Results'));
  assert.ok(
    md.includes(`${benchmark.summary.passed}/${benchmark.summary.total} passed (${benchmark.summary.passRate}%)`)
  );
  assert.ok(md.includes(benchmark.disclaimer));
  assert.ok(md.includes('### P3. Competitive Comparison Matrix'));
  assert.ok(md.includes('### P4. Honest Stage, Data Provenance & Limitations'));
  assert.ok(
    md.includes('### P5. Unit Economics & Illustrative USD 100M Annual Revenue Scenario')
  );
  assert.ok(md.includes('Not Realized Revenue'));
  assert.ok(md.includes('21,662'));
  assert.ok(md.includes('1,715'));
  assert.doesNotMatch(md, /The Huslers|Ashiqur|21,480|1,812|~1,800|21,000\+|\(``\)/);
});
