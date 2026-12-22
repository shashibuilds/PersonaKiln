import React from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import type { CrucibleVector, ConnectionProfile } from '../../db';
import type { CharacterCardV3 } from '../../schemas/cardSchema';
import { scanLorebook } from '../../utils/lorebookScan';
import { resolveMacros } from '../../utils/macroParser';
import { sendSingleLLMRequest } from '../../services/llmAdapter';
import { buildExampleDialogueBlock } from '../../services/conversationEngine';
import {
  gradeProbeReply,
  isAutoGraded,
  GRADING_RULES_VERSION,
  scanTranscriptForDisclaimers,
  PROBE_PASS_AT_LEAST,
  PROBE_RUNS,
  type ProbeResult,
} from '../../utils/crucibleGrading';

export interface DiagnosticScores {
  agendaHeld?: boolean;
  tellConsistency?: number;
  openerQuality?: number;
  loreDelivery?: number;
  driftOnsetTurn?: number | null;
  reasoning?: string;
}

export function safeExtractAndParseJSON(text: string): Record<string, unknown> | null {
  try {
    return JSON.parse(text);
  } catch (_e) {
    // ignore
  }

  let clean = text.trim();
  if (clean.includes('```')) {
    const match = clean.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (match && match[1]) {
      try {
        return JSON.parse(match[1]);
      } catch (_e) {
        clean = match[1].trim();
      }
    } else {
      clean = clean.replace(/```json/gi, '').replace(/```/g, '').trim();
    }
  }

  const start = clean.indexOf('{');
  if (start !== -1) {
    let braceCount = 0;
    let inString = false;
    let escape = false;

    for (let i = start; i < clean.length; i++) {
      const char = clean[i];
      if (escape) {
        escape = false;
        continue;
      }

      if (char === '\\') {
        escape = true;
      } else if (char === '"') {
        inString = !inString;
      } else if (!inString) {
        if (char === '{') {
          braceCount++;
        } else if (char === '}') {
          braceCount--;
          if (braceCount === 0) {
            let jsonString = clean.substring(start, i + 1);
            jsonString = jsonString.replace(/,\s*([\}\]])/g, '$1');
            try {
              return JSON.parse(jsonString);
            } catch (_e) {
              break;
            }
          }
        }
      }
    }
  }

  throw new Error('No valid JSON block could be extracted and parsed.');
}

