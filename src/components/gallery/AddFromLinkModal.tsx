import React, { useEffect, useRef, useState } from 'react';
import { Link2, Star, X } from 'lucide-react';
import { useModalA11y } from '../../hooks/useModalA11y';
import { fetchCardFromLink } from '../../io/linkImport';
import { buildLinkPreview, type LinkPreview } from './linkPreview';

export interface AddFromLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  showMatureContent: boolean;
  /** Resolves true when the card was saved, false when the save was skipped. */
  onSave: (preview: LinkPreview) => Promise<boolean>;
}

function ratingLabel(preview: LinkPreview): string {
  const parts: string[] = [];
  if (preview.starRating !== undefined) {
    const stars = Number.isInteger(preview.starRating)
      ? String(preview.starRating)
      : preview.starRating.toFixed(1);
    parts.push(
      preview.ratingCount !== undefined
        ? `${stars} (${preview.ratingCount} ${preview.ratingCount === 1 ? 'rating' : 'ratings'})`
        : stars
    );
  }
  if (!preview.isRated) parts.push('Unrated');
  else if (preview.isMature) parts.push('Mature-tagged');
  else parts.push('Not mature-tagged');
  return parts.join(' · ');
}

/**
 * "Add from link": paste a Chub link or a direct PNG/JSON card link,
 * preview the fetched card, and only save it on confirm. Bottom sheet
 * on phone, centred dialog above that. Nothing reaches the Library
 * before the user confirms.
 */
export const AddFromLinkModal: React.FC<AddFromLinkModalProps> = ({
  isOpen,
  onClose,
  showMatureContent,
  onSave,
}) => {
  const [input, setInput] = useState('');
  const [isFetching, setIsFetching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<LinkPreview | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const modalRef = useModalA11y(isOpen, onClose) as React.RefObject<HTMLDivElement | null>;

  // The caller unmounts this modal on close, so each open starts fresh.

  // Release the preview cover's object URL when it goes away.
  useEffect(() => {
    const coverUrl = preview?.coverUrl;
    return () => {
      if (coverUrl?.startsWith('blob:')) URL.revokeObjectURL(coverUrl);
    };
  }, [preview]);

  if (!isOpen) return null;

  const handleFetch = async () => {
    if (!input.trim() || isFetching) return;
    setIsFetching(true);
    setError(null);
    setPreview(null);
    try {
      const fetched = await fetchCardFromLink(input);
      const nextPreview = buildLinkPreview(fetched, showMatureContent);
      if (!nextPreview) {
        setError('That link is not a character card.');
        return;
      }
      setPreview(nextPreview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch that link.');
    } finally {
      setIsFetching(false);
    }
  };

  const handleSave = async () => {
    if (!preview || isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      const saved = await onSave(preview);
      if (saved) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the card.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/80 backdrop-blur-md sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="Add from link"
        className="max-h-[94dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-2xl border border-(--line) bg-(--surface) pb-[env(safe-area-inset-bottom,0px)] text-(--text) shadow-2xl animate-fadeIn sm:rounded-2xl sm:pb-0"
      >
        <div className="flex items-center justify-between gap-3 border-b border-(--line) px-4 py-3">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Link2 className="h-4 w-4 shrink-0 text-(--accent)" aria-hidden="true" />
            Add from link
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add from link"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-[10px] text-(--muted) touch-fast hover:text-(--text)"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          <p className="text-sm leading-relaxed text-(--muted)">
            Paste a Chub character link (or author/card), or a direct https link to a
            .png or .json card file. You will see a preview before anything is saved.
          </p>

          <div className="space-y-2">
            <label htmlFor="add-from-link-input" className="block text-sm font-semibold">
              Card link
            </label>
            <input
              id="add-from-link-input"
              ref={inputRef}
              type="text"
              inputMode="url"
              autoComplete="off"
              placeholder="https://chub.ai/characters/author/card"
              value={input}
              onChange={(event) => {
                setInput(event.target.value);
                setPreview(null);
                setError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void handleFetch();
              }}
              className="min-h-11 w-full rounded-[10px] border border-(--line) bg-(--bg) px-3 py-2 text-sm text-(--text) placeholder-(--muted) focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-[10px] border border-red-900/60 bg-red-950/50 p-3 text-sm text-red-300">
              {error}
            </p>
          )}

          {preview && (
            <section aria-label="Card preview" className="space-y-3 rounded-[10px] border border-(--line) bg-(--bg) p-3">
              <div className="flex items-start gap-3">
                <div className="flex h-24 w-20 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-(--surface)">
                  {preview.coverUrl ? (
                    <img
                      src={preview.coverUrl}
                      alt={`Cover of ${preview.name}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                      style={
                        preview.blurCover
                          ? { filter: 'blur(18px)', transform: 'scale(1.15)' }
                          : undefined
                      }
                    />
                  ) : (
                    <span className="px-1 text-center text-xs text-(--muted)">No cover</span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="truncate text-[15px] font-semibold">{preview.name}</h3>
                  {preview.creator && (
                    <p className="truncate text-[13px] text-(--muted)">by {preview.creator}</p>
                  )}
                  <p className="text-[13px] text-(--muted)">Source: {preview.sourceLabel}</p>
                  <p className="flex items-center gap-1 text-[13px] text-(--muted)">
                    {preview.starRating !== undefined && (
                      <Star className="h-3.5 w-3.5 shrink-0 text-(--accent)" aria-hidden="true" />
                    )}
                    {ratingLabel(preview)}
                  </p>
                </div>
              </div>

              {preview.blurNote && preview.coverUrl && (
                <p className="text-[13px] text-(--muted)">{preview.blurNote}</p>
              )}

              {preview.tags.length > 0 && (
                <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
                  {preview.tags.map((tag) => (
                    <li
                      key={tag}
                      className="rounded-full border border-(--line) bg-(--surface) px-2.5 py-1 text-xs text-(--text)"
                    >
                      {tag}
                    </li>
                  ))}
                </ul>
              )}

              {preview.warnings?.map((warning, index) => (
                <p key={index} className="text-[13px] text-amber-600 dark:text-amber-300">
                  {warning}
                </p>
              ))}
            </section>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="min-h-11 rounded-[10px] border border-(--line) px-4 py-2 text-sm font-semibold text-(--text) touch-fast disabled:opacity-50"
            >
              Cancel
            </button>
            {preview ? (
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={isSaving}
                className="min-h-11 rounded-[10px] bg-(--clay) px-4 py-2 text-sm font-semibold text-white touch-fast active:opacity-90 disabled:opacity-50"
              >
                {isSaving ? 'Saving…' : 'Add to Library'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleFetch()}
                disabled={isFetching || !input.trim()}
                className="min-h-11 rounded-[10px] bg-(--clay) px-4 py-2 text-sm font-semibold text-white touch-fast active:opacity-90 disabled:opacity-50"
              >
                {isFetching ? 'Fetching…' : 'Fetch preview'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
