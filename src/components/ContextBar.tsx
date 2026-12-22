import React, { useEffect, useRef, useState } from 'react';
import { useCardStore, type TabType } from '../store/useCardStore';
import {
  Edit3,
  BookOpen,
  FlaskConical,
  Bot,
  ShieldAlert,
  Sparkles,
  AlertTriangle,
  Undo,
  Redo,
  ChevronLeft,
} from 'lucide-react';
import { validateCardCompleteness } from '../utils/validation';
import { countTokens } from '../utils/tokenizer';
import { WORKSPACE_TABS, LAB_TABS } from '../constants/navigation';
import { CardAvatar } from './CardAvatar';
import { getCardCoverUrl } from './gallery/galleryUtils';
import type { StoredCard } from '../db';
import { ContextMoreMenu, type ContextMenuItem } from './ContextMoreMenu';

const WORKSPACE_SUB_TABS: { id: TabType; label: string; icon: React.ReactNode }[] = [
  { id: 'editor', label: 'Details', icon: <Edit3 className="w-3.5 h-3.5 shrink-0" /> },
  { id: 'lorebook', label: 'Lorebook', icon: <BookOpen className="w-3.5 h-3.5 shrink-0" /> },
  { id: 'payload', label: 'Prompt', icon: <FlaskConical className="w-3.5 h-3.5 shrink-0" /> },
  { id: 'assistant', label: 'Assist', icon: <Bot className="w-3.5 h-3.5 shrink-0" /> },
];

const LAB_SUB_TABS: { id: TabType; label: string; icon: React.ReactNode }[] = [
  { id: 'crucible', label: 'Stress tests', icon: <ShieldAlert className="w-3.5 h-3.5 shrink-0" /> },
  { id: 'enhancer', label: 'Enhancer', icon: <Sparkles className="w-3.5 h-3.5 shrink-0" /> },
];

/**
 * Forge/Test header: back, avatar, card name with save state and token
 * total, undo/redo, overflow actions, then the section tabs.
 */
