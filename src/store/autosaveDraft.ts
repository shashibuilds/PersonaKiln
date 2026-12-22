import type { StoredCard } from '../db';
import type { CharacterCardV3 } from '../schemas/cardSchema';

export interface AutosaveDraft {
  version: 1;
  cardUuid: string;
  savedAt: number;
  baseModificationDate?: number;
  baseFingerprint: string;
  cardData: CharacterCardV3;
}

const DRAFT_KEY_PREFIX = 'personakiln-autosave-draft:';

function draftKey(cardUuid: string): string {
  return `${DRAFT_KEY_PREFIX}${encodeURIComponent(cardUuid)}`;
}

function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'undefined';
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries
    .map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`)
    .join(',')}}`;
}

/**
 * Fingerprints card content without modification_date: saving stamps a new
 * date onto otherwise identical content, and that stamp alone must not make
 * a draft look like different data.
 */
export function fingerprintCardData(cardData: CharacterCardV3): string {
  const normalized = {
    ...cardData,
    data: { ...cardData.data },
  };
  delete normalized.data.modification_date;
  const text = stableStringify(normalized);

  // cyrb53: a compact, deterministic fingerprint for change detection.
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${text.length}:${(h2 >>> 0).toString(16)}:${(h1 >>> 0).toString(16)}`;
}

function parseDraft(raw: string | null, expectedUuid: string): AutosaveDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AutosaveDraft>;
    if (
      parsed.version !== 1 ||
      parsed.cardUuid !== expectedUuid ||
      typeof parsed.savedAt !== 'number' ||
      !Number.isFinite(parsed.savedAt) ||
      typeof parsed.baseFingerprint !== 'string' ||
      !isRecord(parsed.cardData) ||
      !isRecord(parsed.cardData.data) ||
      typeof parsed.cardData.data.name !== 'string'
    ) {
      return null;
    }
    return parsed as AutosaveDraft;
  } catch {
    return null;
  }
}

export function clearAutosaveDraft(cardUuid: string): void {
  try {
    getStorage()?.removeItem(draftKey(cardUuid));
  } catch (err) {
    // A draft that cannot be removed is still safe: recovery compares it
    // against the saved card and discards it when it no longer applies.
    console.error('Failed to clear autosave draft:', err);
  }
}

export function readAutosaveDraft(cardUuid: string): AutosaveDraft | null {
  let raw: string | null;
  try {
    raw = getStorage()?.getItem(draftKey(cardUuid)) ?? null;
  } catch (err) {
    console.error('Failed to read autosave draft:', err);
    return null;
  }
  const draft = parseDraft(raw, cardUuid);
  if (raw && !draft) clearAutosaveDraft(cardUuid);
  return draft;
}

export function listAutosaveDrafts(): AutosaveDraft[] {
  let storage: Storage | null;
  try {
    storage = getStorage();
  } catch (err) {
    console.error('Failed to list autosave drafts:', err);
    return [];
  }
  if (!storage) return [];

  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key?.startsWith(DRAFT_KEY_PREFIX)) keys.push(key);
    }
  } catch (err) {
    console.error('Failed to list autosave drafts:', err);
    return [];
  }

  const drafts: AutosaveDraft[] = [];
  for (const key of keys) {
    let cardUuid: string;
    try {
      cardUuid = decodeURIComponent(key.slice(DRAFT_KEY_PREFIX.length));
    } catch {
      continue;
    }
    const draft = readAutosaveDraft(cardUuid);
    if (draft) drafts.push(draft);
  }
  return drafts;
}

export function writeAutosaveDraft({
  cardUuid,
  cardData,
  baseCardData,
  baseModificationDate,
}: {
  cardUuid: string;
  cardData: CharacterCardV3;
  baseCardData?: CharacterCardV3;
  baseModificationDate?: number;
}): AutosaveDraft | null {
  const storage = getStorage();
  if (!storage) return null;

  const existing = readAutosaveDraft(cardUuid);
  const draft: AutosaveDraft = {
    version: 1,
    cardUuid,
    savedAt: Date.now(),
    // Keep the original base across repeated edits: it identifies the saved
    // card these edits were made against, which is how recovery tells an
    // unsaved edit apart from data saved later somewhere else.
    baseModificationDate: existing?.baseModificationDate ?? baseModificationDate,
    baseFingerprint:
      existing?.baseFingerprint ?? fingerprintCardData(baseCardData ?? cardData),
    cardData,
  };
  storage.setItem(draftKey(cardUuid), JSON.stringify(draft));
  return draft;
}

/**
 * A draft may only be recovered when the saved card is still exactly the
 * version the draft was edited from. If the saved card already contains the
 * draft, or has changed since (newer data, an import, a restore), the draft
 * is discarded rather than overwriting that data. A missing record means the
 * card was deleted, so the draft is discarded too.
 */
export function shouldRecoverAutosaveDraft(
  draft: AutosaveDraft,
  record: StoredCard | undefined,
): boolean {
  if (!record) return false;
  const savedFingerprint = fingerprintCardData(record.cardData);
  if (savedFingerprint === fingerprintCardData(draft.cardData)) return false;
  return savedFingerprint === draft.baseFingerprint;
}

/**
 * After a successful save, clear the draft that was just saved. If the user
 * edited again while the save was running, that newer draft is kept and
 * rebased onto the card that was saved.
 */
export function reconcileAutosaveDraftAfterSave(
  cardUuid: string,
  submittedCardData: CharacterCardV3,
  savedRecord: StoredCard,
): void {
  const draft = readAutosaveDraft(cardUuid);
  if (!draft) return;
  if (fingerprintCardData(draft.cardData) === fingerprintCardData(submittedCardData)) {
    clearAutosaveDraft(cardUuid);
    return;
  }
  const storage = getStorage();
  if (!storage) return;
  const rebased: AutosaveDraft = {
    ...draft,
    baseModificationDate: savedRecord.modification_date,
    baseFingerprint: fingerprintCardData(savedRecord.cardData),
  };
  storage.setItem(draftKey(cardUuid), JSON.stringify(rebased));
}
