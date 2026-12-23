// @vitest-environment jsdom
import '../test/setup';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import App from '../src/App';
import { GuideView } from '../src/components/GuideView';
import { db } from '../src/db';
import { useCardStore } from '../src/store/useCardStore';

describe('no hardcoded starter cards', () => {
  beforeEach(async () => {
    await db.cards.clear();
    await db.settings.clear();
    useCardStore.setState({ cards: [], activeTab: 'gallery' });
  });

  it('a fresh install opens on an empty library and seeds nothing', async () => {
    render(<App />);

    await waitFor(() => expect(screen.getByText('No Character Cards Yet')).toBeInTheDocument(), { timeout: 10000 });
    await waitFor(() => expect(screen.getByRole('button', { name: /create character/i })).toBeInTheDocument(), { timeout: 10000 });
    await waitFor(async () => {
      expect(await db.cards.count()).toBe(0);
    });
  });

  it('an existing card in the database is left untouched on load', async () => {
    await db.cards.add({
      uuid: 'existing-1',
      name: 'My Own Card',
      tags: [],
      creator: '',
      cardData: {
        spec: 'chara_card_v3',
        spec_version: '3.0',
        data: {
          name: 'My Own Card',
          description: '',
          personality: '',
          scenario: '',
          first_mes: 'Hello.',
          mes_example: '',
          creator_notes: '',
          system_prompt: '',
          post_history_instructions: '',
          alternate_greetings: [],
          tags: [],
          creator: '',
          character_version: '',
          extensions: {},
        },
      },
    } as never);

    render(<App />);

    await waitFor(() => expect(screen.getAllByText('My Own Card').length).toBeGreaterThan(0), { timeout: 10000 });
    expect(await db.cards.count()).toBe(1);
  });

  it('the Guide offers no hardcoded sample cards to import', () => {
    render(<GuideView />);

    expect(screen.getByText('Quickstart Creation Pipeline')).toBeInTheDocument();
    const sampleNames = ['Aeliana' + ' Vane', 'Garrick' + ' Ironwill', 'Vex' + '-09'];
    expect(screen.queryAllByText(new RegExp(sampleNames.join('|')))).toHaveLength(0);
    expect(screen.queryByText(/Sample Characters/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /import to gallery/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Quickstart$/ })).toBeInTheDocument();
  });
});
