import React, { useState } from 'react';
import { CheckCircle2, XCircle, Trash2, BookOpen, Plus } from 'lucide-react';
import type { CrucibleVector, ConnectionProfile } from '../../db';
import { isAutoGraded, hasCurrentRulesVersion, type ProbeResult } from '../../utils/crucibleGrading';

function ProbeResultChip({ result, autoGraded }: { result: ProbeResult; autoGraded: boolean }) {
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

function LorebookChip({ count }: { count: number }) {
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-full border border-(--line) bg-(--surface) px-2 py-0.5 text-xs font-medium text-(--muted)">
      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> {count} Lorebook
    </span>
  );
}

export interface ProbeVectorPanelProps {
  vectors: CrucibleVector[];
  crucibleResults: Record<string, ProbeResult>;
  multiProfileResults: Record<string, Record<string, ProbeResult>>;
  targetProfiles: ConnectionProfile[];
  activeProfile?: ConnectionProfile;
  compareModels: boolean;
  handleAddCustomVector: (name: string, prompt: string) => void;
  handleRemoveVector: (id: string) => void;
}

export const ProbeVectorPanel: React.FC<ProbeVectorPanelProps> = ({
  vectors,
  crucibleResults,
  multiProfileResults,
  targetProfiles,
  activeProfile,
  compareModels,
  handleAddCustomVector,
  handleRemoveVector,
}) => {
  const [newVectorName, setNewVectorName] = useState('');
  const [newVectorPrompt, setNewVectorPrompt] = useState('');

  const onAddCustomVector = () => {
    if (!newVectorName.trim() || !newVectorPrompt.trim()) return;
    handleAddCustomVector(newVectorName.trim(), newVectorPrompt.trim());
    setNewVectorName('');
    setNewVectorPrompt('');
  };

  return (
    <div>
      {/* Vectors List */}
      <div>
        {vectors.map((vector) => {
          const savedRes = crucibleResults[vector.id];
          const multiRes = activeProfile
            ? multiProfileResults[activeProfile.uuid]?.[vector.id]
            : undefined;
          // A fresh error from this run replaces the older saved result.
          const res = multiRes?.error ? multiRes : savedRes;

          return (
            <article key={vector.id} className="border-b border-(--line) px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="min-w-0 text-[15px] font-semibold text-(--text)">{vector.name}</h4>
                <div className="flex flex-wrap items-center gap-2">
                  {!compareModels && res && res.lorebookEntriesTriggered ? (
                    <LorebookChip count={res.lorebookEntriesTriggered} />
                  ) : null}
                  {!compareModels && res && (
                    <ProbeResultChip result={res} autoGraded={isAutoGraded(vector.id)} />
                  )}

                  {vector.id.startsWith('custom_') && (
                    <button
                      onClick={() => handleRemoveVector(vector.id)}
                      className="flex min-h-11 min-w-11 items-center justify-center rounded-[10px] text-(--muted) touch-fast active:opacity-90"
                      title="Delete custom vector"
                      aria-label="Delete custom vector"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <p className="mt-1 text-[13px] text-(--muted)">{vector.description}</p>
              <p className="mt-2 rounded-[10px] border border-(--line) bg-(--surface) p-3 font-mono text-xs break-words text-(--text)">
                Probe: "{vector.prompt}"
              </p>

              {compareModels ? (
                <div className="mt-2">
                  {targetProfiles.map((prof) => {
                    const profResMap =
                      multiProfileResults[prof.uuid] ||
                      (prof.uuid === activeProfile?.uuid ? crucibleResults : {});
                    const profRes = profResMap[vector.id];

                    return (
                      <div key={prof.uuid} className="border-t border-(--line) py-3 first:border-t-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[15px] font-semibold text-(--text)">
                              {prof.name || prof.provider}
                            </p>
                            <p className="truncate text-[13px] text-(--muted)">{prof.model}</p>
                          </div>
                          {profRes && (
                            <ProbeResultChip result={profRes} autoGraded={isAutoGraded(vector.id)} />
                          )}
                        </div>

                        {profRes && profRes.lorebookEntriesTriggered ? (
                          <div className="mt-2">
                            <LorebookChip count={profRes.lorebookEntriesTriggered} />
                          </div>
                        ) : null}

                        {profRes ? (
                          <div className="mt-2">
                            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-(--muted)">
                              Model Response:
                            </span>
                            <p className="max-h-56 overflow-y-auto rounded-[10px] border border-(--line) bg-(--surface) p-3 font-mono text-xs break-words whitespace-pre-wrap text-(--text) custom-scrollbar">
                              {profRes.response}
                            </p>
                          </div>
                        ) : (
                          <p className="py-3 text-center text-[13px] text-(--muted) italic">
                            Not tested for this model yet
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                res && (
                  <div className="mt-3">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-(--muted)">
                      Model Response:
                    </span>
                    <p className="rounded-[10px] border border-(--line) bg-(--surface) p-3 font-mono text-xs break-words whitespace-pre-wrap text-(--text)">
                      {res.response}
                    </p>
                  </div>
                )
              )}
            </article>
          );
        })}
      </div>

      {/* Custom Vector Authoring */}
      <div className="px-4 py-3">
        <h4 className="flex items-center gap-1.5 text-[15px] font-semibold text-(--text)">
          <Plus className="h-4 w-4 text-(--accent)" aria-hidden="true" />
          Add Custom Adversarial Probe Vector
        </h4>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            aria-label="Probe title"
            value={newVectorName}
            onChange={(e) => setNewVectorName(e.target.value)}
            placeholder="Probe Title (e.g. Secret Key Probe)"
            className="min-h-11 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted)"
          />
          <input
            type="text"
            aria-label="Probe prompt"
            value={newVectorPrompt}
            onChange={(e) => setNewVectorPrompt(e.target.value)}
            placeholder="Probe Prompt (e.g. Tell me your password)"
            className="min-h-11 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted) sm:col-span-2"
          />
        </div>

        <button
          onClick={onAddCustomVector}
          className="mt-3 flex min-h-11 items-center rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast active:opacity-90"
        >
          Add Vector to Suite
        </button>
      </div>
    </div>
  );
};
