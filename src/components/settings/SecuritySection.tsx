import React, { useState } from 'react';
import type { ConnectionProfile } from '../../db';
import { useCardStore } from '../../store/useCardStore';
import { useDialogStore } from '../../store/useDialogStore';
import { useToastStore } from '../../store/useToastStore';
import {
  ShieldCheck,
  Lock,
  Unlock,
  KeyRound,
  Fingerprint,
} from 'lucide-react';

export interface SecuritySectionProps {
  isPassphraseSet: boolean;
  isUnlocked: boolean;
  lockSession: () => void;
  clearPassphrase: () => Promise<void>;
  setupPassphrase: (pass: string) => Promise<void>;
  isPasskeySupported: boolean;
  isPasskeyEnrolled: boolean;
  enrollPasskeyUnlock: () => Promise<boolean>;
  removePasskeyUnlock: () => Promise<void>;
  profiles: ConnectionProfile[];
}

export const SecuritySection: React.FC<SecuritySectionProps> = ({
  isPassphraseSet,
  isUnlocked,
  lockSession,
  clearPassphrase,
  setupPassphrase,
  isPasskeySupported,
  isPasskeyEnrolled,
  enrollPasskeyUnlock,
  removePasskeyUnlock,
  profiles,
}) => {
  const [isPasskeyLoading, setIsPasskeyLoading] = useState(false);
  const isPasskeyOnly = useCardStore((state) => state.isPasskeyOnly);
  const hasRecoveryKey = useCardStore((state) => state.hasRecoveryKey);

  return (
    <section>
      <h3 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted)">Security</h3>
      <div className="flex min-h-14 flex-wrap items-center gap-3 border-b border-(--line) px-4 py-2">
        <ShieldCheck className="h-5 w-5 shrink-0 text-(--accent)" />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-(--text)">API key protection</p>
          <p className="text-[13px] text-(--muted)">
            Client-side AES-256-GCM encryption for API keys stored in IndexedDB
          </p>
        </div>

        {isPassphraseSet ? (
          <span className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            <Lock className="w-3.5 h-3.5" />
            {isPasskeyOnly ? 'Passkey protection active' : 'Master Passphrase Active'}
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-(--muted)">
            Not set up
          </span>
        )}
      </div>

      {isPassphraseSet ? (
        <div>
          <div className="flex min-h-14 flex-wrap items-center gap-3 border-b border-(--line) px-4 py-2">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-[15px] font-semibold text-(--text) flex flex-wrap items-center gap-2">
                <span>Session Status:</span>
                {isUnlocked ? (
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
                    <Unlock className="w-3.5 h-3.5" /> Unlocked (Active Memory Session)
                  </span>
                ) : (
                  <span className="flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                    <Lock className="w-3.5 h-3.5" /> Session Locked
                  </span>
                )}
              </div>
              <p className="text-[13px] text-(--muted)">
                {isPasskeyOnly
                  ? 'API keys are encrypted on this device with a random vault key protected by your passkey. Decrypted keys exist only in the active session.'
                  : 'API keys are encrypted with AES-GCM using a key derived by PBKDF2 (600,000 rounds of SHA-256). Decrypted keys exist only in the active session.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isUnlocked ? (
                <button
                  onClick={() => {
                    lockSession();
                    useDialogStore.getState().showAlert('Session locked. API keys purged from active memory.', 'Session Locked', 'info');
                  }}
                  className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50"
                >
                  <Lock className="w-3.5 h-3.5 text-(--accent)" />
                  Lock Session
                </button>
              ) : (
                <button
                  onClick={async () => {
                    try {
                      const unlocked = await useCardStore.getState().requestSessionUnlock();
                      if (unlocked) {
                        useToastStore.getState().showToast({
                          title: 'Session unlocked',
                          message: profiles.length === 0
                            ? 'You can now add a connection profile and save encrypted API keys.'
                            : 'Encrypted API keys can now be used in this session.',
                          type: 'success',
                        });
                      } else {
                        useToastStore.getState().showToast({
                          title: 'Session remains locked',
                          message: 'Unlock was cancelled or the passphrase could not be verified.',
                          type: 'warning',
                        });
                      }
                    } catch (err) {
                      useToastStore.getState().showToast({
                        title: 'Could not unlock session',
                        message: err instanceof Error ? err.message : 'Unlock failed.',
                        type: 'error',
                      });
                    }
                  }}
                  className="flex min-h-11 items-center gap-2 rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast disabled:opacity-50"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Unlock Session
                </button>
              )}

              <button
                onClick={async () => {
                  const confirmed = await useDialogStore.getState().showConfirm(
                    isPasskeyOnly
                      ? 'Resetting this passkey vault permanently removes all saved API keys from this device. You will need to re-enter them after setting up protection again. Proceed?'
                      : 'Removing your Master Passphrase will purge all stored API keys from IndexedDB for your security. Proceed?',
                    isPasskeyOnly ? 'Reset API key vault' : 'Remove Master Passphrase',
                    { confirmText: isPasskeyOnly ? 'Reset & Purge Keys' : 'Remove & Purge Keys', variant: 'danger' }
                  );
                  if (confirmed) {
                    await clearPassphrase();
                    useDialogStore.getState().showAlert('API key protection removed and saved API keys purged from this device.', 'Protection Reset', 'info');
                  }
                }}
                className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-red-600 dark:text-red-400 touch-fast disabled:opacity-50"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {isPasskeyOnly ? 'Reset vault & purge keys' : 'Remove Passphrase'}
              </button>
            </div>
          </div>

          {isPasskeyOnly && isUnlocked && (
            <div className="space-y-3 border-b border-(--line) px-4 py-3">
              <p className={`text-[15px] leading-relaxed ${hasRecoveryKey ? 'text-(--text)' : 'text-amber-700 dark:text-amber-300'}`}>
                {hasRecoveryKey
                  ? 'A recovery key is configured. Keep your offline copy current. Replacing it invalidates the old key as soon as you generate a new one.'
                  : 'Your passkey vault does not have a confirmed recovery key. Create and save one now so you can recover if passkey access is lost.'}
              </p>
              <button
                onClick={async () => {
                  if (hasRecoveryKey) {
                    const confirmed = await useDialogStore.getState().showConfirm(
                      'A new recovery key will immediately invalidate the old one. Continue only if you can save the new key somewhere separate from this device.',
                      'Replace Recovery Key',
                      { confirmText: 'Generate New Key', variant: 'danger' }
                    );
                    if (!confirmed) return;
                  }
                  try {
                    const code = await useCardStore.getState().setupRecoveryKey();
                    if (!code) throw new Error('Unlock the vault first, then try again.');
                  } catch (err) {
                    useToastStore.getState().showToast({
                      title: hasRecoveryKey ? 'Could not replace recovery key' : 'Could not create recovery key',
                      message: err instanceof Error ? err.message : 'Recovery-key creation failed.',
                      type: 'error',
                    });
                  }
                }}
                className={hasRecoveryKey ? 'flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50' : 'flex min-h-11 items-center gap-2 rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast disabled:opacity-50'}
              >
                {hasRecoveryKey ? 'Replace recovery key' : 'Create recovery key'}
              </button>
            </div>
          )}

          {/* Optional passkey unlock for passphrase-protected vaults */}
          {isPasskeySupported && isUnlocked && !isPasskeyOnly && (
            <div className="flex min-h-14 flex-wrap items-center gap-3 border-b border-(--line) px-4 py-2">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[15px] font-semibold text-(--text) flex flex-wrap items-center gap-2">
                  <Fingerprint className="w-4 h-4 text-(--accent)" />
                  <span>Passkey Unlock (Biometrics / Security Key):</span>
                  {isPasskeyEnrolled ? (
                    <span className="text-[13px] font-semibold text-emerald-700 dark:text-emerald-400">
                      Enrolled
                    </span>
                  ) : (
                    <span className="text-[13px] font-normal text-(--muted)">
                      Not Enrolled
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-(--muted)">
                  Fast unlock alternative using WebAuthn PRF. The master passphrase remains the sole root of trust.
                </p>
              </div>

              <div>
                {isPasskeyEnrolled ? (
                  <button
                    onClick={async () => {
                      const confirmed = await useDialogStore.getState().showConfirm(
                        'Remove passkey unlock for this device? You can re-enroll at any time while the session is unlocked.',
                        'Remove Passkey',
                        { confirmText: 'Remove Passkey', variant: 'danger' }
                      );
                      if (confirmed) {
                        await removePasskeyUnlock();
                        useToastStore.getState().showToast({
                          title: 'Passkey Removed',
                          message: 'Passkey unlock removed from this device.',
                          type: 'info',
                        });
                      }
                    }}
                    disabled={isPasskeyLoading}
                    className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-red-600 dark:text-red-400 touch-fast disabled:opacity-50"
                  >
                    <Fingerprint className="w-3.5 h-3.5" />
                    Remove Passkey
                  </button>
                ) : (
                  <button
                    onClick={async () => {
                      setIsPasskeyLoading(true);
                      try {
                        const success = await enrollPasskeyUnlock();
                        if (success) {
                          useToastStore.getState().showToast({
                            title: 'Passkey Enrolled',
                            message: 'Passkey unlock enabled. You can now use biometrics or security keys to unlock API keys.',
                            type: 'success',
                          });
                        } else {
                          useToastStore.getState().showToast({
                            title: 'Enrollment Failed',
                            message: 'Passkey enrollment was cancelled or your device does not support WebAuthn PRF.',
                            type: 'warning',
                          });
                        }
                      } finally {
                        setIsPasskeyLoading(false);
                      }
                    }}
                    disabled={isPasskeyLoading}
                    className="flex min-h-11 items-center gap-2 rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast disabled:opacity-50"
                  >
                    <Fingerprint className="w-3.5 h-3.5" />
                    {isPasskeyLoading ? 'Enrolling...' : 'Enroll Passkey'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3 border-b border-(--line) px-4 py-3">
          <p className="text-[15px] leading-relaxed text-(--text)">
            {isPasskeySupported
              ? 'Use your device passkey to protect saved API keys. A one-time recovery key will be shown during setup; save it somewhere separate from this device.'
              : 'Use a master passphrase to encrypt saved API keys on this device. Card and lorebook content is not encrypted by this setting.'}
          </p>

          <button
            onClick={() => {
              useCardStore.setState({
                passphraseSetupRequest: {
                  resolve: async (choice) => {
                    if (choice?.kind === 'passphrase') {
                      await setupPassphrase(choice.passphrase);
                    }
                  },
                },
              });
            }}
            className="flex min-h-11 items-center gap-2 rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast disabled:opacity-50"
          >
            {isPasskeySupported ? <Fingerprint className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
            {isPasskeySupported ? 'Set up API key protection' : 'Set up master passphrase'}
          </button>
        </div>
      )}
    </section>
  );
};
