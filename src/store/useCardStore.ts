import { create } from 'zustand';
import { db } from '../db';
import { useToastStore } from './useToastStore';
import type { CardStore, TabType, UndoState } from './slices/types';
import { createUISlice } from './slices/uiSlice';
import { createCardSlice } from './slices/cardSlice';
import { createProfileSlice } from './slices/profileSlice';
import { createSessionSlice } from './slices/sessionSlice';
import { createAssistantSlice } from './slices/assistantSlice';
import { writeAutosaveDraft } from './autosaveDraft';
import { describeStorageError } from '../utils/storageErrors';

export type { TabType, UndoState, CardStore };

export const useCardStore = create<CardStore>((...a) => ({
  ...createUISlice(...a),
  ...createCardSlice(...a),
  ...createProfileSlice(...a),
  ...createSessionSlice(...a),
  ...createAssistantSlice(...a),
}));

if (typeof window !== 'undefined') {
  // Flushes uncommitted in-memory edits to IndexedDB when the user navigates away or hides the tab.
  // Note: During 'visibilitychange' (tab backgrounded), React remains mounted so error toasts render normally.
  // During true 'beforeunload' (tab/window close), toasts are best-effort because the browsing context may terminate
  // before React paints; this local-first architecture relies on IndexedDB persistence without an external beacon endpoint.
  const flushPendingSave = () => {
    const state = useCardStore.getState();
    if (state.activeCardUuid && state.saveState === 'saving') {
      // Synchronous draft first: the IndexedDB writes below are async and
      // may lose the race with tab close, but this copy survives for
      // recovery on the next load.
      if (state.activeCard) {
        const baseRecord =
          state.activeCardRecord?.uuid === state.activeCardUuid
            ? state.activeCardRecord
            : state.cards.find((card) => card.uuid === state.activeCardUuid);
        try {
          writeAutosaveDraft({
            cardUuid: state.activeCardUuid,
            cardData: state.activeCard,
            baseCardData: baseRecord?.cardData,
            baseModificationDate:
              baseRecord?.modification_date ?? baseRecord?.cardData.data.modification_date,
          });
        } catch (err) {
          console.error('Failed to save autosave draft:', err);
          useToastStore.getState().showToast({
            title: 'Autosave draft could not be saved',
            message:
              (err as { name?: unknown })?.name === 'QuotaExceededError' ||
              (typeof (err as { message?: unknown })?.message === 'string' &&
                /quota|storage.*full/i.test((err as { message: string }).message))
                ? 'Browser storage is full, so the latest edit could not be kept as a draft. Keep this tab open until the card saves.'
                : describeStorageError(err),
            type: 'error',
          });
        }
      }

      // Fire-and-forget sync write, hoping the browser lets it finish
      db.settings
        .put({
          key: `editor_history_${state.activeCardUuid}`,
          value: {
            undoStack: state.undoStack,
            redoStack: state.redoStack,
          },
        })
        .catch((err) => {
          console.error('Failed to flush editor history:', err);
          useToastStore.getState().showToast({
            title: 'Failed to save editor history',
            message: describeStorageError(err),
            type: 'error',
          });
        });

      if (state.activeCard) {
        db.cards
          .where('uuid')
          .equals(state.activeCardUuid)
          .modify({
            name: state.activeCard.data.name,
            tags: state.activeCard.data.tags || [],
            creator: state.activeCard.data.creator || '',
            cardData: state.activeCard,
            modification_date: Math.floor(Date.now() / 1000),
          })
          .catch((err) => {
            console.error('Failed to flush active card:', err);
            useToastStore.getState().showToast({
              title: 'Failed to save card',
              message: describeStorageError(err),
              type: 'error',
            });
          });
      }
    }
  };

  window.addEventListener('beforeunload', flushPendingSave);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushPendingSave();
      }
    });
  }
}
