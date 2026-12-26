'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { safeSessionStorage } from '@/lib/safe-storage';
import {
  ShieldCheck,
  Search,
  Printer,
  Download,
  Share2,
  Check,
  Lock,
  Unlock,
  Calendar,
  Clock,
  Users,
  Database,
  Cpu,
  Layers,
  Activity,
  FileText,
  ArrowUpRight,
  ChevronUp,
  ChevronDown,
  Plus,
  Trash2,
  Save,
  Send,
  History,
  RotateCcw,
  Eye,
  EyeOff,
  Mail,
  Upload,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Server,
  Globe,
  Stethoscope,
  Pill,
  MapPin,
  X,
  Edit3,
  Loader2,
} from 'lucide-react';
import {
  type DocsPortalRow,
  type DocsLiveMetrics,
  type DocsSectionItem,
  type DocsTeamMember,
  type DocsAccessEvaluation,
  type DocsFeatureMatrixRow,
  type DocsEndpointSpec,
  type DocsChangelogEntry,
  type DocsSectionCategory,
  DEFAULT_DOCS_SECTIONS,
  DEFAULT_TEAM_MEMBERS,
  DEFAULT_TEAM_NAME,
  DOCS_FEATURE_MATRIX_ROWS,
  DOCS_API_ENDPOINT_SPECS,
  DOCS_CHANGELOG_ENTRIES,
  getInitialsFromName,
  filterDocsSectionsBySearch,
  generateDocsMarkdownExport,
  buildDefaultLiveMetrics,
  evaluateDocsPortalAccess,
  applyLiveMetricsToSections,
  applyLiveMetricsToEndpoints,
  applyLiveMetricsToFeatureMatrix,
  applyLiveMetricsToChangelog,
} from '@/lib/docs-portal-engine';
import { exportDocsToPdf } from '@/lib/docs-pdf-export';
import {
  PersonalMdEvidenceSections,
  PERSONALMD_NAV_ITEMS,
  type BenchmarkResultsPayload,
} from '@/components/docs/PersonalMdEvidenceSections';

type RedactedPortal = Omit<DocsPortalRow, 'admin_pin'>;

