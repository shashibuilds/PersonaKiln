import React, { useState } from 'react';
import type { ConnectionProfile } from '../../db';
import { createFullBackupJson, createFullBackupZip, restoreFullBackup } from '../../io/backup';
import { useToastStore } from '../../store/useToastStore';
import { useCardStore } from '../../store/useCardStore';
import { useDialogStore } from '../../store/useDialogStore';
import { useModalA11y } from '../../hooks/useModalA11y';
import {
  Database,
  Download,
  Upload,
  X,
  AlertTriangle,
  Lock,
} from 'lucide-react';

export interface BackupRestoreSectionProps {
  profiles: ConnectionProfile[];
  loadCardsFromDb: () => Promise<void>;
  loadProfilesFromDb: () => Promise<void>;
}

const countLabel = (count: number, singular: string, plural: string) =>
  `${count} ${count === 1 ? singular : plural}`;

export function buildRestoreMessage(res: Awaited<ReturnType<typeof restoreFullBackup>>): string {
  let msg = `Database restored! Restored ${countLabel(res.cardsCount, 'card', 'cards')}, ${countLabel(res.lorebooksCount, 'lorebook', 'lorebooks')}, and ${countLabel(res.profilesCount, 'profile', 'profiles')}.`;
  const keptParts: string[] = [];
  if (res.cardsKept > 0) keptParts.push(countLabel(res.cardsKept, 'card', 'cards'));
  if (res.lorebooksKept > 0) keptParts.push(countLabel(res.lorebooksKept, 'lorebook', 'lorebooks'));
  if (res.settingsKept > 0) keptParts.push(countLabel(res.settingsKept, 'setting', 'settings'));
  if (keptParts.length > 0) {
    msg += `\nKept on this device (same or newer): ${keptParts.join(', ')}.`;
  }
  const skippedParts: string[] = [];
  if (res.cardsSkipped > 0) skippedParts.push(countLabel(res.cardsSkipped, 'card', 'cards'));
  if (res.lorebooksSkipped > 0) skippedParts.push(countLabel(res.lorebooksSkipped, 'lorebook', 'lorebooks'));
  if (skippedParts.length > 0) {
    msg += `\nSkipped: ${skippedParts.join(', ')} (no ID, or could not be saved).`;
  }
  if (res.errors && res.errors.length > 0) {
    msg += `\n\nNotes / Warnings:\n${res.errors.join('\n')}`;
  }
  return msg;
}

