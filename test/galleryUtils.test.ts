import { describe, it, expect } from 'vitest';
import { isMatureCard, hiddenImportNote } from '../src/components/gallery/galleryUtils';
import type { StoredCard } from '../src/db';

function makeCard(overrides: {
  tags?: string[];
  dataTags?: string[];
  description?: string;
  extensions?: Record<string, unknown>;
} = {}): StoredCard {
  const tags = overrides.tags ?? [];
  return {
    uuid: 'card-1',
    name: 'Test Card',
    creator: 'Tester',
    tags,
    cardData: {
      spec: 'chara_card_v3',
      spec_version: '3.0',
      data: {
        name: 'Test Card',
        description: overrides.description ?? '',
        personality: '',
        scenario: '',
        first_mes: 'Hello',
        mes_example: '',
        creator_notes: '',
        system_prompt: '',
        post_history_instructions: '',
        tags: overrides.dataTags ?? tags,
        creator: 'Tester',
        character_version: '1.0',
        alternate_greetings: [],
        group_only_greetings: [],
        extensions: overrides.extensions ?? {},
        assets: [],
        character_book: null,
      },
    },
  } as StoredCard;
}

describe('isMatureCard', () => {
  it('matches mature keywords in tags, token-wise and case-insensitively', () => {
    for (const tag of ['NSFW', 'Mature Themes', '18+', 'NC-17', 'adult', 'erotic romance', 'r18', 'lewd', 'hentai', 'explicit']) {
      expect(isMatureCard(makeCard({ tags: [tag] })), tag).toBe(true);
    }
  });

  it('matches mature keywords in card data tags even when stored tags differ', () => {
    expect(isMatureCard(makeCard({ tags: [], dataTags: ['nsfw'] }))).toBe(true);
  });

  it('matches mature Chub topics', () => {
    expect(
      isMatureCard(makeCard({ extensions: { chub: { topics: ['fantasy', 'NSFW'] } } }))
    ).toBe(true);
  });

  it('matches a true Chub nsfwImage flag', () => {
    expect(
      isMatureCard(makeCard({ extensions: { chub: { topics: [], nsfwImage: true } } }))
    ).toBe(true);
    expect(
      isMatureCard(makeCard({ extensions: { chub: { topics: [], nsfwImage: false } } }))
    ).toBe(false);
  });

  it('matches the legacy Chub nsfw rating string but not a numeric star rating', () => {
    expect(
      isMatureCard(makeCard({ extensions: { chub: { rating: 'nsfw' } } }))
    ).toBe(true);
    expect(
      isMatureCard(makeCard({ extensions: { chub: { rating: 4, ratingCount: 120 } } }))
    ).toBe(false);
  });

  it('does not match substrings inside other words', () => {
    expect(isMatureCard(makeCard({ tags: ['adultery'] }))).toBe(false);
    expect(isMatureCard(makeCard({ tags: ['matured-cheese'] }))).toBe(false);
  });

  it('does not scan the description', () => {
    expect(
      isMatureCard(makeCard({ tags: ['fantasy'], description: 'An adult dragon. NSFW themes discussed.' }))
    ).toBe(false);
  });

  it('is false for ordinary cards', () => {
    expect(isMatureCard(makeCard({ tags: ['fantasy', 'magic'] }))).toBe(false);
    expect(isMatureCard(makeCard())).toBe(false);
  });

  it('does not count "young adult" as mature', () => {
    for (const tag of ['young adult', 'Young Adult', 'young-adult', 'YA young adult romance']) {
      expect(isMatureCard(makeCard({ tags: [tag] })), tag).toBe(false);
    }
    expect(
      isMatureCard(makeCard({ extensions: { chub: { topics: ['young adult', 'fantasy'] } } }))
    ).toBe(false);
  });

  it('does not count "non-explicit" as mature', () => {
    for (const tag of ['non-explicit', 'Non-Explicit', 'non explicit', 'wholesome non-explicit']) {
      expect(isMatureCard(makeCard({ tags: [tag] })), tag).toBe(false);
    }
    expect(
      isMatureCard(makeCard({ extensions: { chub: { topics: ['non-explicit'] } } }))
    ).toBe(false);
  });

  it('still counts genuinely mature labels alongside the safe phrases', () => {
    expect(isMatureCard(makeCard({ tags: ['young adult', 'explicit'] }))).toBe(true);
    expect(isMatureCard(makeCard({ tags: ['young adult explicit'] }))).toBe(true);
    expect(isMatureCard(makeCard({ tags: ['non-explicit', 'nsfw'] }))).toBe(true);
    expect(isMatureCard(makeCard({ tags: ['adult'] }))).toBe(true);
    expect(isMatureCard(makeCard({ tags: ['explicit content'] }))).toBe(true);
  });
});

describe('hiddenImportNote', () => {
  it('is empty when nothing will be hidden', () => {
    expect(hiddenImportNote(0)).toBe('');
  });

  it('says a saved card will be hidden and where to unhide it', () => {
    const note = hiddenImportNote(1);
    expect(note).toContain('hidden');
    expect(note).toContain('Show mature content');
    expect(note).toContain('Settings');
  });

  it('counts multiple hidden cards', () => {
    const note = hiddenImportNote(3);
    expect(note).toContain('3');
    expect(note).toContain('hidden');
    expect(note).toContain('Show mature content');
  });
});
