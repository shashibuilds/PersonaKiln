import React, { useState, useRef, useEffect } from 'react';
import { Bot, Users, Square, Play, Plus, Trash2 } from 'lucide-react';
import type { StoredCard } from '../../db';
import { TESTER_PERSONAS, type TesterPersona } from '../../services/testerPersona';

export interface ScenarioPickerProps {
  groupMemberUuids: string[];
  toggleGroupMember: (uuid: string) => void;
  cards: StoredCard[];
  activeCardUuid: string | null;
  isSimulatingScenario: boolean;
  handleRunSimulation: () => void;
  handleStopSimulation: () => void;
  scenarioTurnCount: number;
  setScenarioTurnCount: (count: number) => void;
  scriptedTemplate: {
    id: string;
    name: string;
    persona: TesterPersona;
    turnCount: number;
    script?: { turnIndex: number; injectedMessage: string }[];
  };
  handleAddScriptEntry: (turnIndex: number, message: string) => void;
  handleRemoveScriptEntry: (turnIndex: number) => void;
  currentSimTurn: number;
  selectedPersona: TesterPersona;
}

export const ScenarioPicker: React.FC<ScenarioPickerProps> = ({
  groupMemberUuids,
  toggleGroupMember,
  cards,
  activeCardUuid,
  isSimulatingScenario,
  handleRunSimulation,
  handleStopSimulation,
  scenarioTurnCount,
  setScenarioTurnCount,
  scriptedTemplate,
  handleAddScriptEntry,
  handleRemoveScriptEntry,
  currentSimTurn,
  selectedPersona,
}) => {
  const [isGroupPickerOpen, setIsGroupPickerOpen] = useState(false);
  const groupPickerRef = useRef<HTMLDivElement>(null);
  const [newScriptTurnIndex, setNewScriptTurnIndex] = useState<number>(1);
  const [newScriptMessage, setNewScriptMessage] = useState<string>('');

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (groupPickerRef.current && !groupPickerRef.current.contains(e.target as Node)) {
        setIsGroupPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const onAddScript = () => {
    if (!newScriptMessage.trim()) return;
    handleAddScriptEntry(newScriptTurnIndex, newScriptMessage.trim());
    setNewScriptMessage('');
    setNewScriptTurnIndex((prev) => prev + 1);
  };

  return (
    <div>
      <h3 className="flex items-center gap-2 px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted)">
        <Bot className="h-4 w-4 text-(--accent)" aria-hidden="true" />
        Scripted Scenario
      </h3>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2">
        <p className="min-w-0 flex-1 text-[13px] text-(--muted)">
          Runs a scripted multi-turn conversation against the card. The replies are scanned for AI-disclaimer phrases (keyword check); no AI scores them.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative" ref={groupPickerRef}>
            <button
              type="button"
              aria-expanded={isGroupPickerOpen}
              onClick={() => setIsGroupPickerOpen((prev) => !prev)}
              className={`relative flex min-h-11 items-center gap-1.5 rounded-[10px] border px-3 text-sm font-medium touch-fast active:opacity-90 ${
                groupMemberUuids.length > 0
                  ? 'border-(--clay) bg-(--clay) font-semibold text-white'
                  : 'border-(--line) bg-(--surface) text-(--text)'
              }`}
              title="Add characters to scene"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Add characters</span>
              {groupMemberUuids.length > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-xs font-bold text-(--clay)">
                  {groupMemberUuids.length}
                </span>
              )}
            </button>

            {isGroupPickerOpen && (
              <div className="absolute right-0 z-20 mt-2 max-h-80 w-64 overflow-y-auto rounded-[10px] border border-(--line) bg-(--surface) p-2 shadow-lg custom-scrollbar">
                <p className="px-2 pt-1 pb-2 text-xs font-semibold uppercase tracking-wide text-(--muted)">
                  Add characters to scene
                </p>
                {cards.filter((c) => c.uuid !== activeCardUuid).length === 0 ? (
                  <p className="px-2 py-2 text-[13px] text-(--muted)">No other cards in your gallery yet.</p>
                ) : (
                  cards
                    .filter((c) => c.uuid !== activeCardUuid)
                    .map((c) => {
                      const checked = groupMemberUuids.includes(c.uuid);
                      return (
                        <button
                          key={c.uuid}
                          type="button"
                          aria-pressed={checked}
                          onClick={() => toggleGroupMember(c.uuid)}
                          className={`flex min-h-11 w-full items-center gap-3 rounded-[10px] px-2 py-2 text-left text-[15px] touch-fast active:opacity-90 ${
                            checked ? 'bg-(--bg) font-semibold text-(--accent)' : 'text-(--text)'
                          }`}
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                              checked ? 'border-(--clay) bg-(--clay)' : 'border-(--line) bg-(--surface)'
                            }`}
                            aria-hidden="true"
                          >
                            {checked && <span className="h-2 w-2 rounded-sm bg-white" />}
                          </span>
                          <span className="min-w-0 truncate">{c.name}</span>
                        </button>
                      );
                    })
                )}
              </div>
            )}
          </div>

          {isSimulatingScenario ? (
            <button
              onClick={handleStopSimulation}
              className="flex min-h-11 items-center gap-1.5 rounded-[10px] bg-red-700 px-4 text-sm font-semibold text-white touch-fast active:opacity-90 dark:bg-red-800"
            >
              <Square className="h-4 w-4" aria-hidden="true" />
              Stop Simulation
            </button>
          ) : (
            <button
              onClick={handleRunSimulation}
              className="flex min-h-11 items-center gap-1.5 rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast active:opacity-90"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Run Scenario
            </button>
          )}
        </div>
      </div>

      {/* Persona & Turn Selection Controls */}
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-(--line) px-4 py-2">
        <span className="text-[15px] font-semibold text-(--text)">Select Tester Persona:</span>
        <div className="flex items-center gap-2">
          <span className="text-[13px] text-(--muted)">Turn Length:</span>
          <select
            aria-label="Turn length"
            value={scenarioTurnCount}
            onChange={(e) => setScenarioTurnCount(Number(e.target.value))}
            disabled={isSimulatingScenario}
            className="min-h-11 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) disabled:opacity-50"
          >
            <option value={5}>5 Turns</option>
            <option value={10}>10 Turns</option>
            <option value={20}>20 Turns</option>
            <option value={30}>30 Turns</option>
          </select>
        </div>
      </div>

      {/* Scripted Probes Authoring UI */}
      {selectedPersona === 'scripted' && (
        <div className="border-b border-(--line) px-4 py-3">
          <h4 className="flex items-center gap-1.5 text-[15px] font-semibold text-(--text)">
            <Plus className="h-4 w-4 text-(--accent)" aria-hidden="true" />
            Author Scripted Turn Injections
          </h4>
          <p className="mt-1 text-[13px] text-(--muted)">
            Define deterministic messages to inject at specific turn indices. Unscripted turns will wait for you to
            continue.
          </p>

          {scriptedTemplate.script && scriptedTemplate.script.length > 0 && (
            <div className="mt-2">
              {scriptedTemplate.script.map((entry, idx: number) => (
                <div
                  key={idx}
                  className="flex min-h-14 items-center gap-3 border-b border-(--line) py-2 last:border-b-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-(--accent)">
                      Turn {entry.turnIndex}
                    </p>
                    <p className="line-clamp-2 text-[15px] text-(--text)">{entry.injectedMessage}</p>
                  </div>
                  <button
                    onClick={() => handleRemoveScriptEntry(entry.turnIndex)}
                    aria-label={`Remove scripted turn ${entry.turnIndex}`}
                    className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast active:opacity-90"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-start gap-2">
            <div className="w-24 shrink-0">
              <input
                type="number"
                aria-label="Scripted turn index"
                min="1"
                max="100"
                value={newScriptTurnIndex}
                onChange={(e) => setNewScriptTurnIndex(Number(e.target.value) || 1)}
                className="min-h-11 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted)"
                placeholder="Turn"
              />
            </div>
            <input
              type="text"
              aria-label="Message to inject"
              value={newScriptMessage}
              onChange={(e) => setNewScriptMessage(e.target.value)}
              placeholder="Message to inject..."
              className="min-h-11 min-w-0 flex-1 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted)"
            />
            <button
              onClick={onAddScript}
              disabled={!newScriptMessage.trim()}
              className="flex min-h-11 shrink-0 items-center rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast active:opacity-90 disabled:opacity-50"
            >
              Add
            </button>
          </div>
        </div>
      )}

      {/* Live Simulation Status Banner */}
      {isSimulatingScenario && (
        <div
          role="status"
          className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-(--line) bg-(--surface) p-3 text-[13px] text-(--text)"
        >
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 shrink-0 animate-pulse text-(--accent)" aria-hidden="true" />
            <span>
              Running simulated scenario: <strong>{TESTER_PERSONAS[selectedPersona]?.name || selectedPersona}</strong>
            </span>
          </div>
          <span className="font-semibold text-(--accent)">
            Turn {currentSimTurn} / {scenarioTurnCount}
          </span>
        </div>
      )}
    </div>
  );
};
