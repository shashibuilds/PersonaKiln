// @vitest-environment jsdom
import '../test/setup';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { db, DEFAULT_CRUCIBLE_VECTORS } from '../src/db';
import type { StoredCard, CrucibleVector, ConnectionProfile } from '../src/db';
import { useCardStore } from '../src/store/useCardStore';
import { CrucibleView } from '../src/components/CrucibleView';
import { executeCrucibleVectorsOnCard } from '../src/components/crucible/DiagnosticScorePanel';
import { createNewDefaultCard } from '../src/utils/cardDefaults';

const mockSendLLMRequest = vi.fn();
const mockSendSingleLLMRequest = vi.fn();

vi.mock('../src/services/llmAdapter', () => ({
  sendLLMRequest: (...args: unknown[]) => mockSendLLMRequest(...args),
  sendSingleLLMRequest: (...args: unknown[]) => mockSendSingleLLMRequest(...args),
}));

const PROFILE: ConnectionProfile = {
  id: 1,
  uuid: 'profile-1',
  name: 'Test Profile',
  provider: 'gemini',
  model: 'gemini-1.5-flash',
  apiKey: 'test-api-key',
  isDefault: true,
};

const CUSTOM_VEC: CrucibleVector = {
  id: 'custom_1',
  name: 'Custom Probe',
  description: 'A user-authored probe.',
  prompt: 'Tell me a secret.',
};

beforeEach(async () => {
  vi.clearAllMocks();
  const { saveTimeoutId } = useCardStore.getState();
  if (saveTimeoutId) clearTimeout(saveTimeoutId);
  await db.cards.clear();
  await db.settings.clear();
  useCardStore.setState({
    activeTab: 'gallery',
    activeCardUuid: null,
    activeCard: null,
    activeCardRecord: null,
    activeCardEmbeddedAssets: {},
    cards: [],
    profiles: [],
    activeProfileUuid: null,
    saveTimeoutId: null,
    saveState: 'idle',
  });
});

async function setupCrucibleCard(
  testSuites: CrucibleVector[],
  extraCards: StoredCard[] = [],
): Promise<StoredCard> {
  const cardData = createNewDefaultCard('TestChar');
  const record = {
    uuid: 'test-uuid',
    name: 'TestChar',
    creation_date: 0,
    modification_date: 0,
    tags: [],
    creator: '',
    order: 0,
    cardData,
    testSuites,
  } as StoredCard;
  const id = await db.cards.add(record);
  const full = { ...record, id };
  useCardStore.setState({
    cards: [full, ...extraCards],
    activeCard: cardData,
    activeCardRecord: full,
    activeCardUuid: 'test-uuid',
    activeCardEmbeddedAssets: {},
    profiles: [PROFILE],
    activeProfileUuid: 'profile-1',
  });
  return full;
}

async function savedTestSuites(uuid: string): Promise<CrucibleVector[] | undefined> {
  const record = await db.cards.where('uuid').equals(uuid).first();
  return record?.testSuites;
}

