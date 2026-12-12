'use client';

import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Ban,
  Bell,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  MapPin,
  Pill,
  RefreshCw,
  Shield,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import type {
  ActiveHealthNoticeRow,
  ExecutiveBriefResult,
  InsightsSnapshot,
} from '@/lib/insights-data';
import { InfoTooltip } from '@/components/insights/info-tooltip';

function formatCount(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

function getRateColorClasses(
  ratePct: number,
  highThreshold: number,
  medThreshold: number
): { bar: string; text: string; bg: string } {
  if (ratePct >= highThreshold) {
    return {
      bar: 'bg-[#C53030]',
      text: 'text-[#C53030]',
      bg: 'bg-[#FDE2E2]',
    };
  }
  if (ratePct >= medThreshold) {
    return {
      bar: 'bg-[#B46914]',
      text: 'text-[#B46914]',
      bg: 'bg-[#FBF0D1]',
    };
  }
  return {
    bar: 'bg-[#157F4B]',
    text: 'text-[#157F4B]',
    bg: 'bg-[#DFF5E8]',
  };
}

function getPeakTimeBadgeStyle(peakTime: string): string {
  switch (peakTime.toLowerCase()) {
    case 'night':
      return 'bg-[#133829] text-white';
    case 'evening':
      return 'bg-[#FBF0D1] text-[#8A4F0B]';
    case 'morning':
      return 'bg-[#DFF5E8] text-[#157F4B]';
    case 'continuous':
      return 'bg-[#FDE2E2] text-[#C53030]';
    default:
      return 'bg-[#EAF0EC] text-[#133829]';
  }
}

export function KpiStrip({ snapshot }: { snapshot: InsightsSnapshot }) {
  const items = [
    {
      label: '30-Day Rx Verifications',
      tooltip:
        'Total prescription-vs-pharmacy dispensing checks completed over the past 30 days.',
      value: formatCount(snapshot.kpis.rxVerifications30d),
      sub:
        snapshot.meta.division === 'ALL'
          ? 'Across 8 divisions'
          : `${snapshot.meta.division} division`,
      icon: ClipboardCheck,
    },
    {
      label: '30-Day Symptom Check-Ups',
      tooltip:
        'Total completed adult symptom check-ups over the past 30 days, along with the share marked urgent.',
      value: formatCount(snapshot.kpis.symptomCheckups30d),
      sub: `${snapshot.syndromicPulse.overallUrgentRedPct}% urgent care advised`,
      icon: Stethoscope,
    },
    {
      label: '14-Day Pharmacy Stock Checks',
      tooltip:
        'Total live stock availability responses from local pharmacies over the past 14 days.',
      value: formatCount(snapshot.kpis.stockChecks14d),
      sub: `${snapshot.stockoutHeatmap.length} active shortage zones`,
      icon: Pill,
    },
    {
      label: 'Hidden Small Groups',
      tooltip:
        'Hides any row with fewer than 20 cases so no individual person in a small area can ever be identified.',
      value: formatCount(snapshot.kpis.suppressedCells),
      sub: `Minimum ${snapshot.meta.minGroupSize} cases per row`,
      icon: Shield,
    },
  ];

  return (
    <section
      aria-label="Key Metrics"
      className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className="rounded-xl border border-[#E4EAE6] bg-white p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium tracking-wide text-[#53645C]">
                  {item.label}
                </span>
                <InfoTooltip text={item.tooltip} label={`About ${item.label}`} />
              </div>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#EAF0EC] text-[#133829]">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-bold tracking-tight text-[#111815] tabular-nums">
              {item.value}
            </p>
            <p className="mt-1 text-xs text-[#53645C] tabular-nums">
              {item.sub}
            </p>
          </div>
        );
      })}
    </section>
  );
}

