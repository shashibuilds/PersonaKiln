// @vitest-environment jsdom
import '../test/setup';
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatPreviewModal } from '../src/components/ChatPreviewModal';
import { db, type ConnectionProfile } from '../src/db';
import { buildSystemPrompt } from '../src/services/conversationEngine';
import { sendSingleLLMRequest } from '../src/services/llmAdapter';
import { useCardStore } from '../src/store/useCardStore';
import { createNewDefaultCard } from '../src/utils/cardDefaults';
import { countTokens } from '../src/utils/tokenizer';

const PROFILE: ConnectionProfile = {
  uuid: 'p1',
  name: 'Test profile',
  provider: 'openai',
  model: 'test-model',
  baseUrl: 'https://example.invalid/v1',
  apiKey: 'test-key',
  isDefault: true,
};

function makeCard() {
  const card = createNewDefaultCard('Mira');
  card.data.description = 'A sky-cartographer who maps drifting islands and remembers every harbour.';
  card.data.personality = 'Warm, precise, quietly funny.';
  card.data.scenario = 'A map room above the clouds.';
  card.data.first_mes = 'Hello, traveller.';
  card.data.alternate_greetings = ['The charts are ready.', 'Mind the loose floorboard.'];
  return card;
}

function openChat(profiles: ConnectionProfile[] = [PROFILE]) {
  const card = makeCard();
  useCardStore.setState({
    activeCard: card,
    activeCardUuid: 'card-1',
    activeCardEmbeddedAssets: undefined,
    cards: [],
    profiles,
    activeProfileUuid: profiles[0]?.uuid ?? null,
    isChatPreviewOpen: true,
    chatPreviewGreetingIndex: 0,
    activeTab: 'editor',
    settingsSection: null,
  });
  return card;
}

function replyResponse(text: string) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content: text } }], usage: {} }),
    text: async () => '',
  } as Response;
}

async function sendUser(text: string) {
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
}

