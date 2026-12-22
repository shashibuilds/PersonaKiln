// @vitest-environment jsdom
import '../test/setup';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { db, type ConnectionProfile } from '../src/db';
import { useCardStore } from '../src/store/useCardStore';
import { sendSingleLLMRequest } from '../src/services/llmAdapter';
import * as passkeyCrypto from '../src/utils/passkeyCrypto';

const ENC_PROFILE: ConnectionProfile = {
  uuid: 'enc-profile',
  name: 'Encrypted profile',
  provider: 'openai',
  model: 'gpt-test',
  baseUrl: 'https://example.invalid/v1',
  apiKey: 'enc.v1.not-a-real-key',
  isDefault: true,
};

describe('vault and LLM request safety', () => {
  beforeEach(async () => {
    await db.settings.clear();
    await db.connectionProfiles.clear();
    await db.cards.clear();
    useCardStore.setState({
      isPassphraseSet: false,
      isPasskeyOnly: false,
      hasRecoveryKey: false,
      pendingRecoveryCode: null,
      isUnlocked: false,
      cryptoKey: null,
      isPasskeySupported: true,
      isPasskeyEnrolled: false,
      decryptionRequest: null,
      decryptionError: null,
      passphraseSetupRequest: null,
      passphraseSetupError: null,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('saves a profile after a passkey-only unlock while the vault is locked', async () => {
    const mockEnroll = vi.spyOn(passkeyCrypto, 'enrollPasskey').mockResolvedValue({
      credentialIdB64: 'locked-save-credential',
      wrappedKeyHex: '00112233445566778899aabbccddeeff',
      prfSaltHex: '11223344556677889900aabbccddeeff',
    });

    try {
      const recoveryCode = await useCardStore.getState().setupPasskeyProtection();
      expect(recoveryCode).not.toBeNull();
      await useCardStore.getState().confirmRecoveryKeySaved();
      const vaultKey = useCardStore.getState().cryptoKey;
      expect(vaultKey).not.toBeNull();

      useCardStore.getState().lockSession();
      expect(useCardStore.getState().isUnlocked).toBe(false);

      const savePromise = useCardStore.getState().saveProfile({
        uuid: 'locked-passkey-profile',
        name: 'Locked passkey profile',
        provider: 'openai',
        model: 'gpt-test',
        apiKey: 'plaintext-test-key',
        isDefault: true,
      });

      // Mirror DecryptionModal's passkey path: unlock the session, then
      // resolve the pending dialog with an empty string.
      await vi.waitFor(() => {
        expect(useCardStore.getState().decryptionRequest).not.toBeNull();
      });
      const request = useCardStore.getState().decryptionRequest!;
      useCardStore.setState({ isUnlocked: true, cryptoKey: vaultKey });
      request.resolve('');

      await savePromise;
      const stored = await db.connectionProfiles
        .where('uuid')
        .equals('locked-passkey-profile')
        .first();
      expect(stored?.apiKey?.startsWith('enc.v1.')).toBe(true);
      expect(await useCardStore.getState().getDecryptedApiKey(stored!, false)).toBe(
        'plaintext-test-key'
      );
    } finally {
      mockEnroll.mockRestore();
    }
  });

  it('aborts without fetching when unlocking the API key is cancelled', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    useCardStore.setState({
      getDecryptedApiKey: async () => {
        throw new Error('Passphrase required to unlock API keys.');
      },
    });

    await expect(
      sendSingleLLMRequest(ENC_PROFILE, {
        messages: [{ role: 'user', content: 'hello' }],
      })
    ).rejects.toThrow('Passphrase required to unlock API keys.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('aborts without fetching when decryption returns undefined for an encrypted key', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    useCardStore.setState({
      getDecryptedApiKey: async () => undefined,
    });

    await expect(
      sendSingleLLMRequest(ENC_PROFILE, {
        messages: [{ role: 'user', content: 'hello' }],
      })
    ).rejects.toThrow(/encrypted/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('persistent storage request on card writes without a vault', () => {
  const persistMock = vi.fn(async () => true);

  beforeEach(() => {
    persistMock.mockClear();
    Object.defineProperty(window.navigator, 'storage', {
      configurable: true,
      value: { persist: persistMock },
    });
  });

  async function freshStore() {
    vi.resetModules();
    const [{ useCardStore: freshUseCardStore }, { db: freshDb }, { createNewDefaultCard }] =
      await Promise.all([
        import('../src/store/useCardStore'),
        import('../src/db'),
        import('../src/utils/cardDefaults'),
      ]);
    await freshDb.cards.clear();
    await freshDb.settings.clear();
    freshUseCardStore.setState({
      isPassphraseSet: false,
      isUnlocked: false,
      cryptoKey: null,
      cards: [],
      activeCardUuid: null,
      activeCard: null,
      activeCardRecord: null,
    });
    return { store: freshUseCardStore, freshDb, createNewDefaultCard };
  }

  it('requests persistent storage when creating a card', async () => {
    const { store } = await freshStore();
    await store.getState().createNewCard('Persist Create');
    expect(persistMock).toHaveBeenCalledTimes(1);
  });

  it('requests persistent storage when importing a card', async () => {
    const { store, createNewDefaultCard } = await freshStore();
    await store.getState().importCardRecord(createNewDefaultCard('Persist Import'));
    expect(persistMock).toHaveBeenCalledTimes(1);
  });

  it('requests persistent storage when saving a card', async () => {
    const { store, freshDb, createNewDefaultCard } = await freshStore();
    const card = createNewDefaultCard('Persist Save');
    await freshDb.cards.add({
      uuid: 'persist-save-card',
      name: card.data.name,
      tags: [],
      creator: '',
      creation_date: card.data.creation_date,
      modification_date: card.data.modification_date,
      order: 0,
      cardData: card,
      embeddedAssets: {},
    });
    store.setState({
      activeCardUuid: 'persist-save-card',
      activeCard: card,
      activeCardEmbeddedAssets: {},
      isAssetsDirty: false,
    });

    await store.getState().saveActiveCard();
    expect(persistMock).toHaveBeenCalledTimes(1);
  });
});
