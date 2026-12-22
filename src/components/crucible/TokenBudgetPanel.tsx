import React from 'react';
import { BarChart3 } from 'lucide-react';

export interface TokenBudgetPanelProps {
  totalCardTokens: number;
  targetBudget: number;
  budgetPercentage: number;
  actualPromptTokens: number | null;
  descTokens: number;
  personalityTokens: number;
  scenarioTokens: number;
  firstMesTokens: number;
  systemPromptTokens: number;
  lorebookTokens: number;
}

export const TokenBudgetPanel: React.FC<TokenBudgetPanelProps> = ({
  totalCardTokens,
  targetBudget,
  budgetPercentage,
  actualPromptTokens,
  descTokens,
  personalityTokens,
  scenarioTokens,
  firstMesTokens,
  systemPromptTokens,
  lorebookTokens,
}) => {
  const breakdown = [
    { label: 'Description', tokens: descTokens, segmentClass: 'bg-(--clay)' },
    { label: 'Personality', tokens: personalityTokens, segmentClass: 'bg-(--clay)/70' },
    { label: 'Scenario', tokens: scenarioTokens, segmentClass: 'bg-(--clay)/45' },
    { label: 'First Message', tokens: firstMesTokens, segmentClass: 'bg-(--muted)' },
    { label: 'System Prompt', tokens: systemPromptTokens, segmentClass: 'bg-(--muted)/60' },
    { label: 'Lorebook Entries', tokens: lorebookTokens, segmentClass: 'bg-(--muted)/35' },
  ];

  return (
    <section aria-label="Token Budget Breakdown" className="min-w-0">
      <h3 className="flex items-center gap-2 px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted)">
        <BarChart3 className="h-4 w-4 text-(--accent)" aria-hidden="true" />
        Token Budget Breakdown
      </h3>

      {/* Budget summary + progress bar */}
      <div className="px-4 py-2">
        <p className="text-[32px] font-semibold leading-none text-(--text)">
          {totalCardTokens}
          <span className="text-[15px] font-medium text-(--muted)">
            {' '}
            / {targetBudget} tokens ({budgetPercentage}%)
          </span>
        </p>
        <p className="mt-1 text-[13px] text-(--muted)">
          Total Static Prompt Size
          {actualPromptTokens !== null && (
            <span className="text-emerald-700 dark:text-emerald-400"> | Actual API Usage: {actualPromptTokens}</span>
          )}
        </p>
        <div
          className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-(--line)"
          role="img"
          aria-label={`Token budget ${budgetPercentage}% of ${targetBudget} tokens used`}
        >
          {breakdown.map((item) => (
            <div
              key={item.label}
              style={{ width: `${(item.tokens / targetBudget) * 100}%` }}
              className={`${item.segmentClass} h-full`}
              title={`${item.label}: ${item.tokens}`}
            />
          ))}
        </div>
      </div>

      {/* Breakdown rows */}
      <div>
        {breakdown.map((item) => (
          <div key={item.label} className="flex min-h-14 items-center gap-3 border-b border-(--line) px-4 py-2">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.segmentClass}`} aria-hidden="true" />
            <span className="min-w-0 flex-1 text-[15px] font-semibold text-(--text)">{item.label}</span>
            <span className="shrink-0 text-[13px] text-(--muted)">{item.tokens} tokens</span>
          </div>
        ))}
      </div>
    </section>
  );
};
