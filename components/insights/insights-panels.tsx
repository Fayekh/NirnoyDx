'use client';

import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  ClipboardCheck,
  FileText,
  MapPin,
  Pill,
  RefreshCw,
  Shield,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import type {
  ExecutiveBriefResult,
  InsightsSnapshot,
} from '@/lib/insights-data';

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

export function KpiStrip({ snapshot }: { snapshot: InsightsSnapshot }) {
  const items = [
    {
      label: '30-Day Rx Verifications',
      value: formatCount(snapshot.kpis.rxVerifications30d),
      sub:
        snapshot.meta.division === 'ALL'
          ? 'Across 8 divisions'
          : `${snapshot.meta.division} division`,
      icon: ClipboardCheck,
    },
    {
      label: '30-Day Symptom Check-Ups',
      value: formatCount(snapshot.kpis.symptomCheckups30d),
      sub: `${snapshot.syndromicPulse.overallUrgentRedPct}% urgent red triage`,
      icon: Stethoscope,
    },
    {
      label: '14-Day Pharmacy Stock Checks',
      value: formatCount(snapshot.kpis.stockChecks14d),
      sub: `${snapshot.stockoutHeatmap.length} active hotspots`,
      icon: Pill,
    },
    {
      label: 'Privacy-Suppressed Cells',
      value: formatCount(snapshot.kpis.suppressedCells),
      sub: `Minimum group size k >= ${snapshot.meta.minGroupSize}`,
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
            className="rounded-3xl border border-[#E4EAE6] bg-white p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium tracking-wide text-[#53645C]">
                {item.label}
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EAF0EC] text-[#133829]">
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
  return (
    <section
      aria-label="Executive Market Brief"
      className="rounded-3xl border border-[#E4EAE6] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#133829] text-white">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[#111815]">
              Executive Market Brief
            </h2>
            <p className="text-xs text-[#53645C]">
              3-point summary from aggregated division counts
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onGenerate}
          disabled={isLoading}
          className="inline-flex items-center gap-2 rounded-2xl bg-[#133829] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1B4B38] disabled:cursor-not-allowed disabled:bg-[#DCE2DF] disabled:text-[#53645C]"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {isLoading
            ? 'Summarizing...'
            : brief
              ? 'Update Brief'
              : 'Generate Brief'}
        </button>
      </div>

      {error && (
        <p className="mt-3 rounded-2xl border border-[#F5C2C2] bg-[#FDE2E2] px-3.5 py-2 text-xs font-medium text-[#9B2C2C]">
          {error}
        </p>
      )}

      {isLoading ? (
        <div className="mt-4 space-y-2.5" aria-busy="true">
          <div className="h-4 w-11/12 animate-pulse rounded-full bg-[#EAF0EC]" />
          <div className="h-4 w-10/12 animate-pulse rounded-full bg-[#EAF0EC]" />
          <div className="h-4 w-9/12 animate-pulse rounded-full bg-[#EAF0EC]" />
        </div>
      ) : brief && brief.bullets.length > 0 ? (
        <div className="mt-4 space-y-2.5">
          <ul className="space-y-2">
            {brief.bullets.map((bullet, idx) => (
              <li
                key={`${idx}-${bullet.slice(0, 16)}`}
                className="flex items-start gap-2.5 rounded-2xl bg-[#F4F6F4] px-3.5 py-2.5 text-sm leading-relaxed text-[#111815]"
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#133829] text-[11px] font-bold text-white tabular-nums">
                  {idx + 1}
                </span>
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-[#53645C] tabular-nums">
            Updated {new Date(brief.generatedAt).toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        </div>
      ) : (
        <p className="mt-4 rounded-2xl bg-[#F4F6F4] px-4 py-3 text-sm text-[#53645C]">
          Select Generate Brief to summarize top substitution risks, stock-out
          hotspots, and regional specialist travel gaps for the current filter.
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
      aria-label="Counter Substitution Radar"
      className="rounded-3xl border border-[#E4EAE6] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EAF0EC] text-[#133829]">
            <FileText className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[#111815]">
              Counter Substitution Radar
            </h2>
            <p className="text-xs text-[#53645C]">
              Prescribed vs dispensed brand switches and clinical flags
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#EAF0EC] px-3 py-1 text-xs font-semibold text-[#133829] tabular-nums">
          {rows.length} groups
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-[#D5DFDA] bg-[#F4F6F4] p-5 text-sm text-[#53645C]">
          No brand groups meet the current privacy threshold (k &gt;={' '}
          {snapshot.meta.minGroupSize}) for this division filter.
        </div>
      ) : (
        <div className="mt-4">
          {/* Mobile stacked cards (zero horizontal clipping) */}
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
                  className="rounded-2xl border border-[#E4EAE6] bg-[#FAFBF9] p-3.5"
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
                    <span className="shrink-0 rounded-full bg-[#EAF0EC] px-2.5 py-0.5 text-xs font-medium text-[#133829]">
                      {row.division}
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2 text-xs tabular-nums">
                    <span className={`font-semibold ${colors.text}`}>
                      {row.substitutionRatePct.toFixed(1)}% ({formatCount(row.substitutedCount)} / {formatCount(row.totalRx)})
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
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
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EAF0EC]">
                    <div
                      className={`h-full rounded-full ${colors.bar}`}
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
                      <span className="inline-flex rounded-full bg-[#EAF0EC] px-2.5 py-0.5 text-xs font-medium text-[#133829]">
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
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EAF0EC]">
                        <div
                          className={`h-full rounded-full ${colors.bar}`}
                          style={{
                            width: `${Math.min(100, Math.max(4, row.substitutionRatePct))}%`,
                          }}
                        />
                      </div>
                    </td>
                    <td className="py-3 text-right align-top tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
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
      aria-label="Hyperlocal Stock-Out and Shortage Heatmap"
      className="rounded-3xl border border-[#E4EAE6] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EAF0EC] text-[#133829]">
            <MapPin className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[#111815]">
              Hyperlocal Stock-Out &amp; Shortage Heatmap
            </h2>
            <p className="text-xs text-[#53645C]">
              Pharmacy counter availability responses by division and area
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#EAF0EC] px-3 py-1 text-xs font-semibold text-[#133829] tabular-nums">
          {rows.length} zones
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-[#D5DFDA] bg-[#F4F6F4] p-5 text-sm text-[#53645C]">
          No stock shortage clusters meet the current privacy threshold (k &gt;={' '}
          {snapshot.meta.minGroupSize}) for this division filter.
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
                  className="rounded-2xl border border-[#E4EAE6] bg-[#FAFBF9] p-3.5"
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
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${colors.bg} ${colors.text}`}
                    >
                      {row.shortageRatePct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#FDE2E2] px-2 py-0.5 font-semibold text-[#C53030]">
                        Out {formatCount(row.outCount)}
                      </span>
                      <span className="rounded-full bg-[#FBF0D1] px-2 py-0.5 font-semibold text-[#B46914]">
                        Low {formatCount(row.lowCount)}
                      </span>
                      <span className="rounded-full bg-[#EAF0EC] px-2 py-0.5 font-semibold text-[#133829]">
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
                const colors = getRateColorClasses(row.shortageRatePct, 60, 48);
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
                        <span className="rounded-full bg-[#FDE2E2] px-2 py-0.5 font-semibold text-[#C53030]">
                          Out {formatCount(row.outCount)}
                        </span>
                        <span className="rounded-full bg-[#FBF0D1] px-2 py-0.5 font-semibold text-[#B46914]">
                          Low {formatCount(row.lowCount)}
                        </span>
                        <span className="rounded-full bg-[#EAF0EC] px-2 py-0.5 font-semibold text-[#133829]">
                          Alt {formatCount(row.altCount)}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 text-right align-top tabular-nums">
                      <div
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${colors.bg} ${colors.text}`}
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
  const { dailySeries, categoryTotals, overallUrgentRedPct, overallOtcSelfMedPct } =
    snapshot.syndromicPulse;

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
      aria-label="Syndromic Early-Warning Pulse"
      className="rounded-3xl border border-[#E4EAE6] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EAF0EC] text-[#133829]">
            <Activity className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[#111815]">
              Syndromic Early-Warning Pulse
            </h2>
            <p className="text-xs text-[#53645C]">
              Daily symptom category trend, urgent triage share, and OTC self-medication
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
          <span className="rounded-full bg-[#FDE2E2] px-3 py-1 font-semibold text-[#C53030]">
            Urgent (RED): {overallUrgentRedPct.toFixed(1)}%
          </span>
          <span className="rounded-full bg-[#FBF0D1] px-3 py-1 font-semibold text-[#B46914]">
            OTC Self-Med: {overallOtcSelfMedPct.toFixed(1)}%
          </span>
        </div>
      </div>

      {dailySeries.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-[#D5DFDA] bg-[#F4F6F4] p-5 text-sm text-[#53645C]">
          No daily syndromic buckets meet the current privacy threshold (k &gt;={' '}
          {snapshot.meta.minGroupSize}) for this division filter.
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {/* Lightweight pure SVG stacked bar chart */}
          <div className="rounded-2xl border border-[#EEF2EF] bg-[#F4F6F4] p-4">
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
                aria-label="Daily syndromic volume bar chart"
              >
                {/* Horizontal guide lines */}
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
                className="rounded-2xl border border-[#E4EAE6] bg-[#FAFBF9] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#111815]">
                    {cat.category}
                  </span>
                  <span className="text-xs font-bold text-[#133829] tabular-nums">
                    {cat.sharePct.toFixed(1)}% ({formatCount(cat.count)})
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EAF0EC]">
                  <div
                    className="h-full rounded-full bg-[#133829]"
                    style={{ width: `${Math.min(100, Math.max(4, cat.sharePct))}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-[#53645C] tabular-nums">
                  <span>Urgent RED: {cat.urgentRatePct.toFixed(1)}%</span>
                  <span>OTC Self-Med: {cat.otcRatePct.toFixed(1)}%</span>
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
      aria-label="Inter-Division Specialist Travel Gap"
      className="rounded-3xl border border-[#E4EAE6] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EAF0EC] text-[#133829]">
            <Building2 className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[#111815]">
              Inter-Division Specialist Travel Gap
            </h2>
            <p className="text-xs text-[#53645C]">
              Home division vs searched division for specialist referrals
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#EAF0EC] px-3 py-1 text-xs font-semibold text-[#133829] tabular-nums">
          {rows.filter((r) => r.isOutOfDivision).length} outbound corridors
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-[#D5DFDA] bg-[#F4F6F4] p-5 text-sm text-[#53645C]">
          No specialist travel corridors meet the current privacy threshold (k
          &gt;= {snapshot.meta.minGroupSize}) for this division filter.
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
                className={`rounded-2xl border p-3.5 ${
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
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#133829] border border-[#E4EAE6]">
                      {row.specialty}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs tabular-nums">
                    <span className="font-bold text-[#111815]">
                      {formatCount(row.searchCount)} searches
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        row.isOutOfDivision
                          ? 'bg-[#FBF0D1] text-[#B46914]'
                          : 'bg-[#DFF5E8] text-[#157F4B]'
                      }`}
                    >
                      {row.isOutOfDivision
                        ? `${row.outOfDivisionSharePct.toFixed(1)}% outbound`
                        : 'Local hub'}
                    </span>
                  </div>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EAF0EC]">
                  <div
                    className={`h-full rounded-full ${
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