export const BackupRestoreSection: React.FC<BackupRestoreSectionProps> = ({
  profiles,
  loadCardsFromDb,
  loadProfilesFromDb,
}) => {
  const isPasskeyOnly = useCardStore((state) => state.isPasskeyOnly);
  const [exportModalState, setExportModalState] = useState<{
    isOpen: boolean;
    format: 'json' | 'zip';
    hasPlaintext: boolean;
    includeKeys: boolean;
  }>({ isOpen: false, format: 'json', hasPlaintext: false, includeKeys: true });

  const hasSavedKeys = profiles.some((p) => Boolean(p.apiKey));
  const closeExportModal = () => setExportModalState(prev => ({ ...prev, isOpen: false }));
  const exportModalRef = useModalA11y(exportModalState.isOpen, closeExportModal) as React.RefObject<HTMLDivElement>;

  const handleFullBackupExport = async (format: 'json' | 'zip' = 'json') => {
    const hasPlaintext = profiles.some(p => p.apiKey && !p.apiKey.startsWith('enc.v1.'));
    setExportModalState({ isOpen: true, format, hasPlaintext, includeKeys: !isPasskeyOnly });
  };

  const confirmExport = async () => {
    const { format, includeKeys } = exportModalState;
    setExportModalState(prev => ({ ...prev, isOpen: false }));

    try {
      if (format === 'json') {
        const jsonStr = await createFullBackupJson(includeKeys);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const fileName = `personakiln_full_backup_${Date.now()}.json`;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);

        useToastStore.getState().showToast({
          title: 'Export Successful',
          message: `Full database backup exported as JSON (${fileName}).${includeKeys ? '' : ' API keys were left out.'}`,
          type: 'success',
        });
      } else {
        const zipBytes = await createFullBackupZip(includeKeys);
        const blob = new Blob([zipBytes], { type: 'application/zip' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const fileName = `personakiln_full_backup_${Date.now()}.zip`;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);

        useToastStore.getState().showToast({
          title: 'Export Successful',
          message: `Full database backup exported as ZIP archive (${fileName}).${includeKeys ? '' : ' API keys were left out.'}`,
          type: 'success',
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await useDialogStore.getState().showAlert(`Export failed: ${message}`, 'Export Failed', 'danger');
    }
  };

  const handleFullBackupRestore = async (file: File) => {
    try {
      const isZip = file.name.endsWith('.zip');
      const input = isZip
        ? new Uint8Array(await file.arrayBuffer())
        : await file.text();
      const res = await useCardStore.getState().runDbCardWrite(() => restoreFullBackup(input, 'merge'));

      await loadCardsFromDb();
      await loadProfilesFromDb();
      const msg = buildRestoreMessage(res);
      await useDialogStore.getState().showAlert(msg, 'Restore Successful', 'info');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await useDialogStore.getState().showAlert(`Restore failed: ${message}`, 'Restore Failed', 'danger');
    }
  };

  return (
    <>
      <section>
        <h3 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted)">Backup and restore</h3>
        <div className="flex min-h-14 flex-wrap items-center gap-3 border-b border-(--line) px-4 py-2">
          <Database className="h-5 w-5 shrink-0 text-(--accent)" />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-(--text)">IndexedDB Storage & Full Backup</p>
            <p className="text-[13px] text-(--muted)">
              All character cards, lorebooks, and connection profile settings are stored locally in your browser's IndexedDB.
            </p>
            <p className="mt-1 text-[13px] font-medium text-(--accent)">
              Note: Backups can include your saved API keys. You can leave them out when you export.
            </p>
          </div>
        </div>

        <div className="flex min-h-14 flex-wrap items-center gap-2 border-b border-(--line) px-4 py-2">
          <button
            onClick={() => handleFullBackupExport('json')}
            className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-(--accent)" />
            Export Backup (JSON)
          </button>

          <button
            onClick={() => handleFullBackupExport('zip')}
            className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            Export Full Archive (ZIP)
          </button>

          <label className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50 cursor-pointer">
            <Upload className="w-4 h-4 text-(--accent)" />
            Restore Database (JSON / ZIP)
            <input
              type="file"
              accept=".json,.zip"
              onChange={(e) => e.target.files?.[0] && handleFullBackupRestore(e.target.files[0])}
              className="hidden"
            />
          </label>
        </div>
      </section>

      {/* Export Confirmation Modal */}
      <div
        ref={exportModalRef}
        role="dialog"
        aria-modal="true"
        aria-label="Export Backup Warning"
        tabIndex={-1}
        className={`fixed inset-0 z-[100] flex items-end justify-center transition-opacity duration-300 md:items-center md:p-6 ${
          exportModalState.isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="absolute inset-0 bg-black/50" onClick={closeExportModal} />
        
        <div className={`relative max-h-[85dvh] w-full max-w-[440px] overflow-y-auto overscroll-contain rounded-t-2xl border border-(--line) bg-(--surface) p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] text-(--text) transition-transform duration-300 md:rounded-2xl md:p-6 ${exportModalState.isOpen ? 'translate-y-0' : 'translate-y-4'}`}>
          <button
            onClick={closeExportModal}
            aria-label="Close dialog"
            className="absolute right-2 top-2 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast hover:bg-(--surface) hover:text-(--text)"
          >
            <X className="w-5 h-5" />
          </button>
          
          <div className="flex items-center gap-3 mb-4">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center ${exportModalState.includeKeys && hasSavedKeys && exportModalState.hasPlaintext ? 'text-amber-700 dark:text-amber-300' : 'text-(--accent)'}`}>
              {exportModalState.includeKeys && hasSavedKeys
                ? exportModalState.hasPlaintext ? <AlertTriangle className="w-5 h-5" /> : <Lock className="w-5 h-5" />
                : <Database className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-(--text)">
                {!exportModalState.includeKeys
                  ? 'Export Backup (no API keys)'
                  : !hasSavedKeys
                    ? 'Export Backup'
                    : exportModalState.hasPlaintext ? 'Export Plaintext Keys' : 'Export Encrypted Backup'}
              </h2>
            </div>
          </div>
          
          <div className="space-y-4 text-[15px] leading-relaxed text-(--text)">
            <div className="space-y-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] font-medium text-(--text)">
                <input
                  type="checkbox"
                  checked={exportModalState.includeKeys}
                  onChange={(e) => setExportModalState(prev => ({ ...prev, includeKeys: e.target.checked }))}
                  className="w-4 h-4 accent-(--clay)"
                />
                <span>Include API keys in this backup</span>
              </label>
              {exportModalState.includeKeys && !hasSavedKeys ? (
                <p className="text-[13px] leading-relaxed text-(--muted)">
                  No API keys are saved in any connection profile, so this backup will not contain any keys.
                </p>
              ) : exportModalState.includeKeys && isPasskeyOnly ? (
                <p className="text-[13px] leading-relaxed text-amber-700 dark:text-amber-300">
                  Your keys are locked to a passkey. A device without the same passkey may not be able to open them. Leave keys out and enter them again on the new device, or keep this file only for this device.
                </p>
              ) : !exportModalState.includeKeys ? (
                <p className="text-[13px] leading-relaxed text-(--muted)">
                  API keys and key-protection settings are left out. After restoring, enter your keys again.
                </p>
              ) : null}
            </div>
            {exportModalState.includeKeys && hasSavedKeys && (
              exportModalState.hasPlaintext ? (
                <p>
                  This backup file will contain <strong className="text-amber-700 dark:text-amber-300">unencrypted API keys</strong> because some of your profiles are not encrypted. You should store and share this file with the same care as a password.
                </p>
              ) : (
                <p>
                  This backup contains your <strong className="text-(--accent)">encrypted API keys</strong> plus the salt and verifier needed to decrypt them offline. If your passphrase is weak, this file should still be treated as sensitive.
                </p>
              )
            )}
          </div>
          
          <div className="flex flex-wrap justify-end gap-2 pt-6">
            <button
              onClick={closeExportModal}
              className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={confirmExport}
              className="flex min-h-11 items-center gap-2 rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast disabled:opacity-50"
            >
              Export {exportModalState.format === 'json' ? 'JSON' : 'ZIP'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
