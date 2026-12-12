'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Database,
  Download,
  Eye,
  EyeOff,
  FileJson,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import {
  BANGLADESH_DIVISIONS,
  buildExecutiveBriefPayload,
  buildSimulatedInsightsSnapshot,
  generateInsightsCsv,
  type ActiveHealthNoticeRow,
  type DivisionFilter,
  type ExecutiveBriefResult,
  type InsightsSnapshot,
} from '@/lib/insights-data';
import {
  ActiveHealthNoticesPanel,
  ConditionTimingAndTrafficPanel,
  ExecutiveBriefCard,
  KpiStrip,
  SpecialistTravelGapPanel,
  StockoutHeatmapPanel,
  SubstitutionRadarPanel,
  SyndromicPulsePanel,
} from '@/components/insights/insights-panels';
import { InfoTooltip } from '@/components/insights/info-tooltip';

type DataMode = 'LIVE' | 'SIMULATED';

function InsightsBrandMark() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative flex h-8 w-8 items-center justify-center rounded-full border-[2.5px] border-[#133829]">
        <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#133829] ring-2 ring-[#F4F6F4]" />
      </div>
      <div className="leading-none">
        <div className="text-lg tracking-tight text-[#111815]">
          <span className="font-bold">Nirnoy</span>
          <span className="font-normal text-[#133829]">Dx</span>
          <span className="ml-2 rounded-md bg-[#EAF0EC] px-2 py-0.5 text-[11px] font-semibold text-[#133829]">
            Insights
          </span>
        </div>
      </div>
    </div>
  );
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function InsightsPortalPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [dataMode, setDataMode] = useState<DataMode>('LIVE');
  const [division, setDivision] = useState<DivisionFilter>('ALL');
  const [demoThreshold, setDemoThreshold] = useState(false);

  const [liveSnapshot, setLiveSnapshot] = useState<InsightsSnapshot | null>(
    null
  );
  const [liveConnected, setLiveConnected] = useState(true);
  const [rpcWarning, setRpcWarning] = useState<string | null>(null);
  const [loadedLiveKey, setLoadedLiveKey] = useState<string>('');
  const [refreshingViews, setRefreshingViews] = useState(false);
  const [disablingNoticeId, setDisablingNoticeId] = useState<string | null>(
    null
  );
  const [disabledSimNoticeIds, setDisabledSimNoticeIds] = useState<string[]>(
    []
  );

  const [briefState, setBriefState] = useState<{
    key: string;
    result: ExecutiveBriefResult | null;
    error: string | null;
  }>({ key: '', result: null, error: null });
  const [briefLoading, setBriefLoading] = useState(false);

  const filterKey = `${dataMode}:${division}:${demoThreshold ? '1' : '0'}`;
  const liveQueryKey = `${division}:${demoThreshold ? '1' : '0'}`;
  const loadingSnapshot =
    authenticated && dataMode === 'LIVE' && loadedLiveKey !== liveQueryKey;

  const brief = briefState.key === filterKey ? briefState.result : null;
  const briefError = briefState.key === filterKey ? briefState.error : null;

  const simulatedSnapshot = useMemo(() => {
    const base = buildSimulatedInsightsSnapshot(division);
    if (disabledSimNoticeIds.length === 0) return base;
    return {
      ...base,
      activeHealthNotices: base.activeHealthNotices.map((notice) =>
        disabledSimNoticeIds.includes(notice.id)
          ? {
              ...notice,
              status: 'ADMIN_DISABLED' as const,
              isAdminOverride: true,
              reasoning: 'Disabled manually by portal admin.',
            }
          : notice
      ),
    };
  }, [division, disabledSimNoticeIds]);

  const activeSnapshot: InsightsSnapshot | null =
    dataMode === 'SIMULATED' ? simulatedSnapshot : liveSnapshot;

  useEffect(() => {
    let cancelled = false;
    fetch('/api/insights/auth', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = (await res.json()) as {
            authenticated?: boolean;
            setupRequired?: boolean;
          };
          if (cancelled) return;
          setAuthenticated(Boolean(data.authenticated));
          setSetupRequired(Boolean(data.setupRequired));
        } else {
          setAuthenticated(false);
        }
      })
      .catch(() => {
        if (!cancelled) setAuthenticated(false);
      })
      .finally(() => {
        if (!cancelled) setAuthChecked(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!authenticated || dataMode !== 'LIVE') return;
    let cancelled = false;
    const params = new URLSearchParams({
      division,
      demoThreshold: demoThreshold ? 'true' : 'false',
    });

    fetch(`/api/insights?${params.toString()}`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          setAuthenticated(false);
          setLiveSnapshot(null);
          return;
        }
        const data = (await res.json()) as {
          snapshot?: InsightsSnapshot;
          liveConnected?: boolean;
          rpcWarning?: string;
        };
        if (cancelled) return;
        if (data.snapshot) {
          setLiveSnapshot(data.snapshot);
        }
        setLiveConnected(Boolean(data.liveConnected));
        setRpcWarning(data.rpcWarning || null);
      })
      .catch(() => {
        if (cancelled) return;
        setLiveConnected(false);
        setRpcWarning('Unable to fetch live analytics snapshot.');
      })
      .finally(() => {
        if (!cancelled) {
          setLoadedLiveKey(liveQueryKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authenticated, dataMode, division, demoThreshold, liveQueryKey]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphrase.trim() || authSubmitting) return;
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/insights/auth', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          passphrase,
          setup: setupRequired,
        }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        setupRequired?: boolean;
        error?: string;
      };

      if (!res.ok || !data.authenticated) {
        if (data.setupRequired) {
          setSetupRequired(true);
        }
        setAuthError(data.error || 'Access denied.');
        return;
      }

      setPassphrase('');
      setShowPassphrase(false);
      setSetupRequired(false);
      setAuthenticated(true);
    } catch {
      setAuthError('Unable to verify access pass. Try again.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await fetch('/api/insights/auth', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
    } finally {
      setAuthenticated(false);
      setLiveSnapshot(null);
      setLoadedLiveKey('');
      setBriefState({ key: '', result: null, error: null });
      setPassphrase('');
      setShowPassphrase(false);
      setAuthError(null);
    }
  };

  const handleRefreshViews = async () => {
    if (refreshingViews || dataMode !== 'LIVE') return;
    setRefreshingViews(true);
    setRpcWarning(null);
    try {
      const res = await fetch('/api/insights', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          action: 'REFRESH',
          division,
          demoThreshold,
        }),
      });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      const data = (await res.json()) as {
        snapshot?: InsightsSnapshot;
        liveConnected?: boolean;
        rpcWarning?: string;
      };
      if (data.snapshot) {
        setLiveSnapshot(data.snapshot);
      }
      setLiveConnected(Boolean(data.liveConnected));
      setRpcWarning(data.rpcWarning || null);
    } catch {
      setRpcWarning('Unable to refresh live summaries.');
    } finally {
      setRefreshingViews(false);
    }
  };

  const handleDisableNotice = async (notice: ActiveHealthNoticeRow) => {
    if (disablingNoticeId) return;

    if (dataMode === 'SIMULATED') {
      setDisabledSimNoticeIds((prev) =>
        prev.includes(notice.id) ? prev : [...prev, notice.id]
      );
      return;
    }

    setDisablingNoticeId(notice.id);
    setRpcWarning(null);
    try {
      const res = await fetch('/api/insights', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          action: 'DISABLE_NOTICE',
          division: notice.division,
          symptomCategory: notice.symptomCategory,
          filterDivision: division,
          demoThreshold,
        }),
      });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      const data = (await res.json()) as {
        snapshot?: InsightsSnapshot;
        error?: string;
      };
      if (!res.ok) {
        setRpcWarning(data.error || 'Unable to disable notice right now.');
        return;
      }
      if (data.snapshot) {
        setLiveSnapshot(data.snapshot);
      }
    } catch {
      setRpcWarning('Unable to disable notice right now.');
    } finally {
      setDisablingNoticeId(null);
    }
  };

  const handleGenerateBrief = async () => {
    if (!activeSnapshot || briefLoading) return;
    const requestKey = filterKey;
    setBriefLoading(true);
    setBriefState({ key: requestKey, result: null, error: null });
    try {
      const compactSnapshot = buildExecutiveBriefPayload(activeSnapshot);
      const res = await fetch('/api/insights', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          action: 'EXECUTIVE_BRIEF',
          compactSnapshot,
        }),
      });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setBriefState({
          key: requestKey,
          result: null,
          error: errData.error || 'Unable to generate summary.',
        });
        return;
      }
      const data = (await res.json()) as ExecutiveBriefResult;
      setBriefState({ key: requestKey, result: data, error: null });
    } catch {
      setBriefState({
        key: requestKey,
        result: null,
        error: 'Unable to generate summary.',
      });
    } finally {
      setBriefLoading(false);
    }
  };

  const handleDownloadCsv = () => {
    if (!activeSnapshot) return;
    const csv = generateInsightsCsv(activeSnapshot);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      `nirnoydx-insights-${activeSnapshot.meta.mode.toLowerCase()}-${division.toLowerCase()}-${stamp}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  const handleDownloadJson = () => {
    if (!activeSnapshot) return;
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      `nirnoydx-insights-${activeSnapshot.meta.mode.toLowerCase()}-${division.toLowerCase()}-${stamp}.json`,
      JSON.stringify(activeSnapshot, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const formattedRefreshTime = activeSnapshot?.meta.lastRefreshedAt
    ? new Date(activeSnapshot.meta.lastRefreshedAt).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-[#F4F6F4] text-[#111815]">
      <style>{`nav[aria-label="Primary Navigation"] { display: none !important; }`}</style>

      {!authChecked ? (
        <main className="flex min-h-screen items-center justify-center p-6">
          <div className="rounded-xl border border-[#E4EAE6] bg-white px-8 py-6 text-sm font-medium text-[#53645C]">
            Checking session...
          </div>
        </main>
      ) : !authenticated ? (
        <main className="flex min-h-screen items-center justify-center px-4 py-10">
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            aria-label="Insights Portal Sign In"
            className="w-full max-w-md rounded-xl border border-[#E4EAE6] bg-white p-7 sm:p-8"
          >
            <InsightsBrandMark />

            <p className="mt-5 text-sm font-medium text-[#53645C]">
              {setupRequired
                ? 'Set initial access pass (minimum 8 characters)'
                : 'Enter access pass'}
            </p>

            <form onSubmit={handleUnlock} className="mt-4 space-y-4">
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#53645C]"
                  aria-hidden="true"
                />
                <input
                  id="insights-passphrase"
                  aria-label="Access pass"
                  type={showPassphrase ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  className="w-full rounded-lg border border-[#D5DFDA] bg-[#F4F6F4] py-3 pl-10 pr-11 text-sm text-[#111815] outline-none transition-colors focus:border-[#133829] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassphrase((prev) => !prev)}
                  aria-label={
                    showPassphrase ? 'Hide access pass' : 'Show access pass'
                  }
                  className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#53645C] transition-colors hover:bg-[#EAF0EC] hover:text-[#133829]"
                >
                  {showPassphrase ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[#F5C2C2] bg-[#FDE2E2] px-3.5 py-2.5 text-xs font-medium text-[#9B2C2C]"
                >
                  <AlertTriangle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={!passphrase.trim() || authSubmitting}
                className="w-full cursor-pointer rounded-lg bg-[#133829] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1B4B38] disabled:cursor-not-allowed disabled:bg-[#DCE2DF] disabled:text-[#53645C]"
              >
                {authSubmitting
                  ? 'Verifying...'
                  : setupRequired
                    ? 'Set Pass & Open'
                    : 'Open Portal'}
              </button>
            </form>
          </motion.section>
        </main>
      ) : (
        <div className="min-h-screen pb-14">
          {/* Top Bar */}
          <header className="sticky top-0 z-30 border-b border-[#E4EAE6] bg-[#F4F6F4]/95 backdrop-blur-xs">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
              <InsightsBrandMark />

              <div className="flex flex-wrap items-center gap-2">
                {/* Mode Switcher */}
                <div className="inline-flex items-center gap-1.5">
                  <div
                    role="group"
                    aria-label="Data Mode"
                    className="inline-flex rounded-lg border border-[#E4EAE6] bg-white p-1"
                  >
                    <button
                      type="button"
                      onClick={() => setDataMode('LIVE')}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                        dataMode === 'LIVE'
                          ? 'bg-[#133829] text-white'
                          : 'text-[#53645C] hover:text-[#111815]'
                      }`}
                    >
                      <Database className="h-3.5 w-3.5" aria-hidden="true" />
                      Live Database
                    </button>
                    <button
                      type="button"
                      onClick={() => setDataMode('SIMULATED')}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                        dataMode === 'SIMULATED'
                          ? 'bg-[#133829] text-white'
                          : 'text-[#53645C] hover:text-[#111815]'
                      }`}
                    >
                      <SlidersHorizontal
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      Simulated 30-Day Sample
                    </button>
                  </div>
                  <InfoTooltip
                    text="Switch between real anonymized counts from the live database and a 30-day simulated multi-division preview."
                    label="About Data Mode"
                  />
                </div>

                {/* Export Buttons */}
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  disabled={!activeSnapshot}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4EAE6] bg-white px-3 py-2 text-xs font-semibold text-[#133829] transition-colors hover:bg-[#EAF0EC] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  disabled={!activeSnapshot}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4EAE6] bg-white px-3 py-2 text-xs font-semibold text-[#133829] transition-colors hover:bg-[#EAF0EC] disabled:opacity-50"
                >
                  <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                  JSON
                </button>

                {/* Sign Out */}
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E4EAE6] bg-white px-3 py-2 text-xs font-semibold text-[#53645C] transition-colors hover:border-[#C53030]/40 hover:text-[#C53030]"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign Out
                </button>
              </div>
            </div>
          </header>

          <main className="mx-auto max-w-7xl space-y-5 px-4 pt-6 sm:px-6">
            {/* Simulated Mode Banner */}
            {dataMode === 'SIMULATED' && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2C275] bg-[#FBF0D1] px-4 py-3 text-xs font-semibold text-[#7A450A]"
              >
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle
                    className="h-4 w-4 shrink-0 text-[#B46914]"
                    aria-hidden="true"
                  />
                  SIMULATED 30-DAY SAMPLE — Illustrating 25,000+ monthly events
                  across 8 Bangladesh divisions
                </span>
                <button
                  type="button"
                  onClick={() => setDataMode('LIVE')}
                  className="cursor-pointer rounded-md border border-[#E2C275] bg-white px-3 py-1 text-xs font-semibold text-[#133829] hover:bg-[#FAFBF9]"
                >
                  Return to Live Database
                </button>
              </div>
            )}

            {/* Editorial Heading + Controls Bar */}
            <section className="flex flex-col gap-4 rounded-xl border border-[#E4EAE6] bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-[28px] font-bold leading-[1.12] tracking-tight text-[#111815] sm:text-[32px]">
                    Bangladesh Health
                    <br />
                    Market Intelligence.
                  </h1>
                  <p className="mt-2 text-xs text-[#53645C] tabular-nums">
                    Last refreshed: {formattedRefreshTime}
                  </p>
                </div>

                {/* Filter & Privacy Controls */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-2 rounded-lg border border-[#E4EAE6] bg-[#F4F6F4] px-3 py-2">
                    <label
                      htmlFor="division-filter"
                      className="text-xs font-semibold text-[#53645C]"
                    >
                      Division
                    </label>
                    <select
                      id="division-filter"
                      value={division}
                      onChange={(e) =>
                        setDivision(e.target.value as DivisionFilter)
                      }
                      className="bg-transparent text-xs font-semibold text-[#111815] outline-none"
                    >
                      <option value="ALL">All Divisions</option>
                      {BANGLADESH_DIVISIONS.map((div) => (
                        <option key={div} value={div}>
                          {div}
                        </option>
                      ))}
                    </select>
                  </div>

                  {dataMode === 'LIVE' && (
                    <>
                      {/* Privacy Filter Toggle + Plain Tooltip */}
                      <div className="inline-flex flex-wrap items-center gap-1.5">
                        <div
                          role="group"
                          aria-label="Privacy Filter"
                          className="inline-flex flex-wrap rounded-lg border border-[#E4EAE6] bg-[#F4F6F4] p-1"
                        >
                          <button
                            type="button"
                            onClick={() => setDemoThreshold(false)}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                              !demoThreshold
                                ? 'bg-[#133829] text-white'
                                : 'text-[#53645C] hover:text-[#111815]'
                            }`}
                          >
                            <ShieldCheck
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Privacy Filter: Hide small groups (&lt;20)
                          </button>
                          <button
                            type="button"
                            onClick={() => setDemoThreshold(true)}
                            className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                              demoThreshold
                                ? 'bg-[#B46914] text-white'
                                : 'text-[#53645C] hover:text-[#111815]'
                            }`}
                          >
                            Show all live entries (Demo)
                          </button>
                        </div>
                        <InfoTooltip
                          text="Hides any row with fewer than 20 cases so no individual person in a small area can ever be identified."
                          label="About Privacy Filter"
                        />
                      </div>

                      {/* Refresh Live Views */}
                      <button
                        type="button"
                        onClick={handleRefreshViews}
                        disabled={refreshingViews || loadingSnapshot}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#133829] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1B4B38] disabled:cursor-not-allowed disabled:bg-[#DCE2DF] disabled:text-[#53645C]"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${refreshingViews ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        {refreshingViews ? 'Refreshing...' : 'Refresh Live Data'}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Amber Warning Badge for Live Demo View */}
              {dataMode === 'LIVE' && demoThreshold && (
                <div
                  role="status"
                  className="inline-flex w-fit items-center gap-2 rounded-md border border-[#E2C275] bg-[#FBF0D1] px-3 py-1.5 text-xs font-semibold text-[#8A4F0B]"
                >
                  <AlertTriangle
                    className="h-3.5 w-3.5 text-[#B46914]"
                    aria-hidden="true"
                  />
                  Demo view active — small groups under 20 are currently shown
                  for verification
                </div>
              )}

              {/* Live DB Notice if RPC unavailable */}
              {dataMode === 'LIVE' && !liveConnected && rpcWarning && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4EAE6] bg-[#F4F6F4] px-4 py-2.5 text-xs text-[#53645C]">
                  <span>
                    Live database notice: {rpcWarning}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDataMode('SIMULATED')}
                    className="cursor-pointer font-semibold text-[#133829] underline underline-offset-2"
                  >
                    Open Simulated 30-Day Sample
                  </button>
                </div>
              )}
            </section>

            {/* Snapshot Content */}
            {loadingSnapshot && !activeSnapshot ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-32 animate-pulse rounded-xl border border-[#E4EAE6] bg-white p-5"
                  />
                ))}
              </div>
            ) : activeSnapshot ? (
              <motion.div
                key={`${activeSnapshot.meta.mode}-${activeSnapshot.meta.division}-${activeSnapshot.meta.minGroupSize}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="space-y-5"
              >
                <KpiStrip snapshot={activeSnapshot} />

                <ExecutiveBriefCard
                  brief={brief}
                  isLoading={briefLoading}
                  error={briefError}
                  onGenerate={handleGenerateBrief}
                />

                <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                  <SubstitutionRadarPanel snapshot={activeSnapshot} />
                  <StockoutHeatmapPanel snapshot={activeSnapshot} />
                </div>

                <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                  <SyndromicPulsePanel snapshot={activeSnapshot} />
                  <SpecialistTravelGapPanel snapshot={activeSnapshot} />
                </div>

                <ConditionTimingAndTrafficPanel snapshot={activeSnapshot} />

                <ActiveHealthNoticesPanel
                  notices={activeSnapshot.activeHealthNotices}
                  disablingId={disablingNoticeId}
                  onDisableNotice={handleDisableNotice}
                />
              </motion.div>
            ) : null}
          </main>
        </div>
      )}
    </div>
  );
}
