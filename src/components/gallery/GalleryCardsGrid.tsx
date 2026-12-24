import React from 'react';
import {
  Download,
  Trash2,
  Sparkles,
  CheckSquare,
  GripVertical,
  ChevronRight,
} from 'lucide-react';
import type { StoredCard } from '../../db';
import type { TabType } from '../../store/useCardStore';
import { useCardCoverUrl } from '../../hooks/useCardCoverUrl';
import { CardAvatar } from '../CardAvatar';
import {
  DndContext,
  closestCenter,
  type SensorDescriptor,
  type SensorOptions,
  DragOverlay,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

export interface SortableCardProps {
  card: StoredCard;
  allCards: StoredCard[];
  isSelected: boolean;
  selectMode: boolean;
  onSelect: (uuid: string) => void;
  onClick: (uuid: string) => void;
}

function cardMeta(card: StoredCard, allCards: StoredCard[]): string {
  const parts: string[] = [];
  if (card.variantOf) {
    const parent = allCards.find((c) => c.uuid === card.variantOf);
    parts.push(`Variant of ${parent?.name || 'parent'}${card.variantLabel ? ` (${card.variantLabel})` : ''}`);
  } else {
    const variantCount = allCards.filter((c) => c.variantOf === card.uuid).length;
    if (variantCount > 0) parts.push(`${variantCount} ${variantCount === 1 ? 'variant' : 'variants'}`);
  }
  if (card.tags && card.tags.length > 0) {
    parts.push(card.tags.join(', '));
  }
  const loreCount = card.cardData?.data?.character_book?.entries?.length ?? 0;
  if (loreCount > 0) {
    parts.push(`${loreCount} lore ${loreCount === 1 ? 'entry' : 'entries'}`);
  }
  if (parts.length === 0) {
    parts.push(card.cardData.spec_version === '3.0' ? 'CCv3' : 'CCv2');
  }
  return parts.join(' · ');
}

export const SortableCard: React.FC<SortableCardProps> = ({
  card,
  allCards,
  isSelected,
  selectMode,
  onSelect,
  onClick,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card.uuid });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : 'auto',
  };

  const previewUri = useCardCoverUrl(card);

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={(e) => {
        if (
          (e.target as HTMLElement).closest('.select-btn') ||
          (e.target as HTMLElement).closest('.drag-handle')
        )
          return;
        onClick(card.uuid);
      }}
      className={`group relative flex min-h-14 cursor-pointer items-center gap-3 border-b border-(--line) px-4 py-2 text-left ${
        isDragging ? 'bg-(--surface) opacity-60' : ''
      } ${isSelected && !isDragging ? 'bg-(--surface)' : ''}`}
    >
      {!selectMode && (
      <div
        {...attributes}
        {...listeners}
        className="drag-handle -ml-2 flex min-h-11 min-w-8 shrink-0 cursor-grab items-center justify-center text-(--muted) touch-none active:cursor-grabbing"
        title="Drag to reorder card"
      >
        <GripVertical className="h-4 w-4" />
      </div>
      )}

      {selectMode && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onSelect(card.uuid);
          }}
          aria-label={isSelected ? `Deselect ${card.name}` : `Select ${card.name}`}
          className="select-btn flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--accent) touch-fast"
        >
          {isSelected ? (
            <CheckSquare className="h-5 w-5" />
          ) : (
            <span className="h-5 w-5 rounded border-2 border-(--line)" />
          )}
        </button>
      )}

      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-(--clay) text-xs font-semibold text-white">
        <CardAvatar
          src={previewUri}
          name={card.name}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
          loading="lazy"
          fallbackClassName="text-[11px]"
          fallbackIconClassName="w-4 h-4"
        />
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold leading-tight text-(--text)">
          {card.name || 'Untitled'}
        </p>
        <p className="truncate text-[13px] leading-tight text-(--muted)">{cardMeta(card, allCards)}</p>
      </div>

      {!selectMode && (
        <ChevronRight className="h-5 w-5 shrink-0 text-(--muted)" aria-hidden="true" />
      )}
    </div>
  );
};

export interface GalleryCardsGridProps {
  isLoadingCards: boolean;
  filteredCards: StoredCard[];
  allCards: StoredCard[];
  selectedCardUuids: string[];
  selectMode: boolean;
  toggleSelectCardUuid: (uuid: string) => void;
  clearCardSelections: () => void;
  bulkDeleteCards: () => void;
  handleBulkExportSelectedZip: (format?: 'png' | 'json' | 'charx') => void;
  handleCardClick: (uuid: string) => void;
  sensors: SensorDescriptor<SensorOptions>[];
  activeId: string | null;
  handleDragStart: (event: DragStartEvent) => void;
  handleDragEnd: (event: DragEndEvent) => void;
  fileInputRef?: React.RefObject<HTMLInputElement | null>;
  createNewCard: (name?: string) => Promise<string>;
  setActiveTab: (tab: TabType) => void;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  // Cards kept out of the list by the mature-content setting.
  hiddenMatureCount?: number;
  onOpenSettings?: () => void;
  onOpenAddSheet?: () => void;
}

