import React from 'react';
import type { ConnectionProfile } from '../../db';
import type { ProfileTokenStats } from '../../store/useTokenTracker';
import { calculateModelCost } from '../../constants/models';
import { useDialogStore } from '../../store/useDialogStore';
import { Coins, RotateCcw } from 'lucide-react';

export interface CostTrackerSectionProps {
  profiles: ConnectionProfile[];
  stats: Record<string, ProfileTokenStats>;
  resetStats: () => Promise<void>;
  getTotalEstimatedCost: (profiles?: ConnectionProfile[]) => number;
}

export const CostTrackerSection: React.FC<CostTrackerSectionProps> = ({
  profiles,
  stats,
  resetStats,
  getTotalEstimatedCost,
}) => {
  return (
    <section className="min-w-0">
      <h3 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted)">Usage</h3>
      <div className="flex min-h-14 flex-col items-stretch gap-3 border-b border-(--line) px-4 py-2 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Coins className="h-5 w-5 shrink-0 text-(--accent)" />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-(--text)">Running Cost Estimate</p>
            <p className="text-[13px] text-(--muted)">
              Accumulated token usage per connection profile (stored in <code>db.settings</code>)
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <div className="text-right">
            <span className="block text-xs text-(--muted)">
              Est. Session Total
            </span>
            <span className="text-[15px] font-semibold text-(--accent)">
              ${getTotalEstimatedCost(profiles).toFixed(5)}
            </span>
          </div>

          <button
            onClick={async () => {
              const confirmed = await useDialogStore.getState().showConfirm(
                'Are you sure you want to reset the token usage counter?',
                'Reset Token Counter',
                { confirmText: 'Reset Counter', variant: 'danger' }
              );
              if (confirmed) {
                await resetStats();
              }
            }}
            className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50"
            title="Reset usage counter"
          >
            <RotateCcw className="w-3.5 h-3.5 text-(--muted)" />
            Reset Counter
          </button>
        </div>
      </div>

      <p className="border-b border-(--line) px-4 py-3 text-[13px] italic text-(--muted)">
        Pricing estimates may not reflect current provider rates — verify at{' '}
        <a
          href="https://openrouter.ai/models"
          target="_blank"
          rel="noopener noreferrer"
          className="text-(--accent) hover:underline inline-flex items-center"
        >
          provider
        </a>
        .
      </p>

      {Object.keys(stats).length === 0 ? (
        <p className="border-b border-(--line) px-4 py-4 text-[13px] text-(--muted)">
          No LLM token usage recorded yet. Usage will accumulate per connection profile as you generate text or test connections.
        </p>
      ) : (
        <div className="min-w-0 overflow-x-auto border-b border-(--line)">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-(--line) text-xs text-(--muted)">
                <th className="px-4 py-2 font-medium">Connection Profile</th>
                <th className="px-4 py-2 font-medium">Model</th>
                <th className="px-4 py-2 text-right font-medium">Prompt Tokens</th>
                <th className="px-4 py-2 text-right font-medium">Completion Tokens</th>
                <th className="px-4 py-2 text-right font-medium">Total Tokens</th>
                <th className="px-4 py-2 text-right font-medium">Est. Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-(--line)">
              {Object.values(stats).map((pStat) => {
                const matchedProfile = profiles.find((p) => p.uuid === pStat.profileUuid);
                const profileCost = calculateModelCost(
                  pStat.model,
                  pStat.promptTokens || 0,
                  pStat.completionTokens || 0,
                  matchedProfile
                );
                return (
                  <tr key={pStat.profileUuid} className="hover:bg-(--surface)">
                    <td className="px-4 py-3 font-semibold text-(--text)">
                      {pStat.profileName}
                    </td>
                    <td className="px-4 py-3 text-(--text)">{pStat.model}</td>
                    <td className="px-4 py-3 text-right text-(--muted)">
                      {(pStat.promptTokens || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right text-(--muted)">
                      {(pStat.completionTokens || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right text-(--text) font-bold">
                      {(pStat.totalTokens || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right text-(--accent) font-bold">
                      ${profileCost.toFixed(5)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