export function ExecutiveBriefCard({
  brief,
  isLoading,
  error,
  onGenerate,
}: {
  brief: ExecutiveBriefResult | null;
  isLoading: boolean;
  error: string | null;
  onGenerate: () => void;
}) {
  const hasSentenceSummary =
    brief && brief.style === 'sentences' && Boolean(brief.summaryText);
  const hasBulletSummary = brief && brief.bullets.length > 0;

  return (
    <section
      aria-label="Executive Market Brief"
      className="rounded-xl border border-[#E4EAE6] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#133829] text-white">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-bold text-[#111815]">
                Executive Market Summary
              </h2>
              <InfoTooltip
                text="Writes 1 to 2 crisp sentences when data is light, or expands into clear bullet points whenever multiple real trends stand out."
                label="About Executive Market Summary"
              />
            </div>
            <p className="text-xs text-[#53645C]">
              Adapts automatically to the signals present in the current filter
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onGenerate}
          disabled={isLoading}
          className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#133829] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1B4B38] disabled:cursor-not-allowed disabled:bg-[#DCE2DF] disabled:text-[#53645C]"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {isLoading
            ? 'Summarizing...'
            : brief
              ? 'Update Summary'
              : 'Generate Summary'}
        </button>
      </div>

      {error && (
        <p className="mt-3 rounded-lg border border-[#F5C2C2] bg-[#FDE2E2] px-3.5 py-2 text-xs font-medium text-[#9B2C2C]">
          {error}
        </p>
      )}

      {isLoading ? (
        <div className="mt-4 space-y-2.5" aria-busy="true">
          <div className="h-4 w-11/12 animate-pulse rounded-md bg-[#EAF0EC]" />
          <div className="h-4 w-9/12 animate-pulse rounded-md bg-[#EAF0EC]" />
        </div>
      ) : hasSentenceSummary ? (
        <div className="mt-4 space-y-2">
          <p className="rounded-lg bg-[#F4F6F4] px-4 py-3 text-sm leading-relaxed text-[#111815]">
            {brief.summaryText}
          </p>
          <p className="text-[11px] text-[#53645C] tabular-nums">
            Updated{' '}
            {new Date(brief.generatedAt).toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        </div>
      ) : hasBulletSummary ? (
        <div className="mt-4 space-y-2.5">
          <ul className="space-y-2">
            {brief.bullets.map((bullet, idx) => (
              <li
                key={`${idx}-${bullet.slice(0, 16)}`}
                className="flex items-start gap-2.5 rounded-lg bg-[#F4F6F4] px-3.5 py-2.5 text-sm leading-relaxed text-[#111815]"
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#133829] text-[11px] font-bold text-white tabular-nums">
                  {idx + 1}
                </span>
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-[#53645C] tabular-nums">
            Updated{' '}
            {new Date(brief.generatedAt).toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        </div>
      ) : (
        <p className="mt-4 rounded-lg bg-[#F4F6F4] px-4 py-3 text-sm text-[#53645C]">
          Select Generate Summary for a plain-English readout of counter
          substitutions, medicine shortages, symptom timing, and specialist
          travel demand for this view.
        </p>
      )}
    </section>
  );
}

export function SubstitutionRadarPanel({
  snapshot,
}: {
  snapshot: InsightsSnapshot;
}) {
  const rows = snapshot.substitutionRadar;

  return (
    <section
      aria-label="Counter Substitution"
      className="rounded-xl border border-[#E4EAE6] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF0EC] text-[#133829]">
            <FileText className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-bold text-[#111815]">
                Counter Substitution
              </h2>
              <InfoTooltip
                text="Shows how often pharmacies hand over a different brand than the doctor wrote. Helps medicine companies spot lost sales at the counter."
                label="About Counter Substitution"
              />
            </div>
            <p className="text-xs text-[#53645C]">
              Prescribed vs handed-over brand switches and safety flags
            </p>
          </div>
        </div>
        <span className="rounded-md bg-[#EAF0EC] px-2.5 py-1 text-xs font-semibold text-[#133829] tabular-nums">
          {rows.length} groups
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-[#D5DFDA] bg-[#F4F6F4] p-5 text-sm text-[#53645C]">
          No brand groups currently have at least {snapshot.meta.minGroupSize}{' '}
          cases in this division.
        </div>
      ) : (
        <div className="mt-4">
          {/* Mobile stacked cards */}
          <div className="space-y-2.5 md:hidden">
            {rows.slice(0, 8).map((row, idx) => {
              const colors = getRateColorClasses(
                row.substitutionRatePct,
                36,
                25
              );
              return (
                <div
                  key={`m-${row.prescribedBrand}-${row.division}-${idx}`}
                  className="rounded-lg border border-[#E4EAE6] bg-[#FAFBF9] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#111815]">
                        {row.prescribedBrand}
                      </div>
                      <div className="text-xs text-[#53645C]">
                        {row.genericName}
                        {row.topDispensedBrand
                          ? ` · Switched to ${row.topDispensedBrand}`
                          : ''}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-[#EAF0EC] px-2 py-0.5 text-xs font-medium text-[#133829]">
                      {row.division}
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2 text-xs tabular-nums">
                    <span className={`font-semibold ${colors.text}`}>
                      {row.substitutionRatePct.toFixed(1)}% (
                      {formatCount(row.substitutedCount)} /{' '}
                      {formatCount(row.totalRx)})
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold ${
                        row.safetyFlagCount >= 30
                          ? 'bg-[#FDE2E2] text-[#C53030]'
                          : row.safetyFlagCount > 0
                            ? 'bg-[#FBF0D1] text-[#B46914]'
                            : 'bg-[#DFF5E8] text-[#157F4B]'
                      }`}
                    >
                      {row.safetyFlagCount > 0 && (
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      )}
                      {formatCount(row.safetyFlagCount)} flags
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-md bg-[#EAF0EC]">
                    <div
                      className={`h-full rounded-md ${colors.bar}`}
                      style={{
                        width: `${Math.min(100, Math.max(4, row.substitutionRatePct))}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[540px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E4EAE6] text-[11px] font-semibold uppercase tracking-wider text-[#53645C]">
                  <th className="pb-2.5 pr-3">Generic &amp; Prescribed Brand</th>
                  <th className="pb-2.5 pr-3">Division</th>
                  <th className="pb-2.5 pr-3">Substitution Rate</th>
                  <th className="pb-2.5 text-right">Safety Flags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] text-sm">
                {rows.slice(0, 8).map((row, idx) => {
                  const colors = getRateColorClasses(
                    row.substitutionRatePct,
                    36,
                    25
                  );
                  return (
                    <tr key={`${row.prescribedBrand}-${row.division}-${idx}`}>
                      <td className="py-3 pr-3 align-top">
                        <div className="font-semibold text-[#111815]">
                          {row.prescribedBrand}
                        </div>
                        <div className="text-xs text-[#53645C]">
                          {row.genericName}
                          {row.topDispensedBrand
                            ? ` · Often switched to ${row.topDispensedBrand}`
                            : ''}
                        </div>
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <span className="inline-flex rounded-md bg-[#EAF0EC] px-2.5 py-0.5 text-xs font-medium text-[#133829]">
                          {row.division}
                        </span>
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold tabular-nums">
                          <span className={colors.text}>
                            {row.substitutionRatePct.toFixed(1)}%
                          </span>
                          <span className="font-normal text-[#53645C]">
                            {formatCount(row.substitutedCount)} /{' '}
                            {formatCount(row.totalRx)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-md bg-[#EAF0EC]">
                          <div
                            className={`h-full rounded-md ${colors.bar}`}
                            style={{
                              width: `${Math.min(100, Math.max(4, row.substitutionRatePct))}%`,
                            }}
                          />
                        </div>
                      </td>
                      <td className="py-3 text-right align-top tabular-nums">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                            row.safetyFlagCount >= 30
                              ? 'bg-[#FDE2E2] text-[#C53030]'
                              : row.safetyFlagCount > 0
                                ? 'bg-[#FBF0D1] text-[#B46914]'
                                : 'bg-[#DFF5E8] text-[#157F4B]'
                          }`}
                        >
                          {row.safetyFlagCount > 0 && (
                            <AlertTriangle
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          )}
                          {formatCount(row.safetyFlagCount)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

export function StockoutHeatmapPanel({
  snapshot,
}: {
  snapshot: InsightsSnapshot;
}) {
  const rows = snapshot.stockoutHeatmap;

  return (
    <section
      aria-label="Medicine Shortages"
      className="rounded-xl border border-[#E4EAE6] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF0EC] text-[#133829]">
            <MapPin className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-bold text-[#111815]">
                Medicine Shortages
              </h2>
              <InfoTooltip
                text="Lists medicines marked Out of Stock or Low Stock by local pharmacies. Helps suppliers refill empty shelves faster."
                label="About Medicine Shortages"
              />
            </div>
            <p className="text-xs text-[#53645C]">
              Local pharmacy availability reports by division and neighborhood
            </p>
          </div>
        </div>
        <span className="rounded-md bg-[#EAF0EC] px-2.5 py-1 text-xs font-semibold text-[#133829] tabular-nums">
          {rows.length} zones
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-[#D5DFDA] bg-[#F4F6F4] p-5 text-sm text-[#53645C]">
          No shortage zones currently have at least {snapshot.meta.minGroupSize}{' '}
          checks in this division.
        </div>
      ) : (
        <div className="mt-4">
          {/* Mobile stacked cards */}
          <div className="space-y-2.5 md:hidden">
            {rows.slice(0, 8).map((row, idx) => {
              const colors = getRateColorClasses(row.shortageRatePct, 60, 48);
              return (
                <div
                  key={`m-stock-${row.division}-${row.areaName}-${row.brandName}-${idx}`}
                  className="rounded-lg border border-[#E4EAE6] bg-[#FAFBF9] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#111815]">
                        {row.brandName}{' '}
                        {row.strength && (
                          <span className="font-medium text-[#53645C]">
                            {row.strength}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#53645C]">
                        {row.areaName}, {row.division}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${colors.bg} ${colors.text}`}
                    >
                      {row.shortageRatePct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-[#FDE2E2] px-2 py-0.5 font-semibold text-[#C53030]">
                        Out {formatCount(row.outCount)}
                      </span>
                      <span className="rounded-md bg-[#FBF0D1] px-2 py-0.5 font-semibold text-[#B46914]">
                        Low {formatCount(row.lowCount)}
                      </span>
                      <span className="rounded-md bg-[#EAF0EC] px-2 py-0.5 font-semibold text-[#133829]">
                        Alt {formatCount(row.altCount)}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#53645C]">
                      {formatCount(row.totalChecks)} checks
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[540px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E4EAE6] text-[11px] font-semibold uppercase tracking-wider text-[#53645C]">
                  <th className="pb-2.5 pr-3">Division / Area</th>
                  <th className="pb-2.5 pr-3">Brand + Strength</th>
                  <th className="pb-2.5 pr-3">Out / Low / Alt</th>
                  <th className="pb-2.5 text-right">Shortage Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EF] text-sm">
                {rows.slice(0, 8).map((row, idx) => {
                  const colors = getRateColorClasses(
                    row.shortageRatePct,
                    60,
                    48
                  );
                  return (
                    <tr
                      key={`${row.division}-${row.areaName}-${row.brandName}-${idx}`}
                    >
                      <td className="py-3 pr-3 align-top">
                        <div className="font-semibold text-[#111815]">
                          {row.areaName}
                        </div>
                        <div className="text-xs text-[#53645C]">
                          {row.division}
                        </div>
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <div className="font-semibold text-[#111815]">
                          {row.brandName}{' '}
                          {row.strength && (
                            <span className="font-medium text-[#53645C]">
                              {row.strength}
                            </span>
                          )}
                        </div>
                        {row.genericName && (
                          <div className="text-xs text-[#53645C]">
                            {row.genericName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                          <span className="rounded-md bg-[#FDE2E2] px-2 py-0.5 font-semibold text-[#C53030]">
                            Out {formatCount(row.outCount)}
                          </span>
                          <span className="rounded-md bg-[#FBF0D1] px-2 py-0.5 font-semibold text-[#B46914]">
                            Low {formatCount(row.lowCount)}
                          </span>
                          <span className="rounded-md bg-[#EAF0EC] px-2 py-0.5 font-semibold text-[#133829]">
                            Alt {formatCount(row.altCount)}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 text-right align-top tabular-nums">
                        <div
                          className={`inline-flex rounded-md px-2.5 py-0.5 text-xs font-bold ${colors.bg} ${colors.text}`}
                        >
                          {row.shortageRatePct.toFixed(1)}%
                        </div>
                        <div className="mt-1 text-[11px] text-[#53645C]">
                          {formatCount(row.totalChecks)} checks
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

export function SyndromicPulsePanel({
  snapshot,
}: {
  snapshot: InsightsSnapshot;
}) {
  const {
    dailySeries,
    categoryTotals,
    overallUrgentRedPct,
    overallOtcSelfMedPct,
  } = snapshot.syndromicPulse;

  const maxDailyTotal = Math.max(
    1,
    ...dailySeries.map((point) => point.total)
  );

  const legend = [
    { key: 'feverInfection', label: 'Fever / Infection', color: '#133829' },
    { key: 'giAbdominal', label: 'GI / Abdominal', color: '#2D6A4F' },
    { key: 'respiratory', label: 'Respiratory', color: '#B46914' },
    { key: 'dermatology', label: 'Dermatology', color: '#8FA69B' },
  ] as const;

  return (
    <section
      aria-label="Symptom Trends"
      className="rounded-xl border border-[#E4EAE6] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF0EC] text-[#133829]">
            <Activity className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-bold text-[#111815]">
                Symptom Trends
              </h2>
              <InfoTooltip
                text="Tracks daily counts of common complaints like fever, stomach issues, or cough by division, plus how often people took medicine on their own first."
                label="About Symptom Trends"
              />
            </div>
            <p className="text-xs text-[#53645C]">
              Daily complaint volume, urgent care rate, and prior self-medication
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
          <span className="rounded-md bg-[#FDE2E2] px-2.5 py-1 font-semibold text-[#C53030]">
            Urgent: {overallUrgentRedPct.toFixed(1)}%
          </span>
          <span className="rounded-md bg-[#FBF0D1] px-2.5 py-1 font-semibold text-[#B46914]">
            Self-Medicated First: {overallOtcSelfMedPct.toFixed(1)}%
          </span>
        </div>
      </div>

      {dailySeries.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-[#D5DFDA] bg-[#F4F6F4] p-5 text-sm text-[#53645C]">
          No daily symptom counts currently have at least{' '}
          {snapshot.meta.minGroupSize} cases in this division.
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {/* Lightweight pure SVG stacked bar chart */}
          <div className="rounded-lg border border-[#EEF2EF] bg-[#F4F6F4] p-4">
            <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-[#53645C]">
              {legend.map((item) => (
                <span key={item.key} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  {item.label}
                </span>
              ))}
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${Math.max(360, dailySeries.length * 42)} 150`}
                className="h-40 w-full min-w-[360px]"
                role="img"
                aria-label="Daily symptom counts bar chart"
              >
                {[0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = 122 - ratio * 106;
                  return (
                    <line
                      key={ratio}
                      x1="0"
                      y1={y}
                      x2={Math.max(360, dailySeries.length * 42)}
                      y2={y}
                      stroke="#DCE4DF"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                  );
                })}

                {dailySeries.map((pt, idx) => {
                  const barWidth = 22;
                  const x = idx * 42 + 10;
                  const chartHeight = 106;
                  const scale = chartHeight / maxDailyTotal;

                  const hFever = pt.feverInfection * scale;
                  const hGi = pt.giAbdominal * scale;
                  const hResp = pt.respiratory * scale;
                  const hDerm = pt.dermatology * scale;

                  const yFever = 122 - hFever;
                  const yGi = yFever - hGi;
                  const yResp = yGi - hResp;
                  const yDerm = yResp - hDerm;

                  return (
                    <g key={pt.date}>
                      <title>
                        {`${pt.label}: ${pt.total} total (Fever ${pt.feverInfection}, GI ${pt.giAbdominal}, Resp ${pt.respiratory}, Derm ${pt.dermatology}, Urgent ${pt.urgentRedCount})`}
                      </title>
                      <rect
                        x={x}
                        y={yFever}
                        width={barWidth}
                        height={Math.max(0, hFever)}
                        rx="2"
                        fill="#133829"
                      />
                      <rect
                        x={x}
                        y={yGi}
                        width={barWidth}
                        height={Math.max(0, hGi)}
                        fill="#2D6A4F"
                      />
                      <rect
                        x={x}
                        y={yResp}
                        width={barWidth}
                        height={Math.max(0, hResp)}
                        fill="#B46914"
                      />
                      <rect
                        x={x}
                        y={yDerm}
                        width={barWidth}
                        height={Math.max(0, hDerm)}
                        rx="2"
                        fill="#8FA69B"
                      />
                      <text
                        x={x + barWidth / 2}
                        y="140"
                        textAnchor="middle"
                        fontSize="9"
                        fill="#53645C"
                      >
                        {idx % 2 === 0 || idx === dailySeries.length - 1
                          ? pt.label
                          : ''}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Category breakdown strip */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {categoryTotals.slice(0, 4).map((cat) => (
              <div
                key={cat.category}
                className="rounded-lg border border-[#E4EAE6] bg-[#FAFBF9] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#111815]">
                    {cat.category}
                  </span>
                  <span className="text-xs font-bold text-[#133829] tabular-nums">
                    {cat.sharePct.toFixed(1)}% ({formatCount(cat.count)})
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-md bg-[#EAF0EC]">
                  <div
                    className="h-full rounded-md bg-[#133829]"
                    style={{
                      width: `${Math.min(100, Math.max(4, cat.sharePct))}%`,
                    }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-[#53645C] tabular-nums">
                  <span>Urgent: {cat.urgentRatePct.toFixed(1)}%</span>
                  <span>Self-Medicated: {cat.otcRatePct.toFixed(1)}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export function SpecialistTravelGapPanel({
  snapshot,
}: {
  snapshot: InsightsSnapshot;
}) {
  const rows = snapshot.specialistTravelGap;
  const maxSearches = Math.max(1, ...rows.map((r) => r.searchCount));

  return (
    <section
      aria-label="Doctor Travel Demand"
      className="rounded-xl border border-[#E4EAE6] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF0EC] text-[#133829]">
            <Building2 className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-bold text-[#111815]">
                Doctor Travel Demand
              </h2>
              <InfoTooltip
                text="Shows when patients in one division search for specialists in another division (such as traveling to Dhaka). Helps hospitals see where specialist care is missing."
                label="About Doctor Travel Demand"
              />
            </div>
            <p className="text-xs text-[#53645C]">
              Where patients live vs where they look for specialist doctors
            </p>
          </div>
        </div>
        <span className="rounded-md bg-[#EAF0EC] px-2.5 py-1 text-xs font-semibold text-[#133829] tabular-nums">
          {rows.filter((r) => r.isOutOfDivision).length} travel routes
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-[#D5DFDA] bg-[#F4F6F4] p-5 text-sm text-[#53645C]">
          No doctor search routes currently have at least{' '}
          {snapshot.meta.minGroupSize} cases in this division.
        </div>
      ) : (
        <div className="mt-4 space-y-2.5">
          {rows.slice(0, 8).map((row, idx) => {
            const barWidth = Math.max(
              6,
              Math.round((row.searchCount / maxSearches) * 100)
            );
            return (
              <div
                key={`${row.homeDivision}-${row.searchedDivision}-${row.specialty}-${idx}`}
                className={`rounded-lg border p-3.5 ${
                  row.isOutOfDivision
                    ? 'border-[#EAD8B1] bg-[#FDF9EE]'
                    : 'border-[#E4EAE6] bg-[#FAFBF9]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[#111815]">
                    <span>{row.homeDivision}</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-[#53645C]"
                      aria-hidden="true"
                    />
                    <span>{row.searchedDivision}</span>
                    <span className="rounded-md border border-[#E4EAE6] bg-white px-2 py-0.5 text-xs font-semibold text-[#133829]">
                      {row.specialty}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs tabular-nums">
                    <span className="font-bold text-[#111815]">
                      {formatCount(row.searchCount)} searches
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 font-semibold ${
                        row.isOutOfDivision
                          ? 'bg-[#FBF0D1] text-[#B46914]'
                          : 'bg-[#DFF5E8] text-[#157F4B]'
                      }`}
                    >
                      {row.isOutOfDivision
                        ? `${row.outOfDivisionSharePct.toFixed(1)}% traveling out`
                        : 'Local hub'}
                    </span>
                  </div>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-md bg-[#EAF0EC]">
                  <div
                    className={`h-full rounded-md ${
                      row.isOutOfDivision ? 'bg-[#B46914]' : 'bg-[#157F4B]'
                    }`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function ConditionTimingAndTrafficPanel({
  snapshot,
}: {
  snapshot: InsightsSnapshot;
}) {
  const conditionRows = snapshot.conditionSymptomTiming;
  const trafficSlots = snapshot.searchTrafficSlots;
  const maxTraffic = Math.max(
    1,
    ...trafficSlots.map((slot) => slot.checkupCount)
  );
  const busiestSlot = [...trafficSlots].sort(
    (a, b) => b.checkupCount - a.checkupCount
  )[0];

  return (
    <section
      aria-label="Condition Patterns and Symptom Timing"
      className="rounded-xl border border-[#E4EAE6] bg-white p-5 sm:p-6"
    >
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left/Primary: Condition Patterns & Symptom Timing (patient-stated flare timing) */}
        <div className="xl:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF0EC] text-[#133829]">
                <Stethoscope className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="text-base font-bold text-[#111815]">
                    Condition Patterns &amp; Symptom Timing
                  </h2>
                  <InfoTooltip
                    text="Shows which suspected conditions come up most and when the symptoms actually flare up (morning, evening, night, or nonstop) plus how long patients waited before checking."
                    label="About Condition Patterns and Symptom Timing"
                  />
                </div>
                <p className="text-xs text-[#53645C]">
                  When symptoms actually flare up vs how long patients wait before checking
                </p>
              </div>
            </div>
            <span className="rounded-md bg-[#EAF0EC] px-2.5 py-1 text-xs font-semibold text-[#133829] tabular-nums">
              {conditionRows.length} conditions
            </span>
          </div>

          {conditionRows.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-[#D5DFDA] bg-[#F4F6F4] p-5 text-sm text-[#53645C]">
              No condition timing groups currently have at least{' '}
              {snapshot.meta.minGroupSize} cases in this division.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {conditionRows.slice(0, 6).map((row, idx) => {
                const knownPeakSum =
                  row.peakCounts.morning +
                  row.peakCounts.afternoon +
                  row.peakCounts.evening +
                  row.peakCounts.night +
                  row.peakCounts.continuous;
                const peakSegments =
                  knownPeakSum > 0
                    ? [
                        {
                          label: 'Morning',
                          count: row.peakCounts.morning,
                          color: '#157F4B',
                        },
                        {
                          label: 'Afternoon',
                          count: row.peakCounts.afternoon,
                          color: '#7EA593',
                        },
                        {
                          label: 'Evening',
                          count: row.peakCounts.evening,
                          color: '#B46914',
                        },
                        {
                          label: 'Night',
                          count: row.peakCounts.night,
                          color: '#133829',
                        },
                        {
                          label: 'Continuous',
                          count: row.peakCounts.continuous,
                          color: '#C53030',
                        },
                      ].filter((seg) => seg.count > 0)
                    : [];

                return (
                  <div
                    key={`${row.conditionGroup}-${row.division}-${idx}`}
                    className="rounded-lg border border-[#E4EAE6] bg-[#FAFBF9] p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#111815]">
                          {row.conditionGroup}
                        </div>
                        <div className="mt-0.5 text-xs text-[#53645C] tabular-nums">
                          {formatCount(row.totalCases)} cases · Typical wait:{' '}
                          <span className="font-semibold text-[#111815]">
                            {row.dominantOnsetBucket}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                        <span
                          className={`rounded-md px-2 py-0.5 font-semibold ${getPeakTimeBadgeStyle(row.dominantPeakTime)}`}
                        >
                          Flares: {row.dominantPeakTime}
                        </span>
                        {row.urgentSharePct > 0 && (
                          <span className="rounded-md bg-[#FDE2E2] px-2 py-0.5 font-semibold text-[#C53030]">
                            {row.urgentSharePct.toFixed(1)}% urgent
                          </span>
                        )}
                      </div>
                    </div>

                    {peakSegments.length > 0 && (
                      <div className="mt-2.5">
                        <div className="flex h-2 w-full overflow-hidden rounded-md bg-[#EAF0EC]">
                          {peakSegments.map((seg) => (
                            <div
                              key={seg.label}
                              title={`${seg.label}: ${formatCount(seg.count)}`}
                              style={{
                                width: `${Math.max(3, (seg.count / knownPeakSum) * 100)}%`,
                                backgroundColor: seg.color,
                              }}
                            />
                          ))}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#53645C] tabular-nums">
                          {peakSegments.map((seg) => (
                            <span
                              key={seg.label}
                              className="inline-flex items-center gap-1"
                            >
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: seg.color }}
                              />
                              {seg.label} {Math.round((seg.count / knownPeakSum) * 100)}%
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right/Secondary: App Check-Up Traffic Hours (explicitly separated from symptom flare timing) */}
        <div className="flex flex-col rounded-lg border border-[#E4EAE6] bg-[#F8FAF8] p-4 sm:p-5 xl:col-span-5 xl:self-start">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white text-[#133829] border border-[#E4EAE6]">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-bold text-[#111815]">
                    App Check-Up Traffic Hours
                  </h3>
                  <InfoTooltip
                    text="Shows what time of day people open the app to run a check-up—separate from when their symptoms actually started. Useful for planning evening clinic and lab hours."
                    label="About App Check-Up Traffic Hours"
                  />
                </div>
                <p className="text-[11px] text-[#53645C]">
                  When users open the app (Bangladesh time)
                </p>
              </div>
            </div>
          </div>

          {busiestSlot && busiestSlot.checkupCount > 0 && (
            <div className="mt-3 rounded-md border border-[#DCE5DF] bg-white px-3 py-2 text-xs text-[#133829] tabular-nums">
              Busiest window:{' '}
              <span className="font-bold">{busiestSlot.slotLabel}</span> (
              {busiestSlot.sharePct.toFixed(1)}% of check-ups)
            </div>
          )}

          {trafficSlots.length === 0 ? (
            <div className="mt-4 flex-1 rounded-lg border border-dashed border-[#D5DFDA] bg-white p-4 text-xs text-[#53645C]">
              No hourly check-up traffic data available yet for this filter.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {trafficSlots.map((slot) => {
                const isPeak =
                  busiestSlot && slot.slotLabel === busiestSlot.slotLabel;
                const widthPct = Math.max(
                  5,
                  Math.round((slot.checkupCount / maxTraffic) * 100)
                );
                return (
                  <div key={slot.slotLabel} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                      <span
                        className={
                          isPeak
                            ? 'font-bold text-[#133829]'
                            : 'font-medium text-[#111815]'
                        }
                      >
                        {slot.slotLabel}
                      </span>
                      <span className="text-[#53645C]">
                        <span className="font-semibold text-[#111815]">
                          {formatCount(slot.checkupCount)}
                        </span>{' '}
                        ({slot.sharePct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-md bg-[#E4EAE6]">
                      <div
                        className={`h-full rounded-md ${
                          isPeak ? 'bg-[#133829]' : 'bg-[#6F8E7F]'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function ActiveHealthNoticesPanel({
  notices,
  disablingId,
  onDisableNotice,
}: {
  notices: ActiveHealthNoticeRow[];
  disablingId: string | null;
  onDisableNotice: (notice: ActiveHealthNoticeRow) => void;
}) {
  const activeCount = notices.filter((n) => n.status === 'APPROVED').length;

  return (
    <section
      aria-label="AI-Verified Regional Notices"
      className="rounded-xl border border-[#E4EAE6] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EAF0EC] text-[#133829]">
            <Bell className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-base font-bold text-[#111815]">
                AI-Verified Regional Notices
              </h2>
              <InfoTooltip
                text="Shows local precaution notices that passed both statistical spread checks and AI review, along with the reasoning behind each decision. Admins can disable any notice here immediately."
                label="About AI-Verified Regional Notices"
              />
            </div>
            <p className="text-xs text-[#53645C]">
              Calm community guidance shown on the Check-Up tab only after statistical and AI verification
            </p>
          </div>
        </div>
        <span className="rounded-md bg-[#EAF0EC] px-2.5 py-1 text-xs font-semibold text-[#133829] tabular-nums">
          {activeCount} live {activeCount === 1 ? 'notice' : 'notices'}
        </span>
      </div>

      {notices.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-[#D5DFDA] bg-[#F4F6F4] p-5 text-sm text-[#53645C]">
          No regional precaution notices are currently active for this division.
          Notices appear automatically only when multi-day spread and review checks pass.
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          {notices.map((notice) => {
            const isApproved = notice.status === 'APPROVED';
            const isDisabled = notice.status === 'ADMIN_DISABLED';
            const isBusy = disablingId === notice.id;

            return (
              <article
                key={notice.id}
                className={`flex flex-col justify-between rounded-lg border p-4 ${
                  isApproved
                    ? 'border-[#CFE3D7] bg-[#F8FBF9]'
                    : 'border-[#E4EAE6] bg-[#FAFBF9] opacity-85'
                }`}
              >
                <div className="space-y-2.5">
                  {/* Top metadata row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="rounded-md bg-[#133829] px-2 py-0.5 font-semibold text-white">
                        {notice.division}
                      </span>
                      <span className="rounded-md bg-[#EAF0EC] px-2 py-0.5 font-semibold text-[#133829]">
                        {notice.symptomCategory}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold ${
                          isApproved
                            ? 'bg-[#DFF5E8] text-[#157F4B]'
                            : isDisabled
                              ? 'bg-[#FDE2E2] text-[#C53030]'
                              : 'bg-[#FBF0D1] text-[#B46914]'
                        }`}
                      >
                        {isApproved ? (
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Ban className="h-3 w-3" aria-hidden="true" />
                        )}
                        {isApproved
                          ? 'Active on Check-Up'
                          : isDisabled
                            ? 'Disabled by Admin'
                            : 'Held Back'}
                      </span>
                    </div>

                    <span className="rounded-md border border-[#E4EAE6] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#53645C]">
                      Confidence: {notice.confidence}
                    </span>
                  </div>

                  {/* Bilingual preview */}
                  <div className="space-y-1.5 rounded-lg border border-[#E4EAE6] bg-white p-3">
                    {notice.headlineEn && (
                      <div>
                        <p className="text-sm font-semibold text-[#111815]">
                          {notice.headlineEn}
                        </p>
                        {notice.precautionEn && (
                          <p className="mt-0.5 text-xs leading-relaxed text-[#53645C]">
                            {notice.precautionEn}
                          </p>
                        )}
                      </div>
                    )}
                    {notice.headlineBn && (
                      <div className="border-t border-[#EEF2EF] pt-1.5">
                        <p className="text-xs font-semibold text-[#133829]">
                          {notice.headlineBn}
                        </p>
                        {notice.precautionBn && (
                          <p className="mt-0.5 text-xs leading-relaxed text-[#53645C]">
                            {notice.precautionBn}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Evidence + Reasoning */}
                  <div className="rounded-lg bg-[#F4F6F4] p-3 text-xs">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold text-[#133829] tabular-nums">
                      <span>7d Cases: {formatCount(notice.recent7dTotal)}</span>
                      <span>Active Days: {notice.activeDays7d}/7</span>
                      <span>Areas: {notice.distinctAreas7d}</span>
                      <span>Lift Score: {notice.zScore.toFixed(1)}</span>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-[#53645C]">
                      <span className="font-semibold text-[#111815]">
                        Review reason:{' '}
                      </span>
                      {notice.reasoning}
                    </p>
                  </div>
                </div>

                {/* Admin action footer */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4EAE6] pt-3">
                  <span className="text-[11px] text-[#53645C] tabular-nums">
                    Updated{' '}
                    {new Date(notice.updatedAt).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>

                  {isApproved ? (
                    <button
                      type="button"
                      onClick={() => onDisableNotice(notice)}
                      disabled={isBusy}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#F5C2C2] bg-[#FDE2E2] px-3 py-1.5 text-xs font-semibold text-[#C53030] transition-colors hover:bg-[#FAD1D1] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                      {isBusy ? 'Disabling...' : 'Disable Notice'}
                    </button>
                  ) : (
                    <span className="text-xs font-medium text-[#53645C]">
                      Not shown to patients
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
