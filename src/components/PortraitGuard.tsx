import React, { useState, useEffect } from 'react';
import { RotateCcw, Smartphone, Lock } from 'lucide-react';
import { useDialogStore } from '../store/useDialogStore';
import { useModalA11y } from '../hooks/useModalA11y';

export const PortraitGuard: React.FC = () => {
  const [isLandscapeMobile, setIsLandscapeMobile] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const modalRef = useModalA11y(isLandscapeMobile && !dismissed, () => setDismissed(true));

  useEffect(() => {
    const checkOrientation = () => {
      // Use physical screen orientation or screen dimensions to avoid false triggers when soft keyboard resizes innerHeight
      const hasOrientationApi = typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.type === 'string';
      const isScreenLandscape = hasOrientationApi
        ? screen.orientation.type.includes('landscape')
        : (typeof window !== 'undefined' && (
            (window.orientation !== undefined && (window.orientation === 90 || window.orientation === -90)) ||
            (window.screen && window.screen.width > window.screen.height)
          ));

      // Phone-sized short edge: phones sit under ~500 CSS px on their
      // short side, tablets at 600px or more. The responsive shell
      // supports tablet landscape, so only phones trigger the guard.
      // Screen dimensions (not innerWidth/innerHeight) keep browser
      // chrome and the soft keyboard from shrinking a tablet into range.
      const screenWidth = window.screen?.width ?? window.innerWidth;
      const screenHeight = window.screen?.height ?? window.innerHeight;
      const isPhoneSized = Math.min(screenWidth, screenHeight) < 600;
      const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

      // Only trigger guard if physically in landscape on a phone-sized touch screen
      if (isScreenLandscape && isPhoneSized && isTouchDevice) {
        setIsLandscapeMobile(true);
        // Attempt lock automatically
        const orientation = screen.orientation as unknown as { lock?: (orientation: string) => Promise<void> };
        if (orientation && typeof orientation.lock === 'function') {
          orientation.lock('portrait-primary').catch(() => {
            orientation.lock?.('portrait').catch(() => {});
          });
        }
      } else {
        setIsLandscapeMobile(false);
        setDismissed(false); // Reset dismissal when rotated back to portrait
      }
    };

    checkOrientation();

    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);

    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  const handleLockClick = () => {
    const orientation = screen.orientation as unknown as { lock?: (orientation: string) => Promise<void> };
    if (orientation && typeof orientation.lock === 'function') {
      orientation.lock('portrait-primary').catch(() => {
        orientation.lock?.('portrait').catch(() => {
          useDialogStore.getState().showAlert('Device hardware orientation lock is managed by your mobile system settings or fullscreen mode.', 'Orientation Lock', 'info');
        });
      });
    }
  };

  if (!isLandscapeMobile || dismissed) {
    return null;
  }

  return (
    <div 
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/50 p-4 text-center"
    >
      <div 
        ref={modalRef as React.RefObject<HTMLDivElement>}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="portrait-guard-title"
        className="flex w-full max-w-md flex-col items-center space-y-5 rounded-2xl border border-(--line) bg-(--surface) p-6 text-(--text) shadow-2xl animate-fadeIn"
      >
        {/* Animated Phone Rotate Graphic */}
        <div className="relative w-20 h-20 flex items-center justify-center">

          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-(--line) bg-(--bg) text-(--accent)">
            <Smartphone className="w-8 h-8" />
          </div>
          <RotateCcw className="absolute -right-1 -top-1 h-6 w-6 text-(--muted)" />
        </div>

        <div className="space-y-2">
          <h2 id="portrait-guard-title" className="flex items-center justify-center gap-2 text-lg font-semibold text-(--text)">
            <Lock className="h-4 w-4 text-(--accent)" />
            Portrait Mode Required
          </h2>
          <p className="max-w-sm text-[13px] leading-relaxed text-(--muted)">
            PersonaKiln is designed for portrait on phones. Please rotate your device back to upright portrait mode.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 w-full pt-2">
          <button
            onClick={handleLockClick}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Lock to Portrait
          </button>
          <button
            onClick={() => setDismissed(true)}
            className="flex min-h-11 items-center justify-center rounded-[10px] border border-(--line) bg-(--surface) px-4 text-sm font-medium text-(--text) touch-fast"
          >
            Use Landscape Anyway
          </button>
        </div>
      </div>
    </div>
  );
};