export const GalleryCardsGrid: React.FC<GalleryCardsGridProps> = ({
  isLoadingCards,
  filteredCards,
  allCards,
  selectedCardUuids,
  selectMode,
  toggleSelectCardUuid,
  clearCardSelections: _clearCardSelections,
  bulkDeleteCards,
  handleBulkExportSelectedZip,
  handleCardClick,
  sensors,
  activeId,
  handleDragStart,
  handleDragEnd,
  fileInputRef,
  createNewCard,
  setActiveTab,
  hasActiveFilters,
  onClearFilters,
  hiddenMatureCount = 0,
  onOpenSettings,
  onOpenAddSheet,
}) => {
  // Every card is hidden by the mature-content setting: say so instead
  // of claiming the library is empty or that filters matched nothing.
  const matureOnlyEmpty = !hasActiveFilters && hiddenMatureCount > 0 && filteredCards.length === 0;
  const allFilteredSelected =
    filteredCards.length > 0 &&
    filteredCards.every((card) => selectedCardUuids.includes(card.uuid));
  const toggleSelectAllFiltered = () => {
    for (const card of filteredCards) {
      if (selectedCardUuids.includes(card.uuid) === allFilteredSelected) {
        toggleSelectCardUuid(card.uuid);
      }
    }
  };
  return (
    <>
      {selectMode && filteredCards.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
          <span className="min-w-0 truncate text-[13px] text-(--muted)">
            {selectedCardUuids.length} selected · {filteredCards.length} shown
          </span>
          <button
            type="button"
            onClick={toggleSelectAllFiltered}
            aria-pressed={allFilteredSelected}
            className="min-h-11 shrink-0 rounded-[10px] px-3 text-sm font-semibold text-(--accent) touch-fast"
          >
            {allFilteredSelected ? 'Deselect all' : 'Select all'}
          </button>
        </div>
      )}
      {/* Bulk Operations Toolbar */}
      {selectedCardUuids.length > 0 && (
        <div className="sticky top-2 z-20 mx-3 flex flex-col items-stretch justify-between gap-3 rounded-xl border border-(--line) bg-(--surface) p-3 text-sm text-(--text) shadow-lg">
          <span className="text-center font-semibold">
            {selectedCardUuids.length} {selectedCardUuids.length === 1 ? 'card' : 'cards'} selected
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleBulkExportSelectedZip('png')}
              className="flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-(--clay) px-3 py-2 text-sm font-semibold text-white touch-fast"
            >
              <Download className="h-4 w-4 shrink-0" />
              Export ZIP
            </button>
            <button
              onClick={bulkDeleteCards}
              className="flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-red-700 px-3 py-2 text-sm font-semibold text-white touch-fast"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              Delete
            </button>
          </div>
        </div>
      )}

      {/* Card rows */}
      {isLoadingCards ? (
        <div aria-hidden="true">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="flex min-h-14 items-center gap-3 border-b border-(--line) px-4 py-2">
              <div className="h-9 w-9 shrink-0 animate-pulse rounded-lg bg-(--surface)" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-1/2 animate-pulse rounded bg-(--surface)" />
                <div className="h-3 w-2/3 animate-pulse rounded bg-(--surface)" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredCards.length === 0 ? (
        /* Empty State */
        <div className="mx-4 my-6 space-y-4 rounded-2xl border border-(--line) bg-(--surface) p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-(--bg) text-(--accent)">
            <Sparkles className="h-6 w-6" />
          </div>

          <div>
            <h3 className="text-lg font-semibold text-(--text)">
              {matureOnlyEmpty
                ? 'Mature content is hidden'
                : hasActiveFilters || allCards.length > 0
                  ? 'No matching characters'
                  : 'No Character Cards Yet'}
            </h3>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-(--muted)">
              {matureOnlyEmpty
                ? `${hiddenMatureCount} ${hiddenMatureCount === 1 ? 'card' : 'cards'} in your library ${hiddenMatureCount === 1 ? 'is' : 'are'} hidden because "Show mature content" is off. Turn it on in Settings to see ${hiddenMatureCount === 1 ? 'it' : 'them'}.`
                : hasActiveFilters || allCards.length > 0
                  ? 'Nothing matches these filters yet. Try a different search or reset the filters to see your full collection.'
                  : <>Import existing <span className="font-mono text-(--accent)">PNG / JSON / CHARX</span> cards, or create a character to start building your library.</>}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {matureOnlyEmpty && onOpenSettings ? (
              <button onClick={onOpenSettings} className="min-h-11 rounded-[10px] bg-(--clay) px-4 py-2.5 text-sm font-semibold text-white touch-fast">
                Open Settings
              </button>
            ) : hasActiveFilters || allCards.length > 0 ? (
              <button onClick={onClearFilters} className="min-h-11 rounded-[10px] border border-(--line) bg-(--bg) px-4 py-2.5 text-sm font-medium text-(--text) touch-fast">
                Clear filters
              </button>
            ) : (
              <div className="grid w-full grid-cols-2 gap-2">
                <button
                  onClick={() => (onOpenAddSheet ? onOpenAddSheet() : fileInputRef?.current?.click())}
                  className="min-h-11 rounded-[10px] border border-(--line) bg-(--bg) px-4 py-2.5 text-sm font-semibold text-(--text) touch-fast"
                >
                  Import card
                </button>
                <button
                  onClick={async () => {
                    await createNewCard('New Character');
                    setActiveTab('editor');
                  }}
                  className="min-h-11 rounded-[10px] bg-(--clay) px-4 py-2.5 text-sm font-semibold text-white touch-fast"
                >
                  Create character
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={filteredCards.map((c) => c.uuid)} strategy={verticalListSortingStrategy}>
            <div>
              {filteredCards.map((card) => (
                <SortableCard
                  key={card.uuid}
                  card={card}
                  allCards={allCards}
                  isSelected={selectedCardUuids.includes(card.uuid)}
                  selectMode={selectMode}
                  onSelect={toggleSelectCardUuid}
                  onClick={handleCardClick}
                />
              ))}
            </div>
          </SortableContext>
          <DragOverlay>
            {activeId ? (
              <SortableCard
                card={allCards.find((c) => c.uuid === activeId)!}
                allCards={allCards}
                isSelected={selectedCardUuids.includes(activeId)}
                selectMode={selectMode}
                onSelect={() => {}}
                onClick={() => {}}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      )}
    </>
  );
};
