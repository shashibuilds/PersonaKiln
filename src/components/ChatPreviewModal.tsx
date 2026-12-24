import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useCardStore } from '../store/useCardStore';
import { useDialogStore } from '../store/useDialogStore';
import { useModalA11y } from '../hooks/useModalA11y';
import { CardAvatar } from './CardAvatar';
import { getCardCoverUrl } from './gallery/galleryUtils';
import { useCardCoverUrl } from '../hooks/useCardCoverUrl';
import type { StoredCard } from '../db';
import { useTokenizerVersion } from '../hooks/useTokenizerVersion';
import { Sheet } from './Sheet';
import { ReportShell } from './ReportShell';
import { lorebookEntryTitle } from '../utils/lorebookTitles';
import { buildChatSentPrompt } from '../utils/chatSentPrompt';
import {
  loadUserPersonas,
  saveUserPersonas,
  type UserPersona,
} from '../utils/userPersonas';
import { shouldSendOnEnter } from '../utils/chatKeys';
import { fixChatMarkup, parseChatMarkup } from '../core/chatMarkup';
import {
  canRegenerate,
  hasUserMessage,
  historyForRegenerate,
  replaceTextAt,
  rewindFrom,
} from '../utils/chatHistory';
import {
  buildInitialGreetingMessages,
  executeConversationTurn,
  type ChatMessage,
  type SceneCharacter,
} from '../services/conversationEngine';
import {
  X,
  Send,
  RefreshCw,
  Pencil,
  Trash2,
  RotateCcw,
  User,
  MessageSquare,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Bot,
  Users,
  BookOpen,
  EllipsisVertical,
  Square,
  Plus,
} from 'lucide-react';

