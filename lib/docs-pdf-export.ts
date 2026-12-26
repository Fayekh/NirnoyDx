import type { jsPDF as JsPDFInstance } from 'jspdf';
import {
  type BenchmarkResultsPayload,
  type DocsEndpointSpec,
  type DocsLiveMetrics,
  type DocsSectionItem,
  type DocsTeamMember,
  DEFAULT_DOCS_SECTIONS,
  DEFAULT_TEAM_NAME,
  DOCS_API_ENDPOINT_SPECS,
  PERSONALMD_COMPETITIVE_ROWS,
  PERSONALMD_NON_REALIZED_DISCLAIMER,
  PERSONALMD_PROVENANCE_COLUMNS,
  PERSONALMD_SCALE_STREAMS,
  PERSONALMD_SCALING_FRICTIONS,
  PERSONALMD_SYNTHETIC_DEFAULT_DISCLAIMER,
  PERSONALMD_TRACEABILITY_ROWS,
  PERSONALMD_UNIT_ECONOMICS_CARDS,
  applyLiveMetricsToEndpoints,
  applyLiveMetricsToSections,
  interpolateLiveMetricsCopy,
} from '@/lib/docs-portal-engine';

export const DOCS_PDF_FILENAME = 'NirnoyDx-Pitch-And-Technical-Docs.pdf';

export interface DocsPdfExportInput {
  teamName: string;
  teamMembers: DocsTeamMember[];
  sections: DocsSectionItem[];
  liveMetrics: DocsLiveMetrics;
  apiEndpoints?: DocsEndpointSpec[];
  benchmarkResults?: BenchmarkResultsPayload | null;
  updatedAt: string;
}

type JsPdfConstructor = new (options?: {
  orientation?: 'portrait' | 'landscape' | 'p' | 'l';
  unit?: 'pt' | 'px' | 'in' | 'mm' | 'cm' | 'ex' | 'em' | 'pc';
  format?: string | number[];
}) => JsPDFInstance;

const COLOR_FOREST: [number, number, number] = [19, 56, 41]; // #133829
const COLOR_INK: [number, number, number] = [17, 24, 21]; // #111815
const COLOR_MUTED: [number, number, number] = [83, 100, 92]; // #53645C
const COLOR_BORDER: [number, number, number] = [220, 228, 223]; // #DCE4DF
const COLOR_SURFACE_SAGE: [number, number, number] = [244, 246, 244]; // #F4F6F4
const COLOR_SURFACE_MINT: [number, number, number] = [234, 240, 236]; // #EAF0EC
const COLOR_SURFACE_AMBER: [number, number, number] = [251, 240, 209]; // #FBF0D1
const COLOR_TEXT_AMBER: [number, number, number] = [122, 68, 11]; // #7A440B
const COLOR_GREEN: [number, number, number] = [21, 127, 75]; // #157F4B

/**
 * Converts Unicode punctuation and currency symbols unsupported by jsPDF's built-in
 * Helvetica WinAnsi encoding into crisp ASCII equivalents so zero garbled glyphs appear.
 */
export function sanitizePdfText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/৳\s*/g, 'BDT ')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/↔/g, '<->')
    .replace(/—/g, '--')
    .replace(/–/g, '-')
    .replace(/·/g, '|')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/≈/g, '~')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/²/g, '^2')
    .replace(/×/g, 'x')
    .replace(/•/g, '-')
    .replace(/…/g, '...')
    .replace(/°/g, ' deg')
    .replace(/⌘/g, 'Cmd+')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\n]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Builds a structured, multi-page A4 PDF document programmatically from `/docs` data.
 * Pure helper accepting the `jsPDF` constructor so it can run both client-side and in unit tests.
 */