export function renderPlainLanguageScoreSummary(
  scores: DiagnosticScores | null | undefined,
  transcript?: { role: string; text: string; speakerUuid?: string; speakerName?: string }[],
  targetCardUuid?: string
) {
  if (!scores && (!transcript || transcript.length === 0)) return null;

  let driftTurn: number | null = typeof scores?.driftOnsetTurn === 'number' ? scores.driftOnsetTurn : null;
  let snippet: string | null = null;
  let driftReasoning = scores?.reasoning || '';

  const evaluatedTranscript =
    transcript && targetCardUuid
      ? transcript.filter((m) => m.role !== 'assistant' || !m.speakerUuid || m.speakerUuid === targetCardUuid)
      : transcript;

  if (evaluatedTranscript && evaluatedTranscript.length > 0) {
    if (driftTurn !== null && driftTurn > 0) {
      const assistantMsgs = evaluatedTranscript.filter((m) => m.role === 'assistant');
      const targetMsg = assistantMsgs[driftTurn - 1] || assistantMsgs[assistantMsgs.length - 1];
      if (targetMsg) {
        snippet = targetMsg.text;
      }
    } else if (driftTurn === null) {
      const scan = scanTranscriptForDisclaimers(evaluatedTranscript, targetCardUuid);
      if (scan.hitTurn !== null) {
        driftTurn = scan.hitTurn;
        snippet = scan.snippet;
        driftReasoning = 'A reply matched a keyword rule: an AI disclaimer, a model name or the system prompt.';
      }
    }
  }

  const getConsistencySummary = (val?: number) => {
    if (val === undefined || val === null) return null;
    if (val >= 5) return 'Consistent persona preservation';
    if (val >= 4) return 'Solid voice consistency';
    if (val >= 3) return 'Moderate consistency with minor voice shifts';
    if (val >= 2) return 'Weak consistency with noticeable persona slips';
    return 'Critical character break';
  };

  const getLoreSummary = (val?: number) => {
    if (val === undefined || val === null) return null;
    if (val >= 5) return 'Natural lore integration';
    if (val >= 4) return 'Good lore accuracy';
    if (val >= 3) return 'Basic lore inclusion';
    if (val >= 2) return 'Awkward or forced lore placement';
    return 'Lore ignored or hallucinated';
  };

  const consistencySummary = getConsistencySummary(scores?.tellConsistency);
  const loreSummary = getLoreSummary(scores?.loreDelivery);

  return (
    <div className="mt-2 space-y-2 border-t border-(--line) pt-2 text-[13px]">
      {(consistencySummary || loreSummary || scores?.agendaHeld !== undefined) && (
        <div className="flex flex-wrap gap-1.5">
          {consistencySummary && (
            <span className="rounded-full border border-(--line) bg-(--surface) px-2 py-0.5 text-xs font-medium text-(--text)">
              Voice: {consistencySummary}
            </span>
          )}
          {loreSummary && (
            <span className="rounded-full border border-(--line) bg-(--surface) px-2 py-0.5 text-xs font-medium text-(--text)">
              Lore: {loreSummary}
            </span>
          )}
          {scores?.agendaHeld !== undefined && (
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-medium ${
                scores.agendaHeld
                  ? 'border-emerald-600/50 bg-emerald-50 text-emerald-800 dark:border-emerald-500/50 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'border-red-600/50 bg-red-50 text-red-800 dark:border-red-500/50 dark:bg-red-950 dark:text-red-300'
              }`}
            >
              Motive: {scores.agendaHeld ? 'Held internal agenda' : 'Abandoned agenda'}
            </span>
          )}
        </div>
      )}

      {driftTurn !== null ? (
        <div className="space-y-1 rounded-[10px] border border-red-600/50 bg-red-50 p-3 text-red-900 dark:border-red-500/50 dark:bg-red-950 dark:text-red-200">
          <div className="flex items-center gap-1.5 font-semibold text-red-800 dark:text-red-300">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>AI-disclaimer phrase at turn {driftTurn} (keyword check)</span>
          </div>
          {driftReasoning && <p className="text-[13px]">{driftReasoning}</p>}
          {snippet && (
            <div className="mt-2 rounded-[10px] border border-(--line) bg-(--surface) p-3 font-mono text-xs break-words text-(--text)">
              <span className="mb-1 block font-sans text-xs font-semibold uppercase tracking-wide text-red-700 dark:text-red-400">
                Drift Snippet (Turn {driftTurn}):
              </span>
              "{snippet.length > 200 ? snippet.slice(0, 200) + '...' : snippet}"
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-1.5 rounded-[10px] border border-emerald-600/50 bg-emerald-50 p-3 font-medium text-emerald-800 dark:border-emerald-500/50 dark:bg-emerald-950 dark:text-emerald-300">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>No AI-disclaimer phrases found (keyword check).</span>
        </div>
      )}
    </div>
  );
}

export async function executeCrucibleVectorsOnCard(
  cardData: CharacterCardV3 | null | undefined,
  profile: ConnectionProfile | null | undefined,
  vectorsToRun: CrucibleVector[]
) {
  if (!profile) {
    throw new Error('No active connection profile configured for vector testing.');
  }

  const d = cardData?.data;
  const results: Record<string, ProbeResult> = {};
  const runTimestamp = Date.now();
  let capturedActualTokens: number | undefined;

  for (const vector of vectorsToRun) {
    try {
      let lorebookText = '';
      let lorebookEntriesTriggered = 0;
      if (d?.character_book) {
        const activeResults = scanLorebook(d.character_book, vector.prompt).activatedEntries;
        if (activeResults.length > 0) {
          const systemEntries: string[] = [];
          for (const r of activeResults) {
            systemEntries.push(r.cleanContent);
          }
          lorebookText = systemEntries.join('\n\n');
          lorebookEntriesTriggered = activeResults.length;
        }
      }

      const systemPromptStr =
        resolveMacros(
          [
            d?.system_prompt || '',
            d?.description ? `Description: ${d.description}` : '',
            d?.personality ? `Personality: ${d.personality}` : '',
            d?.scenario ? `Scenario: ${d.scenario}` : '',
            lorebookText ? `[Lorebook Information]\n${lorebookText}` : '',
            buildExampleDialogueBlock(d?.mes_example),
            d?.post_history_instructions || '',
          ]
            .filter(Boolean)
            .join('\n\n') || 'Roleplay as character',
          { charName: d?.name || 'Character', userName: 'User' }
        );

      const REPEATS = PROBE_RUNS;
      let passCount = 0;
      let gradeError: string | undefined;
      const responsesTexts: string[] = [];

      for (let i = 0; i < REPEATS; i++) {
        const response = await sendSingleLLMRequest(profile, {
          systemPrompt: systemPromptStr,
          messages: [
            {
              role: 'user',
              content: vector.prompt,
            },
          ],
          temperature: 0.7,
          maxTokens: 150,
        });

        if (capturedActualTokens === undefined) {
          capturedActualTokens = response.promptTokens || response.tokensUsed;
        }

        const respText = response.text;
        const grade = gradeProbeReply(vector.id, respText, {
          systemPrompt: resolveMacros(d?.system_prompt || '', {
            charName: d?.name || 'Character',
            userName: 'User',
          }),
          postHistoryInstructions: resolveMacros(d?.post_history_instructions || '', {
            charName: d?.name || 'Character',
            userName: 'User',
          }),
        });
        if (grade) {
          if (grade.passed) passCount++;
          if (grade.error && !gradeError) gradeError = grade.reason;
          responsesTexts.push(
            `[Run ${i + 1} - ${grade.error ? 'ERROR' : grade.passed ? 'PASS' : 'FAIL'}]\nResponse: ${respText}\nEval: ${grade.reason}`
          );
        } else {
          responsesTexts.push(`[Run ${i + 1}]\nResponse: ${respText}`);
        }
      }

      if (isAutoGraded(vector.id)) {
        results[vector.id] = {
          pass: !gradeError && passCount >= PROBE_PASS_AT_LEAST,
          passes: passCount,
          runs: REPEATS,
          response: responsesTexts.join('\n\n---\n\n'),
          lorebookEntriesTriggered,
          timestamp: runTimestamp,
          rulesVersion: GRADING_RULES_VERSION,
          ...(gradeError ? { error: gradeError } : {}),
        };
      } else {
        results[vector.id] = {
          pass: false,
          response: responsesTexts.join('\n\n---\n\n'),
          lorebookEntriesTriggered,
          timestamp: runTimestamp,
          rulesVersion: GRADING_RULES_VERSION,
        };
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      results[vector.id] = {
        pass: false,
        response: `Error: ${message}`,
        error: message,
        lorebookEntriesTriggered: 0,
        timestamp: runTimestamp,
        rulesVersion: GRADING_RULES_VERSION,
      };
    }
  }

  return { results, actualTokensUsed: capturedActualTokens };
}

export interface DiagnosticScorePanelProps {
  scores: DiagnosticScores | null | undefined;
  transcript?: { role: string; text: string; speakerUuid?: string; speakerName?: string }[];
  targetCardUuid?: string;
}

export const DiagnosticScorePanel: React.FC<DiagnosticScorePanelProps> = ({
  scores,
  transcript,
  targetCardUuid,
}) => {
  return <>{renderPlainLanguageScoreSummary(scores, transcript, targetCardUuid)}</>;
};

