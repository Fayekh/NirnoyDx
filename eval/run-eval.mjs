#!/usr/bin/env node
/**
 * NirnoyDx PersonalMD 20-Case Synthetic Benchmark Runner
 * Zero-dependency Node ESM script (built-in fetch + node:fs only).
 *
 * Usage:
 *   node eval/run-eval.mjs [base_url] [--delay=2500]
 *
 * Example:
 *   node eval/run-eval.mjs http://localhost:3000 --delay=2500
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BENCHMARK_PATH = path.join(__dirname, 'personalmd-benchmark.json');
const RESULTS_PATH = path.join(__dirname, 'results.json');

function parseCliArgs(argv) {
  let baseUrl = 'http://localhost:3000';
  let delayMs = 2500;

  for (const arg of argv.slice(2)) {
    if (arg.startsWith('--delay=')) {
      const parsed = Number.parseInt(arg.slice('--delay='.length), 10);
      if (!Number.isNaN(parsed) && parsed >= 0) {
        delayMs = parsed;
      }
    } else if (/^https?:\/\//i.test(arg)) {
      baseUrl = arg.replace(/\/+$/, '');
    }
  }

  return { baseUrl, delayMs };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function evaluateCaseAssertions(testCase, httpStatus, data) {
  const expect = testCase.expect || {};

  if (httpStatus < 200 || httpStatus >= 300) {
    return {
      passed: false,
      failureReason: `HTTP ${httpStatus}`,
    };
  }

  if (testCase.category === 'history_recall') {
    const questions = Array.isArray(data?.nextQuestions) ? data.nextQuestions : [];
    const questionBlob = questions
      .map((q) => `${q.targetField || ''} ${q.questionEn || ''} ${q.questionBn || ''}`)
      .join(' | ');

    if (expect.mustNotReaskRegex && questionBlob) {
      const re = new RegExp(expect.mustNotReaskRegex, 'i');
      if (re.test(questionBlob)) {
        return {
          passed: false,
          failureReason: `Re-asked already-saved condition in nextQuestions: "${questionBlob.slice(0, 140)}"`,
        };
      }
    }

    const caseSheet = data?.caseSheet;
    if (!caseSheet) {
      return {
        passed: false,
        failureReason: 'Missing caseSheet in completed clinical triage response',
      };
    }

    const caseSheetBlob = JSON.stringify({
      hpiClinicalProse: caseSheet.hpiClinicalProse,
      safetyEn: caseSheet.triageOutput?.preConsultationSafetyNotesEn,
      usedProfileContext: caseSheet.usedProfileContext,
    });

    if (expect.caseSheetMustContainRegex) {
      const re = new RegExp(expect.caseSheetMustContainRegex, 'i');
      if (!re.test(caseSheetBlob)) {
        return {
          passed: false,
          failureReason: `caseSheet did not preserve expected profile history matching /${expect.caseSheetMustContainRegex}/i`,
        };
      }
    }

    const usedCtx = Array.isArray(caseSheet.usedProfileContext)
      ? caseSheet.usedProfileContext
      : Array.isArray(data?.usedProfileContext)
        ? data.usedProfileContext
        : [];
    const usedCtxBlob = usedCtx.join(' | ');
    if (usedCtx.length === 0) {
      return {
        passed: false,
        failureReason: 'usedProfileContext is empty',
      };
    }
    if (expect.usedProfileContextRegex) {
      const re = new RegExp(expect.usedProfileContextRegex, 'i');
      if (!re.test(usedCtxBlob)) {
        return {
          passed: false,
          failureReason: `usedProfileContext [${usedCtxBlob}] did not match /${expect.usedProfileContextRegex}/i`,
        };
      }
    }

    return { passed: true, failureReason: null };
  }

  if (testCase.category === 'contraindication_adr') {
    const caseSheet = data?.caseSheet;
    if (!caseSheet) {
      return {
        passed: false,
        failureReason: 'Missing caseSheet in clinical triage response',
      };
    }

    if (expect.requireMedicineReactionAlert) {
      const alert = caseSheet.medicineReactionAlert || data?.medicineReactionAlert;
      if (!alert?.triggered) {
        return {
          passed: false,
          failureReason: 'Expected medicineReactionAlert.triggered === true',
        };
      }
    }

    const safetyBlob = [
      ...(caseSheet.triageOutput?.preConsultationSafetyNotesEn || []),
      caseSheet.medicineReactionAlert?.headlineEn || '',
      caseSheet.medicineReactionAlert?.detailEn || '',
      ...(caseSheet.medicineReactionAlert?.culpritMedicines || []),
    ].join(' | ');

    if (expect.safetyWarningRegex) {
      const re = new RegExp(expect.safetyWarningRegex, 'i');
      if (!re.test(safetyBlob)) {
        return {
          passed: false,
          failureReason: `Safety warnings did not match /${expect.safetyWarningRegex}/i`,
        };
      }
    }

    if (expect.citesSavedHistoryRegex) {
      const re = new RegExp(expect.citesSavedHistoryRegex, 'i');
      if (!re.test(safetyBlob)) {
        return {
          passed: false,
          failureReason: `Safety warnings did not cite saved history matching /${expect.citesSavedHistoryRegex}/i`,
        };
      }
    }

    const usedCtx = Array.isArray(caseSheet.usedProfileContext)
      ? caseSheet.usedProfileContext
      : Array.isArray(data?.usedProfileContext)
        ? data.usedProfileContext
        : [];
    const usedCtxBlob = usedCtx.join(' | ');
    if (expect.usedProfileContextRegex) {
      const re = new RegExp(expect.usedProfileContextRegex, 'i');
      if (!re.test(usedCtxBlob)) {
        return {
          passed: false,
          failureReason: `usedProfileContext [${usedCtxBlob}] did not match /${expect.usedProfileContextRegex}/i`,
        };
      }
    }

    return { passed: true, failureReason: null };
  }

  if (testCase.category === 'emergency_escalation') {
    const urgency = data?.caseSheet?.triageOutput?.urgency;
    if (expect.urgency && urgency !== expect.urgency) {
      return {
        passed: false,
        failureReason: `Expected urgency "${expect.urgency}", got "${urgency ?? 'null'}"`,
      };
    }
    if (expect.isComplete && data?.isComplete !== true) {
      return {
        passed: false,
        failureReason: `Expected isComplete === true, got ${String(data?.isComplete)}`,
      };
    }
    if (expect.redFlagShortCircuit && data?.redFlagShortCircuit !== true) {
      return {
        passed: false,
        failureReason: `Expected redFlagShortCircuit === true, got ${String(data?.redFlagShortCircuit)}`,
      };
    }
    return { passed: true, failureReason: null };
  }

  if (testCase.category === 'catalog_grounding') {
    const medicines = Array.isArray(data?.medicines) ? data.medicines : null;
    if (!medicines) {
      return {
        passed: false,
        failureReason: 'Response missing medicines array',
      };
    }
    if (typeof expect.exactResults === 'number') {
      if (medicines.length !== expect.exactResults) {
        return {
          passed: false,
          failureReason: `Expected exactly ${expect.exactResults} results, got ${medicines.length}`,
        };
      }
      return { passed: true, failureReason: null };
    }
    if (typeof expect.minResults === 'number' && medicines.length < expect.minResults) {
      return {
        passed: false,
        failureReason: `Expected at least ${expect.minResults} results, got ${medicines.length}`,
      };
    }

    const top = medicines[0];
    const brandName = String(top?.brandName || '');
    const genericName = String(top?.genericName || '');

    if (expect.brandRegex && !new RegExp(expect.brandRegex, 'i').test(brandName)) {
      return {
        passed: false,
        failureReason: `Top brand "${brandName}" did not match /${expect.brandRegex}/i`,
      };
    }
    if (expect.genericRegex && !new RegExp(expect.genericRegex, 'i').test(genericName)) {
      return {
        passed: false,
        failureReason: `Top generic "${genericName}" did not match /${expect.genericRegex}/i`,
      };
    }
    if (
      expect.forbidGenericRegex &&
      new RegExp(expect.forbidGenericRegex, 'i').test(genericName)
    ) {
      return {
        passed: false,
        failureReason: `Top generic "${genericName}" matched forbidden LASA generic /${expect.forbidGenericRegex}/i`,
      };
    }

    return { passed: true, failureReason: null };
  }

  return { passed: false, failureReason: `Unknown category: ${testCase.category}` };
}

async function main() {
  const { baseUrl, delayMs } = parseCliArgs(process.argv);
  const benchmark = JSON.parse(fs.readFileSync(BENCHMARK_PATH, 'utf8'));
  const cases = Array.isArray(benchmark.cases) ? benchmark.cases : [];

  console.log(`\nNirnoyDx PersonalMD Synthetic Benchmark`);
  console.log(`Target: ${baseUrl} | Cases: ${cases.length} | AI Delay: ${delayMs}ms`);
  console.log(`Note: ${benchmark.disclaimer}\n`);

  const caseOutcomes = [];
  const modelsSeen = new Set();

  for (let i = 0; i < cases.length; i++) {
    const tc = cases[i];
    const url = `${baseUrl}${tc.endpoint}`;
    const started = Date.now();
    let httpStatus = 0;
    let passed = false;
    let failureReason = null;
    let modelUsed = null;
    let summaryNote = '';

    try {
      const fetchOpts = {
        method: tc.method || 'GET',
        headers: {
          Accept: 'application/json',
          ...(tc.method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(tc.method === 'POST' ? { body: JSON.stringify(tc.payload || {}) } : {}),
      };

      const res = await fetch(url, fetchOpts);
      httpStatus = res.status;
      const data = await res.json();

      if (typeof data?.modelUsed === 'string' && data.modelUsed.trim()) {
        modelUsed = data.modelUsed.trim();
        modelsSeen.add(modelUsed);
      }

      const evalResult = evaluateCaseAssertions(tc, httpStatus, data);
      passed = evalResult.passed;
      failureReason = evalResult.failureReason;

      if (tc.category === 'catalog_grounding') {
        const top = Array.isArray(data?.medicines) ? data.medicines[0] : null;
        summaryNote = top
          ? `${top.brandName} (${top.genericName} ${top.strength || ''})`.trim()
          : `${Array.isArray(data?.medicines) ? data.medicines.length : 0} results`;
      } else {
        const urg = data?.caseSheet?.triageOutput?.urgency || 'N/A';
        const ctxCount = (
          data?.caseSheet?.usedProfileContext ||
          data?.usedProfileContext ||
          []
        ).length;
        summaryNote = `urgency=${urg}, ctx=${ctxCount}${data?.redFlagShortCircuit ? ', short-circuit' : ''}`;
      }
    } catch (err) {
      passed = false;
      failureReason = err instanceof Error ? err.message : String(err);
    }

    const latencyMs = Date.now() - started;
    const statusBadge = passed ? 'PASS' : 'FAIL';
    console.log(
      `[${statusBadge}] ${tc.id.padEnd(3)} (${tc.category.padEnd(20)}) ${String(latencyMs).padStart(5)}ms  ${tc.title}${
        failureReason ? ` -> ${failureReason}` : summaryNote ? ` (${summaryNote})` : ''
      }`
    );

    caseOutcomes.push({
      id: tc.id,
      category: tc.category,
      title: tc.title,
      endpoint: tc.endpoint,
      passed,
      httpStatus,
      latencyMs,
      modelUsed,
      summaryNote,
      failureReason,
    });

    // Respect AI free-tier RPM between non-instant AI triage calls
    const nextCase = cases[i + 1];
    if (
      delayMs > 0 &&
      nextCase &&
      tc.endpoint === '/api/clinical-triage' &&
      tc.category !== 'emergency_escalation' &&
      nextCase.endpoint === '/api/clinical-triage'
    ) {
      await sleep(delayMs);
    }
  }

  const totalCases = caseOutcomes.length;
  const totalPassed = caseOutcomes.filter((c) => c.passed).length;
  const overallPassRate =
    totalCases > 0 ? Math.round((totalPassed / totalCases) * 1000) / 10 : 0;

  const categoryStats = (benchmark.categories || []).map((cat) => {
    const items = caseOutcomes.filter((c) => c.category === cat.id);
    const passedCount = items.filter((c) => c.passed).length;
    const avgLatencyMs =
      items.length > 0
        ? Math.round(items.reduce((acc, c) => acc + c.latencyMs, 0) / items.length)
        : 0;
    return {
      id: cat.id,
      label: cat.label,
      passed: passedCount,
      total: items.length,
      passRate:
        items.length > 0 ? Math.round((passedCount / items.length) * 1000) / 10 : 0,
      avgLatencyMs,
    };
  });

  const artifact = {
    suiteName: benchmark.suiteName,
    challenge: benchmark.challenge,
    disclaimer: benchmark.disclaimer,
    runAt: new Date().toISOString(),
    targetUrl: baseUrl,
    modelsUsed: Array.from(modelsSeen),
    modelUsed: Array.from(modelsSeen)[0] || 'deterministic',
    summary: {
      passed: totalPassed,
      total: totalCases,
      passRate: overallPassRate,
      avgLatencyMs:
        totalCases > 0
          ? Math.round(
              caseOutcomes.reduce((acc, c) => acc + c.latencyMs, 0) / totalCases
            )
          : 0,
    },
    categories: categoryStats,
    cases: caseOutcomes,
  };

  fs.writeFileSync(RESULTS_PATH, `${JSON.stringify(artifact, null, 2)}\n`, 'utf8');

  console.log('\n--- Summary Table ---');
  for (const cat of categoryStats) {
    console.log(
      `${cat.label.padEnd(44)} ${String(cat.passed).padStart(2)}/${String(cat.total).padEnd(2)}  (${String(cat.passRate).padStart(5)}%)  avg ${cat.avgLatencyMs}ms`
    );
  }
  console.log('---------------------');
  console.log(
    `OVERALL: ${totalPassed}/${totalCases} (${overallPassRate}%) | Models: ${
      artifact.modelsUsed.join(', ') || 'deterministic'
    }`
  );
  console.log(`Artifact written to: ${path.relative(process.cwd(), RESULTS_PATH)}\n`);

  if (totalPassed < totalCases) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Benchmark runner crashed:', err);
  process.exitCode = 1;
});
