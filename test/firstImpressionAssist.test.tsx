// @vitest-environment jsdom
import '../test/setup';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { readFileSync } from 'fs';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AssistantView } from '../src/components/AssistantView';
import { useCardStore } from '../src/store/useCardStore';
import { createNewDefaultCard } from '../src/utils/cardDefaults';
import { db } from '../src/db';
import { seedStarterPersonas } from '../src/utils/seedStarterPersonas';
import { CharacterCardV3StorageSchema } from '../src/schemas/cardSchema';
import { APP_VERSION } from '../src/utils/appInfo';
import type { ConnectionProfile } from '../src/db';

Element.prototype.scrollIntoView = vi.fn();

const mockSendLLMRequest = vi.fn();

vi.mock('../src/services/llmAdapter', () => ({
  sendLLMRequest: (...args: unknown[]) => mockSendLLMRequest(...args),
  sendSingleLLMRequest: (...args: unknown[]) => mockSendLLMRequest(...args),
  validateAndCleanBaseUrl: (url: string) => url,
}));

const profile: ConnectionProfile = {
  uuid: 'prof-1',
  name: 'Test Gemini',
  provider: 'gemini',
  model: 'gemini-3.6-flash',
  temperature: 0.7,
  maxTokens: 2048,
  isDefault: true,
};

function renderAssistant() {
  const card = createNewDefaultCard('Mira the Cartographer');
  card.data.personality = 'Curious and dry-witted.';
  useCardStore.setState({
    activeCard: card,
    activeCardUuid: 'card-1',
    activeCardEmbeddedAssets: {},
    cards: [],
    profiles: [profile],
    activeProfileUuid: 'prof-1',
    assistantChats: {},
    loadCardsFromDb: async () => {},
  });
  return render(<AssistantView />);
}

async function askAssistant(text: string) {
  fireEvent.change(screen.getByLabelText('Message the assistant'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
  await waitFor(() => expect(mockSendLLMRequest).toHaveBeenCalledTimes(1));
}

describe('AssistantView edit-intent handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('a question mentioning personality and lorebook does not force patch mode', async () => {
    mockSendLLMRequest.mockResolvedValue({
      text: 'Her personality reads as curious, and the lorebook backs that up with the map entries.',
    });
    renderAssistant();
    await askAssistant('What does her personality say, and does the lorebook match it?');

    expect(
      await screen.findByText(/Her personality reads as curious/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Patch generation failed/i)).not.toBeInTheDocument();
    const request = mockSendLLMRequest.mock.calls[0][1] as Record<string, unknown>;
    expect(request.responseSchema).toBeUndefined();
  });

  it('readable prose returned for an edit request renders cleanly instead of erroring', async () => {
    mockSendLLMRequest.mockResolvedValue({
      text: 'Here is a braver take: Mira laughs first and checks the map second.',
    });
    renderAssistant();
    await askAssistant('Rewrite her personality to be braver');

    expect(
      await screen.findByText(/Here is a braver take/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Patch generation failed/i)).not.toBeInTheDocument();
    const request = mockSendLLMRequest.mock.calls[0][1] as Record<string, unknown>;
    expect(request.responseSchema).toBeDefined();
  });

  it('valid JSON patches still produce a patch proposal', async () => {
    mockSendLLMRequest.mockResolvedValue({
      text: JSON.stringify({
        patches: [
          {
            field: 'personality',
            action: 'replace',
            value: 'Brave and curious.',
            rationale: 'Makes Mira braver as requested.',
          },
        ],
      }),
    });
    renderAssistant();
    await askAssistant('Rewrite her personality to be braver');

    expect(await screen.findByText(/proposed card patch/i)).toBeInTheDocument();
    expect(screen.queryByText(/Patch generation failed/i)).not.toBeInTheDocument();
  });
});

describe('starter personas', () => {
  beforeEach(async () => {
    await db.cards.clear();
    await db.settings.clear();
  });

  it('seeds three all-ages roleplay starters that pass CCv3 storage validation', async () => {
    expect(await seedStarterPersonas()).toBe(true);
    const cards = await db.cards.toArray();
    expect(cards).toHaveLength(3);

    const corporateNames = ['Customer Support Triage', 'SQL Data Analyst', 'Strict Code Reviewer'];
    for (const card of cards) {
      expect(corporateNames).not.toContain(card.name);
      expect(card.tags.map((t) => t.toLowerCase())).not.toContain('nsfw');
      expect(card.tags.map((t) => t.toLowerCase())).not.toContain('mature');
      expect(card.cardData.data.alternate_greetings.length).toBeGreaterThanOrEqual(1);
      expect(card.cardData.data.mes_example).toContain('<START>');
      const parsed = CharacterCardV3StorageSchema.safeParse(card.cardData);
      expect(parsed.success).toBe(true);
    }

    const withLorebook = cards.filter(
      (card) => (card.cardData.data.character_book?.entries.length ?? 0) >= 1
    );
    expect(withLorebook.length).toBeGreaterThanOrEqual(1);
  });
});

describe('app version', () => {
  it('reported version matches package.json and README carries the same version', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf-8')) as { version: string };
    expect(APP_VERSION).toBe(pkg.version);

    const readme = readFileSync('README.md', 'utf-8');
    expect(readme).toContain(`v${pkg.version}`);
    expect(readme).not.toMatch(/Repository state[^\n]*v1\.0\.0/);
  });
});
