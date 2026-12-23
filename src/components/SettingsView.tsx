import React, { useEffect, useState } from 'react';
import { useCardStore } from '../store/useCardStore';
import { useTokenTracker } from '../store/useTokenTracker';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { SecuritySection } from './settings/SecuritySection';
import { ConnectionProfilesSection } from './settings/ConnectionProfilesSection';
import { CostTrackerSection } from './settings/CostTrackerSection';
import { PwaSection } from './settings/PwaSection';
import { BackupRestoreSection } from './settings/BackupRestoreSection';
import {
  Settings,
  Sun,
  Moon,
  Palette,
  Plug,
  ShieldCheck,
  BarChart3,
  DatabaseBackup,
  Smartphone,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
} from 'lucide-react';
import { getBuildLabel } from '../utils/appInfo';
import { useDialogStore } from '../store/useDialogStore';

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
    showMatureContent,
    setShowMatureContent,
    loadCardsFromDb,
    settingsSection,
    setSettingsSection,
  } = useCardStore();

  const { stats, loadStats, resetStats, getTotalEstimatedCost } = useTokenTracker();

  useEffect(() => {
    loadProfilesFromDb();
    loadStats();
  }, [loadProfilesFromDb, loadStats]);

  // On phone Settings is a list of section rows; each row opens its own
  // screen with a history entry (see useHashRouting), so Back returns
  // to the list. From md up every section stays stacked on one page.
  const [isPhone, setIsPhone] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 767px)').matches
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (event: MediaQueryListEvent) => setIsPhone(event.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Turning mature content on needs an 18+ confirmation; turning it
  // off applies straight away.
  const handleToggleMatureContent = async () => {
    if (showMatureContent) {
      await setShowMatureContent(false);
      return;
    }
    const confirmed = await useDialogStore.getState().showConfirm(
      'Mature-tagged cards are hidden in the Library while this is off. Turn it on only if you are 18 or older.',
      'Show mature content?',
      { confirmText: 'I am 18 or older', cancelText: 'Cancel' }
    );
    if (confirmed) {
      await setShowMatureContent(true);
    }
  };

  const appearanceSection = (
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
      <div className="flex min-h-14 items-center gap-3 border-b border-(--line) px-4 py-2">
        {showMatureContent ? (
          <Eye className="h-5 w-5 shrink-0 text-(--accent)" />
        ) : (
          <EyeOff className="h-5 w-5 shrink-0 text-(--accent)" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-(--text)">Show mature content</p>
          <p className="text-[13px] text-(--muted)">
            {showMatureContent
              ? 'Mature-tagged cards are shown in the Library'
              : 'Mature-tagged cards are hidden in the Library'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={showMatureContent}
          aria-label="Show mature content"
          onClick={handleToggleMatureContent}
          className="flex min-h-11 min-w-14 shrink-0 items-center justify-center touch-fast"
        >
          <span
            className={`relative h-8 w-14 rounded-full transition-colors ${
              showMatureContent ? 'bg-(--clay)' : 'bg-(--line)'
            }`}
          >
            <span
              className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${
                showMatureContent ? 'left-7' : 'left-1'
              }`}
            />
          </span>
        </button>
      </div>
    </section>
  );

  const activeProfile = profiles.find((p) => p.uuid === activeProfileUuid);
  const sections: {
    key: string;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    content: React.ReactNode;
  }[] = [
    {
      key: 'appearance',
      title: 'Appearance',
      subtitle: `${theme === 'dark' ? 'Dark theme' : 'Light theme'} · Mature content ${showMatureContent ? 'shown' : 'hidden'}`,
      icon: <Palette className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />,
      content: appearanceSection,
    },
    {
      key: 'connections',
      title: 'Connections',
      subtitle: activeProfile
        ? `${profiles.length} profile${profiles.length === 1 ? '' : 's'} · ${activeProfile.name} active`
        : 'No connection profile yet',
      icon: <Plug className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />,
      content: (
        <ConnectionProfilesSection
          profiles={profiles}
          activeProfileUuid={activeProfileUuid}
          setActiveProfileUuid={setActiveProfileUuid}
          saveProfile={saveProfile}
          deleteProfile={deleteProfile}
          isPassphraseSet={isPassphraseSet}
        />
      ),
    },
    {
      key: 'security',
      title: 'Security',
      subtitle: isPassphraseSet ? 'Passphrase set · API key protection' : 'Passphrase & API key protection',
      icon: <ShieldCheck className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />,
      content: (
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
      ),
    },
    {
      key: 'usage',
      title: 'Usage',
      subtitle: 'Token usage & estimated cost',
      icon: <BarChart3 className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />,
      content: (
        <CostTrackerSection
          profiles={profiles}
          stats={stats}
          resetStats={resetStats}
          getTotalEstimatedCost={getTotalEstimatedCost}
        />
      ),
    },
    {
      key: 'backup',
      title: 'Backup and restore',
      subtitle: 'Export or restore local data',
      icon: <DatabaseBackup className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />,
      content: (
        <BackupRestoreSection
          profiles={profiles}
          loadCardsFromDb={loadCardsFromDb}
          loadProfilesFromDb={loadProfilesFromDb}
        />
      ),
    },
    {
      key: 'app',
      title: 'App',
      subtitle: isInstalled ? 'Installed · offline access' : 'Install & offline access',
      icon: <Smartphone className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />,
      content: (
        <PwaSection
          isInstallable={isInstallable}
          isInstalled={isInstalled}
          promptInstall={promptInstall}
        />
      ),
    },
  ];

  const header = (
    <div className="px-4 pt-5">
      <h2 className="flex items-center gap-2 text-xl font-semibold text-(--text)">
        <Settings className="h-5 w-5 text-(--accent)" />
        App Settings & Organized API Configurations
      </h2>
      <p className="mt-1 text-[13px] text-(--muted)">
        Configure BYOK model parameters, connection profiles, and local database backups
      </p>
    </div>
  );

  // Build info footer - include this in bug reports so we know which build you're on
  const buildFooter = (
    <p className="select-text px-4 pt-5 text-center text-xs text-(--muted)">
      PersonaKiln (formerly RoleplayForge) · {getBuildLabel()}
    </p>
  );

  const openSection = isPhone ? sections.find((s) => s.key === settingsSection) : undefined;

  const handleBackToList = () => {
    // Consume the history entry pushed when the section opened, so
    // browser Back and this button land in the same place.
    const state = window.history.state as { personakilnPane?: boolean } | null;
    if (state?.personakilnPane) window.history.back();
    else setSettingsSection(null);
  };

  return (
    <div className="mx-auto w-full max-w-3xl bg-(--bg) pb-[calc(72px+env(safe-area-inset-bottom,0px))] text-(--text) md:pb-6">
      {openSection ? (
        <>
          <div className="sticky top-0 z-10 flex min-h-[52px] items-center gap-1 border-b border-(--line) bg-(--bg) px-2 pt-[env(safe-area-inset-top,0px)]">
            <button
              type="button"
              onClick={handleBackToList}
              aria-label="Back to Settings"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-[10px] text-(--text) touch-fast active:opacity-80"
            >
              <ChevronLeft className="h-6 w-6" aria-hidden="true" />
            </button>
            <h2 className="text-lg font-semibold text-(--text)">{openSection.title}</h2>
          </div>
          {/* The section's own heading duplicates the screen title here. */}
          <div className="[&>section>h3]:hidden">{openSection.content}</div>
        </>
      ) : isPhone ? (
        <>
          {header}
          <nav aria-label="Settings sections" className="pt-3">
            {sections.map((section) => (
              <button
                key={section.key}
                type="button"
                onClick={() => setSettingsSection(section.key)}
                className="flex min-h-14 w-full items-center gap-3 border-b border-(--line) px-4 py-2 text-left touch-fast active:bg-(--surface)"
              >
                {section.icon}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-(--text)">
                    {section.title}
                  </span>
                  <span className="block truncate text-[13px] text-(--muted)">{section.subtitle}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-(--muted)" aria-hidden="true" />
              </button>
            ))}
          </nav>
          {buildFooter}
        </>
      ) : (
        <>
          {header}
          {sections.map((section) => (
            <React.Fragment key={section.key}>{section.content}</React.Fragment>
          ))}
          {buildFooter}
        </>
      )}
    </div>
  );
};
