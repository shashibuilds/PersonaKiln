import React, { useMemo } from 'react';
import { Sparkles, X } from 'lucide-react';
import { ReportShell } from '../ReportShell';
import { classifyImportMessages, importReportText } from '../../utils/importReport';
import type { DuplicateMatchKind } from '../../utils/contentHash';
import type { DuplicateChoice } from './galleryUtils';

export interface GalleryImportStatusProps {
  dragOver: boolean;
  setDragOver: (drag: boolean) => void;
  onFileUpload: (files: FileList | null) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  importSuccessMessage: string | null;
  setImportSuccessMessage: (msg: string | null) => void;
  importError: string | null;
  setImportError: (err: string | null) => void;
  importWarning: string | null;
  setImportWarning: (warn: string | null) => void;
  duplicatePrompt: {
    fileName: string;
    existingName: string;
    kind: DuplicateMatchKind;
  } | null;
  duplicateModalRef: React.RefObject<HTMLDivElement | null>;
  handleDuplicateChoice: (choice: DuplicateChoice, applyToAll: boolean) => void;
  importedCount?: number | null;
}

export const GalleryImportStatus: React.FC<GalleryImportStatusProps> = ({
  dragOver,
  setDragOver,
  onFileUpload,
  fileInputRef,
  importSuccessMessage,
  setImportSuccessMessage,
  importError,
  setImportError,
  importWarning,
  setImportWarning,
  duplicatePrompt,
  duplicateModalRef,
  handleDuplicateChoice,
  importedCount = null,
}) => {
  const { details, warnings } = useMemo(() => {
    if (!importWarning) return { details: [] as string[], warnings: [] as string[] };
    const lines = importWarning.split('\n').map((line) => line.trim()).filter(Boolean);
    return classifyImportMessages(lines);
  }, [importWarning]);

  const importSummary = useMemo(() => {
    const parts: string[] = [
      importedCount !== null ? `Imported ${importedCount} ${importedCount === 1 ? 'card' : 'cards'}` : 'Import complete',
    ];
    if (details.length > 0) parts.push(`${details.length} V3 defaults applied`);
    if (warnings.length > 0) {
      parts.push(`${warnings.length} ${warnings.length === 1 ? 'warning' : 'warnings'}`);
    }
    if (importSuccessMessage && /hidden/i.test(importSuccessMessage)) {
      parts.push('hidden in Library (mature content off)');
    }
    return parts.join(' · ');
  }, [importedCount, details.length, warnings.length, importSuccessMessage]);

  return (
    <>
      {/* Drag & Drop Import Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          onFileUpload(e.dataTransfer.files);
        }}
        className={`hidden border border-dashed p-4 text-center transition-colors cursor-pointer touch-fast md:block md:rounded-xl ${
          dragOver
            ? 'border-maroon-400 bg-maroon-400/10 text-maroon-400'
            : 'border-knight-700/40 bg-void-900 text-knight-500 hover:border-knight-700'
        }`}
        onClick={() => fileInputRef.current?.click()}
      >
        <p className="text-xs font-medium">
          Drag & drop character cards or archives here (<span className="text-knight-400">.png</span>,{' '}
          <span className="text-knight-400">.json</span>, <span className="text-knight-400">.charx</span>,{' '}
          <span className="text-knight-400">.zip</span>)
        </p>
      </div>

      {/* Import Success Message */}
      {importSuccessMessage && !importWarning && (
        <div className="p-3 bg-emerald-950/50 border border-emerald-800/60 rounded-xl text-emerald-300 text-xs flex justify-between items-center shadow-sm">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{importSuccessMessage}</span>
          </div>
          <button
            onClick={() => setImportSuccessMessage(null)}
            aria-label="Dismiss success message"
            className="text-emerald-400 font-bold ml-2 touch-fast hover:text-white min-w-10 min-h-10 flex items-center justify-center p-2 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Import Error Message */}
      {importError && (
        <div className="p-3 bg-red-950/50 border border-red-900/60 rounded-xl text-red-300 text-xs flex justify-between items-center">
          <span className="min-w-0 [overflow-wrap:anywhere]">{importError}</span>
          <button
            onClick={() => setImportError(null)}
            aria-label="Dismiss error message"
            className="text-red-500 font-bold ml-2 touch-fast hover:text-red-400 min-w-10 min-h-10 flex items-center justify-center p-2 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Import report: routine V3 defaults are details, only real
          problems are called warnings. */}
      {importWarning && (
        <div className="flex min-w-0 items-start gap-2">
          <ReportShell
            title="Import results"
            className="min-w-0 flex-1"
            summary={
              <>
                {importSummary}
                {details.length > 0 && <> · Show {details.length} details</>}
                {details.length === 0 && warnings.length > 0 && (
                  <> · Show {warnings.length} {warnings.length === 1 ? 'warning' : 'warnings'}</>
                )}
              </>
            }
            copyText={importReportText(importSummary, details, warnings)}
          >
            <div className="space-y-4 text-sm">
              {warnings.length > 0 && (
                <section aria-label="Import warnings">
                  <h4 className="mb-1 font-semibold">
                    Warnings ({warnings.length})
                  </h4>
                  <ul className="list-disc space-y-1 pl-5">
                    {warnings.map((warning, idx) => (
                      <li key={idx} className="[overflow-wrap:anywhere]">{warning}</li>
                    ))}
                  </ul>
                </section>
              )}
              {details.length > 0 && (
                <section aria-label="V3 defaults applied">
                  <h4 className="mb-1 font-semibold">
                    V3 defaults applied ({details.length})
                  </h4>
                  <ul className="list-disc space-y-1 pl-5">
                    {details.map((detail, idx) => (
                      <li key={idx} className="[overflow-wrap:anywhere]">{detail}</li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </ReportShell>
          <button
            type="button"
            onClick={() => {
              setImportWarning(null);
              setImportSuccessMessage(null);
            }}
            aria-label="Dismiss import results"
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-(--muted) touch-fast"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Import Duplicate Detection Modal */}
      {duplicatePrompt && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn">
          <div
            ref={duplicateModalRef}
            role="dialog"
            aria-modal="true"
            aria-label="Duplicate Card Warning"
            className="bg-void-900 border border-knight-700/60 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden"
          >
            <div className="p-4 border-b border-knight-700/40 bg-void-950">
              <h3 className="text-sm font-bold text-mist-100">Possible Duplicate Card</h3>
              <p className="text-[11px] text-knight-400 mt-1">
                <span className="text-mist-200 font-mono">{duplicatePrompt.fileName}</span> matches an existing
                card, <span className="text-mist-200">"{duplicatePrompt.existingName}"</span>, by name and creator.{' '}
                {duplicatePrompt.kind === 'identical'
                  ? 'The content appears identical.'
                  : 'The content has diverged from your saved copy.'}
              </p>
            </div>

            <div className="p-4 flex flex-col gap-2">
              <button
                onClick={() => handleDuplicateChoice('overwrite', false)}
                className="w-full text-left px-4 py-2.5 bg-maroon-500/10 hover:bg-maroon-500/20 border border-maroon-700/50 rounded-xl text-xs font-semibold text-maroon-300"
              >
                Overwrite — replace the existing card with this import
              </button>
              <button
                onClick={() => handleDuplicateChoice('duplicate', false)}
                className="w-full text-left px-4 py-2.5 bg-void-800 hover:bg-knight-700 border border-knight-700/50 rounded-xl text-xs font-semibold text-mist-100"
              >
                Keep Both — import as a new, separate card
              </button>
              <button
                onClick={() => handleDuplicateChoice('cancel', false)}
                className="w-full text-left px-4 py-2.5 bg-void-800 hover:bg-knight-700 border border-knight-700/50 rounded-xl text-xs font-semibold text-knight-300"
              >
                Skip — don't import this file
              </button>
            </div>

            <div className="p-4 border-t border-knight-700/40 flex items-center justify-between">
              <button
                onClick={() => handleDuplicateChoice('cancel', true)}
                className="text-[11px] text-knight-500 hover:text-knight-300 underline"
              >
                Skip all remaining duplicates
              </button>
            </div>
          </div>
        </div>
      )}

    </>
  );
};