export const ContextBar: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    activeCard,
    activeCardUuid,
    activeCardEmbeddedAssets,
    setChatPreviewOpen,
    setPreFlightAuditOpen,
    setIsOnboardingOpen,
    setEditorSectionRequest,
    saveActiveCard,
    createVariant,
    profiles,
    activeProfileUuid,
    undo,
    redo,
    undoStack,
    redoStack,
    saveState,
  } = useCardStore();
  const [showWarnings, setShowWarnings] = useState(false);
  const checklistRef = useRef<HTMLDivElement | null>(null);
  const checklistTriggerRef = useRef<HTMLButtonElement | null>(null);

  const isWorkspaceTab = WORKSPACE_TABS.includes(activeTab);
  const isLabTab = LAB_TABS.includes(activeTab);
  const mode = isWorkspaceTab ? 'Forge' : 'Test';
  const tabs = isWorkspaceTab ? WORKSPACE_SUB_TABS : isLabTab ? LAB_SUB_TABS : [];
  const coverUrl = activeCard
    ? getCardCoverUrl({ cardData: activeCard, embeddedAssets: activeCardEmbeddedAssets } as StoredCard)
    : null;
  const cardWarnings = validateCardCompleteness(activeCard);
  const isInvalid = cardWarnings.length > 0;

  // Same fields the Details total sums, counted synchronously for the header.
  const provider = profiles.find((p) => p.uuid === activeProfileUuid)?.provider;
  const d = activeCard?.data;
  const totalTokens = d
    ? countTokens(d.description, true, provider) +
      countTokens(d.first_mes, true, provider) +
      countTokens(d.personality, true, provider) +
      countTokens(d.scenario, true, provider) +
      countTokens(d.system_prompt, true, provider) +
      countTokens(d.post_history_instructions, true, provider) +
      countTokens(d.mes_example, true, provider)
    : 0;

  const saveLabel =
    saveState === 'saving'
      ? 'Saving…'
      : saveState === 'error'
        ? 'Save failed'
        : 'Saved';

  useEffect(() => {
    if (!showWarnings) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowWarnings(false);
        checklistTriggerRef.current?.focus();
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (!checklistRef.current?.contains(event.target as Node)) {
        setShowWarnings(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [showWarnings]);

  const menuItems: ContextMenuItem[] = activeCard
    ? [
        { label: 'Test chat', onSelect: () => setChatPreviewOpen(true) },
        ...(isWorkspaceTab
          ? [
              { label: 'Save card', onSelect: () => void saveActiveCard() },
              {
                label: 'Create variant',
                onSelect: () => {
                  if (activeCardUuid) void createVariant(activeCardUuid);
                },
              },
              {
                label: 'Export card',
                onSelect: () => {
                  setEditorSectionRequest('export');
                  setActiveTab('editor');
                },
              },
              {
                label: 'Snapshots',
                onSelect: () => {
                  setEditorSectionRequest('snapshots');
                  setActiveTab('editor');
                },
              },
            ]
          : []),
      ]
    : [];

  return (
    <div className="shrink-0 border-b border-(--line) bg-(--bg) pt-[env(safe-area-inset-top,0px)]">
      <div className="flex min-h-[52px] items-center gap-1 px-2">
        <button
          type="button"
          onClick={() => setActiveTab('gallery')}
          aria-label="Back to Library"
          className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast active:text-(--text)"
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
        </button>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-(--clay) text-xs font-semibold text-white">
          {activeCard ? (
            <CardAvatar
              src={coverUrl}
              name={activeCard.data.name}
              alt=""
              className="h-full w-full object-cover"
              fallbackClassName="text-[11px]"
              fallbackIconClassName="w-4 h-4"
            />
          ) : (
            <span aria-hidden="true">–</span>
          )}
        </div>
        <div className="min-w-0 flex-1 px-1">
          <p className="truncate text-[15px] font-semibold leading-tight text-(--text)">
            {activeCard ? activeCard.data.name || 'Untitled' : 'No character selected'}
          </p>
          {isWorkspaceTab && activeCard && (
            <p className="truncate text-xs leading-tight text-(--muted)">
              <span aria-live="polite" className="whitespace-nowrap">{saveLabel}</span>
              {` · ${totalTokens} tok`}
            </p>
          )}
        </div>

        {activeCard && isInvalid && (
          <div ref={checklistRef} className="relative shrink-0">
            <button
              ref={checklistTriggerRef}
              type="button"
              aria-label={`Incomplete card: ${cardWarnings.length} issues. Show checklist`}
              aria-expanded={showWarnings}
              aria-controls="card-completeness-checklist"
              onClick={() => setShowWarnings((open) => !open)}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-[10px] text-amber-500 touch-fast"
            >
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </button>
            {showWarnings && (
              <section
                id="card-completeness-checklist"
                aria-labelledby="card-completeness-title"
                className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-(--line) bg-(--surface) p-3 shadow-xl"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 id="card-completeness-title" className="text-sm font-semibold text-(--text)">
                    Incomplete card · {cardWarnings.length} {cardWarnings.length === 1 ? 'issue' : 'issues'}
                  </h3>
                  <button
                    type="button"
                    aria-label="Close card completeness checklist"
                    onClick={() => setShowWarnings(false)}
                    className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast"
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </div>
                <ul className="mt-2 list-disc space-y-2 pl-4 text-sm leading-relaxed text-(--text)">
                  {cardWarnings.map((warning, index) => (
                    <li key={`${index}-${warning}`}>{warning}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        {isWorkspaceTab && activeCard && (
          <>
            <button
              type="button"
              onClick={() => undo()}
              disabled={undoStack.length === 0}
              aria-label="Undo"
              title="Undo"
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Undo className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => redo()}
              disabled={redoStack.length === 0}
              aria-label="Redo"
              title="Redo"
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Redo className="h-5 w-5" aria-hidden="true" />
            </button>
          </>
        )}
        <ContextMoreMenu
          showPreFlight={isWorkspaceTab && Boolean(activeCard)}
          onPreFlightAudit={() => setPreFlightAuditOpen(true)}
          onHelp={() => setIsOnboardingOpen(true)}
          items={menuItems}
        />
      </div>

      <nav aria-label={`${mode} sections`} className="flex border-t border-(--line)">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const showDetailWarning = isWorkspaceTab && tab.id === 'editor' && isInvalid;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap border-b-2 px-2 text-sm touch-fast ${
                isActive
                  ? 'border-(--accent) font-semibold text-(--accent)'
                  : 'border-transparent text-(--muted)'
              }`}
            >
              {/* Decorative icons hide in the 320px tablet list column,
                  where icon + label clipped the last tab ("Assi…").
                  The warning triangle always shows. */}
              {showDetailWarning ? (
                <span className="text-amber-500">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </span>
              ) : (
                <span className="block md:hidden xl:block">{tab.icon}</span>
              )}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
