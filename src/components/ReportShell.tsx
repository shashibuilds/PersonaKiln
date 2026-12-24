import React, { useEffect, useRef, useState } from 'react';
import { Copy, Expand, X } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';

export interface ReportShellProps {
  title: string;
  summary: React.ReactNode;
  copyText: string;
  children: React.ReactNode;
  className?: string;
}

/** Compact report row with Copy (clipboard + selectable fallback) and a
 * full-viewport Expand sheet on mobile, widening on larger screens. */
export const ReportShell: React.FC<ReportShellProps> = ({ title, summary, copyText, children, className = '' }) => {
  const [open, setOpen] = useState(false);
  // Single copy state machine shared by every ReportShell surface
  // (Pre-Flight, Lorebook Debug, View Sent Prompt, Import, Crucible):
  // idle -> copied (brief, then reset) or idle -> fallback (selectable text).
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'fallback'>('idle');
  const copied = copyState === 'copied';
  const fallback = copyState === 'fallback';
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (resetTimer.current) clearTimeout(resetTimer.current); }, []);
  const sheetRef = useModalA11y(open, () => setOpen(false));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(copyText);
      setCopyState('copied');
      if (resetTimer.current) clearTimeout(resetTimer.current);
      resetTimer.current = setTimeout(() => setCopyState('idle'), 1600);
    } catch {
      setCopyState('fallback');
    }
  };
  const buttons = (
    <>
      <button type="button" aria-label={`Copy ${title}`} onClick={() => void copy()} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-(--line) px-3 text-sm touch-fast">
        <Copy size={15} /> {copied ? 'Copied' : 'Copy'}
      </button>
      <button type="button" aria-label={`Expand ${title}`} onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-(--line) px-3 text-sm touch-fast">
        <Expand size={15} /> Expand
      </button>
    </>
  );
  return (
    <section aria-label={title} className={`min-w-0 rounded-xl border border-(--line) bg-(--surface) p-3 ${className}`}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 basis-40">
          <h3 className="truncate text-sm font-semibold">{title}</h3>
          <div className="line-clamp-2 text-sm text-(--muted) [overflow-wrap:anywhere]">{summary}</div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">{buttons}</div>
      </div>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? `${title} copied` : fallback ? `${title} copy text shown below` : ''}
      </span>
      {fallback && (
        <textarea readOnly aria-label={`${title} copy text`} value={copyText} rows={5}
          onFocus={(e) => e.currentTarget.select()}
          className="mt-2 w-full rounded-lg border border-(--line) bg-(--bg) p-2 text-xs" />
      )}
      {open && (
        <div className="fixed inset-0 z-[70] flex items-stretch justify-center md:items-center md:p-6">
          <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="absolute inset-0 h-full w-full cursor-default bg-black/50" />
          <div ref={sheetRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
            className="relative flex h-dvh w-full max-w-none flex-col bg-(--surface) text-(--text) shadow-2xl md:h-auto md:max-h-[90dvh] md:max-w-3xl md:rounded-2xl">
            <header className="sticky top-0 z-10 flex shrink-0 items-center gap-2 border-b border-(--line) bg-(--surface) px-4 py-2 pt-[env(safe-area-inset-top,0px)]">
              <h3 className="min-w-0 flex-1 truncate font-semibold">{title}</h3>
              <button type="button" aria-label={`Copy ${title}`} onClick={() => void copy()} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-(--line) px-3 text-sm"><Copy size={15} /> {copied ? 'Copied' : 'Copy'}</button>
              <button type="button" aria-label={`Close ${title}`} onClick={() => setOpen(false)} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-(--line)"><X size={17} /></button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 pb-[env(safe-area-inset-bottom,0px)] [overflow-wrap:anywhere]">
              {fallback && <textarea readOnly aria-label={`${title} copy text`} value={copyText} rows={6} onFocus={(e) => e.currentTarget.select()} className="mb-3 w-full rounded-lg border border-(--line) bg-(--bg) p-2 text-xs" />}
              {children}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
