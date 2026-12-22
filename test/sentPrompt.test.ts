import { describe, expect, it } from 'vitest';
import { buildSentPrompt } from '../src/utils/sentPrompt';
import { createNewDefaultCard } from '../src/utils/cardDefaults';

function fullCard() {
  const card = createNewDefaultCard('Cartographer');
  Object.assign(card.data, {
    description: 'A seasoned cartographer of the northern continent.',
    personality: 'Patient, observant, and quietly stubborn.',
    scenario: 'The expedition sets out at dawn from the harbour town.',
    system_prompt: 'Stay in character at all times.',
    post_history_instructions: 'Remember the places the traveller has visited.',
    first_mes: 'Welcome, traveller. I have been expecting you.',
    mes_example:
      '<START>\nTraveller: Which way to the lighthouse?\nCartographer: Follow the cliff path north.',
    creator_notes: 'Drafted during the winter revision pass; not sent to the model.',
    alternate_greetings: ['A different opening that is not chosen.'],
    group_only_greetings: ['A group-only opening.'],
  });
  card.data.character_book = {
    name: 'Cartographer Lorebook',
    extensions: {},
    entries: [
      {
        keys: [],
        content: 'The northern coast is charted in the blue atlas.',
        extensions: {},
        enabled: true,
        insertion_order: 100,
        use_regex: false,
        constant: true,
        comment: 'Atlas',
      },
      {
        keys: ['lighthouse'],
        content: 'The lighthouse keeper owes the cartographer a favour.',
        extensions: {},
        enabled: true,
        insertion_order: 100,
        use_regex: false,
        comment: 'Keeper',
      },
    ],
  };
  return card;
}

describe('buildSentPrompt (the one token function)', () => {
  it('Prompt row counts sum to the displayed total', () => {
    const sent = buildSentPrompt(fullCard().data, undefined, 'Tell me about the lighthouse');
    const rowSum = sent.parts.reduce((sum, part) => sum + part.tokens, 0);
    expect(rowSum).toBe(sent.totalTokens);
    expect(sent.parts.map((part) => part.id)).toEqual([
      'system_prompt',
      'description',
      'personality',
      'scenario',
      'lorebook',
      'mes_example',
      'post_history',
      'first_mes',
    ]);
    // First message, example dialogue and active lorebook all count.
    for (const id of ['first_mes', 'mes_example', 'lorebook']) {
      expect(sent.parts.find((part) => part.id === id)?.tokens).toBeGreaterThan(0);
    }
    // Constant + sample-triggered entries are both active.
    expect(sent.lorebookEntriesTriggered).toBe(2);
  });

  it('creator notes and unchosen greetings do not count as sent', () => {
    const card = fullCard();
    const before = buildSentPrompt(card.data).totalTokens;
    card.data.creator_notes = 'Completely different notes, much longer than before. '.repeat(10);
    card.data.alternate_greetings = ['Another unchosen opening. '.repeat(10)];
    card.data.group_only_greetings = ['Another group opening. '.repeat(10)];
    expect(buildSentPrompt(card.data).totalTokens).toBe(before);
    // Without a matching sample, only the constant lorebook entry counts.
    expect(buildSentPrompt(card.data).lorebookEntriesTriggered).toBe(1);
  });
});
