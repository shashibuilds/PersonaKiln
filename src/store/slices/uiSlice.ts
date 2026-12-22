import type { StateCreator } from 'zustand';
import { db } from '../../db';
import { useToastStore } from '../useToastStore';
import type { CardStore, UISlice } from './types';

export const createUISlice: StateCreator<CardStore, [], [], UISlice> = (set) => ({
  activeTab: 'gallery',
  // Leaving Settings resets to the section list, so re-entering it
  // never lands inside a section.
  setActiveTab: (tab) =>
    set(tab === 'settings' ? { activeTab: tab } : { activeTab: tab, settingsSection: null }),
  theme: 'dark',
  loadThemeFromDb: async () => {
    try {
      const rec = await db.settings.get('app_theme');
      const theme = rec?.value === 'light' ? 'light' : 'dark';
      set({ theme });
      if (theme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      try {
        window.localStorage.setItem('personakiln-theme', theme);
      } catch {
        // The IndexedDB preference remains authoritative when storage is unavailable.
      }
      document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
        ?.setAttribute('content', theme === 'dark' ? '#1a1817' : '#f6f1e7');
    } catch (e) {
      console.error('Failed to load theme:', e);
    }
  },
  setTheme: async (theme) => {
    set({ theme });
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('personakiln-theme', theme);
    } catch {
      // Theme still applies in-session; IndexedDB remains the persistent source.
    }
    document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#1a1817' : '#f6f1e7');
    try {
      await db.settings.put({ key: 'app_theme', value: theme });
    } catch (e) {
      console.error('Failed to save theme:', e);
      useToastStore.getState().showToast({
        title: 'Failed to save theme',
        message: e instanceof Error ? e.message : 'Database write error',
        type: 'error',
      });
    }
  },

  showMatureContent: false,
  loadShowMatureContentFromDb: async () => {
    try {
      const rec = await db.settings.get('show_mature_content');
      set({ showMatureContent: rec?.value === true });
    } catch (e) {
      console.error('Failed to load mature content setting:', e);
    }
  },
  setShowMatureContent: async (show) => {
    set({ showMatureContent: show });
    try {
      await db.settings.put({ key: 'show_mature_content', value: show });
    } catch (e) {
      console.error('Failed to save mature content setting:', e);
      useToastStore.getState().showToast({
        title: 'Failed to save setting',
        message: e instanceof Error ? e.message : 'Database write error',
        type: 'error',
      });
    }
  },

  searchQuery: '',
  setSearchQuery: (q) => set({ searchQuery: q }),
  selectedTag: null,
  setSelectedTag: (tag) => set({ selectedTag: tag }),
  selectedCardUuids: [],
  toggleSelectCardUuid: (uuid) =>
    set((state) => ({
      selectedCardUuids: state.selectedCardUuids.includes(uuid)
        ? state.selectedCardUuids.filter((id) => id !== uuid)
        : [...state.selectedCardUuids, uuid],
    })),
  clearCardSelections: () => set({ selectedCardUuids: [] }),
  selectAllCards: () => set((state) => ({ selectedCardUuids: state.cards.map((c) => c.uuid) })),

  isChatPreviewOpen: false,
  setChatPreviewOpen: (open) => set({ isChatPreviewOpen: open }),
  chatPreviewGreetingIndex: 0,
  setChatPreviewGreetingIndex: (idx) => set({ chatPreviewGreetingIndex: idx }),
  isOnboardingOpen: false,
  setIsOnboardingOpen: (open) => set({ isOnboardingOpen: open }),
  isPreFlightAuditOpen: false,
  setPreFlightAuditOpen: (open) => set({ isPreFlightAuditOpen: open }),

  editorField: null,
  setEditorField: (field) => set({ editorField: field }),
  settingsSection: null,
  setSettingsSection: (section) => set({ settingsSection: section }),
  editorSectionRequest: null,
  setEditorSectionRequest: (request) => set({ editorSectionRequest: request }),
  payloadSampleInput: '',
  setPayloadSampleInput: (input) => set({ payloadSampleInput: input }),
});
