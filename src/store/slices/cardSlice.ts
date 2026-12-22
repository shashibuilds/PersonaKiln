import type { StateCreator } from 'zustand';
import { db, type StoredCard, type StoredLorebook, type CrucibleVector, type CrucibleScenario, DEFAULT_CRUCIBLE_VECTORS } from '../../db';
import type { CharacterCardV3 } from '../../schemas/cardSchema';
import { createNewDefaultCard } from '../../utils/cardDefaults';
import { describeStorageError } from '../../utils/storageErrors';
import { LIMITS } from '../../schemas/limits';
import { useToastStore } from '../useToastStore';
import {
  clearAutosaveDraft,
  fingerprintCardData,
  listAutosaveDrafts,
  readAutosaveDraft,
  reconcileAutosaveDraftAfterSave,
  shouldRecoverAutosaveDraft,
  writeAutosaveDraft,
} from '../autosaveDraft';
import type { CardStore, CardSlice, UndoState } from './types';
import { requestPersistentStorageOnce } from './sessionSlice';

const MAX_UNDO_STACK_SIZE = 50;
let lastUndoPushTime = 0;
let loadCardsRequestId = 0;
let loadLorebooksRequestId = 0;
let autosaveInFlight: Promise<void> | null = null;
let draftStorageErrorShown = false;

