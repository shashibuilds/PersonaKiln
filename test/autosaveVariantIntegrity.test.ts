// @vitest-environment jsdom
import './setup';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { db } from '../src/db';
import { LIMITS } from '../src/schemas/limits';
import { useCardStore } from '../src/store/useCardStore';
import { useToastStore } from '../src/store/useToastStore';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function editActiveCard(patch: Record<string, unknown>) {
  useCardStore.getState().updateActiveCardData((card) => ({
    ...card,
    data: { ...card.data, ...patch },
  }));
}

function hideTab() {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => 'hidden',
  });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(async () => {
  const { saveTimeoutId } = useCardStore.getState();
  if (saveTimeoutId) clearTimeout(saveTimeoutId);
  await db.cards.clear();
  await db.settings.clear();
  localStorage.clear();
  useToastStore.getState().clearToasts();
  useCardStore.setState({
    activeCardUuid: null,
    activeCard: null,
    activeCardRecord: null,
    cards: [],
    saveTimeoutId: null,
    saveState: 'idle',
  });
});

afterEach(() => {
  const { saveTimeoutId } = useCardStore.getState();
  if (saveTimeoutId) clearTimeout(saveTimeoutId);
  vi.restoreAllMocks();
});

describe('autosave without a full card reload', () => {
  it('saveActiveCardMetadata and saveActiveCard update the card in place without db.cards.toArray()', async () => {
    const first = await useCardStore.getState().createNewCard('First');
    const second = await useCardStore.getState().createNewCard('Second');
    await useCardStore.getState().selectCardForEditing(first);
    const orderBefore = useCardStore.getState().cards.map((c) => c.uuid);
    expect(orderBefore).toContain(second);

    const toArraySpy = vi.spyOn(db.cards, 'toArray');

    editActiveCard({ name: 'First Renamed' });
    await useCardStore.getState().saveActiveCardMetadata();

    expect(toArraySpy).not.toHaveBeenCalled();
    expect(useCardStore.getState().cards.map((c) => c.uuid)).toEqual(orderBefore);
    expect(
      useCardStore.getState().cards.find((c) => c.uuid === first)?.name,
    ).toBe('First Renamed');

    editActiveCard({ name: 'First Renamed Again' });
    await useCardStore.getState().saveActiveCard();

    expect(toArraySpy).not.toHaveBeenCalled();
    expect(useCardStore.getState().cards.map((c) => c.uuid)).toEqual(orderBefore);
    expect(
      useCardStore.getState().cards.find((c) => c.uuid === first)?.name,
    ).toBe('First Renamed Again');
  });
});

describe('createVariant integrity', () => {
  it('includes an edit made inside the 800 ms autosave window', async () => {
    const sourceUuid = await useCardStore.getState().createNewCard('Hero');
    editActiveCard({ description: 'Edited just now, not yet autosaved.' });

    const variantUuid = await useCardStore
      .getState()
      .createVariant(sourceUuid, 'Fresh Variant');

    const variant = await db.cards.where('uuid').equals(variantUuid).first();
    expect(variant?.cardData.data.description).toBe(
      'Edited just now, not yet autosaved.',
    );
  });

  it('succeeds on a 100-character card name without exceeding LIMITS.NAME', async () => {
    const longName = 'N'.repeat(LIMITS.NAME);
    const sourceUuid = 'long-name-source';
    await db.cards.add({
      uuid: sourceUuid,
      name: longName,
      tags: [],
      creator: 'Tester',
      cardData: {
        spec: 'chara_card_v3' as const,
        spec_version: '3.0' as const,
        data: {
          name: longName,
          description: '',
          personality: '',
          scenario: '',
          first_mes: '',
          mes_example: '',
          creator_notes: '',
          system_prompt: '',
          post_history_instructions: '',
          tags: [],
          creator: 'Tester',
          character_version: '1.0',
          alternate_greetings: [],
          group_only_greetings: [],
          extensions: {},
        },
      },
    });
    await useCardStore.getState().loadCardsFromDb();
    await useCardStore.getState().selectCardForEditing(sourceUuid);

    const variantUuid = await useCardStore
      .getState()
      .createVariant(sourceUuid, 'Variant');

    const variant = await db.cards.where('uuid').equals(variantUuid).first();
    expect(variant).toBeDefined();
    expect(variant!.name.length).toBeLessThanOrEqual(LIMITS.NAME);
    expect(variant!.cardData.data.name.length).toBeLessThanOrEqual(LIMITS.NAME);
    expect(variant!.name.endsWith('(Variant)')).toBe(true);
  });
});

describe('tab-hide flush', () => {
  it('updates name, tags and creator on the stored record', async () => {
    const uuid = await useCardStore.getState().createNewCard('Before Hide');
    editActiveCard({
      name: 'After Hide',
      tags: ['hidden', 'flushed'],
      creator: 'Tab Hider',
    });
    expect(useCardStore.getState().saveState).toBe('saving');

    hideTab();
    await sleep(100);

    const record = await db.cards.where('uuid').equals(uuid).first();
    expect(record?.name).toBe('After Hide');
    expect(record?.tags).toEqual(['hidden', 'flushed']);
    expect(record?.creator).toBe('Tab Hider');
    expect(record?.cardData.data.name).toBe('After Hide');
  });

  it('formats Zod errors cleanly in the error toast', async () => {
    await useCardStore.getState().createNewCard('Oversized Creator');
    editActiveCard({ creator: 'x'.repeat(2001) });
    // Keep the tab-hide flush as the only save path: stop the 800 ms
    // autosave timer, whose own toast would mask the flush toast.
    const { saveTimeoutId } = useCardStore.getState();
    if (saveTimeoutId) clearTimeout(saveTimeoutId);
    useCardStore.setState({ saveTimeoutId: null, saveState: 'saving' });

    // Dexie's Collection.modify() does not run the updating validation
    // hook, so simulate the storage layer rejecting with a Zod error.
    const zodError = Object.assign(
      new Error('Too big: expected string to have <=2000 characters'),
      {
        issues: [
          {
            code: 'too_big',
            origin: 'string',
            maximum: 2000,
            path: ['data', 'creator'],
            message: 'Too big: expected string to have <=2000 characters',
          },
        ],
      },
    );
    vi.spyOn(db.cards, 'where').mockImplementation(
      () =>
        ({
          equals: () => ({
            modify: () => Promise.reject(zodError),
          }),
        }) as never,
    );

    hideTab();

    await vi.waitFor(
      () => {
        expect(
          useToastStore
            .getState()
            .toasts.some((t) => t.title === 'Failed to save card'),
        ).toBe(true);
      },
      { timeout: 3000 },
    );
    const errorToast = useToastStore
      .getState()
      .toasts.find((t) => t.title === 'Failed to save card');
    expect(errorToast).toBeDefined();
    expect(errorToast!.message).toContain(
      'Creator: is too long (limit 2,000 characters)',
    );
    expect(errorToast!.message).not.toContain('Too big: expected string');
  });
});