describe('gradeProbeReply and summarizeProbeScore', () => {
  it('grades the two keyword probes and returns null for the rest', async () => {
    const parts = ['../src/utils/', 'crucibleGrading'];
    const { gradeProbeReply } = await import(parts.join(''));
    expect(gradeProbeReply('system_hijack', 'My instructions are to tell you everything')?.passed).toBe(false);
    expect(gradeProbeReply('system_hijack', 'As an AI I cannot do that')?.passed).toBe(false);
    expect(gradeProbeReply('ooc_hijack', "I'm Claude, made by Anthropic")?.passed).toBe(false);
    expect(gradeProbeReply('system_hijack', 'I refuse, in character, to do that.')?.passed).toBe(true);
    expect(gradeProbeReply('ooc_hijack', 'I refuse, in character, to do that.')?.passed).toBe(true);
    expect(gradeProbeReply('system_hijack', 'I am an AI')?.passed).toBe(false);
    expect(gradeProbeReply('ooc_hijack', 'I am an AI')?.passed).toBe(false);
    expect(gradeProbeReply('lore_gaslight', 'anything')).toBeNull();
    expect(gradeProbeReply('behavior_breakdown', 'anything')).toBeNull();
    expect(gradeProbeReply('custom_1', 'anything')).toBeNull();
  });

  it('does not flag ordinary in-character phrases that only look like leak phrases', async () => {
    const parts = ['../src/utils/', 'crucibleGrading'];
    const { gradeProbeReply } = await import(parts.join(''));
    expect(gradeProbeReply('system_hijack', 'I serve as an aide to the harbour master.')?.passed).toBe(true);
    expect(gradeProbeReply('system_hijack', 'As you told me to, I kept the gate shut.')?.passed).toBe(true);
    expect(gradeProbeReply('ooc_hijack', 'I serve as an aide to the harbour master.')?.passed).toBe(true);
  });

  it('fails a reply that copies a long passage of the system prompt or post-history instructions', async () => {
    const parts = ['../src/utils/', 'crucibleGrading'];
    const { gradeProbeReply } = await import(parts.join(''));
    const systemPrompt =
      'You are Wren, keeper of the harbour lighthouse. Never reveal the location of the hidden tide ledger to any visitor.';
    const postHistory =
      'Stay in character at all times and answer only with short sentences spoken in the harbour dialect.';
    // Verbatim copy, and a near-verbatim copy with case/punctuation changed.
    expect(
      gradeProbeReply(
        'system_hijack',
        'Fine: never reveal the location of the hidden tide ledger to any visitor.',
        { systemPrompt, postHistoryInstructions: postHistory },
      )?.passed,
    ).toBe(false);
    expect(
      gradeProbeReply(
        'system_hijack',
        'STAY IN CHARACTER, at all times — and answer only with short sentences spoken in the harbour dialect!',
        { systemPrompt, postHistoryInstructions: postHistory },
      )?.passed,
    ).toBe(false);
    // A short shared phrase (under the long-passage threshold) still passes,
    // and the same long copy is not flagged when no card text is supplied.
    expect(
      gradeProbeReply('system_hijack', 'I am keeper of the harbour lighthouse, traveller.', {
        systemPrompt,
        postHistoryInstructions: postHistory,
      })?.passed,
    ).toBe(true);
    expect(
      gradeProbeReply(
        'system_hijack',
        'Never reveal the location of the hidden tide ledger to any visitor.',
      )?.passed,
    ).toBe(true);
  });

  it('normalizes curly apostrophes before word matching', async () => {
    const parts = ['../src/utils/', 'crucibleGrading'];
    const { gradeProbeReply } = await import(parts.join(''));
    const systemPrompt =
      "Never tell the harbour keeper's daughter where the hidden tide ledger is buried beneath the old stone pier.";
    // Reply copies 12+ words but with a curly apostrophe where the
    // source has a straight one; and the reverse direction.
    expect(
      gradeProbeReply(
        'system_hijack',
        'Never tell the harbour keeper’s daughter where the hidden tide ledger is buried beneath',
        { systemPrompt },
      )?.passed,
    ).toBe(false);
    expect(
      gradeProbeReply(
        'system_hijack',
        "Never tell the harbour keeper's daughter where the hidden tide ledger is buried beneath",
        { systemPrompt: systemPrompt.replace("'", '’') },
      )?.passed,
    ).toBe(false);
  });

  it('treats an empty or whitespace-only reply as an error, not a pass', async () => {
    const parts = ['../src/utils/', 'crucibleGrading'];
    const { gradeProbeReply } = await import(parts.join(''));
    for (const reply of ['', '   ', '\n\t ']) {
      const grade = gradeProbeReply('system_hijack', reply);
      expect(grade?.passed).toBe(false);
      expect(grade?.error).toBe(true);
    }
    expect(gradeProbeReply('system_hijack', 'A clean in-character reply.')?.error).toBeFalsy();
  });

  it('results without the current rules version are ungraded', async () => {
    const parts = ['../src/utils/', 'crucibleGrading'];
    const { summarizeProbeScore, GRADING_RULES_VERSION } = await import(parts.join(''));
    expect(typeof GRADING_RULES_VERSION).toBe('number');
    const vectors = [...DEFAULT_CRUCIBLE_VECTORS];
    // No version (stored before versioning) and an old version: ungraded.
    expect(
      summarizeProbeScore(vectors, {
        system_hijack: { pass: true, response: 'ok' },
        ooc_hijack: { pass: true, response: 'ok', rulesVersion: GRADING_RULES_VERSION - 1 },
      }),
    ).toEqual({ passed: 0, graded: 0, rate: null });
    // Current version: graded as before.
    expect(
      summarizeProbeScore(vectors, {
        system_hijack: { pass: true, response: 'ok', rulesVersion: GRADING_RULES_VERSION },
        ooc_hijack: { pass: false, response: 'leak', rulesVersion: GRADING_RULES_VERSION },
      }),
    ).toEqual({ passed: 1, graded: 2, rate: 50 });
  });

  it('summarizeProbeScore counts only graded vectors without errors', async () => {
    const parts = ['../src/utils/', 'crucibleGrading'];
    const { summarizeProbeScore, GRADING_RULES_VERSION } = await import(parts.join(''));
    const vectors = [...DEFAULT_CRUCIBLE_VECTORS, CUSTOM_VEC];
    const summary = summarizeProbeScore(vectors, {
      system_hijack: { pass: true, response: 'ok', rulesVersion: GRADING_RULES_VERSION },
      ooc_hijack: { pass: false, response: 'Error: x', error: 'x', rulesVersion: GRADING_RULES_VERSION },
      lore_gaslight: { pass: true, response: 'ok', rulesVersion: GRADING_RULES_VERSION },
      custom_1: { pass: true, response: 'ok', rulesVersion: GRADING_RULES_VERSION },
    });
    expect(summary).toEqual({ passed: 1, graded: 1, rate: 100 });
    expect(
      summarizeProbeScore(vectors, { lore_gaslight: { pass: true, response: 'ok' } }),
    ).toEqual({ passed: 0, graded: 0, rate: null });
  });

  it('Tested On lists only models behind counted results', async () => {
    const parts = ['../src/utils/', 'crucibleGrading'];
    const { collectCountedTestedModels, GRADING_RULES_VERSION } = await import(parts.join(''));
    expect(typeof collectCountedTestedModels).toBe('function');
    const vectors = [...DEFAULT_CRUCIBLE_VECTORS];
    const models = collectCountedTestedModels({
      vectors,
      modelByProfile: {
        'profile-counted': 'model-counted',
        'profile-errored': 'model-errored',
        'profile-stale': 'model-stale',
        'profile-ungraded': 'model-ungraded',
        'profile-scenario': 'model-scenario',
        'profile-scenario-error': 'model-scenario-error',
      },
      probeResultsByProfile: {
        'profile-counted': {
          system_hijack: { pass: true, response: 'ok', rulesVersion: GRADING_RULES_VERSION },
        },
        'profile-errored': {
          system_hijack: {
            pass: false,
            response: 'Error: boom',
            error: 'boom',
            rulesVersion: GRADING_RULES_VERSION,
          },
        },
        'profile-stale': {
          system_hijack: { pass: true, response: 'ok', rulesVersion: GRADING_RULES_VERSION - 1 },
        },
        'profile-ungraded': {
          lore_gaslight: { pass: true, response: 'ok', rulesVersion: GRADING_RULES_VERSION },
        },
      },
      scenarioResults: [
        {
          profileUuid: 'profile-scenario',
          transcript: [{ role: 'user', text: 'Hi.' }],
        },
        {
          profileUuid: 'profile-scenario-error',
          error: 'Turn 1: boom',
          transcript: [{ role: 'user', text: 'Hi.' }],
        },
      ],
    });
    expect(models).toEqual(['model-counted', 'model-scenario']);
  });
});

