import React, { useState, useEffect, useMemo } from 'react';
import { useCardStore } from '../store/useCardStore';
import { useDialogStore } from '../store/useDialogStore';
import { useToastStore } from '../store/useToastStore';
import { useModalA11y } from '../hooks/useModalA11y';
import { extractDecorators, resolveMacros } from '../utils/macroParser';
import { countTokens } from '../utils/tokenizer';
import { useTokenizerVersion } from '../hooks/useTokenizerVersion';
import type { LorebookEntry, Lorebook } from '../schemas/cardSchema';
import type { StoredLorebook } from '../db';
import {
  analyzeLorebookConflicts,
  mergeLorebookLayers,
  type LorebookLayer,
} from '../utils/lorebookConflict';
import {
  Plus,
  Trash2,
  Download,
  Upload,
  BookOpen,
  Eye,
  CheckCircle2,
  XCircle,
  ArrowUp,
  ArrowDown,
  Copy,
  Search,
  Layers,
  ShieldAlert,
  AlertTriangle,
  Zap,
  Wand2,
  Database,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { exportStandaloneLorebook, importCardData } from '../io';
import { lorebookEntryTitle } from '../utils/lorebookTitles';

function generateLayerId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

const primaryButtonClass =
  'flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast active:opacity-90';
const secondaryButtonClass =
  'flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast active:opacity-90';
const iconButtonClass =
  'flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast active:opacity-70';
const inputClass =
  'min-h-11 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted) focus:outline-none';
const labelClass = 'mb-1 block text-[13px] font-medium text-(--muted)';
const sectionHeaderClass =
  'px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted)';

export const LorebookView: React.FC = () => {
  const tokenizerVersion = useTokenizerVersion();
  const {
    activeCard,
    updateActiveCardData,
    saveActiveCard,
    profiles,
    activeProfileUuid,
    lorebooks: dbLorebooks,
    loadLorebooksFromDb,
  } = useCardStore();
  const activeProfile = profiles.find((p) => p.uuid === activeProfileUuid);
  const provider = activeProfile?.provider;

  const [mode, setMode] = useState<'single' | 'composer'>('single');
  const [isSavedMenuOpen, setIsSavedMenuOpen] = useState(false);
  const savedMenuRef = React.useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isSavedMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!savedMenuRef.current?.contains(event.target as Node)) {
        setIsSavedMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsSavedMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSavedMenuOpen]);
  const [selectedEntryIndex, setSelectedEntryIndex] = useState<number | null>(0);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [previewUserName, setPreviewUserName] = useState('Traveler');
  const [searchFilter, setSearchFilter] = useState('');
  // Phone: the filter input hides behind the toolbar search toggle so
  // the first entry starts near the top.
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // The entry editor is a full-screen overlay on phone and a static pane
  // from md up; only the phone overlay gets modal behaviour (Back, Escape,
  // focus trap), so gate it on the phone breakpoint.
  const [isPhone, setIsPhone] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 767px)').matches
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (event: MediaQueryListEvent) => setIsPhone(event.matches);
    setIsPhone(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Multi-Lorebook Composer state
  const [sampleTestText, setSampleTestText] = useState('When the Traveler visited Eldoria and wielded Excalibur...');
  const [composerSubTab, setComposerSubTab] = useState<'collisions' | 'shadowed' | 'simulation'>('collisions');

  const primaryLorebook: Lorebook = activeCard?.data.character_book || {
    name: `${activeCard?.data.name || 'Character'} Lorebook`,
    description: '',
    scan_depth: 5,
    token_budget: 1000,
    recursive_scanning: true,
    extensions: {},
    entries: [],
  };

  const [layers, setLayers] = useState<LorebookLayer[]>(() => {
    if (!activeCard) return [];
    return [{
      id: 'primary_card_book',
      name: `[Card] ${activeCard.data.name || 'Character'} Book`,
      color: 'maroon',
      enabled: true,
      isPrimaryCardBook: true,
      lorebook: primaryLorebook,
    }];
  });

  const [prevCardUuid, setPrevCardUuid] = useState(activeCard?.uuid);
  if (activeCard?.uuid !== prevCardUuid) {
    setPrevCardUuid(activeCard?.uuid);
    setLayers((prevLayers) => {
      const secondary = prevLayers.filter((l) => !l.isPrimaryCardBook);
      const primary: LorebookLayer = {
        id: 'primary_card_book',
        name: `[Card] ${activeCard?.data.name || 'Character'} Book`,
        color: 'maroon',
        enabled: true,
        isPrimaryCardBook: true,
        lorebook: primaryLorebook,
      };
      return [primary, ...secondary];
    });
  }

  // Load saved lorebooks through the shared store.
  useEffect(() => {
    loadLorebooksFromDb();
  }, [loadLorebooksFromDb]);

  const entries = primaryLorebook.entries || [];
  const selectedEntry = selectedEntryIndex !== null ? entries[selectedEntryIndex] : null;

  const isPhoneEditorOpen =
    isPhone && isEditorOpen && mode === 'single' && selectedEntry !== null && selectedEntry !== undefined;
  const editorOverlayRef = useModalA11y(isPhoneEditorOpen, () => setIsEditorOpen(false));

  const updateLorebook = (updater: (prevLb: Lorebook) => Lorebook) => {
    updateActiveCardData((card) => ({
      ...card,
      data: {
        ...card.data,
        character_book: updater(card.data.character_book || primaryLorebook),
      },
    }));
  };

  const updateSelectedEntry = (patch: Partial<LorebookEntry>) => {
    if (selectedEntryIndex === null || !selectedEntry) return;
    const updatedEntries = [...entries];
    updatedEntries[selectedEntryIndex] = { ...selectedEntry, ...patch };
    updateLorebook((lb) => ({ ...lb, entries: updatedEntries }));
  };

  const handleSelectEntry = (idx: number) => {
    setSelectedEntryIndex(idx);
    if (isPhone) setIsEditorOpen(true);
  };

  const handleAddEntry = () => {
    const newEntry: LorebookEntry = {
      keys: ['new_key'],
      content: '@@depth 4\nLore content goes here...',
      extensions: {},
      enabled: true,
      insertion_order: (entries.length + 1) * 10,
      use_regex: false,
      constant: false,
    };

    updateLorebook((lb) => ({
      ...lb,
      entries: [...lb.entries, newEntry],
    }));
    setSelectedEntryIndex(entries.length);
    if (isPhone) setIsEditorOpen(true);
  };

  const handleDeleteEntry = (idx: number) => {
    updateLorebook((lb) => ({
      ...lb,
      entries: lb.entries.filter((_, i) => i !== idx),
    }));
    if (selectedEntryIndex === idx) {
      setSelectedEntryIndex(null);
      setIsEditorOpen(false);
    } else if (selectedEntryIndex !== null && selectedEntryIndex > idx) {
      setSelectedEntryIndex(selectedEntryIndex - 1);
    }
  };

  const handleDuplicateEntry = (idx: number) => {
    const target = entries[idx];
    if (!target) return;
    const copy: LorebookEntry = {
      ...JSON.parse(JSON.stringify(target)),
      keys: [...(target.keys || []).map((k) => `${k}_copy`)],
    };
    updateLorebook((lb) => ({
      ...lb,
      entries: [...lb.entries.slice(0, idx + 1), copy, ...lb.entries.slice(idx + 1)],
    }));
    setSelectedEntryIndex(idx + 1);
  };

  const handleExportLorebook = () => {
    const jsonStr = exportStandaloneLorebook(primaryLorebook);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const fileName = `${(primaryLorebook.name || 'lorebook').replace(/[^a-z0-9_-]/gi, '_')}.json`;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);

    useToastStore.getState().showToast({
      title: 'Export Successful',
      message: `Exported lorebook "${primaryLorebook.name || 'Lorebook'}" as JSON (${fileName}).`,
      type: 'success',
    });
  };

  const handleImportLorebook = async (file: File) => {
    try {
      const text = await file.text();
      const result = await importCardData(text, file.name);
      if (!result.lorebook) {
        useDialogStore.getState().showAlert(
          'No lorebook found in this file. A lorebook file has an "entries" list.',
          'Nothing imported',
          'warning'
        );
        return;
      }
      updateLorebook(() => result.lorebook!);
      await saveActiveCard();
      useDialogStore.getState().showAlert('Lorebook imported cleanly into character card.', 'Lorebook Imported', 'info');
    } catch (error) {
      useDialogStore.getState().showAlert(
        error instanceof Error ? error.message : String(error),
        'Nothing imported',
        'warning'
      );
    }
  };

  // Composer Layer Actions
  const handleAddImportedLayer = async (file: File) => {
    try {
      const text = await file.text();
      const result = await importCardData(text, file.name);
      if (!result.lorebook) {
        useDialogStore.getState().showAlert(
          'No lorebook found in this file. A lorebook file has an "entries" list.',
          'Nothing imported',
          'warning'
        );
        return;
      }
      const newLayer: LorebookLayer = {
        id: generateLayerId('layer'),
        name: result.lorebook.name || file.name,
        color: 'amber',
        enabled: true,
        source: 'imported',
        lorebook: result.lorebook,
      };
      setLayers((prev) => [...prev, newLayer]);
    } catch (error) {
      useDialogStore.getState().showAlert(
        error instanceof Error ? error.message : String(error),
        'Nothing imported',
        'warning'
      );
    }
  };
  const handleAddDbLayer = (storedLb: StoredLorebook) => {
    const newLayer: LorebookLayer = {
      id: generateLayerId(`db_layer_${storedLb.id}`),
      name: `[DB] ${storedLb.name}`,
      color: 'cyan',
      enabled: true,
      source: 'standalone',
      lorebook: storedLb.lorebook,
    };
    setLayers((prev) => [...prev, newLayer]);
  };

  const handleMoveLayer = (idx: number, direction: 'up' | 'down') => {
    if (direction === 'up' && idx === 0) return;
    if (direction === 'down' && idx === layers.length - 1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    const copy = [...layers];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    setLayers(copy);
  };

  const handleDeleteLayer = (id: string) => {
    setLayers((prev) => prev.filter((l) => l.id !== id || l.isPrimaryCardBook));
  };

  const conflictAnalysis = useMemo(() => {
    void tokenizerVersion; // recompute once the exact encoder loads
    return analyzeLorebookConflicts(layers, primaryLorebook.token_budget || 1000, sampleTestText);
  }, [layers, primaryLorebook.token_budget, sampleTestText, tokenizerVersion]);

  const handleMergeStackToCard = async () => {
    const merged = mergeLorebookLayers(layers, `${activeCard?.data.name || 'Character'} Composed Lorebook`);
    updateLorebook(() => merged);
    await saveActiveCard();
    useDialogStore.getState().showAlert(`Merged ${layers.filter((l) => l.enabled).length} ${layers.filter((l) => l.enabled).length === 1 ? 'layer' : 'layers'} into character card lorebook!`, 'Stack Merged', 'info');
  };

  if (!activeCard) {
    return (
      <div className="p-8 text-center text-(--muted)">
        <p className="text-sm">Please select a character card to view or edit its lorebook.</p>
      </div>
    );
  }

  const filteredEntries = entries
    .map((entry, idx) => ({ entry, idx }))
    .filter(({ entry }) => {
      if (!searchFilter) return true;
      const q = searchFilter.toLowerCase();
      return (
        lorebookEntryTitle(entry).toLowerCase().includes(q) ||
        (entry.keys || []).some((k) => String(k).toLowerCase().includes(q)) ||
        (entry.content || '').toLowerCase().includes(q)
      );
    });
  const entryGroups = [
    { title: 'Always on', items: filteredEntries.filter(({ entry }) => entry.constant) },
    { title: 'On keyword', items: filteredEntries.filter(({ entry }) => !entry.constant) },
  ].filter((group) => group.items.length > 0);

  const renderEntryRow = (entry: LorebookEntry, idx: number) => {
    const isSelected = selectedEntryIndex === idx;
    const { decorators, cleanContent } = extractDecorators(entry.content || '');
    const decoratorSummary = decorators.map((d) => `@${d.name} ${d.args.join(',')}`).join(' · ');
    const preview = cleanContent.replace(/\s+/g, ' ').trim();
    const entryTitle = lorebookEntryTitle(entry);
    const keysLabel = (entry.keys || []).join(', ') || 'No trigger keys';
    const subtitle = [keysLabel !== entryTitle ? keysLabel : '', decoratorSummary, preview].filter(Boolean).join(' — ') || 'No content';

    return (
      <div
        key={idx}
        role="button"
        tabIndex={0}
        aria-current={isSelected ? 'true' : undefined}
        onClick={() => handleSelectEntry(idx)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleSelectEntry(idx);
          }
        }}
        className={`flex min-h-14 w-full cursor-pointer items-center gap-2 border-b border-(--line) px-4 py-2 text-left touch-fast ${
          isSelected ? 'md:bg-(--surface)' : ''
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-(--text)">
            {entryTitle}
          </span>
          <span className="block truncate text-[13px] text-(--muted)">
            #{idx + 1} · {subtitle}
          </span>
        </span>
        {entry.enabled !== false ? (
          <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> ON
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400">
            <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> OFF
          </span>
        )}
        <span className="shrink-0 text-[13px] text-(--muted)">
          {countTokens(entry.content || '', true, provider)} tok
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleDuplicateEntry(idx);
          }}
          title="Duplicate Entry"
          aria-label="Duplicate Entry"
          className={iconButtonClass}
        >
          <Copy className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleDeleteEntry(idx);
          }}
          title="Delete Entry"
          aria-label="Delete Entry"
          className={`${iconButtonClass} hover:text-red-600 dark:hover:text-red-400`}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
        <ChevronRight className="h-5 w-5 shrink-0 text-(--muted)" aria-hidden="true" />
      </div>
    );
  };

  const segmentClass = (active: boolean) =>
    `flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[8px] px-3 text-[13px] font-semibold touch-fast sm:flex-none sm:text-sm ${
      active ? 'bg-(--clay) text-white' : 'text-(--muted)'
    }`;

  const subTabClass = (active: boolean) =>
    `-mb-px flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 text-sm font-semibold touch-fast ${
      active ? 'border-(--accent) text-(--accent)' : 'border-transparent text-(--muted)'
    }`;

  // Phone toolbar: mode toggle plus icon actions in one row, so the
  // first entry starts near the top. Every action keeps its full
  // accessible name; the filter opens from the search toggle.
  const phoneToolbar = (
    <div className="flex items-center gap-1.5 px-3 pt-1.5">
      <div className="flex shrink-0 gap-1 rounded-[10px] border border-(--line) bg-(--surface) p-0.5">
        <button
          type="button"
          onClick={() => setMode('single')}
          aria-pressed={mode === 'single'}
          aria-label="Single Book Editor"
          title="Single Book Editor"
          className={`flex min-h-9 min-w-11 items-center justify-center gap-1 rounded-[8px] px-2 text-[13px] font-semibold touch-fast ${
            mode === 'single' ? 'bg-(--clay) text-white' : 'text-(--muted)'
          }`}
        >
          <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setMode('composer')}
          aria-pressed={mode === 'composer'}
          aria-label="Multi-Lorebook Composer"
          title="Multi-Lorebook Composer"
          className={`flex min-h-9 min-w-11 items-center justify-center gap-1 rounded-[8px] px-2 text-[13px] font-semibold touch-fast ${
            mode === 'composer' ? 'bg-(--clay) text-white' : 'text-(--muted)'
          }`}
        >
          <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
          {conflictAnalysis.collisions.length > 0 && (
            <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500 dark:bg-amber-400" aria-hidden="true" />
          )}
        </button>
      </div>

      {mode === 'single' && (
        <>
          <label
            className="flex min-h-10 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-(--line) bg-(--surface) text-(--text) touch-fast active:opacity-90"
            aria-label="Import JSON"
            title="Import JSON"
          >
            <Upload className="h-4 w-4 text-(--accent)" aria-hidden="true" />
            <input
              type="file"
              accept=".json"
              onChange={(e) => e.target.files?.[0] && handleImportLorebook(e.target.files[0])}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={handleExportLorebook}
            aria-label="Export Lorebook"
            title="Export Lorebook"
            className="flex min-h-10 min-w-11 shrink-0 items-center justify-center rounded-[10px] border border-(--line) bg-(--surface) text-(--text) touch-fast active:opacity-90"
          >
            <Download className="h-4 w-4 text-(--accent)" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setIsFilterOpen((open) => !open)}
            aria-pressed={isFilterOpen}
            aria-label="Filter entries"
            title="Filter entries"
            className={`flex min-h-10 min-w-11 shrink-0 items-center justify-center rounded-[10px] border touch-fast active:opacity-90 ${
              isFilterOpen || searchFilter
                ? 'border-(--clay) bg-(--clay) text-white'
                : 'border-(--line) bg-(--surface) text-(--text)'
            }`}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleAddEntry}
            aria-label="Add Lorebook Entry"
            className="ml-auto flex min-h-10 shrink-0 items-center gap-1 rounded-[10px] bg-(--clay) px-3 text-sm font-semibold text-white touch-fast active:opacity-90"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add
          </button>
        </>
      )}
    </div>
  );

  return (
    <div className="subview-container min-w-0 overflow-x-hidden pb-[calc(72px+env(safe-area-inset-bottom,0px))] md:pb-6">
      {/* Header: lorebook name, entry count, mode segmented control.
          Phone uses the compact toolbar instead. */}
      {!isPhone && (
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-5">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold text-(--text)">
            <span className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 shrink-0 self-center text-(--accent)" aria-hidden="true" />
              {primaryLorebook.name || 'Character Lorebook'}
            </span>
            <span className="text-[13px] font-normal text-(--muted)">{entries.length} {entries.length === 1 ? 'entry' : 'entries'}</span>
          </h2>
          <p className="mt-0.5 text-[13px] text-(--muted)">
            {mode === 'single'
              ? 'Edit single character lorebook entries, trigger keys, and depth decorators'
              : 'Multi-Lorebook Stack Composer & Real-time Conflict Resolution Engine'}
          </p>
        </div>

        <div className="flex w-full gap-1 rounded-[10px] border border-(--line) bg-(--surface) p-1 sm:w-auto">
          <button type="button" onClick={() => setMode('single')} aria-pressed={mode === 'single'} className={segmentClass(mode === 'single')}>
            <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            Single Book Editor
          </button>
          <button type="button" onClick={() => setMode('composer')} aria-pressed={mode === 'composer'} className={segmentClass(mode === 'composer')}>
            <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
            Multi-Lorebook Composer
            {conflictAnalysis.collisions.length > 0 && (
              <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500 dark:bg-amber-400" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
      )}

      {isPhone && phoneToolbar}

      {/* Book settings + structural flags, visible on phone and desktop. */}
      {(() => {
        const blankPositionCount = entries.filter((e) => (e.position as string) === '').length;
        const recursiveDead = Boolean(primaryLorebook.recursive_scanning) && entries.length > 0 && entries.every((e) => e.exclude_recursion);
        const extremeBudget = (primaryLorebook.token_budget ?? 0) > 8192;
        const flags = [
          ...(blankPositionCount ? [`${blankPositionCount} ${blankPositionCount === 1 ? 'entry has' : 'entries have'} a blank position`] : []),
          ...(recursiveDead ? ['Recursive scanning is on but every entry excludes recursion, so it can never recurse'] : []),
          ...(extremeBudget ? [`Extreme token_budget (${primaryLorebook.token_budget}) can flood the context window`] : []),
        ];
        return (
          <div className="px-4 pt-2">
            <p className="text-[13px] text-(--muted)">
              Token budget {primaryLorebook.token_budget ?? '—'} tok · Scan depth {primaryLorebook.scan_depth ?? '—'} · Recursive scanning {primaryLorebook.recursive_scanning ? 'on' : 'off'}
            </p>
            {flags.map((flag) => (
              <p key={flag} role="note" className="mt-1 flex items-start gap-1.5 text-[13px] font-medium text-amber-700 dark:text-amber-400">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{flag}</span>
              </p>
            ))}
          </div>
        );
      })()}

      {mode === 'single' ? (
        /* SINGLE LOREBOOK EDITOR MODE */
        <>
          {/* Action Toolbar (phone actions live in the compact toolbar) */}
          {!isPhone && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-3">
            <label className={`${secondaryButtonClass} cursor-pointer`}>
              <Upload className="h-4 w-4 text-(--accent)" aria-hidden="true" />
              Import JSON
              <input
                type="file"
                accept=".json"
                onChange={(e) => e.target.files?.[0] && handleImportLorebook(e.target.files[0])}
                className="hidden"
              />
            </label>

            <button type="button" onClick={handleExportLorebook} className={secondaryButtonClass}>
              <Download className="h-4 w-4 text-(--accent)" aria-hidden="true" />
              Export Lorebook
            </button>

            <button type="button" onClick={handleAddEntry} className={`${primaryButtonClass} ml-auto`}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Lorebook Entry
            </button>
          </div>
          )}

          {/* Forge-style split: entry list column + editor pane.
              On phone the editor becomes a full-screen overlay. */}
          <div className="grid min-w-0 border-t border-(--line) md:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]">
            {/* Entry list column */}
            <div className="min-w-0 md:border-r md:border-(--line)">
              {(!isPhone || isFilterOpen) && (
              <div className="relative px-4 py-3">
                <Search
                  className="pointer-events-none absolute left-7 top-1/2 h-4 w-4 -translate-y-1/2 text-(--muted)"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  placeholder="Filter entries..."
                  aria-label="Filter entries"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  autoFocus={isPhone && isFilterOpen}
                  className={`${inputClass} pl-10`}
                />
              </div>
              )}

              {entries.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-(--muted)">No lorebook entries yet.</p>
              ) : filteredEntries.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-(--muted)">No entries match your search.</p>
              ) : (
                entryGroups.map((group, groupIdx) => (
                  <div key={group.title}>
                    <h3
                      className={
                        isPhone
                          ? 'flex items-baseline justify-between px-4 pt-1 pb-0.5 text-xs font-semibold uppercase tracking-wide text-(--muted)'
                          : sectionHeaderClass
                      }
                    >
                      <span>{group.title}</span>
                      {isPhone && groupIdx === 0 && (
                        <span className="font-normal normal-case tracking-normal">
                          {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
                        </span>
                      )}
                    </h3>
                    <div>{group.items.map(({ entry, idx }) => renderEntryRow(entry, idx))}</div>
                  </div>
                ))
              )}
            </div>

            {/* Selected entry editor: overlay on phone, pane from md up */}
            {selectedEntry && selectedEntryIndex !== null ? (
              <section
                ref={editorOverlayRef}
                tabIndex={-1}
                {...(isPhoneEditorOpen
                  ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Lorebook entry editor' }
                  : {})}
                className={`min-w-0 flex-col bg-(--bg) outline-none ${
                  isEditorOpen
                    ? 'fixed inset-0 z-50 flex pb-[env(safe-area-inset-bottom,0px)]'
                    : 'hidden'
                } md:static md:z-auto md:flex md:pb-0`}
              >
                <div className="flex min-h-[52px] shrink-0 items-center gap-1 border-b border-(--line) px-2 pt-[env(safe-area-inset-top,0px)] md:px-4 md:pt-0">
                  <button
                    type="button"
                    onClick={() => setIsEditorOpen(false)}
                    aria-label="Back to entries"
                    className={`${iconButtonClass} md:hidden`}
                  >
                    <ChevronLeft className="h-6 w-6" aria-hidden="true" />
                  </button>
                  <div className="min-w-0 flex-1 px-1 md:px-0">
                    <p className="truncate text-[15px] font-semibold leading-tight text-(--text)">
                      {lorebookEntryTitle(selectedEntry)}
                    </p>
                    <p className="truncate text-xs leading-tight text-(--muted)">
                      Editing Entry #{selectedEntryIndex + 1} ·{' '}
                      {countTokens(selectedEntry.content, true, provider)}{' '}
                      tokens
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEditorOpen(false)}
                    className="min-h-11 shrink-0 rounded-[10px] px-3 text-[15px] font-semibold text-(--accent) touch-fast md:hidden"
                  >
                    Done
                  </button>
                </div>

                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 md:overflow-visible">
                  {/* Trigger keys */}
                  <div>
                    <label className={labelClass}>Trigger Keys (comma-separated)</label>
                    <input
                      type="text"
                      value={(selectedEntry.keys || []).join(', ')}
                      onChange={(e) => {
                        const keysArr = e.target.value
                          .split(',')
                          .map((k) => k.trim())
                          .filter(Boolean);
                        updateSelectedEntry({ keys: keysArr });
                      }}
                      className={inputClass}
                    />
                  </div>

                  {/* Toggles */}
                  <div className="border-t border-(--line)">
                    <label className="flex min-h-11 cursor-pointer select-none items-center gap-3 border-b border-(--line) text-sm text-(--text)">
                      <input
                        type="checkbox"
                        checked={selectedEntry.enabled}
                        onChange={(e) => updateSelectedEntry({ enabled: e.target.checked })}
                        className="h-5 w-5 shrink-0"
                      />
                      Enabled
                    </label>
                    <label className="flex min-h-11 cursor-pointer select-none items-center gap-3 border-b border-(--line) text-sm text-(--text)">
                      <input
                        type="checkbox"
                        checked={selectedEntry.constant || false}
                        onChange={(e) => updateSelectedEntry({ constant: e.target.checked })}
                        className="h-5 w-5 shrink-0"
                      />
                      Constant Always Active
                    </label>
                    <label className="flex min-h-11 cursor-pointer select-none items-center gap-3 border-b border-(--line) text-sm text-(--text)">
                      <input
                        type="checkbox"
                        checked={selectedEntry.use_regex || false}
                        onChange={(e) => updateSelectedEntry({ use_regex: e.target.checked })}
                        className="h-5 w-5 shrink-0"
                      />
                      Use Regex Matching
                    </label>
                  </div>

                  {/* Entry content */}
                  <div>
                    <label className={labelClass}>Content (Includes @@decorators)</label>
                    <textarea
                      rows={6}
                      value={selectedEntry.content || ''}
                      onChange={(e) => updateSelectedEntry({ content: e.target.value })}
                      placeholder={'@@depth 4\nEntry content text...'}
                      className={`${inputClass} resize-y py-2.5 font-mono`}
                    />
                  </div>

                  {/* Macro preview */}
                  <div className="space-y-2 rounded-[10px] border border-(--line) bg-(--surface) p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-(--text)">
                        <Eye className="h-4 w-4 text-(--accent)" aria-hidden="true" />
                        Resolved Macro Preview
                      </span>
                      <input
                        type="text"
                        value={previewUserName}
                        onChange={(e) => setPreviewUserName(e.target.value)}
                        placeholder="User Name"
                        aria-label="Preview user name"
                        className="min-h-11 w-36 rounded-[10px] border border-(--line) bg-(--bg) px-3 text-base text-(--text) placeholder:text-(--muted) focus:outline-none"
                      />
                    </div>

                    <p className="whitespace-pre-wrap break-words font-mono text-sm text-(--text)">
                      {resolveMacros(extractDecorators(selectedEntry.content).cleanContent, {
                        charName: activeCard.data.nickname || activeCard.data.name,
                        userName: previewUserName,
                      })}
                    </p>
                  </div>
                </div>
              </section>
            ) : (
              <div className="hidden px-4 py-8 text-center text-sm text-(--muted) md:block">
                Select or create a lorebook entry to edit.
              </div>
            )}
          </div>
        </>
      ) : (
        /* MULTI-LOREBOOK COMPOSER & CONFLICT MATRIX MODE */
        <>
          <h3 className={`${sectionHeaderClass} flex items-center gap-2`}>
            <Layers className="h-4 w-4 text-(--accent)" aria-hidden="true" />
            Active Layered Lorebook Stack ({layers.length} {layers.length === 1 ? 'Layer' : 'Layers'})
          </h3>
          <p className="px-4 text-[13px] text-(--muted)">
            Compose character lore, world settings, and faction codices simultaneously
          </p>

          <div className="flex flex-wrap items-center gap-2 px-4 py-3">
            <label className={`${secondaryButtonClass} cursor-pointer`}>
              <Upload className="h-4 w-4 text-(--accent)" aria-hidden="true" />
              + Import Layer
              <input
                type="file"
                accept=".json"
                onChange={(e) => e.target.files?.[0] && handleAddImportedLayer(e.target.files[0])}
                className="hidden"
              />
            </label>

            {dbLorebooks.length > 0 && (
              <div className="relative" ref={savedMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsSavedMenuOpen((open) => !open)}
                  aria-expanded={isSavedMenuOpen}
                  className={secondaryButtonClass}
                >
                  <Database className="h-4 w-4 text-(--accent)" aria-hidden="true" />
                  + Saved Lorebook
                </button>
                {isSavedMenuOpen && (
                  <div className="absolute right-0 top-full z-20 mt-1 min-w-[220px] rounded-[10px] border border-(--line) bg-(--surface) p-1 shadow-lg">
                    {dbLorebooks.map((lb) => (
                      <button
                        key={lb.id}
                        type="button"
                        onClick={() => {
                          handleAddDbLayer(lb);
                          setIsSavedMenuOpen(false);
                        }}
                        className="flex min-h-11 w-full items-center rounded-[8px] px-3 text-left text-sm text-(--text) touch-fast hover:bg-(--bg)"
                      >
                        <span className="truncate">
                          {lb.name} ({lb.lorebook.entries.length} {lb.lorebook.entries.length === 1 ? 'entry' : 'entries'})
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button type="button" onClick={handleMergeStackToCard} className={`${primaryButtonClass} ml-auto`}>
              <Wand2 className="h-4 w-4" aria-hidden="true" />
              Merge Stack to Card
            </button>
          </div>

          {/* Layer rows */}
          <div className="border-t border-(--line)">
            {layers.map((layer, idx) => (
              <div
                key={layer.id}
                className={`flex min-h-14 w-full items-center gap-3 border-b border-(--line) px-4 py-2 text-left ${
                  layer.enabled ? '' : 'opacity-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={layer.enabled}
                  aria-label={`Enable layer ${layer.name}`}
                  onChange={(e) => {
                    const copy = [...layers];
                    copy[idx] = { ...layer, enabled: e.target.checked };
                    setLayers(copy);
                  }}
                  className="h-5 w-5 shrink-0"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="truncate text-[15px] font-semibold text-(--text)">{layer.name}</span>
                    {layer.isPrimaryCardBook ? (
                      <span className="text-xs font-medium text-(--accent)">Primary Card Book</span>
                    ) : (
                      <span className="text-xs font-medium capitalize text-(--muted)">
                        {layer.source || 'Secondary Layer'}
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-[13px] text-(--muted)">
                    {layer.lorebook?.entries?.length || 0} {(layer.lorebook?.entries?.length || 0) === 1 ? 'entry' : 'entries'} • Budget:{' '}
                    {layer.lorebook?.token_budget || 1000} tokens
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => handleMoveLayer(idx, 'up')}
                  disabled={idx === 0}
                  aria-label="Move layer up"
                  className={`${iconButtonClass} disabled:opacity-30`}
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveLayer(idx, 'down')}
                  disabled={idx === layers.length - 1}
                  aria-label="Move layer down"
                  className={`${iconButtonClass} disabled:opacity-30`}
                >
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </button>
                {!layer.isPrimaryCardBook && (
                  <button
                    type="button"
                    onClick={() => handleDeleteLayer(layer.id)}
                    aria-label="Delete layer"
                    className={`${iconButtonClass} hover:text-red-600 dark:hover:text-red-400`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Conflict stats */}
          <div className="grid grid-cols-2 gap-4 px-4 py-4 sm:grid-cols-4">
            <div>
              <span className="block text-2xl font-bold text-(--text)">{conflictAnalysis.totalEntriesCount}</span>
              <span className="block text-xs font-semibold uppercase tracking-wide text-(--muted)">
                Total Stack Entries
              </span>
            </div>
            <div>
              <span
                className={`block text-2xl font-bold ${
                  conflictAnalysis.collisions.length > 0
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-(--text)'
                }`}
              >
                {conflictAnalysis.collisions.length}
              </span>
              <span className="block text-xs font-semibold uppercase tracking-wide text-(--muted)">
                Key Collisions
              </span>
            </div>
            <div>
              <span
                className={`block text-2xl font-bold ${
                  conflictAnalysis.shadowedEntries.length > 0
                    ? 'text-red-700 dark:text-red-300'
                    : 'text-(--text)'
                }`}
              >
                {conflictAnalysis.shadowedEntries.length}
              </span>
              <span className="block text-xs font-semibold uppercase tracking-wide text-(--muted)">
                Shadowed / Dropped
              </span>
            </div>
            <div>
              <span className="block text-2xl font-bold text-(--text)">{conflictAnalysis.totalTokensCount}</span>
              <span className="block text-xs font-semibold uppercase tracking-wide text-(--muted)">
                Stack Tokens
              </span>
            </div>
          </div>

          {/* Sub-tab navigation */}
          <div className="flex gap-4 overflow-x-auto border-b border-(--line) px-4">
            <button
              type="button"
              onClick={() => setComposerSubTab('collisions')}
              aria-pressed={composerSubTab === 'collisions'}
              className={subTabClass(composerSubTab === 'collisions')}
            >
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              Keyword Collisions ({conflictAnalysis.collisions.length})
            </button>
            <button
              type="button"
              onClick={() => setComposerSubTab('shadowed')}
              aria-pressed={composerSubTab === 'shadowed'}
              className={subTabClass(composerSubTab === 'shadowed')}
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              Unreachable / Shadowed ({conflictAnalysis.shadowedEntries.length})
            </button>
            <button
              type="button"
              onClick={() => setComposerSubTab('simulation')}
              aria-pressed={composerSubTab === 'simulation'}
              className={subTabClass(composerSubTab === 'simulation')}
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              Live Stack Simulator
            </button>
          </div>

          <div className="px-4 py-4">
            {/* Sub-Tab 1: Collisions */}
            {composerSubTab === 'collisions' && (
              <div className="space-y-3">
                {conflictAnalysis.collisions.length === 0 ? (
                  <div className="space-y-1 py-8 text-center">
                    <CheckCircle2
                      className="mx-auto h-8 w-8 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                    <p className="text-sm font-semibold text-(--text)">No Keyword Collisions Detected!</p>
                    <p className="text-[13px] text-(--muted)">
                      All active lorebook layers listen on unique trigger key domains.
                    </p>
                  </div>
                ) : (
                  conflictAnalysis.collisions.map((col, idx) => (
                    <div
                      key={idx}
                      className="space-y-2 rounded-[10px] border border-amber-300 bg-(--surface) p-3 dark:border-amber-800"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                          Trigger Key Collision: "{col.key}"
                        </span>
                        <span className="text-[13px] text-(--muted)">
                          Matches {col.entries.length} {col.entries.length === 1 ? 'entry' : 'entries'} across stack
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {col.entries.map((entryMatch, eIdx) => (
                          <div
                            key={eIdx}
                            className={`rounded-[10px] border p-3 ${
                              eIdx === 0
                                ? 'border-emerald-300 dark:border-emerald-800'
                                : 'border-(--line) opacity-80'
                            }`}
                          >
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <span className="truncate text-sm font-semibold text-(--text)">
                                {entryMatch.layerName}
                              </span>
                              {eIdx === 0 ? (
                                <span className="shrink-0 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                  Takes Precedence
                                </span>
                              ) : (
                                <span className="shrink-0 text-xs text-(--muted)">Lower Weight</span>
                              )}
                            </div>
                            <p className="truncate text-[13px] text-(--muted)">
                              {(entryMatch.entry.content || '').slice(0, 80)}...
                            </p>
                            <div className="mt-1 text-xs text-(--muted)">
                              Weight: {entryMatch.weight} • Depth: {entryMatch.depth}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Sub-Tab 2: Shadowed & Unreachable */}
            {composerSubTab === 'shadowed' && (
              <div className="space-y-3">
                {conflictAnalysis.shadowedEntries.length === 0 ? (
                  <div className="space-y-1 py-8 text-center">
                    <CheckCircle2
                      className="mx-auto h-8 w-8 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                    <p className="text-sm font-semibold text-(--text)">Zero Shadowed Entries!</p>
                    <p className="text-[13px] text-(--muted)">
                      All entries across all active layers are reachable within token budget.
                    </p>
                  </div>
                ) : (
                  conflictAnalysis.shadowedEntries.map((sh, idx) => (
                    <div
                      key={idx}
                      className="space-y-1 rounded-[10px] border border-red-300 bg-(--surface) p-3 dark:border-red-800"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-red-700 dark:text-red-300">
                          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                          Unreachable Entry in '{sh.layerName}'
                        </span>
                        <span className="text-xs font-medium capitalize text-red-700 dark:text-red-300">
                          Reason: {sh.reason.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-(--text)">{sh.details}</p>
                      <div className="truncate rounded-[8px] bg-(--bg) p-2 font-mono text-xs text-(--muted)">
                        Keys: {(sh.entry.keys || []).join(', ') || 'None'} • Content: "
                        {(sh.entry.content || '').slice(0, 80)}"
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Sub-Tab 3: Live Simulator */}
            {composerSubTab === 'simulation' && (
              <div className="space-y-3">
                <div>
                  <label className={labelClass}>Sample Chat / Trigger Test Input</label>
                  <textarea
                    rows={3}
                    value={sampleTestText}
                    onChange={(e) => setSampleTestText(e.target.value)}
                    placeholder="Type or paste sample roleplay chat text..."
                    className={`${inputClass} resize-y py-2.5 font-mono`}
                  />
                </div>

                <div className="space-y-2 rounded-[10px] border border-(--line) bg-(--surface) p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-(--text)">
                      <Zap className="h-4 w-4 text-(--accent)" aria-hidden="true" />
                      Composite Layer Fire Results
                    </span>
                    <span className="text-[13px] text-(--muted)">
                      {conflictAnalysis.activeEntriesCount} / {conflictAnalysis.totalEntriesCount} active entries fire
                    </span>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-(--line)">
                    <div
                      className="h-full bg-(--clay) transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          (conflictAnalysis.firedTokensCount / (primaryLorebook.token_budget || 1000)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="text-right text-xs text-(--muted)">
                    {conflictAnalysis.firedTokensCount} / {primaryLorebook.token_budget || 1000} token budget
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
