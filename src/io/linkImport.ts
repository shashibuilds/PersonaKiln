import { importCardData, type ImportResult } from './index';
import { importChubCard, parseChubInput } from './chub';

export type LinkKind = 'chub' | 'direct-png' | 'direct-json' | 'invalid';

export interface FetchedLinkCard {
  kind: Exclude<LinkKind, 'invalid'>;
  /** Human-readable origin for the preview, e.g. "Chub" or the link host. */
  sourceLabel: string;
  /** Label used in the duplicate prompt, e.g. a file name or Chub path. */
  fileLabel: string;
  result: ImportResult;
}

const CHUB_HOSTS = new Set(['chub.ai', 'www.chub.ai', 'characterhub.org', 'www.characterhub.org']);
const MAX_LINK_BYTES = 50 * 1024 * 1024;

const FALLBACK_HINT =
  'Download the card and upload the file instead, or paste its JSON with Paste text.';

/**
 * Classifies what the user pasted into the "Add from link" box: a Chub
 * character link (or author/card path / numeric id), a direct https link
 * to a .png or .json card file, or anything else.
 */
export function detectLinkKind(input: string): LinkKind {
  const trimmed = input.trim();
  if (!trimmed) return 'invalid';

  if (/^https?:\/\//i.test(trimmed)) {
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      return 'invalid';
    }
    if (CHUB_HOSTS.has(url.hostname.toLowerCase())) return 'chub';
    if (url.protocol !== 'https:') return 'invalid';
    const pathname = url.pathname.toLowerCase();
    if (pathname.endsWith('.png')) return 'direct-png';
    if (pathname.endsWith('.json')) return 'direct-json';
    return 'invalid';
  }

  // Bare Chub path (author/card) or numeric character id, as the old
  // Chub box accepted.
  if (/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+$/.test(trimmed) || /^\d+$/.test(trimmed)) {
    return 'chub';
  }
  return 'invalid';
}

function looksLikeCardJson(bytes: Uint8Array): boolean {
  try {
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8').decode(bytes));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    const record = parsed as Record<string, unknown>;
    if (typeof record.spec === 'string' && record.spec.startsWith('chara_card')) return true;
    const data = record.data;
    if (data && typeof data === 'object' && typeof (data as Record<string, unknown>).name === 'string') {
      return true;
    }
    return typeof record.name === 'string' && record.name.trim().length > 0;
  } catch {
    return false;
  }
}

async function fetchDirectCard(
  url: URL,
  kind: 'direct-png' | 'direct-json'
): Promise<FetchedLinkCard> {
  const fileLabel = decodeURIComponent(url.pathname.split('/').pop() || 'card');
  let res: Response;
  try {
    res = await fetch(url.toString());
  } catch {
    throw new Error(
      `Could not fetch that link. The site may block other websites from reading it (CORS), or the network failed. ${FALLBACK_HINT}`
    );
  }
  if (!res.ok) {
    throw new Error(`Could not fetch that link (HTTP ${res.status}). ${FALLBACK_HINT}`);
  }

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await res.arrayBuffer());
  } catch {
    throw new Error(`Could not read that link's contents. ${FALLBACK_HINT}`);
  }
  if (bytes.length > MAX_LINK_BYTES) {
    throw new Error('That link points to a file over the 50MB import limit.');
  }
  if (kind === 'direct-json' && !looksLikeCardJson(bytes)) {
    throw new Error(`That link is not a character card. ${FALLBACK_HINT}`);
  }

  let result: ImportResult;
  try {
    result = await importCardData(bytes, fileLabel);
  } catch {
    throw new Error(`That link is not a character card. ${FALLBACK_HINT}`);
  }
  if (!result.card) {
    throw new Error(`That link is not a character card. ${FALLBACK_HINT}`);
  }
  return { kind, sourceLabel: url.hostname, fileLabel, result };
}

/**
 * Fetches a card from a pasted link without saving it, so the caller can
 * show a preview and let the user confirm. Throws with a plain message
 * (including the file-upload / paste fallback) when the link cannot be
 * fetched or does not hold a card.
 */
export async function fetchCardFromLink(input: string): Promise<FetchedLinkCard> {
  const trimmed = input.trim();
  const kind = detectLinkKind(trimmed);
  if (kind === 'invalid') {
    throw new Error(
      'That does not look like a card link. Paste a Chub character link (or author/card), or a direct https link to a .png or .json card file.'
    );
  }

  if (kind === 'chub') {
    let result: ImportResult;
    try {
      result = await importChubCard(trimmed);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      throw new Error(
        message
          ? `${message} ${FALLBACK_HINT}`
          : `Could not fetch that card from Chub. ${FALLBACK_HINT}`
      );
    }
    if (!result.card) {
      throw new Error(`No valid character card returned from Chub. ${FALLBACK_HINT}`);
    }
    return { kind, sourceLabel: 'Chub', fileLabel: parseChubInput(trimmed), result };
  }

  return fetchDirectCard(new URL(trimmed), kind);
}
