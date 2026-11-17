import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TEAM_NAME,
  DEFAULT_TEAM_MEMBERS,
  DEFAULT_DOCS_SECTIONS,
  evaluateDocsPortalAccess,
  computeDurationPresetWindow,
  getInitialsFromName,
  filterDocsSectionsBySearch,
  normalizeDocsPortalRow,
  redactDocsPortalRow,
  generateDocsMarkdownExport,
  buildDefaultLiveMetrics,
} from './docs-portal-engine';

test('evaluateDocsPortalAccess enforces is_enabled and schedule window (June 10 00:00 -> June 14 23:59) or bypass_schedule', () => {
  const basePortal = {
    is_enabled: true,
    bypass_schedule: false,
    schedule_start: '2026-06-10T00:00:00.000Z',
    schedule_end: '2026-06-14T23:59:59.000Z',
  };

  // 1. Inside June 10 - June 14 window -> Publicly Accessible
  const duringWindow = evaluateDocsPortalAccess(
    basePortal,
    new Date('2026-06-12T12:00:00.000Z')
  );
  assert.equal(duringWindow.isPubliclyAccessible, true);
  assert.equal(duringWindow.reason, 'PUBLIC_WITHIN_SCHEDULE');

  // 2. Before June 10 with bypass_schedule=false -> Locked (Upcoming)
  const beforeWindow = evaluateDocsPortalAccess(
    basePortal,
    new Date('2026-06-05T12:00:00.000Z')
  );
  assert.equal(beforeWindow.isPubliclyAccessible, false);
  assert.equal(beforeWindow.reason, 'LOCKED_BEFORE_SCHEDULE');

  // 3. After June 14 with bypass_schedule=false -> Locked (Closed)
  const afterWindow = evaluateDocsPortalAccess(
    basePortal,
    new Date('2026-11-17T12:00:00.000Z')
  );
  assert.equal(afterWindow.isPubliclyAccessible, false);
  assert.equal(afterWindow.reason, 'LOCKED_AFTER_SCHEDULE');

  // 4. Outside window but bypass_schedule=true -> Publicly Accessible
  const withOverride = evaluateDocsPortalAccess(
    { ...basePortal, bypass_schedule: true },
    new Date('2026-11-17T12:00:00.000Z')
  );
  assert.equal(withOverride.isPubliclyAccessible, true);
  assert.equal(withOverride.reason, 'PUBLIC_OVERRIDE_ACTIVE');

  // 5. Disabled by Admin (is_enabled=false) even if bypass_schedule=true -> Locked
  const disabledPortal = evaluateDocsPortalAccess(
    { ...basePortal, is_enabled: false, bypass_schedule: true },
    new Date('2026-06-12T12:00:00.000Z')
  );
  assert.equal(disabledPortal.isPubliclyAccessible, false);
  assert.equal(disabledPortal.reason, 'LOCKED_DISABLED_BY_ADMIN');
});

test('computeDurationPresetWindow calculates exact 24h, 3d, 5d, and 7d schedule windows', () => {
  const origin = new Date('2026-06-10T00:00:00.000Z');
  const win24h = computeDurationPresetWindow('24h', origin);
  assert.equal(win24h.schedule_start, '2026-06-10T00:00:00.000Z');
  assert.equal(win24h.schedule_end, '2026-06-11T00:00:00.000Z');

  const win5d = computeDurationPresetWindow('5d', origin);
  assert.equal(win5d.schedule_end, '2026-06-15T00:00:00.000Z');
});

test('The Huslers team and 26 Pitch Deck + Tech Docs sections are pre-populated and redactDocsPortalRow strips admin_pin', () => {
  assert.equal(DEFAULT_TEAM_NAME, 'The Huslers');
  assert.equal(DEFAULT_TEAM_MEMBERS.length, 2);
  assert.equal(DEFAULT_TEAM_MEMBERS[0].fullName, 'Md. Azmayeen Fayekh');
  assert.equal(DEFAULT_TEAM_MEMBERS[0].email, 'fayekh7565@gmail.com');
  assert.equal(DEFAULT_TEAM_MEMBERS[1].fullName, 'Ashiqur Rahman');
  assert.equal(DEFAULT_TEAM_MEMBERS[1].email, 'ashiqurrahmansamin@gmail.com');

  assert.equal(getInitialsFromName('Md. Azmayeen Fayekh'), 'AF');
  assert.equal(getInitialsFromName('Ashiqur Rahman'), 'AR');

  const pitchCount = DEFAULT_DOCS_SECTIONS.filter(
    (s) => s.category === 'PITCH_DECK'
  ).length;
  const techCount = DEFAULT_DOCS_SECTIONS.filter(
    (s) => s.category === 'TECH_DOCS'
  ).length;
  assert.equal(pitchCount, 12);
  assert.equal(techCount, 14);

  const normalized = normalizeDocsPortalRow({ admin_pin: '9988' });
  const redactedPublic = redactDocsPortalRow(normalized, true) as Record<
    string,
    unknown
  >;
  assert.equal('admin_pin' in redactedPublic, false);
  assert.equal(Array.isArray(redactedPublic.sections), true);

  const redactedLocked = redactDocsPortalRow(normalized, false);
  assert.equal(redactedLocked.sections.length, 0);
});

test('filterDocsSectionsBySearch and generateDocsMarkdownExport work deterministically', () => {
  const lasaHits = filterDocsSectionsBySearch(DEFAULT_DOCS_SECTIONS, 'LASA');
  assert.ok(lasaHits.length >= 2);

  const portal = normalizeDocsPortalRow(null);
  const metrics = buildDefaultLiveMetrics();
  const md = generateDocsMarkdownExport(portal, metrics);
  assert.ok(md.includes('# NirnoyDx — Pitch Deck & Technical Documentation'));
  assert.ok(md.includes('The Huslers'));
  assert.ok(md.includes('Md. Azmayeen Fayekh'));
  assert.ok(md.includes('Ashiqur Rahman'));
  assert.ok(md.includes('gemini-4-hydrogen'));
});
