// @vitest-environment jsdom
import '../test/setup';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BackupRestoreSection } from '../src/components/settings/BackupRestoreSection';
import { ConnectionProfilesSection } from '../src/components/settings/ConnectionProfilesSection';
import { analyzeLorebookConflicts, type LorebookLayer } from '../src/utils/lorebookConflict';
import { useCardStore } from '../src/store/useCardStore';
import type { ConnectionProfile } from '../src/db';

const mockSendLLMRequest = vi.fn();

vi.mock('../src/services/llmAdapter', () => ({
  sendLLMRequest: (...args: unknown[]) => mockSendLLMRequest(...args),
  sendSingleLLMRequest: (...args: unknown[]) => mockSendLLMRequest(...args),
  validateAndCleanBaseUrl: (url: string) => url,
}));

const profileNoKey: ConnectionProfile = {
  uuid: 'prof-nokey',
  name: 'Keyless Profile',
  provider: 'ollama',
  model: 'llama3',
  temperature: 0.7,
  maxTokens: 2048,
  isDefault: true,
};

const profileWithKey: ConnectionProfile = {
  uuid: 'prof-key',
  name: 'Primary Gemini',
  provider: 'gemini',
  model: 'gemini-2.5-flash',
  apiKey: 'enc.v1.encrypted',
  temperature: 0.7,
  maxTokens: 2048,
  isDefault: true,
};

describe('Backup export modal copy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useCardStore.setState({ isPasskeyOnly: false });
  });

  it('does not claim encrypted keys when no profile has a saved API key', () => {
    render(
      <BackupRestoreSection
        profiles={[profileNoKey]}
        loadCardsFromDb={async () => {}}
        loadProfilesFromDb={async () => {}}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Export Backup \(JSON\)/i }));

    expect(screen.getByRole('checkbox', { name: 'Include API keys in this backup' })).toBeChecked();
    expect(screen.getByRole('heading', { name: 'Export Backup' })).toBeInTheDocument();
    expect(screen.getByText(/no API keys are saved/i)).toBeInTheDocument();
    expect(screen.queryByText('Export Encrypted Backup')).not.toBeInTheDocument();
    expect(screen.queryByText(/encrypted API keys/i)).not.toBeInTheDocument();

    // Unchecking keeps the established no-keys heading.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include API keys in this backup' }));
    expect(screen.getByRole('heading', { name: 'Export Backup (no API keys)' })).toBeInTheDocument();
  });

  it('still claims encrypted keys when a profile has a saved encrypted key', () => {
    render(
      <BackupRestoreSection
        profiles={[profileWithKey]}
        loadCardsFromDb={async () => {}}
        loadProfilesFromDb={async () => {}}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Export Backup \(JSON\)/i }));

    expect(screen.getByRole('heading', { name: 'Export Encrypted Backup' })).toBeInTheDocument();
    expect(screen.getByText(/encrypted API keys/i)).toBeInTheDocument();
  });
});

describe('ConnectionProfilesSection phone tabs and test connection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSendLLMRequest.mockResolvedValue({ text: 'OK' });
  });

  function renderSection() {
    return render(
      <ConnectionProfilesSection
        profiles={[profileWithKey]}
        activeProfileUuid="prof-key"
        setActiveProfileUuid={vi.fn()}
        saveProfile={vi.fn().mockResolvedValue(undefined)}
        deleteProfile={vi.fn().mockResolvedValue(undefined)}
      />
    );
  }

  it('uses short tab labels that fit on a phone', () => {
    renderSection();
    expect(screen.getByRole('button', { name: 'Basic' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Parameters' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pricing' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Basic & Credentials/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Generation Parameters/i })).not.toBeInTheDocument();
  });

  it('tests the connection with enough maxTokens for reasoning models', async () => {
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: /Test Active Connection/i }));

    await waitFor(() => expect(mockSendLLMRequest).toHaveBeenCalledTimes(1));
    const request = mockSendLLMRequest.mock.calls[0][1] as { maxTokens?: number };
    expect(request.maxTokens).toBeGreaterThanOrEqual(64);
    await screen.findByText(/Connected successfully/i);
  });
});

describe('Lorebook Live Stack Simulator fire count', () => {
  const layer: LorebookLayer = {
    id: 'l1',
    name: 'Card Lore',
    enabled: true,
    lorebook: {
      extensions: {},
      entries: [
        { keys: ['dragon'], content: 'Dragons hoard gold in the mountain.', enabled: true, insertion_order: 10, extensions: {}, use_regex: false },
        { keys: ['castle'], content: 'The castle stands on the hill.', enabled: true, insertion_order: 20, extensions: {}, use_regex: false },
        { keys: ['sword'], content: 'The sword is forged of starlight.', enabled: true, insertion_order: 30, extensions: {}, use_regex: false },
      ],
    },
  };

  it('reports 0 active entries for non-matching sample text', () => {
    const result = analyzeLorebookConflicts([layer], 1000, 'A quiet morning at the market, buying bread.');
    expect(result.totalEntriesCount).toBe(3);
    expect(result.activeEntriesCount).toBe(0);
    expect(result.firedTokensCount).toBe(0);
  });

  it('reports only the matching entry when a key matches', () => {
    const result = analyzeLorebookConflicts([layer], 1000, 'Suddenly the dragon wakes above the town.');
    expect(result.activeEntriesCount).toBe(1);
    expect(result.firedTokensCount).toBeGreaterThan(0);
    expect(result.firedTokensCount).toBeLessThan(result.totalTokensCount);
  });

  it('constant entries still fire for non-matching sample text', () => {
    const withConstant: LorebookLayer = {
      ...layer,
      lorebook: {
        extensions: {},
        entries: [
          { keys: [], content: 'Always remember the northern lights.', enabled: true, constant: true, insertion_order: 5, extensions: {}, use_regex: false },
          { keys: ['dragon'], content: 'Dragons hoard gold in the mountain.', enabled: true, insertion_order: 10, extensions: {}, use_regex: false },
        ],
      },
    };
    const result = analyzeLorebookConflicts([withConstant], 1000, 'A quiet morning at the market.');
    expect(result.activeEntriesCount).toBe(1);
    expect(result.firedTokensCount).toBeGreaterThan(0);
  });
});
