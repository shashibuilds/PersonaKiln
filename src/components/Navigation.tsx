import React, { useState } from 'react';
import { useCardStore, type TabType } from '../store/useCardStore';
import { useTokenTracker } from '../store/useTokenTracker';
import {
  isWorkspaceSection,
  isLabSection,
} from '../constants/navigation';
import {
  LayoutGrid,
  Layers,
  GraduationCap,
  Settings,
  Plus,
  Moon,
  Sun,
  MessageSquare,
  FlaskConical,
  DownloadCloud,
  Coins,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { CardAvatar } from './CardAvatar';
import { getCardCoverUrl } from './gallery/galleryUtils';
import type { StoredCard } from '../db';

/**
 * Primary navigation, one element at every width:
 * phone = fixed bottom tab bar, tablet = 76px icon rail,
 * desktop = 200px labelled nav. All items keep 44px touch targets.
 */
export const Navigation: React.FC = () => {
  const { isInstallable, promptInstall } = usePWAInstall();
  const {
    activeTab,
    setActiveTab,
    theme,
    setTheme,
    createNewCard,
    activeCard,
    activeCardEmbeddedAssets,
    setChatPreviewOpen,
    setIsOnboardingOpen,
    profiles,
  } = useCardStore();
  const { getTotalEstimatedCost } = useTokenTracker();
  const totalEstimatedCost = getTotalEstimatedCost(profiles);
  const coverUrl = activeCard
    ? getCardCoverUrl({ cardData: activeCard, embeddedAssets: activeCardEmbeddedAssets } as StoredCard)
    : null;

  const [lastWorkspaceTab, setLastWorkspaceTab] = useState<TabType>('editor');
  const [lastLabTab, setLastLabTab] = useState<TabType>('crucible');
  const [prevTab, setPrevTab] = useState(activeTab);
  if (activeTab !== prevTab) {
    setPrevTab(activeTab);
    if (isWorkspaceSection(activeTab)) {
      setLastWorkspaceTab(activeTab);
    }
    if (isLabSection(activeTab)) {
      setLastLabTab(activeTab);
    }
  }

  const activeSection =
    activeTab === 'gallery'
      ? 'library'
      : activeTab === 'settings'
      ? 'settings'
      : isLabSection(activeTab)
      ? 'lab'
      : 'workspace';

  const primaryItems = [
    {
      id: 'library' as const,
      label: 'Library',
      icon: <LayoutGrid className="w-5 h-5" />,
      onClick: () => {
        setActiveTab('gallery');
      },
    },
    {
      id: 'workspace' as const,
      label: 'Forge',
      icon: <Layers className="w-5 h-5" />,
      onClick: () => setActiveTab(lastWorkspaceTab),
    },
    {
      id: 'lab' as const,
      label: 'Test',
      icon: <FlaskConical className="w-5 h-5" />,
      onClick: () => setActiveTab(lastLabTab),
    },
    {
      id: 'settings' as const,
      label: 'Settings',
      icon: <Settings className="w-5 h-5" />,
      onClick: () => {
        setActiveTab('settings');
      },
    },
  ];

  const handleCreate = async () => {
    await createNewCard('New Character');
    setActiveTab('editor');
  };

  const footerButtonClass =
    'flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[10px] px-1 py-2 text-xs text-(--muted) touch-fast xl:flex-row xl:justify-start xl:gap-3 xl:px-3 xl:text-sm';

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-(--line) bg-(--bg) pb-[env(safe-area-inset-bottom,0px)] md:static md:z-auto md:flex md:h-full md:w-[76px] md:shrink-0 md:flex-col md:border-r md:border-t-0 md:pb-0 xl:w-[200px]"
    >
      {/* Brand: mark on the rail, name and tagline on desktop. */}
      <div className="hidden items-center gap-2.5 px-3 pt-4 md:flex xl:px-4">
        <div className="h-9 w-9 shrink-0 overflow-hidden rounded-[9px] border border-(--line) bg-(--surface)">
          <img src="/forge-mark.svg" alt="PersonaKiln mark" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
        </div>
        <div className="hidden min-w-0 xl:block">
          <p className="truncate text-[15px] font-semibold leading-tight text-(--text)">PersonaKiln</p>
          <p className="truncate text-[11px] text-(--muted)">The AI roleplay workbench</p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleCreate}
        aria-label="New character"
        className="mx-3 mt-4 hidden min-h-11 items-center justify-center gap-2 rounded-[10px] bg-(--clay) px-3 text-[15px] font-semibold text-white touch-fast active:opacity-90 md:flex xl:mx-4"
      >
        <Plus className="h-5 w-5 shrink-0" />
        <span className="hidden xl:inline">New Character</span>
      </button>

      <div className="flex md:mt-4 md:flex-col md:gap-1 md:px-2 xl:px-3">
        {primaryItems.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1 text-xs touch-fast md:min-h-11 md:flex-none md:rounded-[10px] md:py-2 xl:flex-row xl:justify-start xl:gap-3 xl:px-3 xl:text-[15px] ${
                isActive
                  ? 'font-semibold text-(--accent) md:bg-(--surface)'
                  : 'text-(--muted) active:text-(--text)'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.id === 'workspace' && activeCard && !isActive && (
                <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-(--accent)" />
              )}
            </button>
          );
        })}
      </div>

      {/* Rail and desktop footer actions; on phone these live in the top
          bar, the Forge overflow menu and Settings. */}
      <div className="mt-auto hidden flex-col gap-1 px-2 pb-4 md:flex xl:px-3">
        {isInstallable && (
          <button type="button" onClick={promptInstall} className={footerButtonClass}>
            <DownloadCloud className="h-5 w-5 shrink-0" />
            <span>Install App</span>
          </button>
        )}
        <button type="button" onClick={() => setIsOnboardingOpen(true)} className={footerButtonClass}>
          <GraduationCap className="h-5 w-5 shrink-0" />
          <span className="xl:hidden">Guide</span>
          <span className="hidden xl:inline">Guide &amp; Samples</span>
        </button>
        <button
          type="button"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className={footerButtonClass}
        >
          {theme === 'dark' ? <Sun className="h-5 w-5 shrink-0" /> : <Moon className="h-5 w-5 shrink-0" />}
          <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          title="View Settings & Running Cost Breakdown. Pricing estimates may not reflect current provider rates — verify at provider."
          className="hidden min-h-11 items-center justify-between gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-left touch-fast xl:flex"
        >
          <span className="flex items-center gap-1.5 text-xs text-(--muted)">
            <Coins className="h-3.5 w-3.5" />
            Est. Cost:
          </span>
          <span className="font-mono text-sm font-semibold text-(--text)">${totalEstimatedCost.toFixed(4)}</span>
        </button>

        {activeCard && (
          <div className="mt-2 hidden border-t border-(--line) pt-3 xl:block">
            <div className="flex items-center gap-2.5 px-1">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-(--clay) text-xs font-semibold text-white">
                <CardAvatar
                  src={coverUrl}
                  name={activeCard.data.name}
                  alt=""
                  className="h-full w-full object-cover"
                  fallbackClassName="text-[10px]"
                  fallbackIconClassName="w-4 h-4"
                />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-(--text)">{activeCard.data.name || 'Untitled'}</p>
                <p className="text-xs text-(--muted)">Active card</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setChatPreviewOpen(true)}
              className="mt-2.5 flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-semibold text-(--text) touch-fast"
            >
              <MessageSquare className="h-4 w-4" />
              Test Chat
            </button>
          </div>
        )}
      </div>
    </nav>
  );
};