export const createCardSlice: StateCreator<CardStore, [], [], CardSlice> = (set, get) => {
  const reportDraftStorageError = (err: unknown) => {
    console.error('Failed to save autosave draft:', err);
    if (draftStorageErrorShown) return;
    draftStorageErrorShown = true;
    const errorName = err instanceof Error ? err.name : (err as { name?: unknown })?.name;
    const errorMessage =
      err instanceof Error ? err.message : (err as { message?: unknown })?.message;
    const isQuotaError =
      errorName === 'QuotaExceededError' ||
      (typeof errorMessage === 'string' && /quota|storage.*full/i.test(errorMessage));
    useToastStore.getState().showToast({
      title: 'Autosave draft could not be saved',
      message: isQuotaError
        ? 'Browser storage is full, so the latest edit could not be kept as a draft. Keep this tab open until the card saves.'
        : describeStorageError(err),
      type: 'error',
    });
  };

  // Writes the unsaved card synchronously, before the debounced autosave.
  // This is the copy that survives a reload or tab close inside the 800 ms
  // window, when the async IndexedDB exit save may not finish.
  const persistActiveCardDraft = () => {
    const { activeCardUuid, activeCard, activeCardRecord, cards } = get();
    if (!activeCardUuid || !activeCard) return;
    const baseRecord =
      activeCardRecord?.uuid === activeCardUuid
        ? activeCardRecord
        : cards.find((card) => card.uuid === activeCardUuid);
    try {
      writeAutosaveDraft({
        cardUuid: activeCardUuid,
        cardData: activeCard,
        baseCardData: baseRecord?.cardData,
        baseModificationDate:
          baseRecord?.modification_date ?? baseRecord?.cardData.data.modification_date,
      });
      draftStorageErrorShown = false;
    } catch (err) {
      reportDraftStorageError(err);
    }
  };

  const reconcileDraftAfterSave = (
    cardUuid: string,
    submittedCardData: CharacterCardV3,
    savedRecord: StoredCard,
  ) => {
    try {
      reconcileAutosaveDraftAfterSave(cardUuid, submittedCardData, savedRecord);
      draftStorageErrorShown = false;
    } catch (err) {
      reportDraftStorageError(err);
    }
  };

  // Writes a recoverable draft into IndexedDB during load, so the edit is
  // really saved even if the card is never opened — a backup exported from
  // the Library reads IndexedDB, not the in-memory list. The pre-edit
  // version is pushed onto the persisted undo stack in the same transaction,
  // so undo can still restore it when the card is opened. The draft is
  // cleared only after the write succeeds; if the write throws, the caller
  // keeps the draft so a later load can retry.
  const persistRecoveredDraft = async (
    draft: ReturnType<typeof listAutosaveDrafts>[number],
    record: StoredCard,
  ): Promise<StoredCard> => {
    if (!record.id) {
      throw new Error(`Saved card ${draft.cardUuid} has no database id`);
    }
    const now = Math.floor(Date.now() / 1000);
    const updatedCard: CharacterCardV3 = {
      ...draft.cardData,
      data: {
        ...draft.cardData.data,
        modification_date: now,
      },
    };

    let savedRecord: StoredCard | undefined;
    await db.transaction('rw', db.cards, db.settings, async () => {
      await db.cards.update(record.id!, {
        name: updatedCard.data.name,
        tags: updatedCard.data.tags || [],
        creator: updatedCard.data.creator || '',
        modification_date: now,
        cardData: updatedCard,
      });

      const historyRec = await db.settings.get(`editor_history_${draft.cardUuid}`);
      const undoStack: UndoState[] = historyRec?.value?.undoStack || [];
      const topUndo = undoStack[undoStack.length - 1];
      if (
        !topUndo ||
        fingerprintCardData(topUndo.cardData) !== fingerprintCardData(record.cardData)
      ) {
        await db.settings.put({
          key: `editor_history_${draft.cardUuid}`,
          value: {
            undoStack: [
              ...undoStack,
              { cardData: JSON.parse(JSON.stringify(record.cardData)) },
            ].slice(-MAX_UNDO_STACK_SIZE),
            redoStack: [],
          },
        });
      }

      savedRecord = await db.cards.where('uuid').equals(draft.cardUuid).first();
    });

    if (!savedRecord) {
      throw new Error(`Saved card ${draft.cardUuid} could not be read back`);
    }
    // Clear the draft that was just saved; a newer edit made while the
    // write was running is kept and rebased onto the saved card.
    reconcileDraftAfterSave(draft.cardUuid, updatedCard, savedRecord);
    if (get().activeCardUuid === draft.cardUuid) {
      set({ activeCardRecord: savedRecord });
    }
    return savedRecord;
  };

  // Flushes a pending or running autosave of the previous card while it is
  // still active, so a card switch never drops, re-saves or hides it. It
  // never throws: a failed save is already reported by its own toast, and
  // the switch still happens.
  const flushAutosave = async (): Promise<void> => {
    if (autosaveInFlight) {
      await autosaveInFlight;
    }
    const pendingId = get().saveTimeoutId;
    if (pendingId) {
      clearTimeout(pendingId);
      set({ saveTimeoutId: null });
      try {
        await get().saveActiveCardMetadata();
      } catch (err) {
        console.error('Failed to flush autosave before switching cards:', err);
        set({ saveState: 'error' });
      }
      if (get().saveState !== 'error') {
        set({ saveState: 'idle' });
      }
    }
  };

  // After saving one card, swap just that record into the in-memory list
  // instead of reloading every card from IndexedDB. Existing order is
  // kept; a full reload happens only when the card is not in the list yet
  // (or could not be read back).
  const syncSavedCardInList = async (
    savedRecord: StoredCard | undefined,
  ): Promise<void> => {
    if (!savedRecord || !get().cards.some((card) => card.uuid === savedRecord.uuid)) {
      await get().loadCardsFromDb();
      return;
    }
    set({
      cards: get().cards.map((card) =>
        card.uuid === savedRecord.uuid ? savedRecord : card,
      ),
    });
  };

  return {
  cards: [],
  isLoadingCards: false,
  lorebooks: [],

  activeCardUuid: null,
  activeCard: null,
  activeCardRecord: null,
  activeCardEmbeddedAssets: {},
  isAssetsDirty: false,

  saveState: 'idle',
  saveTimeoutId: null,

  triggerAutosave: () => {
    persistActiveCardDraft();
    const { saveTimeoutId } = get();
    if (saveTimeoutId) clearTimeout(saveTimeoutId);

    set({
      saveState: 'saving',
      saveTimeoutId: setTimeout(async () => {
        // The id is cleared first, so a later flush can tell "pending" from
        // "already saved" instead of re-saving on every switch.
        set({ saveTimeoutId: null });
        const promise = (async () => {
          try {
            await get().saveActiveCardMetadata();
            if (get().saveState !== 'error') {
              set({ saveState: 'saved' });
              // Reset to idle after 2 seconds
              setTimeout(() => set((s) => (s.saveState === 'saved' ? { saveState: 'idle' } : {})), 2000);
            }
          } catch (err) {
            console.error('Autosave failed:', err);
            set({ saveState: 'error' });
            useToastStore.getState().showToast({
              title: 'Autosave failed — changes may be lost',
              message: err instanceof Error ? err.message : 'Database error',
              type: 'error',
            });
          }
        })();
        autosaveInFlight = promise;
        try {
          await promise;
        } finally {
          if (autosaveInFlight === promise) autosaveInFlight = null;
        }
      }, 800),
    });
  },

  undoStack: [],
  redoStack: [],

  loadCardsFromDb: async () => {
    const currentReq = ++loadCardsRequestId;
    if (get().cards.length === 0) {
      set({ isLoadingCards: true });
    }
    try {
      const allCards = await db.cards.toArray();
      if (currentReq !== loadCardsRequestId) return;

      // Recover drafts on load. Drafts for deleted cards, or cards saved
      // again since the draft was made, are discarded here so they can
      // never overwrite newer data. Recoverable drafts are written to
      // IndexedDB straight away, so the edit is saved even if the card is
      // never opened; the draft is cleared only after that write succeeds.
      const recoverableDrafts = new Map<string, ReturnType<typeof listAutosaveDrafts>[number]>();
      for (const draft of listAutosaveDrafts()) {
        const record = allCards.find((card) => card.uuid === draft.cardUuid);
        if (shouldRecoverAutosaveDraft(draft, record)) {
          recoverableDrafts.set(draft.cardUuid, draft);
        } else {
          clearAutosaveDraft(draft.cardUuid);
        }
      }

      const persistedRecords = new Map<string, StoredCard>();
      const unpersistedDrafts = new Map<string, ReturnType<typeof listAutosaveDrafts>[number]>();
      for (const draft of recoverableDrafts.values()) {
        const record = allCards.find((card) => card.uuid === draft.cardUuid)!;
        try {
          persistedRecords.set(draft.cardUuid, await persistRecoveredDraft(draft, record));
        } catch (err) {
          // Keep the draft so a later load can retry, and still show the
          // edit in the Library meanwhile. Never crash the load.
          console.error('Failed to persist recovered autosave draft:', err);
          useToastStore.getState().showToast({
            title: 'Recovered edit could not be saved yet',
            message: `The draft is kept and will be retried on next load. ${describeStorageError(err)}`,
            type: 'error',
          });
          unpersistedDrafts.set(draft.cardUuid, draft);
        }
      }
      if (currentReq !== loadCardsRequestId) return;

      const cardsWithDrafts = allCards.map((record) => {
        const persisted = persistedRecords.get(record.uuid);
        if (persisted) return persisted;
        const draft = unpersistedDrafts.get(record.uuid);
        if (!draft) return record;
        return {
          ...record,
          name: draft.cardData.data.name || record.name,
          tags: draft.cardData.data.tags || [],
          creator: draft.cardData.data.creator || '',
          modification_date: Math.max(
            record.modification_date || 0,
            Math.floor(draft.savedAt / 1000),
          ),
          cardData: draft.cardData,
        };
      });

      cardsWithDrafts.sort((a, b) => {
        if (a.order !== undefined && b.order !== undefined) {
          return a.order - b.order;
        }
        if (a.order !== undefined) return -1;
        if (b.order !== undefined) return 1;
        return (b.modification_date || 0) - (a.modification_date || 0);
      });
      set({ cards: cardsWithDrafts, isLoadingCards: false });
    } catch (error) {
      if (currentReq !== loadCardsRequestId) return;
      console.error('Failed to load cards from IndexedDB:', error);
      set({ isLoadingCards: false });
    }
  },

  loadLorebooksFromDb: async () => {
    const currentReq = ++loadLorebooksRequestId;
    try {
      const allLorebooks = await db.lorebooks.toArray();
      if (currentReq !== loadLorebooksRequestId) return;
      set({ lorebooks: allLorebooks });
    } catch (error) {
      if (currentReq !== loadLorebooksRequestId) return;
      console.error('Failed to load lorebooks from IndexedDB:', error);
    }
  },

  selectCardForEditing: async (uuid) => {
    // Flush while the previous card is still active, even when switching to
    // the same card again.
    await flushAutosave();
    const record = await db.cards.where('uuid').equals(uuid).first();
    if (record) {
      lastUndoPushTime = 0;

      let initialUndoStack: UndoState[] = [];
      let initialRedoStack: UndoState[] = [];
      try {
        const historyRec = await db.settings.get(`editor_history_${uuid}`);
        if (historyRec && historyRec.value) {
          initialUndoStack = historyRec.value.undoStack || [];
          initialRedoStack = historyRec.value.redoStack || [];
        }
      } catch (err) {
        console.error('Failed to load undo history:', err);
      }

      const draft = readAutosaveDraft(uuid);
      const recoverDraft = !!draft && shouldRecoverAutosaveDraft(draft, record);
      if (draft && !recoverDraft) {
        clearAutosaveDraft(uuid);
      }
      if (recoverDraft && draft) {
        const topUndo = initialUndoStack[initialUndoStack.length - 1];
        if (
          !topUndo ||
          fingerprintCardData(topUndo.cardData) !== fingerprintCardData(record.cardData)
        ) {
          initialUndoStack = [
            ...initialUndoStack,
            { cardData: JSON.parse(JSON.stringify(record.cardData)) },
          ].slice(-MAX_UNDO_STACK_SIZE);
        }
        initialRedoStack = [];
      }

      set({
        activeCardUuid: uuid,
        editorField: null,
        activeCard: recoverDraft && draft ? draft.cardData : record.cardData,
        activeCardRecord: record,
        activeCardEmbeddedAssets: record.embeddedAssets || {},
        isAssetsDirty: false,
        undoStack: initialUndoStack,
        redoStack: initialRedoStack,
      });

      if (recoverDraft) {
        // Persist the recovered edit through the normal autosave path. The
        // draft stays in localStorage until that save succeeds.
        get().triggerAutosave();
      }
    } else {
      // Deleted cards are never restored from a draft.
      clearAutosaveDraft(uuid);
    }
  },

  createNewCard: async (name = 'New Character') => {
    requestPersistentStorageOnce();
    const newCard = createNewDefaultCard(name);
    const uuid = crypto.randomUUID();
    const currentCards = get().cards;
    const minOrder = currentCards.length > 0 ? Math.min(...currentCards.map((c) => c.order ?? 0)) : 0;
    const record: StoredCard = {
      uuid,
      name: newCard.data.name,
      tags: newCard.data.tags || [],
      creator: newCard.data.creator || '',
      creation_date: newCard.data.creation_date,
      modification_date: newCard.data.modification_date,
      order: minOrder - 1,
      cardData: newCard,
      embeddedAssets: {},
      testSuites: DEFAULT_CRUCIBLE_VECTORS,
    };

    await db.cards.add(record);
    await get().loadCardsFromDb();
    await get().selectCardForEditing(uuid);
    return uuid;
  },

  createVariant: async (sourceUuid: string, label = 'Variant'): Promise<string> => {
    requestPersistentStorageOnce();
    // Flush a pending autosave first, so an edit made inside the 800 ms
    // window is in IndexedDB before the source card is read and cloned.
    await flushAutosave();
    const source = await db.cards.where('uuid').equals(sourceUuid).first();
    if (!source) {
      throw new Error(`Source card with UUID ${sourceUuid} not found`);
    }
    const newUuid = crypto.randomUUID
      ? crypto.randomUUID()
      : `variant_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const now = Math.floor(Date.now() / 1000);

    const cleanLabel = label.trim() || 'Variant';
    // Cap the generated name at the storage limit, trimming the base name
    // first so the label survives; a label that alone fills the limit is
    // trimmed inside the parentheses.
    const labelSuffix = ` (${cleanLabel})`;
    const variantName =
      labelSuffix.length <= LIMITS.NAME
        ? `${source.name.slice(0, LIMITS.NAME - labelSuffix.length)}${labelSuffix}`
        : `(${cleanLabel.slice(0, LIMITS.NAME - 2)})`;

    // Deep-clone cardData, testSuites, scenarios, embeddedAssets
    const clonedCardData: CharacterCardV3 = JSON.parse(JSON.stringify(source.cardData));
    if (clonedCardData.data) {
      clonedCardData.data.name = variantName;
      clonedCardData.data.modification_date = now;
    }

    const clonedTestSuites: CrucibleVector[] = source.testSuites
      ? JSON.parse(JSON.stringify(source.testSuites))
      : JSON.parse(JSON.stringify(DEFAULT_CRUCIBLE_VECTORS));

    const clonedScenarios: CrucibleScenario[] = source.scenarios
      ? JSON.parse(JSON.stringify(source.scenarios))
      : [];

    const clonedAssets: Record<string, Uint8Array> = {};
    if (source.embeddedAssets) {
      for (const [k, v] of Object.entries(source.embeddedAssets)) {
        clonedAssets[k] = new Uint8Array(v);
      }
    }

    const currentCards = get().cards;
    const minOrder = currentCards.length > 0 ? Math.min(...currentCards.map((c) => c.order ?? 0)) : 0;

    const variantRecord: StoredCard = {
      uuid: newUuid,
      name: variantName,
      tags: [...(source.tags || [])],
      creator: source.creator || '',
      creation_date: now,
      modification_date: now,
      order: minOrder - 1,
      cardData: clonedCardData,
      embeddedAssets: clonedAssets,
      testSuites: clonedTestSuites,
      scenarios: clonedScenarios,
      snapshots: [],
      variantOf: sourceUuid,
      variantLabel: cleanLabel,
      avatarUrl: source.avatarUrl,
      schemaVersion: 5,
    };

    await db.cards.add(variantRecord);
    await get().loadCardsFromDb();
    await get().selectCardForEditing(newUuid);
    return newUuid;
  },

  saveActiveCard: async () => {
    requestPersistentStorageOnce();
    try {
      const { activeCardUuid, activeCard, activeCardEmbeddedAssets, isAssetsDirty } = get();
      if (!activeCardUuid || !activeCard) return;

      const now = Math.floor(Date.now() / 1000);
      const updatedCard: CharacterCardV3 = {
        ...activeCard,
        data: {
          ...activeCard.data,
          modification_date: now,
        },
      };

      const existingRecord = await db.cards.where('uuid').equals(activeCardUuid).first();
      let savedRecord: StoredCard | undefined;
      if (existingRecord && existingRecord.id) {
        const updatePayload: Partial<StoredCard> = {
          name: updatedCard.data.name,
          tags: updatedCard.data.tags || [],
          creator: updatedCard.data.creator || '',
          modification_date: now,
          cardData: updatedCard,
        };

        if (isAssetsDirty) {
          updatePayload.embeddedAssets = activeCardEmbeddedAssets;
        }

        await db.cards.update(existingRecord.id, updatePayload);
        savedRecord = await db.cards.where('uuid').equals(activeCardUuid).first();
        if (savedRecord) {
          reconcileDraftAfterSave(activeCardUuid, updatedCard, savedRecord);
        } else {
          clearAutosaveDraft(activeCardUuid);
        }

        if (
          isAssetsDirty &&
          get().activeCardUuid === activeCardUuid &&
          get().activeCardEmbeddedAssets === activeCardEmbeddedAssets
        ) {
          set({ isAssetsDirty: false });
        }

        await db.settings.put({
          key: `editor_history_${activeCardUuid}`,
          value: {
            undoStack: get().undoStack,
            redoStack: get().redoStack,
          },
        });
      } else {
        clearAutosaveDraft(activeCardUuid);
      }

      if (get().activeCardUuid === activeCardUuid) {
        const currentCard = get().activeCard;
        set({
          // Do not overwrite an edit made while this save was running.
          activeCard:
            currentCard &&
            fingerprintCardData(currentCard) === fingerprintCardData(activeCard)
              ? updatedCard
              : currentCard,
          activeCardRecord: savedRecord ?? get().activeCardRecord,
        });
      }
      await syncSavedCardInList(savedRecord);
    } catch (err) {
      console.error('Failed to save card metadata:', err);
      set({ saveState: 'error' });
      useToastStore.getState().showToast({
        title: 'Failed to save card',
        message: describeStorageError(err),
        type: 'error',
      });
    }
  },

  saveActiveCardMetadata: async () => {
    requestPersistentStorageOnce();
    try {
      const { activeCardUuid, activeCard } = get();
      if (!activeCardUuid || !activeCard) return;

      const now = Math.floor(Date.now() / 1000);
      const updatedCard: CharacterCardV3 = {
        ...activeCard,
        data: {
          ...activeCard.data,
          modification_date: now,
        },
      };

      const existingRecord = await db.cards.where('uuid').equals(activeCardUuid).first();
      let savedRecord: StoredCard | undefined;
      if (existingRecord && existingRecord.id) {
        await db.cards.update(existingRecord.id, {
          name: updatedCard.data.name,
          tags: updatedCard.data.tags || [],
          creator: updatedCard.data.creator || '',
          modification_date: now,
          cardData: updatedCard,
        });
        savedRecord = await db.cards.where('uuid').equals(activeCardUuid).first();
        if (savedRecord) {
          reconcileDraftAfterSave(activeCardUuid, updatedCard, savedRecord);
        } else {
          clearAutosaveDraft(activeCardUuid);
        }

        // Persist undo/redo history to settings
        await db.settings.put({
          key: `editor_history_${activeCardUuid}`,
          value: {
            undoStack: get().undoStack,
            redoStack: get().redoStack,
          },
        });
      } else {
        clearAutosaveDraft(activeCardUuid);
      }

      if (get().activeCardUuid === activeCardUuid) {
        const currentCard = get().activeCard;
        set({
          // Do not overwrite an edit made while this save was running.
          activeCard:
            currentCard &&
            fingerprintCardData(currentCard) === fingerprintCardData(activeCard)
              ? updatedCard
              : currentCard,
          activeCardRecord: savedRecord ?? get().activeCardRecord,
        });
      }
      await syncSavedCardInList(savedRecord);
    } catch (err) {
      console.error('Failed to save card metadata:', err);
      set({ saveState: 'error' });
      useToastStore.getState().showToast({
        title: 'Failed to save card',
        message: describeStorageError(err),
        type: 'error',
      });
    }
  },

  updateActiveCardData: (updater, options = {}) => {
    const currentCard = get().activeCard;
    if (!currentCard) return;

    // Compute the complete edit before touching undo/redo. If the updater throws,
    // the card and its history remain unchanged.
    const nextCard = updater(currentCard);
    const now = Date.now();
    const shouldPushUndo =
      options.forceUndo === true || get().undoStack.length === 0 || now - lastUndoPushTime > 500;
    lastUndoPushTime = options.forceUndo === true ? 0 : now;

    set((state) => ({
      activeCard: nextCard,
      undoStack: shouldPushUndo
        ? [...state.undoStack, { cardData: JSON.parse(JSON.stringify(currentCard)) }].slice(
            -MAX_UNDO_STACK_SIZE
          )
        : state.undoStack,
      redoStack: [],
    }));
    get().triggerAutosave();
  },

  updateActiveCardTestSuites: async (testSuites: CrucibleVector[]) => {
    const { activeCardUuid, activeCardRecord, cards } = get();
    if (!activeCardUuid) return;

    if (activeCardRecord) {
      set({
        activeCardRecord: {
          ...activeCardRecord,
          testSuites,
        },
      });
    }

    const updatedCards = cards.map((c) => (c.uuid === activeCardUuid ? { ...c, testSuites } : c));
    set({ cards: updatedCards });

    const existingRecord = await db.cards.where('uuid').equals(activeCardUuid).first();
    if (existingRecord && existingRecord.id) {
      await db.cards.update(existingRecord.id, { testSuites });
    }
  },

  updateActiveCardScenarios: async (scenarios: CrucibleScenario[]) => {
    const { activeCardUuid, activeCardRecord, cards } = get();
    if (!activeCardUuid) return;

    if (activeCardRecord) {
      set({
        activeCardRecord: {
          ...activeCardRecord,
          scenarios,
        },
      });
    }

    const updatedCards = cards.map((c) => (c.uuid === activeCardUuid ? { ...c, scenarios } : c));
    set({ cards: updatedCards });

    const existingRecord = await db.cards.where('uuid').equals(activeCardUuid).first();
    if (existingRecord && existingRecord.id) {
      await db.cards.update(existingRecord.id, { scenarios });
    }
  },

  undo: () => {
    const { undoStack, activeCard } = get();
    if (undoStack.length === 0 || !activeCard) return;

    lastUndoPushTime = 0;
    const previousState = undoStack[undoStack.length - 1];
    const newUndoStack = undoStack.slice(0, -1);

    set((state) => ({
      activeCard: JSON.parse(JSON.stringify(previousState.cardData)),
      undoStack: newUndoStack,
      redoStack: [{ cardData: JSON.parse(JSON.stringify(activeCard)) }, ...state.redoStack].slice(
        0,
        MAX_UNDO_STACK_SIZE
      ),
    }));

    persistActiveCardDraft();
    get().saveActiveCardMetadata();
  },

  redo: () => {
    const { redoStack, activeCard } = get();
    if (redoStack.length === 0 || !activeCard) return;

    lastUndoPushTime = 0;
    const nextState = redoStack[0];
    const newRedoStack = redoStack.slice(1);

    set((state) => ({
      activeCard: JSON.parse(JSON.stringify(nextState.cardData)),
      undoStack: [...state.undoStack, { cardData: JSON.parse(JSON.stringify(activeCard)) }].slice(
        -MAX_UNDO_STACK_SIZE
      ),
      redoStack: newRedoStack,
    }));

    persistActiveCardDraft();
    get().saveActiveCardMetadata();
  },

  deleteCard: async (uuid) => {
    const initialState = get();
    if (initialState.activeCardUuid === uuid && initialState.saveTimeoutId) {
      clearTimeout(initialState.saveTimeoutId);
    }

    // Remove the card and its potentially large undo history atomically.
    await db.transaction('rw', db.cards, db.settings, async () => {
      await db.cards.where('uuid').equals(uuid).delete();
      await db.settings.delete(`editor_history_${uuid}`);
    });
    clearAutosaveDraft(uuid);

    if (get().activeCardUuid === uuid) {
      lastUndoPushTime = 0;
      set({
        activeCardUuid: null,
        activeCard: null,
        activeCardRecord: null,
        activeCardEmbeddedAssets: {},
        isAssetsDirty: false,
        undoStack: [],
        redoStack: [],
        saveTimeoutId: null,
      });
    }

    // Cleanup assistant chat for deleted character.
    const updatedChats = { ...get().assistantChats };
    delete updatedChats[uuid];
    set({ assistantChats: updatedChats });
    try {
      await db.settings.put({ key: 'assistant_chats', value: updatedChats });
    } catch (e) {
      console.error('Failed to clean up assistant chat for deleted card:', e);
      useToastStore.getState().showToast({
        title: 'Failed to update assistant chat history',
        message: e instanceof Error ? e.message : 'Database error',
        type: 'error',
      });
    }

    await get().loadCardsFromDb();
  },

  bulkDeleteCards: async () => {
    const { selectedCardUuids: uuids, activeCardUuid, saveTimeoutId } = get();
    const deletingActiveCard = !!activeCardUuid && uuids.includes(activeCardUuid);
    if (deletingActiveCard && saveTimeoutId) clearTimeout(saveTimeoutId);

    const updatedChats = { ...get().assistantChats };
    // Delete selected records and only their editor histories in one transaction.
    await db.transaction('rw', db.cards, db.settings, async () => {
      for (const uuid of uuids) {
        await db.cards.where('uuid').equals(uuid).delete();
        await db.settings.delete(`editor_history_${uuid}`);
        delete updatedChats[uuid];
      }
    });
    for (const uuid of uuids) clearAutosaveDraft(uuid);

    if (deletingActiveCard) {
      lastUndoPushTime = 0;
      set({
        activeCardUuid: null,
        activeCard: null,
        activeCardRecord: null,
        activeCardEmbeddedAssets: {},
        isAssetsDirty: false,
        undoStack: [],
        redoStack: [],
        saveTimeoutId: null,
      });
    }
    set({ selectedCardUuids: [], assistantChats: updatedChats });
    try {
      await db.settings.put({ key: 'assistant_chats', value: updatedChats });
    } catch (e) {
      console.error('Failed to clean up assistant chats for bulk deleted cards:', e);
      useToastStore.getState().showToast({
        title: 'Failed to update assistant chat history',
        message: e instanceof Error ? e.message : 'Database error',
        type: 'error',
      });
    }
    await get().loadCardsFromDb();
  },

  createSnapshot: async (name: string) => {
    const { activeCardUuid, activeCard } = get();
    if (!activeCardUuid || !activeCard) return;
    const record = await db.cards.where('uuid').equals(activeCardUuid).first();
    if (!record || !record.id) return;

    const newSnapshot = {
      id: crypto.randomUUID(),
      name,
      createdAt: Date.now(),
      cardData: JSON.parse(JSON.stringify(activeCard)),
    };

    const snapshots = [...(record.snapshots || []), newSnapshot];
    await db.cards.update(record.id, { snapshots });
    await get().loadCardsFromDb();
  },

  restoreSnapshot: async (snapshotId: string) => {
    const { activeCardUuid } = get();
    if (!activeCardUuid) return;
    const record = await db.cards.where('uuid').equals(activeCardUuid).first();
    if (!record || !record.id || !record.snapshots) return;

    const snapshot = record.snapshots.find((s) => s.id === snapshotId);
    if (!snapshot || get().activeCardUuid !== activeCardUuid) return;

    const stateBeforeRestore = get();
    const currentCard = stateBeforeRestore.activeCard;
    if (!currentCard) return;

    const restoredData: CharacterCardV3 = JSON.parse(JSON.stringify(snapshot.cardData));
    const now = Math.floor(Date.now() / 1000);
    restoredData.data.modification_date = now;
    const undoStack = [
      ...stateBeforeRestore.undoStack,
      { cardData: JSON.parse(JSON.stringify(currentCard)) },
    ].slice(-MAX_UNDO_STACK_SIZE);

    const updateFields: Partial<StoredCard> = {
      name: restoredData.data.name,
      tags: restoredData.data.tags || [],
      creator: restoredData.data.creator || '',
      modification_date: now,
      cardData: restoredData,
    };

    // Persist restored data and undo history together so the restore is recoverable.
    await db.transaction('rw', db.cards, db.settings, async () => {
      await db.cards.update(record.id!, updateFields);
      await db.settings.put({
        key: `editor_history_${activeCardUuid}`,
        value: { undoStack, redoStack: [] },
      });
    });
    clearAutosaveDraft(activeCardUuid);

    lastUndoPushTime = 0;
    if (get().activeCardUuid === activeCardUuid) {
      set({
        activeCard: restoredData,
        activeCardRecord: { ...record, ...updateFields },
        undoStack,
        redoStack: [],
      });
    }
    await get().loadCardsFromDb();
  },

  deleteSnapshot: async (snapshotId: string) => {
    const { activeCardUuid } = get();
    if (!activeCardUuid) return;
    const record = await db.cards.where('uuid').equals(activeCardUuid).first();
    if (!record || !record.id || !record.snapshots) return;

    const snapshots = record.snapshots.filter((s) => s.id !== snapshotId);
    await db.cards.update(record.id, { snapshots });
    await get().loadCardsFromDb();
  },

  reorderCards: async (reorderedCards: StoredCard[]) => {
    const updatedCards = reorderedCards.map((card, idx) => ({
      ...card,
      order: idx,
    }));

    set({ cards: updatedCards });

    try {
      await db.transaction('rw', db.cards, async () => {
        for (const card of updatedCards) {
          if (card.id) {
            await db.cards.update(card.id, { order: card.order });
          }
        }
      });
    } catch (err) {
      console.error('Failed to save card order to IndexedDB:', err);
      useToastStore.getState().showToast({
        title: 'Failed to save card order',
        message: err instanceof Error ? err.message : 'Database error',
        type: 'error',
      });
    }
  },

  // Runs a database write that may replace the card open in the editor
  // (an overwrite import, a merge restore), then reconciles the store with
  // whatever the write left behind, so the next edit or autosave cannot
  // write the old in-memory copy back over it. The reconcile never throws
  // and never replaces the write's own result or error.
  runDbCardWrite: async (write) => {
    const fingerprintOf = (record: StoredCard): string =>
      JSON.stringify({
        cardData: record.cardData,
        modification_date: record.modification_date,
        embeddedAssets: Object.entries(record.embeddedAssets || {})
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([key, bytes]) => [key, bytes.byteLength]),
      });

    await flushAutosave();
    const uuid = get().activeCardUuid;
    if (!uuid) return write();
    const before = await db.cards.where('uuid').equals(uuid).first();
    if (!before) return write();
    const fingerprint = fingerprintOf(before);

    let outcome: { ok: true; value: Awaited<ReturnType<typeof write>> } | { ok: false; error: unknown };
    try {
      outcome = { ok: true, value: await write() };
    } catch (err) {
      outcome = { ok: false, error: err };
    }

    try {
      const recordAfterWrite = await db.cards.where('uuid').equals(uuid).first();
      if (
        !recordAfterWrite ||
        fingerprintCardData(recordAfterWrite.cardData) !== fingerprintCardData(before.cardData)
      ) {
        clearAutosaveDraft(uuid);
      }
      if (get().activeCardUuid === uuid) {
        const record = recordAfterWrite;
        if (record && fingerprintOf(record) !== fingerprint) {
          lastUndoPushTime = 0;
          const old = get().activeCard;
          let undoStack = get().undoStack;
          if (old && JSON.stringify(old) !== JSON.stringify(record.cardData)) {
            undoStack = [
              ...undoStack,
              { cardData: JSON.parse(JSON.stringify(old)) },
            ].slice(-MAX_UNDO_STACK_SIZE);
          }
          try {
            await db.settings.put({
              key: `editor_history_${uuid}`,
              value: { undoStack, redoStack: [] },
            });
          } catch (err) {
            console.error('Failed to persist editor history after reconciling the open card:', err);
          }
          set({
            activeCard: record.cardData,
            activeCardRecord: record,
            activeCardEmbeddedAssets: record.embeddedAssets || {},
            isAssetsDirty: false,
            undoStack,
            redoStack: [],
            saveState: 'idle',
          });
        }
      }
    } catch (err) {
      console.error('Failed to reconcile the open card after a database write:', err);
    }

    if (!outcome.ok) throw outcome.error;
    return outcome.value;
  },

  importCardRecord: async (card, embeddedAssets = {}, overwriteUuid) => {
    requestPersistentStorageOnce();
    const currentCards = get().cards;

    if (overwriteUuid) {
      const existing = await db.cards.where('uuid').equals(overwriteUuid).first();
      if (existing && existing.id) {
        const id = existing.id;
        try {
          await get().runDbCardWrite(() =>
            db.cards.update(id, {
              name: card.data.name || 'Imported Card',
              tags: card.data.tags || [],
              creator: card.data.creator || '',
              modification_date: Math.floor(Date.now() / 1000),
              cardData: card,
              embeddedAssets,
            }),
          );
        } catch (err) {
          throw new Error(describeStorageError(err), { cause: err });
        }
        await get().loadCardsFromDb();
        return overwriteUuid;
      }
    }

    const uuid = crypto.randomUUID();
    const minOrder = currentCards.length > 0 ? Math.min(...currentCards.map((c) => c.order ?? 0)) : 0;
    const record: StoredCard = {
      uuid,
      name: card.data.name || 'Imported Card',
      tags: card.data.tags || [],
      creator: card.data.creator || '',
      creation_date: card.data.creation_date || Math.floor(Date.now() / 1000),
      modification_date: card.data.modification_date || Math.floor(Date.now() / 1000),
      order: minOrder - 1,
      cardData: card,
      embeddedAssets,
      testSuites: DEFAULT_CRUCIBLE_VECTORS,
    };

    try {
      await db.cards.add(record);
    } catch (err) {
      throw new Error(describeStorageError(err), { cause: err });
    }
    await get().loadCardsFromDb();
    return uuid;
  },

  setCardCoverImage: async (imageBytes: Uint8Array, mimeType = 'image/png') => {
    const { activeCard, activeCardEmbeddedAssets, updateActiveCardData, saveActiveCard } = get();
    if (!activeCard) return;

    const ext = mimeType.split('/')[1] || 'png';
    const uri = `embeded://icon/main.${ext}`;

    const existingAssets = activeCard.data.assets || [];
    const filteredAssets = existingAssets.filter((a) => !(a.type === 'icon' && a.name === 'main'));
    filteredAssets.unshift({
      type: 'icon',
      uri,
      name: 'main',
      ext,
    });

    set({
      activeCardEmbeddedAssets: {
        ...activeCardEmbeddedAssets,
        [uri]: imageBytes,
      },
      isAssetsDirty: true,
    });

    updateActiveCardData((c) => ({
      ...c,
      data: {
        ...c.data,
        assets: filteredAssets,
      },
    }));

    await saveActiveCard();
  },

  removeCardCoverImage: async () => {
    const { activeCard, activeCardEmbeddedAssets, updateActiveCardData, saveActiveCard } = get();
    if (!activeCard) return;

    const newAssets = (activeCard.data.assets || []).filter((a) => !(a.type === 'icon' && a.name === 'main'));
    const newEmbedded = { ...activeCardEmbeddedAssets };
    delete newEmbedded['embeded://icon/main.png'];
    delete newEmbedded['embeded://icon/main.jpg'];
    delete newEmbedded['embeded://icon/main.webp'];
    delete newEmbedded['embeded://icon/main.jpeg'];

    set({
      activeCardEmbeddedAssets: newEmbedded,
      isAssetsDirty: true,
    });

    updateActiveCardData((c) => ({
      ...c,
      data: {
        ...c.data,
        assets: newAssets,
      },
    }));

    await saveActiveCard();
  },
  };
};
