import React, { useRef, useState, useEffect } from 'react';
import { useCardStore } from '../store/useCardStore';
import { useToastStore } from '../store/useToastStore';
import { importCardData, exportCardData } from '../io';
import { prepareCoverForPng } from '../utils/coverToPng';
import type { StoredCard } from '../db';
// jszip is lazy-loaded on import/export paths only, keeping it out of the initial bundle.
const loadJSZip = async () => (await import('jszip')).default;
import { findDuplicateCard, type DuplicateMatchKind } from '../utils/contentHash';
import { uniqueZipFileName } from '../utils/zipFileNames';
import { useModalA11y } from '../hooks/useModalA11y';
import { useCardCoverUrl } from '../hooks/useCardCoverUrl';

import {
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';

import { GalleryToolbar } from './gallery/GalleryToolbar';
import { GalleryImportStatus } from './gallery/GalleryImportStatus';
import { GalleryFilterBar } from './gallery/GalleryFilterBar';
import { GalleryCardsGrid } from './gallery/GalleryCardsGrid';
import { PasteImportModal } from './gallery/PasteImportModal';
import { AddFromLinkModal } from './gallery/AddFromLinkModal';
import type { LinkPreview } from './gallery/linkPreview';
import { Sheet, SheetRow } from './Sheet';
import { CardAvatar } from './CardAvatar';
import { Plus, FileUp, ClipboardPaste, Sparkles, Hammer, Download, GraduationCap, Archive, FileCode } from 'lucide-react';
import type { CharacterCardV3 } from '../schemas/cardSchema';
import {
  hiddenImportNote,
  isMatureCard,
  isMatureCardData,
  type DuplicateChoice,
} from './gallery/galleryUtils';


export const GalleryView: React.FC = () => {
  const {
    cards,
    isLoadingCards,
    loadCardsFromDb,
    searchQuery,
    setSearchQuery,
    selectedTag,
    setSelectedTag,
    selectedCardUuids,
    toggleSelectCardUuid,
    clearCardSelections,
    bulkDeleteCards,
    reorderCards,
    selectCardForEditing,
    createNewCard,
    setActiveTab,
    importCardRecord,
    activeCardUuid,
    setIsOnboardingOpen,
    showMatureContent,
  } = useCardStore();

  const [selectMode, setSelectMode] = useState(false);
  const [isAddSheetOpen, setIsAddSheetOpen] = useState(false);
  const [isExportSheetOpen, setIsExportSheetOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [isImportDropdownOpen, setIsImportDropdownOpen] = useState(false);
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);

  const importDropdownRef = useModalA11y(isImportDropdownOpen, () => setIsImportDropdownOpen(false)) as React.RefObject<HTMLDivElement>;
  const exportDropdownRef = useModalA11y(isExportDropdownOpen, () => setIsExportDropdownOpen(false)) as React.RefObject<HTMLDivElement>;

  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importWarning, setImportWarning] = useState<string | null>(null);
  const [importSuccessMessage, setImportSuccessMessage] = useState<string | null>(null);
  const [importedCount, setImportedCount] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);

  // Import duplicate-detection modal state
  const [duplicatePrompt, setDuplicatePrompt] = useState<{
    fileName: string;
    existingName: string;
    kind: DuplicateMatchKind;
  } | null>(null);
  const duplicateResolverRef = useRef<((choice: DuplicateChoice) => void) | null>(null);
  const applyDuplicateChoiceToAllRef = useRef<DuplicateChoice | null>(null);

  const askDuplicateChoice = (
    fileName: string,
    existingName: string,
    kind: DuplicateMatchKind
  ): Promise<DuplicateChoice> => {
    if (applyDuplicateChoiceToAllRef.current) {
      return Promise.resolve(applyDuplicateChoiceToAllRef.current);
    }
    return new Promise((resolve) => {
      duplicateResolverRef.current = resolve;
      setDuplicatePrompt({ fileName, existingName, kind });
    });
  };

  const handleDuplicateChoice = (choice: DuplicateChoice, applyToAll: boolean) => {
    if (applyToAll) applyDuplicateChoiceToAllRef.current = choice;
    setDuplicatePrompt(null);
    duplicateResolverRef.current?.(choice);
    duplicateResolverRef.current = null;
  };

  const duplicateModalRef = useModalA11y(!!duplicatePrompt, () => {
    handleDuplicateChoice('cancel', false);
  }) as React.RefObject<HTMLDivElement>;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const [activeId, setActiveId] = useState<string | null>(null);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);

    if (over && active.id !== over.id) {
      const currentList = [...cards];
      const oldIndex = currentList.findIndex((c) => c.uuid === active.id);
      const newIndex = currentList.findIndex((c) => c.uuid === over.id);

      if (oldIndex !== -1 && newIndex !== -1) {
        const [movedCard] = currentList.splice(oldIndex, 1);
        currentList.splice(newIndex, 0, movedCard);
        reorderCards(currentList);
      }
    }
  };

  useEffect(() => {
    loadCardsFromDb();
  }, [loadCardsFromDb]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (importDropdownRef.current && !importDropdownRef.current.contains(e.target as Node)) {
        setIsImportDropdownOpen(false);
      }
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(e.target as Node)) {
        setIsExportDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [importDropdownRef, exportDropdownRef]);

  // Saves a previewed link card. Duplicate handling matches the file
  // and paste import paths: prompt, then overwrite / keep both / skip.
  const handleSaveFromLink = async (preview: LinkPreview): Promise<boolean> => {
    setImportError(null);
    setImportWarning(null);
    setImportSuccessMessage(null);
    applyDuplicateChoiceToAllRef.current = null;

    const match = findDuplicateCard(cards, preview.card);
    let overwriteUuid: string | undefined;
    if (match) {
      const choice = await askDuplicateChoice(preview.fileLabel, match.existing.name, match.kind);
      if (choice === 'cancel') return false;
      if (choice === 'overwrite') overwriteUuid = match.existing.uuid;
    }

    await importCardRecord(preview.card, preview.embeddedAssets, overwriteUuid);
    setImportedCount(1);
    setImportSuccessMessage(
      `Successfully imported "${preview.card.data.name || 'Card'}" from ${preview.sourceLabel}!` +
        hiddenImportNote(preview.isMature && !showMatureContent ? 1 : 0)
    );
    return true;
  };

  const handleCreateFromPaste = async (
    card: CharacterCardV3,
    embeddedAssets?: Record<string, Uint8Array>
  ): Promise<boolean> => {
    setImportError(null);
    setImportWarning(null);
    setImportSuccessMessage(null);
    applyDuplicateChoiceToAllRef.current = null;

    const match = findDuplicateCard(cards, card);
    let overwriteUuid: string | undefined;
    if (match) {
      const choice = await askDuplicateChoice('Pasted text', match.existing.name, match.kind);
      if (choice === 'cancel') return false;
      if (choice === 'overwrite') overwriteUuid = match.existing.uuid;
    }

    await importCardRecord(card, embeddedAssets, overwriteUuid);
    setImportedCount(1);
    setImportSuccessMessage(
      `Successfully imported "${card.data.name}" from pasted text!` +
        hiddenImportNote(isMatureCardData(card) && !showMatureContent ? 1 : 0)
    );
    setIsPasteModalOpen(false);
    return true;
  };

  // Mature-tagged cards stay out of the Library (and its tag list)
  // until "Show mature content" is turned on in Settings.
  const hiddenMatureCount = showMatureContent
    ? 0
    : cards.filter((card) => isMatureCard(card)).length;
  const visibleCards = showMatureContent
    ? cards
    : cards.filter((card) => !isMatureCard(card));

  // Unique tags across visible cards
  const allTags = Array.from(new Set(visibleCards.flatMap((c) => c.tags || [])));

  // Filter cards by search query and tag
  const filteredCards = visibleCards.filter((card) => {
    const matchesSearch =
      !searchQuery ||
      card.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      card.creator.toLowerCase().includes(searchQuery.toLowerCase()) ||
      card.tags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesTag = !selectedTag || card.tags.includes(selectedTag);

    return matchesSearch && matchesTag;
  });

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsImporting(true);
    setImportError(null);
    setImportWarning(null);
    setImportSuccessMessage(null);

    try {
      const collectedWarnings: string[] = [];
      let importedCount = 0;
      let skippedCount = 0;
      let hiddenCount = 0;

      const warnLorebookFile = (fileName: string) => {
        collectedWarnings.push(`${fileName}: This file is a lorebook, not a character card. Open a card and import it in the Lorebook tab.`);
      };

      // Track cards already present + cards added earlier in this same batch
      const sessionCards: StoredCard[] = [...cards];
      applyDuplicateChoiceToAllRef.current = null;

      const importOne = async (
        card: NonNullable<Awaited<ReturnType<typeof importCardData>>['card']>,
        embeddedAssets: Record<string, Uint8Array> | undefined,
        fileLabel: string
      ) => {
        const match = findDuplicateCard(sessionCards, card);

        let overwriteUuid: string | undefined;
        if (match) {
          const choice = await askDuplicateChoice(fileLabel, match.existing.name, match.kind);
          if (choice === 'cancel') {
            skippedCount++;
            return;
          }
          if (choice === 'overwrite') {
            overwriteUuid = match.existing.uuid;
          }
        }

        const uuid = await importCardRecord(card, embeddedAssets, overwriteUuid);
        importedCount++;
        if (isMatureCardData(card) && !showMatureContent) hiddenCount++;

        const sessionRecord: StoredCard = {
          uuid,
          name: card.data.name || 'Imported Card',
          creator: card.data.creator || '',
          tags: card.data.tags || [],
          cardData: card,
        };
        if (overwriteUuid) {
          const idx = sessionCards.findIndex((c) => c.uuid === overwriteUuid);
          if (idx !== -1) sessionCards[idx] = sessionRecord;
        } else {
          sessionCards.push(sessionRecord);
        }
      };

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        try {

          if (file.size > 50 * 1024 * 1024) {
            const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
            const errMsg = `File "${file.name}" exceeds the maximum allowed size of 50MB (${sizeMB}MB).`;
            collectedWarnings.push(errMsg);
            if (files.length === 1) {
              throw new Error(errMsg);
            }
            continue;
          }

          const fileNameLower = file.name.toLowerCase();
          const isZip =
            fileNameLower.endsWith('.zip') ||
            file.type === 'application/zip' ||
            file.type === 'application/x-zip-compressed';

          if (isZip) {
            const buffer = new Uint8Array(await file.arrayBuffer());
            let importedAsCharx = false;

            // 1. Try single CHARX card import first. Only the read is inside
            // the swallowing try; importing the card happens after it, so a
            // save failure is reported instead of falling through to bulk
            // extraction as if the file were not a single CHARX.
            let singleResult: Awaited<ReturnType<typeof importCardData>> | null = null;
            try {
              singleResult = await importCardData(buffer, file.name);
            } catch {
              // Not a single CHARX file, proceed to bulk zip extraction
            }
            if (singleResult?.card) {
              await importOne(singleResult.card, singleResult.embeddedAssets, file.name);
              importedAsCharx = true;
              if (singleResult.warnings && singleResult.warnings.length > 0) {
                collectedWarnings.push(...singleResult.warnings.map((w) => `${file.name}: ${w}`));
              }
            } else if (singleResult?.lorebook) {
              warnLorebookFile(file.name);
              importedAsCharx = true;
            }

            // 2. Extract bulk ZIP archive contents
            if (!importedAsCharx) {
              try {
                const zip = await (await loadJSZip()).loadAsync(buffer);
                const entries = Object.keys(zip.files);
                let cardsFoundInZip = 0;

                for (const relativePath of entries) {
                  const zipEntry = zip.files[relativePath];
                  if (zipEntry.dir || relativePath.startsWith('__MACOSX') || relativePath.includes('/.')) continue;

                  const lower = relativePath.toLowerCase();
                  if (lower.endsWith('.png') || lower.endsWith('.json') || lower.endsWith('.charx')) {
                    try {
                      const entryBytes = await zipEntry.async('uint8array');
                      const result = await importCardData(entryBytes, relativePath);
                      if (result.card) {
                        try {
                          await importOne(result.card, result.embeddedAssets, relativePath);
                        } catch (importErr) {
                          const message = importErr instanceof Error ? importErr.message : String(importErr);
                          collectedWarnings.push(`${relativePath}: not imported: ${message || 'Import failed.'}`);
                          continue;
                        }
                        cardsFoundInZip++;
                        if (result.warnings && result.warnings.length > 0) {
                          collectedWarnings.push(...result.warnings.map((w) => `${relativePath}: ${w}`));
                        }
                      } else if (result.lorebook) {
                        warnLorebookFile(relativePath);
                      }
                    } catch (err) {
                      console.warn(`Error reading card in zip entry ${relativePath}:`, err);
                    }
                  }
                }

                if (cardsFoundInZip === 0) {
                  collectedWarnings.push(`No valid character cards found inside ZIP archive "${file.name}".`);
                }
              } catch (zipErr) {
                const zipMsg = zipErr instanceof Error ? zipErr.message : String(zipErr);
                console.error(`Failed to unpack zip ${file.name}:`, zipErr);
                throw new Error(`Failed to extract ZIP archive "${file.name}": ${zipMsg}`);
              }
            }
          } else {
            // Standard single PNG / JSON / CHARX file
            const buffer = new Uint8Array(await file.arrayBuffer());
            const result = await importCardData(buffer, file.name);

            if (result.warnings && result.warnings.length > 0) {
              collectedWarnings.push(...result.warnings.map((w) => `${file.name}: ${w}`));
            }

            if (result.card) {
              await importOne(result.card, result.embeddedAssets, file.name);
            } else if (result.lorebook) {
              warnLorebookFile(file.name);
            }
          }
        } catch (err) {
          if (files.length === 1) throw err;
          const message = err instanceof Error ? err.message : String(err);
          collectedWarnings.push(`${file.name}: not imported: ${message || 'Import failed.'}`);
        }
      }

      setImportedCount(importedCount);
      if (importedCount > 0) {
        setImportSuccessMessage(
          `Successfully imported ${importedCount} character card${importedCount > 1 ? 's' : ''}!` +
            (skippedCount > 0 ? ` (${skippedCount} skipped as duplicate)` : '') +
            hiddenImportNote(hiddenCount)
        );
      } else if (skippedCount > 0) {
        setImportSuccessMessage(`No new cards imported — ${skippedCount} duplicate${skippedCount > 1 ? 's' : ''} skipped.`);
      }

      if (collectedWarnings.length > 0) {
        setImportWarning(collectedWarnings.join(' \n'));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Import error:', err);
      setImportError(message || 'Failed to import card file(s).');
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (zipInputRef.current) zipInputRef.current.value = '';
      if (folderInputRef.current) folderInputRef.current.value = '';
    }
  };

  const handleBulkExportAllZip = async (format: 'png' | 'json' | 'charx' = 'png') => {
    if (cards.length === 0) return;
    const zip = new (await loadJSZip())();
    let omittedCoverCount = 0;
    const usedNames = new Set<string>();
    let writtenCount = 0;

    for (const cardRecord of cards) {
      let basePng: Uint8Array | undefined;
      if (format === 'png') {
        const cover = await prepareCoverForPng(cardRecord.cardData, cardRecord.embeddedAssets);
        basePng = cover.basePng;
        if (cover.note) omittedCoverCount++;
      }
      const bytes = await exportCardData(cardRecord.cardData, format, {
        ...(basePng ? { basePng } : {}),
        embeddedAssets: cardRecord.embeddedAssets,
        backfillV2: true,
      });
      const ext = format === 'charx' ? 'charx' : format === 'json' ? 'json' : 'png';
      const filename = uniqueZipFileName(cardRecord.name, ext, usedNames);
      zip.file(filename, bytes);
      writtenCount++;
    }

    const zipContent = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipContent);
    const a = document.createElement('a');
    a.href = url;
    a.download = `personakiln_cards_all_${Date.now()}.zip`;
    a.click();
    URL.revokeObjectURL(url);

    useToastStore.getState().showToast({
      title: 'Export Successful',
      message: `Exported all ${writtenCount} card${writtenCount > 1 ? 's' : ''} to ZIP archive (${format.toUpperCase()}).`,
      type: 'success',
    });
    if (omittedCoverCount > 0) {
      useToastStore.getState().showToast({
        title: 'Some covers were omitted',
        message: `${omittedCoverCount} ${omittedCoverCount === 1 ? 'card was' : 'cards were'} exported without a picture (cover could not be converted).`,
        type: 'warning',
      });
    }
  };

  const handleBulkExportSelectedZip = async (format: 'png' | 'json' | 'charx' = 'png') => {
    const targetUuids = selectedCardUuids.length > 0 ? selectedCardUuids : cards.map((c) => c.uuid);
    if (targetUuids.length === 0) return;
    const zip = new (await loadJSZip())();
    let omittedCoverCount = 0;
    const usedNames = new Set<string>();
    let writtenCount = 0;

    for (const uuid of targetUuids) {
      const cardRecord = cards.find((c) => c.uuid === uuid);
      if (cardRecord) {
        let basePng: Uint8Array | undefined;
        if (format === 'png') {
          const cover = await prepareCoverForPng(cardRecord.cardData, cardRecord.embeddedAssets);
          basePng = cover.basePng;
          if (cover.note) omittedCoverCount++;
        }
        const bytes = await exportCardData(cardRecord.cardData, format, {
          ...(basePng ? { basePng } : {}),
          embeddedAssets: cardRecord.embeddedAssets,
          backfillV2: true,
      });
        const ext = format === 'charx' ? 'charx' : format === 'json' ? 'json' : 'png';
        const filename = uniqueZipFileName(cardRecord.name, ext, usedNames);
        zip.file(filename, bytes);
        writtenCount++;
      }
    }

    const zipContent = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipContent);
    const a = document.createElement('a');
    a.href = url;
    a.download = `personakiln_cards_export_${Date.now()}.zip`;
    a.click();
    URL.revokeObjectURL(url);

    useToastStore.getState().showToast({
      title: 'Export Successful',
      message: `Exported ${writtenCount} selected card${writtenCount > 1 ? 's' : ''} to ZIP archive (${format.toUpperCase()}).`,
      type: 'success',
    });
    if (omittedCoverCount > 0) {
      useToastStore.getState().showToast({
        title: 'Some covers were omitted',
        message: `${omittedCoverCount} ${omittedCoverCount === 1 ? 'card was' : 'cards were'} exported without a picture (cover could not be converted).`,
        type: 'warning',
      });
    }
  };

  const handleExportAllJsonBundle = () => {
    if (cards.length === 0) return;
    const allData = cards.map((c) => c.cardData);
    const jsonStr = JSON.stringify(allData, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `personakiln_cards_bundle_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);

    useToastStore.getState().showToast({
      title: 'Export Successful',
      message: `Exported ${cards.length} card${cards.length > 1 ? 's' : ''} as JSON bundle.`,
      type: 'success',
    });
  };

  const handleCardClick = async (uuid: string) => {
    await selectCardForEditing(uuid);
    setActiveTab('editor');
  };

  const summaryCard =
    filteredCards.find((c) => c.uuid === activeCardUuid) ?? filteredCards[0] ?? null;
  const summaryCoverUrl = useCardCoverUrl(summaryCard);

  const openCard = async (uuid: string) => {
    if (selectMode) {
      toggleSelectCardUuid(uuid);
      return;
    }
    await handleCardClick(uuid);
  };

  return (
    <div className="subview-container grid min-h-0 flex-1 md:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]">
      {/* List column */}
      <div className="flex min-h-0 min-w-0 flex-col md:border-r md:border-(--line)">
        <div className="flex min-h-[52px] shrink-0 items-center gap-1 px-4">
          <h2 className="flex-1 truncate text-xl font-semibold text-(--text)">Library</h2>
          <button
            type="button"
            onClick={() => setIsOnboardingOpen(true)}
            aria-label="Guide"
            title="Onboarding Guide"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-[10px] text-(--muted) touch-fast md:hidden"
          >
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setIsExportSheetOpen(true)}
            aria-label="Export"
            title="Export"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-[10px] text-(--muted) touch-fast md:hidden"
          >
            <Download className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setSelectMode((mode) => !mode)}
            aria-pressed={selectMode}
            className={`min-h-11 rounded-[10px] px-3 text-sm touch-fast ${
              selectMode ? 'font-semibold text-(--accent)' : 'text-(--muted)'
            }`}
          >
            {selectMode ? 'Done' : 'Select'}
          </button>
        </div>

        <div className="shrink-0 space-y-2 px-4 pb-2">
          {/* Search & Action Bar */}
          <GalleryToolbar
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            isImporting={isImporting}
            cardsCount={cards.length}
            selectedCount={selectedCardUuids.length}
            fileInputRef={fileInputRef}
            zipInputRef={zipInputRef}
            folderInputRef={folderInputRef}
            isImportDropdownOpen={isImportDropdownOpen}
            setIsImportDropdownOpen={setIsImportDropdownOpen}
            importDropdownRef={importDropdownRef}
            isExportDropdownOpen={isExportDropdownOpen}
            setIsExportDropdownOpen={setIsExportDropdownOpen}
            exportDropdownRef={exportDropdownRef}
            onOpenLinkModal={() => setIsLinkModalOpen(true)}
            onOpenPasteModal={() => setIsPasteModalOpen(true)}
            onBulkExportAllZip={handleBulkExportAllZip}
            onBulkExportSelectedZip={handleBulkExportSelectedZip}
            onExportAllJsonBundle={handleExportAllJsonBundle}
            onFileUpload={handleFileUpload}
            onCreateCard={async () => {
              await createNewCard('New Character');
              setActiveTab('editor');
            }}
          />

          {/* Tag Filter Bar */}
          <GalleryFilterBar
            allTags={allTags}
            selectedTag={selectedTag}
            setSelectedTag={setSelectedTag}
          />
        </div>

        {isLinkModalOpen && (
          <AddFromLinkModal
            isOpen={isLinkModalOpen}
            onClose={() => setIsLinkModalOpen(false)}
            showMatureContent={showMatureContent}
            onSave={handleSaveFromLink}
          />
        )}

        {isPasteModalOpen && (
          <PasteImportModal
            isOpen={isPasteModalOpen}
            onClose={() => setIsPasteModalOpen(false)}
            onCreateCard={handleCreateFromPaste}
          />
        )}

        {/* Import Status & Modals */}
        <div className="shrink-0 space-y-2 px-4 md:pb-3">
        <GalleryImportStatus
          dragOver={dragOver}
          setDragOver={setDragOver}
          onFileUpload={handleFileUpload}
          fileInputRef={fileInputRef}
          importSuccessMessage={importSuccessMessage}
          setImportSuccessMessage={setImportSuccessMessage}
          importError={importError}
          setImportError={setImportError}
          importWarning={importWarning}
          setImportWarning={setImportWarning}
          duplicatePrompt={duplicatePrompt}
          duplicateModalRef={duplicateModalRef}
          handleDuplicateChoice={handleDuplicateChoice}
          importedCount={importedCount}
        />
        </div>

        {/* Card rows */}
        <div className="min-h-0 flex-1 overflow-y-auto pb-[calc(144px+env(safe-area-inset-bottom,0px))] md:pb-24">
          <GalleryCardsGrid
            isLoadingCards={isLoadingCards}
            filteredCards={filteredCards}
            allCards={cards}
            selectedCardUuids={selectedCardUuids}
            selectMode={selectMode}
            toggleSelectCardUuid={toggleSelectCardUuid}
            clearCardSelections={clearCardSelections}
            bulkDeleteCards={bulkDeleteCards}
            handleBulkExportSelectedZip={handleBulkExportSelectedZip}
            handleCardClick={openCard}
            sensors={sensors}
            activeId={activeId}
            handleDragStart={handleDragStart}
            handleDragEnd={handleDragEnd}
            fileInputRef={fileInputRef}
            createNewCard={createNewCard}
            setActiveTab={setActiveTab}
            hasActiveFilters={Boolean(searchQuery.trim() || selectedTag)}
            hiddenMatureCount={hiddenMatureCount}
            onOpenSettings={() => setActiveTab('settings')}
            onOpenAddSheet={() => setIsAddSheetOpen(true)}
            onClearFilters={() => {
              setSearchQuery('');
              setSelectedTag(null);
            }}
          />

        </div>
      </div>

      {/* Summary pane (tablet and up) */}
      <aside className="hidden min-h-0 overflow-y-auto p-6 md:block" aria-label="Card summary">
        {summaryCard ? (
          <div className="mx-auto max-w-xl space-y-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-(--clay) text-lg font-semibold text-white">
                <CardAvatar
                  src={summaryCoverUrl}
                  name={summaryCard.name}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                  fallbackClassName="text-lg"
                  fallbackIconClassName="w-7 h-7"
                />
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-xl font-semibold text-(--text)">
                  {summaryCard.name || 'Untitled'}
                </h3>
                <p className="truncate text-sm text-(--muted)">
                  {[
                    summaryCard.tags?.join(', '),
                    (() => {
                      const loreCount =
                        summaryCard.cardData?.data?.character_book?.entries?.length ?? 0;
                      return loreCount > 0
                        ? `${loreCount} lore ${loreCount === 1 ? 'entry' : 'entries'}`
                        : '';
                    })(),
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'No tags yet'}
                </p>
              </div>
            </div>
            {summaryCard.cardData?.data?.description ? (
              <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-(--text)">
                {summaryCard.cardData.data.description}
              </p>
            ) : (
              <p className="text-[15px] text-(--muted)">No description yet.</p>
            )}
            <button
              type="button"
              onClick={() => void handleCardClick(summaryCard.uuid)}
              className="flex min-h-11 items-center gap-2 rounded-[10px] bg-(--clay) px-4 text-[15px] font-semibold text-white touch-fast active:opacity-90"
            >
              <Hammer className="h-4 w-4" />
              Open in Forge
            </button>
          </div>
        ) : (
          <p className="text-[15px] text-(--muted)">
            {cards.length > 0
              ? 'No cards match the current filters.'
              : 'Cards you add will appear here. Import a card or create a character to get started.'}
          </p>
        )}
      </aside>

      {cards.length > 0 && !selectMode && (
        <button
          type="button"
          onClick={() => setIsAddSheetOpen(true)}
          className="fixed right-4 bottom-[calc(76px+env(safe-area-inset-bottom,0px))] z-30 flex min-h-11 items-center gap-2 rounded-full bg-(--clay) px-4 text-[15px] font-semibold text-white shadow-lg touch-fast active:opacity-90 md:bottom-6"
        >
          <Plus className="h-5 w-5" />
          Add card
        </button>
      )}
      <Sheet open={isAddSheetOpen} onClose={() => setIsAddSheetOpen(false)} label="Add card">
        <SheetRow
          icon={<Plus className="h-5 w-5 shrink-0 text-(--accent)" />}
          onClick={async () => {
            setIsAddSheetOpen(false);
            await createNewCard('New Character');
            setActiveTab('editor');
          }}
        >
          New card
        </SheetRow>
        <SheetRow
          icon={<FileUp className="h-5 w-5 shrink-0 text-(--accent)" />}
          onClick={() => {
            setIsAddSheetOpen(false);
            fileInputRef.current?.click();
          }}
        >
          Import file
        </SheetRow>
        <SheetRow
          icon={<ClipboardPaste className="h-5 w-5 shrink-0 text-(--accent)" />}
          onClick={() => {
            setIsAddSheetOpen(false);
            setIsPasteModalOpen(true);
          }}
        >
          Paste text
        </SheetRow>
        <SheetRow
          icon={<Sparkles className="h-5 w-5 shrink-0 text-(--accent)" />}
          onClick={() => {
            setIsAddSheetOpen(false);
            setIsLinkModalOpen(true);
          }}
        >
          Add from link (Chub or direct card link)
        </SheetRow>
      </Sheet>

      <Sheet open={isExportSheetOpen} onClose={() => setIsExportSheetOpen(false)} label="Export">
        <SheetRow
          icon={<Archive className="h-5 w-5 shrink-0 text-(--accent)" />}
          onClick={() => {
            setIsExportSheetOpen(false);
            void handleBulkExportAllZip('png');
          }}
        >
          Export All PNG ZIP
        </SheetRow>
        {selectedCardUuids.length > 0 && (
          <SheetRow
            icon={<Archive className="h-5 w-5 shrink-0 text-(--accent)" />}
            onClick={() => {
              setIsExportSheetOpen(false);
              void handleBulkExportSelectedZip('png');
            }}
          >
            Export Selected ({selectedCardUuids.length}) ZIP
          </SheetRow>
        )}
        <SheetRow
          icon={<Archive className="h-5 w-5 shrink-0 text-(--accent)" />}
          onClick={() => {
            setIsExportSheetOpen(false);
            void handleBulkExportAllZip('charx');
          }}
        >
          Export All CHARX ZIP
        </SheetRow>
        <SheetRow
          icon={<FileCode className="h-5 w-5 shrink-0 text-(--accent)" />}
          onClick={() => {
            setIsExportSheetOpen(false);
            handleExportAllJsonBundle();
          }}
        >
          Export All JSON Bundle
        </SheetRow>
      </Sheet>
    </div>
  );
};