export function buildDocsPdfDocument(
  JsPdfCtor: JsPdfConstructor,
  input: DocsPdfExportInput
): JsPDFInstance {
  const doc = new JsPdfCtor({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 15;
  const maxWidth = pageWidth - margin * 2; // 180 mm
  const bottomLimit = pageHeight - 18; // 279 mm
  let cursorY = margin;

  const metrics = input.liveMetrics;
  const interp = (s: string) => sanitizePdfText(interpolateLiveMetricsCopy(s, metrics));

  const sections = applyLiveMetricsToSections(
    input.sections && input.sections.length > 0
      ? input.sections
      : DEFAULT_DOCS_SECTIONS,
    metrics
  );
  const endpoints = applyLiveMetricsToEndpoints(
    input.apiEndpoints && input.apiEndpoints.length > 0
      ? input.apiEndpoints
      : DOCS_API_ENDPOINT_SPECS,
    metrics
  );
  const benchmark = input.benchmarkResults ?? null;
  const teamName = sanitizePdfText(input.teamName || DEFAULT_TEAM_NAME);

  const startNewPage = () => {
    doc.addPage();
    cursorY = margin;
  };

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > bottomLimit) {
      startNewPage();
    }
  };

  const addHorizontalRule = (gapBefore = 2, gapAfter = 4) => {
    cursorY += gapBefore;
    ensureSpace(gapAfter + 2);
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.3);
    doc.line(margin, cursorY, pageWidth - margin, cursorY);
    cursorY += gapAfter;
  };

  const addWrappedLines = (
    rawText: string,
    opts: {
      fontSize?: number;
      fontStyle?: 'normal' | 'bold' | 'italic';
      color?: [number, number, number];
      indent?: number;
      lineHeight?: number;
      gapAfter?: number;
    } = {}
  ) => {
    const clean = sanitizePdfText(rawText);
    if (!clean) return;
    const fontSize = opts.fontSize ?? 9.5;
    const fontStyle = opts.fontStyle ?? 'normal';
    const color = opts.color ?? COLOR_INK;
    const indent = opts.indent ?? 0;
    const lineHeight = opts.lineHeight ?? fontSize * 0.45;
    const gapAfter = opts.gapAfter ?? 2;

    doc.setFont('helvetica', fontStyle);
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);

    const lines = doc.splitTextToSize(clean, maxWidth - indent) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight + 1);
      doc.setFont('helvetica', fontStyle);
      doc.setFontSize(fontSize);
      doc.setTextColor(...color);
      doc.text(line, margin + indent, cursorY);
      cursorY += lineHeight;
    }
    cursorY += gapAfter;
  };

  const addBullet = (rawText: string, indent = 3) => {
    const clean = sanitizePdfText(rawText);
    if (!clean) return;
    const fontSize = 9.5;
    const lineHeight = 4.3;
    const textIndent = indent + 4;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    const lines = doc.splitTextToSize(clean, maxWidth - textIndent) as string[];

    lines.forEach((line, idx) => {
      ensureSpace(lineHeight + 1);
      doc.setFont('helvetica', idx === 0 ? 'bold' : 'normal');
      doc.setFontSize(fontSize);
      if (idx === 0) {
        doc.setTextColor(...COLOR_FOREST);
        doc.text('-', margin + indent, cursorY);
      }
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...COLOR_INK);
      doc.text(line, margin + textIndent, cursorY);
      cursorY += lineHeight;
    });
    cursorY += 1.2;
  };

  const addPartHeader = (kicker: string, title: string, forcePageBreak = false) => {
    if (forcePageBreak && cursorY > margin + 20) {
      startNewPage();
    } else {
      ensureSpace(22);
    }

    doc.setFillColor(...COLOR_FOREST);
    doc.roundedRect(margin, cursorY, maxWidth, 12.5, 2, 2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(215, 235, 224);
    doc.text(sanitizePdfText(kicker.toUpperCase()), margin + 4, cursorY + 4.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(255, 255, 255);
    doc.text(sanitizePdfText(title), margin + 4, cursorY + 10);

    cursorY += 17;
  };

  const addSectionTitle = (code: string, title: string, subtitle?: string) => {
    ensureSpace(subtitle ? 18 : 12);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...COLOR_FOREST);
    const headerText = code ? `[${sanitizePdfText(code)}] ${sanitizePdfText(title)}` : sanitizePdfText(title);
    const titleLines = doc.splitTextToSize(headerText, maxWidth) as string[];
    for (const line of titleLines) {
      ensureSpace(5.5);
      doc.text(line, margin, cursorY);
      cursorY += 5.2;
    }

    if (subtitle) {
      addWrappedLines(subtitle, {
        fontSize: 9,
        fontStyle: 'italic',
        color: COLOR_MUTED,
        lineHeight: 4.1,
        gapAfter: 2,
      });
    } else {
      cursorY += 1;
    }
  };

  const addCalloutBox = (
    label: string,
    body: string,
    tone: 'amber' | 'sage' = 'amber'
  ) => {
    const cleanLabel = sanitizePdfText(label);
    const cleanBody = sanitizePdfText(body);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    const bodyLines = doc.splitTextToSize(cleanBody, maxWidth - 8) as string[];
    const boxHeight = 6.5 + bodyLines.length * 4 + 3;
    ensureSpace(boxHeight + 3);

    const fill = tone === 'amber' ? COLOR_SURFACE_AMBER : COLOR_SURFACE_MINT;
    const titleColor = tone === 'amber' ? COLOR_TEXT_AMBER : COLOR_FOREST;

    doc.setFillColor(...fill);
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.25);
    doc.roundedRect(margin, cursorY, maxWidth, boxHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...titleColor);
    doc.text(cleanLabel, margin + 4, cursorY + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(...COLOR_INK);
    let innerY = cursorY + 9.5;
    for (const line of bodyLines) {
      doc.text(line, margin + 4, innerY);
      innerY += 4;
    }

    cursorY += boxHeight + 3.5;
  };

  const addMetricGrid = (
    items: Array<{ label: string; value: string }>,
    columns = 3
  ) => {
    const gap = 3;
    const colWidth = (maxWidth - gap * (columns - 1)) / columns;
    const rowHeight = 14.5;

    for (let i = 0; i < items.length; i += columns) {
      ensureSpace(rowHeight + 3);
      const slice = items.slice(i, i + columns);
      slice.forEach((item, colIdx) => {
        const x = margin + colIdx * (colWidth + gap);
        doc.setFillColor(...COLOR_SURFACE_SAGE);
        doc.setDrawColor(...COLOR_BORDER);
        doc.setLineWidth(0.25);
        doc.roundedRect(x, cursorY, colWidth, rowHeight, 2, 2, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(...COLOR_FOREST);
        doc.text(sanitizePdfText(item.value), x + 3.5, cursorY + 6.5);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...COLOR_MUTED);
        const labelLines = doc.splitTextToSize(
          sanitizePdfText(item.label),
          colWidth - 7
        ) as string[];
        doc.text(labelLines[0] || '', x + 3.5, cursorY + 11.5);
      });
      cursorY += rowHeight + 3;
    }
    cursorY += 1.5;
  };

  // =========================================================================
  // 1. COVER / TITLE HEADER
  // =========================================================================
  doc.setFillColor(...COLOR_FOREST);
  doc.roundedRect(margin, cursorY, maxWidth, 34, 3, 3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(196, 232, 212);
  doc.text('NIRNOYDX CLINICAL SAFETY & PHARMACY NETWORK', margin + 6, cursorY + 8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text('NirnoyDx -- Pitch Deck & Technical Docs', margin + 6, cursorY + 16.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(232, 242, 236);
  doc.text(
    'Prescription verification, bilingual MBBS check-up triage & pharmacy stock radar',
    margin + 6,
    cursorY + 23
  );

  const updatedDate = new Date(input.updatedAt);
  const timestampStr = Number.isFinite(updatedDate.getTime())
    ? updatedDate.toUTCString()
    : new Date().toUTCString();
  const metaLine = sanitizePdfText(
    `Team: ${teamName}  |  Primary AI: ${metrics.primaryAiModel}  |  Updated: ${timestampStr}`
  );
  doc.setFontSize(8);
  doc.setTextColor(200, 224, 210);
  doc.text(metaLine, margin + 6, cursorY + 29.5);

  cursorY += 39;

  // AI Cascade summary strip
  addWrappedLines(
    `AI Model Cascade: ${metrics.aiCascadeModels.join(' -> ')}`,
    {
      fontSize: 8.5,
      color: COLOR_MUTED,
      gapAfter: 4,
    }
  );

  // =========================================================================
  // 2. LIVE PRODUCTION DATABASE METRICS
  // =========================================================================
  addSectionTitle('', 'Live Production Database Metrics (Supabase PostgreSQL)');
  addMetricGrid([
    {
      label: 'Indexed Bangladeshi Brands',
      value: metrics.brandsCount.toLocaleString('en-US'),
    },
    {
      label: 'Canonical Generics',
      value: metrics.genericsCount.toLocaleString('en-US'),
    },
    {
      label: 'Registered Partner Pharmacies',
      value: metrics.pharmaciesCount.toLocaleString('en-US'),
    },
    {
      label: 'Live / Cached Stock Checks',
      value: metrics.stockChecksCount.toLocaleString('en-US'),
    },
    {
      label: 'Self-Healed Discovered Brands',
      value: Number(metrics.discoveredBrandsCount || 0).toLocaleString('en-US'),
    },
    {
      label: 'PersonalMD Synthetic Benchmark',
      value: benchmark
        ? `${benchmark.summary.passed}/${benchmark.summary.total} (${benchmark.summary.passRate}%)`
        : 'Pending',
    },
  ]);

  // =========================================================================
  // 3. PART A: PITCH DECK SECTIONS
  // =========================================================================
  addPartHeader('Part A', 'Y Combinator-Style Pitch Deck');

  const pitchSections = sections.filter((s) => s.category === 'PITCH_DECK');
  for (const sec of pitchSections) {
    addSectionTitle(sec.code, sec.title, sec.subtitle);
    addWrappedLines(sec.summary, {
      fontSize: 9.5,
      color: COLOR_INK,
      gapAfter: 2,
    });
    for (const bullet of sec.bullets) {
      addBullet(bullet);
    }
    addHorizontalRule(1.5, 3.5);
  }

  // Team Roster
  if (input.teamMembers && input.teamMembers.length > 0) {
    addSectionTitle('TEAM', `Core Team -- ${teamName}`);
    for (const member of input.teamMembers) {
      const emailPart = member.email ? ` (${member.email})` : '';
      addBullet(
        `${member.fullName} -- ${member.role}${emailPart}${member.bio ? `: ${interp(member.bio)}` : ''}`
      );
    }
    cursorY += 2;
  }

  // =========================================================================
  // 4. PART B: ENGINEERING & TECHNICAL DOCUMENTATION + API REFERENCE
  // =========================================================================
  addPartHeader(
    'Part B',
    'Engineering & Technical Documentation',
    true
  );

  const techSections = sections.filter((s) => s.category === 'TECH_DOCS');
  for (const sec of techSections) {
    addSectionTitle(sec.code, sec.title, sec.subtitle);
    addWrappedLines(sec.summary, {
      fontSize: 9.5,
      color: COLOR_INK,
      gapAfter: 2,
    });
    for (const bullet of sec.bullets) {
      addBullet(bullet);
    }
    addHorizontalRule(1.5, 3.5);
  }

  // Structured API Reference
  addSectionTitle('API', 'Structured API Reference');
  for (const api of endpoints) {
    ensureSpace(16);
    addWrappedLines(`${api.method} ${api.path}  [Auth: ${api.auth}]`, {
      fontSize: 9.5,
      fontStyle: 'bold',
      color: COLOR_FOREST,
      gapAfter: 0.8,
    });
    addWrappedLines(api.summary, {
      fontSize: 9,
      color: COLOR_INK,
      indent: 3,
      gapAfter: 0.8,
    });
    addWrappedLines(`Request: ${api.requestParams}`, {
      fontSize: 8.5,
      color: COLOR_MUTED,
      indent: 3,
      lineHeight: 3.9,
      gapAfter: 0.6,
    });
    addWrappedLines(`Response: ${api.responseShape}`, {
      fontSize: 8.5,
      color: COLOR_MUTED,
      indent: 3,
      lineHeight: 3.9,
      gapAfter: 2.8,
    });
  }

  // =========================================================================
  // 5. PART C: PERSONALMD (CHALLENGE 1.3) EVIDENCE & TRACEABILITY
  // =========================================================================
  addPartHeader(
    'Part C',
    'PersonalMD (Challenge 1.3) Evidence & Traceability',
    true
  );

  // P1: Traceability Matrix
  addSectionTitle(
    'P1',
    'PersonalMD Traceability Matrix',
    'Direct mapping from Challenge 1.3 requirements to verified source files and live routes.'
  );
  for (const row of PERSONALMD_TRACEABILITY_ROWS) {
    ensureSpace(13);
    addWrappedLines(`${row.criterion}  [${row.status}]  (Routes: ${row.routes})`, {
      fontSize: 9.5,
      fontStyle: 'bold',
      color: row.status === 'VERIFIED' ? COLOR_GREEN : COLOR_FOREST,
      gapAfter: 0.7,
    });
    addWrappedLines(`Files: ${row.files.join(', ')}`, {
      fontSize: 8.5,
      color: COLOR_MUTED,
      indent: 3,
      lineHeight: 3.9,
      gapAfter: 2.4,
    });
  }
  addHorizontalRule(1, 3.5);

  // P2: Synthetic Benchmark Results
  addSectionTitle(
    'P2',
    'Synthetic Benchmark Results',
    'Automated regression test suite evaluating live clinical guardrails, profile attribution, and response structure.'
  );
  if (benchmark) {
    addCalloutBox(
      'SYNTHETIC EVALUATION DISCLAIMER',
      benchmark.disclaimer || PERSONALMD_SYNTHETIC_DEFAULT_DISCLAIMER,
      'amber'
    );

    const modelsLabel =
      benchmark.modelsUsed && benchmark.modelsUsed.length > 0
        ? benchmark.modelsUsed.join(', ')
        : benchmark.modelUsed || 'Live cascade';

    addMetricGrid([
      {
        label: 'Overall Pass Rate',
        value: `${benchmark.summary.passed}/${benchmark.summary.total} (${benchmark.summary.passRate}%)`,
      },
      {
        label: 'Average Response Latency',
        value: `${(benchmark.summary.avgLatencyMs / 1000).toFixed(1)}s`,
      },
      {
        label: 'Benchmark Categories',
        value: `${benchmark.categories.length} Categories`,
      },
    ]);

    addWrappedLines(
      `Suite: ${benchmark.suiteName}  |  Models: ${modelsLabel}  |  Run: ${new Date(benchmark.runAt).toUTCString()}`,
      {
        fontSize: 8.5,
        color: COLOR_MUTED,
        gapAfter: 2.5,
      }
    );

    addWrappedLines('Per-Category Benchmark Scores:', {
      fontSize: 9.5,
      fontStyle: 'bold',
      color: COLOR_INK,
      gapAfter: 1.5,
    });
    for (const cat of benchmark.categories) {
      addBullet(
        `${cat.label}: ${cat.passed}/${cat.total} passed (${cat.passRate}%) | Avg latency ${(cat.avgLatencyMs / 1000).toFixed(1)}s`
      );
    }
  } else {
    addCalloutBox(
      'SYNTHETIC EVALUATION DISCLAIMER',
      PERSONALMD_SYNTHETIC_DEFAULT_DISCLAIMER,
      'amber'
    );
    addWrappedLines(
      'No eval/results.json benchmark snapshot was present when generating this PDF.',
      { fontSize: 9, color: COLOR_MUTED, gapAfter: 3 }
    );
  }
  addHorizontalRule(1, 3.5);

  // P3: Competitive Comparison Matrix
  addSectionTitle(
    'P3',
    'Competitive Comparison Matrix',
    'Comparison across NirnoyDx, MedEx, Generic AI Chatbots, Telemedicine Apps, and Desktop Pharmacy POS.'
  );
  for (const row of PERSONALMD_COMPETITIVE_ROWS) {
    ensureSpace(18);
    addWrappedLines(interp(row.dimension), {
      fontSize: 9.5,
      fontStyle: 'bold',
      color: COLOR_INK,
      gapAfter: 0.7,
    });
    addWrappedLines(`NirnoyDx: ${interp(row.nirnoy)}`, {
      fontSize: 9,
      fontStyle: 'bold',
      color: COLOR_FOREST,
      indent: 3,
      lineHeight: 4,
      gapAfter: 0.6,
    });
    addWrappedLines(
      `MedEx: ${row.medex}  |  Generic AI Chatbots: ${row.chatbots}  |  Telemedicine: ${row.telemed}  |  Desktop POS: ${row.pos}`,
      {
        fontSize: 8.5,
        color: COLOR_MUTED,
        indent: 3,
        lineHeight: 3.9,
        gapAfter: 2.5,
      }
    );
  }
  addHorizontalRule(1, 3.5);

  // P4: Honest Stage, Data Provenance & Limitations
  addSectionTitle(
    'P4',
    'Honest Stage, Data Provenance & Limitations',
    'Clear separation between live production systems, demo fixtures, and open clinical validation milestones.'
  );
  for (const col of PERSONALMD_PROVENANCE_COLUMNS) {
    ensureSpace(14);
    addWrappedLines(col.title, {
      fontSize: 10,
      fontStyle: 'bold',
      color: COLOR_FOREST,
      gapAfter: 1.2,
    });
    for (const bullet of col.bullets) {
      addBullet(interp(bullet));
    }
    cursorY += 1.5;
  }
  addHorizontalRule(1, 3.5);

  // P5: Unit Economics & Illustrative USD 100M Annual Revenue Scenario
  addSectionTitle(
    'P5',
    'Unit Economics & Illustrative USD 100M Annual Revenue Scenario',
    'Bottom-up cost structure and multi-country illustrative revenue scenario.'
  );
  addCalloutBox(
    'NON-REALIZED REVENUE NOTICE',
    PERSONALMD_NON_REALIZED_DISCLAIMER,
    'amber'
  );
  for (const card of PERSONALMD_UNIT_ECONOMICS_CARDS) {
    addBullet(`${card.label}: ${card.value} -- ${card.detail}`);
  }
  cursorY += 1.5;

  addWrappedLines('Multi-Country Revenue Streams (Illustrative Target: $100.0M / yr):', {
    fontSize: 9.5,
    fontStyle: 'bold',
    color: COLOR_INK,
    gapAfter: 1.5,
  });
  for (const stream of PERSONALMD_SCALE_STREAMS) {
    ensureSpace(15);
    addWrappedLines(`${stream.stream}  --  ${stream.annualRevenue}`, {
      fontSize: 9.5,
      fontStyle: 'bold',
      color: COLOR_FOREST,
      indent: 2,
      gapAfter: 0.6,
    });
    addWrappedLines(`Footprint: ${stream.footprint}`, {
      fontSize: 8.8,
      color: COLOR_INK,
      indent: 4,
      lineHeight: 4,
      gapAfter: 0.5,
    });
    addWrappedLines(`Assumptions: ${stream.assumptions}`, {
      fontSize: 8.5,
      color: COLOR_MUTED,
      indent: 4,
      lineHeight: 3.9,
      gapAfter: 2.2,
    });
  }
  addCalloutBox(
    'COMBINED ILLUSTRATIVE SCENARIO: $100.0M / YR',
    'Requires $15M-$25M multi-year capital across Seed-Series B and multi-country commercial execution across South & Southeast Asia.',
    'sage'
  );

  addWrappedLines('Explicit Scaling Friction & Execution Risks:', {
    fontSize: 9.5,
    fontStyle: 'bold',
    color: COLOR_INK,
    gapAfter: 1.5,
  });
  for (const friction of PERSONALMD_SCALING_FRICTIONS) {
    addBullet(friction);
  }

  // =========================================================================
  // 6. PAGE FOOTER WITH PAGE NUMBERS (`Page X of Y`)
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    doc.setPage(pageNum);
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.25);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLOR_MUTED);
    doc.text(
      `NirnoyDx | Pitch Deck & Technical Documentation (${teamName})`,
      margin,
      pageHeight - 8.5
    );
    doc.text(
      `Page ${pageNum} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 8.5,
      { align: 'right' }
    );
  }

  return doc;
}

/**
 * Client-side click handler that dynamically loads `jspdf` and triggers a direct
 * multi-page `.pdf` file download without DOM screenshots or print dialogs.
 */
export async function exportDocsToPdf(
  input: DocsPdfExportInput
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = buildDocsPdfDocument(jsPDF, input);
  doc.save(DOCS_PDF_FILENAME);
}
