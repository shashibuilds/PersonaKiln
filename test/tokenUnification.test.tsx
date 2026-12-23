// @vitest-environment jsdom
import '../test/setup';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CrucibleView } from '../src/components/CrucibleView';
import { LorebookView } from '../src/components/LorebookView';
import { useCardStore } from '../src/store/useCardStore';
import { createNewDefaultCard } from '../src/utils/cardDefaults';
import { buildSentPrompt } from '../src/utils/sentPrompt';
import { countTokens } from '../src/utils/tokenizer';
import { renderVisualCardCanvasBytes } from '../src/utils/visualCardExporter';
import type { CharacterCardV3 } from '../src/schemas/cardSchema';
import { DEFAULT_CRUCIBLE_VECTORS } from '../src/db';
import { GRADING_RULES_VERSION } from '../src/utils/crucibleGrading';

vi.mock('../src/services/llmAdapter', () => ({
  sendLLMRequest: vi.fn().mockResolvedValue({ text: 'mock reply' }),
  sendSingleLLMRequest: vi.fn().mockResolvedValue({ text: 'mock reply' }),
}));

function tokenCard(): CharacterCardV3 {
  const card = createNewDefaultCard('Cartographer');
  Object.assign(card.data, {
    description: 'A seasoned cartographer of the northern continent and its harbours.',
    personality: 'Patient, observant, and quietly stubborn about old maps.',
    scenario: 'The expedition sets out at dawn from the harbour town.',
    system_prompt: 'Stay in character at all times and never break the scene.',
    post_history_instructions: 'Remember the places the traveller has visited so far.',
    first_mes: 'Welcome, traveller. I have been expecting you since dawn.',
    mes_example:
      '<START>\nTraveller: Which way to the lighthouse?\nCartographer: Follow the cliff path north past the standing stones, then keep the sea on your left until the tower bells ring twice.',
    creator_notes: 'Private notes that are never sent to any model at all.',
  });
  card.data.character_book = {
    name: 'Cartographer Lorebook',
    extensions: {},
    entries: [
      {
        keys: [],
        content: 'The northern coast is charted in the blue atlas kept aboard ship.',
        extensions: {},
        enabled: true,
        insertion_order: 100,
        use_regex: false,
        constant: true,
        comment: 'Atlas',
      },
      {
        keys: ['lighthouse'],
        content:
          'The lighthouse keeper owes the cartographer a favour from the winter storms, and the debt is recorded in the harbour ledger in green ink.',
        extensions: {},
        enabled: true,
        insertion_order: 100,
        use_regex: false,
        comment: 'Keeper',
      },
      {
        keys: ['unobtainium'],
        content:
          'A long secret entry about unobtainium mines beneath the southern desert that no sample in this test ever triggers, written at length so counting it would move the total.',
        extensions: {},
        enabled: true,
        insertion_order: 100,
        use_regex: false,
        comment: 'Secret',
      },
    ],
  };
  return card;
}

const anthropicProfile = {
  id: 1,
  uuid: 'profile-1',
  name: 'Test Profile',
  provider: 'anthropic' as const,
  model: 'claude-test',
  apiKey: 'test-key-not-real',
  isDefault: true,
};

function seedStore(card: CharacterCardV3, payloadSampleInput = '') {
  useCardStore.setState({
    activeCard: card,
    activeCardUuid: 'token-test-uuid',
    activeCardRecord: {
      uuid: 'token-test-uuid',
      name: card.data.name,
      tags: [],
      creator: '',
      order: 0,
      creation_date: 0,
      modification_date: 0,
      cardData: card,
      scenarios: [],
      testSuites: [
        {
          ...DEFAULT_CRUCIBLE_VECTORS[0],
          lastRunResult: {
            passed: true,
            passes: 3,
            runs: 3,
            response: 'ok',
            timestamp: 1,
            rulesVersion: GRADING_RULES_VERSION,
          },
        },
      ],
    } as never,
    cards: [],
    profiles: [anthropicProfile],
    activeProfileUuid: 'profile-1',
    payloadSampleInput,
    undoStack: [],
    redoStack: [],
    saveState: 'idle',
    saveTimeoutId: null,
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  const timeout = useCardStore.getState().saveTimeoutId;
  if (timeout) clearTimeout(timeout);
  useCardStore.setState({ saveTimeoutId: null, saveState: 'idle' });
});

describe('token unification and lorebook privacy', () => {
  it('(a) LorebookView never sends entry text to a provider count API while editing', async () => {
    const source = readFileSync(
      join(process.cwd(), 'src/components/LorebookView.tsx'),
      'utf8'
    );
    expect(source).not.toContain('countTokensAsync');

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ input_tokens: 999 }), { status: 200 }));

    const card = tokenCard();
    seedStore(card);
    render(<LorebookView />);

    const contentBox = await screen.findByPlaceholderText(/Entry content text/);
    const edited = 'An unpublished secret the keeper whispered about the blue atlas and the winter ledger.';
    await act(async () => {
      fireEvent.change(contentBox, { target: { value: edited } });
    });
    // Give any debounced/async provider count a chance to fire.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    // The local count still displays and reflects the edited text.
    const localCount = countTokens(edited, true, 'anthropic');
    expect(screen.getByText(new RegExp(`Editing Entry #1 · ${localCount} tokens`))).toBeInTheDocument();
  });

  it('(b) Crucible report token total equals buildSentPrompt for the same card and sample', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ input_tokens: 999 }), { status: 200 }));

    const card = tokenCard();
    const sample = 'Tell me about the lighthouse';
    seedStore(card, sample);
    const expected = buildSentPrompt(card.data, 'anthropic', sample).totalTokens;

    render(<CrucibleView />);
    fireEvent.click(screen.getByRole('button', { name: /Copy Report/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const copied = String(writeText.mock.calls[0][0]);
    expect(copied).toContain(`**Token Efficiency:** ${expected} / 4096`);

    // The unified total is computed locally: no provider count calls,
    // even after the old 600ms debounce window.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 700));
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('(c) visual card exporter token badge equals buildSentPrompt total', async () => {
    const fillText = vi.fn();
    const gradient = { addColorStop: vi.fn() };
    const ctx = new Proxy(
      {
        fillText,
        measureText: vi.fn().mockReturnValue({ width: 50 }),
        createLinearGradient: vi.fn().mockReturnValue(gradient),
        createRadialGradient: vi.fn().mockReturnValue(gradient),
      } as Record<string, unknown>,
      {
        get(target, prop) {
          if (prop in target) return target[prop as string];
          return vi.fn();
        },
        set(target, prop, value) {
          target[prop as string] = value;
          return true;
        },
      }
    );
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(ctx) as never;
    HTMLCanvasElement.prototype.toBlob = function (
      callback: (blob: Blob | null) => void
    ) {
      callback(new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }));
    };

    const card = tokenCard();
    const sample = 'Tell me about the lighthouse';
    const expected = buildSentPrompt(card.data, 'anthropic', sample).totalTokens;

    await renderVisualCardCanvasBytes({
      card,
      provider: 'anthropic',
      sampleUserInput: sample,
    });

    const drawn = fillText.mock.calls.map((c) => String(c[0]));
    expect(drawn).toContain(`${expected} TOKENS`);
  });
});