export const ChatPreviewModal: React.FC = () => {
  const tokenizerVersion = useTokenizerVersion();
  const {
    isChatPreviewOpen,
    setChatPreviewOpen,
    chatPreviewGreetingIndex,
    activeCard,
    activeCardUuid,
    activeCardEmbeddedAssets,
    cards,
    profiles,
    activeProfileUuid,
    setActiveProfileUuid,
    setActiveTab,
    setSettingsSection,
  } = useCardStore();
  const activeProfile = profiles.find((p) => p.uuid === activeProfileUuid);
  const provider = activeProfile?.provider;

  const [inputMsg, setInputMsg] = useState('');
  const [userName, setUserName] = useState('User');
  const [userNameDraft, setUserNameDraft] = useState('User');
  const [personaDescription, setPersonaDescription] = useState('');
  const [personaPresets, setPersonaPresets] = useState<UserPersona[]>([]);
  const [activePersonaId, setActivePersonaId] = useState<string | null>(null);
  const [activeGreetingIdx, setActiveGreetingIdx] = useState<number>(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [editingMessageIdx, setEditingMessageIdx] = useState<number | null>(null);
  const [editMessageDraft, setEditMessageDraft] = useState('');
  const [typingSpeaker, setTypingSpeaker] = useState<string | null>(null);
  const [groupMemberUuids, setGroupMemberUuids] = useState<string[]>([]);
  const [isGroupPickerOpen, setIsGroupPickerOpen] = useState(false);
  const [isLorebookDebugOpen, setIsLorebookDebugOpen] = useState(false);
  const [isSentPromptOpen, setIsSentPromptOpen] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [isMobile, setIsMobile] = useState(
    () =>
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(max-width: 767px)').matches ?? false)
  );

  useEffect(() => {
    const query = window.matchMedia?.('(max-width: 767px)');
    if (!query) return;
    const onChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
    setIsMobile(query.matches);
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);
  const [isChatMenuOpen, setIsChatMenuOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatMenuRef = useRef<HTMLDivElement>(null);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const profileSelectPointerRef = useRef(false);
  const editMessageTextareaRef = useRef<HTMLTextAreaElement>(null);
  const isTouchDevice =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches ?? false);

  // Saved test personas live in db.settings; the active preset is applied
  // on open so switching survives closing the preview.
  useEffect(() => {
    if (!isChatPreviewOpen) return;
    let cancelled = false;
    void loadUserPersonas().then(({ personas, activeId }) => {
      if (cancelled) return;
      setPersonaPresets(personas);
      setActivePersonaId(activeId);
      const active = personas.find((persona) => persona.id === activeId);
      if (active) {
        setUserName(active.name);
        setUserNameDraft(active.name);
        setPersonaDescription(active.description);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isChatPreviewOpen]);

  const applyPersonaPreset = (persona: UserPersona) => {
    setActivePersonaId(persona.id);
    setUserName(persona.name);
    setUserNameDraft(persona.name);
    setPersonaDescription(persona.description);
    void saveUserPersonas(personaPresets, persona.id);
  };

  const handleSavePersonaPreset = () => {
    const name = userNameDraft.trim() || 'User';
    setUserName(name);
    setUserNameDraft(name);
    const existing = personaPresets.find((persona) => persona.id === activePersonaId);
    const next = existing
      ? personaPresets.map((persona) =>
          persona.id === existing.id
            ? { ...persona, name, description: personaDescription }
            : persona
        )
      : [
          ...personaPresets,
          {
            id: `persona-${Date.now().toString(36)}`,
            name,
            description: personaDescription,
          },
        ];
    const nextActiveId = existing ? existing.id : next[next.length - 1].id;
    setPersonaPresets(next);
    setActivePersonaId(nextActiveId);
    void saveUserPersonas(next, nextActiveId);
  };

  const handleDeletePersonaPreset = () => {
    if (!activePersonaId) return;
    const next = personaPresets.filter((persona) => persona.id !== activePersonaId);
    setPersonaPresets(next);
    setActivePersonaId(null);
    void saveUserPersonas(next, null);
  };

  const commitUserNameDraft = () => {
    const nextName = userNameDraft.trim() || 'User';
    setUserNameDraft(nextName);
    setUserName(nextName);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Full cast for this preview session: the active card plus any characters
  // added to the "Group Preview" scene from the gallery.
  const primaryCover = useCardCoverUrl(
    activeCard
      ? ({ cardData: activeCard, embeddedAssets: activeCardEmbeddedAssets } as StoredCard)
      : null
  );
  const primaryCoverUrl = primaryCover || activeCard?.data.avatar;

  const sceneCharacters: SceneCharacter[] = useMemo(() => {
    if (!activeCard) return [];
    const primary: SceneCharacter = {
      uuid: activeCardUuid || 'primary',
      name: activeCard.data.name || 'Character',
      avatar: primaryCoverUrl,
      data: activeCard.data,
    };
    const members = groupMemberUuids
      .map((uuid) => cards.find((c) => c.uuid === uuid))
      .filter((c): c is StoredCard => !!c)
      .map((c) => ({
        uuid: c.uuid,
        name: c.cardData.data.name || c.name || 'Character',
        avatar: getCardCoverUrl(c) || c.cardData.data.avatar,
        data: c.cardData.data,
      }));
    return [primary, ...members];
  }, [activeCard, activeCardUuid, primaryCoverUrl, groupMemberUuids, cards]);

  const isGroupMode = sceneCharacters.length > 1;

  // One assembly for the header total, Lorebook Debug and the sent-prompt
  // preview: exactly what the next request carries for the primary card.
  const sentPrompt = useMemo(() => {
    void tokenizerVersion; // recompute once the exact encoder loads
    return buildChatSentPrompt(
      sceneCharacters,
      messages,
      userName,
      personaDescription,
      provider
    );
  }, [sceneCharacters, messages, userName, personaDescription, provider, tokenizerVersion]);
  const lorebookDebug = sentPrompt?.lorebookDebug ?? null;
  const totalChatTokens = sentPrompt?.totalTokens ?? 0;
  const tokensAreEstimate =
    !provider || ['anthropic', 'google', 'gemini', 'ollama'].includes(provider);

  // Group member avatars are blob URLs created in the memo above; the
  // primary cover is owned by useCardCoverUrl, so only revoke members
  // when the scene changes or the modal unmounts.
  useEffect(() => {
    const memberAvatars = sceneCharacters
      .slice(1)
      .map((character) => character.avatar)
      .filter((avatar): avatar is string => !!avatar && avatar.startsWith('blob:'));
    return () => memberAvatars.forEach((avatar) => URL.revokeObjectURL(avatar));
  }, [sceneCharacters]);

  useEffect(() => {
    if (!isChatMenuOpen || isMobile) return;

    const handleClickOutside = (event: PointerEvent) => {
      if (chatMenuRef.current && !chatMenuRef.current.contains(event.target as Node)) {
        setIsChatMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', handleClickOutside);
    return () => document.removeEventListener('pointerdown', handleClickOutside);
  }, [isChatMenuOpen, isMobile]);

  useEffect(() => {
    if (!isChatMenuOpen) commitUserNameDraft();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isChatMenuOpen]);

  useEffect(() => {
    if (!isChatPreviewOpen || !activeCard || sceneCharacters.length === 0) return;
    const nextIdx = chatPreviewGreetingIndex || 0;
    setActiveGreetingIdx(nextIdx);
    const initialMsgs = buildInitialGreetingMessages(sceneCharacters, userName, nextIdx);
    setMessages(initialMsgs);
    setEditingMessageIdx(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isChatPreviewOpen, chatPreviewGreetingIndex]);

  useEffect(() => {
    if (!activeCard || sceneCharacters.length === 0) return;
    const initialMsgs = buildInitialGreetingMessages(sceneCharacters, userName, activeGreetingIdx);
    setMessages(initialMsgs);
    setEditingMessageIdx(null);
    // userName is handled separately so editing the name cannot reset an active conversation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCard, activeGreetingIdx, groupMemberUuids.join(',')]);

  useEffect(() => {
    if (!activeCard || sceneCharacters.length === 0) return;
    if (messages.some((message) => message.role === 'user')) return;

    setMessages(buildInitialGreetingMessages(sceneCharacters, userName, activeGreetingIdx));
    // Read the latest messages only when userName changes; do not rebuild after chat has started.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userName]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isGenerating]);

  useEffect(() => {
    const textarea = messageInputRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
  }, [inputMsg]);

  useEffect(() => {
    if (editingMessageIdx === null) return;
    const textarea = editMessageTextareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = String(textarea.scrollHeight) + 'px';
  }, [editMessageDraft, editingMessageIdx]);

  const modalRef = useModalA11y(isChatPreviewOpen, () => setChatPreviewOpen(false));

  if (!isChatPreviewOpen || !activeCard) return null;

  const d = activeCard.data;
  const transcriptText = messages
    .map((m) => `${m.role === 'user' ? userName : m.speakerName || d.name}: ${m.text}`)
    .join('\n\n');
  const sentPromptText = sentPrompt
    ? [
        '# Sent prompt',
        `${totalChatTokens} tokens${tokensAreEstimate ? ' (estimate)' : ''} · Profile: ${activeProfile ? activeProfile.name : 'None'}`,
        '',
        '## System prompt',
        sentPrompt.systemPrompt || '(empty system prompt)',
        ...(sentPrompt.depthInjections.length > 0
          ? [
              '',
              '## Depth lorebook injections',
              ...sentPrompt.depthInjections.map(
                (inj) => `[depth ${inj.depth}] ${inj.content}`
              ),
            ]
          : []),
        '',
        '## Transcript',
        transcriptText,
      ].join('\n')
    : '';
  const lorebookReportText = [
    '# Lorebook Debug',
    `${lorebookDebug?.activatedEntries.length || 0} active · ${lorebookDebug?.evictedEntries.length || 0} evicted · ${lorebookDebug?.totalTokensConsumed || 0}/${lorebookDebug?.tokenBudget || 0} tokens`,
    ...(lorebookDebug?.activatedEntries.length
      ? lorebookDebug.activatedEntries.flatMap((res) => [
          '',
          `## ${lorebookEntryTitle(res.entry)} (${res.tokens}t${res.entry.constant ? ', constant' : ''})`,
          `Keys: ${res.entry.keys?.join(', ') || '(none)'}`,
          res.entry.content,
        ])
      : ['', 'No lorebook entries triggered for the current context.']),
    '',
    `## Evicted (${lorebookDebug?.evictedEntries.length || 0})`,
    ...(lorebookDebug?.evictedEntries.length
      ? lorebookDebug.evictedEntries.map((res) => `- ${lorebookEntryTitle(res.entry)} (${res.tokens}t, Evicted)`)
      : ['- none displaced by token budget or first-message scan']),
  ].join('\n');
  const allGreetings = [
    d.first_mes || 'Hello!',
    ...(d.alternate_greetings || []),
  ];

  const toggleGroupMember = (uuid: string) => {
    setGroupMemberUuids((prev) =>
      prev.includes(uuid) ? prev.filter((u) => u !== uuid) : [...prev, uuid]
    );
  };

  const handleResetChat = () => {
    const initialMsgs = buildInitialGreetingMessages(sceneCharacters, userName, activeGreetingIdx);
    setMessages(initialMsgs);
    setEditingMessageIdx(null);
  };

  const showMissingProfileAlert = async () => {
    await useDialogStore.getState().showAlert(
      'Please configure a connection profile in Settings before starting a test chat.',
      'Missing Configuration',
      'warning'
    );
  };

  const generateConversationTurn = async (history: ChatMessage[], userText: string) => {
    if (!activeProfile) {
      await showMissingProfileAlert();
      return;
    }

    setEditingMessageIdx(null);
    setIsGenerating(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      await executeConversationTurn({
        profile: activeProfile,
        sceneCharacters,
        history,
        userTurnInput: userText,
        userName,
        userPersonaDescription: personaDescription,
        signal: controller.signal,
        onSpeakerTyping: (speaker) => setTypingSpeaker(speaker),
        onStepMessage: (_newMsg, updatedHistory) => setMessages(updatedHistory),
      });
    } catch (err) {
      // A user-initiated stop is clean: no error message, no placeholder
      // reply to clean up (the typing indicator was never a message), and
      // the user turn stays in the transcript.
      const aborted =
        controller.signal.aborted ||
        (err instanceof Error && err.name === 'AbortError');
      if (!aborted) {
        const message = err instanceof Error ? err.message : String(err);
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', text: `[Error generating response: ${message}]` },
        ]);
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsGenerating(false);
      setTypingSpeaker(null);
    }
  };

  const handleSendMessage = async () => {
    if (!inputMsg.trim() || isGenerating) return;

    if (!activeProfile) {
      await showMissingProfileAlert();
      return;
    }

    const userText = inputMsg;
    setInputMsg('');
    await generateConversationTurn(messages, userText);
  };

  const handleRegenerate = async () => {
    if (isGenerating || !canRegenerate(messages)) return;

    if (!activeProfile) {
      await showMissingProfileAlert();
      return;
    }

    const history = historyForRegenerate(messages);
    setMessages(history);
    setEditingMessageIdx(null);
    await generateConversationTurn(history, '');
  };

  // Render the small, safe chat-markup subset in display only, line by
  // line so markdown headings and lists get clean, tight blocks.
  const renderRoleplayText = (text: string) => {
    const renderTokens = (tokens: ReturnType<typeof parseChatMarkup>): React.ReactNode[] =>
      tokens.map((token, idx) => {
        const children = token.children ? renderTokens(token.children) : token.text;
        switch (token.type) {
          case 'italic':
            return (
              <em key={idx} className="italic opacity-90">
                {children}
              </em>
            );
          case 'bold':
            return <strong key={idx} className="font-semibold">{children}</strong>;
          case 'strike':
            return <s key={idx}>{children}</s>;
          case 'code':
            return (
              <code key={idx} className="rounded bg-black/20 px-1 font-mono text-[0.9em] [overflow-wrap:anywhere]">
                {token.text}
              </code>
            );
          case 'text':
            return <span key={idx}>{token.text}</span>;
        }
      });
    const renderInline = (line: string) =>
      renderTokens(parseChatMarkup(fixChatMarkup(line)));

    return text.split('\n').map((line, idx) => {
      const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
      if (heading) {
        const level = heading[1].length;
        return (
          <div
            key={idx}
            role="heading"
            aria-level={Math.min(level + 2, 6)}
            className={`min-w-0 font-semibold leading-snug [overflow-wrap:anywhere] ${
              level <= 2 ? 'text-base' : 'text-[15px]'
            } ${idx > 0 ? 'mt-2' : ''} mb-0.5`}
          >
            {renderInline(heading[2])}
          </div>
        );
      }
      const listItem = line.match(/^\s*([-*\u2022]|\d+[.)])\s+(.*)$/);
      if (listItem) {
        const marker = /^\d/.test(listItem[1]) ? listItem[1] : '\u2022';
        return (
          <div key={idx} className="flex min-w-0 gap-2 leading-snug">
            <span aria-hidden="true" className="shrink-0">{marker}</span>
            <span className="min-w-0 [overflow-wrap:anywhere]">{renderInline(listItem[2])}</span>
          </div>
        );
      }
      if (!line.trim()) return <div key={idx} aria-hidden="true" className="h-2" />;
      return (
        <div key={idx} className="min-w-0 [overflow-wrap:anywhere]">
          {renderInline(line)}
        </div>
      );
    });
  };

  const chatMenuContent = (
    <>
      <div className="space-y-2 border-b border-(--line) px-2 py-2">
        <p className="text-[13px] font-medium text-(--muted)">User Persona</p>
        {personaPresets.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {personaPresets.map((persona) => (
              <button
                key={persona.id}
                type="button"
                aria-pressed={persona.id === activePersonaId}
                onClick={() => applyPersonaPreset(persona)}
                className={`min-h-11 rounded-full border px-3 text-sm touch-fast ${
                  persona.id === activePersonaId
                    ? 'border-(--clay) bg-(--clay) font-semibold text-white'
                    : 'border-(--line) text-(--text) hover:bg-(--bg)'
                }`}
              >
                {persona.name}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-3">
          <label htmlFor="chat-user-name" className="shrink-0 text-[13px] font-medium text-(--muted)">Name</label>
          <input
            id="chat-user-name"
            type="text"
            value={userNameDraft}
            onChange={(event) => setUserNameDraft(event.target.value)}
            onBlur={commitUserNameDraft}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                commitUserNameDraft();
              }
            }}
            placeholder="User"
            aria-label="Your name in the chat"
            data-testid="chat-user-name"
            className="min-w-0 flex-1 min-h-11 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted)"
          />
        </div>
        <label htmlFor="chat-persona-description" className="block text-[13px] font-medium text-(--muted)">
          Description
        </label>
        <textarea
          id="chat-persona-description"
          value={personaDescription}
          onChange={(event) => setPersonaDescription(event.target.value)}
          placeholder="Who are you in this scene? Sent with the prompt."
          aria-label="User persona description"
          rows={3}
          className="min-h-11 w-full resize-y rounded-[10px] border border-(--line) bg-(--surface) px-3 py-2 text-base text-(--text) placeholder:text-(--muted)"
        />
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={handleSavePersonaPreset}
            className="min-h-11 rounded-[10px] bg-(--clay) px-3 text-sm font-semibold text-white touch-fast"
          >
            Save persona
          </button>
          <button
            type="button"
            onClick={() => {
              setActivePersonaId(null);
              setUserName('User');
              setUserNameDraft('User');
              setPersonaDescription('');
            }}
            className="flex min-h-11 items-center gap-1 rounded-[10px] border border-(--line) px-3 text-sm text-(--text) touch-fast hover:bg-(--bg)"
          >
            <Plus className="h-4 w-4" />
            New persona
          </button>
          {activePersonaId && (
            <button
              type="button"
              onClick={handleDeletePersonaPreset}
              className="min-h-11 rounded-[10px] border border-(--line) px-3 text-sm text-red-600 touch-fast hover:bg-(--bg) dark:text-red-400"
            >
              Delete persona
            </button>
          )}
        </div>
      </div>

      <div className="min-h-14 border-b border-(--line) px-2 py-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="chat-model-profile" className="text-[13px] font-medium text-(--muted)">Model profile</label>
          {profiles.length > 0 ? (
            <select
              id="chat-model-profile"
              aria-label="Model profile"
              value={activeProfileUuid ?? ''}
              onPointerDown={() => {
                profileSelectPointerRef.current = true;
              }}
              onChange={(event) => {
                if (event.target.value) {
                  void setActiveProfileUuid(event.target.value);
                }
                // A tap-pick leaves the select focused, and browsers match
                // :focus-visible on selects even for touch, so the clay
                // outline would persist. Blur after a pointer pick only;
                // keyboard changes keep focus and the focus ring.
                if (profileSelectPointerRef.current) {
                  profileSelectPointerRef.current = false;
                  event.currentTarget.blur();
                }
              }}
              className="w-44 max-w-full min-h-11 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) outline-none placeholder:text-(--muted) focus-visible:outline-2 focus-visible:outline-(--accent) focus-visible:outline-offset-2"
            >
              {!activeProfile && <option value="" disabled>Select profile...</option>}
              {profiles.map((profile) => (
                <option key={profile.uuid} value={profile.uuid}>{profile.name}</option>
              ))}
            </select>
          ) : (
            <button
                                type="button"
                                onClick={() => {
                                  setIsChatMenuOpen(false);
                                  setChatPreviewOpen(false);
                                  setActiveTab('settings');
                                  setSettingsSection('connections');
                                }}
                                className="min-h-11 rounded-[10px] bg-(--clay) px-3 text-sm font-semibold text-white touch-fast"
                              >
                                Add a connection profile
                              </button>
          )}
        </div>
        <p className="mt-1 text-[13px] text-(--muted)">Same profile as Settings.</p>
      </div>

      <button
        type="button"
        onClick={() => setIsLorebookDebugOpen((open) => !open)}
        className={`flex min-h-14 w-full items-center justify-between gap-3 border-b border-(--line) px-2 py-2 text-left text-[15px] touch-fast ${
          isLorebookDebugOpen || (lorebookDebug?.activatedEntries.length ?? 0) > 0
            ? 'font-semibold text-(--accent)'
            : 'text-(--text) hover:bg-(--bg)'
        }`}
      >
        <span className="flex items-center gap-2">
          <BookOpen className="w-4 h-4" />
          Lorebook Debug
        </span>
        {(lorebookDebug?.activatedEntries.length ?? 0) > 0 && (
          <span className="text-sm font-semibold text-(--accent)">
            {lorebookDebug?.activatedEntries.length}
          </span>
        )}
      </button>

      <div className="border-b border-(--line)">
        <button
          type="button"
          onClick={() => setIsGroupPickerOpen((open) => !open)}
          className={`flex min-h-14 w-full items-center justify-between gap-3 px-2 py-2 text-left text-[15px] touch-fast ${
            isGroupMode
              ? 'font-semibold text-(--accent)'
              : 'text-(--text) hover:bg-(--bg)'
          }`}
          aria-expanded={isGroupPickerOpen}
        >
          <span className="flex items-center gap-2">
            <Users className="w-4 h-4" />
            Group Preview
          </span>
          {groupMemberUuids.length > 0 && (
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-(--clay) px-1.5 text-xs font-bold text-white">
              {groupMemberUuids.length}
            </span>
          )}
        </button>

        {isGroupPickerOpen && (
          <div className="mt-1 border-l border-(--line) pl-2">
            <p className="px-2 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted)">
              Add characters to scene
            </p>
            {cards.filter((c) => c.uuid !== activeCardUuid).length === 0 ? (
              <p className="px-2 py-2 text-[13px] text-(--muted)">
                No other cards in your gallery yet.
              </p>
            ) : (
              cards
                .filter((c) => c.uuid !== activeCardUuid)
                .map((c) => {
                  const checked = groupMemberUuids.includes(c.uuid);
                  return (
                    <button
                      key={c.uuid}
                      type="button"
                      onClick={() => toggleGroupMember(c.uuid)}
                      className={`flex min-h-11 w-full items-center gap-3 rounded-[10px] px-2 py-1.5 text-left text-[15px] touch-fast ${
                        checked ? 'bg-(--bg) font-semibold text-(--accent)' : 'text-(--text) hover:bg-(--bg)'
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                          checked ? 'border-(--clay) bg-(--clay)' : 'border-(--line) bg-(--surface)'
                        }`}
                      >
                        {checked && <span className="h-1.5 w-1.5 rounded-sm bg-white" />}
                      </span>
                      <span className="truncate">{c.name}</span>
                    </button>
                  );
                })
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => {
          handleResetChat();
          setIsChatMenuOpen(false);
        }}
        className="flex min-h-14 w-full items-center gap-3 px-2 py-2 text-left text-[15px] text-(--text) touch-fast hover:bg-(--bg)"
      >
        <RotateCcw className="w-4 h-4" />
        Reset chat
      </button>
    </>
  );

  return (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-label="Test Chat Preview"
      tabIndex={-1}
      className="fixed inset-0 z-50 flex h-dvh w-full flex-col overflow-hidden bg-(--bg) text-(--text) animate-fadeIn md:items-center md:justify-center md:bg-black/50 md:p-6"
    >
      <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-(--bg) md:max-h-[92dvh] md:max-w-4xl md:rounded-[18px] md:border md:border-(--line)">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-(--line) bg-(--surface) px-2 py-2 sm:px-4">
          <div className="flex flex-1 items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              onClick={() => setChatPreviewOpen(false)}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast hover:bg-(--surface) hover:text-(--text)"
              title="Close Chat"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-(--line) bg-(--bg)">
              <CardAvatar
                src={primaryCoverUrl}
                name={d.name}
                alt="Avatar"
                className="w-full h-full object-cover"
                fallbackClassName="text-xs"
                fallbackIconClassName="w-5 h-5"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2">
                <h3 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-(--text)">
                  {isGroupMode ? sceneCharacters.map((sc) => sc.name).join(' + ') : d.name || 'Character'}
                </h3>
                {isGroupMode && (
                  <span className="shrink-0 rounded-full border border-(--line) bg-(--bg) px-2 py-0.5 text-[11px] font-semibold text-(--accent)">
                    Group · {sceneCharacters.length}
                  </span>
                )}
              </div>
              <p className="flex min-w-0 items-center gap-1.5 text-[13px] text-(--muted)">
                <span className="shrink-0 font-semibold text-(--accent)">{totalChatTokens} tokens</span>
                {tokensAreEstimate && <span className="shrink-0">(estimate)</span>}
                <span className="shrink-0">•</span>
                <span className="min-w-0 truncate"><span className="hidden min-[400px]:inline">Profile: </span>{activeProfile ? activeProfile.name : 'None'}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="relative shrink-0" ref={chatMenuRef}>
              <button
                type="button"
                onClick={() => setIsChatMenuOpen((open) => !open)}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast hover:bg-(--surface) hover:text-(--text)"
                aria-label="Chat menu"
                aria-haspopup="true"
                aria-expanded={isChatMenuOpen}
                aria-controls="chat-header-menu"
              >
                <EllipsisVertical className="w-5 h-5" />
              </button>

              {!isMobile && isChatMenuOpen && (
                <div
                  id="chat-header-menu"
                  className="absolute right-0 top-full z-30 mt-2 max-h-[70dvh] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-[10px] border border-(--line) bg-(--surface) p-2 shadow-lg"
                >
                  {chatMenuContent}
                </div>
              )}
            </div>

            <button
              onClick={() => setChatPreviewOpen(false)}
              className="hidden sm:flex flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast hover:bg-(--surface) hover:text-(--text)"
              title="Close Chat"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <Sheet
          open={isMobile && isChatMenuOpen}
          onClose={() => setIsChatMenuOpen(false)}
          label="Chat menu"
        >
          <div className="p-2">{chatMenuContent}</div>
        </Sheet>

        {/* Lorebook Debug Panel */}
        {isLorebookDebugOpen && (
          <div className="max-h-[60dvh] shrink-0 overflow-y-auto overscroll-contain border-b border-(--line) bg-(--bg) px-3 py-2 sm:px-4">
            <div className="space-y-2 rounded-xl border border-(--line) bg-(--surface) p-3 shadow-sm">
              <div className="flex min-h-11 items-center gap-2">
                <h4 className="flex min-w-0 flex-1 items-center gap-2 text-[13px] font-semibold text-(--text)">
                  <BookOpen className="h-4 w-4 shrink-0 text-(--accent)" />
                  <span className="min-w-0 truncate">
                    Lorebook Activation Status · {lorebookDebug?.activatedEntries.length || 0} active ·{' '}
                    {lorebookDebug?.totalTokensConsumed || 0}/{lorebookDebug?.tokenBudget || 0} tokens
                  </span>
                </h4>
                <button
                  type="button"
                  aria-expanded={isSentPromptOpen}
                  onClick={() => setIsSentPromptOpen((open) => !open)}
                  className="min-h-11 shrink-0 rounded-[10px] border border-(--line) px-3 text-[13px] font-semibold text-(--text) touch-fast hover:bg-(--bg)"
                >
                  View sent prompt
                </button>
                <button
                  type="button"
                  aria-label="Close lorebook debug"
                  onClick={() => setIsLorebookDebugOpen(false)}
                  className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] border border-(--line) text-(--muted) touch-fast hover:bg-(--bg)"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {isSentPromptOpen && sentPrompt && (
                <ReportShell
                  title="Sent prompt"
                  summary={
                    <>
                      {totalChatTokens} tokens{tokensAreEstimate ? ' (estimate)' : ''} ·{' '}
                      {sentPrompt.systemPrompt || '(empty system prompt)'}
                    </>
                  }
                  copyText={sentPromptText}
                >
                  <div className="min-w-0 space-y-3 text-sm">
                    <pre className="whitespace-pre-wrap [overflow-wrap:anywhere] rounded-[10px] border border-(--line) bg-(--bg) p-3 text-[13px] leading-relaxed text-(--text)">
                      {sentPrompt.systemPrompt || '(empty system prompt)'}
                    </pre>
                    {sentPrompt.depthInjections.length > 0 && (
                      <div className="space-y-1">
                        <h5 className="font-semibold">
                          Depth lorebook injections ({sentPrompt.depthInjections.length})
                        </h5>
                        {sentPrompt.depthInjections.map((inj, idx) => (
                          <p key={idx} className="text-[13px] text-(--muted) [overflow-wrap:anywhere]">
                            [depth {inj.depth}] {inj.content}
                          </p>
                        ))}
                      </div>
                    )}
                    <pre className="whitespace-pre-wrap [overflow-wrap:anywhere] rounded-[10px] border border-(--line) bg-(--bg) p-3 text-[13px] leading-relaxed text-(--muted)">
                      {transcriptText}
                    </pre>
                  </div>
                </ReportShell>
              )}

              <ReportShell
                title="Lorebook Debug"
                summary={`${lorebookDebug?.activatedEntries.length || 0} active · ${lorebookDebug?.evictedEntries.length || 0} evicted · ${lorebookDebug?.totalTokensConsumed || 0}/${lorebookDebug?.tokenBudget || 0} tokens`}
                copyText={lorebookReportText}
              >
                {(!lorebookDebug || lorebookDebug.activatedEntries.length === 0) ? (
                  <p className="py-1 text-[13px] italic text-(--muted)">
                    No lorebook entries triggered for the current context.
                  </p>
                ) : (
                  <div className="min-w-0">
                    {lorebookDebug.activatedEntries.map((res, i) => (
                      <div key={i} className="flex min-w-0 flex-col gap-1 border-b border-(--line) py-3 last:border-b-0">
                        <div className="flex min-w-0 items-start justify-between gap-4">
                          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                            <span className="font-semibold text-(--text)">
                              {lorebookEntryTitle(res.entry)}
                            </span>
                            {res.entry.keys?.length ? (
                              <span className="block font-mono text-[13px] text-(--muted) [overflow-wrap:anywhere]">
                                {res.entry.keys.join(', ')}
                              </span>
                            ) : null}
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {res.entry.constant && (
                              <span className="text-xs font-semibold text-(--accent)">Constant</span>
                            )}
                            <span className="text-[13px] font-semibold text-(--accent)">{res.tokens}t</span>
                          </div>
                        </div>
                        <div className="line-clamp-3 border-l border-(--line) pl-2 text-[13px] italic text-(--muted) [overflow-wrap:anywhere]">
                          {res.entry.content}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="border-t border-(--line) py-2">
                  <h5 className="text-[13px] font-semibold text-(--text)">
                    Evicted ({lorebookDebug?.evictedEntries.length || 0})
                  </h5>
                  {lorebookDebug?.evictedEntries.length ? (
                    lorebookDebug.evictedEntries.map((res, i) => (
                      <p key={i} className="py-1 text-[13px] text-(--muted) [overflow-wrap:anywhere]">
                        {lorebookEntryTitle(res.entry)}{' '}
                        <span className="rounded border border-(--line) px-1 text-xs">Evicted</span>{' '}
                        · {res.tokens}t
                      </p>
                    ))
                  ) : (
                    <p className="py-1 text-[13px] text-(--muted)">None displaced by token budget or first-message scan.</p>
                  )}
                </div>
              </ReportShell>
            </div>
          </div>
        )}

        {/* Greeting Switcher Bar (Swipe / Prev Next) */}
        {allGreetings.length > 1 && !isGroupMode && !hasUserMessage(messages) && !isGenerating && (
          <div className="flex min-h-14 items-center justify-between gap-3 border-b border-(--line) bg-(--surface) px-4 py-1">
            <div className="flex items-center gap-2">
              <span className="text-[13px] text-(--muted)">Greeting</span>
              <span className="text-sm font-semibold text-(--accent)">
                {activeGreetingIdx + 1} / {allGreetings.length}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                aria-label="Previous greeting"
                onClick={() =>
                  setActiveGreetingIdx((prev) => (prev > 0 ? prev - 1 : allGreetings.length - 1))
                }
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast hover:bg-(--surface) hover:text-(--text)"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                aria-label="Next greeting"
                onClick={() =>
                  setActiveGreetingIdx((prev) => (prev < allGreetings.length - 1 ? prev + 1 : 0))
                }
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast hover:bg-(--surface) hover:text-(--text)"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}

        {/* Messages Stream */}
        <div className="mx-auto w-full max-w-3xl flex-1 min-h-0 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
          {messages.map((m, idx) => {
            const isLastMessage = idx === messages.length - 1;
            const isUser = m.role === 'user';
            const speaker = !isUser && isGroupMode
              ? sceneCharacters.find((sc) => sc.uuid === m.speakerUuid)
              : undefined;
            const displayName = isUser ? userName : speaker ? speaker.name : d.name;
            const displayAvatar = isUser ? undefined : speaker ? speaker.avatar : primaryCoverUrl;

            return (
              <div
                key={idx}
                className={`flex min-w-0 gap-2.5 sm:gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
              >
                {/* Avatar Icon */}
                <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-(--line) bg-(--surface)">
                  {isUser ? (
                    <User className="h-4 w-4 text-(--muted)" />
                  ) : (
                    <CardAvatar
                      src={displayAvatar}
                      name={displayName}
                      alt="Char Avatar"
                      className="w-full h-full object-cover"
                      fallbackClassName="text-xs"
                      fallbackIconClassName="w-4 h-4"
                    />
                  )}
                </div>

                <div className={`min-w-0 space-y-1 max-w-[85%] sm:max-w-[78%] ${isUser ? 'items-end' : 'items-start'}`}>
                  <div className="flex items-center gap-2 px-1">
                    <span className="min-w-0 truncate text-[13px] font-semibold text-(--muted)">
                      {displayName}
                    </span>
                  </div>

                  <div
                    className={`min-w-0 select-text whitespace-pre-wrap rounded-[18px] px-4 py-3 text-[15px] leading-relaxed [overflow-wrap:anywhere] ${
                      isUser
                        ? 'rounded-tr-[6px] bg-(--clay) text-white'
                        : 'rounded-tl-[6px] border border-(--line) bg-(--surface) text-(--text)'
                    }`}
                  >
                    {editingMessageIdx === idx ? (
                      <div className="w-full">
                        <textarea
                          ref={editMessageTextareaRef}
                          rows={1}
                          value={editMessageDraft}
                          onChange={(e) => {
                            const textarea = e.currentTarget;
                            setEditMessageDraft(textarea.value);
                            textarea.style.height = 'auto';
                            textarea.style.height = String(textarea.scrollHeight) + 'px';
                          }}
                          aria-label="Edit message"
                          className="w-full resize-none bg-transparent text-base leading-relaxed text-current focus:outline-none"
                        />
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setMessages((prev) => replaceTextAt(prev, idx, editMessageDraft));
                              setEditingMessageIdx(null);
                            }}
                            disabled={!editMessageDraft.trim()}
                            className="min-h-11 rounded-[10px] border border-current px-4 text-sm font-semibold touch-fast disabled:opacity-50"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingMessageIdx(null)}
                            className="min-h-11 rounded-[10px] px-4 text-sm font-semibold touch-fast"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : renderRoleplayText(m.text)}
                  </div>
                  {!isGenerating && editingMessageIdx === null && (
                    <div className={`mt-1 flex items-center gap-2 px-1 ${isUser ? 'flex-row-reverse' : ''}`}>
                      {isLastMessage && canRegenerate(messages) && (
                        <button
                          type="button"
                          onClick={() => void handleRegenerate()}
                          aria-label="Regenerate reply"
                          className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast hover:bg-(--surface) hover:text-(--text) border border-(--line) bg-(--surface)"
                        >
                          <RefreshCw className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditMessageDraft(m.text);
                          setEditingMessageIdx(idx);
                        }}
                        aria-label={`Edit message ${idx + 1}`}
                        className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast hover:bg-(--surface) hover:text-(--text) border border-(--line) bg-(--surface)"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setMessages((prev) => rewindFrom(prev, idx));
                            setEditingMessageIdx(null);
                          }}
                          aria-label={`Delete from message ${idx + 1}`}
                          title="Delete this message and everything after it"
                          className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast hover:bg-(--surface) hover:text-(--text) border border-(--line) bg-(--surface)"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {isGenerating && (
            <div className="flex items-center gap-2 px-2 text-sm font-medium text-(--accent) animate-pulse">
              <Sparkles className="h-4 w-4" />
              <span>{(typingSpeaker || d.name || 'Character')} is typing...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <div className="shrink-0 border-t border-(--line) bg-(--surface) px-4 pt-3 pb-[max(0.75rem,calc(0.75rem+env(safe-area-inset-bottom,0px)))]">
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <textarea
              ref={messageInputRef}
              rows={1}
              value={inputMsg}
              onChange={(e) => {
                const textarea = e.currentTarget;
                setInputMsg(textarea.value);
                textarea.style.height = 'auto';
                textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
              }}
              onKeyDown={(e) => {
                if (shouldSendOnEnter(e, isTouchDevice)) {
                  e.preventDefault();
                  void handleSendMessage();
                }
              }}
              placeholder={isGroupMode ? 'Reply to group...' : `Reply to ${d.name || 'character'}...`}
              aria-label="Message"
              className="max-h-40 min-h-11 min-w-0 flex-1 resize-none overflow-y-auto rounded-[10px] border border-(--line) bg-(--bg) px-3 py-2.5 text-base text-(--text) placeholder:text-(--muted) focus:outline-none"
            />
            {isGenerating ? (
              <button
                type="button"
                onClick={() => abortControllerRef.current?.abort()}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] border border-(--line) bg-(--surface) text-(--text) touch-fast"
                aria-label="Stop generating"
              >
                <Square className="h-4 w-4" />
              </button>
            ) : (
              <button
                onClick={handleSendMessage}
                disabled={!inputMsg.trim()}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] bg-(--clay) text-white touch-fast disabled:opacity-50"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

