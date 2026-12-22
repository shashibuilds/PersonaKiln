import type { StateCreator } from 'zustand';
import { db } from '../../db';
import { encryptText } from '../../utils/crypto';
import { validateAndCleanBaseUrl } from '../../services/llmAdapter';
import { useToastStore } from '../useToastStore';
import type { CardStore, PassphraseSetupChoice, ProfileSlice } from './types';

export const createProfileSlice: StateCreator<CardStore, [], [], ProfileSlice> = (set, get) => ({
  profiles: [],
  activeProfileUuid: null,

  loadProfilesFromDb: async () => {
    try {
      const allProfiles = await db.connectionProfiles.toArray();
      const currentActive = get().activeProfileUuid;
      const currentExists = allProfiles.some((p) => p.uuid === currentActive);

      let targetUuid: string | null = null;
      if (currentActive && currentExists) {
        targetUuid = currentActive;
      } else {
        const defaultProf = allProfiles.find((p) => p.isDefault) || allProfiles[0];
        targetUuid = defaultProf ? defaultProf.uuid : null;
      }

      set({
        profiles: allProfiles,
        activeProfileUuid: targetUuid,
      });
    } catch (err) {
      console.error('Failed to load connection profiles:', err);
    }
  },

  saveProfile: async (profile) => {
    if (!profile.uuid) {
      profile.uuid = crypto.randomUUID();
    }

    // Validate and clean baseUrl if provided
    if (profile.baseUrl && profile.baseUrl.trim()) {
      try {
        profile.baseUrl = validateAndCleanBaseUrl(profile.baseUrl.trim());
      } catch (err) {
        useToastStore.getState().showToast({
          title: 'Invalid Base URL',
          message: err instanceof Error ? err.message : String(err),
          type: 'error',
        });
        throw err;
      }
    }

    // Encrypt API key if needed
    if (profile.apiKey && !profile.apiKey.startsWith('enc.v1.')) {
      let key = get().cryptoKey;
      if (!key && get().isPassphraseSet) {
        // Shared unlock prompt: passphrase, passkey, and recovery key all work here.
        const unlocked = await get().requestSessionUnlock();
        key = get().cryptoKey;
        if (!unlocked || !key) {
          throw new Error('Passphrase required to encrypt API key before saving.');
        }
      } else if (!get().isPassphraseSet) {
        // STRICT SECURITY MANDATE: API keys must never be saved unencrypted in IndexedDB.
        // Prompt user to establish a Master Passphrase to encrypt the API key.
        let success = false;
        while (!success) {
          const choice = await Promise.race([
            new Promise<PassphraseSetupChoice>((resolve) => {
              set({ passphraseSetupRequest: { resolve } });
            }),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 60000)),
          ]);

          if (!choice) {
            set({ passphraseSetupRequest: null, passphraseSetupError: null });
            throw new Error(
              'A master passphrase or supported passkey is required before API keys can be stored.'
            );
          }

          if (choice.kind === 'passkey-only') {
            key = get().cryptoKey;
            if (!get().isPasskeyOnly || !get().isUnlocked || !key || !get().hasRecoveryKey) {
              set({ passphraseSetupRequest: null, passphraseSetupError: null });
              throw new Error('Passkey vault setup or recovery-key confirmation did not complete.');
            }
            set({ passphraseSetupRequest: null, passphraseSetupError: null });
            success = true;
            break;
          }

          const pass = choice.passphrase;
          if (pass.length < 4) {
            set({ passphraseSetupError: 'Passphrase must be at least 4 characters long.' });
            continue;
          }

          try {
            await get().setupPassphrase(pass);
            set({ passphraseSetupRequest: null, passphraseSetupError: null });
            key = get().cryptoKey;
            success = true;
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            set({ passphraseSetupError: `Failed to establish passphrase: ${message}` });
          }
        }
      }

      if (key) {
        profile.apiKey = await encryptText(profile.apiKey, key);
      } else {
        throw new Error('API key encryption failed. Plaintext key storage is strictly disabled for security.');
      }
    }

    await db.transaction('rw', db.connectionProfiles, async () => {
      const allProfiles = await db.connectionProfiles.toArray();
      // If first profile, default to true. Otherwise respect profile.isDefault
      if (allProfiles.length === 0) {
        profile.isDefault = true;
      }

      if (profile.isDefault) {
        for (const p of allProfiles) {
          if (p.id && p.uuid !== profile.uuid && p.isDefault) {
            await db.connectionProfiles.update(p.id, { isDefault: false });
          }
        }
      }

      const existing = await db.connectionProfiles.where('uuid').equals(profile.uuid).first();
      if (existing && existing.id) {
        await db.connectionProfiles.update(existing.id, profile);
      } else {
        await db.connectionProfiles.add(profile);
      }
    });

    if (profile.isDefault || !get().activeProfileUuid) {
      set({ activeProfileUuid: profile.uuid });
    }
    await get().loadProfilesFromDb();
  },

  deleteProfile: async (uuid) => {
    const existing = await db.connectionProfiles.where('uuid').equals(uuid).first();
    if (existing && existing.id) {
      await db.connectionProfiles.delete(existing.id);
      if (get().activeProfileUuid === uuid) {
        set({ activeProfileUuid: null });
      }
      await get().loadProfilesFromDb();
    }
  },

  setActiveProfileUuid: async (uuid) => {
    set({ activeProfileUuid: uuid });
    if (!uuid) return;
    try {
      await db.transaction('rw', db.connectionProfiles, async () => {
        const allProfiles = await db.connectionProfiles.toArray();
        for (const p of allProfiles) {
          if (p.id) {
            const isDef = p.uuid === uuid;
            if (p.isDefault !== isDef) {
              await db.connectionProfiles.update(p.id, { isDefault: isDef });
            }
          }
        }
      });
      const updatedProfiles = await db.connectionProfiles.toArray();
      set({ profiles: updatedProfiles, activeProfileUuid: uuid });
    } catch (err) {
      console.error('Failed to update active profile in IndexedDB:', err);
      useToastStore.getState().showToast({
        title: 'Failed to update active profile',
        message: err instanceof Error ? err.message : 'Database error',
        type: 'error',
      });
    }
  },
});
