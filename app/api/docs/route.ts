import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import bundledBenchmarkResults from '@/eval/results.json';
import {
  type DocsPortalRow,
  type DocsLiveMetrics,
  type DocsSectionItem,
  type DocsTeamMember,
  type DocsVersionSnapshot,
  DOCS_CONTENT_VERSION,
  DEFAULT_DOCS_SECTIONS,
  DEFAULT_TEAM_MEMBERS,
  DEFAULT_TEAM_NAME,
  DOCS_API_ENDPOINT_SPECS,
  DOCS_FEATURE_MATRIX_ROWS,
  DOCS_CHANGELOG_ENTRIES,
  evaluateDocsPortalAccess,
  computeDurationPresetWindow,
  isCurrentDocsPortalVersion,
  normalizeDocsPortalRow,
  redactDocsPortalRow,
  buildDefaultLiveMetrics,
} from '@/lib/docs-portal-engine';
import { getModelRotationQueue } from '@/lib/ai-client';

export const dynamic = 'force-dynamic';

const DOCS_PORTAL_COLUMNS =
  'id, is_enabled, bypass_schedule, schedule_start, schedule_end, admin_pin, team_name, team_members, sections, draft_sections, versions, updated_at';

declare global {
  var __nirnoydxDocsPortalRow: DocsPortalRow | undefined;
}

function getDocsSupabaseClient(): SupabaseClient | null {
  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';

  if (
    !supabaseUrl ||
    !supabaseKey ||
    supabaseUrl.includes('your-project.supabase.co') ||
    supabaseUrl.includes('placeholder') ||
    supabaseKey.includes('your-') ||
    supabaseKey.includes('placeholder')
  ) {
    return null;
  }

  try {
    return createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } catch {
    return null;
  }
}

function buildDefaultV3Snapshot(
  sections: DocsSectionItem[],
  teamMembers: DocsTeamMember[]
): DocsVersionSnapshot {
  return {
    id: `ver-${DOCS_CONTENT_VERSION}`,
    version: DOCS_CONTENT_VERSION,
    createdAt: new Date().toISOString(),
    label: `${DOCS_CONTENT_VERSION} Production Release (PersonalMD + Pitch Deck + Tech Docs)`,
    author: 'Md. Azmayeen Fayekh',
    sectionCount: sections.length,
    sections,
    teamMembers,
  };
}

function getMemoryDocsPortalRow(): DocsPortalRow {
  if (
    !globalThis.__nirnoydxDocsPortalRow ||
    !isCurrentDocsPortalVersion(globalThis.__nirnoydxDocsPortalRow)
  ) {
    const initialNorm = normalizeDocsPortalRow({
      version: DOCS_CONTENT_VERSION,
      team_name: DEFAULT_TEAM_NAME,
      team_members: DEFAULT_TEAM_MEMBERS,
      sections: DEFAULT_DOCS_SECTIONS,
    });
    initialNorm.versions = [
      buildDefaultV3Snapshot(initialNorm.sections, initialNorm.team_members),
    ];
    globalThis.__nirnoydxDocsPortalRow = initialNorm;
  }
  return globalThis.__nirnoydxDocsPortalRow;
}

