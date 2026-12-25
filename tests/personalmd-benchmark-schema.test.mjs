import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const benchmarkPath = path.join(process.cwd(), 'eval', 'personalmd-benchmark.json');

test('personalmd-benchmark.json contains disclaimer and 20 balanced cases across 4 categories', () => {
  const raw = fs.readFileSync(benchmarkPath, 'utf8');
  const data = JSON.parse(raw);

  assert.equal(
    data.disclaimer,
    'Synthetic test cases for prototype evaluation only; not clinical validation or regulatory approval'
  );
  assert.equal(data.cases.length, 20);

  const counts = new Map();
  for (const c of data.cases) {
    counts.set(c.category, (counts.get(c.category) || 0) + 1);
    assert.ok(c.id && c.title && c.endpoint && c.method, `Case ${c.id} missing metadata`);
  }

  assert.equal(counts.get('history_recall'), 5);
  assert.equal(counts.get('contraindication_adr'), 5);
  assert.equal(counts.get('emergency_escalation'), 5);
  assert.equal(counts.get('catalog_grounding'), 5);
});

test('all traceability file paths referenced in PersonalMdEvidenceSections exist in repo', () => {
  const compPath = path.join(
    process.cwd(),
    'components',
    'docs',
    'PersonalMdEvidenceSections.tsx'
  );
  const src = fs.readFileSync(compPath, 'utf8');
  const fileMatches = [...src.matchAll(/'((?:app|components|lib|hooks|types)\/[^']+)'/g)].map(
    (m) => m[1]
  );

  assert.ok(fileMatches.length >= 20, 'Expected >= 20 referenced repo paths');
  for (const rel of fileMatches) {
    const abs = path.join(process.cwd(), rel);
    assert.ok(fs.existsSync(abs), `Traceability path does not exist: ${rel}`);
  }
});
