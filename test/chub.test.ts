import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseChubInput, importChubCard } from '../src/io/chub';
import { exportCardData, importCardData } from '../src/io';
import type { CharacterCardV3 } from '../src/schemas/cardSchema';

function makeCard(tags: string[] = []): CharacterCardV3 {
  return {
    spec: 'chara_card_v3',
    spec_version: '3.0',
    data: {
      name: 'Chub Mage',
      description: 'A powerful mage from chub.ai',
      personality: 'Wise',
      scenario: '',
      first_mes: 'Greetings traveler.',
      mes_example: '',
      creator_notes: '',
      system_prompt: '',
      post_history_instructions: '',
      tags,
      creator: 'test',
      character_version: '1.0',
      alternate_greetings: [],
      group_only_greetings: [],
      extensions: {},
      assets: [],
      character_book: null,
    },
  };
}

const gatewayNode = {
  id: 999,
  fullPath: 'test/mage',
  topics: ['NSFW', 'fantasy'],
  rating: 4,
  ratingCount: 17,
  nsfw_image: true,
};

describe('chub import', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('correctly parses various Chub URL and ID formats', () => {
    expect(parseChubInput('https://chub.ai/characters/authorName/cardName')).toBe('authorName/cardName');
    expect(parseChubInput('https://chub.ai/characters/12345')).toBe('12345');
    expect(parseChubInput('https://characterhub.org/characters/authorName/cardName')).toBe('authorName/cardName');
    expect(parseChubInput('authorName/cardName')).toBe('authorName/cardName');
    expect(parseChubInput('12345')).toBe('12345');
  });

  it('imports card definition when Chub API responds with valid character node', async () => {
    const mockFetch = vi.fn(async (url: string) => {
      if (url.includes('avatars.charhub.io')) {
        return { ok: false, status: 404 } as Response;
      }
      if (url.includes('gateway.chub.ai')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            node: {
              ...gatewayNode,
              definition: {
                spec: 'chara_card_v2',
                spec_version: '2.0',
                data: {
                  name: 'Chub Mage',
                  description: 'A powerful mage from chub.ai',
                  personality: 'Wise',
                  first_mes: 'Greetings traveler.',
                },
              },
            },
          }),
        } as Response;
      }
      return { ok: false, status: 400 } as Response;
    });

    vi.stubGlobal('fetch', mockFetch);

    const result = await importChubCard('https://chub.ai/characters/test/mage');
    expect(result.card).toBeDefined();
    expect(result.card?.data.name).toBe('Chub Mage');
    expect(result.card?.data.description).toBe('A powerful mage from chub.ai');
    expect(result.card?.data.tags).toContain('fantasy');
    expect(result.card?.data.extensions?.chub).toEqual({
      fullPath: 'test/mage',
      id: 999,
      topics: ['NSFW', 'fantasy'],
      rating: 4,
      ratingCount: 17,
      nsfwImage: true,
    });
  });

  it('merges Chub topics and rating metadata into a CDN PNG import', async () => {
    const pngBytes = await exportCardData(makeCard([]), 'png');
    const fetchedUrls: string[] = [];
    let metadataSignal: AbortSignal | undefined;
    const mockFetch = vi.fn(async (url: string, init?: RequestInit) => {
      fetchedUrls.push(url);
      if (url.includes('gateway.chub.ai')) {
        metadataSignal = init?.signal ?? undefined;
      }
      if (url.includes('avatars.charhub.io')) {
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => pngBytes.slice().buffer,
        } as Response;
      }
      if (url.includes('gateway.chub.ai')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ node: gatewayNode }),
        } as Response;
      }
      return { ok: false, status: 400 } as Response;
    });
    vi.stubGlobal('fetch', mockFetch);

    const result = await importChubCard('https://chub.ai/characters/test/mage');

    expect(fetchedUrls).toContain(
      'https://gateway.chub.ai/api/characters/test/mage?full=true'
    );
    expect(metadataSignal).toBeInstanceOf(AbortSignal);
    expect(result.card?.data.name).toBe('Chub Mage');
    // Card had no tags, so Chub topics become its tags.
    expect(result.card?.data.tags).toEqual(['NSFW', 'fantasy']);
    expect(result.card?.data.extensions?.chub).toEqual({
      fullPath: 'test/mage',
      id: 999,
      topics: ['NSFW', 'fantasy'],
      rating: 4,
      ratingCount: 17,
      nsfwImage: true,
    });
  });

  it('keeps existing PNG card tags instead of replacing them with Chub topics', async () => {
    const pngBytes = await exportCardData(makeCard(['my-tag']), 'png');
    const mockFetch = vi.fn(async (url: string) => {
      if (url.includes('avatars.charhub.io')) {
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => pngBytes.slice().buffer,
        } as Response;
      }
      if (url.includes('gateway.chub.ai')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ node: gatewayNode }),
        } as Response;
      }
      return { ok: false, status: 400 } as Response;
    });
    vi.stubGlobal('fetch', mockFetch);

    const result = await importChubCard('test/mage');

    expect(result.card?.data.tags).toEqual(['my-tag']);
    expect(result.card?.data.extensions?.chub?.topics).toEqual(['NSFW', 'fantasy']);
  });

  it('still imports the PNG card when the metadata fetch fails', async () => {
    const pngBytes = await exportCardData(makeCard(['my-tag']), 'png');
    const metadataFailures: Record<string, () => Promise<Response>> = {
      'network error': async () => {
        throw new Error('network down');
      },
      'non-OK response': async () => ({ ok: false, status: 503 }) as Response,
      'invalid JSON': async () =>
        ({
          ok: true,
          status: 200,
          json: async () => {
            throw new Error('not json');
          },
        }) as unknown as Response,
    };

    for (const [label, metadataFetch] of Object.entries(metadataFailures)) {
      const mockFetch = vi.fn(async (url: string) => {
        if (url.includes('avatars.charhub.io')) {
          return {
            ok: true,
            status: 200,
            arrayBuffer: async () => pngBytes.slice().buffer,
          } as Response;
        }
        return metadataFetch();
      });
      vi.stubGlobal('fetch', mockFetch);

      const result = await importChubCard('test/mage');
      expect(result.card?.data.name, label).toBe('Chub Mage');
      expect(result.card?.data.tags, label).toEqual(['my-tag']);
      expect(result.card?.data.extensions?.chub, label).toBeUndefined();
    }
  });

  it('keeps tags, including mature ones, on JSON, PNG and CHARX export', async () => {
    const card = makeCard(['NSFW', 'fantasy']);
    card.data.extensions = { chub: { fullPath: 'test/mage', topics: ['NSFW', 'fantasy'] } };

    const jsonBytes = await exportCardData(card, 'json');
    const exportedJson = JSON.parse(new TextDecoder().decode(jsonBytes));
    expect(exportedJson.data.tags).toEqual(['NSFW', 'fantasy']);

    const pngBytes = await exportCardData(card, 'png');
    const reimported = await importCardData(pngBytes, 'chub_mage.png');
    expect(reimported.card?.data.tags).toEqual(['NSFW', 'fantasy']);
    expect(reimported.card?.data.extensions?.chub?.topics).toEqual(['NSFW', 'fantasy']);

    const charxBytes = await exportCardData(card, 'charx');
    const reimportedCharx = await importCardData(charxBytes, 'chub_mage.charx');
    expect(reimportedCharx.card?.data.tags).toEqual(['NSFW', 'fantasy']);
    expect(reimportedCharx.card?.data.extensions?.chub?.topics).toEqual(['NSFW', 'fantasy']);
  });

  it('tries api.chub.ai when the gateway request fails in the fallback import', async () => {
    const fetchedUrls: string[] = [];
    const mockFetch = vi.fn(async (url: string) => {
      fetchedUrls.push(url);
      if (url.includes('avatars.charhub.io')) {
        return { ok: false, status: 404 } as Response;
      }
      if (url.includes('gateway.chub.ai')) {
        return { ok: false, status: 403 } as Response;
      }
      if (url.includes('api.chub.ai')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            node: {
              ...gatewayNode,
              definition: {
                spec: 'chara_card_v2',
                spec_version: '2.0',
                data: {
                  name: 'Chub Mage',
                  description: 'A powerful mage from chub.ai',
                  personality: 'Wise',
                  first_mes: 'Greetings traveler.',
                },
              },
            },
          }),
        } as Response;
      }
      return { ok: false, status: 400 } as Response;
    });
    vi.stubGlobal('fetch', mockFetch);

    const result = await importChubCard('https://chub.ai/characters/test/mage');

    expect(fetchedUrls).toContain('https://api.chub.ai/api/characters/test/mage?full=true');
    expect(result.card?.data.name).toBe('Chub Mage');
    expect(result.card?.data.extensions?.chub).toEqual({
      fullPath: 'test/mage',
      id: 999,
      topics: ['NSFW', 'fantasy'],
      rating: 4,
      ratingCount: 17,
      nsfwImage: true,
    });
  });

  it('tries api.chub.ai for PNG metadata when the gateway metadata request fails', async () => {
    const pngBytes = await exportCardData(makeCard([]), 'png');
    const fetchedUrls: string[] = [];
    const mockFetch = vi.fn(async (url: string) => {
      fetchedUrls.push(url);
      if (url.includes('avatars.charhub.io')) {
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => pngBytes.slice().buffer,
        } as Response;
      }
      if (url.includes('gateway.chub.ai')) {
        throw new Error('network down');
      }
      if (url.includes('api.chub.ai')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ node: gatewayNode }),
        } as Response;
      }
      return { ok: false, status: 400 } as Response;
    });
    vi.stubGlobal('fetch', mockFetch);

    const result = await importChubCard('test/mage');

    expect(fetchedUrls).toContain('https://api.chub.ai/api/characters/test/mage?full=true');
    expect(result.card?.data.name).toBe('Chub Mage');
    expect(result.card?.data.extensions?.chub?.topics).toEqual(['NSFW', 'fantasy']);
    expect(result.card?.data.extensions?.chub?.rating).toBe(4);
  });

  it('still imports the PNG card when both gateway and api metadata fail', async () => {
    const pngBytes = await exportCardData(makeCard(['my-tag']), 'png');
    const mockFetch = vi.fn(async (url: string) => {
      if (url.includes('avatars.charhub.io')) {
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => pngBytes.slice().buffer,
        } as Response;
      }
      return { ok: false, status: 403 } as Response;
    });
    vi.stubGlobal('fetch', mockFetch);

    const result = await importChubCard('test/mage');
    expect(result.card?.data.name).toBe('Chub Mage');
    expect(result.card?.data.tags).toEqual(['my-tag']);
    expect(result.card?.data.extensions?.chub).toBeUndefined();
  });

  it('gives each Chub host its own timeout signal on the PNG metadata path', async () => {
    const pngBytes = await exportCardData(makeCard([]), 'png');
    const signals: Record<string, AbortSignal | undefined> = {};
    const mockFetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('avatars.charhub.io')) {
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => pngBytes.slice().buffer,
        } as Response;
      }
      if (url.includes('gateway.chub.ai')) {
        signals.gateway = init?.signal ?? undefined;
        throw new DOMException('The operation timed out.', 'TimeoutError');
      }
      if (url.includes('api.chub.ai')) {
        signals.api = init?.signal ?? undefined;
        return {
          ok: true,
          status: 200,
          json: async () => ({ node: gatewayNode }),
        } as Response;
      }
      return { ok: false, status: 400 } as Response;
    });
    vi.stubGlobal('fetch', mockFetch);

    const result = await importChubCard('test/mage');

    expect(signals.gateway).toBeInstanceOf(AbortSignal);
    expect(signals.api).toBeInstanceOf(AbortSignal);
    expect(signals.api).not.toBe(signals.gateway);
    expect(signals.api?.aborted).toBe(false);
    expect(result.card?.data.extensions?.chub?.topics).toEqual(['NSFW', 'fantasy']);
  });

  it('gives each Chub host its own timeout signal on the definition fallback path', async () => {
    const signals: Record<string, AbortSignal | undefined> = {};
    const mockFetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('avatars.charhub.io')) {
        return { ok: false, status: 404 } as Response;
      }
      if (url.includes('gateway.chub.ai')) {
        signals.gateway = init?.signal ?? undefined;
        throw new DOMException('The operation timed out.', 'TimeoutError');
      }
      if (url.includes('api.chub.ai')) {
        signals.api = init?.signal ?? undefined;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            node: {
              ...gatewayNode,
              definition: {
                spec: 'chara_card_v2',
                spec_version: '2.0',
                data: {
                  name: 'Chub Mage',
                  description: 'A powerful mage from chub.ai',
                  personality: 'Wise',
                  first_mes: 'Greetings traveler.',
                },
              },
            },
          }),
        } as Response;
      }
      return { ok: false, status: 400 } as Response;
    });
    vi.stubGlobal('fetch', mockFetch);

    const result = await importChubCard('test/mage');

    expect(signals.gateway).toBeInstanceOf(AbortSignal);
    expect(signals.api).toBeInstanceOf(AbortSignal);
    expect(signals.api).not.toBe(signals.gateway);
    expect(signals.api?.aborted).toBe(false);
    expect(result.card?.data.name).toBe('Chub Mage');
  });

  it('passes a timeout signal to the CDN PNG fetch and falls back when it aborts', async () => {
    let cdnSignal: AbortSignal | undefined;
    const mockFetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('avatars.charhub.io')) {
        cdnSignal = init?.signal ?? undefined;
        throw new DOMException('The operation timed out.', 'TimeoutError');
      }
      if (url.includes('gateway.chub.ai')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            node: {
              ...gatewayNode,
              definition: {
                spec: 'chara_card_v2',
                spec_version: '2.0',
                data: {
                  name: 'Chub Mage',
                  description: 'A powerful mage from chub.ai',
                  personality: 'Wise',
                  first_mes: 'Greetings traveler.',
                },
              },
            },
          }),
        } as Response;
      }
      return { ok: false, status: 400 } as Response;
    });
    vi.stubGlobal('fetch', mockFetch);

    const result = await importChubCard('test/mage');

    expect(cdnSignal).toBeInstanceOf(AbortSignal);
    expect(result.card?.data.name).toBe('Chub Mage');
  });
});
