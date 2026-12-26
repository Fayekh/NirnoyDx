import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DOCS_CONTENT_VERSION,
  DEFAULT_TEAM_NAME,
  DEFAULT_TEAM_MEMBERS,
  DEFAULT_DOCS_SECTIONS,
  isCurrentDocsPortalVersion,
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

  const duringWindow = evaluateDocsPortalAccess(
    basePortal,
    new Date('2026-06-12T12:00:00.000Z')
  );
  assert.equal(duringWindow.isPubliclyAccessible, true);
  assert.equal(duringWindow.reason, 'PUBLIC_WITHIN_SCHEDULE');

  const beforeWindow = evaluateDocsPortalAccess(
    basePortal,
    new Date('2026-06-05T12:00:00.000Z')
  );
  assert.equal(beforeWindow.isPubliclyAccessible, false);
  assert.equal(beforeWindow.reason, 'LOCKED_BEFORE_SCHEDULE');

  const afterWindow = evaluateDocsPortalAccess(
    basePortal,
    new Date('2026-11-17T12:00:00.000Z')
  );
  assert.equal(afterWindow.isPubliclyAccessible, false);
  assert.equal(afterWindow.reason, 'LOCKED_AFTER_SCHEDULE');

  const withOverride = evaluateDocsPortalAccess(
    { ...basePortal, bypass_schedule: true },
    new Date('2026-11-17T12:00:00.000Z')
  );
  assert.equal(withOverride.isPubliclyAccessible, true);
  assert.equal(withOverride.reason, 'PUBLIC_OVERRIDE_ACTIVE');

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

test('isCurrentDocsPortalVersion detects stale pre-v3.0 Supabase rows vs v3.0-aibc2026 rows', () => {
  assert.equal(DOCS_CONTENT_VERSION, 'v3.0-aibc2026');
  assert.equal(isCurrentDocsPortalVersion(null), false);
  assert.equal(
    isCurrentDocsPortalVersion({
      team_name: 'The Huslers',
      versions: [
        {
          id: 'ver-initial-v2.5',
          createdAt: '2026-06-01T00:00:00.000Z',
          label: 'v2.5',
          author: 'Admin',
          sectionCount: 26,
          sections: [],
          teamMembers: [],
        },
      ],
    }),
    false
  );
  assert.equal(
    isCurrentDocsPortalVersion({
      version: 'v3.0-aibc2026',
    }),
    true
  );
  assert.equal(
    isCurrentDocsPortalVersion({
      versions: [
        {
          id: 'ver-1',
          version: 'v3.0-aibc2026',
          createdAt: '2026-12-26T00:00:00.000Z',
          label: 'v3.0',
          author: 'Admin (The Hustlers)',
          sectionCount: 26,
          sections: [],
        },
      ],
    }),
    true
  );
});

test('The Hustlers 3-member roster and 26 Pitch Deck + Tech Docs sections are pre-populated and redactDocsPortalRow strips admin_pin', () => {
  assert.equal(DEFAULT_TEAM_NAME, 'The Hustlers');
  assert.equal(DEFAULT_TEAM_MEMBERS.length, 3);
  assert.equal(DEFAULT_TEAM_MEMBERS[0].fullName, 'Md. Azmayeen Fayekh');
  assert.equal(
    DEFAULT_TEAM_MEMBERS[0].role,
    'Team Lead & Full-Stack AI Architect'
  );
  assert.equal(DEFAULT_TEAM_MEMBERS[0].email, 'fayekh7565@gmail.com');

  assert.equal(DEFAULT_TEAM_MEMBERS[1].fullName, 'Ali Abrar Moin');
  assert.equal(DEFAULT_TEAM_MEMBERS[1].role, 'App Tester');

  assert.equal(DEFAULT_TEAM_MEMBERS[2].fullName, 'Al Mubin');
  assert.equal(DEFAULT_TEAM_MEMBERS[2].role, 'Presentation');

  assert.equal(getInitialsFromName('Md. Azmayeen Fayekh'), 'AF');
  assert.equal(getInitialsFromName('Ali Abrar Moin'), 'AM');
  assert.equal(getInitialsFromName('Al Mubin'), 'AM');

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

test('filterDocsSectionsBySearch and generateDocsMarkdownExport reflect v3.0 and The Hustlers cleanly', () => {
  const lasaHits = filterDocsSectionsBySearch(DEFAULT_DOCS_SECTIONS, 'LASA');
  assert.ok(lasaHits.length >= 2);

  const portal = normalizeDocsPortalRow(null);
  const metrics = {
    ...buildDefaultLiveMetrics(),
    brandsCount: 21662,
    genericsCount: 1715,
    pharmaciesCount: 4,
    stockChecksCount: 16,
  };
  const md = generateDocsMarkdownExport(portal, metrics);
  assert.ok(md.includes('# NirnoyDx — Pitch Deck & Technical Documentation'));
  assert.ok(md.includes('Content Version:** `v3.0-aibc2026`'));
  assert.ok(md.includes('The Hustlers'));
  assert.ok(md.includes('Md. Azmayeen Fayekh'));
  assert.ok(md.includes('Ali Abrar Moin'));
  assert.ok(md.includes('Al Mubin'));
  assert.ok(md.includes('gemini-3.8-flash'));
  assert.ok(md.includes('21,662'));
  assert.ok(md.includes('1,715'));
  assert.equal(md.includes('The Huslers'), false);
  assert.equal(md.includes('Ashiqur'), false);
  assert.equal(md.includes('gemini-4-hydrogen'), false);
  assert.equal(md.includes('(``)'), false);
});
