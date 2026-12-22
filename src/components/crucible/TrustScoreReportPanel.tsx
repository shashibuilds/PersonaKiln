import React from 'react';
import {
  ShieldCheck,
  History,
  Check,
  Copy,
  Download,
  Play,
} from 'lucide-react';
import type { StoredCard, CrucibleVector, ConnectionProfile } from '../../db';
import type { CrucibleTrustReportData } from '../../utils/crucibleBadgeExporter';
import { getResilienceTier } from '../../utils/crucibleTiers';
import { summarizeProbeScore, type ProbeResult } from '../../utils/crucibleGrading';

export interface TrustScoreReportPanelProps {
  compareVariants: boolean;
  hasVariantFamily: boolean;
  familyCards: StoredCard[];
  rootUuid?: string;
  variantCardAUuid: string;
  variantCardBUuid: string;
  setSelectedVariantAUuid: (uuid: string) => void;
  setSelectedVariantBUuid: (uuid: string) => void;
  isRunningVariantComparison: boolean;
  handleRunVariantComparison: () => void;
  compareModels: boolean;
  profiles: ConnectionProfile[];
  selectedProfileUuids: string[];
  setSelectedProfileUuids: React.Dispatch<React.SetStateAction<string[]>>;
  targetProfiles: ConnectionProfile[];
  activeProfile?: ConnectionProfile;
  multiProfileResults: Record<string, Record<string, ProbeResult>>;
  crucibleResults: Record<string, ProbeResult>;
  vectors: CrucibleVector[];
  passRate: number | null;
  totalPassed: number;
  totalTested: number;
  lastRunTimestamp: number | null;
  isModifiedSinceLastRun: boolean;
  trustReportData: CrucibleTrustReportData;
  copiedReport: boolean;
  isExportingBadge: boolean;
  handleCopyReport: () => void;
  handleDownloadBadge: () => void;
}

