import React from 'react';
import {
  Download,
  Trash2,
  Sparkles,
  CheckSquare,
  GripVertical,
} from 'lucide-react';
import type { StoredCard } from '../../db';
import type { TabType } from '../../store/useCardStore';
import { getCardCoverUrl } from './galleryUtils';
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
  rectSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

export interface SortableCardProps {
  card: StoredCard;
  allCards: StoredCard[];
  isSelected: boolean;
  onSelect: (uuid: string) => void;
  onClick: (uuid: string) => void;
}

export const SortableCard: React.FC<SortableCardProps> = ({
  card,
  allCards,
  isSelected,
  onSelect,
  onClick,
}) => {
  const parentCard = card.variantOf ? allCards.find((c) => c.uuid === card.variantOf) : null;
  const variantCount = allCards.filter((c) => c.variantOf === card.uuid).length;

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

  const previewUri = getCardCoverUrl(card);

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
      className={`group relative rounded-2xl overflow-hidden transition-all flex flex-col bg-void-900 cursor-pointer ${
        isDragging
          ? 'opacity-30 scale-95 border-2 border-dashed border-maroon-400'
          : ''
      } ${
        isSelected && !isDragging
          ? 'ring-2 ring-maroon-400/60 ring-offset-2 ring-offset-void-950 shadow-lg shadow-maroon-400/20'
          : 'hover:shadow-xl hover:shadow-black/50'
      }`}
    >
      <div
        {...attributes}
        {...listeners}
        className="drag-handle absolute top-2 left-2 z-20 min-w-10 min-h-10 flex items-center justify-center rounded-full bg-black/60 text-white hover:text-white hover:bg-black/80 cursor-grab active:cursor-grabbing border border-knight-700/40 opacity-80 group-hover:opacity-100 transition-all shadow-md touch-none"
        title="Drag to reorder card"
      >
        <GripVertical className="w-4 h-4 text-white group-hover:text-maroon-300" />
      </div>

      <button
        onClick={(e) => {
          e.stopPropagation();
          onSelect(card.uuid);
        }}
        aria-label={isSelected ? `Deselect ${card.name}` : `Select ${card.name}`}
        className="select-btn absolute top-2 right-2 z-20 min-w-10 min-h-10 flex items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 touch-fast active:scale-90 border border-knight-700/40"
      >
        {isSelected ? (
          <CheckSquare className="w-4 h-4 text-maroon-400" />
        ) : (
          <div className="w-4 h-4 border-2 border-white/40 rounded-sm" />
        )}
      </button>

      <div className="relative aspect-[2/3] w-full bg-void-900 overflow-hidden">
        <CardAvatar
          src={previewUri}
          name={card.name}
          alt={card.name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          loading="lazy"
          fallbackClassName="text-4xl"
          fallbackIconClassName="w-12 h-12"
        />

        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent opacity-90 pointer-events-none" />

        <div className="absolute bottom-3 left-3 right-3 flex flex-col items-start gap-1.5 pointer-events-none">
          <h4 className="font-semibold text-[15px] truncate leading-tight text-white drop-shadow-md w-full">
            {card.name || 'Untitled'}
          </h4>
          <div className="flex flex-wrap gap-1">
            {card.variantOf ? (
              <span
                className="px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-medium border border-white/20 truncate max-w-[130px]"
                title={`Variant of ${parentCard?.name || 'parent'}${card.variantLabel ? ` (${card.variantLabel})` : ''}`}
              >
                Variant of {parentCard?.name || 'parent'}
              </span>
            ) : variantCount > 0 ? (
              <span className="px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-medium border border-white/20">
                {variantCount} {variantCount === 1 ? 'variant' : 'variants'}
              </span>
            ) : null}
            {card.tags && card.tags.length > 0 ? (
              card.tags.slice(0, 1).map((t) => (
                <span
                  key={t}
                  className="px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-medium border border-knight-700/40"
                >
                  {t}
                </span>
              ))
            ) : (
              <span className="px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-medium border border-knight-700/40">
                {card.cardData.spec_version === '3.0' ? 'CCv3' : 'CCv2'}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export interface GalleryCardsGridProps {
  isLoadingCards: boolean;
  filteredCards: StoredCard[];
  allCards: StoredCard[];
  selectedCardUuids: string[];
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
}

export const GalleryCardsGrid: React.FC<GalleryCardsGridProps> = ({
  isLoadingCards,
  filteredCards,
  allCards,
  selectedCardUuids,
  toggleSelectCardUuid,
  clearCardSelections,
  bulkDeleteCards,
  handleBulkExportSelectedZip,
  handleCardClick,
  sensors,
  activeId,
  handleDragStart,
  handleDragEnd,
  fileInputRef: _fileInputRef,
  createNewCard,
  setActiveTab,
  hasActiveFilters,
  onClearFilters,
}) => {
  return (
    <>
      {/* Bulk Operations Toolbar */}
      {selectedCardUuids.length > 0 && (
        <div className="sticky top-2 z-20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between p-3 bg-void-900/95 backdrop-blur-md border border-maroon-400/25 rounded-xl text-sm text-maroon-200 gap-3 min-w-0 shadow-lg shadow-black/10">
          <span className="font-semibold text-center sm:text-left">
            {selectedCardUuids.length} {selectedCardUuids.length === 1 ? 'card' : 'cards'} selected
          </span>
          <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:w-auto sm:items-center">
            <button
              onClick={() => handleBulkExportSelectedZip('png')}
              className="min-h-11 flex items-center justify-center gap-1.5 px-3 py-2 border border-transparent bg-maroon-500 hover:bg-maroon-600 text-white text-sm font-medium whitespace-nowrap rounded-lg touch-fast"
            >
              <Download className="w-4 h-4 shrink-0" />
              Export ZIP
            </button>
            <button
              onClick={bulkDeleteCards}
              className="min-h-11 flex items-center justify-center gap-1.5 px-3 py-2 bg-red-900/80 hover:bg-red-800 border border-red-800 text-white text-sm font-medium whitespace-nowrap rounded-lg touch-fast"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              Delete
            </button>
            <button
              onClick={clearCardSelections}
              className="col-span-2 sm:col-span-1 min-h-11 px-3 py-2 border border-knight-700/60 rounded-lg text-sm text-knight-300 hover:text-mist-100 font-medium touch-fast"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Cards Grid */}
      {isLoadingCards ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 lg:gap-5 pb-24 md:pb-0">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="aspect-[2/3] bg-void-900/60 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : filteredCards.length === 0 ? (
        /* Empty State */
        <div className="p-8 text-center bg-void-900/80 border border-mist-100/5 rounded-2xl max-w-lg mx-auto space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-maroon-400/10 text-maroon-400 flex items-center justify-center mx-auto shadow-inner shadow-maroon-400/10">
            <Sparkles className="w-6 h-6" />
          </div>

          <div>
            <h3 className="font-display text-lg font-semibold text-mist-100">
              {hasActiveFilters || allCards.length > 0 ? 'No matching characters' : 'No Character Cards Yet'}
            </h3>
            <p className="text-sm text-knight-400 mt-2 leading-relaxed max-w-sm mx-auto">
              {hasActiveFilters || allCards.length > 0
                ? 'Nothing matches these filters yet. Try a different search or reset the filters to see your full collection.'
                : <>Import existing <span className="text-maroon-400 font-mono">PNG / JSON / CHARX</span> cards, or create a character to start building your library.</>}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 pt-3">
            {hasActiveFilters || allCards.length > 0 ? (
              <button onClick={onClearFilters} className="px-4 py-2.5 bg-void-800 hover:bg-void-700 text-mist-100 text-sm font-medium rounded-xl border border-knight-700/70 touch-fast transition-colors">
                Clear filters
              </button>
            ) : (
              <button
                onClick={async () => {
                  await createNewCard('New Character');
                  setActiveTab('editor');
                }}
                className="px-4 py-2.5 bg-maroon-500 hover:bg-maroon-600 text-white text-sm font-medium rounded-xl touch-fast transition-colors"
              >
                Create character
              </button>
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
          <SortableContext items={filteredCards.map((c) => c.uuid)} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 lg:gap-5 pb-24 md:pb-0">
              {filteredCards.map((card) => (
                <SortableCard
                  key={card.uuid}
                  card={card}
                  allCards={allCards}
                  isSelected={selectedCardUuids.includes(card.uuid)}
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
