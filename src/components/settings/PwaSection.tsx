import React, { useState } from 'react';
import { CheckCircle2, DownloadCloud, Eraser, Globe, RefreshCw, Smartphone } from 'lucide-react';
import { checkForAppUpdate, clearAppCache } from '../../utils/pwaMaintenance';
import type { UpdateCheckResult } from '../../utils/pwaMaintenance';

export interface PwaSectionProps {
  isInstallable: boolean;
  isInstalled: boolean;
  promptInstall: () => Promise<void>;
  reloadPage?: () => void;
}

const CHECK_TEXTS: Record<UpdateCheckResult, string> = {
  current: 'You are on the latest version.',
  found: 'A new version was found. Tap Reload in the Update Available message to install it.',
  failed: 'Could not check for updates. Check your connection and try again.',
  'no-worker':
    'No offline app copy is installed in this browser yet. Reload the page once, then try again.',
  unsupported:
    'This browser does not support offline app copies, so there is nothing to update.',
};

const CLEAR_CONFIRM_TEXT =
  'This removes the offline copy of the app stored in this browser, then reloads the page. Your cards, lorebooks, connection profiles and settings are not changed. You need an internet connection to start the app again; it downloads a fresh copy.';
const OFFLINE_TEXT =
  'You are offline. Clearing the cache now would stop the app from starting. Connect to the internet first.';

export const PwaSection: React.FC<PwaSectionProps> = ({
  isInstallable,
  isInstalled,
  promptInstall,
  reloadPage = () => window.location.reload(),
}) => {
  const [status, setStatus] = useState('');
  const [checking, setChecking] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const handleCheck = async () => {
    setChecking(true);
    const result = await checkForAppUpdate();
    setChecking(false);
    setStatus(CHECK_TEXTS[result]);
  };

  const handleClearFirstTap = () => {
    if (navigator.onLine === false) {
      setStatus(OFFLINE_TEXT);
      return;
    }
    setConfirmingClear(true);
  };

  const handleClearConfirm = async () => {
    setClearing(true);
    try {
      await clearAppCache();
      setConfirmingClear(false);
      setClearing(false);
      reloadPage();
    } catch (error) {
      setConfirmingClear(false);
      setClearing(false);
      setStatus(
        `Could not clear the app cache: ${error instanceof Error ? error.message : String(error)}.`,
      );
    }
  };
  return (
    <section className="min-w-0">
      <h3 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted)">App</h3>
      <div className="flex min-h-14 flex-wrap items-center gap-3 border-b border-(--line) px-4 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <img
            src="/forge-mark.svg"
            alt="PersonaKiln logo"
            className="h-5 w-5 shrink-0 rounded-md border border-(--line) object-cover"
            referrerPolicy="no-referrer"
          />
          <p className="text-[15px] font-semibold text-(--text)">Progressive Web App (PWA) & Offline Access</p>
        </div>
        {isInstalled ? (
          <span className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            App Installed
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-(--accent)">
            <DownloadCloud className="w-3.5 h-3.5 text-(--accent)" />
            Offline Ready
          </span>
        )}
      </div>

      <p className="border-b border-(--line) px-4 py-3 text-[15px] leading-relaxed text-(--text)">
        PersonaKiln can be installed directly onto your desktop, Android, or iOS device for full offline access, standalone window mode, and faster load times without requiring an app store download.
      </p>

      {isInstallable && (
        <div className="flex min-h-14 items-center border-b border-(--line) px-4 py-2">
          <button
            onClick={promptInstall}
            className="flex min-h-11 items-center gap-2 rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast disabled:opacity-50"
          >
            <DownloadCloud className="w-4 h-4" />
            Install PersonaKiln
          </button>
        </div>
      )}

      <div className="space-y-3 border-b border-(--line) px-4 py-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCheck}
            disabled={checking}
            className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50"
          >
            <RefreshCw className="w-4 h-4 text-(--accent)" />
            {checking ? 'Checking...' : 'Check for updates'}
          </button>
          <button
            type="button"
            onClick={handleClearFirstTap}
            className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50"
          >
            <Eraser className="w-4 h-4 text-(--accent)" />
            Clear app cache
          </button>
        </div>
        <p role="status" aria-live="polite" className="text-[13px] text-(--muted)">
          {status}
        </p>
        {confirmingClear && (
          <div className="space-y-3">
            <p className="text-[15px] leading-relaxed text-(--text)">{CLEAR_CONFIRM_TEXT}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleClearConfirm}
                disabled={clearing}
                className="flex min-h-11 items-center gap-2 rounded-[10px] bg-red-600 px-4 text-sm font-semibold text-white touch-fast active:opacity-90 disabled:opacity-50 dark:bg-red-500"
              >
                Clear and reload
              </button>
              <button
                type="button"
                onClick={() => setConfirmingClear(false)}
                disabled={clearing}
                className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      <div>
        <div className="flex min-h-14 flex-wrap items-center gap-3 border-b border-(--line) px-4 py-2">
          <h4 className="text-[15px] font-semibold text-(--text) flex w-full items-center gap-2">
            <Globe className="w-3.5 h-3.5 text-(--accent)" /> Chrome / Edge / Desktop
          </h4>
          <p className="w-full text-[13px] text-(--muted)">
            Click the install icon in your browser URL address bar{isInstalled ? '' : ' or click the button above'} to install as a native desktop application.
          </p>
        </div>

        <div className="flex min-h-14 flex-wrap items-center gap-3 border-b border-(--line) px-4 py-2">
          <h4 className="text-[15px] font-semibold text-(--text) flex w-full items-center gap-2">
            <Smartphone className="w-3.5 h-3.5 text-(--accent)" /> iOS / Safari / Mobile
          </h4>
          <p className="w-full text-[13px] text-(--muted)">
            Tap the <span className="font-semibold text-(--text)">Share</span> button in Safari, then scroll down and select <span className="font-semibold text-(--text)">"Add to Home Screen"</span>.
          </p>
        </div>
      </div>
    </section>
  );
};
