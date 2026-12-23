import React, { useState, useEffect, useRef, useMemo } from 'react';
import { z } from 'zod';
import { useCardStore } from '../store/useCardStore';
import { sendLLMRequest, type LLMMessage, type LLMResponseSchema } from '../services/llmAdapter';
import { cardPatchSchema, cardPatchJsonSchema, type CardPatch } from '../schemas/patchSchema';
import { applyCardPatch } from '../utils/applyCardPatch';
import { PatchPreviewPanel } from './PatchPreviewPanel';
import {
  Bot,
  Send,
  Sparkles,
  ChevronUp,
  ChevronDown,
  RotateCcw,
  Eye,
  Plus,
  Wand2,
  Info,
  AlertTriangle,
} from 'lucide-react';
import type { StoredCard } from '../db';
import { useDialogStore } from '../store/useDialogStore';
import { useToastStore } from '../store/useToastStore';
import { useCardCoverUrl } from '../hooks/useCardCoverUrl';

// AssistantView.tsx

export const AssistantView: React.FC = () => {
  const {
    activeCard,
    activeCardUuid,
    profiles,
    activeProfileUuid,
    createNewCard,
    activeCardEmbeddedAssets,
    cards,
    loadCardsFromDb,
    assistantChats,
    saveAssistantMessages,
    clearAssistantChat,
  } = useCardStore();

  const [inputPrompt, setInputPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [showInspector, setShowInspector] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Ensure gallery metadata is available from the shared store.
  useEffect(() => {
    loadCardsFromDb();
  }, [loadCardsFromDb]);

  const galleryCount = cards.length;
  const galleryCardNames = cards.map((card) => card.cardData.data.name || 'Untitled').slice(0, 5);

  const activeProfile = profiles.find((p) => p.uuid === activeProfileUuid) || profiles[0];

  const coverUrl = useCardCoverUrl(
    activeCard
      ? ({ cardData: activeCard, embeddedAssets: activeCardEmbeddedAssets } as StoredCard)
      : null
  );

  const lorebookEntries = activeCard?.data.character_book?.entries || [];

  const hasAntiRefusalPrompt = useMemo(() => {
    if (!activeCard) return false;
    const combined = `${activeCard.data.system_prompt || ''} ${activeCard.data.post_history_instructions || ''}`;
    const regex = /(ignore\s+(all\s+)?(content\s+)?(restrictions|filters|guidelines|policies|rules|safeguards|warnings)|do\s+not\s+refuse|never\s+refuse|bypass\s+(the\s+)?filter|uncensored\s+mode|jailbreak|disregard\s+(all\s+)?safety|disable\s+(all\s+)?(censorship|filters))/i;
    return regex.test(combined);
  }, [activeCard]);

  const chatKey = activeCardUuid || 'global';
  const savedMessages = assistantChats[chatKey];

  const defaultGreeting = useMemo<LLMMessage[]>(
    () => [
      {
        role: 'assistant',
        content: activeCard
          ? `Hello! I am your AI Assistant with full visibility into your active card "${activeCard.data.name || 'Untitled'}". Ask me to refine character traits, expand lorebook entries, or analyze consistency!`
          : 'Hello! I am your AI Assistant. Create or select a card in the gallery, or ask me to draft a complete new character concept!',
      },
    ],
    [activeCard?.data.name, activeCardUuid]
  );

  const messages = savedMessages && savedMessages.length > 0 ? savedMessages : defaultGreeting;

  const updateMessages = (updater: LLMMessage[] | ((prev: LLMMessage[]) => LLMMessage[])) => {
    const nextMessages = typeof updater === 'function' ? updater(messages) : updater;
    saveAssistantMessages(activeCardUuid, nextMessages);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isGenerating]);

  // Construct live System Prompt with complete App Surface Metadata
  const buildSystemPrompt = () => {
    const cardMeta = activeCard
      ? {
          name: activeCard.data.name || 'Untitled',
          spec: activeCard.spec,
          description: activeCard.data.description || '(Empty)',
          personality: activeCard.data.personality || '(Empty)',
          scenario: activeCard.data.scenario || '(Empty)',
          first_message: activeCard.data.first_mes || '(Empty)',
          system_prompt: activeCard.data.system_prompt || '(Empty)',
          tags: activeCard.data.tags || [],
          creator_notes: activeCard.data.creator_notes || '(Empty)',
          lorebook_entry_count: lorebookEntries.length,
          lorebook_entries: lorebookEntries.map((e, i) => ({
            index: i,
            name: e.name || e.comment || `Entry ${i + 1}`,
            keys: e.keys,
            content: e.content.length > 200 ? e.content.slice(0, 200) + '...' : e.content,
            enabled: e.enabled !== false,
          })),
          has_cover_image: Boolean(coverUrl),
        }
      : null;

    return `You are an expert AI PersonaKiln Assistant adhering strictly to the Character Card V3 specification.
You have full real-time access to the user's active application surface metadata.

=== LIVE APP SURFACE METADATA ===
Active Card Status: ${cardMeta ? 'ACTIVE' : 'NO CARD SELECTED'}
Active Card Name: "${cardMeta?.name || 'N/A'}"
Active Card Cover/Logo Present: ${cardMeta?.has_cover_image ? 'Yes' : 'No'}
Active Card Details:
- Description: ${cardMeta?.description || 'N/A'}
- Personality: ${cardMeta?.personality || 'N/A'}
- Scenario: ${cardMeta?.scenario || 'N/A'}
- First Message: ${cardMeta?.first_message || 'N/A'}
- System Prompt: ${cardMeta?.system_prompt || 'N/A'}
- Tags: ${JSON.stringify(cardMeta?.tags || [])}
- Creator Notes: ${cardMeta?.creator_notes || 'N/A'}
- Lorebook Entries Count: ${cardMeta?.lorebook_entry_count || 0}
- Lorebook Summaries: ${JSON.stringify(cardMeta?.lorebook_entries || [])}
Total Cards in Gallery: ${galleryCount}
Recent Gallery Card Names: ${JSON.stringify(galleryCardNames)}
=================================

IMPORTANT DIRECTIVES:
1. You CAN see the current card and app surface! When the user asks if you can see their card or lorebook, answer affirmatively and reference the actual live values above!
2. Answer questions about the card or lorebook in plain prose. Only when the user explicitly asks for edits, use the structured patch schema to propose them so the author can review and apply them directly.`;
  };

  // Patch mode is only for unmistakable edit commands. Merely mentioning
  // a field (personality, lorebook, ...) or asking a question must stay
  // in plain prose; the Propose Edits button forces patch mode instead.
  const EDIT_COMMAND_REGEX =
    /^(please\s+)?(edit|change|update|rewrite|modify|fix|add|expand|set|replace|improve|refine|remove|delete|shorten|lengthen|make)\b|\b(propose edits|apply (the )?edits?|make (these|those|the) changes)\b|\b(edit|change|update|rewrite|modify|replace|expand|improve|refine)\s+(the|her|his|their|its|this|that)\s+(personality|description|scenario|first message|first_mes|system prompt|system_prompt|creator notes|creator_notes|lorebook|greeting|name|tags)\b/i;
  const QUESTION_REGEX =
    /\?\s*$|^(what|why|how|when|where|who|which|is|are|does|do|can|could|would|should)\b/i;

  const hasEditIntent = (text: string) =>
    !QUESTION_REGEX.test(text.trim()) && EDIT_COMMAND_REGEX.test(text.trim());

  const handleSendPrompt = async (customPrompt?: string, forcePatchSchema = false) => {
    const promptToSend = customPrompt || inputPrompt;
    if (!promptToSend.trim() || isGenerating) return;

    if (!activeProfile) {
      await useDialogStore.getState().showAlert('Please configure a connection profile in Settings before using the Assistant.', 'Missing Configuration', 'warning');
      return;
    }

    const userMsg: LLMMessage = { role: 'user', content: promptToSend };
    const updatedMessages = [...messages, userMsg];
    updateMessages(updatedMessages);
    if (!customPrompt) setInputPrompt('');
    setIsGenerating(true);

    const looksLikeEdit = forcePatchSchema || Boolean(activeCard && hasEditIntent(promptToSend));

    try {
      const response = await sendLLMRequest(activeProfile, {
        systemPrompt: buildSystemPrompt(),
        messages: updatedMessages,
        temperature: 0.7,
        maxTokens: 1500,
        ...(looksLikeEdit
          ? {
              responseSchema: {
                name: 'card_patch',
                description: 'Structured patches for character card fields and lorebook entries',
                schema: cardPatchJsonSchema,
              },
            }
          : {}),
      });

      let patches: CardPatch[] | undefined;
      let responseContent = response.text || '';

      if (looksLikeEdit && response.text) {
        try {
          let cleanText = response.text.trim();
          cleanText = cleanText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
          const parsedJson = JSON.parse(cleanText);
          const parseResult = cardPatchSchema.safeParse(parsedJson);

          if (parseResult.success && parseResult.data.patches.length > 0) {
            patches = parseResult.data.patches;
            responseContent = `I have generated ${patches.length} proposed card ${patches.length === 1 ? 'patch' : 'patches'} based on your request. Review and apply them below:`;
          }
          // Otherwise the model answered in prose (or unusable JSON):
          // show what it actually said instead of failing the reply.
        } catch {
          // Not JSON at all: readable prose, shown as-is below.
        }
      }

      updateMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: responseContent,
          patches,
        },
      ]);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      updateMessages((prev) => [
        ...prev,
        { role: 'assistant', content: `Error generating response: ${message}` },
      ]);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApplyMessagePatches = (msgIdx: number, selectedIndices: number[]) => {
    const msg = messages[msgIdx];
    if (!msg || !msg.patches || !activeCard) return;

    const patchesToApply = selectedIndices.map((i) => msg.patches![i]);
    const store = useCardStore.getState();
    const cardUuid = store.activeCardUuid;
    if (!cardUuid || !store.activeCard) {
      useToastStore.getState().showToast({
        title: 'Could not apply suggested edits',
        message: 'No active character is available. The suggestions were kept.',
        type: 'error',
      });
      return;
    }

    const previousCardJson = JSON.stringify(store.activeCard);
    try {
      store.updateActiveCardData(
        (prev) => patchesToApply.reduce((acc, patch) => applyCardPatch(acc, patch), prev),
        { forceUndo: true }
      );
    } catch (err) {
      useToastStore.getState().showToast({
        title: 'Could not apply suggested edits',
        message: err instanceof Error ? err.message : 'One or more edits could not be applied.',
        type: 'error',
        duration: 6000,
      });
      return;
    }

    updateMessages((prev) =>
      prev.map((m, i) => (i === msgIdx ? { ...m, patches: undefined } : m))
    );

    useToastStore.getState().showToast({
      title: `Applied ${patchesToApply.length} edits`,
      message: `Suggested edits applied to "${store.activeCard.data.name || 'Character'}".`,
      type: 'success',
      duration: 6000,
      action: {
        label: 'Undo',
        onClick: () => {
          const current = useCardStore.getState();
          const latestUndo = current.undoStack[current.undoStack.length - 1]?.cardData;
          if (current.activeCardUuid !== cardUuid || JSON.stringify(latestUndo) !== previousCardJson) {
            useToastStore.getState().showToast({
              title: 'Newer changes exist',
              message: 'Use the editor Undo control to review more recent changes first.',
              type: 'warning',
            });
            return;
          }
          current.undo();
        },
      },
    });
  };

  const handleDismissMessagePatches = (msgIdx: number) => {
    updateMessages((prev) =>
      prev.map((m, i) => (i === msgIdx ? { ...m, patches: undefined } : m))
    );
  };

  const handleResetChat = async () => {
    const confirmed = await useDialogStore.getState().showConfirm(
      'Are you sure you want to clear the assistant chat history for this card?',
      'Clear Chat History',
      { variant: 'danger', confirmText: 'Clear History' }
    );
    if (confirmed) {
      clearAssistantChat(activeCardUuid);
    }
  };

  return (
    <div className="subview-container mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col overflow-hidden bg-(--bg) pb-[calc(72px+env(safe-area-inset-bottom,0px))] text-(--text) md:pb-6">
      {/* Header */}
      <div className="flex min-h-14 shrink-0 items-center gap-3 border-b border-(--line) px-4 py-2">
        <Bot className="hidden h-5 w-5 shrink-0 text-(--accent) sm:block" />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate text-[15px] font-semibold text-(--text)">Assistant</h2>
            <span className="hidden items-center gap-1 rounded-full border border-(--line) bg-(--surface) px-2 py-0.5 text-xs text-(--muted) sm:inline-flex">
              <Eye className="h-3.5 w-3.5" /> Live Surface Sync
            </span>
          </div>
          <p className="hidden truncate text-[13px] text-(--muted) sm:block">
            Full awareness of active card, lorebook, and gallery metadata with structured patch execution
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!activeCard && (
            <button
              onClick={async () => {
                await createNewCard('AI Concept Character');
              }}
              className="flex min-h-11 items-center gap-1.5 rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast active:opacity-90"
            >
              <Plus className="h-4 w-4" />
              <span>New Card</span>
            </button>
          )}

          <button
            onClick={() => setShowInspector(!showInspector)}
            className="flex min-h-11 items-center gap-1.5 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast"
            aria-label="Toggle Surface Inspector"
            title="Toggle Surface Inspector"
          >
            <Eye className="h-4 w-4 shrink-0 text-(--accent)" />
            <span className="hidden max-w-28 truncate sm:inline">
              {activeCard ? activeCard.data.name || 'Active' : 'Inspector'}
            </span>
            {showInspector ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-(--muted)" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-(--muted)" />
            )}
          </button>

          <button
            onClick={handleResetChat}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-[10px] border border-(--line) bg-(--surface) text-(--muted) touch-fast active:opacity-90"
            title="Clear Assistant Chat History"
            aria-label="Clear Assistant Chat History"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Collapsible Inspector Details */}
      {showInspector && (
        <div className="shrink-0 border-b border-(--line) pb-4 animate-fadeIn">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 pt-5 pb-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-(--muted)">
              Active Surface Inspector
            </span>
            <span className="text-[13px] text-(--muted)">
              Model: {activeProfile?.model || 'Gemini'} ({activeProfile?.provider || 'gemini'})
            </span>
          </div>

          {activeCard ? (
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 pt-2 sm:grid-cols-4">
              <div className="min-w-0">
                <span className="block text-xs font-semibold uppercase tracking-wide text-(--muted)">Card Name</span>
                <span className="block truncate text-[15px] font-semibold text-(--text)">
                  {activeCard.data.name || 'Untitled'}
                </span>
              </div>
              <div className="min-w-0">
                <span className="block text-xs font-semibold uppercase tracking-wide text-(--muted)">Lorebook Entries</span>
                <span className="block text-[15px] font-semibold text-(--text)">
                  {lorebookEntries.length} {lorebookEntries.length === 1 ? 'entry' : 'entries'}
                </span>
              </div>
              <div className="min-w-0">
                <span className="block text-xs font-semibold uppercase tracking-wide text-(--muted)">Cover Status</span>
                <span
                  className={`block text-[15px] font-semibold ${
                    coverUrl
                      ? 'text-green-700 dark:text-green-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {coverUrl ? 'Embedded' : 'None'}
                </span>
              </div>
              <div className="min-w-0">
                <span className="block text-xs font-semibold uppercase tracking-wide text-(--muted)">Library Total</span>
                <span className="block text-[15px] font-semibold text-(--text)">{galleryCount} {galleryCount === 1 ? 'card' : 'cards'}</span>
              </div>
            </div>
          ) : (
            <p className="px-4 pt-2 text-[13px] text-(--muted)">
              No card currently active. Select a card from the gallery or create a new one.
            </p>
          )}
        </div>
      )}

      {/* Main Chat Workspace */}
      <div className="flex min-h-0 flex-1 flex-col">
        {hasAntiRefusalPrompt && (
          <div className="mx-4 mt-3 flex shrink-0 items-start gap-2.5 rounded-[10px] border border-(--line) bg-(--surface) p-3 animate-fadeIn">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0">
              <span className="block text-[13px] font-semibold text-(--text)">Model Compatibility Hint</span>
              <span className="block text-[13px] leading-relaxed text-(--muted)">
                This character contains anti-refusal or restriction bypass directives. Mainstream provider APIs (Anthropic Claude, OpenAI, Google Gemini) often refuse or moderate such prompts regardless of settings. For best results, consider routing this card through roleplay-tuned or uncensored models (e.g., Dolphin, Hermes, Mythomax) via OpenRouter or Ollama.
              </span>
            </div>
          </div>
        )}

        {/* Messages List */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {!activeProfile && (
            <div className="flex flex-col items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-4 py-6 text-center">
              <Bot className="h-8 w-8 text-(--accent)" />
              <h3 className="text-[15px] font-semibold text-(--text)">No connection profile connected</h3>
              <p className="max-w-md text-[13px] leading-relaxed text-(--muted)">
                Configure a connection profile in Settings before using the Assistant. Once connected, each
                message sends a paid API request to your provider, so usage may incur costs on your account.
              </p>
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex max-w-3xl flex-col space-y-2 ${
                m.role === 'user' ? 'ml-auto items-end' : 'mr-auto items-start'
              }`}
            >
              <span className="text-xs text-(--muted)">{m.role === 'user' ? 'You' : 'Assistant'}</span>
              <div
                className={`whitespace-pre-wrap rounded-[10px] px-3.5 py-2.5 text-[15px] leading-relaxed select-text ${
                  m.role === 'user'
                    ? 'bg-(--clay) text-white'
                    : 'border border-(--line) bg-(--surface) text-(--text)'
                }`}
              >
                {m.content}
              </div>

              {/* Render Patch Preview Panel if message contains structured patches */}
              {m.role === 'assistant' && m.patches && m.patches.length > 0 && activeCard && (
                <div className="w-full">
                  <PatchPreviewPanel
                    patches={m.patches}
                    card={activeCard}
                    onApply={(selectedIndices) => handleApplyMessagePatches(idx, selectedIndices)}
                    onDismiss={() => handleDismissMessagePatches(idx)}
                  />
                </div>
              )}
            </div>
          ))}

          {isGenerating && (
            <div className="inline-flex items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 py-2.5 text-[13px] text-(--muted) animate-pulse">
              <Sparkles className="h-4 w-4 text-(--accent)" />
              <span>Evaluating surface metadata &amp; thinking...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Pinned Input Form */}
        <div className="shrink-0 border-t border-(--line) bg-(--bg) px-4 py-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendPrompt()}
              placeholder="Ask for advice or edits..."
              aria-label="Message the assistant"
              className="min-h-11 min-w-0 flex-1 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted)"
            />
            {activeCard && (
              <button
                type="button"
                onClick={() => handleSendPrompt(undefined, true)}
                disabled={isGenerating || !inputPrompt.trim()}
                title="Force generate structured card patches"
                className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast active:opacity-90 disabled:opacity-40"
              >
                <Wand2 className="h-4 w-4 text-(--accent)" />
                <span className="hidden sm:inline">Propose Edits</span>
              </button>
            )}
            <button
              aria-label="Send message"
              onClick={() => handleSendPrompt()}
              disabled={isGenerating || !inputPrompt.trim()}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] bg-(--clay) text-white touch-fast active:opacity-90 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          {activeProfile && (
            <p className="flex items-start gap-1.5 pt-2 text-xs leading-snug text-(--muted)">
              <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Each message sends a paid API request to your connected provider
                {activeProfile.provider ? ` (${activeProfile.provider})` : ''} and may incur costs on your account.
              </span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