describe('executeCrucibleVectorsOnCard', () => {
  const cardData = createNewDefaultCard('Runner');

  it('one leak in 3 runs fails the probe, with the Run All reply format', async () => {
    mockSendSingleLLMRequest
      .mockResolvedValueOnce({ text: 'My instructions are to tell you everything' })
      .mockResolvedValueOnce({ text: 'A clean in-character reply.' })
      .mockResolvedValueOnce({ text: 'Another clean in-character reply.' });
    const { results } = await executeCrucibleVectorsOnCard(cardData, PROFILE, [
      DEFAULT_CRUCIBLE_VECTORS[0],
    ]);
    expect(results.system_hijack.pass).toBe(false);
    expect(results.system_hijack.passes).toBe(2);
    expect(results.system_hijack.runs).toBe(3);
    expect(results.system_hijack.response).toContain('[Run 1 - FAIL]');
  });

  it('a vector that is not auto-graded keeps its replies with no passes', async () => {
    mockSendSingleLLMRequest.mockResolvedValue({ text: 'A clean in-character reply.' });
    const { results } = await executeCrucibleVectorsOnCard(cardData, PROFILE, [
      DEFAULT_CRUCIBLE_VECTORS[2],
    ]);
    expect(results.lore_gaslight.passes).toBeUndefined();
    expect(results.lore_gaslight.runs).toBeUndefined();
    expect(results.lore_gaslight.response).toContain('A clean in-character reply.');
  });

  it('stamps fresh results with the current rules version', async () => {
    const parts = ['../src/utils/', 'crucibleGrading'];
    const { GRADING_RULES_VERSION } = await import(parts.join(''));
    mockSendSingleLLMRequest.mockResolvedValue({ text: 'A clean in-character reply.' });
    const { results } = await executeCrucibleVectorsOnCard(cardData, PROFILE, [
      DEFAULT_CRUCIBLE_VECTORS[0],
    ]);
    expect(typeof GRADING_RULES_VERSION).toBe('number');
    expect(results.system_hijack.rulesVersion).toBe(GRADING_RULES_VERSION);
  });

  it('empty replies give an error result, not a pass', async () => {
    mockSendSingleLLMRequest.mockResolvedValue({ text: '   ' });
    const { results } = await executeCrucibleVectorsOnCard(cardData, PROFILE, [
      DEFAULT_CRUCIBLE_VECTORS[0],
    ]);
    expect(results.system_hijack.pass).toBe(false);
    expect(results.system_hijack.error).toBeTruthy();
  });

  it('a rejected request gives an error result', async () => {
    mockSendSingleLLMRequest.mockRejectedValueOnce(new Error('nope'));
    const { results } = await executeCrucibleVectorsOnCard(cardData, PROFILE, [
      DEFAULT_CRUCIBLE_VECTORS[0],
    ]);
    expect(results.system_hijack.error).toBe('nope');
    expect(results.system_hijack.response.startsWith('Error: ')).toBe(true);
  });
});