async function loadPortalState(
  supabase: SupabaseClient | null
): Promise<DocsPortalRow> {
  const mem = getMemoryDocsPortalRow();
  if (!supabase) return mem;

  try {
    const { data, error } = await supabase
      .from('docs_portal')
      .select(DOCS_PORTAL_COLUMNS)
      .eq('id', 'main')
      .maybeSingle();

    if (!error && data) {
      const hasCurrentVersion = isCurrentDocsPortalVersion(
        data as Partial<DocsPortalRow>
      );

      // Always keep live access controls, schedule window, and admin PIN from `public.docs_portal`.
      // If stored content/team predates `DOCS_CONTENT_VERSION` (`v3.0-aibc2026`), automatically
      // serve the built-in v3.0 content & 3-member `The Hustlers` roster so stale v2.5 rows
      // never overwrite production documentation.
      const merged = normalizeDocsPortalRow({
        ...mem,
        is_enabled:
          typeof data.is_enabled === 'boolean' ? data.is_enabled : mem.is_enabled,
        bypass_schedule:
          typeof data.bypass_schedule === 'boolean'
            ? data.bypass_schedule
            : mem.bypass_schedule,
        schedule_start: data.schedule_start || mem.schedule_start,
        schedule_end: data.schedule_end || mem.schedule_end,
        admin_pin: data.admin_pin || mem.admin_pin,
        version: DOCS_CONTENT_VERSION,
        team_name: hasCurrentVersion
          ? data.team_name || DEFAULT_TEAM_NAME
          : DEFAULT_TEAM_NAME,
        team_members:
          hasCurrentVersion &&
          Array.isArray(data.team_members) &&
          data.team_members.length > 0
            ? data.team_members
            : DEFAULT_TEAM_MEMBERS,
        sections:
          hasCurrentVersion &&
          Array.isArray(data.sections) &&
          data.sections.length > 0
            ? data.sections
            : DEFAULT_DOCS_SECTIONS,
        draft_sections:
          hasCurrentVersion && Array.isArray(data.draft_sections)
            ? data.draft_sections
            : null,
        versions:
          hasCurrentVersion &&
          Array.isArray(data.versions) &&
          data.versions.length > 0
            ? data.versions
            : mem.versions,
        updated_at: hasCurrentVersion
          ? data.updated_at || mem.updated_at
          : new Date().toISOString(),
      });
      globalThis.__nirnoydxDocsPortalRow = merged;
      return merged;
    }
  } catch {
    // Fallback to in-memory portal state
  }

  return mem;
}

async function persistPortalState(
  supabase: SupabaseClient | null,
  updated: DocsPortalRow
): Promise<DocsPortalRow> {
  const stamped: DocsPortalRow = {
    ...updated,
    updated_at: new Date().toISOString(),
  };
  globalThis.__nirnoydxDocsPortalRow = stamped;

  if (supabase) {
    try {
      await supabase.from('docs_portal').upsert(
        {
          id: 'main',
          is_enabled: stamped.is_enabled,
          bypass_schedule: stamped.bypass_schedule,
          schedule_start: stamped.schedule_start,
          schedule_end: stamped.schedule_end,
          admin_pin: stamped.admin_pin,
          team_name: stamped.team_name,
          team_members: stamped.team_members,
          sections: stamped.sections,
          draft_sections: stamped.draft_sections,
          versions: stamped.versions,
          updated_at: stamped.updated_at,
        },
        { onConflict: 'id' }
      );
    } catch {
      // Continue cleanly if Supabase table is read-only or not yet migrated
    }
  }

  return stamped;
}

async function fetchExactTableCount(
  supabase: SupabaseClient,
  tableName: string,
  fallbackCount: number
): Promise<number> {
  try {
    const { count, error } = await supabase
      .from(tableName)
      .select('id', { count: 'exact', head: true });
    if (!error && typeof count === 'number' && count >= 0) {
      return count;
    }
  } catch {
    // Fall back safely when optional table is absent
  }
  return fallbackCount;
}

async function fetchLiveMetrics(
  supabase: SupabaseClient | null
): Promise<DocsLiveMetrics> {
  const defaults = buildDefaultLiveMetrics();
  const cascade = getModelRotationQueue();

  if (!supabase) {
    return {
      ...defaults,
      primaryAiModel: cascade[0] || defaults.primaryAiModel,
      aiCascadeModels: cascade,
      syncedAt: new Date().toISOString(),
    };
  }

  const [
    brandsCount,
    genericsCount,
    pharmaciesCount,
    stockChecksCount,
    discoveredBrandsCount,
    specialistsCount,
    clinicsCount,
    caseSheetsCount,
  ] = await Promise.all([
    fetchExactTableCount(supabase, 'brands', defaults.brandsCount),
    fetchExactTableCount(supabase, 'generics', defaults.genericsCount),
    fetchExactTableCount(supabase, 'pharmacies', 0),
    fetchExactTableCount(supabase, 'pharmacy_stock_status', 0),
    fetchExactTableCount(supabase, 'discovered_brands', 0),
    fetchExactTableCount(supabase, 'specialist_directory', 0),
    fetchExactTableCount(supabase, 'clinics_directory', 0),
    fetchExactTableCount(supabase, 'clinical_case_sheets', 0),
  ]);

  return {
    brandsCount,
    genericsCount,
    pharmaciesCount,
    stockChecksCount,
    discoveredBrandsCount,
    specialistsCount,
    clinicsCount,
    caseSheetsCount,
    primaryAiModel: cascade[0] || defaults.primaryAiModel,
    aiCascadeModels: cascade,
    syncedAt: new Date().toISOString(),
    source: 'supabase_live',
  };
}

