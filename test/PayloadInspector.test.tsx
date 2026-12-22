// @vitest-environment jsdom
import '../test/setup';
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PayloadView } from '../src/components/PayloadView';
import { useCardStore } from '../src/store/useCardStore';
import { createNewDefaultCard } from '../src/utils/cardDefaults';

describe('PayloadView desktop inspector', () => {
  it('shows the same sent total as the list column and opens Test chat', () => {
    const card = createNewDefaultCard('Inspector test');
    Object.assign(card.data, {
      description: 'A lighthouse keeper who counts the waves.',
      first_mes: 'The lamp is lit. Come in out of the rain.',
    });
    useCardStore.setState({
      activeTab: 'payload',
      activeCard: card,
      activeCardUuid: 'inspector-test',
      cards: [],
      profiles: [],
      activeProfileUuid: null,
      payloadSampleInput: '',
      isChatPreviewOpen: false,
    });

    render(<PayloadView />);

    const inspector = screen.getByRole('complementary', { name: 'Prompt inspector' });
    const inspectorTotal = within(inspector).getByText(/tokens sent now, estimated/);
    expect(inspectorTotal).toBeInTheDocument();

    // The big total appears in both the list column and the inspector.
    const totals = screen.getAllByText(/^\d[\d,]*$/).map((el) => el.textContent);
    expect(totals.length).toBeGreaterThanOrEqual(2);
    expect(new Set(totals).size).toBe(1);

    fireEvent.click(within(inspector).getByRole('button', { name: /Test chat/ }));
    expect(useCardStore.getState().isChatPreviewOpen).toBe(true);
  });
});
