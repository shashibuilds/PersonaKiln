import React from 'react';
import { useModalA11y } from '../hooks/useModalA11y';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  label: string;
  children: React.ReactNode;
}

/**
 * Action sheet: bottom sheet on phone, centred dialog from tablet up.
 * Escape, backdrop tap and the system Back button all close it.
 */
export const Sheet: React.FC<SheetProps> = ({ open, onClose, label, children }) => {
  const sheetRef = useModalA11y(open, onClose);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-6">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-black/50"
      />
      <div
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="relative max-h-[85dvh] w-full max-w-[440px] overflow-y-auto overscroll-contain rounded-t-2xl border border-(--line) bg-(--surface) pb-[env(safe-area-inset-bottom,0px)] text-(--text) shadow-2xl animate-fadeIn md:rounded-2xl md:pb-0"
      >
        {children}
      </div>
    </div>
  );
};

export interface SheetRowProps {
  onClick: () => void;
  icon?: React.ReactNode;
  children: React.ReactNode;
  danger?: boolean;
}

export const SheetRow: React.FC<SheetRowProps> = ({ onClick, icon, children, danger }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex min-h-14 w-full items-center gap-3 border-b border-(--line) px-4 py-2 text-left text-[15px] last:border-b-0 touch-fast active:bg-(--bg) ${
      danger ? 'text-red-600 dark:text-red-400' : 'text-(--text)'
    }`}
  >
    {icon}
    <span className="min-w-0 flex-1">{children}</span>
  </button>
);
