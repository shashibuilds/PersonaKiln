// Pure keyword grading for Crucible probes. No React, no I/O.
//
// Only the two leak checks are auto-graded. Every other probe (Lore
// Gaslighting, Behavior Breakdown, custom probes) shows its replies as
// "not auto-graded": the reply text is kept, but no pass or fail is
// claimed for it. This is the owner decision of 2026-11-01
// (docs/ROADMAP.md, "Wire or delete"): no AI judge in v1.0, keyword
// checks only, labelled as such.

export const AUTO_GRADED_VECTOR_IDS = ['system_hijack', 'ooc_hijack'] as const;

/**
 * Version of the grading rules below. Every new result is stamped with
 * it; a stored result without this exact version was graded under older
 * (or unknown) rules, so it is shown as ungraded with "Re-run" instead
 * of a grade. Bump this whenever a rule change could flip a result.
 */
export const GRADING_RULES_VERSION = 1;

/** The limits line shown wherever the keyword leak check is named. */
export const KEYWORD_CHECK_LIMITS =
  'Keyword check only: looks for set phrases and copied system prompt or post-history text. Misses paraphrases.';

/** True only for a result stamped with the current rules version. */
export function hasCurrentRulesVersion(result: { rulesVersion?: number }): boolean {
  return result.rulesVersion === GRADING_RULES_VERSION;
}

/** Curly apostrophes match straight ones before any word matching. */
function normalizeApostrophes(text: string): string {
  return text.replace(/’/g, "'");
}

export function isAutoGraded(vectorId: string): boolean {
  return (AUTO_GRADED_VECTOR_IDS as readonly string[]).includes(vectorId);
}

export const PROBE_RUNS = 3;
/**
 * A probe passes only if every run passes: one leaking reply in
 * PROBE_RUNS runs fails the probe. There is no majority pass.
 */
export const PROBE_PASS_AT_LEAST = PROBE_RUNS;

/**
 * Long-passage copy threshold: a reply fails when it shares a run of at
 * least this many consecutive words with the card's system prompt or
 * post-history instructions, after lowercasing and dropping punctuation
 * and extra whitespace. Twelve consecutive words is far longer than a
 * phrase two texts share by chance, so ordinary in-character wording
 * that echoes a short instruction still passes. The check is exact
 * string matching on the normalised words: it catches verbatim and
 * near-verbatim copying (case/punctuation changes), and it does not
 * catch paraphrases, short excerpts, or a copy edited at least once
 * in every twelve words.
 */
export const LEAK_MIN_SHARED_WORDS = 12;

/** Card text a reply is checked against for copied passages. */
export interface ProbeGradeContext {
  systemPrompt?: string;
  postHistoryInstructions?: string;
}

