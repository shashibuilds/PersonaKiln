// @vitest-environment jsdom
import '../test/setup';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../src/db';
import { createFullBackupJson } from '../src/io/backup';
import { useCardStore } from '../src/store/useCardStore';
import { useToastStore } from '../src/store/useToastStore';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function draftEntries(): Array<Record<string, unknown>> {
  const entries: Array<Record<string, unknown>> = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (!key) continue;
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && 'cardUuid' in parsed && 'cardData' in parsed) {
        entries.push(parsed);
      }
    } catch {
      // Other localStorage values are not drafts.
    }
  }
  return entries;
}

function renameActiveCard(name: string) {
  useCardStore.getState().updateActiveCardData((card) => ({
    ...card,
    data: { ...card.data, name },
  }));
}

function simulateReload() {
  const { saveTimeoutId } = useCardStore.getState();
  if (saveTimeoutId) clearTimeout(saveTimeoutId);
  useCardStore.setState({
    activeCardUuid: null,
    activeCard: null,
    activeCardRecord: null,
    activeCardEmbeddedAssets: {},
    isAssetsDirty: false,
    cards: [],
    undoStack: [],
    redoStack: [],
    saveTimeoutId: null,
    saveState: 'idle',
  });
}

beforeEach(async () => {
  const { saveTimeoutId } = useCardStore.getState();
  if (saveTimeoutId) clearTimeout(saveTimeoutId);
  localStorage.clear();
  await db.cards.clear();
  await db.settings.clear();
  useToastStore.getState().clearToasts();
  simulateReload();
});

afterEach(async () => {
  vi.restoreAllMocks();
  const { saveTimeoutId } = useCardStore.getState();
  if (saveTimeoutId) clearTimeout(saveTimeoutId);
  localStorage.clear();
  await db.cards.clear();
  await db.settings.clear();
  useToastStore.getState().clearToasts();
  simulateReload();
});

