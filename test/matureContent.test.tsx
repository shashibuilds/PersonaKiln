// @vitest-environment jsdom
import '../test/setup';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { GalleryView } from '../src/components/GalleryView';
import { SettingsView } from '../src/components/SettingsView';
import { useCardStore } from '../src/store/useCardStore';
import { useDialogStore } from '../src/store/useDialogStore';
import { db, type StoredCard } from '../src/db';

// Captured before any test touches the store: the setting must default off.
const initialShowMatureContent = useCardStore.getState().showMatureContent;

const createMockCard = (uuid: string, name: string, tags: string[] = []): StoredCard => ({
  uuid,
  name,
  creator: 'TestAuthor',
  tags,
  modification_date: Date.now(),
  cardData: {
    spec: 'chara_card_v3',
    spec_version: '3.0',
    data: {
      name,
      description: '',
      tags,
      creator: 'TestAuthor',
      character_version: '1.0',
      mes_example: '',
      extensions: {},
      system_prompt: '',
      post_history_instructions: '',
      first_mes: 'Hello',
      personality: '',
      scenario: '',
      creator_notes: '',
      alternate_greetings: [],
      group_only_greetings: [],
      assets: [],
      character_book: null,
    },
  },
  embeddedAssets: {},
});

describe('show mature content setting', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await db.cards.clear();
    await db.settings.delete('show_mature_content');
    useCardStore.setState({
      cards: [],
      activeCardUuid: null,
      searchQuery: '',
      selectedTag: null,
      selectedCardUuids: [],
      isLoadingCards: false,
      showMatureContent: false,
    });
    useDialogStore.setState({ isOpen: false, options: null, resolvePromise: null });
  });

  afterEach(async () => {
    useCardStore.setState({ showMatureContent: false });
    await db.settings.delete('show_mature_content');
  });

  it('defaults to off', () => {
    expect(initialShowMatureContent).toBe(false);
  });

  it('persists to db.settings and loads back on start', async () => {
    await useCardStore.getState().setShowMatureContent(true);
    expect(useCardStore.getState().showMatureContent).toBe(true);
    expect(await db.settings.get('show_mature_content')).toEqual({
      key: 'show_mature_content',
      value: true,
    });

    useCardStore.setState({ showMatureContent: false });
    await useCardStore.getState().loadShowMatureContentFromDb();
    expect(useCardStore.getState().showMatureContent).toBe(true);
  });

  it('hides mature-tagged cards in the Library by default and shows them when on', async () => {
    await db.cards.bulkAdd([
      createMockCard('sfw-1', 'SFW Hero', ['fantasy']),
      createMockCard('mature-1', 'Dark Villain', ['NSFW']),
    ]);
    await useCardStore.getState().loadCardsFromDb();

    render(<GalleryView />);

    await waitFor(() => {
      expect(screen.getAllByText('SFW Hero').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.queryByText('Dark Villain')).toBeNull();

    act(() => {
      useCardStore.setState({ showMatureContent: true });
    });

    await waitFor(() => {
      expect(screen.getAllByText('Dark Villain').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('does not claim the library is empty when every card is hidden as mature', async () => {
    await db.cards.bulkAdd([createMockCard('mature-1', 'Dark Villain', ['NSFW'])]);
    await useCardStore.getState().loadCardsFromDb();

    render(<GalleryView />);

    await waitFor(() => {
      expect(screen.getByText(/mature content is hidden/i)).toBeDefined();
    });
    expect(screen.queryByText(/No Character Cards Yet/i)).toBeNull();
    expect(screen.queryByText('Dark Villain')).toBeNull();
  });

  it('requires 18+ confirmation to turn on in Settings; cancel leaves it off, turning off needs none', async () => {
    render(<SettingsView />);

    const toggle = screen.getByRole('switch', { name: /show mature content/i });
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    // Turning on asks first; cancelling leaves it off.
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(useDialogStore.getState().isOpen).toBe(true);
    });
    expect(useDialogStore.getState().options?.message).toMatch(/18 or older/i);
    act(() => {
      useDialogStore.getState().closeDialog(false);
    });
    await waitFor(() => {
      expect(useCardStore.getState().showMatureContent).toBe(false);
    });
    expect(await db.settings.get('show_mature_content')).toBeUndefined();

    // Confirming turns it on and persists it.
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(useDialogStore.getState().isOpen).toBe(true);
    });
    act(() => {
      useDialogStore.getState().closeDialog(true);
    });
    await waitFor(() => {
      expect(useCardStore.getState().showMatureContent).toBe(true);
    });
    expect((await db.settings.get('show_mature_content'))?.value).toBe(true);
    expect(screen.getByRole('switch', { name: /show mature content/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );

    // Turning off needs no confirmation.
    fireEvent.click(screen.getByRole('switch', { name: /show mature content/i }));
    await waitFor(() => {
      expect(useCardStore.getState().showMatureContent).toBe(false);
    });
    expect(useDialogStore.getState().isOpen).toBe(false);
    expect((await db.settings.get('show_mature_content'))?.value).toBe(false);
  });
});
