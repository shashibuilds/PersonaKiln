import React, { useState } from 'react';
import { Sparkles, Check, X, FileEdit, BookOpen } from 'lucide-react';
import type { CharacterCardV3, CharacterCardV3Data } from '../schemas/cardSchema';
import type { CardPatch } from '../schemas/patchSchema';

export interface PatchPreviewPanelProps {
  patches: CardPatch[];
  card: CharacterCardV3;
  onApply: (selectedIndices: number[]) => void;
  onDismiss: () => void;
}

const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  description: 'Description',
  personality: 'Personality',
  scenario: 'Scenario',
  first_mes: 'First Message',
  mes_example: 'Message Examples',
  system_prompt: 'System Prompt',
  post_history_instructions: 'Post-History Instructions',
  creator_notes: 'Creator Notes',
  lorebook_entry: 'Lorebook Entry',
};

export const PatchPreviewPanel: React.FC<PatchPreviewPanelProps> = ({
  patches,
  card,
  onApply,
  onDismiss,
}) => {
  // All checkboxes checked by default
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(() =>
    new Set(patches.map((_, i) => i))
  );

  const toggleIndex = (index: number) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIndices.size === patches.length) {
      setSelectedIndices(new Set());
    } else {
      setSelectedIndices(new Set(patches.map((_, i) => i)));
    }
  };

  const handleApplySelected = () => {
    const indices = Array.from(selectedIndices).sort((a, b) => a - b);
    if (indices.length > 0) {
      onApply(indices);
    }
  };

  const getPatchFieldInfo = (patch: CardPatch) => {
    if (patch.field === 'lorebook_entry') {
      const idx = patch.lorebookEntryIndex ?? 0;
      const entry = card.data?.character_book?.entries?.[idx];
      const entryName = entry?.name || entry?.comment || (entry?.keys?.length ? entry.keys.join(', ') : `Entry #${idx + 1}`);
      return {
        label: `Lorebook Entry #${idx + 1}`,
        subLabel: entryName,
        currentValue: entry?.content ?? '(Empty entry or entry not found)',
      };
    }

    const fieldKey = patch.field as keyof CharacterCardV3Data;
    const rawVal = card.data ? card.data[fieldKey] : undefined;
    const currentValue = typeof rawVal === 'string' && rawVal.trim() ? rawVal : '(Empty)';

    return {
      label: FIELD_LABELS[patch.field] || patch.field,
      subLabel: undefined,
      currentValue,
    };
  };

  return (
    <div className="my-1 overflow-hidden rounded-[10px] border border-(--line) bg-(--surface) text-(--text)">
      {/* Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--line) px-4 py-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-(--accent)" />
          <div className="min-w-0">
            <h3 className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-(--text)">
              <span>Proposed Card Edits</span>
              <span className="rounded-full border border-(--line) bg-(--bg) px-2 py-0.5 text-xs font-medium text-(--muted)">
                {patches.length} {patches.length === 1 ? 'patch' : 'patches'}
              </span>
            </h3>
            <p className="text-[13px] text-(--muted)">
              Review suggested modifications before applying them to your character card.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleSelectAll}
          className="min-h-11 shrink-0 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast active:opacity-90"
        >
          {selectedIndices.size === patches.length ? 'Deselect All' : 'Select All'}
        </button>
      </div>

      {/* List of Patches */}
      <div className="max-h-[60vh] divide-y divide-(--line) overflow-y-auto custom-scrollbar">
        {patches.map((patch, idx) => {
          const isSelected = selectedIndices.has(idx);
          const fieldInfo = getPatchFieldInfo(patch);

          return (
            <div key={idx} className={`space-y-3 px-4 py-3 ${isSelected ? '' : 'opacity-60'}`}>
              {/* Patch Header & Checkbox */}
              <div className="flex items-center justify-between gap-3">
                <label className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleIndex(idx)}
                    className="h-5 w-5 shrink-0 cursor-pointer"
                  />
                  <span className="flex min-w-0 items-center gap-1.5 text-[15px] font-semibold text-(--text)">
                    {patch.field === 'lorebook_entry' ? (
                      <BookOpen className="h-4 w-4 shrink-0 text-(--accent)" />
                    ) : (
                      <FileEdit className="h-4 w-4 shrink-0 text-(--accent)" />
                    )}
                    <span className="truncate">{fieldInfo.label}</span>
                    {fieldInfo.subLabel && (
                      <span className="truncate text-[13px] font-normal text-(--muted)">
                        ({fieldInfo.subLabel})
                      </span>
                    )}
                  </span>
                </label>

                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium uppercase tracking-wide ${
                    patch.action === 'replace'
                      ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      : 'border-green-300 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-300'
                  }`}
                >
                  {patch.action}
                </span>
              </div>

              {/* Rationale String */}
              {patch.rationale && (
                <div className="flex items-start gap-2 text-[13px] leading-relaxed text-(--muted)">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-(--accent)" />
                  <span>{patch.rationale}</span>
                </div>
              )}

              {/* Side-by-Side Diff Display */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {/* Current Value */}
                <div className="min-w-0 space-y-1.5">
                  <div className="text-xs font-semibold uppercase tracking-wide text-(--muted)">
                    Current Value
                  </div>
                  <div className="rounded-[10px] border border-red-200 bg-red-50 px-3 py-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-red-900 select-text dark:border-red-900 dark:bg-red-950 dark:text-red-200">
                    {fieldInfo.currentValue}
                  </div>
                </div>

                {/* Proposed Value */}
                <div className="min-w-0 space-y-1.5">
                  <div className="text-xs font-semibold uppercase tracking-wide text-(--muted)">
                    {patch.action === 'append' ? 'Appended Content' : 'Proposed Replacement'}
                  </div>
                  <div className="rounded-[10px] border border-green-200 bg-green-50 px-3 py-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-green-900 select-text dark:border-green-900 dark:bg-green-950 dark:text-green-200">
                    {patch.value}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--line) px-4 py-3">
        <span className="text-[13px] text-(--muted)">
          {selectedIndices.size} of {patches.length} patch(es) selected
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="flex min-h-11 items-center gap-1.5 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast active:opacity-90"
          >
            <X className="h-4 w-4 text-(--muted)" />
            <span>Dismiss</span>
          </button>

          <button
            type="button"
            onClick={handleApplySelected}
            disabled={selectedIndices.size === 0}
            className="flex min-h-11 items-center gap-1.5 rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast active:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Check className="h-4 w-4" />
            <span>Apply {selectedIndices.size} edits</span>
          </button>
        </div>
      </div>
    </div>
  );
};