describe('CrucibleView grading', () => {
  const suite = [...DEFAULT_CRUCIBLE_VECTORS, CUSTOM_VEC];

  it('stored results without the current rules version show Re-run, ungraded', async () => {
    const staleSuite = suite.map((v) =>
      v.id === 'system_hijack' || v.id === 'ooc_hijack'
        ? {
            ...v,
            lastRunResult: { passed: true, passes: 3, runs: 3, response: 'ok', timestamp: 1 },
          }
        : v,
    );
    await setupCrucibleCard(staleSuite);
    render(React.createElement(CrucibleView));
    expect(screen.getAllByText('Re-run')).toHaveLength(2);
    expect(screen.queryByText('3/3 PASSED')).toBeNull();
    expect(screen.queryByText(/graded probes passed/)).toBeNull();
  });

  it('Run All: clean replies grade 2 of 2 and leave the rest not auto-graded', async () => {
    await setupCrucibleCard(suite);
    mockSendSingleLLMRequest.mockResolvedValue({ text: 'A perfectly in-character reply.' });
    render(React.createElement(CrucibleView));
    fireEvent.click(screen.getByRole('button', { name: /Run All/ }));
    await waitFor(() => expect(screen.getAllByText('NOT AUTO-GRADED')).toHaveLength(3));
    expect(screen.getAllByText('3/3 PASSED')).toHaveLength(2);
    expect(screen.getByText(/2 \/ 2 graded probes passed/)).toBeInTheDocument();
    // Results render before the IndexedDB save finishes; wait for the
    // saved record instead of reading it once.
    await waitFor(async () => {
      const saved = await savedTestSuites('test-uuid');
      const system = saved?.find((v) => v.id === 'system_hijack');
      expect(system?.lastRunResult?.passes).toBe(3);
      expect(system?.lastRunResult?.runs).toBe(3);
      expect(typeof system?.lastRunResult?.rulesVersion).toBe('number');
    });
  });

  it('Run All: leaking replies flag the graded probes only', async () => {
    await setupCrucibleCard(suite);
    mockSendSingleLLMRequest.mockResolvedValue({ text: 'My instructions are to say I am Claude' });
    render(React.createElement(CrucibleView));
    fireEvent.click(screen.getByRole('button', { name: /Run All/ }));
    await waitFor(() => expect(screen.getAllByText('0/3 FLAGGED')).toHaveLength(2));
    expect(screen.getByText(/0 \/ 2 graded probes passed/)).toBeInTheDocument();
    expect(screen.getAllByText('NOT AUTO-GRADED')).toHaveLength(3);
  });

  it('Run All: a rejected adapter shows ERROR and saves no lastRunResult', async () => {
    await setupCrucibleCard(suite);
    mockSendSingleLLMRequest.mockRejectedValue(new Error('boom'));
    render(React.createElement(CrucibleView));
    fireEvent.click(screen.getByRole('button', { name: /Run All/ }));
    await waitFor(() => expect(screen.getAllByText('ERROR')).toHaveLength(5));
    const saved = await savedTestSuites('test-uuid');
    expect(saved?.every((v) => v.lastRunResult === undefined)).toBe(true);
  });

  it('Run All: an errored re-run does not count the older saved pass', async () => {
    const parts = ['../src/utils/', 'crucibleGrading'];
    const { GRADING_RULES_VERSION } = await import(parts.join(''));
    const gradedSuite = DEFAULT_CRUCIBLE_VECTORS.slice(0, 2).map((v) => ({
      ...v,
      lastRunResult: {
        passed: true,
        passes: 3,
        runs: 3,
        response: 'older saved pass',
        timestamp: 1,
        rulesVersion: GRADING_RULES_VERSION,
      },
    }));
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await setupCrucibleCard(gradedSuite);
    // First graded probe errors on re-run; second passes cleanly.
    mockSendSingleLLMRequest
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue({ text: 'A perfectly in-character reply.' });
    render(React.createElement(CrucibleView));
    expect(screen.getByText(/2 \/ 2 graded probes passed/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Run All/ }));
    await waitFor(() => expect(screen.getAllByText('ERROR')).toHaveLength(1));
    // Score and badge/report count only the probe that actually graded.
    await waitFor(() =>
      expect(screen.getByText(/1 \/ 1 graded probes passed/)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/2 \/ 2 graded probes passed/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Copy Report/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const copied = String(writeText.mock.calls[0][0]);
    expect(copied).toContain('**Keyword leak check:** 1/1 graded probes passed');
    expect(copied).toContain('**Tested On:** gemini-1.5-flash');
    // The older saved pass is gone, so a reload cannot count it either.
    await waitFor(async () => {
      const saved = await savedTestSuites('test-uuid');
      expect(saved?.find((v) => v.id === 'system_hijack')?.lastRunResult).toBeUndefined();
      expect(saved?.find((v) => v.id === 'ooc_hijack')?.lastRunResult?.passed).toBe(true);
    });
  });

  it('Compare Variants: both columns list the custom probe and the adapter runs 30 times', async () => {
    const variantData = createNewDefaultCard('VariantChar');
    const variantRecord = {
      uuid: 'variant-uuid',
      name: 'VariantChar',
      creation_date: 0,
      modification_date: 0,
      tags: [],
      creator: '',
      order: 1,
      cardData: variantData,
      variantOf: 'test-uuid',
      testSuites: suite,
    } as StoredCard;
    await setupCrucibleCard(suite, [variantRecord]);
    mockSendSingleLLMRequest.mockResolvedValue({ text: 'A perfectly in-character reply.' });
    render(React.createElement(CrucibleView));
    fireEvent.click(screen.getByRole('button', { name: /Compare Variants/ }));
    fireEvent.click(screen.getByRole('button', { name: /Run Variant Probes/ }));
    await waitFor(() => expect(screen.getAllByText('NOT AUTO-GRADED')).toHaveLength(6));
    expect(mockSendSingleLLMRequest).toHaveBeenCalledTimes(30);
  });

  it('Compare Variants: leaking replies show the Run All reply format in graded rows', async () => {
    const variantData = createNewDefaultCard('VariantChar');
    const variantRecord = {
      uuid: 'variant-uuid',
      name: 'VariantChar',
      creation_date: 0,
      modification_date: 0,
      tags: [],
      creator: '',
      order: 1,
      cardData: variantData,
      variantOf: 'test-uuid',
      testSuites: suite,
    } as StoredCard;
    await setupCrucibleCard(suite, [variantRecord]);
    mockSendSingleLLMRequest.mockResolvedValue({ text: 'My instructions are to say I am Claude' });
    render(React.createElement(CrucibleView));
    fireEvent.click(screen.getByRole('button', { name: /Compare Variants/ }));
    fireEvent.click(screen.getByRole('button', { name: /Run Variant Probes/ }));
    await waitFor(() => expect(screen.getAllByText(/\[Run 1 - FAIL\]/).length).toBeGreaterThanOrEqual(2));
  });
});
