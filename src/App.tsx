import React, { useEffect, Suspense, lazy } from 'react';
import { useCardStore } from './store/useCardStore';
import { useTokenTracker } from './store/useTokenTracker';
import { Navigation, MobileTopBar } from './components/Navigation';
import { DecryptionModal } from './components/DecryptionModal';
import { PassphraseSetupModal } from './components/PassphraseSetupModal';
import { GuideView } from './components/GuideView';
import { ChatPreviewModal } from './components/ChatPreviewModal';
import { AlertDialogModal } from './components/AlertDialogModal';
import { ContextBar } from './components/ContextBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PreFlightAuditModal } from './components/PreFlightAuditModal';
import { ToastContainer } from './components/ToastContainer';
import { PortraitGuard } from './components/PortraitGuard';
import { usePWAUpdate } from './hooks/usePWAUpdate';
import { useHashRouting } from './routing/useHashRouting';
import { useModalA11y } from './hooks/useModalA11y';
import { seedStarterPersonas } from './utils/seedStarterPersonas';

const GalleryView = lazy(() => import('./components/GalleryView').then(module => ({ default: module.GalleryView })));
const EditorView = lazy(() => import('./components/EditorView').then(module => ({ default: module.EditorView })));
const LorebookView = lazy(() => import('./components/LorebookView').then(module => ({ default: module.LorebookView })));
const CrucibleView = lazy(() => import('./components/CrucibleView').then(module => ({ default: module.CrucibleView })));
const EnhancerView = lazy(() => import('./components/EnhancerView').then(module => ({ default: module.EnhancerView })));
const AssistantView = lazy(() => import('./components/AssistantView').then(module => ({ default: module.AssistantView })));
const SettingsView = lazy(() => import('./components/SettingsView').then(module => ({ default: module.SettingsView })));
const PayloadView = lazy(() => import('./components/PayloadView').then(module => ({ default: module.PayloadView })));

// Tabs whose view renders its own list/pane split (Forge header included).
const SPLIT_TABS = ['gallery', 'editor', 'payload'] as const;

export default function App() {
  usePWAUpdate();
  useHashRouting();

  const {
    activeTab,
    loadCardsFromDb,
    loadProfilesFromDb,
    checkPassphraseSetup,
    loadThemeFromDb,
    loadShowMatureContentFromDb,
    loadAssistantChatsFromDb,
    isOnboardingOpen,
    setIsOnboardingOpen,
    isPreFlightAuditOpen,
    setPreFlightAuditOpen,
    settingsSection,
  } = useCardStore();

  useEffect(() => {
    loadThemeFromDb();
    loadShowMatureContentFromDb();
    // Seed the starter personas into a fresh database first, so the
    // Library never opens on an empty screen; failures are logged only.
    seedStarterPersonas()
      .catch((err) => console.error('Failed to seed starter personas:', err))
      .finally(() => loadCardsFromDb());
    loadProfilesFromDb();
    checkPassphraseSetup();
    loadAssistantChatsFromDb();
    useTokenTracker.getState().loadStats();
  }, [loadThemeFromDb, loadShowMatureContentFromDb, loadCardsFromDb, loadProfilesFromDb, checkPassphraseSetup, loadAssistantChatsFromDb]);

  // Guide overlay: Back button / Escape close it, and focus is trapped while open.
  const guideRef = useModalA11y(isOnboardingOpen, () => setIsOnboardingOpen(false));

  const isSplitTab = (SPLIT_TABS as readonly string[]).includes(activeTab);

  return (
    <div className="grid h-dvh overflow-hidden bg-(--bg) font-sans text-(--text) antialiased selection:bg-maroon-500/30 selection:text-maroon-200 md:grid-cols-[76px_minmax(0,1fr)] xl:grid-cols-[200px_minmax(0,1fr)]">
      <Navigation />

      <main className="flex min-h-0 min-w-0 flex-col">
        {activeTab === 'settings' && !settingsSection && <MobileTopBar />}
        {/* Details and Prompt render the Forge header inside their list
            column; the remaining Forge/Test tabs get it above their scroll. */}
        {!isSplitTab && activeTab !== 'settings' && <ContextBar />}
        <ErrorBoundary resetKey={activeTab}>
          <Suspense fallback={
            <div className="flex flex-1 items-center justify-center p-8">
              <div className="flex flex-col items-center gap-2 font-mono text-xs text-(--muted)">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-(--muted) border-t-transparent" />
                Loading...
              </div>
            </div>
          }>
            {activeTab === 'gallery' && <GalleryView />}
            {activeTab === 'editor' && <EditorView />}
            {activeTab === 'payload' && <PayloadView />}
            {activeTab === 'assistant' && (
              <div className="flex min-h-0 flex-1 flex-col">
                <AssistantView />
              </div>
            )}
            {(activeTab === 'lorebook' || activeTab === 'crucible' || activeTab === 'enhancer' || activeTab === 'settings') && (
              <div className="min-h-0 flex-1 overflow-y-auto">
                {activeTab === 'lorebook' && <LorebookView />}
                {activeTab === 'crucible' && <CrucibleView />}
                {activeTab === 'enhancer' && <EnhancerView />}
                {activeTab === 'settings' && <SettingsView />}
              </div>
            )}
          </Suspense>
        </ErrorBoundary>
      </main>

      {isOnboardingOpen && (
        <div
          ref={guideRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="PersonaKiln Guide and Onboarding"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-3 sm:p-6 md:p-10"
        >
          <div className="relative w-full max-w-5xl my-auto">
            <GuideView onClose={() => setIsOnboardingOpen(false)} />
          </div>
        </div>
      )}

      <ChatPreviewModal />
      <PreFlightAuditModal isOpen={isPreFlightAuditOpen} onClose={() => setPreFlightAuditOpen(false)} />
      <DecryptionModal />
      <PassphraseSetupModal />
      <AlertDialogModal />
      <ToastContainer />
      <PortraitGuard />
    </div>
  );
}
