import React from 'react';
import { BookOpen, Zap, Check } from 'lucide-react';
import type { scanLorebook } from '../../utils/lorebookScan';

export interface LorebookSimulatorPanelProps {
  simulatorInput: string;
  setSimulatorInput: (input: string) => void;
  simulatedLorebookResults: ReturnType<typeof scanLorebook>['activatedEntries'];
}

export const LorebookSimulatorPanel: React.FC<LorebookSimulatorPanelProps> = ({
  simulatorInput,
  setSimulatorInput,
  simulatedLorebookResults,
}) => {
  return (
    <section aria-label="Lorebook Keyword Simulator">
      <h3 className="flex items-center gap-2 px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted)">
        <BookOpen className="h-4 w-4 text-(--accent)" aria-hidden="true" />
        Lorebook Keyword Simulator
      </h3>
      <p className="px-4 py-1 text-[13px] text-(--muted)">
        Paste a sample user message or context string below to see exactly which lorebook entries would activate.
      </p>

      <div className="px-4 py-2">
        <textarea
          aria-label="Sample chat text for lorebook simulation"
          className="h-24 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 py-2 text-base text-(--text) placeholder:text-(--muted)"
          placeholder="Type sample chat text here..."
          value={simulatorInput}
          onChange={(e) => setSimulatorInput(e.target.value)}
        />
      </div>

      <h4 className="px-4 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted)">
        Active Entries ({simulatedLorebookResults.length})
      </h4>
      {simulatedLorebookResults.length === 0 ? (
        <p className="border-b border-(--line) px-4 py-4 text-center text-[13px] text-(--muted)">
          {simulatorInput.trim().length === 0
            ? 'Waiting for input...'
            : 'No lorebook entries triggered for this input.'}
        </p>
      ) : (
        <div className="max-h-[400px] overflow-y-auto custom-scrollbar">
          {simulatedLorebookResults.map((res, i) => (
            <div key={i} className="border-b border-(--line) px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate text-[15px] font-semibold text-(--text)">
                  {res.entry.name || 'Untitled Entry'}
                </span>
                <span className="shrink-0 rounded-full border border-(--line) bg-(--surface) px-2 py-0.5 text-xs text-(--muted)">
                  Order: {res.order}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-[13px] text-(--muted)">{res.cleanContent}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {res.isConstant && (
                  <span className="flex items-center gap-1 rounded-full border border-(--line) bg-(--surface) px-2 py-0.5 text-xs font-medium text-(--accent)">
                    <Zap className="h-3 w-3" aria-hidden="true" /> Constant
                  </span>
                )}
                {res.matchedPrimaryKeys.map((k, j) => (
                  <span
                    key={`p-${j}`}
                    className="flex items-center gap-1 rounded-full border border-(--line) bg-(--surface) px-2 py-0.5 text-xs text-(--text)"
                  >
                    <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" aria-hidden="true" /> {k}
                  </span>
                ))}
                {res.matchedSecondaryKeys.map((k, j) => (
                  <span
                    key={`s-${j}`}
                    className="flex items-center gap-1 rounded-full border border-(--line) bg-(--surface) px-2 py-0.5 text-xs text-(--muted)"
                  >
                    <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" aria-hidden="true" /> {k}{' '}
                    (Secondary)
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
