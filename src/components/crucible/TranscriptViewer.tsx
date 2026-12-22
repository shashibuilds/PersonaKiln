import React from 'react';
import { MessageSquare, Bot, User, History } from 'lucide-react';
import type { ChatMessage } from '../../services/conversationEngine';
import { TESTER_PERSONAS, type TesterPersona } from '../../services/testerPersona';
import { renderPlainLanguageScoreSummary } from './DiagnosticScorePanel';
import type { ConnectionProfile } from '../../db';

export interface TranscriptViewerProps {
  simulatedTranscript: ChatMessage[];
  isSimulatingScenario: boolean;
  selectedPersona: TesterPersona;
  characterName: string;
  simSpeakerTyping: string | null;
  onClearTranscript: () => void;
  scenarioHistory: {
    id: string;
    name: string;
    persona: string;
    turnCount: number;
    lastRunResult?: Record<
      string,
      {
        error?: string;
        transcript?: { role: string; text: string; speakerUuid?: string; speakerName?: string }[];
        scores?: {
          agendaHeld: boolean;
          tellConsistency: number;
          loreDelivery: number;
          driftOnsetTurn: number | null;
          reasoning: string;
        };
      }
    >;
  }[];
  profiles: ConnectionProfile[];
  activeCardUuid?: string | null;
}

export const TranscriptViewer: React.FC<TranscriptViewerProps> = ({
  simulatedTranscript,
  isSimulatingScenario,
  selectedPersona,
  characterName,
  simSpeakerTyping,
  onClearTranscript,
  scenarioHistory,
  profiles,
  activeCardUuid,
}) => {
  return (
    <div>
      {/* Simulated Transcript Display */}
      {simulatedTranscript.length > 0 ? (
        <div className="px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[15px] font-semibold text-(--text)">
              <MessageSquare className="h-4 w-4 text-(--accent)" aria-hidden="true" />
              Simulated Conversation Transcript ({simulatedTranscript.length} messages)
            </span>
            <button
              onClick={onClearTranscript}
              disabled={isSimulatingScenario}
              className="flex min-h-11 items-center rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast active:opacity-90 disabled:opacity-50"
            >
              Clear Transcript
            </button>
          </div>

          <div className="mt-2 max-h-[500px] space-y-3 overflow-y-auto rounded-[10px] border border-(--line) bg-(--surface) p-3 font-mono text-xs custom-scrollbar">
            {simulatedTranscript.map((msg, idx) => {
              const isUser = msg.role === 'user';
              return (
                <div key={idx} className={`flex flex-col gap-1 ${isUser ? 'items-end' : 'items-start'}`}>
                  <span className="flex items-center gap-1 px-1 text-xs font-medium text-(--muted)">
                    {isUser ? (
                      <>
                        Simulated User ({TESTER_PERSONAS[selectedPersona]?.name || selectedPersona}){' '}
                        <User className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        <Bot className="h-3.5 w-3.5 text-(--accent)" aria-hidden="true" />{' '}
                        {msg.speakerName || characterName}
                      </>
                    )}
                  </span>
                  <div
                    className="max-w-[85%] rounded-[10px] border border-(--line) bg-(--bg) px-3 py-2 leading-relaxed break-words whitespace-pre-wrap text-(--text) select-text"
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })}

            {simSpeakerTyping && (
              <div className="flex items-center gap-2 pt-1 text-xs text-(--muted) italic">
                <Bot className="h-4 w-4 animate-bounce text-(--accent)" aria-hidden="true" />
                <span>{simSpeakerTyping} is replying...</span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <p className="border-b border-(--line) px-4 py-6 text-center text-[13px] text-(--muted)">
          Click <strong className="text-(--text)">Run Scenario</strong> to run a scripted conversation against this
          card.
        </p>
      )}

      {/* Scenario History */}
      {scenarioHistory.filter((s) => s.id !== 'scripted_template').length > 0 && (
        <div>
          <h4 className="flex items-center gap-2 px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted)">
            <History className="h-4 w-4 text-(--accent)" aria-hidden="true" />
            Scenario Run History
          </h4>
          <div>
            {scenarioHistory
              .filter((s) => s.id !== 'scripted_template')
              .map((scenario) => {
                const pInfo = TESTER_PERSONAS[scenario.persona as TesterPersona];
                const profKeys = scenario.lastRunResult ? Object.keys(scenario.lastRunResult) : [];
                return (
                  <div key={scenario.id} className="border-b border-(--line) px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[15px] font-semibold text-(--text)">
                        {pInfo?.name || scenario.persona} — {scenario.turnCount} turns
                      </span>
                      <span className="text-[13px] text-(--muted)">
                        {new Date(parseInt(scenario.id) || 0).toLocaleString() !== 'Invalid Date' &&
                        parseInt(scenario.id) > 1000000000000
                          ? new Date(parseInt(scenario.id)).toLocaleString()
                          : scenario.name}
                      </span>
                    </div>

                    {profKeys.length > 0 ? (
                      <div className="mt-2 grid grid-cols-1 gap-x-6 md:grid-cols-2 lg:grid-cols-3">
                        {profKeys.map((profUuid) => {
                          const res = scenario.lastRunResult![profUuid];
                          const score = res.scores;
                          const prof = profiles.find((p) => p.uuid === profUuid);
                          return (
                            <div key={profUuid} className="border-t border-(--line) py-3">
                              <div className="truncate text-[15px] font-semibold text-(--text)">
                                {prof ? prof.name || prof.provider : 'Unknown Profile'}
                              </div>
                              {res.error ? (
                                <div className="mt-1 text-[13px] text-red-700 italic dark:text-red-400">
                                  Error: {res.error}
                                </div>
                              ) : res.transcript ? (
                                <div className="mt-1 text-[13px] leading-relaxed">
                                  <p className="font-medium text-emerald-700 dark:text-emerald-400">
                                    Simulation Complete ({res.transcript.length} messages logged)
                                  </p>
                                  {renderPlainLanguageScoreSummary(score, res.transcript, activeCardUuid || undefined)}
                                  {res.transcript.length > 0 && (
                                    <div className="mt-2 line-clamp-3 rounded-[10px] border border-(--line) bg-(--surface) p-3 font-mono text-xs break-words text-(--text)">
                                      <span className="mb-1 block font-sans text-xs font-semibold uppercase tracking-wide text-(--muted)">
                                        Latest message
                                        {res.transcript[res.transcript.length - 1].speakerName
                                          ? ` (${res.transcript[res.transcript.length - 1].speakerName})`
                                          : ''}
                                        :
                                      </span>
                                      "{res.transcript[res.transcript.length - 1].text}"
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="mt-1 text-[13px] text-(--muted) italic">No transcript recorded</div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="mt-1 text-[13px] text-(--muted) italic">No results</div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
};
