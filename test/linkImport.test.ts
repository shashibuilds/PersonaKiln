import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectLinkKind, fetchCardFromLink } from '../src/io/linkImport';
import { buildLinkPreview, shouldBlurPreviewCover } from '../src/components/gallery/linkPreview';
import { exportCardData } from '../src/io';
import type { CharacterCardV3 } from '../src/schemas/cardSchema';

function makeCard(tags: string[] = ['fantasy']): CharacterCardV3 {
  return {
    spec: 'chara_card_v3',
    spec_version: '3.0',
    data: {
      name: 'Link Mage',
      description: 'A mage fetched from a link.',
      personality: 'Wise',
      scenario: '',
      first_mes: 'Greetings.',
      mes_example: '',
      creator_notes: '',
      system_prompt: '',
      post_history_instructions: '',
      tags,
      creator: 'linker',
      character_version: '1.0',
      alternate_greetings: [],
      group_only_greetings: [],
      extensions: {},
      assets: [],
      character_book: null,
    },
  };
}

describe('detectLinkKind', () => {
  it('detects Chub links and author/card paths', () => {
    expect(detectLinkKind('https://chub.ai/characters/author/card')).toBe('chub');
    expect(detectLinkKind('https://www.chub.ai/characters/author/card')).toBe('chub');
    expect(detectLinkKind('https://characterhub.org/characters/author/card')).toBe('chub');
    expect(detectLinkKind('author/card')).toBe('chub');
    expect(detectLinkKind('12345')).toBe('chub');
  });

  it('detects direct PNG and JSON links, ignoring query strings', () => {
    expect(detectLinkKind('https://example.com/cards/mage.png')).toBe('direct-png');
    expect(detectLinkKind('https://example.com/cards/mage.PNG?download=1')).toBe('direct-png');
    expect(detectLinkKind('https://cdn.example.org/mage.json?v=2')).toBe('direct-json');
  });

  it('rejects anything else', () => {
    expect(detectLinkKind('')).toBe('invalid');
    expect(detectLinkKind('not a link')).toBe('invalid');
    expect(detectLinkKind('https://example.com/cards/mage')).toBe('invalid');
    expect(detectLinkKind('https://example.com/cards/mage.zip')).toBe('invalid');
    expect(detectLinkKind('http://example.com/cards/mage.png')).toBe('invalid');
    expect(detectLinkKind('ftp://example.com/mage.json')).toBe('invalid');
  });
});