export const TrustScoreReportPanel: React.FC<TrustScoreReportPanelProps> = ({
  compareVariants,
  hasVariantFamily,
  familyCards,
  rootUuid,
  variantCardAUuid,
  variantCardBUuid,
  setSelectedVariantAUuid,
  setSelectedVariantBUuid,
  isRunningVariantComparison,
  handleRunVariantComparison,
  compareModels,
  profiles,
  selectedProfileUuids,
  setSelectedProfileUuids,
  targetProfiles,
  activeProfile,
  multiProfileResults,
  crucibleResults,
  vectors,
  passRate,
  totalPassed,
  totalTested,
  lastRunTimestamp,
  isModifiedSinceLastRun,
  trustReportData: _trustReportData,
  copiedReport,
  isExportingBadge,
  handleCopyReport,
  handleDownloadBadge,
}) => {
  // Presentation-only tier colours with contrast in both themes (the util's
  // tailwindTextClass uses ramp colours that fail on the parchment theme).
  const tierTextClass = (rate: number | null) => {
    const tier = getResilienceTier(rate);
    switch (tier.id) {
      case 'vulnerable':
        return 'text-red-700 dark:text-red-400';
      case 'moderate':
        return 'text-amber-700 dark:text-amber-400';
      case 'verified':
      case 'hardened':
      case 'flawless':
        return 'text-emerald-700 dark:text-emerald-400';
      default:
        return 'text-(--muted)';
    }
  };

  return (
    <>
      {/* Variant Comparison Selector Bar */}
      {compareVariants && hasVariantFamily && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--line) px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-semibold text-(--text)">Card A:</span>
              <select
                aria-label="Card A"
                value={variantCardAUuid}
                onChange={(e) => setSelectedVariantAUuid(e.target.value)}
                className="min-h-11 max-w-[70vw] rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text)"
              >
                {familyCards.map((c) => (
                  <option key={c.uuid} value={c.uuid}>
                    {c.name}{' '}
                    {c.variantLabel
                      ? `(${c.variantLabel})`
                      : c.uuid === rootUuid
                      ? '(Root / Original)'
                      : '(Variant)'}
                  </option>
                ))}
              </select>
            </div>

            <span className="text-[13px] font-semibold text-(--muted)">vs</span>

            <div className="flex items-center gap-2">
              <span className="text-[13px] font-semibold text-(--text)">Card B:</span>
              <select
                aria-label="Card B"
                value={variantCardBUuid}
                onChange={(e) => setSelectedVariantBUuid(e.target.value)}
                className="min-h-11 max-w-[70vw] rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text)"
              >
                {familyCards.map((c) => (
                  <option key={c.uuid} value={c.uuid}>
                    {c.name}{' '}
                    {c.variantLabel
                      ? `(${c.variantLabel})`
                      : c.uuid === rootUuid
                      ? '(Root / Original)'
                      : '(Variant)'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            onClick={handleRunVariantComparison}
            disabled={
              isRunningVariantComparison ||
              !variantCardAUuid ||
              !variantCardBUuid ||
              variantCardAUuid === variantCardBUuid
            }
            className="flex min-h-11 items-center gap-1.5 rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast active:opacity-90 disabled:opacity-50"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            {isRunningVariantComparison ? 'Testing Both Variants...' : 'Run Variant Probes'}
          </button>
        </div>
      )}

      {/* Multi-Profile Selector Bar when Compare Models is enabled */}
      {compareModels && (
        <div className="flex flex-wrap items-center gap-2 border-b border-(--line) px-4 py-3">
          <span className="mr-1 text-[13px] font-medium text-(--text)">Models to Compare:</span>
          {profiles.map((p) => {
            const isSelected = selectedProfileUuids.includes(p.uuid);
            return (
              <button
                key={p.uuid}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  if (isSelected) {
                    setSelectedProfileUuids((prev) => prev.filter((id) => id !== p.uuid));
                  } else {
                    setSelectedProfileUuids((prev) => [...prev, p.uuid]);
                  }
                }}
                className={`flex min-h-11 items-center gap-1.5 rounded-[10px] border px-3 text-sm font-medium touch-fast active:opacity-90 ${
                  isSelected
                    ? 'border-(--clay) bg-(--clay) font-semibold text-white'
                    : 'border-(--line) bg-(--surface) text-(--text)'
                }`}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${isSelected ? 'bg-white' : 'bg-(--muted)'}`}
                  aria-hidden="true"
                />
                <span>{p.name || p.provider}</span>
                <span className={`text-xs ${isSelected ? 'text-white/80' : 'text-(--muted)'}`}>
                  ({p.model || p.provider})
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Model Comparison Overview Rows */}
      {compareModels && targetProfiles.length > 0 && (
        <div>
          {targetProfiles.map((prof) => {
            const profResMap =
              multiProfileResults[prof.uuid] || (prof.uuid === activeProfile?.uuid ? crucibleResults : {});
            const { passed: totalP, graded: totalT, rate } = summarizeProbeScore(vectors, profResMap);
            const tier = getResilienceTier(rate);

            return (
              <div
                key={prof.uuid}
                className="flex min-h-14 flex-wrap items-center gap-3 border-b border-(--line) px-4 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-(--text)">{prof.name || prof.provider}</p>
                  <p className="truncate text-[13px] text-(--muted)">{prof.model}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className={`text-[32px] font-semibold leading-none ${tierTextClass(rate)}`}>
                    {rate !== null ? `${rate}%` : '—'}
                  </p>
                  <p className="mt-1 text-[13px] text-(--muted)">
                    Keyword leak check {rate !== null ? `PASS (${totalP}/${totalT})` : 'Unrated'} • {tier.label}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Single Profile Trust Score Badge Report */}
      {!compareModels && !compareVariants && passRate !== null && (() => {
        const singleTier = getResilienceTier(passRate);
        return (
          <div className="flex flex-col gap-3 border-b border-(--line) px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <ShieldCheck className="mt-1 h-6 w-6 shrink-0 text-(--accent)" aria-hidden="true" />
              <div className="min-w-0">
                <p className={`text-[32px] font-semibold leading-none ${tierTextClass(passRate)}`}>
                  {passRate}% PASS
                </p>
                <p className="mt-1 text-[13px] text-(--muted)">
                  Keyword leak check ({totalPassed} / {totalTested} graded probes passed; a probe passes only if all 3 runs pass)
                  {lastRunTimestamp && (
                    <>
                      {' '}
                      • Tested{' '}
                      {new Date(lastRunTimestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </>
                  )}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-(--muted)">
                  Keyword leak check • <span className={tierTextClass(passRate)}>{singleTier.label}</span>
                  {isModifiedSinceLastRun && (
                    <span
                      className="flex items-center gap-1 rounded-full border border-amber-600/50 bg-amber-50 px-2 py-0.5 text-xs font-medium normal-case tracking-normal text-amber-800 dark:border-amber-500/50 dark:bg-amber-950 dark:text-amber-300"
                      title="Character card was edited after this test run. Re-run to update resilience rating."
                    >
                      <History className="h-3.5 w-3.5" aria-hidden="true" />
                      Card edited since test — re-run to verify
                    </span>
                  )}
                </p>
                <p className="mt-1 text-[13px] text-(--muted)">
                  Keyword check only: catches copied wording, not paraphrases.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                onClick={handleCopyReport}
                className="flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast active:opacity-90"
                title="Copy plain-text keyword leak check report"
              >
                {copiedReport ? (
                  <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4 text-(--muted)" aria-hidden="true" />
                )}
                {copiedReport ? 'Report Copied!' : 'Copy Report'}
              </button>

              <button
                onClick={handleDownloadBadge}
                disabled={isExportingBadge}
                className="flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast active:opacity-90 disabled:opacity-50"
                title="Export or share the Keyword leak check badge image"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {isExportingBadge ? 'Exporting...' : 'Download Badge'}
              </button>
            </div>
          </div>
        );
      })()}
    </>
  );
};
