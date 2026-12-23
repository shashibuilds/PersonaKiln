// @vitest-environment jsdom
import '../test/setup';
import React from 'react';
import { readFileSync } from 'fs';
import path from 'path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorView } from '../src/components/EditorView';
import { useCardStore } from '../src/store/useCardStore';
import { createNewDefaultCard } from '../src/utils/cardDefaults';

vi.mock('../src/utils/visualCardExporter', () => ({
  exportVisualCardPng: vi.fn(async () => new Uint8Array([1, 2, 3])),
  renderVisualCardCanvasBytes: vi.fn(async () => new Uint8Array([1, 2, 3])),
}));

let blobCounter = 0;
const createObjectURL = vi.fn(() => `blob:mock-${++blobCounter}`);
const revokeObjectURL = vi.fn();

beforeEach(() => {
  blobCounter = 0;
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
  URL.createObjectURL = createObjectURL as typeof URL.createObjectURL;
  URL.revokeObjectURL = revokeObjectURL as typeof URL.revokeObjectURL;
});

afterEach(() => {
  const timeout = useCardStore.getState().saveTimeoutId;
  if (timeout) clearTimeout(timeout);
  useCardStore.setState({ saveTimeoutId: null, saveState: 'idle', activeCard: null, activeCardUuid: null });
});

describe('cover import graph', () => {
  it('EditorView and AssistantView do not statically import GalleryView', () => {
    for (const file of ['src/components/EditorView.tsx', 'src/components/AssistantView.tsx']) {
      const source = readFileSync(path.resolve(process.cwd(), file), 'utf-8');
      expect(source).not.toMatch(/from\s+['"]\.\/GalleryView['"]/);
    }
  });
});

describe('EditorView poster preview', () => {
  it('revokes the preview blob URL when closed, regenerated and unmounted', async () => {
    const card = createNewDefaultCard('Poster card');
    useCardStore.setState({
      activeTab: 'editor',
      activeCard: card,
      activeCardUuid: 'poster-card',
      activeCardEmbeddedAssets: {},
      cards: [],
      profiles: [],
      activeProfileUuid: null,
      undoStack: [],
      redoStack: [],
      saveState: 'idle',
      saveTimeoutId: null,
      editorField: null,
    });
    const { unmount } = render(<EditorView />);
    fireEvent.click(screen.getByRole('button', { name: /Cover art & export/ }));

    fireEvent.click(await screen.findByRole('button', { name: /Preview poster/ }));
    await screen.findByRole('dialog', { name: /Visual Character Card Poster/ });
    expect(createObjectURL).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-1'));

    fireEvent.click(screen.getByRole('button', { name: /Preview poster/ }));
    await screen.findByRole('dialog', { name: /Visual Character Card Poster/ });
    expect(createObjectURL).toHaveBeenCalledTimes(2);

    unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-2');
  });
});