describe('fetchCardFromLink', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fetches a direct JSON card link and labels the source host', async () => {
    const bytes = await exportCardData(makeCard(), 'json');
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => bytes.slice().buffer,
    }) as Response));

    const fetched = await fetchCardFromLink('https://cards.example.com/mage.json');
    expect(fetched.kind).toBe('direct-json');
    expect(fetched.sourceLabel).toBe('cards.example.com');
    expect(fetched.result.card?.data.name).toBe('Link Mage');
  });

  it('fetches a direct PNG card link', async () => {
    const bytes = await exportCardData(makeCard(), 'png');
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => bytes.slice().buffer,
    }) as Response));

    const fetched = await fetchCardFromLink('https://example.com/mage.png');
    expect(fetched.kind).toBe('direct-png');
    expect(fetched.result.card?.data.name).toBe('Link Mage');
  });

  it('fetches a Chub link through the existing Chub import', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('avatars.charhub.io')) {
        return { ok: false, status: 404 } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          node: {
            id: 7,
            fullPath: 'author/mage',
            topics: ['fantasy'],
            rating: 4.5,
            ratingCount: 12,
            nsfw_image: false,
            definition: {
              spec: 'chara_card_v2',
              spec_version: '2.0',
              data: {
                name: 'Link Mage',
                description: 'A mage fetched from a link.',
                personality: 'Wise',
                first_mes: 'Greetings.',
              },
            },
          },
        }),
      } as Response;
    }));

    const fetched = await fetchCardFromLink('https://chub.ai/characters/author/mage');
    expect(fetched.kind).toBe('chub');
    expect(fetched.sourceLabel).toBe('Chub');
    expect(fetched.result.card?.data.name).toBe('Link Mage');
  });

  it('suggests file upload or paste when the browser cannot fetch the link', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }));
    await expect(fetchCardFromLink('https://example.com/mage.png')).rejects.toThrow(
      /upload the file|paste/i
    );
  });

  it('suggests file upload or paste on a non-OK response', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 403 }) as Response));
    await expect(fetchCardFromLink('https://example.com/mage.json')).rejects.toThrow(
      /403[\s\S]*(upload the file|paste)/i
    );
  });

  it('rejects a link whose contents are not a character card', async () => {
    const bytes = new TextEncoder().encode(JSON.stringify({ hello: 'world' }));
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => bytes.slice().buffer,
    }) as Response));
    await expect(fetchCardFromLink('https://example.com/notacard.json')).rejects.toThrow(
      /not a character card/i
    );
  });

  it('rejects an unrecognised link without fetching', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200 }) as Response);
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchCardFromLink('https://example.com/some/page')).rejects.toThrow(
      /Chub|PNG|JSON/i
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('link preview', () => {
  it('blurs unrated covers and mature covers while mature content is off', () => {
    expect(shouldBlurPreviewCover({ isRated: false, isMature: false, showMatureContent: true })).toBe(true);
    expect(shouldBlurPreviewCover({ isRated: false, isMature: true, showMatureContent: true })).toBe(true);
    expect(shouldBlurPreviewCover({ isRated: true, isMature: true, showMatureContent: false })).toBe(true);
    expect(shouldBlurPreviewCover({ isRated: true, isMature: true, showMatureContent: true })).toBe(false);
    expect(shouldBlurPreviewCover({ isRated: true, isMature: false, showMatureContent: false })).toBe(false);
  });

  it('extracts name, tags, source and star rating from a rated Chub card', () => {
    const card = makeCard(['fantasy', 'mage']);
    card.data.extensions = {
      chub: { fullPath: 'author/mage', topics: ['fantasy'], rating: 4.5, ratingCount: 12, nsfwImage: false },
    };
    const preview = buildLinkPreview(
      { kind: 'chub', sourceLabel: 'Chub', fileLabel: 'author/mage', result: { format: 'json', card } },
      false
    );
    expect(preview?.name).toBe('Link Mage');
    expect(preview?.tags).toEqual(['fantasy', 'mage']);
    expect(preview?.sourceLabel).toBe('Chub');
    expect(preview?.starRating).toBe(4.5);
    expect(preview?.ratingCount).toBe(12);
    expect(preview?.isRated).toBe(true);
    expect(preview?.isMature).toBe(false);
    expect(preview?.blurCover).toBe(false);
  });

  it('keeps a mature Chub cover blurred while mature content is off', () => {
    const card = makeCard(['NSFW']);
    card.data.extensions = {
      chub: { fullPath: 'author/mage', topics: ['NSFW'], rating: 4, ratingCount: 3, nsfwImage: true },
    };
    const fetched = {
      kind: 'chub' as const,
      sourceLabel: 'Chub',
      fileLabel: 'author/mage',
      result: { format: 'json' as const, card },
    };
    expect(buildLinkPreview(fetched, false)?.blurCover).toBe(true);
    expect(buildLinkPreview(fetched, false)?.isMature).toBe(true);
    expect(buildLinkPreview(fetched, true)?.blurCover).toBe(false);
  });

  it('treats direct links and Chub cards without metadata as unrated', () => {
    const direct = buildLinkPreview(
      {
        kind: 'direct-png',
        sourceLabel: 'example.com',
        fileLabel: 'mage.png',
        result: { format: 'png', card: makeCard() },
      },
      true
    );
    expect(direct?.isRated).toBe(false);
    expect(direct?.starRating).toBeUndefined();
    expect(direct?.blurCover).toBe(true);
    expect(direct?.blurNote).toMatch(/no content rating/i);

    const noMetadata = buildLinkPreview(
      {
        kind: 'chub',
        sourceLabel: 'Chub',
        fileLabel: 'author/mage',
        result: { format: 'png', card: makeCard() },
      },
      true
    );
    expect(noMetadata?.isRated).toBe(false);
    expect(noMetadata?.blurCover).toBe(true);
  });
});
