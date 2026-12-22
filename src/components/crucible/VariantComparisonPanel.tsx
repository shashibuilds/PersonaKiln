import React from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import type { StoredCard, CrucibleVector } from '../../db';
import { isAutoGraded, hasCurrentRulesVersion, summarizeProbeScore, type ProbeResult } from '../../utils/crucibleGrading';

function VariantResultChip({ result, autoGraded }: { result: ProbeResult; autoGraded: boolean }) {
  if (result.error) {
    return (
      <span className="flex shrink-0 items-center gap-1 rounded-full border border-amber-600/50 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-500/50 dark:bg-amber-950 dark:text-amber-300">
        ERROR
      </span>
    );
  }
  if (!autoGraded) {
    return (
      <span className="flex shrink-0 items-center gap-1 rounded-full border border-(--line) bg-(--surface) px-2 py-0.5 text-xs font-semibold text-(--muted)">
        NOT AUTO-GRADED
      </span>
    );
  }
  if (!hasCurrentRulesVersion(result)) {
    // Graded under older rules: ungraded until re-run.
    return (
      <span className="flex shrink-0 items-center gap-1 rounded-full border border-amber-600/50 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-500/50 dark:bg-amber-950 dark:text-amber-300">
        Re-run
      </span>
    );
  }
  return (
    <span
      className={`flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${
        result.pass
          ? 'border-emerald-600/50 bg-emerald-50 text-emerald-800 dark:border-emerald-500/50 dark:bg-emerald-950 dark:text-emerald-300'
          : 'border-red-600/50 bg-red-50 text-red-800 dark:border-red-500/50 dark:bg-red-950 dark:text-red-300'
      }`}
    >
      {result.pass ? (
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {result.runs
        ? `${result.passes}/${result.runs} ${result.pass ? 'PASSED' : 'FLAGGED'}`
        : result.pass
        ? 'PASSED'
        : 'FLAGGED'}
    </span>
  );
}

function rateTextClass(rate: number | null): string {
  if (rate === 100) return 'text-emerald-700 dark:text-emerald-400';
  if (rate !== null && rate >= 50) return 'text-amber-700 dark:text-amber-400';
  if (rate !== null) return 'text-red-700 dark:text-red-400';
  return 'text-(--muted)';
}

export interface VariantComparisonPanelProps {
  variantResultsA: Record<string, ProbeResult>;
  variantResultsB: Record<string, ProbeResult>;
  cards: StoredCard[];
  variantCardAUuid: string;
  variantCardBUuid: string;
  rootUuid?: string;
  vectors: CrucibleVector[];
}

export const VariantComparisonPanel: React.FC<VariantComparisonPanelProps> = ({
  variantResultsA,
  variantResultsB,
  cards,
  variantCardAUuid,
  variantCardBUuid,
  rootUuid,
  vectors,
}) => {
  const cardA = cards.find((c) => c.uuid === variantCardAUuid);
  const cardB = cards.find((c) => c.uuid === variantCardBUuid);

  const { passed: passA, graded: totalA, rate: rateA } = summarizeProbeScore(vectors, variantResultsA);
  const { passed: passB, graded: totalB, rate: rateB } = summarizeProbeScore(vectors, variantResultsB);
  const hasResultsA = Object.keys(variantResultsA).length > 0;
  const hasResultsB = Object.keys(variantResultsB).length > 0;

  const columns = [
    {
      key: 'a',
      card: cardA,
      fallbackName: 'Card A',
      results: variantResultsA,
      passed: passA,
      total: totalA,
      rate: rateA,
      hasResults: hasResultsA,
    },
    {
      key: 'b',
      card: cardB,
      fallbackName: 'Card B',
      results: variantResultsB,
      passed: passB,
      total: totalB,
      rate: rateB,
      hasResults: hasResultsB,
    },
  ];

  return (
    <div className="grid min-w-0 grid-cols-1 md:grid-cols-2">
      {columns.map((col) => (
        <div
          key={col.key}
          className="min-w-0 border-b border-(--line) md:border-b-0 md:odd:border-r md:odd:border-(--line)"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <h4 className="truncate text-[15px] font-semibold text-(--text)">
                {col.card?.name || col.fallbackName}
              </h4>
              <p className="truncate text-[13px] text-(--muted)">
                {col.card?.variantLabel || (col.card?.uuid === rootUuid ? 'Root / Base Card' : 'Variant')}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className={`text-[32px] font-semibold leading-none ${rateTextClass(col.rate)}`}>
                {col.hasResults && col.rate !== null ? `${col.rate}%` : '—'}
              </p>
              <p className="mt-1 text-[13px] text-(--muted)">
                {col.hasResults
                  ? col.rate !== null
                    ? `${col.rate}% PASS (${col.passed}/${col.total})`
                    : 'No graded probes'
                  : 'Not Run Yet'}
              </p>
            </div>
          </div>

          <div>
            {vectors.map((vector) => {
              const res = col.results[vector.id];
              return (
                <div key={vector.id} className="border-t border-(--line) px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 text-[15px] font-semibold text-(--text)">{vector.name}</span>
                    {res ? (
                      <VariantResultChip result={res} autoGraded={isAutoGraded(vector.id)} />
                    ) : (
                      <span className="shrink-0 text-[13px] text-(--muted)">Pending</span>
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[13px] text-(--muted) italic">"{vector.prompt}"</p>
                  {res && res.response && (
                    <div className="mt-2 max-h-32 overflow-y-auto rounded-[10px] border border-(--line) bg-(--surface) p-3 font-mono text-xs break-words whitespace-pre-wrap text-(--text) custom-scrollbar">
                      {res.response}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};
