import React, { useEffect, useRef, useState } from 'react';
import { Ellipsis, Zap } from 'lucide-react';

export interface ContextMenuItem {
  label: string;
  onSelect: () => void;
}

interface ContextMoreMenuProps {
  showPreFlight: boolean;
  onPreFlightAudit: () => void;
  onHelp: () => void;
  /** Extra card actions shown above the audit/help entries. */
  items?: ContextMenuItem[];
}

/**
 * Overflow menu for the Forge/Test header: bottom sheet on phone,
 * dropdown from tablet up. Escape and outside tap close it and
 * return focus to the trigger.
 */
export const ContextMoreMenu: React.FC<ContextMoreMenuProps> = ({
  showPreFlight,
  onPreFlightAudit,
  onHelp,
  items = [],
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isOpen]);

  const choose = (action: () => void) => {
    setIsOpen(false);
    action();
  };

  const rowClass =
    'flex min-h-14 w-full items-center gap-3 border-b border-(--line) px-4 py-2 text-left text-[15px] text-(--text) touch-fast last:border-b-0 active:bg-(--bg) sm:min-h-11 sm:rounded-lg sm:border-b-0 sm:px-3 sm:text-sm sm:hover:bg-(--bg)';

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-label="More actions"
        aria-expanded={isOpen}
        aria-controls="context-more-actions"
        onClick={() => setIsOpen((open) => !open)}
        className="flex min-h-11 min-w-11 items-center justify-center rounded-[10px] text-(--muted) touch-fast active:text-(--text)"
      >
        <Ellipsis className="h-5 w-5" aria-hidden="true" />
      </button>
      {isOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => {
              setIsOpen(false);
              triggerRef.current?.focus();
            }}
            className="fixed inset-0 z-40 bg-black/50 sm:hidden"
          />
          <div
            id="context-more-actions"
            role="group"
            aria-label="More actions"
            className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-(--line) bg-(--surface) pb-[env(safe-area-inset-bottom,0px)] shadow-2xl animate-fadeIn sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:w-64 sm:rounded-xl sm:border sm:p-1.5 sm:pb-1.5"
          >
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => choose(item.onSelect)}
                className={rowClass}
              >
                {item.label}
              </button>
            ))}
            {showPreFlight && (
              <button
                type="button"
                onClick={() => choose(onPreFlightAudit)}
                className={`${rowClass} justify-between`}
              >
                <span className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-(--accent)" aria-hidden="true" />
                  Pre-Flight Audit
                </span>
                <span className="rounded border border-emerald-800 bg-emerald-950 px-1 py-0.5 font-mono text-[9px] text-emerald-400">
                  Free
                </span>
              </button>
            )}
            <button type="button" onClick={() => choose(onHelp)} className={rowClass}>
              Help and documentation
            </button>
          </div>
        </>
      )}
    </div>
  );
};