describe('autosave draft recovery', () => {
  it('writes a synchronous localStorage draft when an edit schedules autosave', async () => {
    const uuid = await useCardStore.getState().createNewCard('Before reload');

    renameActiveCard('Edited just before close');

    const drafts = draftEntries();
    expect(drafts).toHaveLength(1);
    expect(drafts[0].cardUuid).toBe(uuid);
    expect(drafts[0].savedAt).toEqual(expect.any(Number));
    expect(drafts[0].cardData).toMatchObject({
      data: { name: 'Edited just before close' },
    });

    const saved = await db.cards.where('uuid').equals(uuid).first();
    expect(saved?.name).toBe('Before reload');
  });

  it('recovers a newer draft on load and persists it through autosave', async () => {
    const uuid = await useCardStore.getState().createNewCard('Saved version');
    renameActiveCard('Recovered draft');

    simulateReload();
    await useCardStore.getState().loadCardsFromDb();
    expect(useCardStore.getState().cards.find((card) => card.uuid === uuid)?.name).toBe(
      'Recovered draft',
    );

    await useCardStore.getState().selectCardForEditing(uuid);
    expect(useCardStore.getState().activeCard?.data.name).toBe('Recovered draft');

    await sleep(1100);
    const saved = await db.cards.where('uuid').equals(uuid).first();
    expect(saved?.name).toBe('Recovered draft');
    expect(saved?.cardData.data.name).toBe('Recovered draft');
    expect(draftEntries()).toHaveLength(0);
  });

  it('discards a draft when the saved card is newer', async () => {
    const uuid = await useCardStore.getState().createNewCard('Original');
    renameActiveCard('Older draft');

    const record = await db.cards.where('uuid').equals(uuid).first();
    expect(record?.id).toBeDefined();
    const newerCard = JSON.parse(JSON.stringify(record!.cardData));
    newerCard.data.name = 'Newer saved version';
    const newerDate = Math.floor(Date.now() / 1000) + 60;
    newerCard.data.modification_date = newerDate;
    await db.cards.update(record!.id!, {
      name: 'Newer saved version',
      modification_date: newerDate,
      cardData: newerCard,
    });

    simulateReload();
    await useCardStore.getState().loadCardsFromDb();
    await useCardStore.getState().selectCardForEditing(uuid);
    await sleep(900);

    expect(useCardStore.getState().activeCard?.data.name).toBe('Newer saved version');
    const saved = await db.cards.where('uuid').equals(uuid).first();
    expect(saved?.name).toBe('Newer saved version');
    expect(draftEntries()).toHaveLength(0);
  });

  it('discards a draft for a deleted card instead of restoring it', async () => {
    const uuid = await useCardStore.getState().createNewCard('Deleted card');
    renameActiveCard('Draft for deleted card');
    await db.cards.where('uuid').equals(uuid).delete();

    simulateReload();
    await useCardStore.getState().loadCardsFromDb();
    await useCardStore.getState().selectCardForEditing(uuid);

    expect(useCardStore.getState().cards).toHaveLength(0);
    expect(useCardStore.getState().activeCardUuid).toBeNull();
    expect(await db.cards.where('uuid').equals(uuid).first()).toBeUndefined();
    expect(draftEntries()).toHaveLength(0);
  });

  it('clears the draft after a successful save', async () => {
    const uuid = await useCardStore.getState().createNewCard('Before save');
    renameActiveCard('Saved edit');
    expect(draftEntries()).toHaveLength(1);

    const { saveTimeoutId } = useCardStore.getState();
    if (saveTimeoutId) clearTimeout(saveTimeoutId);
    useCardStore.setState({ saveTimeoutId: null });
    await useCardStore.getState().saveActiveCardMetadata();

    const saved = await db.cards.where('uuid').equals(uuid).first();
    expect(saved?.name).toBe('Saved edit');
    expect(draftEntries()).toHaveLength(0);
  });

  it('persists a recovered draft to IndexedDB on load so a backup includes the edit', async () => {
    const uuid = await useCardStore.getState().createNewCard('Before reload');
    renameActiveCard('Edited just before close');

    simulateReload();
    await useCardStore.getState().loadCardsFromDb();
    // The card is never opened; a backup made now must still have the edit.
    expect(useCardStore.getState().activeCardUuid).toBeNull();

    const backup = JSON.parse(await createFullBackupJson()) as {
      cards: Array<{ uuid: string; name: string; cardData: { data: { name: string } } }>;
    };
    const backedUp = backup.cards.find((card) => card.uuid === uuid);
    expect(backedUp?.name).toBe('Edited just before close');
    expect(backedUp?.cardData.data.name).toBe('Edited just before close');
    expect(draftEntries()).toHaveLength(0);
  });

  it('keeps undo able to restore the old version after load-time draft recovery', async () => {
    const uuid = await useCardStore.getState().createNewCard('Old version');
    renameActiveCard('Recovered edit');

    simulateReload();
    await useCardStore.getState().loadCardsFromDb();
    await useCardStore.getState().selectCardForEditing(uuid);
    expect(useCardStore.getState().activeCard?.data.name).toBe('Recovered edit');

    useCardStore.getState().undo();
    expect(useCardStore.getState().activeCard?.data.name).toBe('Old version');
  });

  it('keeps the draft when the load-time IndexedDB write fails, then retries on next load', async () => {
    const uuid = await useCardStore.getState().createNewCard('Before reload');
    renameActiveCard('Edited just before close');
    simulateReload();

    vi.spyOn(db.cards, 'update').mockRejectedValueOnce(new Error('write failed'));
    await useCardStore.getState().loadCardsFromDb();

    // Draft kept for a later retry; the Library still shows the edit.
    expect(draftEntries()).toHaveLength(1);
    expect(useCardStore.getState().cards.find((card) => card.uuid === uuid)?.name).toBe(
      'Edited just before close',
    );
    const stillOld = await db.cards.where('uuid').equals(uuid).first();
    expect(stillOld?.name).toBe('Before reload');

    await useCardStore.getState().loadCardsFromDb();
    const saved = await db.cards.where('uuid').equals(uuid).first();
    expect(saved?.name).toBe('Edited just before close');
    expect(draftEntries()).toHaveLength(0);
  });

  it('handles localStorage being full without breaking the edit', async () => {
    await useCardStore.getState().createNewCard('Quota test');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });

    expect(() => renameActiveCard('Edit despite full storage')).not.toThrow();
    expect(useCardStore.getState().activeCard?.data.name).toBe('Edit despite full storage');
    expect(useToastStore.getState().toasts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'error',
          title: expect.stringMatching(/draft|storage/i),
        }),
      ]),
    );
  });
});