/** Phone top bar for sections without their own header (Library, Settings). */
export const MobileTopBar: React.FC = () => {
  const { isInstallable, promptInstall } = usePWAInstall();
  const setIsOnboardingOpen = useCardStore((state) => state.setIsOnboardingOpen);

  return (
    <header className="flex min-h-[52px] shrink-0 items-center gap-1 border-b border-(--line) bg-(--bg) px-2 pt-[env(safe-area-inset-top,0px)] md:hidden">
      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-[9px] border border-(--line) bg-(--surface)">
        <img src="/forge-mark.svg" alt="PersonaKiln mark" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
      </div>
      <span className="min-w-0 flex-1 truncate px-1 text-[15px] font-semibold text-(--text)">PersonaKiln</span>
      {isInstallable && (
        <button
          type="button"
          onClick={promptInstall}
          title="Install App"
          className="flex min-h-11 items-center gap-1.5 rounded-[10px] px-3 text-sm font-semibold text-(--accent) touch-fast"
        >
          <DownloadCloud className="h-4 w-4" />
          Install
        </button>
      )}
      <button
        type="button"
        onClick={() => setIsOnboardingOpen(true)}
        title="Onboarding Guide"
        className="flex min-h-11 items-center gap-1.5 rounded-[10px] px-3 text-sm font-medium text-(--muted) touch-fast"
      >
        <GraduationCap className="h-4 w-4" />
        Guide
      </button>
    </header>
  );
};