function toDatetimeLocalValue(isoString: string): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (!Number.isFinite(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function NirnoyDocsPortalPage() {
  const [loading, setLoading] = useState<boolean>(true);
  const [portal, setPortal] = useState<RedactedPortal>(() => ({
    id: 'main',
    is_enabled: true,
    bypass_schedule: true,
    schedule_start: '2026-06-10T00:00:00.000Z',
    schedule_end: '2026-06-14T23:59:59.000Z',
    team_name: DEFAULT_TEAM_NAME,
    team_members: DEFAULT_TEAM_MEMBERS,
    sections: DEFAULT_DOCS_SECTIONS,
    draft_sections: null,
    versions: [],
    updated_at: '2026-06-10T00:00:00.000Z',
  }));
  const [access, setAccess] = useState<DocsAccessEvaluation>(() =>
    evaluateDocsPortalAccess(
      {
        is_enabled: true,
        bypass_schedule: true,
        schedule_start: '2026-06-10T00:00:00.000Z',
        schedule_end: '2026-06-14T23:59:59.000Z',
      },
      new Date('2026-06-10T12:00:00.000Z')
    )
  );
  const [liveMetrics, setLiveMetrics] = useState<DocsLiveMetrics>(() =>
    buildDefaultLiveMetrics()
  );
  const [featureMatrix, setFeatureMatrix] = useState<DocsFeatureMatrixRow[]>(
    DOCS_FEATURE_MATRIX_ROWS
  );
  const [apiEndpoints, setApiEndpoints] = useState<DocsEndpointSpec[]>(
    DOCS_API_ENDPOINT_SPECS
  );
  const [changelog, setChangelog] = useState<DocsChangelogEntry[]>(
    DOCS_CHANGELOG_ENTRIES
  );
  const [benchmarkResults, setBenchmarkResults] =
    useState<BenchmarkResultsPayload | null>(null);

  // Search & Navigation State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<
    'ALL' | DocsSectionCategory
  >('ALL');
  const [activeAnchorId, setActiveAnchorId] = useState<string>('pitch-problem');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Admin Control State
  const [isAdminAuthenticated, setIsAdminAuthenticated] =
    useState<boolean>(false);
  const [adminPin, setAdminPin] = useState<string>('');
  const [pinInput, setPinInput] = useState<string>('');
  const [showPinModal, setShowPinModal] = useState<boolean>(false);
  const [showAdminDrawer, setShowAdminDrawer] = useState<boolean>(false);
  const [adminTab, setAdminTab] = useState<
    'ACCESS' | 'CONTENT' | 'TEAM' | 'VERSIONS'
  >('ACCESS');
  const [previewLockedView, setPreviewLockedView] = useState<boolean>(false);
  const [adminStatusMsg, setAdminStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [adminBusy, setAdminBusy] = useState<boolean>(false);

  // Admin Editable Buffers
  const [scheduleStartInput, setScheduleStartInput] = useState<string>(
    '2026-06-10T00:00'
  );
  const [scheduleEndInput, setScheduleEndInput] = useState<string>(
    '2026-06-14T23:59'
  );
  const [editableSections, setEditableSections] = useState<DocsSectionItem[]>(
    DEFAULT_DOCS_SECTIONS
  );
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [versionLabelInput, setVersionLabelInput] = useState<string>('');
  const [editableTeamName, setEditableTeamName] =
    useState<string>(DEFAULT_TEAM_NAME);
  const [editableTeamMembers, setEditableTeamMembers] =
    useState<DocsTeamMember[]>(DEFAULT_TEAM_MEMBERS);

  // Keyboard shortcut Cmd/Ctrl + K for instant search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Load initial `/api/docs` state
  useEffect(() => {
    let mounted = true;
    const savedPin = safeSessionStorage.getItem('nirnoydx_docs_admin_pin') || '';

    async function fetchDocsState() {
      try {
        const res = await fetch('/api/docs', {
          headers: savedPin ? { 'x-docs-admin-pin': savedPin } : undefined,
          cache: 'no-store',
        });
        const data = await res.json();
        if (!mounted || !data?.ok) return;

        if (data.portal) {
          setPortal(data.portal);
          const secs =
            Array.isArray(data.portal.sections) &&
            data.portal.sections.length > 0
              ? data.portal.sections
              : DEFAULT_DOCS_SECTIONS;
          setEditableSections(
            Array.isArray(data.portal.draft_sections) &&
              data.portal.draft_sections.length > 0
              ? data.portal.draft_sections
              : secs
          );
          setEditableTeamName(data.portal.team_name || DEFAULT_TEAM_NAME);
          setEditableTeamMembers(
            Array.isArray(data.portal.team_members) &&
              data.portal.team_members.length > 0
              ? data.portal.team_members
              : DEFAULT_TEAM_MEMBERS
          );
          setScheduleStartInput(
            toDatetimeLocalValue(data.portal.schedule_start)
          );
          setScheduleEndInput(toDatetimeLocalValue(data.portal.schedule_end));
        }
        if (data.access) setAccess(data.access);
        if (data.liveMetrics) setLiveMetrics(data.liveMetrics);
        if (
          Array.isArray(data.featureMatrix) &&
          data.featureMatrix.length > 0
        ) {
          setFeatureMatrix(data.featureMatrix);
        }
        if (Array.isArray(data.apiEndpoints) && data.apiEndpoints.length > 0) {
          setApiEndpoints(data.apiEndpoints);
        }
        if (Array.isArray(data.changelog) && data.changelog.length > 0) {
          setChangelog(data.changelog);
        }
        if (data.benchmarkResults !== undefined) {
          setBenchmarkResults(data.benchmarkResults);
        }
        if (data.isAdminAuthenticated && savedPin) {
          setIsAdminAuthenticated(true);
          setAdminPin(savedPin);
        }
      } catch {
        // Keep pre-populated defaults if network hiccups
      } finally {
        if (mounted) setLoading(false);
      }
    }

    fetchDocsState();
    return () => {
      mounted = false;
    };
  }, []);

  const displayedSections = useMemo(() => {
    const baseSections =
      isAdminAuthenticated && editableSections.length > 0
        ? editableSections
        : portal.sections && portal.sections.length > 0
          ? portal.sections
          : DEFAULT_DOCS_SECTIONS;
    const interpolated = applyLiveMetricsToSections(baseSections, liveMetrics);
    return filterDocsSectionsBySearch(interpolated, searchQuery, categoryFilter);
  }, [
    isAdminAuthenticated,
    editableSections,
    portal.sections,
    liveMetrics,
    searchQuery,
    categoryFilter,
  ]);

  const displayedFeatureMatrix = useMemo(
    () => applyLiveMetricsToFeatureMatrix(featureMatrix, liveMetrics),
    [featureMatrix, liveMetrics]
  );

  const displayedApiEndpoints = useMemo(
    () => applyLiveMetricsToEndpoints(apiEndpoints, liveMetrics),
    [apiEndpoints, liveMetrics]
  );

  const displayedChangelog = useMemo(
    () => applyLiveMetricsToChangelog(changelog, liveMetrics),
    [changelog, liveMetrics]
  );

  const pitchDeckSections = useMemo(
    () => displayedSections.filter((s) => s.category === 'PITCH_DECK'),
    [displayedSections]
  );

  const techDocSections = useMemo(
    () => displayedSections.filter((s) => s.category === 'TECH_DOCS'),
    [displayedSections]
  );

  const displayedTeamMembers = useMemo(() => {
    if (isAdminAuthenticated && editableTeamMembers.length > 0) {
      return editableTeamMembers;
    }
    return portal.team_members && portal.team_members.length > 0
      ? portal.team_members
      : DEFAULT_TEAM_MEMBERS;
  }, [isAdminAuthenticated, editableTeamMembers, portal.team_members]);

  const displayedTeamName = useMemo(() => {
    if (isAdminAuthenticated && editableTeamName) return editableTeamName;
    return portal.team_name || DEFAULT_TEAM_NAME;
  }, [isAdminAuthenticated, editableTeamName, portal.team_name]);

  // Determine whether to show the Unavailable screen
  const isLockedView =
    (!access.isPubliclyAccessible && !isAdminAuthenticated) ||
    (isAdminAuthenticated && previewLockedView);

  const scrollToSection = (sectionId: string) => {
    setActiveAnchorId(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCopyShareLink = async () => {
    try {
      const url =
        typeof window !== 'undefined'
          ? window.location.href
          : 'https://nirnoydx.app/docs';
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleDownloadMarkdown = () => {
    const md = generateDocsMarkdownExport(
      {
        team_name: displayedTeamName,
        team_members: displayedTeamMembers,
        sections:
          portal.sections && portal.sections.length > 0
            ? portal.sections
            : DEFAULT_DOCS_SECTIONS,
        updated_at: portal.updated_at,
      },
      liveMetrics,
      {
        apiEndpoints,
        benchmarkResults,
      }
    );
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NirnoyDx-Pitch-And-Technical-Docs.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await exportDocsToPdf({
        teamName: displayedTeamName,
        teamMembers: displayedTeamMembers,
        sections:
          portal.sections && portal.sections.length > 0
            ? portal.sections
            : DEFAULT_DOCS_SECTIONS,
        liveMetrics,
        apiEndpoints,
        benchmarkResults,
        updatedAt: portal.updated_at,
      });
    } catch (err) {
      console.error('[Docs PDF Export] Failed to generate PDF:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Admin API helper
  const executeAdminAction = async (
    payload: Record<string, unknown>,
    successText: string
  ) => {
    setAdminBusy(true);
    setAdminStatusMsg(null);
    try {
      const res = await fetch('/api/docs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminPin: payload.adminPin || adminPin,
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setAdminStatusMsg({
          type: 'error',
          text: data?.error || 'Action failed. Check your Admin PIN.',
        });
        return false;
      }

      if (data.portal) {
        setPortal(data.portal);
        const secs =
          Array.isArray(data.portal.sections) && data.portal.sections.length > 0
            ? data.portal.sections
            : DEFAULT_DOCS_SECTIONS;
        setEditableSections(
          Array.isArray(data.portal.draft_sections) &&
            data.portal.draft_sections.length > 0
            ? data.portal.draft_sections
            : secs
        );
        setEditableTeamName(data.portal.team_name || DEFAULT_TEAM_NAME);
        setEditableTeamMembers(
          Array.isArray(data.portal.team_members) &&
            data.portal.team_members.length > 0
            ? data.portal.team_members
            : DEFAULT_TEAM_MEMBERS
        );
        setScheduleStartInput(toDatetimeLocalValue(data.portal.schedule_start));
        setScheduleEndInput(toDatetimeLocalValue(data.portal.schedule_end));
      }
      if (data.access) setAccess(data.access);
      if (data.liveMetrics) setLiveMetrics(data.liveMetrics);
      if (Array.isArray(data.featureMatrix))
        setFeatureMatrix(data.featureMatrix);
      if (Array.isArray(data.apiEndpoints)) setApiEndpoints(data.apiEndpoints);
      if (Array.isArray(data.changelog)) setChangelog(data.changelog);
      if (data.benchmarkResults !== undefined) {
        setBenchmarkResults(data.benchmarkResults);
      }

      setAdminStatusMsg({ type: 'success', text: successText });
      return true;
    } catch {
      setAdminStatusMsg({
        type: 'error',
        text: 'Network error while updating portal settings.',
      });
      return false;
    } finally {
      setAdminBusy(false);
    }
  };

  const handleVerifyAdminPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pinInput.trim();
    if (!trimmed) return;
    const ok = await executeAdminAction(
      { action: 'VERIFY_PIN', adminPin: trimmed },
      'Admin control mode unlocked.'
    );
    if (ok) {
      setAdminPin(trimmed);
      setIsAdminAuthenticated(true);
      safeSessionStorage.setItem('nirnoydx_docs_admin_pin', trimmed);
      setShowPinModal(false);
      setShowAdminDrawer(true);
      setPinInput('');
    }
  };

  const moveSection = (index: number, direction: 'UP' | 'DOWN') => {
    const targetIndex = direction === 'UP' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= editableSections.length) return;
    const next = [...editableSections];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    setEditableSections(next);
  };

  const updateSectionField = (
    sectionId: string,
    field: 'title' | 'subtitle' | 'summary' | 'bullets',
    value: string | string[]
  ) => {
    setEditableSections((prev) =>
      prev.map((sec) =>
        sec.id === sectionId ? { ...sec, [field]: value } : sec
      )
    );
  };

  const handleMemberAvatarUpload = (
    memberId: string,
    file: File | undefined
  ) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Auto-crop to 1:1 square on canvas (256x256)
        const canvas = document.createElement('canvas');
        const size = 256;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          const dataUrl = canvas.toDataURL('image/webp', 0.86);
          setEditableTeamMembers((prev) =>
            prev.map((m) =>
              m.id === memberId ? { ...m, avatarUrl: dataUrl } : m
            )
          );
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      data-docs-content="true"
      className="fixed inset-0 z-[60] overflow-y-auto bg-[#F4F6F4] text-[#111815] print:static print:inset-auto print:z-auto print:overflow-visible print:bg-white"
    >
      <style>{`nav[aria-label="Primary Navigation"] { display: none !important; }`}</style>
      {/* =====================================================================
          STANDALONE TOP HEADER BAR
      ===================================================================== */}
      <header className="sticky top-0 z-40 bg-white/95 border-b border-[#E4EAE6] print:static print:border-b-2 print:border-[#133829]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Left Brand & App Link */}
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2.5 group focus:outline-none"
              title="Back to NirnoyDx Patient App"
            >
              <div className="relative w-9 h-9 rounded-full bg-[#133829] flex items-center justify-center shrink-0">
                <div className="w-4 h-4 rounded-full border-2 border-white" />
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#4ADE80]" />
              </div>
              <div className="truncate">
                <div className="flex items-baseline gap-1">
                  <span className="text-lg font-bold tracking-tight text-[#111815]">
                    Nirnoy
                  </span>
                  <span className="text-lg font-normal text-[#133829]">Dx</span>
                  <span className="ml-1.5 text-xs font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#EAF0EC] text-[#133829]">
                    /docs
                  </span>
                </div>
                <p className="text-[11px] text-[#53645C] hidden sm:block truncate">
                  YC Pitch Deck · System Architecture · Live Telemetry
                </p>
              </div>
            </Link>
          </div>

          {/* Center Global Instant Search (Hidden when locked) */}
          {!isLockedView && (
            <div className="flex-1 max-w-md mx-2 hidden md:block print:hidden">
              <div className="relative">
                <Search className="w-4 h-4 text-[#53645C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search pitch slides, architecture, APIs, team... (⌘K)"
                  aria-label="Search documentation"
                  className="w-full bg-[#F4F6F4] hover:bg-[#EAF0EC]/70 focus:bg-white text-sm text-[#111815] placeholder-[#53645C] rounded-2xl pl-10 pr-16 py-2 border border-[#E4EAE6] focus:border-[#133829] focus:outline-none transition-colors"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#53645C] hover:text-[#111815] px-1.5 py-0.5 rounded-md bg-white border border-[#E4EAE6]"
                  >
                    Clear
                  </button>
                ) : (
                  <span className="
                    absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-[#53645C] bg-white px-1.5 py-0.5 rounded border border-[#E4EAE6] pointer-events-none
                  ">
                    ⌘K
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Right Action Controls */}
          <div className="flex items-center gap-2 shrink-0 print:hidden">
            {!isLockedView && (
              <>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={isExportingPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold bg-[#EAF0EC] text-[#133829] hover:bg-[#DCE5E0] disabled:opacity-60 transition-colors cursor-pointer"
                  title="Download Multi-Page PDF Document"
                >
                  {isExportingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Printer className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {isExportingPdf ? 'Exporting...' : 'Export PDF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold bg-white text-[#111815] border border-[#E4EAE6] hover:bg-[#EAF0EC] transition-colors cursor-pointer"
                  title="Download Complete Markdown (.md)"
                >
                  <Download className="w-3.5 h-3.5 text-[#133829]" />
                  <span className="hidden lg:inline">Download .md</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold bg-white text-[#111815] border border-[#E4EAE6] hover:bg-[#EAF0EC] transition-colors cursor-pointer"
                  title="Copy Share Link"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#157F4B]" />
                      <span className="text-[#157F4B] hidden sm:inline">
                        Copied
                      </span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5 text-[#133829]" />
                      <span className="hidden sm:inline">Share</span>
                    </>
                  )}
                </button>
              </>
            )}

            {/* Admin Unlock / Control Panel Button */}
            {isAdminAuthenticated ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewLockedView((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold border transition-colors cursor-pointer ${
                    previewLockedView
                      ? 'bg-[#FBF0D1] text-[#B46914] border-[#E8D090]'
                      : 'bg-white text-[#53645C] border-[#E4EAE6] hover:text-[#111815]'
                  }`}
                  title="Preview how public visitors see the Unavailable screen"
                >
                  {previewLockedView ? (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span className="hidden md:inline">Exit Lock Preview</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span className="hidden md:inline">Preview Lock</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAdminDrawer(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-semibold bg-[#133829] text-white hover:bg-[#0D281D] transition-colors cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Admin Controls</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowPinModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold bg-white text-[#53645C] border border-[#E4EAE6] hover:text-[#133829] hover:border-[#133829] transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Admin Unlock</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* =====================================================================
          LOCKED / OUTSIDE SCHEDULE WINDOW SCREEN
      ===================================================================== */}
      {isLockedView ? (
        <main className="max-w-2xl mx-auto px-4 py-16 sm:py-24">
          <div className="bg-white rounded-3xl border border-[#E4EAE6] p-8 sm:p-10 text-center shadow-2xs">
            <div className="w-16 h-16 rounded-full bg-[#EAF0EC] text-[#133829] flex items-center justify-center mx-auto mb-6">
              <Calendar className="w-8 h-8" />
            </div>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold bg-[#FBF0D1] text-[#B46914] mb-4">
              <Clock className="w-3.5 h-3.5" />
              {access.statusLabel}
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111815] mb-3">
              Documentation &amp; Showcase Currently Unavailable
            </h1>
            <p className="text-sm sm:text-base text-[#53645C] max-w-lg mx-auto leading-relaxed mb-6">
              The NirnoyDx Pitch Deck and Engineering Documentation portal is
              scheduled for public viewing during the showcase window below.
            </p>

            {/* Scheduled Window Card */}
            <div className="bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] p-4 sm:p-5 mb-8 text-left max-w-md mx-auto">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#53645C] mb-1.5">
                Scheduled Opening Window
              </div>
              <div className="text-sm sm:text-base font-bold text-[#111815] tabular-nums flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#133829] shrink-0" />
                <span>{access.formattedWindow}</span>
              </div>
              <div className="mt-2 text-xs text-[#53645C]">
                Default Showcase Schedule: June 10 (00:00) → June 14 (23:59)
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-semibold bg-[#133829] text-white hover:bg-[#0D281D] transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Open NirnoyDx Patient App</span>
              </Link>
              {isAdminAuthenticated ? (
                <button
                  type="button"
                  onClick={() => {
                    setPreviewLockedView(false);
                    setShowAdminDrawer(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold bg-[#EAF0EC] text-[#133829] hover:bg-[#DCE5E0] transition-colors cursor-pointer"
                >
                  <Unlock className="w-4 h-4" />
                  <span>Manage Schedule / Override</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowPinModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold bg-white text-[#53645C] border border-[#E4EAE6] hover:text-[#133829] transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Admin Unlock</span>
                </button>
              )}
            </div>
          </div>
        </main>
      ) : (
        /* ===================================================================
           PUBLIC / UNLOCKED PITCH DECK & TECHNICAL DOCUMENTATION PORTAL
        =================================================================== */
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {/* Mobile Search Bar */}
          <div className="md:hidden mb-5 print:hidden">
            <div className="relative">
              <Search className="w-4 h-4 text-[#53645C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search pitch deck, APIs, architecture..."
                className="w-full bg-white text-sm text-[#111815] placeholder-[#53645C] rounded-2xl pl-10 pr-9 py-2.5 border border-[#E4EAE6] focus:border-[#133829] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#53645C]"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* =================================================================
              HERO BANNER & LIVE DATABASE TRACTION BAR
          ================================================================= */}
          <section className="bg-white rounded-3xl border border-[#E4EAE6] p-6 sm:p-8 mb-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#E4EAE6]">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#DFF5E8] text-[#157F4B]">
                    <span className="w-2 h-2 rounded-full bg-[#157F4B]" />
                    {access.statusLabel}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#EAF0EC] text-[#133829]">
                    <Cpu className="w-3.5 h-3.5" />
                    Primary AI: {liveMetrics.primaryAiModel}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#F4F6F4] text-[#53645C] border border-[#E4EAE6]">
                    Team: {displayedTeamName}
                  </span>
                </div>
                <h1 className="text-[28px] sm:text-[36px] leading-[1.12] font-bold tracking-tight text-[#111815]">
                  NirnoyDx — Clinical Verification &amp; Pharmacy Stock Network
                </h1>
                <p className="mt-2.5 text-sm sm:text-base text-[#53645C] max-w-3xl leading-relaxed">
                  Zero-cost prescription &amp; medicine strip verification,
                  adaptive 3-round MBBS check-up case sheets, and real-time
                  neighborhood pharmacy stock radar built for patients,
                  physicians, and pharmacists across Bangladesh.
                </p>
              </div>

              {/* Quick Launch App Links */}
              <div className="flex flex-wrap items-center gap-2.5 shrink-0 print:hidden">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold bg-[#133829] text-white hover:bg-[#0D281D] transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Open Verifier</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  href="/triage"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold bg-[#EAF0EC] text-[#133829] hover:bg-[#DCE5E0] transition-colors"
                >
                  <Stethoscope className="w-4 h-4" />
                  <span>Check-Up</span>
                </Link>
                <Link
                  href="/medicines"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold bg-[#EAF0EC] text-[#133829] hover:bg-[#DCE5E0] transition-colors"
                >
                  <Pill className="w-4 h-4" />
                  <span>Medicines &amp; Radar</span>
                </Link>
              </div>
            </div>

            {/* Live Database Traction Counters (Synced from GET /api/docs) */}
            <div className="pt-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#53645C]">
                  <Database className="w-3.5 h-3.5 text-[#133829]" />
                  <span>
                    Live Production Database Telemetry (Supabase PostgreSQL)
                  </span>
                </div>
                <span className="text-[11px] text-[#53645C] tabular-nums">
                  {loading
                    ? 'Syncing counts...'
                    : `Synced ${new Date(liveMetrics.syncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-[#F4F6F4] rounded-2xl p-3.5 border border-[#E4EAE6]">
                  <div className="text-xl sm:text-2xl font-bold text-[#111815] tabular-nums">
                    {liveMetrics.brandsCount.toLocaleString('en-US')}
                  </div>
                  <div className="text-xs font-medium text-[#53645C] mt-0.5">
                    Indexed BD Brands
                  </div>
                </div>
                <div className="bg-[#F4F6F4] rounded-2xl p-3.5 border border-[#E4EAE6]">
                  <div className="text-xl sm:text-2xl font-bold text-[#111815] tabular-nums">
                    {liveMetrics.genericsCount.toLocaleString()}
                  </div>
                  <div className="text-xs font-medium text-[#53645C] mt-0.5">
                    Canonical Generics
                  </div>
                </div>
                <div className="bg-[#F4F6F4] rounded-2xl p-3.5 border border-[#E4EAE6]">
                  <div className="text-xl sm:text-2xl font-bold text-[#133829] tabular-nums">
                    {liveMetrics.pharmaciesCount.toLocaleString()}
                  </div>
                  <div className="text-xs font-medium text-[#53645C] mt-0.5">
                    Partner Pharmacies
                  </div>
                </div>
                <div className="bg-[#F4F6F4] rounded-2xl p-3.5 border border-[#E4EAE6]">
                  <div className="text-xl sm:text-2xl font-bold text-[#157F4B] tabular-nums">
                    {liveMetrics.stockChecksCount.toLocaleString()}
                  </div>
                  <div className="text-xs font-medium text-[#53645C] mt-0.5">
                    Live Stock Checks
                  </div>
                </div>
                <div className="bg-[#F4F6F4] rounded-2xl p-3.5 border border-[#E4EAE6]">
                  <div className="text-xl sm:text-2xl font-bold text-[#111815] tabular-nums">
                    {liveMetrics.specialistsCount.toLocaleString()} ·{' '}
                    {liveMetrics.clinicsCount.toLocaleString()}
                  </div>
                  <div className="text-xs font-medium text-[#53645C] mt-0.5">
                    Doctors &amp; Clinics
                  </div>
                </div>
                <div className="bg-[#F4F6F4] rounded-2xl p-3.5 border border-[#E4EAE6]">
                  <div className="text-xl sm:text-2xl font-bold text-[#111815] tabular-nums">
                    {liveMetrics.caseSheetsCount.toLocaleString()}
                  </div>
                  <div className="text-xs font-medium text-[#53645C] mt-0.5">
                    MBBS Case Sheets
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* =================================================================
              TWO-COLUMN LAYOUT: STICKY SIDEBAR + MAIN CONTENT
          ================================================================= */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start print:block">
            {/* Sticky Left Anchor-Navigation Sidebar */}
            <aside className="lg:col-span-3 lg:sticky lg:top-20 bg-white rounded-3xl border border-[#E4EAE6] p-4 print:hidden">
              {/* Category Filter Pills */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#F4F6F4] border border-[#E4EAE6] mb-4">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('ALL')}
                  className={`py-1.5 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                    categoryFilter === 'ALL'
                      ? 'bg-[#133829] text-white'
                      : 'text-[#53645C] hover:text-[#111815]'
                  }`}
                >
                  All ({displayedSections.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryFilter('PITCH_DECK')}
                  className={`py-1.5 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                    categoryFilter === 'PITCH_DECK'
                      ? 'bg-[#133829] text-white'
                      : 'text-[#53645C] hover:text-[#111815]'
                  }`}
                >
                  Pitch (12)
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryFilter('TECH_DOCS')}
                  className={`py-1.5 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                    categoryFilter === 'TECH_DOCS'
                      ? 'bg-[#133829] text-white'
                      : 'text-[#53645C] hover:text-[#111815]'
                  }`}
                >
                  Docs (B–O)
                </button>
              </div>

              <div className="max-h-[calc(100vh-14rem)] overflow-y-auto pr-1 space-y-4">
                {/* Part A Sidebar Links */}
                {pitchDeckSections.length > 0 && (
                  <div>
                    <div className="px-2.5 text-[11px] font-bold uppercase tracking-wider text-[#53645C] mb-1.5">
                      Part A · YC Pitch Deck
                    </div>
                    <nav className="space-y-0.5">
                      {pitchDeckSections.map((sec) => {
                        const isActive = activeAnchorId === sec.id;
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() => scrollToSection(sec.id)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#EAF0EC] text-[#133829] font-semibold'
                                : 'text-[#53645C] hover:bg-[#F4F6F4] hover:text-[#111815]'
                            }`}
                          >
                            <span className="w-5 text-[11px] font-bold tabular-nums text-[#133829] shrink-0">
                              {sec.code}
                            </span>
                            <span className="truncate">
                              {sec.title.replace(/^\d+\.\s*/, '')}
                            </span>
                          </button>
                        );
                      })}
                    </nav>
                  </div>
                )}

                {/* Part B Sidebar Links */}
                {techDocSections.length > 0 && (
                  <div>
                    <div className="px-2.5 text-[11px] font-bold uppercase tracking-wider text-[#53645C] mb-1.5">
                      Part B · Technical Docs
                    </div>
                    <nav className="space-y-0.5">
                      {techDocSections.map((sec) => {
                        const isActive = activeAnchorId === sec.id;
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() => scrollToSection(sec.id)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#EAF0EC] text-[#133829] font-semibold'
                                : 'text-[#53645C] hover:bg-[#F4F6F4] hover:text-[#111815]'
                            }`}
                          >
                            <span className="w-5 text-[11px] font-bold tabular-nums text-[#133829] shrink-0">
                              {sec.code}
                            </span>
                            <span className="truncate">
                              {sec.title.replace(/^[A-Z]\.\s*/, '')}
                            </span>
                          </button>
                        );
                      })}
                    </nav>
                  </div>
                )}

                {/* Part C Sidebar Links: PersonalMD Evidence */}
                <div>
                  <div className="px-2.5 text-[11px] font-bold uppercase tracking-wider text-[#133829] mb-1.5">
                    Part C · PersonalMD Evidence
                  </div>
                  <nav className="space-y-0.5">
                    {PERSONALMD_NAV_ITEMS.map((item) => {
                      const isActive = activeAnchorId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => scrollToSection(item.id)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#EAF0EC] text-[#133829] font-semibold'
                              : 'text-[#53645C] hover:bg-[#F4F6F4] hover:text-[#111815]'
                          }`}
                        >
                          <span className="w-5 text-[11px] font-bold tabular-nums text-[#133829] shrink-0">
                            {item.code}
                          </span>
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </nav>
                </div>
              </div>
            </aside>

            {/* Main Documentation & Pitch Deck Column */}
            <div className="lg:col-span-9 space-y-8">
              {displayedSections.length === 0 && (
                <div className="bg-white rounded-3xl border border-[#E4EAE6] p-10 text-center">
                  <p className="text-base font-semibold text-[#111815]">
                    No sections matched &ldquo;{searchQuery}&rdquo;
                  </p>
                  <p className="text-xs text-[#53645C] mt-1">
                    Try searching for LASA, Gemini 4 Hydrogen, pg_trgm, Pharmacy
                    Radar, or The Huslers.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCategoryFilter('ALL');
                    }}
                    className="mt-4 px-4 py-2 rounded-2xl text-xs font-semibold bg-[#133829] text-white"
                  >
                    Reset Filter
                  </button>
                </div>
              )}

              {/* =============================================================
                  PART A: Y COMBINATOR–STYLE PITCH DECK (SLIDES 01 - 12)
              ============================================================= */}
              {pitchDeckSections.length > 0 && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between px-1">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#133829]">
                        Part A · Investor &amp; Judge Showcase
                      </span>
                      <h2 className="text-2xl font-bold tracking-tight text-[#111815]">
                        Y Combinator–Style Pitch Deck
                      </h2>
                    </div>
                    <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#EAF0EC] text-[#133829] tabular-nums">
                      {pitchDeckSections.length} Slides
                    </span>
                  </div>

                  {pitchDeckSections.map((sec) => (
                    <article
                      key={sec.id}
                      id={sec.id}
                      className="scroll-mt-20 bg-white rounded-3xl border border-[#E4EAE6] p-6 sm:p-7 transition-colors"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex items-center justify-center w-8 h-8 rounded-2xl bg-[#133829] text-white text-xs font-bold tabular-nums">
                            {sec.code}
                          </span>
                          <div>
                            <h3 className="text-lg sm:text-xl font-bold text-[#111815]">
                              {sec.title}
                            </h3>
                            <p className="text-xs sm:text-sm font-medium text-[#133829]">
                              {sec.subtitle}
                            </p>
                          </div>
                        </div>

                        {sec.routeLink && (
                          <Link
                            href={sec.routeLink.href}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#EAF0EC] text-[#133829] hover:bg-[#133829] hover:text-white transition-colors print:hidden"
                          >
                            <span>{sec.routeLink.label}</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </div>

                      <p className="text-sm text-[#36453E] leading-relaxed mb-4">
                        {sec.summary}
                      </p>

                      {/* Special Team Grid inside Slide 11 (pitch-team) */}
                      {sec.id === 'pitch-team' ? (
                        <div className="mt-4">
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-bold uppercase tracking-wider text-[#133829]">
                              Team Name: {displayedTeamName}
                            </span>
                            {isAdminAuthenticated && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAdminTab('TEAM');
                                  setShowAdminDrawer(true);
                                }}
                                className="text-xs font-semibold text-[#133829] underline cursor-pointer print:hidden"
                              >
                                Edit Team Photos / Members
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {displayedTeamMembers.map((member) => (
                              <div
                                key={member.id}
                                className="bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] p-4 flex items-start gap-4"
                              >
                                {/* Uniform 1:1 Square Framed Avatar with Initials Fallback */}
                                <div className="w-20 h-20 rounded-2xl bg-[#133829] text-white aspect-square overflow-hidden shrink-0 flex items-center justify-center border border-[#E4EAE6]">
                                  {member.avatarUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={member.avatarUrl}
                                      alt={member.fullName}
                                      className="w-full h-full object-cover aspect-square"
                                    />
                                  ) : (
                                    <span className="text-xl font-bold tracking-tight">
                                      {getInitialsFromName(member.fullName)}
                                    </span>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-base font-bold text-[#111815]">
                                    {member.fullName}
                                  </div>
                                  <div className="text-xs font-semibold text-[#133829] mt-0.5">
                                    {member.role}
                                  </div>
                                  <a
                                    href={`mailto:${member.email}`}
                                    className="inline-flex items-center gap-1.5 text-xs text-[#53645C] hover:text-[#133829] mt-1.5 break-all"
                                  >
                                    <Mail className="w-3.5 h-3.5 shrink-0" />
                                    <span>{member.email}</span>
                                  </a>
                                  {member.bio && (
                                    <p className="text-xs text-[#53645C] mt-2 leading-relaxed">
                                      {member.bio}
                                    </p>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <ul className="space-y-2">
                          {sec.bullets.map((bullet, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2.5 text-sm text-[#111815] bg-[#F4F6F4] rounded-2xl px-4 py-2.5 border border-[#E4EAE6]"
                            >
                              <CheckCircle2 className="w-4 h-4 text-[#133829] shrink-0 mt-0.5" />
                              <span className="leading-relaxed">{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Tags */}
                      {sec.tags && sec.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-4 pt-3 border-t border-[#E4EAE6]">
                          {sec.tags.map((tag) => (
                            <span
                              key={tag}
                              className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#EAF0EC] text-[#133829]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}

              {/* =============================================================
                  PART B: ENGINEERING & TECHNICAL DOCUMENTATION (SECTIONS B - O)
              ============================================================= */}
              {techDocSections.length > 0 && (
                <div className="space-y-5 pt-4">
                  <div className="flex items-center justify-between px-1">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#133829]">
                        Part B · Engineering &amp; Architecture Reference
                      </span>
                      <h2 className="text-2xl font-bold tracking-tight text-[#111815]">
                        Technical Documentation (Sections B – O)
                      </h2>
                    </div>
                    <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#EAF0EC] text-[#133829] tabular-nums">
                      {techDocSections.length} Modules
                    </span>
                  </div>

                  {techDocSections.map((sec) => (
                    <article
                      key={sec.id}
                      id={sec.id}
                      className="scroll-mt-20 bg-white rounded-3xl border border-[#E4EAE6] p-6 sm:p-7"
                    >
                      <div className="flex items-center gap-2.5 mb-3">
                        <span className="inline-flex items-center justify-center w-8 h-8 rounded-2xl bg-[#EAF0EC] text-[#133829] text-sm font-bold">
                          {sec.code}
                        </span>
                        <div>
                          <h3 className="text-lg sm:text-xl font-bold text-[#111815]">
                            {sec.title}
                          </h3>
                          <p className="text-xs sm:text-sm font-medium text-[#53645C]">
                            {sec.subtitle}
                          </p>
                        </div>
                      </div>

                      <p className="text-sm text-[#36453E] leading-relaxed mb-4">
                        {sec.summary}
                      </p>

                      {/* Standard Bullets */}
                      <ul className="space-y-2 mb-4">
                        {sec.bullets.map((bullet, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2.5 text-sm text-[#111815] bg-[#F4F6F4] rounded-2xl px-4 py-2.5 border border-[#E4EAE6]"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-[#133829] shrink-0 mt-2" />
                            <span className="leading-relaxed">{bullet}</span>
                          </li>
                        ))}
                      </ul>

                      {/* =====================================================
                          SECTION C: INTERACTIVE FEATURE MATRIX TABLE
                      ===================================================== */}
                      {sec.id === 'doc-c-matrix' && (
                        <div className="mt-5 overflow-x-auto rounded-2xl border border-[#E4EAE6]">
                          <table className="w-full text-left border-collapse text-xs sm:text-sm">
                            <thead>
                              <tr className="bg-[#EAF0EC] text-[#133829] border-b border-[#E4EAE6]">
                                <th className="py-3 px-4 font-bold">Module</th>
                                <th className="py-3 px-3 font-bold">Route</th>
                                <th className="py-3 px-3 font-bold">Status</th>
                                <th className="py-3 px-4 font-bold">
                                  Core Capabilities
                                </th>
                                <th className="py-3 px-4 font-bold">
                                  Verification Layer
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E4EAE6] bg-white">
                              {displayedFeatureMatrix.map((row) => (
                                <tr key={row.module}>
                                  <td className="py-3 px-4 font-bold text-[#111815]">
                                    {row.module}
                                  </td>
                                  <td className="py-3 px-3 font-mono text-xs text-[#133829]">
                                    {row.route}
                                  </td>
                                  <td className="py-3 px-3">
                                    <span
                                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                        row.status === 'Live'
                                          ? 'bg-[#DFF5E8] text-[#157F4B]'
                                          : 'bg-[#EAF0EC] text-[#133829]'
                                      }`}
                                    >
                                      {row.status}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-[#36453E]">
                                    {row.capabilities}
                                  </td>
                                  <td className="py-3 px-4 text-xs font-medium text-[#53645C]">
                                    {row.verificationLayer}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {/* =====================================================
                          SECTION D: PURE SVG / HTML-CSS SYSTEM ARCHITECTURE DIAGRAM
                      ===================================================== */}
                      {sec.id === 'doc-d-architecture' && (
                        <div className="mt-5 bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] p-4 sm:p-6">
                          <div className="flex items-center justify-between mb-4">
                            <span className="text-xs font-bold uppercase tracking-wider text-[#133829]">
                              Interactive Layered System Architecture (SVG +
                              HTML)
                            </span>
                            <span className="text-[11px] font-medium text-[#53645C]">
                              Zero External Diagram Runtime
                            </span>
                          </div>

                          {/* Pure SVG High-Contrast Architecture Blueprint */}
                          <div className="w-full overflow-x-auto bg-white rounded-2xl border border-[#E4EAE6] p-4">
                            <svg
                              viewBox="0 0 920 340"
                              className="w-full h-auto min-w-[680px]"
                              role="img"
                              aria-label="NirnoyDx 4-Tier System Architecture Diagram"
                            >
                              <defs>
                                <marker
                                  id="arrow-forest"
                                  viewBox="0 0 10 10"
                                  refX="8"
                                  refY="5"
                                  markerWidth="6"
                                  markerHeight="6"
                                  orient="auto-start-reverse"
                                >
                                  <path
                                    d="M 0 1 L 10 5 L 0 9 z"
                                    fill="#133829"
                                  />
                                </marker>
                              </defs>

                              {/* Column 1: Client Layer */}
                              <rect
                                x="16"
                                y="20"
                                width="200"
                                height="300"
                                rx="16"
                                fill="#F4F6F4"
                                stroke="#CBD5D0"
                                strokeWidth="1.5"
                              />
                              <text
                                x="32"
                                y="48"
                                fill="#133829"
                                fontSize="12"
                                fontWeight="700"
                              >
                                1. CLIENT LAYER (PWA / ANDROID)
                              </text>
                              <rect
                                x="30"
                                y="64"
                                width="172"
                                height="56"
                                rx="10"
                                fill="#FFFFFF"
                                stroke="#E4EAE6"
                              />
                              <text
                                x="42"
                                y="86"
                                fill="#111815"
                                fontSize="11"
                                fontWeight="700"
                              >
                                5ms Canvas Quality Gate
                              </text>
                              <text
                                x="42"
                                y="104"
                                fill="#53645C"
                                fontSize="10"
                              >
                                Blur, Glare &amp; &lt;3.2MB WebP Guard
                              </text>

                              <rect
                                x="30"
                                y="134"
                                width="172"
                                height="56"
                                rx="10"
                                fill="#FFFFFF"
                                stroke="#E4EAE6"
                              />
                              <text
                                x="42"
                                y="156"
                                fill="#111815"
                                fontSize="11"
                                fontWeight="700"
                              >
                                Next.js 16 + React 19 UI
                              </text>
                              <text
                                x="42"
                                y="174"
                                fill="#53645C"
                                fontSize="10"
                              >
                                Verify · Check-Up · Radar · Docs
                              </text>

                              <rect
                                x="30"
                                y="204"
                                width="172"
                                height="56"
                                rx="10"
                                fill="#EAF0EC"
                                stroke="#CBD5D0"
                              />
                              <text
                                x="42"
                                y="226"
                                fill="#133829"
                                fontSize="11"
                                fontWeight="700"
                              >
                                Local IndexedDB Vault
                              </text>
                              <text
                                x="42"
                                y="244"
                                fill="#53645C"
                                fontSize="10"
                              >
                                Family Profiles &amp; 30+ Offline Drugs
                              </text>

                              {/* Column 2: Stateless API Gateway */}
                              <rect
                                x="248"
                                y="20"
                                width="200"
                                height="300"
                                rx="16"
                                fill="#F4F6F4"
                                stroke="#CBD5D0"
                                strokeWidth="1.5"
                              />
                              <text
                                x="264"
                                y="48"
                                fill="#133829"
                                fontSize="12"
                                fontWeight="700"
                              >
                                2. NEXT.JS API GATEWAY
                              </text>
                              <rect
                                x="262"
                                y="64"
                                width="172"
                                height="44"
                                rx="10"
                                fill="#FFFFFF"
                                stroke="#E4EAE6"
                              />
                              <text
                                x="274"
                                y="90"
                                fill="#111815"
                                fontSize="11"
                                fontWeight="600"
                              >
                                POST /api/verify
                              </text>

                              <rect
                                x="262"
                                y="118"
                                width="172"
                                height="44"
                                rx="10"
                                fill="#FFFFFF"
                                stroke="#E4EAE6"
                              />
                              <text
                                x="274"
                                y="144"
                                fill="#111815"
                                fontSize="11"
                                fontWeight="600"
                              >
                                POST /api/clinical-triage
                              </text>

                              <rect
                                x="262"
                                y="172"
                                width="172"
                                height="44"
                                rx="10"
                                fill="#FFFFFF"
                                stroke="#E4EAE6"
                              />
                              <text
                                x="274"
                                y="198"
                                fill="#111815"
                                fontSize="11"
                                fontWeight="600"
                              >
                                GET/POST /api/pharmacy-radar
                              </text>

                              <rect
                                x="262"
                                y="226"
                                width="172"
                                height="44"
                                rx="10"
                                fill="#FFFFFF"
                                stroke="#E4EAE6"
                              />
                              <text
                                x="274"
                                y="252"
                                fill="#111815"
                                fontSize="11"
                                fontWeight="600"
                              >
                                GET /api/medicines &amp; /docs
                              </text>

                              {/* Column 3: AI & Enrichment Layer */}
                              <rect
                                x="480"
                                y="20"
                                width="200"
                                height="300"
                                rx="16"
                                fill="#F4F6F4"
                                stroke="#CBD5D0"
                                strokeWidth="1.5"
                              />
                              <text
                                x="496"
                                y="48"
                                fill="#133829"
                                fontSize="12"
                                fontWeight="700"
                              >
                                3. MULTIMODAL AI ENGINE
                              </text>
                              <rect
                                x="494"
                                y="64"
                                width="172"
                                height="72"
                                rx="10"
                                fill="#133829"
                              />
                              <text
                                x="506"
                                y="88"
                                fill="#FFFFFF"
                                fontSize="11"
                                fontWeight="700"
                              >
                                Gemini 4 Hydrogen
                              </text>
                              <text
                                x="506"
                                y="106"
                                fill="#DFF5E8"
                                fontSize="10"
                              >
                                Clinical-Prior Vision OCR
                              </text>
                              <text
                                x="506"
                                y="122"
                                fill="#DFF5E8"
                                fontSize="10"
                              >
                                + Strict JSON responseSchema
                              </text>

                              <rect
                                x="494"
                                y="148"
                                width="172"
                                height="56"
                                rx="10"
                                fill="#FFFFFF"
                                stroke="#E4EAE6"
                              />
                              <text
                                x="506"
                                y="170"
                                fill="#111815"
                                fontSize="11"
                                fontWeight="700"
                              >
                                5-Tier Auto-Fallback
                              </text>
                              <text
                                x="506"
                                y="188"
                                fill="#53645C"
                                fontSize="10"
                              >
                                3.8-flash → 3.6 → 3.5-lite → 3.1
                              </text>

                              <rect
                                x="494"
                                y="216"
                                width="172"
                                height="56"
                                rx="10"
                                fill="#FFFFFF"
                                stroke="#E4EAE6"
                              />
                              <text
                                x="506"
                                y="238"
                                fill="#111815"
                                fontSize="11"
                                fontWeight="700"
                              >
                                Geo &amp; Chamber Enrichment
                              </text>
                              <text
                                x="506"
                                y="256"
                                fill="#53645C"
                                fontSize="10"
                              >
                                64-District Doctors + OSM Overpass
                              </text>

                              {/* Column 4: Deterministic Data Layer */}
                              <rect
                                x="712"
                                y="20"
                                width="192"
                                height="300"
                                rx="16"
                                fill="#EAF0EC"
                                stroke="#133829"
                                strokeWidth="1.5"
                              />
                              <text
                                x="728"
                                y="48"
                                fill="#133829"
                                fontSize="12"
                                fontWeight="700"
                              >
                                4. SUPABASE POSTGRESQL
                              </text>
                              <rect
                                x="726"
                                y="64"
                                width="164"
                                height="56"
                                rx="10"
                                fill="#FFFFFF"
                                stroke="#CBD5D0"
                              />
                              <text
                                x="738"
                                y="86"
                                fill="#111815"
                                fontSize="11"
                                fontWeight="700"
                              >
                                {liveMetrics.brandsCount.toLocaleString('en-US')}{' '}
                                Brands &amp; Generics
                              </text>
                              <text
                                x="738"
                                y="104"
                                fill="#53645C"
                                fontSize="10"
                              >
                                pg_trgm + Safety Rules JSONB
                              </text>

                              <rect
                                x="726"
                                y="134"
                                width="164"
                                height="56"
                                rx="10"
                                fill="#FFFFFF"
                                stroke="#CBD5D0"
                              />
                              <text
                                x="738"
                                y="156"
                                fill="#111815"
                                fontSize="11"
                                fontWeight="700"
                              >
                                Pharmacy Stock Radar
                              </text>
                              <text
                                x="738"
                                y="174"
                                fill="#53645C"
                                fontSize="10"
                              >
                                Realtime + Anti-Spam TTL RPC
                              </text>

                              <rect
                                x="726"
                                y="204"
                                width="164"
                                height="56"
                                rx="10"
                                fill="#FFFFFF"
                                stroke="#CBD5D0"
                              />
                              <text
                                x="738"
                                y="226"
                                fill="#111815"
                                fontSize="11"
                                fontWeight="700"
                              >
                                Self-Healing &amp; Docs Portal
                              </text>
                              <text
                                x="738"
                                y="244"
                                fill="#53645C"
                                fontSize="10"
                              >
                                discovered_brands · docs_portal
                              </text>

                              {/* Connecting Arrows */}
                              <line
                                x1="216"
                                y1="162"
                                x2="246"
                                y2="162"
                                stroke="#133829"
                                strokeWidth="2"
                                markerEnd="url(#arrow-forest)"
                              />
                              <line
                                x1="448"
                                y1="120"
                                x2="478"
                                y2="120"
                                stroke="#133829"
                                strokeWidth="2"
                                markerEnd="url(#arrow-forest)"
                              />
                              <line
                                x1="680"
                                y1="162"
                                x2="710"
                                y2="162"
                                stroke="#133829"
                                strokeWidth="2"
                                markerEnd="url(#arrow-forest)"
                              />
                            </svg>
                          </div>
                        </div>
                      )}

                      {/* =====================================================
                          SECTION E: PURE SVG / HTML-CSS 5-STAGE DATA FLOW DIAGRAM
                      ===================================================== */}
                      {sec.id === 'doc-e-dataflow' && (
                        <div className="mt-5 bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] p-4 sm:p-5">
                          <div className="text-xs font-bold uppercase tracking-wider text-[#133829] mb-3">
                            5-Gate Deterministic Verification &amp; Triage
                            Pipeline
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                            {[
                              {
                                step: '01',
                                title: 'Client Gate (5ms)',
                                desc: 'Laplacian sharpness ≥75, glare check & 1024px WebP (<3.2 MB)',
                              },
                              {
                                step: '02',
                                title: 'Clinical-Prior Vision',
                                desc: 'Gemini 4 Hydrogen decodes C/C, Dx & Ix before reading cursive Rx',
                              },
                              {
                                step: '03',
                                title: 'pg_trgm & Foil Loop',
                                desc: `Matches ${liveMetrics.brandsCount.toLocaleString('en-US')} brands or triggers Self-Healing Foil Generic lookup`,
                              },
                              {
                                step: '04',
                                title: 'Safety & Lab Audit',
                                desc: 'Cross-checks renal, hepatic, asthma & allergy rules vs. patient profile',
                              },
                              {
                                step: '05',
                                title: 'Verdict & Stock Ping',
                                desc: 'Renders Safe/Caution/Danger UI, MBBS Case Sheet & 1–5km Stock Radar',
                              },
                            ].map((node) => (
                              <div
                                key={node.step}
                                className="bg-white rounded-2xl border border-[#E4EAE6] p-3.5 relative"
                              >
                                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#133829] text-white tabular-nums mb-2">
                                  Stage {node.step}
                                </span>
                                <div className="text-xs font-bold text-[#111815]">
                                  {node.title}
                                </div>
                                <p className="text-[11px] text-[#53645C] mt-1 leading-relaxed">
                                  {node.desc}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* =====================================================
                          SECTION G: STRUCTURED API DOCUMENTATION REFERENCE
                      ===================================================== */}
                      {sec.id === 'doc-g-api' && (
                        <div className="mt-5 space-y-3">
                          {displayedApiEndpoints.map((ep) => (
                            <div
                              key={`${ep.method}-${ep.path}`}
                              className="bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                      ep.method === 'POST'
                                        ? 'bg-[#133829] text-white'
                                        : 'bg-[#DFF5E8] text-[#157F4B]'
                                    }`}
                                  >
                                    {ep.method}
                                  </span>
                                  <code className="text-sm font-bold text-[#111815]">
                                    {ep.path}
                                  </code>
                                </div>
                                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white text-[#53645C] border border-[#E4EAE6]">
                                  Auth: {ep.auth}
                                </span>
                              </div>
                              <p className="text-xs sm:text-sm text-[#36453E] mb-2.5">
                                {ep.summary}
                              </p>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                                <div className="bg-white rounded-xl p-2.5 border border-[#E4EAE6]">
                                  <span className="font-bold text-[#133829] block mb-0.5">
                                    Request Payload / Params:
                                  </span>
                                  <code className="text-[11px] text-[#53645C] break-all">
                                    {ep.requestParams}
                                  </code>
                                </div>
                                <div className="bg-white rounded-xl p-2.5 border border-[#E4EAE6]">
                                  <span className="font-bold text-[#133829] block mb-0.5">
                                    Response Schema:
                                  </span>
                                  <code className="text-[11px] text-[#53645C] break-all">
                                    {ep.responseShape}
                                  </code>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* =====================================================
                          SECTION N: TEAM & ENGINEERING CONTRIBUTORS
                      ===================================================== */}
                      {sec.id === 'doc-n-contributors' && (
                        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                          {displayedTeamMembers.map((member) => (
                            <div
                              key={`contrib-${member.id}`}
                              className="bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] p-4 flex items-center gap-4"
                            >
                              <div className="w-16 h-16 rounded-2xl bg-[#133829] text-white aspect-square overflow-hidden shrink-0 flex items-center justify-center">
                                {member.avatarUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={member.avatarUrl}
                                    alt={member.fullName}
                                    className="w-full h-full object-cover aspect-square"
                                  />
                                ) : (
                                  <span className="text-lg font-bold">
                                    {getInitialsFromName(member.fullName)}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-[#111815]">
                                  {member.fullName}
                                </div>
                                <div className="text-xs font-semibold text-[#133829]">
                                  {member.role}
                                </div>
                                <a
                                  href={`mailto:${member.email}`}
                                  className="text-xs text-[#53645C] hover:text-[#133829] block mt-0.5 truncate"
                                >
                                  {member.email}
                                </a>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* =====================================================
                          SECTION O: CHANGELOG TIMELINE
                      ===================================================== */}
                      {sec.id === 'doc-o-changelog' && (
                        <div className="mt-5 space-y-3">
                          {displayedChangelog.map((entry) => (
                            <div
                              key={entry.version}
                              className="bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                <div className="flex items-center gap-2">
                                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#133829] text-white tabular-nums">
                                    {entry.version}
                                  </span>
                                  <span className="text-sm font-bold text-[#111815]">
                                    {entry.title}
                                  </span>
                                </div>
                                <span className="text-xs font-medium text-[#53645C] tabular-nums">
                                  {entry.releaseDate}
                                </span>
                              </div>
                              <ul className="space-y-1 mt-2">
                                {entry.highlights.map((h, i) => (
                                  <li
                                    key={i}
                                    className="text-xs text-[#36453E] flex items-start gap-2"
                                  >
                                    <span className="text-[#133829] font-bold">
                                      •
                                    </span>
                                    <span>{h}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}

              {/* Part C · PersonalMD (Challenge 1.3) Evidence & Traceability Sections */}
              <PersonalMdEvidenceSections
                benchmarkResults={benchmarkResults}
                liveMetrics={liveMetrics}
              />
            </div>
          </div>

          {/* Standalone Portal Footer */}
          <footer className="mt-12 pt-6 border-t border-[#E4EAE6] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#53645C]">
            <div>
              <span className="font-bold text-[#111815]">NirnoyDx</span> · Built
              by <span className="font-semibold text-[#133829]">{displayedTeamName}</span>{' '}
              (Md. Azmayeen Fayekh &amp; Ashiqur Rahman)
            </div>
            <div className="flex items-center gap-4 print:hidden">
              <Link href="/" className="hover:text-[#133829] font-medium">
                Verifier
              </Link>
              <Link href="/triage" className="hover:text-[#133829] font-medium">
                Check-Up
              </Link>
              <Link
                href="/medicines"
                className="hover:text-[#133829] font-medium"
              >
                Medicines &amp; Radar
              </Link>
              <Link
                href="/profiles"
                className="hover:text-[#133829] font-medium"
              >
                Profiles
              </Link>
            </div>
          </footer>
        </main>
      )}

      {/* =====================================================================
          ADMIN PIN UNLOCK MODAL
      ===================================================================== */}
      {showPinModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-3xl border border-[#E4EAE6] max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#EAF0EC] text-[#133829] flex items-center justify-center">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#111815]">
                    Admin Portal Unlock
                  </h3>
                  <p className="text-xs text-[#53645C]">
                    Enter the NirnoyDx portal Admin PIN to manage schedule &amp;
                    content
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPinModal(false);
                  setAdminStatusMsg(null);
                }}
                className="p-1.5 rounded-full text-[#53645C] hover:bg-[#F4F6F4]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleVerifyAdminPin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#111815] mb-1.5">
                  Admin PIN
                </label>
                <input
                  type="password"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Enter Admin PIN"
                  autoFocus
                  className="w-full bg-[#F4F6F4] text-sm text-[#111815] rounded-2xl px-4 py-2.5 border border-[#E4EAE6] focus:border-[#133829] focus:bg-white focus:outline-none tabular-nums"
                />
              </div>

              {adminStatusMsg && (
                <div
                  className={`p-3 rounded-2xl text-xs font-medium flex items-center gap-2 ${
                    adminStatusMsg.type === 'error'
                      ? 'bg-[#FDE2E2] text-[#C53030]'
                      : 'bg-[#DFF5E8] text-[#157F4B]'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{adminStatusMsg.text}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPinModal(false)}
                  className="px-4 py-2 rounded-2xl text-xs font-semibold bg-[#F4F6F4] text-[#53645C] hover:text-[#111815]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adminBusy || !pinInput.trim()}
                  className="px-5 py-2 rounded-2xl text-xs font-semibold bg-[#133829] text-white hover:bg-[#0D281D] disabled:bg-[#DCE2DF] disabled:text-[#53645C] cursor-pointer"
                >
                  {adminBusy ? 'Verifying...' : 'Unlock Controls'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          ADMIN CONTROL PANEL DRAWER / MODAL
      ===================================================================== */}
      {showAdminDrawer && isAdminAuthenticated && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end print:hidden">
          <div className="bg-white w-full max-w-2xl h-full overflow-y-auto border-l border-[#E4EAE6] p-6 flex flex-col">
            {/* Drawer Header */}
            <div className="flex items-center justify-between pb-4 border-b border-[#E4EAE6]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#133829] text-white flex items-center justify-center">
                  <Unlock className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#111815]">
                    /docs Admin Control Panel
                  </h2>
                  <p className="text-xs text-[#53645C]">
                    Backed by Supabase <code className="font-mono">public.docs_portal</code>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminDrawer(false)}
                className="p-2 rounded-full text-[#53645C] hover:bg-[#F4F6F4]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Admin Tabs */}
            <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] my-4">
              {(
                [
                  { id: 'ACCESS', label: 'Visibility & Schedule' },
                  { id: 'CONTENT', label: 'Edit Sections' },
                  { id: 'TEAM', label: 'Team (Huslers)' },
                  { id: 'VERSIONS', label: `History (${portal.versions?.length || 0})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setAdminTab(tab.id);
                    setAdminStatusMsg(null);
                  }}
                  className={`py-2 px-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    adminTab === tab.id
                      ? 'bg-[#133829] text-white'
                      : 'text-[#53645C] hover:text-[#111815]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {adminStatusMsg && (
              <div
                className={`mb-4 p-3 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
                  adminStatusMsg.type === 'error'
                    ? 'bg-[#FDE2E2] text-[#C53030]'
                    : 'bg-[#DFF5E8] text-[#157F4B]'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{adminStatusMsg.text}</span>
              </div>
            )}

            {/* TAB 1: VISIBILITY & SCHEDULING */}
            {adminTab === 'ACCESS' && (
              <div className="space-y-5 flex-1">
                {/* Master Visibility Toggle */}
                <div className="bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-[#111815]">
                      Master Portal Visibility (is_enabled)
                    </div>
                    <p className="text-xs text-[#53645C] mt-0.5">
                      Turn OFF to immediately lock /docs for all public visitors.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={adminBusy}
                    onClick={() =>
                      executeAdminAction(
                        {
                          action: 'UPDATE_ACCESS',
                          is_enabled: !portal.is_enabled,
                        },
                        `Portal visibility turned ${!portal.is_enabled ? 'ON' : 'OFF'}.`
                      )
                    }
                    className={`px-4 py-2 rounded-2xl text-xs font-bold transition-colors cursor-pointer ${
                      portal.is_enabled
                        ? 'bg-[#157F4B] text-white'
                        : 'bg-[#C53030] text-white'
                    }`}
                  >
                    {portal.is_enabled ? 'ENABLED (ON)' : 'DISABLED (OFF)'}
                  </button>
                </div>

                {/* Instant Live Override Toggle */}
                <div className="bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-[#111815]">
                      Instant Live Override (bypass_schedule)
                    </div>
                    <p className="text-xs text-[#53645C] mt-0.5">
                      When ON, /docs is publicly viewable immediately even
                      outside the scheduled window.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={adminBusy}
                    onClick={() =>
                      executeAdminAction(
                        {
                          action: 'UPDATE_ACCESS',
                          bypass_schedule: !portal.bypass_schedule,
                        },
                        `Instant Live Override turned ${!portal.bypass_schedule ? 'ON' : 'OFF (Schedule Enforced)'}.`
                      )
                    }
                    className={`px-4 py-2 rounded-2xl text-xs font-bold transition-colors cursor-pointer ${
                      portal.bypass_schedule
                        ? 'bg-[#133829] text-white'
                        : 'bg-white text-[#53645C] border border-[#E4EAE6]'
                    }`}
                  >
                    {portal.bypass_schedule
                      ? 'OVERRIDE ACTIVE'
                      : 'SCHEDULE ENFORCED'}
                  </button>
                </div>

                {/* Quick Duration Presets */}
                <div className="bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] p-4">
                  <div className="text-sm font-bold text-[#111815] mb-1">
                    Quick Schedule Duration Presets
                  </div>
                  <p className="text-xs text-[#53645C] mb-3">
                    Set the active opening window starting from now or restore
                    the default June 10 → June 14 showcase schedule:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: '24h', label: '24 Hours' },
                        { id: '3d', label: '3 Days' },
                        { id: '5d', label: '5 Days' },
                        { id: '7d', label: '7 Days' },
                        {
                          id: 'default_june',
                          label: 'Default (June 10 → June 14)',
                        },
                      ] as const
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={adminBusy}
                        onClick={() =>
                          executeAdminAction(
                            {
                              action: 'UPDATE_ACCESS',
                              durationPreset: preset.id,
                            },
                            `Applied ${preset.label} schedule window.`
                          )
                        }
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-[#133829] border border-[#E4EAE6] hover:bg-[#EAF0EC] cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Start & End Date + Time */}
                <div className="bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] p-4 space-y-3">
                  <div className="text-sm font-bold text-[#111815]">
                    Custom Schedule Window (Start &amp; End Date + Time)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#53645C] mb-1">
                        Start Date + Time
                      </label>
                      <input
                        type="datetime-local"
                        value={scheduleStartInput}
                        onChange={(e) => setScheduleStartInput(e.target.value)}
                        className="w-full bg-white text-xs text-[#111815] rounded-xl px-3 py-2 border border-[#E4EAE6] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#53645C] mb-1">
                        End Date + Time
                      </label>
                      <input
                        type="datetime-local"
                        value={scheduleEndInput}
                        onChange={(e) => setScheduleEndInput(e.target.value)}
                        className="w-full bg-white text-xs text-[#111815] rounded-xl px-3 py-2 border border-[#E4EAE6] tabular-nums"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={adminBusy}
                    onClick={() =>
                      executeAdminAction(
                        {
                          action: 'UPDATE_ACCESS',
                          schedule_start: scheduleStartInput,
                          schedule_end: scheduleEndInput,
                        },
                        'Updated custom schedule window.'
                      )
                    }
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#133829] text-white hover:bg-[#0D281D] cursor-pointer"
                  >
                    Save Schedule Window
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: INLINE SECTION EDITOR & REORDERING */}
            {adminTab === 'CONTENT' && (
              <div className="space-y-4 flex-1">
                <div className="bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#133829]">
                      Reorder or Edit Sections ({editableSections.length})
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={adminBusy}
                        onClick={() =>
                          executeAdminAction(
                            {
                              action: 'SAVE_DRAFT',
                              sections: editableSections,
                            },
                            'Saved draft sections.'
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-[#133829] border border-[#E4EAE6] hover:bg-[#EAF0EC] cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Draft</span>
                      </button>
                      <button
                        type="button"
                        disabled={adminBusy}
                        onClick={() =>
                          executeAdminAction(
                            {
                              action: 'PUBLISH_CONTENT',
                              sections: editableSections,
                              team_members: editableTeamMembers,
                              versionLabel:
                                versionLabelInput.trim() ||
                                `Published ${new Date().toLocaleDateString()}`,
                            },
                            'Published live content and saved version snapshot.'
                          )
                        }
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#133829] text-white hover:bg-[#0D281D] cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Publish Live</span>
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={versionLabelInput}
                    onChange={(e) => setVersionLabelInput(e.target.value)}
                    placeholder="Optional version snapshot label (e.g., 'Updated YC Traction Numbers')"
                    className="w-full bg-white text-xs text-[#111815] rounded-xl px-3 py-2 border border-[#E4EAE6]"
                  />
                </div>

                <div className="space-y-2.5">
                  {editableSections.map((sec, idx) => {
                    const isEditing = editingSectionId === sec.id;
                    return (
                      <div
                        key={sec.id}
                        className="bg-white rounded-2xl border border-[#E4EAE6] p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="px-2 py-0.5 rounded-lg bg-[#EAF0EC] text-[#133829] text-xs font-bold tabular-nums">
                              {sec.code}
                            </span>
                            <span className="text-xs font-bold text-[#111815] truncate">
                              {sec.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveSection(idx, 'UP')}
                              disabled={idx === 0}
                              className="p-1 rounded-lg bg-[#F4F6F4] text-[#53645C] hover:text-[#111815] disabled:opacity-40"
                              title="Move Section Up"
                            >
                              <ChevronUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveSection(idx, 'DOWN')}
                              disabled={idx === editableSections.length - 1}
                              className="p-1 rounded-lg bg-[#F4F6F4] text-[#53645C] hover:text-[#111815] disabled:opacity-40"
                              title="Move Section Down"
                            >
                              <ChevronDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingSectionId(isEditing ? null : sec.id)
                              }
                              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#EAF0EC] text-[#133829] ml-1 cursor-pointer"
                            >
                              {isEditing ? 'Done' : 'Edit'}
                            </button>
                          </div>
                        </div>

                        {isEditing && (
                          <div className="mt-3 pt-3 border-t border-[#E4EAE6] space-y-2.5">
                            <div>
                              <label className="block text-[11px] font-semibold text-[#53645C] mb-1">
                                Title
                              </label>
                              <input
                                type="text"
                                value={sec.title}
                                onChange={(e) =>
                                  updateSectionField(
                                    sec.id,
                                    'title',
                                    e.target.value
                                  )
                                }
                                className="w-full bg-[#F4F6F4] text-xs text-[#111815] rounded-xl px-3 py-2 border border-[#E4EAE6]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-[#53645C] mb-1">
                                Subtitle
                              </label>
                              <input
                                type="text"
                                value={sec.subtitle}
                                onChange={(e) =>
                                  updateSectionField(
                                    sec.id,
                                    'subtitle',
                                    e.target.value
                                  )
                                }
                                className="w-full bg-[#F4F6F4] text-xs text-[#111815] rounded-xl px-3 py-2 border border-[#E4EAE6]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-[#53645C] mb-1">
                                Summary Paragraph
                              </label>
                              <textarea
                                rows={2}
                                value={sec.summary}
                                onChange={(e) =>
                                  updateSectionField(
                                    sec.id,
                                    'summary',
                                    e.target.value
                                  )
                                }
                                className="w-full bg-[#F4F6F4] text-xs text-[#111815] rounded-xl px-3 py-2 border border-[#E4EAE6]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-[#53645C] mb-1">
                                Key Bullet Points (1 per line)
                              </label>
                              <textarea
                                rows={4}
                                value={sec.bullets.join('\n')}
                                onChange={(e) =>
                                  updateSectionField(
                                    sec.id,
                                    'bullets',
                                    e.target.value
                                      .split('\n')
                                      .map((b) => b.trim())
                                      .filter(Boolean)
                                  )
                                }
                                className="w-full bg-[#F4F6F4] text-xs text-[#111815] rounded-xl px-3 py-2 border border-[#E4EAE6]"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: MANAGE TEAM MEMBERS (THE HUSLERS) */}
            {adminTab === 'TEAM' && (
              <div className="space-y-4 flex-1">
                <div className="bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] p-4 space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-[#111815] mb-1">
                      Team Name
                    </label>
                    <input
                      type="text"
                      value={editableTeamName}
                      onChange={(e) => setEditableTeamName(e.target.value)}
                      className="w-full bg-white text-xs font-semibold text-[#111815] rounded-xl px-3 py-2 border border-[#E4EAE6]"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setEditableTeamMembers((prev) => [
                          ...prev,
                          {
                            id: `member-${Date.now()}`,
                            fullName: 'New Team Member',
                            role: 'Builder & Engineer',
                            email: 'team@nirnoydx.app',
                            avatarUrl: '',
                            bio: '',
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-[#133829] border border-[#E4EAE6] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Member</span>
                    </button>

                    <button
                      type="button"
                      disabled={adminBusy}
                      onClick={() =>
                        executeAdminAction(
                          {
                            action: 'UPDATE_TEAM',
                            team_name: editableTeamName,
                            team_members: editableTeamMembers,
                          },
                          'Saved team showcase details.'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-[#133829] text-white cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Team Changes</span>
                    </button>
                  </div>
                </div>

                {editableTeamMembers.map((member) => (
                  <div
                    key={member.id}
                    className="bg-white rounded-2xl border border-[#E4EAE6] p-4 space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-16 h-16 rounded-2xl bg-[#133829] text-white aspect-square overflow-hidden shrink-0 flex items-center justify-center">
                        {member.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={member.avatarUrl}
                            alt={member.fullName}
                            className="w-full h-full object-cover aspect-square"
                          />
                        ) : (
                          <span className="text-base font-bold">
                            {getInitialsFromName(member.fullName)}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <input
                          type="text"
                          value={member.fullName}
                          onChange={(e) =>
                            setEditableTeamMembers((prev) =>
                              prev.map((m) =>
                                m.id === member.id
                                  ? { ...m, fullName: e.target.value }
                                  : m
                              )
                            )
                          }
                          placeholder="Full Name"
                          className="w-full bg-[#F4F6F4] text-xs font-bold text-[#111815] rounded-xl px-3 py-1.5 border border-[#E4EAE6]"
                        />
                        <input
                          type="text"
                          value={member.role}
                          onChange={(e) =>
                            setEditableTeamMembers((prev) =>
                              prev.map((m) =>
                                m.id === member.id
                                  ? { ...m, role: e.target.value }
                                  : m
                              )
                            )
                          }
                          placeholder="Role"
                          className="w-full bg-[#F4F6F4] text-xs text-[#133829] rounded-xl px-3 py-1.5 border border-[#E4EAE6]"
                        />
                      </div>
                      {editableTeamMembers.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditableTeamMembers((prev) =>
                              prev.filter((m) => m.id !== member.id)
                            )
                          }
                          className="p-2 rounded-xl text-[#C53030] hover:bg-[#FDE2E2]"
                          title="Remove Member"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#53645C] mb-1">
                          Email
                        </label>
                        <input
                          type="email"
                          value={member.email}
                          onChange={(e) =>
                            setEditableTeamMembers((prev) =>
                              prev.map((m) =>
                                m.id === member.id
                                  ? { ...m, email: e.target.value }
                                  : m
                              )
                            )
                          }
                          className="w-full bg-[#F4F6F4] text-xs text-[#111815] rounded-xl px-3 py-1.5 border border-[#E4EAE6]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#53645C] mb-1">
                          Photo URL or Upload (1:1 Auto-Crop)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={member.avatarUrl || ''}
                            onChange={(e) =>
                              setEditableTeamMembers((prev) =>
                                prev.map((m) =>
                                  m.id === member.id
                                    ? { ...m, avatarUrl: e.target.value }
                                    : m
                                )
                              )
                            }
                            placeholder="https://... or upload"
                            className="w-full bg-[#F4F6F4] text-xs text-[#111815] rounded-xl px-2.5 py-1.5 border border-[#E4EAE6]"
                          />
                          <label className="px-2.5 py-1.5 rounded-xl bg-[#EAF0EC] text-[#133829] text-xs font-semibold cursor-pointer shrink-0">
                            Upload
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleMemberAvatarUpload(
                                  member.id,
                                  e.target.files?.[0]
                                )
                              }
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* TAB 4: VERSION HISTORY SNAPSHOTS */}
            {adminTab === 'VERSIONS' && (
              <div className="space-y-3 flex-1">
                <p className="text-xs text-[#53645C]">
                  Every time you publish content, a snapshot is stored in{' '}
                  <code className="font-mono">public.docs_portal.versions</code>.
                  Restore any snapshot with one click:
                </p>
                {(!portal.versions || portal.versions.length === 0) && (
                  <div className="bg-[#F4F6F4] rounded-2xl p-6 text-center text-xs text-[#53645C]">
                    No version snapshots recorded yet. Publish content in the
                    Edit Sections tab to create a snapshot.
                  </div>
                )}
                {(portal.versions || []).map((ver) => (
                  <div
                    key={ver.id}
                    className="bg-[#F4F6F4] rounded-2xl border border-[#E4EAE6] p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-bold text-[#111815]">
                        {ver.label}
                      </div>
                      <div className="text-[11px] text-[#53645C] mt-0.5 tabular-nums">
                        {new Date(ver.createdAt).toLocaleString()} ·{' '}
                        {ver.sectionCount} sections · {ver.author}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={adminBusy}
                      onClick={() =>
                        executeAdminAction(
                          {
                            action: 'RESTORE_VERSION',
                            versionId: ver.id,
                          },
                          `Restored snapshot: ${ver.label}`
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-[#133829] border border-[#E4EAE6] hover:bg-[#EAF0EC] cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