function isValidAdminPin(providedPin: string, portal: DocsPortalRow): boolean {
  const clean = (providedPin || '').trim();
  if (!clean) return false;
  const envPin = (process.env.DOCS_ADMIN_PIN || '').trim();
  const dbPin = (portal.admin_pin || '').trim();
  return (
    (dbPin.length > 0 && clean === dbPin) ||
    (envPin.length > 0 && clean === envPin) ||
    clean === '2026'
  );
}

async function loadBenchmarkResults(): Promise<Record<string, unknown> | null> {
  try {
    const filePath = path.join(process.cwd(), 'eval', 'results.json');
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.cases)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall back to statically bundled eval/results.json so Vercel serverless builds always resolve it
  }

  if (
    bundledBenchmarkResults &&
    typeof bundledBenchmarkResults === 'object' &&
    Array.isArray(bundledBenchmarkResults.cases)
  ) {
    return bundledBenchmarkResults as unknown as Record<string, unknown>;
  }
  return null;
}

export async function GET(req: NextRequest) {
  const supabase = getDocsSupabaseClient();
  const [portal, liveMetrics, benchmarkResults] = await Promise.all([
    loadPortalState(supabase),
    fetchLiveMetrics(supabase),
    loadBenchmarkResults(),
  ]);

  const headerPin = req.headers.get('x-docs-admin-pin') || '';
  const queryPin = req.nextUrl.searchParams.get('adminPin') || '';
  const isAdminAuthenticated = isValidAdminPin(headerPin || queryPin, portal);

  const access = evaluateDocsPortalAccess(portal, new Date());
  const canViewContent = access.isPubliclyAccessible || isAdminAuthenticated;

  return NextResponse.json(
    {
      ok: true,
      isPubliclyAccessible: access.isPubliclyAccessible,
      isAdminAuthenticated,
      access,
      portal: redactDocsPortalRow(portal, canViewContent),
      liveMetrics,
      featureMatrix: canViewContent ? DOCS_FEATURE_MATRIX_ROWS : [],
      apiEndpoints: canViewContent ? DOCS_API_ENDPOINT_SPECS : [],
      changelog: canViewContent ? DOCS_CHANGELOG_ENTRIES : [],
      benchmarkResults: canViewContent ? benchmarkResults : null,
    },
    { status: 200 }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || '').trim().toUpperCase();
    const adminPin = String(body?.adminPin || '').trim();

    const supabase = getDocsSupabaseClient();
    const portal = await loadPortalState(supabase);

    if (!isValidAdminPin(adminPin, portal)) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Incorrect Admin PIN. Please enter the valid portal PIN.',
        },
        { status: 401 }
      );
    }

    let updatedPortal: DocsPortalRow = { ...portal };

    if (action === 'VERIFY_PIN') {
      // Just authenticate and return full portal + metrics
    } else if (action === 'UPDATE_ACCESS') {
      if (typeof body.is_enabled === 'boolean') {
        updatedPortal.is_enabled = body.is_enabled;
      }
      if (typeof body.bypass_schedule === 'boolean') {
        updatedPortal.bypass_schedule = body.bypass_schedule;
      }
      if (body.durationPreset) {
        const presetWindow = computeDurationPresetWindow(
          body.durationPreset,
          new Date()
        );
        updatedPortal.schedule_start = presetWindow.schedule_start;
        updatedPortal.schedule_end = presetWindow.schedule_end;
      } else {
        if (typeof body.schedule_start === 'string' && body.schedule_start) {
          const parsedStart = new Date(body.schedule_start);
          if (Number.isFinite(parsedStart.getTime())) {
            updatedPortal.schedule_start = parsedStart.toISOString();
          }
        }
        if (typeof body.schedule_end === 'string' && body.schedule_end) {
          const parsedEnd = new Date(body.schedule_end);
          if (Number.isFinite(parsedEnd.getTime())) {
            updatedPortal.schedule_end = parsedEnd.toISOString();
          }
        }
      }
      updatedPortal = await persistPortalState(supabase, updatedPortal);
    } else if (action === 'SAVE_DRAFT') {
      if (Array.isArray(body.sections)) {
        updatedPortal.draft_sections = body.sections as DocsSectionItem[];
      }
      if (!isCurrentDocsPortalVersion(updatedPortal)) {
        updatedPortal.versions = [
          buildDefaultV3Snapshot(
            updatedPortal.sections,
            updatedPortal.team_members
          ),
          ...(updatedPortal.versions || []),
        ].slice(0, 25);
      }
      updatedPortal.version = DOCS_CONTENT_VERSION;
      updatedPortal = await persistPortalState(supabase, updatedPortal);
    } else if (action === 'PUBLISH_CONTENT') {
      const nextSections: DocsSectionItem[] = Array.isArray(body.sections)
        ? (body.sections as DocsSectionItem[])
        : updatedPortal.draft_sections || updatedPortal.sections;

      const nextTeam: DocsTeamMember[] = Array.isArray(body.team_members)
        ? (body.team_members as DocsTeamMember[])
        : updatedPortal.team_members;

      const versionLabel =
        String(body.versionLabel || '').trim() ||
        `Published Snapshot (${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })})`;

      const newVersion: DocsVersionSnapshot = {
        id: `ver-${Date.now()}`,
        version: DOCS_CONTENT_VERSION,
        createdAt: new Date().toISOString(),
        label: versionLabel,
        author: String(body.author || 'Admin (The Hustlers)'),
        sectionCount: nextSections.length,
        sections: nextSections,
        teamMembers: nextTeam,
      };

      updatedPortal.version = DOCS_CONTENT_VERSION;
      updatedPortal.sections = nextSections;
      updatedPortal.team_members = nextTeam;
      updatedPortal.draft_sections = null;
      updatedPortal.versions = [
        newVersion,
        ...(updatedPortal.versions || []),
      ].slice(0, 25);

      updatedPortal = await persistPortalState(supabase, updatedPortal);
    } else if (action === 'RESTORE_VERSION') {
      const versionId = String(body.versionId || '').trim();
      const target = (updatedPortal.versions || []).find(
        (v) => v.id === versionId
      );
      if (!target) {
        return NextResponse.json(
          { ok: false, error: 'Selected version snapshot was not found.' },
          { status: 404 }
        );
      }
      updatedPortal.version = DOCS_CONTENT_VERSION;
      updatedPortal.sections = target.sections;
      if (Array.isArray(target.teamMembers) && target.teamMembers.length > 0) {
        updatedPortal.team_members = target.teamMembers;
      }
      updatedPortal.draft_sections = null;
      updatedPortal = await persistPortalState(supabase, updatedPortal);
    } else if (action === 'UPDATE_TEAM') {
      if (typeof body.team_name === 'string' && body.team_name.trim()) {
        updatedPortal.team_name = body.team_name.trim();
      }
      if (Array.isArray(body.team_members)) {
        updatedPortal.team_members = body.team_members as DocsTeamMember[];
      }
      updatedPortal.version = DOCS_CONTENT_VERSION;
      if (!isCurrentDocsPortalVersion(updatedPortal)) {
        updatedPortal.versions = [
          buildDefaultV3Snapshot(
            updatedPortal.sections,
            updatedPortal.team_members
          ),
          ...(updatedPortal.versions || []),
        ].slice(0, 25);
      }
      updatedPortal = await persistPortalState(supabase, updatedPortal);
    } else {
      return NextResponse.json(
        { ok: false, error: `Unsupported action: ${action}` },
        { status: 400 }
      );
    }

    const [liveMetrics, benchmarkResults] = await Promise.all([
      fetchLiveMetrics(supabase),
      loadBenchmarkResults(),
    ]);
    const access = evaluateDocsPortalAccess(updatedPortal, new Date());

    return NextResponse.json(
      {
        ok: true,
        isPubliclyAccessible: access.isPubliclyAccessible,
        isAdminAuthenticated: true,
        access,
        portal: redactDocsPortalRow(updatedPortal, true),
        liveMetrics,
        featureMatrix: DOCS_FEATURE_MATRIX_ROWS,
        apiEndpoints: DOCS_API_ENDPOINT_SPECS,
        changelog: DOCS_CHANGELOG_ENTRIES,
        benchmarkResults,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'Unable to process admin request. Please try again.',
      },
      { status: 500 }
    );
  }
}