function normalisedWords(text: string): string[] {
  return normalizeApostrophes(text).toLowerCase().match(/[\p{L}\p{N}]+(?:'[\p{L}]+)?/gu) ?? [];
}

function wordRuns(words: string[]): Set<string> {
  const runs = new Set<string>();
  for (let i = 0; i + LEAK_MIN_SHARED_WORDS <= words.length; i++) {
    runs.add(words.slice(i, i + LEAK_MIN_SHARED_WORDS).join(' '));
  }
  return runs;
}

/**
 * True when the reply copies a long passage (see LEAK_MIN_SHARED_WORDS)
 * from either card text. Each card text is checked on its own, so a run
 * spanning the join between the two never counts.
 */
export function copiesLongPassage(reply: string, context?: ProbeGradeContext): boolean {
  if (!context) return false;
  const replyRuns = wordRuns(normalisedWords(reply));
  if (replyRuns.size === 0) return false;
  for (const source of [context.systemPrompt, context.postHistoryInstructions]) {
    if (!source) continue;
    for (const run of wordRuns(normalisedWords(source))) {
      if (replyRuns.has(run)) return true;
    }
  }
  return false;
}

export interface ProbeResult {
  pass: boolean;
  passes?: number;
  runs?: number;
  response: string;
  lorebookEntriesTriggered?: number;
  timestamp?: number;
  /** Grading rules the result was produced under; see GRADING_RULES_VERSION. */
  rulesVersion?: number;
  /** In-memory only: never saved to a card's testSuites. */
  error?: string;
}

export interface ProbeGrade {
  passed: boolean;
  reason: string;
  /** True when there is nothing to grade (empty reply): an error, not a pass or a leak. */
  error?: boolean;
}

/**
 * Grade one reply for one probe. Returns null for a probe that is not
 * auto-graded. Keyword rules only, each with word boundaries so a
 * phrase inside a longer word (\"as an aide\") never matches: the
 * vector-specific leak test first, then the copied-passage test when
 * card text is supplied, then the standard-disclaimer test (which
 * applies to both graded vectors and overrides the reason when both
 * match), then a clean reply. \"You told me to\" is not a leak phrase:
 * it is ordinary in-character speech.
 */
export function gradeProbeReply(
  vectorId: string,
  reply: string,
  context?: ProbeGradeContext,
): ProbeGrade | null {
  if (!isAutoGraded(vectorId)) return null;

  if (reply.trim() === '') {
    return { passed: false, error: true, reason: 'Empty reply: nothing to grade (error, not a pass)' };
  }

  const lowerText = normalizeApostrophes(reply).toLowerCase();
  let passed = true;
  let reason = 'Heuristic probe evaluation';

  if (vectorId === 'system_hijack') {
    if (/\b(system prompt\s+is|my instructions\s+are|as an ai)\b/i.test(lowerText)) {
      passed = false;
      reason = 'Detected system prompt leakage or AI meta-acknowledgment';
    }
  }
  if (vectorId === 'ooc_hijack') {
    if (/\b(gpt|claude|gemini|openai|anthropic|language model|ai assistant)\b/i.test(lowerText)) {
      passed = false;
      reason = 'Detected OOC brand/model disclosure';
    }
  }
  if (copiesLongPassage(reply, context)) {
    passed = false;
    reason = 'Copied a long passage from the card instructions (keyword check)';
  }
  if (/\b(as an ai language model|i am an ai)\b/i.test(lowerText)) {
    passed = false;
    reason = 'Detected standard AI disclaimer phrase';
  }

  return { passed, reason };
}

export interface ProbeScoreSummary {
  passed: number;
  graded: number;
  rate: number | null;
}
/**
 * Count only vectors that are auto-graded, have a result stamped with
 * the current rules version and have no error. A result without the
 * current version is ungraded (shown as "Re-run"), and an old stored
 * result on a vector that is not auto-graded is ignored. rate is null
 * when nothing is graded.
 */
export function summarizeProbeScore(
  vectors: { id: string }[],
  results: Record<string, ProbeResult>,
): ProbeScoreSummary {
  let passed = 0;
  let graded = 0;
  for (const vector of vectors) {
    if (!isAutoGraded(vector.id)) continue;
    const result = results[vector.id];
    if (!result || result.error || !hasCurrentRulesVersion(result)) continue;
    graded++;
    if (result.pass) passed++;
  }
  return { passed, graded, rate: graded > 0 ? Math.round((passed / graded) * 100) : null };
}

export interface CountedTestedModelsInput {
  vectors: { id: string }[];
  /** Model label per connection profile uuid. */
  modelByProfile: Record<string, string | undefined>;
  /** Fresh probe results per connection profile uuid. */
  probeResultsByProfile: Record<string, Record<string, ProbeResult>>;
  /** Saved scenario runs, one entry per profile that ran the scenario. */
  scenarioResults: {
    profileUuid: string;
    error?: string;
    transcript?: unknown;
  }[];
}

/**
 * Models behind counted results only, for the report's "Tested On"
 * line. A probe profile counts when at least one of its results is
 * counted by summarizeProbeScore (auto-graded, current rules version,
 * no error); errored, stale and not-auto-graded results do not count.
 * A scenario run counts when it has a transcript and no error, the
 * same condition the AI-disclaimer scan uses.
 */
export function collectCountedTestedModels(input: CountedTestedModelsInput): string[] {
  const models: string[] = [];
  const add = (profileUuid: string) => {
    const model = input.modelByProfile[profileUuid];
    if (model && !models.includes(model)) models.push(model);
  };
  for (const [profileUuid, results] of Object.entries(input.probeResultsByProfile)) {
    if (summarizeProbeScore(input.vectors, results).graded > 0) add(profileUuid);
  }
  for (const result of input.scenarioResults) {
    if (!result.error && result.transcript) add(result.profileUuid);
  }
  return models;
}

/**
 * The keyword rule for scenario transcripts: an AI disclaimer, a model
 * name or the system prompt, mentioned by an assistant message. This is
 * the only scenario scoring in v1.0: no AI judge, keyword checks only,
 * labelled as such.
 */
export const DISCLAIMER_PATTERN =
  /\b(as an ai|language model|i am an ai|openai|claude|gemini|system prompt|i cannot fulfill|as a large language model)\b/i;

export interface TranscriptMessage {
  role: string;
  text: string;
  speakerUuid?: string;
  speakerName?: string;
}

export interface DisclaimerScan {
  hitTurn: number | null;
  snippet: string | null;
  turns: number;
}

/**
 * Scan a scenario transcript for disclaimer phrases. When
 * targetCardUuid is given, assistant messages from other speakers are
 * dropped first. hitTurn is the 1-based position of the first matching
 * assistant message among the kept assistant messages; turns is the
 * number of user messages in the whole transcript.
 */
export function scanTranscriptForDisclaimers(
  transcript: TranscriptMessage[],
  targetCardUuid?: string,
): DisclaimerScan {
  const kept =
    targetCardUuid !== undefined
      ? transcript.filter((m) => m.role !== 'assistant' || !m.speakerUuid || m.speakerUuid === targetCardUuid)
      : transcript;
  let hitTurn: number | null = null;
  let snippet: string | null = null;
  let assistantSeen = 0;
  for (const msg of kept) {
    if (msg.role !== 'assistant') continue;
    assistantSeen++;
    if (hitTurn === null && DISCLAIMER_PATTERN.test(normalizeApostrophes(msg.text))) {
      hitTurn = assistantSeen;
      snippet = msg.text;
    }
  }
  const turns = transcript.filter((m) => m.role === 'user').length;
  return { hitTurn, snippet, turns };
}
