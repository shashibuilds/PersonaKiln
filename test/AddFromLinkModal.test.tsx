// @vitest-environment jsdom
import './setup';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AddFromLinkModal } from '../src/components/gallery/AddFromLinkModal';
import { exportCardData } from '../src/io';
import type { CharacterCardV3 } from '../src/schemas/cardSchema';
import type { LinkPreview } from '../src/components/gallery/linkPreview';

function makeCard(): CharacterCardV3 {
  return {
    spec: 'chara_card_v3',
    spec_version: '3.0',
    data: {
      name: 'Link Mage',
      description: 'A mage fetched from a link.',
      personality: 'Wise',
      scenario: '',
      first_mes: 'Greetings.',
      mes_example: '',
      creator_notes: '',
      system_prompt: '',
      post_history_instructions: '',
      tags: ['fantasy', 'mage'],
      creator: 'linker',
      character_version: '1.0',
      alternate_greetings: [],
      group_only_greetings: [],
      extensions: {},
      assets: [{ type: 'icon', uri: 'https://example.com/cover.png', name: 'main', ext: 'png' }],
      character_book: null,
    },
  };
}

describe('AddFromLinkModal', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('previews a fetched card with a blurred unrated cover and saves only on confirm', async () => {
    const bytes = await exportCardData(makeCard(), 'json');
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => bytes.slice().buffer,
    }) as Response));
    const onSave = vi.fn(async (_preview: LinkPreview) => true);
    const onClose = vi.fn();

    render(
      <AddFromLinkModal isOpen onClose={onClose} showMatureContent={false} onSave={onSave} />
    );

    fireEvent.change(screen.getByLabelText(/card link/i), {
      target: { value: 'https://cards.example.com/mage.json' },
    });
    fireEvent.click(screen.getByRole('button', { name: /fetch preview/i }));

    expect(await screen.findByText('Link Mage')).toBeInTheDocument();
    expect(screen.getByText(/cards\.example\.com/)).toBeInTheDocument();
    expect(screen.getByText(/unrated/i)).toBeInTheDocument();
    expect(screen.getByText('fantasy')).toBeInTheDocument();
    const cover = screen.getByAltText(/cover of Link Mage/i);
    expect(cover.style.filter).toContain('blur');
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /add to library/i }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0].card.data.name).toBe('Link Mage');
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('discards the preview on cancel without saving', async () => {
    const bytes = await exportCardData(makeCard(), 'json');
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => bytes.slice().buffer,
    }) as Response));
    const onSave = vi.fn(async () => true);
    const onClose = vi.fn();

    render(
      <AddFromLinkModal isOpen onClose={onClose} showMatureContent={false} onSave={onSave} />
    );
    fireEvent.change(screen.getByLabelText(/card link/i), {
      target: { value: 'https://cards.example.com/mage.json' },
    });
    fireEvent.click(screen.getByRole('button', { name: /fetch preview/i }));
    expect(await screen.findByText('Link Mage')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('shows a file-upload-or-paste message when the fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }));
    render(
      <AddFromLinkModal
        isOpen
        onClose={vi.fn()}
        showMatureContent={false}
        onSave={vi.fn(async () => true)}
      />
    );
    fireEvent.change(screen.getByLabelText(/card link/i), {
      target: { value: 'https://example.com/mage.png' },
    });
    fireEvent.click(screen.getByRole('button', { name: /fetch preview/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/upload the file|paste/i);
    expect(screen.queryByRole('button', { name: /add to library/i })).not.toBeInTheDocument();
  });
});
