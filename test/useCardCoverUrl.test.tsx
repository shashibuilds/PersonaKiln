// @vitest-environment jsdom
import '../test/setup';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoredCard } from '../src/db';
import { createNewDefaultCard } from '../src/utils/cardDefaults';
import { useCardCoverUrl } from '../src/hooks/useCardCoverUrl';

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

function embeddedCard(embeddedAssets: Record<string, Uint8Array>, name = 'Cover card'): StoredCard {
  const card = createNewDefaultCard(name);
  card.data.assets = [
    { type: 'icon', name: 'main', uri: 'embeded://icon/main.png', ext: 'png' },
  ];
  return {
    uuid: 'cover-card',
    name,
    tags: [],
    creator: '',
    cardData: card,
    embeddedAssets,
  } as StoredCard;
}

describe('useCardCoverUrl', () => {
  it('does not allocate on re-render with unchanged assets and revokes on asset change and unmount', () => {
    const assets = { 'embeded://icon/main.png': new Uint8Array([137, 80, 78, 71]) };
    const { result, rerender, unmount } = renderHook(
      ({ card }: { card: StoredCard }) => useCardCoverUrl(card),
      { initialProps: { card: embeddedCard(assets) } }
    );
    expect(result.current).toBe('blob:mock-1');
    expect(createObjectURL).toHaveBeenCalledTimes(1);

    // Fresh wrapper/card objects, same underlying assets: no new allocation.
    rerender({ card: embeddedCard(assets, 'Renamed card') });
    rerender({ card: embeddedCard(assets, 'Renamed again') });
    expect(result.current).toBe('blob:mock-1');
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    const nextAssets = { 'embeded://icon/main.png': new Uint8Array([137, 80, 78, 72]) };
    rerender({ card: embeddedCard(nextAssets) });
    expect(result.current).toBe('blob:mock-2');
    expect(createObjectURL).toHaveBeenCalledTimes(2);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-1');

    unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-2');
  });

  it('never revokes http or data cover URLs', () => {
    const card = createNewDefaultCard('Remote cover');
    card.data.assets = [];
    card.data.avatar = 'https://example.com/cover.png';
    const stored = {
      uuid: 'remote-cover',
      name: 'Remote cover',
      tags: [],
      creator: '',
      cardData: card,
      embeddedAssets: {},
    } as StoredCard;
    const { result, unmount } = renderHook(() => useCardCoverUrl(stored));
    expect(result.current).toBe('https://example.com/cover.png');
    expect(createObjectURL).not.toHaveBeenCalled();
    unmount();
    expect(revokeObjectURL).not.toHaveBeenCalled();
  });
});

