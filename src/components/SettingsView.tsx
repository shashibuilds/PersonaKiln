import React, { useEffect } from 'react';
import { useCardStore } from '../store/useCardStore';
import { useTokenTracker } from '../store/useTokenTracker';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { SecuritySection } from './settings/SecuritySection';
import { ConnectionProfilesSection } from './settings/ConnectionProfilesSection';
import { CostTrackerSection } from './settings/CostTrackerSection';
import { PwaSection } from './settings/PwaSection';
import { BackupRestoreSection } from './settings/BackupRestoreSection';
import { Settings, Sun, Moon } from 'lucide-react';
import { getBuildLabel } from '../utils/appInfo';

export const SettingsView: React.FC = () => {
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();
  const {
    profiles,
    activeProfileUuid,
    loadProfilesFromDb,
    saveProfile,
    deleteProfile,
    setActiveProfileUuid,
    isPassphraseSet,
    setupPassphrase,
    clearPassphrase,
    isUnlocked,
    lockSession,
    isPasskeySupported,
    isPasskeyEnrolled,
    enrollPasskeyUnlock,
    removePasskeyUnlock,
    theme,
    setTheme,
    loadCardsFromDb,
  } = useCardStore();

  const { stats, loadStats, resetStats, getTotalEstimatedCost } = useTokenTracker();

  useEffect(() => {
    loadProfilesFromDb();
    loadStats();
  }, [loadProfilesFromDb, loadStats]);

  return (
    <div className="mx-auto w-full max-w-3xl bg-(--bg) pb-[calc(72px+env(safe-area-inset-bottom,0px))] text-(--text) md:pb-6">
      <div className="px-4 pt-5">
        <h2 className="flex items-center gap-2 text-xl font-semibold text-(--text)">
          <Settings className="h-5 w-5 text-(--accent)" />
          App Settings & Organized API Configurations
        </h2>
        <p className="mt-1 text-[13px] text-(--muted)">
          Configure BYOK model parameters, connection profiles, and local database backups
        </p>
      </div>

      <section aria-label="Appearance">
        <h3 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted)">
          Appearance
        </h3>
        <div className="flex min-h-14 items-center gap-3 border-b border-(--line) px-4 py-2">
          {theme === 'dark' ? (
            <Moon className="h-5 w-5 shrink-0 text-(--accent)" />
          ) : (
            <Sun className="h-5 w-5 shrink-0 text-(--accent)" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-(--text)">Theme</p>
            <p className="text-[13px] text-(--muted)">{theme === 'dark' ? 'Dark' : 'Light'}</p>
          </div>
          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="flex min-h-11 shrink-0 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-(--accent)" /> : <Moon className="h-4 w-4 text-(--accent)" />}
            <span>{theme === 'dark' ? 'Light Theme' : 'Dark Theme'}</span>
          </button>
        </div>
      </section>

      {/* Connection Profiles List & Add/Edit Form */}
      <ConnectionProfilesSection
        profiles={profiles}
        activeProfileUuid={activeProfileUuid}
        setActiveProfileUuid={setActiveProfileUuid}
        saveProfile={saveProfile}
        deleteProfile={deleteProfile}
        isPassphraseSet={isPassphraseSet}
      />

      {/* Master Passphrase & Encryption Security */}
      <SecuritySection
        isPassphraseSet={isPassphraseSet}
        isUnlocked={isUnlocked}
        lockSession={lockSession}
        clearPassphrase={clearPassphrase}
        setupPassphrase={setupPassphrase}
        isPasskeySupported={isPasskeySupported}
        isPasskeyEnrolled={isPasskeyEnrolled}
        enrollPasskeyUnlock={enrollPasskeyUnlock}
        removePasskeyUnlock={removePasskeyUnlock}
        profiles={profiles}
      />

      {/* Running Cost Estimate Tracker */}
      <CostTrackerSection
        profiles={profiles}
        stats={stats}
        resetStats={resetStats}
        getTotalEstimatedCost={getTotalEstimatedCost}
      />

      {/* Database Backup & Restore */}
      <BackupRestoreSection
        profiles={profiles}
        loadCardsFromDb={loadCardsFromDb}
        loadProfilesFromDb={loadProfilesFromDb}
      />

      {/* Progressive Web App (PWA) & Offline Access */}
      <PwaSection
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        promptInstall={promptInstall}
      />

      {/* Build info footer - include this in bug reports so we know which build you're on */}
      <p className="select-text px-4 pt-5 text-center text-xs text-(--muted)">
        {getBuildLabel()}
      </p>
    </div>
  );
};
