import React, { useState } from 'react';
import type { ConnectionProfile } from '../../db';
import { sendLLMRequest, validateAndCleanBaseUrl } from '../../services/llmAdapter';
import {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OLLAMA_MODEL,
  DEFAULT_OPENAI_MODEL,
  DEFAULT_OPENROUTER_MODEL,
} from '../../constants/models';
import { OpenRouterModelPicker } from '../OpenRouterModelPicker';
import { useDialogStore } from '../../store/useDialogStore';
import { useCardStore } from '../../store/useCardStore';
import {
  Key,
  CheckCircle2,
  Sliders,
  Trash2,
  Zap,
  Activity,
  Globe,
  Eye,
  EyeOff,
  Coins,
  Bot,
  Shuffle,
  Server,
  Lock,
} from 'lucide-react';

export interface ConnectionProfilesSectionProps {
  profiles: ConnectionProfile[];
  activeProfileUuid: string | null;
  setActiveProfileUuid: (uuid: string) => void;
  saveProfile: (profile: ConnectionProfile) => Promise<void>;
  deleteProfile: (uuid: string) => Promise<void>;
  isPassphraseSet?: boolean;
}

export const ConnectionProfilesSection: React.FC<ConnectionProfilesSectionProps> = ({
  profiles,
  activeProfileUuid,
  setActiveProfileUuid,
  saveProfile,
  deleteProfile,
  isPassphraseSet = false,
}) => {
  const [editingProfile, setEditingProfile] = useState<Partial<ConnectionProfile>>({
    name: '',
    provider: 'gemini',
    model: DEFAULT_GEMINI_MODEL,
    apiKey: '',
    baseUrl: '',
    temperature: 0.7,
    maxTokens: 2048,
    customPromptPricePer1K: undefined,
    customCompletionPricePer1K: undefined,
  });

  const isPasskeyOnly = useCardStore((state) => state.isPasskeyOnly);
  const [activeTab, setActiveTab] = useState<'basic' | 'parameters' | 'advanced'>('basic');
  const [showApiKey, setShowApiKey] = useState(false);
  const [showPricingOverride, setShowPricingOverride] = useState(false);
  const [testStatus, setTestStatus] = useState<{ loading: boolean; message?: string; success?: boolean; source?: 'active' | 'form' } | null>(null);

  const activeProfile = profiles.find((p) => p.uuid === activeProfileUuid);

  // Preset Template Quick Selectors
  const applyPreset = (preset: 'gemini' | 'openai' | 'openrouter' | 'ollama') => {
    setShowPricingOverride(false);
    switch (preset) {
      case 'gemini':
        setEditingProfile({
          name: `Google ${DEFAULT_GEMINI_MODEL}`,
          provider: 'gemini',
          model: DEFAULT_GEMINI_MODEL,
          apiKey: '',
          baseUrl: '',
          temperature: 0.7,
          maxTokens: 2048,
          customPromptPricePer1K: undefined,
          customCompletionPricePer1K: undefined,
        });
        break;
      case 'openai':
        setEditingProfile({
          name: `OpenAI ${DEFAULT_OPENAI_MODEL}`,
          provider: 'openai',
          model: DEFAULT_OPENAI_MODEL,
          apiKey: '',
          baseUrl: 'https://api.openai.com/v1',
          temperature: 0.7,
          maxTokens: 2048,
          customPromptPricePer1K: undefined,
          customCompletionPricePer1K: undefined,
        });
        break;
      case 'openrouter':
        setEditingProfile({
          name: `OpenRouter ${DEFAULT_OPENROUTER_MODEL}`,
          provider: 'openrouter',
          model: DEFAULT_OPENROUTER_MODEL,
          apiKey: '',
          baseUrl: 'https://openrouter.ai/api/v1',
          temperature: 0.7,
          maxTokens: 2048,
          customPromptPricePer1K: undefined,
          customCompletionPricePer1K: undefined,
        });
        break;
      case 'ollama':
        setEditingProfile({
          name: `Ollama ${DEFAULT_OLLAMA_MODEL}`,
          provider: 'ollama',
          model: DEFAULT_OLLAMA_MODEL,
          apiKey: '',
          baseUrl: 'http://localhost:11434/v1',
          temperature: 0.7,
          maxTokens: 2048,
          customPromptPricePer1K: undefined,
          customCompletionPricePer1K: undefined,
        });
        break;
    }
  };

  const handleTestConnection = async (profToTest?: ConnectionProfile, source: 'active' | 'form' = 'form') => {
    const target = profToTest || (editingProfile as ConnectionProfile);
    if (!target.provider) {
      await useDialogStore.getState().showAlert('Please specify a provider first.', 'Missing Provider', 'warning');
      return;
    }

    setTestStatus({ loading: true, source });
    const startTime = Date.now();

    try {
      const res = await sendLLMRequest(target as ConnectionProfile, {
        messages: [{ role: 'user', content: 'Respond with exactly the single word OK.' }],
        maxTokens: 128,
        temperature: 0.1,
      });

      const elapsed = Date.now() - startTime;
      setTestStatus({
        loading: false,
        success: true,
        source,
        message: `Connected successfully in ${elapsed}ms! Response: "${res.text.trim()}"`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setTestStatus({
        loading: false,
        success: false,
        source,
        message: `Connection failed: ${message}`,
      });
    }
  };

  const handleSaveProfile = async () => {
    if (!editingProfile.name) {
      await useDialogStore.getState().showAlert('Profile name is required.', 'Validation Error', 'warning');
      return;
    }

    if (!editingProfile.apiKey && editingProfile.provider !== 'ollama' && editingProfile.provider !== 'custom') {
      await useDialogStore.getState().showAlert(`API Key is required for ${editingProfile.provider || 'gemini'}. Please enter your API key.`, 'Missing API Key', 'warning');
      return;
    }

    let cleanBaseUrl = editingProfile.baseUrl?.trim() || undefined;
    if (cleanBaseUrl) {
      try {
        cleanBaseUrl = validateAndCleanBaseUrl(cleanBaseUrl);
      } catch (err) {
        await useDialogStore.getState().showAlert(
          err instanceof Error ? err.message : String(err),
          'Invalid Base URL',
          'warning'
        );
        return;
      }
    }

    const prof: ConnectionProfile = {
      uuid: editingProfile.uuid || crypto.randomUUID(),
      name: editingProfile.name,
      provider: editingProfile.provider || 'gemini',
      model: editingProfile.model || DEFAULT_GEMINI_MODEL,
      apiKey: editingProfile.apiKey,
      baseUrl: cleanBaseUrl,
      temperature: editingProfile.temperature ?? 0.7,
      maxTokens: editingProfile.maxTokens ?? 2048,
      customPromptPricePer1K: editingProfile.customPromptPricePer1K,
      customCompletionPricePer1K: editingProfile.customCompletionPricePer1K,
      isDefault: editingProfile.isDefault ?? (profiles.length === 0 || editingProfile.uuid === activeProfileUuid),
    };

    try {
      await saveProfile(prof);
    } catch (err) {
      await useDialogStore.getState().showAlert(
        err instanceof Error ? err.message : String(err),
        'Failed to Save Profile',
        'danger'
      );
      return;
    }
    setEditingProfile({
      name: '',
      provider: 'gemini',
      model: DEFAULT_GEMINI_MODEL,
      apiKey: '',
      baseUrl: '',
      temperature: 0.7,
      maxTokens: 2048,
      customPromptPricePer1K: undefined,
      customCompletionPricePer1K: undefined,
    });
    setShowPricingOverride(false);
    setTestStatus({
      loading: false,
      success: true,
      source: 'form',
      message: `Profile "${prof.name}" saved successfully to local database and activated!`,
    });
  };

  const testStatusBox = testStatus && (
    <div
      role="status"
      className={`flex items-center justify-between rounded-[10px] border px-4 py-3 text-sm ${
        testStatus.loading
          ? 'border-(--line) bg-(--surface) text-(--accent) animate-pulse'
          : testStatus.success
          ? 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-400'
          : 'border-red-300 bg-red-100 text-red-600 dark:border-red-800 dark:bg-red-950 dark:text-red-400'
      }`}
    >
      <span>{testStatus.loading ? 'Pinging endpoint...' : testStatus.message}</span>
    </div>
  );

  return (
    <section>
      <h3 className="px-4 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-(--muted)">Connections</h3>
      {/* Active Profile Quick Status Bar */}
      {activeProfile && (
        <div className="flex min-h-14 flex-col items-stretch gap-3 border-b border-(--line) px-4 py-2 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Zap className="h-5 w-5 shrink-0 text-(--accent)" />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-(--text)">{activeProfile.name}</p>
              <p className="text-[13px] text-(--muted)">
                Active Connection · {activeProfile.provider} • {activeProfile.model}
              </p>
            </div>
          </div>

          <button
            onClick={() => handleTestConnection(activeProfile, 'active')}
            disabled={testStatus?.loading}
            className="flex min-h-11 items-center justify-center gap-2 rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast disabled:opacity-50"
          >
            <Activity className="h-4 w-4" /> Test Active Connection
          </button>
        </div>
      )}
      {testStatus?.source === 'active' && (
        <div className="border-b border-(--line) px-4 py-2">{testStatusBox}</div>
      )}

      {/* Connection Profiles List */}
      <div>
        <h4 className="flex items-center gap-2 px-4 pt-4 pb-1 text-[15px] font-semibold text-(--text)">
          <Key className="h-4 w-4 text-(--accent)" />
          Configured Connection Profiles ({profiles.length})
        </h4>

        <div>
          {profiles.length === 0 ? (
            <p className="border-b border-(--line) px-4 py-3 text-[13px] text-(--muted)">No connection profiles configured yet. Add one below!</p>
          ) : (
            profiles.map((p) => {
              const isActive = activeProfileUuid === p.uuid;

              return (
                <div
                  key={p.uuid}
                  className={`flex min-h-14 items-center gap-3 border-b border-(--line) px-4 py-2 ${
                    isActive ? 'bg-(--surface)' : ''
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <button
                      onClick={() => setActiveProfileUuid(p.uuid)}
                      className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] touch-fast ${
                        isActive ? 'text-(--accent)' : 'text-(--muted) hover:text-(--text)'
                      }`}
                      title="Set as active profile"
                    >
                      <CheckCircle2 className="w-5 h-5" />
                    </button>
                    <div className="min-w-0">
                      <h4 className="text-[15px] font-semibold text-(--text) truncate">{p.name}</h4>
                      <p className="text-[13px] text-(--muted) truncate">
                        {p.provider} • {p.model}
                      </p>
                      <span className="text-[13px] text-(--muted)">
                        Temp: {p.temperature ?? 0.7} | Max: {p.maxTokens ?? 2048}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => {
                        setEditingProfile(p);
                        if (p.customPromptPricePer1K !== undefined || p.customCompletionPricePer1K !== undefined) {
                          setShowPricingOverride(true);
                        } else {
                          setShowPricingOverride(false);
                        }
                      }}
                      aria-label={`Edit ${p.name}`}
                      className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast hover:bg-(--surface) hover:text-(--text) hover:text-(--accent)"
                      title="Edit details"
                    >
                      <Sliders className="h-4 w-4" />
                    </button>
                    <button
                      onClick={async () => {
                        const confirmed = await useDialogStore.getState().showConfirm(
                          `Delete connection profile "${p.name}"? This cannot be undone, and its saved API key will be permanently removed.`,
                          'Delete Connection Profile',
                          { confirmText: 'Delete Profile', variant: 'danger' }
                        );
                        if (confirmed) {
                          await deleteProfile(p.uuid);
                        }
                      }}
                      aria-label={`Delete profile ${p.name}`}
                      className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast hover:bg-(--surface) hover:text-(--text) hover:text-red-600 dark:hover:text-red-400"
                      title="Delete profile"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Organized Add / Edit Profile Form */}
      <div className="space-y-4 border-b border-(--line) px-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-[15px] font-semibold text-(--text) flex items-center gap-2">
              <Sliders className="h-4 w-4 text-(--accent)" />
              {editingProfile.uuid ? 'Edit Connection Profile' : 'Add New Connection Profile'}
            </h4>
            <p className="text-[13px] text-(--muted)">Organized settings for BYOK keys, endpoints, and LLM parameters</p>
          </div>

          {/* Preset Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-medium text-(--muted)">Presets:</span>
            <button
              onClick={() => applyPreset('gemini')}
              className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50"
            >
              <Zap className="h-4 w-4 text-(--accent)" /> Gemini
            </button>
            <button
              onClick={() => applyPreset('openai')}
              className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50"
            >
              <Bot className="h-4 w-4 text-(--accent)" /> OpenAI
            </button>
            <button
              onClick={() => applyPreset('openrouter')}
              className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50"
            >
              <Shuffle className="h-4 w-4 text-(--accent)" /> OpenRouter
            </button>
            <button
              onClick={() => applyPreset('ollama')}
              className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50"
            >
              <Server className="h-4 w-4 text-(--accent)" /> Ollama
            </button>
          </div>
        </div>

        {/* Organized Tabs */}
        <div className="flex overflow-x-auto border-b border-(--line)">
          {(
            [
              { id: 'basic', label: 'Basic', Icon: Globe },
              { id: 'parameters', label: 'Parameters', Icon: Sliders },
              { id: 'advanced', label: 'Pricing', Icon: Coins },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-pressed={activeTab === id}
              className={`flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-sm font-semibold touch-fast ${
                activeTab === id
                  ? 'border-(--accent) text-(--accent)'
                  : 'border-transparent text-(--muted) hover:text-(--text)'
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        {/* Tab 1: Basic & Credentials */}
        {activeTab === 'basic' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[13px] font-medium text-(--muted)">Profile Name</label>
                <input
                  type="text"
                  value={editingProfile.name || ''}
                  onChange={(e) => setEditingProfile({ ...editingProfile, name: e.target.value })}
                  placeholder={`e.g. My ${DEFAULT_GEMINI_MODEL} profile`}
                  className="min-h-11 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted)"
                />
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-medium text-(--muted)">Provider</label>
                <select aria-label="Provider"
                  value={editingProfile.provider || 'gemini'}
                  onChange={(e) => {
                    const provider = e.target.value as ConnectionProfile['provider'];
                    let defaultModel = DEFAULT_GEMINI_MODEL;
                    if (provider === 'openai') defaultModel = DEFAULT_OPENAI_MODEL;
                    if (provider === 'anthropic') defaultModel = DEFAULT_ANTHROPIC_MODEL;
                    if (provider === 'openrouter') defaultModel = DEFAULT_OPENROUTER_MODEL;
                    if (provider === 'ollama') defaultModel = DEFAULT_OLLAMA_MODEL;

                    setEditingProfile({ ...editingProfile, provider, model: defaultModel });
                  }}
                  className="min-h-11 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted)"
                >
                  <option value="gemini">Google Gemini Direct</option>
                  <option value="openai">OpenAI Direct</option>
                  <option value="openrouter">OpenRouter</option>
                  <option value="anthropic">Anthropic Claude</option>
                  <option value="ollama">Ollama / Local API</option>
                  <option value="custom">Custom OpenAI-compatible Endpoint</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                {editingProfile.provider === 'openrouter' ? (
                  <OpenRouterModelPicker
                    value={editingProfile.model || ''}
                    onChange={(model) => setEditingProfile({ ...editingProfile, model })}
                  />
                ) : (
                  <>
                    <label className="mb-1 block text-[13px] font-medium text-(--muted)">Model String</label>
                    <input
                      type="text"
                      value={editingProfile.model || ''}
                      onChange={(e) => setEditingProfile({ ...editingProfile, model: e.target.value })}
                      placeholder={`e.g. ${DEFAULT_GEMINI_MODEL}, ${DEFAULT_OPENAI_MODEL}`}
                      className="min-h-11 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted) font-mono"
                    />
                  </>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-medium text-(--muted)">API Key</label>
                <div className="relative">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={editingProfile.apiKey?.startsWith('enc.v1.') ? '' : (editingProfile.apiKey || '')}
                    onChange={(e) => setEditingProfile({ ...editingProfile, apiKey: e.target.value })}
                    placeholder={editingProfile.apiKey?.startsWith('enc.v1.') ? 'Encrypted (type to overwrite)' : 'Paste API Key here...'}
                    className="min-h-11 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted) pr-12 font-mono"
                  />
                  <button
                    type="button"
                    aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                    onClick={() => setShowApiKey(!showApiKey)}
                    className="absolute right-0 top-0 flex min-h-11 min-w-11 items-center justify-center text-(--muted) touch-fast hover:text-(--text)"
                  >
                    {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="mt-1 flex items-start gap-1.5 text-[13px] text-(--muted)">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {isPasskeyOnly
                      ? 'Encrypted with AES-GCM at rest; your passkey protects the vault key.'
                      : isPassphraseSet
                        ? 'Encrypted with AES-GCM at rest using your Master Passphrase.'
                        : 'You’ll be asked to set up passphrase or passkey protection when you save this key.'}
                  </span>
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[13px] font-medium text-(--muted)">Base API URL</label>
              <input
                type="text"
                value={editingProfile.baseUrl || ''}
                onChange={(e) => setEditingProfile({ ...editingProfile, baseUrl: e.target.value })}
                placeholder="e.g. https://openrouter.ai/api/v1 or http://localhost:11434/v1"
                className="min-h-11 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted) font-mono"
              />
            </div>
          </div>
        )}

        {/* Tab 2: Generation Parameters */}
        {activeTab === 'parameters' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-[13px] font-medium text-(--muted)">
                  <span>Temperature</span>
                  <span className="font-semibold text-(--accent)">{editingProfile.temperature ?? 0.7}</span>
                </div>
                <input
                  type="range"
                  min="0.0"
                  max="2.0"
                  step="0.05"
                  value={editingProfile.temperature ?? 0.7}
                  onChange={(e) =>
                    setEditingProfile({ ...editingProfile, temperature: parseFloat(e.target.value) })
                  }
                  className="min-h-11 w-full cursor-pointer accent-(--clay)"
                />
                <p className="text-[13px] text-(--muted)">
                  Lower values (0.2) produce factual, predictable text; higher values (1.2) increase creativity.
                  Used by Chat Preview and scenario runs; probes and other tools use their own fixed values.
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[13px] font-medium text-(--muted)">
                  <span>Max Output Tokens</span>
                  <span className="font-semibold text-(--accent)">{editingProfile.maxTokens ?? 2048}</span>
                </div>
                <input
                  type="number"
                  min="128"
                  max="32768"
                  step="128"
                  value={editingProfile.maxTokens ?? 2048}
                  onChange={(e) =>
                    setEditingProfile({ ...editingProfile, maxTokens: parseInt(e.target.value) || 2048 })
                  }
                  className="min-h-11 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted)"
                />
                <p className="text-[13px] text-(--muted)">Maximum reply length in Chat Preview and scenario runs; probes and other tools use their own limits.</p>
              </div>
            </div>

          </div>
        )}

        {/* Tab 3: Pricing */}
        {activeTab === 'advanced' && (
          <div className="space-y-4">
            {/* Custom Pricing Override Collapsible Toggle */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setShowPricingOverride(!showPricingOverride)}
                className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-[15px] font-semibold text-(--text) touch-fast"
              >
                <span className="flex items-center gap-2">
                  <Coins className="h-4 w-4 text-(--accent)" />
                  Override Pricing (Custom $/1K tokens)
                </span>
                <span className="shrink-0 text-sm font-medium text-(--accent)">
                  {showPricingOverride ? 'Collapse' : 'Configure Override'}
                </span>
              </button>

              {showPricingOverride && (
                <div className="space-y-3 animate-fadeIn">
                  <p className="text-[13px] text-(--muted)">
                    Set custom token pricing for this profile in USD per 1,000 tokens. Leave blank to use standard built-in model rate tables.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[13px] font-medium text-(--muted)">
                        Custom input price ($/1K tokens)
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={editingProfile.customPromptPricePer1K ?? ''}
                        onChange={(e) => {
                          const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                          setEditingProfile({ ...editingProfile, customPromptPricePer1K: val });
                        }}
                        placeholder="e.g. 0.0015 (blank for default)"
                        className="min-h-11 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted)"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[13px] font-medium text-(--muted)">
                        Custom output price ($/1K tokens)
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={editingProfile.customCompletionPricePer1K ?? ''}
                        onChange={(e) => {
                          const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                          setEditingProfile({ ...editingProfile, customCompletionPricePer1K: val });
                        }}
                        placeholder="e.g. 0.0075 (blank for default)"
                        className="min-h-11 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 text-base text-(--text) placeholder:text-(--muted)"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Connection Test Status Output */}
        {testStatus?.source !== 'active' && testStatusBox}

        {/* Bottom Actions - Sticky on Mobile */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSaveProfile}
            className="flex min-h-11 items-center gap-2 rounded-[10px] bg-(--clay) px-4 text-sm font-semibold text-white touch-fast disabled:opacity-50 w-full justify-center sm:w-auto"
          >
            {editingProfile.uuid ? 'Update Profile' : 'Save Connection Profile'}
          </button>
          <button
            onClick={() => handleTestConnection()}
            disabled={testStatus?.loading}
            className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-3 text-sm font-medium text-(--text) touch-fast disabled:opacity-50 w-full justify-center sm:w-auto"
          >
            <Activity className="h-4 w-4 text-(--accent)" />
            Test Config
          </button>
        </div>
      </div>
    </section>
  );
};
