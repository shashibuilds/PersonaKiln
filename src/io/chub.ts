import { importCardData, type ImportResult } from './index';

/**
 * Parses and extracts the Chub path or ID from various URL formats or raw path inputs.
 * Supported formats:
 * - https://chub.ai/characters/username/cardname
 * - https://chub.ai/characters/12345
 * - https://characterhub.org/characters/username/cardname
 * - username/cardname
 * - 12345
 */
export function parseChubInput(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';

  // Handle full URL
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const url = new URL(trimmed);
      const pathname = url.pathname.replace(/^\/+|\/+$/g, '');
      const parts = pathname.split('/');
      // e.g. ["characters", "author", "card"] or ["characters", "12345"]
      if (parts[0] === 'characters' && parts.length >= 2) {
        return parts.slice(1).join('/');
      }
      if (parts.length >= 2) {
        return parts.join('/');
      }
      if (parts.length === 1) {
        return parts[0];
      }
    } catch {
      // Fallback to manual regex if URL parsing fails
    }
  }

  // Regex fallback for url/path patterns
  const match = trimmed.match(/(?:characters\/)?([a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+|[a-zA-Z0-9_-]+)$/);
  if (match) {
    return match[1];
  }

  return trimmed;
}

interface ChubMetadata {
  fullPath: string;
  id?: number | string;
  topics: string[];
  // Star score from Chub (for example 4), not a content rating.
  rating?: number;
  ratingCount?: number;
  nsfwImage?: boolean;
}

function chubMetadataFromNode(node: unknown, chubPath: string): ChubMetadata | null {
  if (!node || typeof node !== 'object') return null;
  const record = node as Record<string, unknown>;
  const metadata: ChubMetadata = {
    fullPath: typeof record.fullPath === 'string' && record.fullPath ? record.fullPath : chubPath,
    topics: Array.isArray(record.topics)
      ? record.topics.filter((topic): topic is string => typeof topic === 'string')
      : [],
  };
  if (typeof record.id === 'number' || typeof record.id === 'string') {
    metadata.id = record.id;
  }
  if (typeof record.rating === 'number') {
    metadata.rating = record.rating;
  }
  if (typeof record.ratingCount === 'number') {
    metadata.ratingCount = record.ratingCount;
  }
  if (typeof record.nsfw_image === 'boolean') {
    metadata.nsfwImage = record.nsfw_image;
  }
  return metadata;
}

// Chub serves the same character API from two hosts. The gateway is
// tried first; when its request fails, api.chub.ai is tried next.
const CHUB_API_HOSTS = ['gateway.chub.ai', 'api.chub.ai'] as const;

// A hanging Chub request must not hold up the import. Each request
// gets its own timeout signal so a timed-out gateway request cannot
// abort the api.chub.ai fallback before it starts.
const CHUB_REQUEST_TIMEOUT_MS = 10000;

async function fetchChubNodeJson(
  chubPath: string
): Promise<{ ok: true; json: unknown } | { ok: false; status: number }> {
  let lastStatus = 0;
  for (const host of CHUB_API_HOSTS) {
    try {
      const res = await fetch(`https://${host}/api/characters/${chubPath}?full=true`, {
        signal: AbortSignal.timeout(CHUB_REQUEST_TIMEOUT_MS),
      });
      if (res.ok) {
        return { ok: true, json: await res.json() };
      }
      lastStatus = res.status;
    } catch {
      // Network error or timeout on this host; try the next one.
    }
  }
  return { ok: false, status: lastStatus };
}

/**
 * Best-effort Chub node metadata (topics, star rating, nsfw_image).
 * Returns null on any failure so metadata never blocks an import.
 */
async function fetchChubMetadata(chubPath: string): Promise<ChubMetadata | null> {
  const result = await fetchChubNodeJson(chubPath);
  if (!result.ok) return null;
  const json = result.json as { node?: unknown } | null;
  return chubMetadataFromNode(json?.node || json, chubPath);
}

function mergeChubMetadata(
  data: { tags?: string[]; extensions?: Record<string, unknown> },
  metadata: ChubMetadata
): void {
  if (!data.extensions || typeof data.extensions !== 'object') {
    data.extensions = {};
  }
  const existing =
    data.extensions.chub && typeof data.extensions.chub === 'object'
      ? (data.extensions.chub as Record<string, unknown>)
      : {};
  data.extensions.chub = { ...existing, ...metadata };

  // Preserve chub tags if card tags are empty
  if ((!data.tags || data.tags.length === 0) && metadata.topics.length > 0) {
    data.tags = [...metadata.topics];
  }
}

/**
 * Imports a character card directly from chub.ai given a URL or character ID/path.
 */
export async function importChubCard(input: string): Promise<ImportResult> {
  const chubPath = parseChubInput(input);
  if (!chubPath) {
    throw new Error('Invalid Chub URL or Character ID.');
  }

  // 1. Try fetching character PNG image from Chub's avatar CDN
  const cdnPngUrl = `https://avatars.charhub.io/avatars/${chubPath}/chara_card_v2.png`;
  try {
    const pngRes = await fetch(cdnPngUrl, {
      signal: AbortSignal.timeout(CHUB_REQUEST_TIMEOUT_MS),
    });
    if (pngRes.ok) {
      const arrayBuf = await pngRes.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      const result = await importCardData(bytes, `chub_${chubPath.replace('/', '_')}.png`);
      if (result.card) {
        // The PNG carries no Chub topics or rating, so fetch the node
        // metadata too; a failure here still returns the imported card.
        const metadata = await fetchChubMetadata(chubPath);
        if (metadata) {
          mergeChubMetadata(result.card.data, metadata);
        }
        return result;
      }
    }
  } catch (err) {
    console.warn('Failed to fetch Chub CDN PNG directly, trying Chub API JSON endpoint:', err);
  }

  // 2. Try fetching definition from Chub API (gateway, then api.chub.ai)
  const apiResult = await fetchChubNodeJson(chubPath);
  if (!apiResult.ok) {
    throw new Error(`Failed to fetch card from Chub.ai (HTTP ${apiResult.status}). Please verify the character URL or ID.`);
  }

  const json = apiResult.json as { node?: unknown } | null;
  const node = (json?.node || json) as Record<string, unknown> | null;

  let rawCardPayload: Record<string, unknown> | string | null =
    (node?.definition as Record<string, unknown> | string | undefined) ||
    (node?.card as Record<string, unknown> | string | undefined) ||
    node;

  if (typeof rawCardPayload === 'string') {
    try {
      rawCardPayload = JSON.parse(rawCardPayload);
    } catch {
      // ignore
    }
  }

  // Merge extra Chub metadata into extensions if present
  if (rawCardPayload && typeof rawCardPayload === 'object') {
    if (!rawCardPayload.data) {
      rawCardPayload = {
        spec: 'chara_card_v2',
        spec_version: '2.0',
        data: rawCardPayload,
      };
    }
    if (rawCardPayload.data) {
      const metadata = chubMetadataFromNode(node, chubPath);
      if (metadata) {
        mergeChubMetadata(
          rawCardPayload.data as { tags?: string[]; extensions?: Record<string, unknown> },
          metadata
        );
      }
    }
  }

  const jsonBytes = new TextEncoder().encode(JSON.stringify(rawCardPayload));
  return await importCardData(jsonBytes, `chub_${chubPath.replace('/', '_')}.json`);
}