describe('chat preview controls', () => {
  beforeEach(async () => {
    await db.settings.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    act(() => useCardStore.setState({ isChatPreviewOpen: false }));
  });

  it('injects the user persona description into the system prompt, and nothing when empty', () => {
    const card = makeCard();
    const scene = [{ uuid: 'card-1', name: 'Mira', data: card.data }];
    const withPersona = buildSystemPrompt(
      scene[0],
      [],
      scene,
      'Rowan',
      'Rowan is a retired lighthouse keeper who fears deep water.'
    );
    expect(withPersona.systemPrompt).toContain('retired lighthouse keeper');
    expect(withPersona.systemPrompt).toContain('Rowan');

    const without = buildSystemPrompt(scene[0], [], scene, 'Rowan', '   ');
    expect(without.systemPrompt).not.toContain('User Persona');
  });

  it('switches saved persona presets from the menu and sends the description', async () => {
    await db.settings.put({
      key: 'chat_user_personas',
      value: {
        personas: [
          { id: 'a', name: 'Rowan', description: 'A retired lighthouse keeper.' },
          { id: 'b', name: 'Jae', description: 'A starship mechanic.' },
        ],
        activeId: 'a',
      },
    });
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => replyResponse('Ahoy.'));
    vi.stubGlobal('fetch', fetchMock);
    openChat();
    render(<ChatPreviewModal />);

    fireEvent.click(screen.getByRole('button', { name: 'Chat menu' }));
    const jae = await screen.findByRole('button', { name: /Jae/ });
    fireEvent.click(jae);
    expect(screen.getByLabelText('Your name in the chat')).toHaveValue('Jae');
    expect(screen.getByLabelText('User persona description')).toHaveValue(
      'A starship mechanic.'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Chat menu' }));

    await sendUser('Hi there');
    await screen.findByText('Ahoy.');
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.messages[0].content).toContain('A starship mechanic.');
  });

  it('cycles alternate greetings before turn 1 and locks the switcher after sending', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => replyResponse('Reply one.')));
    openChat();
    render(<ChatPreviewModal />);

    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next greeting' }));
    expect(await screen.findByText('The charts are ready.')).toBeInTheDocument();
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Previous greeting' }));
    expect(await screen.findByText('Hello, traveller.')).toBeInTheDocument();

    await sendUser('First message');
    await screen.findByText('Reply one.');
    expect(screen.queryByRole('button', { name: 'Next greeting' })).not.toBeInTheDocument();
  });

  it('regenerates the last reply, edits any message in place, and rewinds from a turn', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(replyResponse('First reply.'))
      .mockResolvedValueOnce(replyResponse('Second reply.'))
      .mockResolvedValueOnce(replyResponse('Regenerated reply.'));
    vi.stubGlobal('fetch', fetchMock);
    openChat();
    render(<ChatPreviewModal />);

    await sendUser('Question one');
    await screen.findByText('First reply.');
    await sendUser('Question two');
    await screen.findByText('Second reply.');

    // Edit the first user message in place; no auto-resend.
    fireEvent.click(screen.getByRole('button', { name: 'Edit message 2' }));
    fireEvent.change(screen.getByLabelText('Edit message'), {
      target: { value: 'Question one, edited' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Question one, edited')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Regenerate replaces only the last assistant reply.
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate reply' }));
    await screen.findByText('Regenerated reply.');
    expect(screen.queryByText('Second reply.')).not.toBeInTheDocument();
    expect(screen.getByText('First reply.')).toBeInTheDocument();

    // Rewind from the second user turn removes it and everything after.
    fireEvent.click(screen.getByRole('button', { name: 'Delete from message 4' }));
    expect(screen.queryByText('Question two')).not.toBeInTheDocument();
    expect(screen.queryByText('Regenerated reply.')).not.toBeInTheDocument();
    expect(screen.getByText('First reply.')).toBeInTheDocument();
  });

  it('stops an in-flight request cleanly with no error message', async () => {
    const fetchMock = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('The operation was aborted');
            err.name = 'AbortError';
            reject(err);
          });
        })
    );
    vi.stubGlobal('fetch', fetchMock);
    openChat();
    render(<ChatPreviewModal />);

    await sendUser('Please wait');
    const stop = await screen.findByRole('button', { name: 'Stop generating' });
    fireEvent.click(stop);

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Stop generating' })).not.toBeInTheDocument()
    );
    expect(screen.queryByText(/Error generating response/)).not.toBeInTheDocument();
    expect(screen.getByText('Please wait')).toBeInTheDocument();
    expect(screen.getByLabelText('Message')).not.toBeDisabled();
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.signal?.aborted).toBe(true);
  });

  it('passes an abort signal through the adapter to fetch', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => replyResponse('ok'));
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    await sendSingleLLMRequest(PROFILE, {
      messages: [{ role: 'user', content: 'hi' }],
      signal: controller.signal,
    });
    expect((fetchMock.mock.calls[0][1] as RequestInit).signal).toBe(controller.signal);
  });

  it('header token count covers the full assembled prompt, not just the greeting', async () => {
    const card = openChat();
    render(<ChatPreviewModal />);
    const scene = [{ uuid: 'card-1', name: 'Mira', data: card.data }];
    const greeting = { role: 'assistant' as const, text: 'Hello, traveller.' };
    const { systemPrompt, depthInjections } = buildSystemPrompt(scene[0], [greeting], scene, 'User', '');
    const expected =
      countTokens(systemPrompt, true, 'openai') +
      depthInjections.reduce((sum, inj) => sum + countTokens(inj.content, true, 'openai'), 0) +
      countTokens(greeting.text, true, 'openai');
    expect(expected).toBeGreaterThan(countTokens(greeting.text, true, 'openai'));
    expect(await screen.findByText(`${expected} tokens`)).toBeInTheDocument();
  });

  it('offers a direct jump to Settings connections when no profile exists', async () => {
    openChat([]);
    render(<ChatPreviewModal />);
    fireEvent.click(screen.getByRole('button', { name: 'Chat menu' }));
    fireEvent.click(await screen.findByRole('button', { name: /Add a connection profile/ }));
    const state = useCardStore.getState();
    expect(state.activeTab).toBe('settings');
    expect(state.settingsSection).toBe('connections');
    expect(state.isChatPreviewOpen).toBe(false);
  });

  it('shows the exact sent prompt inside Lorebook Debug', async () => {
    openChat();
    render(<ChatPreviewModal />);
    fireEvent.click(screen.getByRole('button', { name: 'Chat menu' }));
    fireEvent.click(await screen.findByRole('button', { name: /Lorebook Debug/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'View sent prompt' }));
    expect(
      await screen.findByText(/A sky-cartographer who maps drifting islands/)
    ).toBeInTheDocument();
  });

  it('renders the overflow menu in a Sheet on mobile', async () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    openChat();
    render(<ChatPreviewModal />);
    fireEvent.click(screen.getByRole('button', { name: 'Chat menu' }));
    expect(await screen.findByRole('dialog', { name: 'Chat menu' })).toBeInTheDocument();
  });

  it('resolves {{user}} and {{char}} macros inside a saved persona description', async () => {
    await db.settings.put({
      key: 'chat_user_personas',
      value: {
        personas: [
          {
            id: 'a',
            name: 'Jae',
            description: '{{user}} is a mechanic who trusts {{char}}. {{USER}} fears deep water.',
          },
        ],
        activeId: 'a',
      },
    });
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => replyResponse('Ahoy.'));
    vi.stubGlobal('fetch', fetchMock);
    openChat();
    render(<ChatPreviewModal />);

    // Stored text stays raw so renaming the persona re-resolves the macros.
    fireEvent.click(screen.getByRole('button', { name: 'Chat menu' }));
    await waitFor(() =>
      expect(screen.getByLabelText('User persona description')).toHaveValue(
        '{{user}} is a mechanic who trusts {{char}}. {{USER}} fears deep water.'
      )
    );
    fireEvent.click(screen.getByRole('button', { name: 'Chat menu' }));

    await sendUser('Hi there');
    await screen.findByText('Ahoy.');
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.messages[0].content).toContain(
      'Jae is a mechanic who trusts Mira. Jae fears deep water.'
    );
    expect(body.messages[0].content).not.toContain('{{user}}');
    expect(body.messages[0].content).not.toContain('{{USER}}');
    expect(body.messages[0].content).not.toContain('{{char}}');
  });

  it('keeps the mobile sheet model select neutral once a profile is picked', async () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    openChat([PROFILE, { ...PROFILE, uuid: 'p2', name: 'Second profile' }]);
    render(<ChatPreviewModal />);
    fireEvent.click(screen.getByRole('button', { name: 'Chat menu' }));
    expect(await screen.findByRole('dialog', { name: 'Chat menu' })).toBeInTheDocument();

    const select = screen.getByLabelText('Model profile');
    expect(select.className).toContain('border-(--line)');
    expect(select.className).not.toContain('border-(--clay)');
    expect(select.className).toContain('focus-visible:outline');

    // A tap-pick must not leave the select focused with its clay outline.
    select.focus();
    fireEvent.pointerDown(select);
    fireEvent.change(select, { target: { value: 'p2' } });
    expect(document.activeElement).not.toBe(select);
  });
});
