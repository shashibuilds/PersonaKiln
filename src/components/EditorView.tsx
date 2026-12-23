import React from 'react';
import { validateCardCompleteness, getCardInfoNotes } from '../utils/validation';
import { useCardStore } from '../store/useCardStore';
import { useDialogStore } from '../store/useDialogStore';
import { useToastStore } from '../store/useToastStore';
import { countTokens, getTokenSchemeName } from '../utils/tokenizer';
import { buildSentPrompt } from '../utils/sentPrompt';
import { depthPromptOf } from '../utils/lorebookTitles';
import { exportCardData, importCardData } from '../io';
import { prepareCoverForPng } from '../utils/coverToPng';
import { useCardCoverUrl } from '../hooks/useCardCoverUrl';
import { useTokenizerVersion } from '../hooks/useTokenizerVersion';
import { CardAvatar } from './CardAvatar';
import type { StoredCard, CardSnapshot } from '../db';
import { exportVisualCardPng, renderVisualCardCanvasBytes } from '../utils/visualCardExporter';
import {
  Upload,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Eye,
  FileImage,
  GitCompare,
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Sparkles,
  MessageSquare,
  Download,
  History,
  Zap,
  BookOpen,
  ImageIcon,
  Users,
  Info,
} from 'lucide-react';
import { ContextBar } from './ContextBar';
import { useFieldRegeneration } from './editor/useFieldRegeneration';
import { MetadataSection } from './editor/MetadataSection';
import { GreetingsSection } from './editor/GreetingsSection';
import { LorebookLinksSection } from './editor/LorebookLinksSection';
import { AdvancedPromptsSection } from './editor/AdvancedPromptsSection';
import { ExportVerifyModal, type VerifyReport, type VerifyDiffItem } from './editor/ExportVerifyModal';

export type { VerifyReport, VerifyDiffItem };

export const EditorView: React.FC = () => {
  useTokenizerVersion();
  const {
    activeCard,
    activeCardUuid,
    cards,
    createSnapshot,
    restoreSnapshot,
    deleteSnapshot,
    updateActiveCardData,
    saveState,
    editorField,
    setEditorField,
    editorSectionRequest,
    setEditorSectionRequest,
    setPreFlightAuditOpen,
    setChatPreviewOpen,
    setChatPreviewGreetingIndex,
    activeCardEmbeddedAssets,
    setCardCoverImage,
    removeCardCoverImage,
    createVariant,
    setActiveTab,
    payloadSampleInput,
  } = useCardStore();
  const { profiles, activeProfileUuid } = useCardStore();
  const activeProfile = profiles.find((p) => p.uuid === activeProfileUuid);
  const provider = activeProfile?.provider;

  const coverInputRef = React.useRef<HTMLInputElement>(null);
  const [isExportingVisual, setIsExportingVisual] = React.useState(false);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = React.useState(false);
  const [previewDataUrl, setPreviewDataUrl] = React.useState<string | null>(null);
  const previewUrlRef = React.useRef<string | null>(null);

  const revokePreviewUrl = () => {
    if (previewUrlRef.current?.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = null;
  };

  // Release the poster preview blob URL on unmount.
  React.useEffect(() => revokePreviewUrl, []);

  const closePreviewModal = () => {
    revokePreviewUrl();
    setPreviewDataUrl(null);
    setIsPreviewModalOpen(false);
  };
  const [isGeneratingPreview, setIsGeneratingPreview] = React.useState(false);
  const [diffSnapshot, setDiffSnapshot] = React.useState<CardSnapshot | null>(null);
  const [verifyReport, setVerifyReport] = React.useState<VerifyReport | null>(null);
  const [tokenBudgetLimit, setTokenBudgetLimit] = React.useState<number>(4096);

  const d = activeCard?.data;
  const storedCard = cards.find((c) => c.uuid === activeCardUuid);

  // Cover Image URL calculation
  const coverUrl = useCardCoverUrl(
    activeCard
      ? ({ cardData: activeCard, embeddedAssets: activeCardEmbeddedAssets } as StoredCard)
      : null
  );

  // One token definition everywhere (header, inspector, Details,
  // Prompt): buildSentPrompt. See sentPrompt.ts for which fields count.
  const sent = d ? buildSentPrompt(d, provider, payloadSampleInput) : null;
  const partTokens = (id: string) => sent?.parts.find((part) => part.id === id)?.tokens ?? 0;
  const descTokens = partTokens('description');
  const greetingTokens = partTokens('first_mes');
  const personalityTokens = partTokens('personality');
  const scenarioTokens = partTokens('scenario');
  const systemPromptTokens = partTokens('system_prompt');
  const postHistoryTokens = partTokens('post_history');
  const mesExampleTokens = partTokens('mes_example');
  const lorebookTokens = partTokens('lorebook');
  const depthPromptTokens = partTokens('depth_prompt');
  const alwaysOnTokens = sent?.alwaysOnTokens ?? 0;
  const firstMesTokens = sent?.firstMesTokens ?? greetingTokens;
  const depthPrompt = d ? depthPromptOf(d) : null;

  const totalTokens = sent?.totalTokens ?? 0;
  const tokenPercentage = Math.min(100, Math.round((totalTokens / tokenBudgetLimit) * 100));

  const [lastExported, setLastExported] = React.useState<{
    bytes: Uint8Array;
    format: 'visual_png' | 'png' | 'json' | 'charx';
    fileName: string;
    verified?: boolean;
  } | null>(null);

  const { pendingFieldEdits, handleRegenerateField, renderFieldDiff } = useFieldRegeneration();

  // Overflow-menu / inspector requests open the matching Details section
  // screen (its own history entry, like a field editor).
  React.useEffect(() => {
    if (!editorSectionRequest) return;
    setEditorField(editorSectionRequest === 'export' ? 'section:cover' : 'section:snapshots');
    setEditorSectionRequest(null);
  }, [editorSectionRequest, setEditorSectionRequest, setEditorField]);

  if (!activeCard || !d) {
    return (
      <div className="subview-container grid min-h-0 flex-1 md:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)_260px]">
        <div className="flex min-h-0 min-w-0 flex-col md:border-r md:border-(--line)">
          <ContextBar />
          <p className="p-6 text-[15px] text-(--muted)">No card selected for editing.</p>
        </div>
        <div className="hidden md:block" />
        <div className="hidden xl:block" />
      </div>
    );
  }

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    await setCardCoverImage(bytes, file.type || 'image/png');

    if (coverInputRef.current) coverInputRef.current.value = '';
  };

  const completenessWarnings = validateCardCompleteness(activeCard);
  const infoNotes = getCardInfoNotes(activeCard);
  const warnings: string[] = [...completenessWarnings];

  if (totalTokens > 4096)
    warnings.push(`High static prompt size (${totalTokens} tokens). Consider trimming for efficiency.`);

  const fullText = (d.description || '') + (d.first_mes || '') + (d.scenario || '');
  const openBraces = (fullText.match(/\{\{/g) || []).length;
  const closeBraces = (fullText.match(/\}\}/g) || []).length;
  if (openBraces !== closeBraces)
    warnings.push('Macro syntax alert: {{ open braces do not match }} closing braces.');

  const handleExport = async (format: 'visual_png' | 'png' | 'json' | 'charx') => {
    if (!activeCard) return;
    setIsExportingVisual(true);

    try {
      let bytes: Uint8Array;
      if (format === 'visual_png') {
        bytes = await exportVisualCardPng(activeCard, {
          coverUrl,
          provider,
          sampleUserInput: payloadSampleInput,
          embeddedAssets: activeCardEmbeddedAssets,
        });
      } else {
        let basePng: Uint8Array | undefined;
        if (format === 'png') {
          const cover = await prepareCoverForPng(activeCard, activeCardEmbeddedAssets);
          basePng = cover.basePng;
          if (cover.note) {
            useToastStore.getState().showToast({
              title: 'Cover not included',
              message: cover.note,
              type: 'warning',
            });
          }
        }
        bytes = await exportCardData(activeCard, format, {
          ...(basePng ? { basePng } : {}),
          embeddedAssets: activeCardEmbeddedAssets,
          backfillV2: true,
        });
      }

      const suffix = format === 'visual_png' ? '_visual' : '';
      const ext = format === 'charx' ? 'charx' : format === 'json' ? 'json' : 'png';
      const fileName = `${(d.name || 'card').replace(/[^a-z0-9_-]/gi, '_')}${suffix}.${ext}`;

      const blob = new Blob([bytes as unknown as BlobPart], {
        type: format === 'json' ? 'application/json' : 'image/png',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);

      setLastExported({
        bytes,
        format,
        fileName,
        verified: false,
      });

      const formatNames: Record<string, string> = {
        visual_png: 'Visual Card PNG',
        png: 'Metadata PNG',
        charx: 'CHARX Archive',
        json: 'JSON Spec',
      };
      const formatLabel = formatNames[format] || format.toUpperCase();

      useToastStore.getState().showToast({
        title: 'Export Successful',
        message: `Exported "${d.name || 'Character Card'}" as ${formatLabel} (${fileName}).`,
        type: 'success',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await useDialogStore.getState().showAlert(`Export error: ${message}`, 'Export Error', 'danger');
    } finally {
      setIsExportingVisual(false);
    }
  };

  const handlePreviewVisualCard = async () => {
    if (!activeCard) return;
    setIsGeneratingPreview(true);
    try {
      const bytes = await renderVisualCardCanvasBytes({
        card: activeCard,
        coverUrl,
        provider,
        sampleUserInput: payloadSampleInput,
      });
      const blob = new Blob([bytes as unknown as BlobPart], { type: 'image/png' });
      const url = URL.createObjectURL(blob);
      revokePreviewUrl();
      previewUrlRef.current = url;
      setPreviewDataUrl(url);
      setIsPreviewModalOpen(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await useDialogStore
        .getState()
        .showAlert(`Preview generation error: ${message}`, 'Preview Error', 'danger');
    } finally {
      setIsGeneratingPreview(false);
    }
  };

  const handleVerifyExport = async () => {
    if (!lastExported || !activeCard) return;

    try {
      const result = await importCardData(lastExported.bytes, lastExported.fileName);
      if (!result.card) {
        throw new Error('Exported binary file failed to re-import.');
      }

      const reimported = result.card.data;
      const original = activeCard.data;

      const canonicalizeJson = (val: unknown): string => {
        if (val === undefined || val === null) return 'null';
        if (typeof val !== 'object') return JSON.stringify(val);
        if (Array.isArray(val)) {
          return '[' + val.map(canonicalizeJson).join(',') + ']';
        }
        const obj = val as Record<string, unknown>;
        const keys = Object.keys(obj).sort();
        return '{' + keys.map((k) => `${JSON.stringify(k)}:${canonicalizeJson(obj[k])}`).join(',') + '}';
      };

      const formatValue = (val: unknown): string => {
        if (val === undefined || val === null) return '(Empty)';
        if (typeof val === 'string') return val.trim() === '' ? '(Empty)' : val;
        if (Array.isArray(val)) {
          if (val.length === 0) return '(Empty list)';
          if (val.every((item) => typeof item === 'string')) return val.join(', ');
          return JSON.stringify(val, null, 2);
        }
        if (typeof val === 'object') {
          if (Object.keys(val).length === 0) return '(Empty object)';
          return JSON.stringify(val, null, 2);
        }
        return String(val);
      };

      const diffs: VerifyDiffItem[] = [];

      // 1. Core Metadata / Text Fields
      const textFields: { key: keyof typeof original; label: string }[] = [
        { key: 'name', label: 'Character Name' },
        { key: 'nickname', label: 'Nickname' },
        { key: 'character_version', label: 'Character Version' },
        { key: 'creator', label: 'Creator / Author' },
        { key: 'description', label: 'Description' },
        { key: 'personality', label: 'Personality' },
        { key: 'scenario', label: 'Scenario' },
        { key: 'first_mes', label: 'First Message' },
        { key: 'mes_example', label: 'Example Dialogue' },
        { key: 'creator_notes', label: 'Creator Notes' },
        { key: 'system_prompt', label: 'System Prompt Override' },
        { key: 'post_history_instructions', label: 'Post-History Instructions' },
      ];

      for (const { key, label } of textFields) {
        const origVal = (original[key] as string) || '';
        const reimpVal = (reimported[key] as string) || '';
        const isMatch = origVal === reimpVal;
        diffs.push({
          key: String(key),
          label,
          category: 'Core Metadata',
          liveValue: formatValue(origVal),
          exportedValue: formatValue(reimpVal),
          isMatch,
          diffSummary: isMatch
            ? 'Exact string match'
            : `Length mismatch (${origVal.length} vs ${reimpVal.length} chars)`,
        });
      }

      // 2. Greetings & Lists
      const listFields: { key: keyof typeof original; label: string }[] = [
        { key: 'tags', label: 'Tags' },
        { key: 'alternate_greetings', label: 'Alternate Greetings' },
        { key: 'group_only_greetings', label: 'Group-Only Greetings' },
      ];

      for (const { key, label } of listFields) {
        const origArr = (original[key] as string[]) || [];
        const reimpArr = (reimported[key] as string[]) || [];
        const isMatch = canonicalizeJson(origArr) === canonicalizeJson(reimpArr);
        diffs.push({
          key: String(key),
          label,
          category: 'Greetings & Lists',
          liveValue: formatValue(origArr),
          exportedValue: formatValue(reimpArr),
          isMatch,
          diffSummary: isMatch ? 'Exact match' : `Item count: ${origArr.length} vs ${reimpArr.length}`,
        });
      }

      // 3. Lorebook
      const origBook = original.character_book;
      const reimpBook = reimported.character_book;

      diffs.push({
        key: 'lorebook_name',
        label: 'Lorebook Title',
        category: 'Lorebook',
        liveValue: formatValue(origBook?.name),
        exportedValue: formatValue(reimpBook?.name),
        isMatch: (origBook?.name || '') === (reimpBook?.name || ''),
      });

      const origEntries = origBook?.entries || [];
      const reimpEntries = reimpBook?.entries || [];
      const entriesMatch = canonicalizeJson(origEntries) === canonicalizeJson(reimpEntries);
      diffs.push({
        key: 'lorebook_entries',
        label: `Lorebook Entries Payload (${origEntries.length} ${origEntries.length === 1 ? 'entry' : 'entries'})`,
        category: 'Lorebook',
        liveValue: formatValue(origEntries),
        exportedValue: formatValue(reimpEntries),
        isMatch: entriesMatch,
        diffSummary: entriesMatch
          ? `Exact match (${origEntries.length} ${origEntries.length === 1 ? 'entry' : 'entries'})`
          : `Entry count: ${origEntries.length} vs ${reimpEntries.length}`,
      });

      // 4. Extensions & Assets
      const origExt = original.extensions || {};
      const reimpExt = reimported.extensions || {};
      const extMatch = canonicalizeJson(origExt) === canonicalizeJson(reimpExt);
      diffs.push({
        key: 'extensions',
        label: 'Extension Objects',
        category: 'Extensions & Assets',
        liveValue: formatValue(origExt),
        exportedValue: formatValue(reimpExt),
        isMatch: extMatch,
        diffSummary: extMatch ? 'Exact match' : 'Keys or payload mismatch',
      });

      const origNotes = original.creator_notes_multilingual || {};
      const reimpNotes = reimported.creator_notes_multilingual || {};
      const notesMatch = canonicalizeJson(origNotes) === canonicalizeJson(reimpNotes);
      diffs.push({
        key: 'creator_notes_multilingual',
        label: 'Multilingual Creator Notes',
        category: 'Extensions & Assets',
        liveValue: formatValue(origNotes),
        exportedValue: formatValue(reimpNotes),
        isMatch: notesMatch,
      });

      const origAssets = original.assets || [];
      const expectedAssets =
        lastExported.format === 'png' || lastExported.format === 'visual_png'
          ? (() => {
              const iconAsset = origAssets.find((a) => a.type === 'icon');
              if (!iconAsset || iconAsset.uri === 'ccdefault:') {
                return [
                  {
                    type: 'icon',
                    uri: 'embeded://icon/main.png',
                    name: 'main',
                    ext: 'png',
                  },
                  ...origAssets.filter((a) => a.type !== 'icon'),
                ];
              }
              return origAssets;
            })()
          : origAssets;
      const reimpAssets = reimported.assets || [];
      const assetsMatch = canonicalizeJson(expectedAssets) === canonicalizeJson(reimpAssets);
      diffs.push({
        key: 'assets',
        label: 'Embedded Assets Payload',
        category: 'Extensions & Assets',
        liveValue: formatValue(expectedAssets),
        exportedValue: formatValue(reimpAssets),
        isMatch: assetsMatch,
        diffSummary: assetsMatch
          ? `Exact match (${origAssets.length} ${origAssets.length === 1 ? 'asset' : 'assets'})`
          : `Asset count: ${origAssets.length} vs ${reimpAssets.length}`,
      });

      const matchedCount = diffs.filter((d) => d.isMatch).length;
      const mismatchCount = diffs.length - matchedCount;
      const verified = mismatchCount === 0;

      setLastExported((prev) => (prev ? { ...prev, verified } : null));

      setVerifyReport({
        fileName: lastExported.fileName,
        format: lastExported.format,
        verified,
        matchedCount,
        mismatchCount,
        diffs,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await useDialogStore
        .getState()
        .showAlert(`Verification failed: ${message}`, 'Verification Error', 'danger');
    }
  };

  const saveLabel =
    saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Save failed' : 'Saved';

  const fields = [
    { key: 'name', label: 'Character name', value: d.name || '', tokens: null as number | null, placeholder: 'e.g. Aeliana the Starlight Weaver', regenerate: false },
    { key: 'description', label: 'Description', value: d.description || '', tokens: descTokens, placeholder: "Describe the character's physical appearance, backstory, traits, and role.", regenerate: true },
    { key: 'personality', label: 'Personality', value: d.personality || '', tokens: personalityTokens, placeholder: 'Key behavioral traits, psychological profile, habits, tone of voice.', regenerate: true },
    { key: 'scenario', label: 'Scenario', value: d.scenario || '', tokens: scenarioTokens, placeholder: 'The active environment, current situation, and premise for interaction.', regenerate: true },
    { key: 'first_mes', label: 'First message', value: d.first_mes || '', tokens: greetingTokens, placeholder: 'The initial greeting sent by {{char}} when starting a session.', regenerate: true },
    { key: 'mes_example', label: 'Example dialogue', value: d.mes_example || '', tokens: mesExampleTokens, placeholder: '<START>\n{{user}}: Hi!\n{{char}}: Hello there.', regenerate: false },
    { key: 'system_prompt', label: 'System prompt', value: d.system_prompt || '', tokens: systemPromptTokens, placeholder: 'Optional system-level instructions specifically for this character.', regenerate: false },
    { key: 'post_history_instructions', label: 'Post-history instructions', value: d.post_history_instructions || '', tokens: postHistoryTokens, placeholder: 'Instructions injected after the chat history log (e.g. formatting guidelines).', regenerate: false },
    { key: 'creator_notes', label: 'Creator notes', value: d.creator_notes || '', tokens: countTokens(d.creator_notes || '', true, provider), placeholder: 'Private authoring notes, intended models, prompting tips, or lore origins.', regenerate: false },
  ];
  const selectedField = fields.find((f) => f.key === editorField) ?? null;
  const sectionKey = editorField?.startsWith('section:')
    ? editorField.slice('section:'.length)
    : null;
  // On tablet and up the pane is always visible; default to Description.
  const paneField = selectedField ?? fields[1];

  // Close the phone pane by consuming its history entry when we pushed
  // one, so Back/Done land on Details and no dead entry is left behind.
  const closePane = () => {
    const state = window.history.state as { personakilnPane?: boolean } | null;
    if (state?.personakilnPane) window.history.back();
    else setEditorField(null);
  };

  const updateField = (key: string, value: string) =>
    updateActiveCardData((c) => ({ ...c, data: { ...c.data, [key]: value } }));

  // Details sections: one row each in the list, opening its own screen
  // (phone) or pane (tablet/desktop) with the existing components.
  const advancedProps = {
    cardData: d,
    updateActiveCardData,
    storedCard,
    cards,
    activeCardUuid,
    createSnapshot,
    restoreSnapshot,
    deleteSnapshot,
    setDiffSnapshot,
    showConfirmDialog: async (msg: string, title?: string) => {
      return await useDialogStore.getState().showConfirm(msg, title, {
        variant: 'warning',
        confirmText: 'Restore Snapshot',
      });
    },
  };
  const altGreetingCount = d.alternate_greetings?.length || 0;
  const groupGreetingCount = d.group_only_greetings?.length || 0;
  const lorebookEntryCount = d.character_book?.entries?.length || 0;
  const sections = [
    {
      key: 'health',
      title: 'Token budget',
      subtitle: `${totalTokens}/${tokenBudgetLimit} tok · ${alwaysOnTokens} always-on · ${firstMesTokens} first message`,
      icon: <BarChart3 className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />,
    },
    {
      key: 'greetings',
      title: 'Greetings',
      subtitle: `${altGreetingCount} alternate · ${groupGreetingCount} group-only`,
      icon: <MessageSquare className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />,
    },
    {
      key: 'lorebook',
      title: 'Lorebook',
      subtitle: lorebookEntryCount ? `${lorebookEntryCount} ${lorebookEntryCount === 1 ? 'entry' : 'entries'}` : 'No embedded lorebook',
      icon: <BookOpen className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />,
    },
    {
      key: 'assets',
      title: 'Assets',
      subtitle: `${d.assets?.length || 0} ${(d.assets?.length || 0) === 1 ? 'asset' : 'assets'}`,
      icon: <ImageIcon className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />,
    },
    {
      key: 'snapshots',
      title: 'Snapshots',
      subtitle: `${storedCard?.snapshots?.length || 0} saved`,
      icon: <History className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />,
    },
    {
      key: 'relationships',
      title: 'Relationships',
      subtitle: `${d.extensions?.character_relationships?.length || 0} linked`,
      icon: <Users className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />,
    },
    {
      key: 'info',
      title: 'Card info',
      subtitle: [d.creator, d.character_version].filter(Boolean).join(' · ') || 'Creator, version, tags',
      icon: <Info className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />,
    },
    {
      key: 'cover',
      title: 'Cover art & export',
      subtitle: coverUrl ? 'Cover set' : 'No cover',
      icon: <FileImage className="h-5 w-5 shrink-0 text-(--accent)" aria-hidden="true" />,
    },
  ];
  const sectionTitle = sections.find((sec) => sec.key === sectionKey)?.title ?? '';
  const sectionContent: Record<string, React.ReactNode> = {
    health: <div className="space-y-4 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-(--text)">
                    <BarChart3 className="h-4 w-4 text-(--accent)" />
                    <span>Character Token Budget</span>
                    <span className="font-mono text-(--muted)">
                      ({totalTokens} / {tokenBudgetLimit} {getTokenSchemeName(provider)})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-(--muted)">Context Limit:</span>
                    <select
                      aria-label="Context limit"
                      value={tokenBudgetLimit}
                      onChange={(e) => setTokenBudgetLimit(Number(e.target.value))}
                      className="rounded-lg border border-(--line) bg-(--bg) px-2 py-1 font-mono text-xs text-(--text) focus:outline-none"
                    >
                      <option value={2048}>2048 (Compact)</option>
                      <option value={4096}>4096 (Standard)</option>
                      <option value={8192}>8192 (Expanded)</option>
                      <option value={16384}>16384 (Massive)</option>
                    </select>
                  </div>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full border border-(--line) bg-(--bg)">
                  <div
                    className={`h-full transition-all duration-300 ${
                      tokenPercentage > 90 ? 'bg-red-500' : tokenPercentage > 75 ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${tokenPercentage}%` }}
                  />
                </div>

                <p className="text-xs text-(--muted)">
                  Always-on: <span className="font-semibold text-(--text)">{alwaysOnTokens} tok</span>
                  {' · '}First message: <span className="font-semibold text-(--text)">{firstMesTokens} tok</span>
                  {' · '}Total sent now: <span className="font-semibold text-(--text)">{totalTokens} tok</span>
                </p>
                {depthPrompt && (
                  <div className="rounded-xl border border-(--line) bg-(--bg) p-3 text-xs">
                    <p className="font-semibold text-(--text)">
                      Depth prompt <span className="font-normal text-(--muted)">· extensions.depth_prompt · depth {depthPrompt.depth} · {depthPromptTokens} tok</span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-(--muted) [overflow-wrap:anywhere]">{depthPrompt.prompt}</p>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5 pt-1 font-mono text-[10px] text-(--muted)">
                  <span className="rounded-md border border-(--line) bg-(--bg) px-2 py-0.5">Desc: {descTokens}</span>
                  <span className="rounded-md border border-(--line) bg-(--bg) px-2 py-0.5">Greeting: {greetingTokens}</span>
                  <span className="rounded-md border border-(--line) bg-(--bg) px-2 py-0.5">Personality: {personalityTokens}</span>
                  <span className="rounded-md border border-(--line) bg-(--bg) px-2 py-0.5">Scenario: {scenarioTokens}</span>
                  {systemPromptTokens > 0 && (
                    <span className="rounded-md border border-(--line) bg-(--bg) px-2 py-0.5">System: {systemPromptTokens}</span>
                  )}
                  {postHistoryTokens > 0 && (
                    <span className="rounded-md border border-(--line) bg-(--bg) px-2 py-0.5">Post-history: {postHistoryTokens}</span>
                  )}
                  {mesExampleTokens > 0 && (
                    <span className="rounded-md border border-(--line) bg-(--bg) px-2 py-0.5">Examples: {mesExampleTokens}</span>
                  )}
                  {lorebookTokens > 0 && (
                    <span className="rounded-md border border-(--line) bg-(--bg) px-2 py-0.5">Lorebook: {lorebookTokens}</span>
                  )}
                  {depthPromptTokens > 0 && (
                    <span className="rounded-md border border-(--line) bg-(--bg) px-2 py-0.5">Depth prompt: {depthPromptTokens}</span>
                  )}
                </div>

                {warnings.length > 0 ? (
                  <div className="space-y-1 rounded-2xl border border-amber-800/80 bg-amber-950/40 p-4 text-xs text-amber-200">
                    <div className="flex items-center gap-2 font-semibold text-amber-300">
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                      Card Health Check Alerts ({warnings.length})
                    </div>
                    <ul className="list-inside list-disc space-y-1 pl-1 text-amber-300/80">
                      {warnings.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-2xl border border-emerald-800/60 bg-emerald-950/30 p-3 text-xs text-emerald-300">
                    <div className="flex items-center gap-2 font-medium">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      Card Health Check Passed — Required fields are filled and ready for chat testing.
                    </div>
                    <span className="font-mono text-[10px] text-emerald-400">100% OK</span>
                  </div>
                )}
                {infoNotes.map((note, idx) => (
                  <p key={idx} className="text-xs text-(--muted)">
                    {note}
                  </p>
                ))}</div>,
    greetings: (
      <div className="p-3">
        <GreetingsSection
          cardData={d}
          updateActiveCardData={updateActiveCardData}
          onOpenChatPreviewWithGreeting={(idx) => {
            setChatPreviewGreetingIndex(idx);
            setChatPreviewOpen(true);
          }}
        />
      </div>
    ),
    lorebook: (
      <div className="p-3">
        <LorebookLinksSection
          cardData={d}
          onNavigateToLorebookTab={() => setActiveTab('lorebook')}
        />
      </div>
    ),
    assets: (
      <div className="p-3">
        <AdvancedPromptsSection {...advancedProps} only="assets" />
      </div>
    ),
    snapshots: (
      <div className="p-3 pb-6">
        <AdvancedPromptsSection {...advancedProps} only="snapshots" />
      </div>
    ),
    relationships: (
      <div className="p-3">
        <AdvancedPromptsSection {...advancedProps} only="relationships" />
      </div>
    ),
    info: (
      <div className="p-3">
        <MetadataSection cardData={d} updateActiveCardData={updateActiveCardData} />
      </div>
    ),
    cover: <div><div className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Export card as"
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'visual_png' || val === 'png' || val === 'json' || val === 'charx') {
                        handleExport(val);
                        e.target.value = '';
                      }
                    }}
                    defaultValue=""
                    className="min-h-11 rounded-[10px] border border-(--line) bg-(--bg) px-3 py-2 text-sm text-(--text) focus:outline-none"
                  >
                    <option value="" disabled hidden>
                      Export Card As...
                    </option>
                    <option value="png">SillyTavern PNG (Embedded V3)</option>
                    <option value="json">V3 JSON Specification</option>
                    <option value="charx">CHARX Archive</option>
                    <option value="visual_png">Visual Card Poster PNG</option>
                  </select>

                  {lastExported && (
                    <button
                      onClick={handleVerifyExport}
                      className={`flex min-h-11 items-center gap-1 rounded-[10px] border px-3 py-2 text-sm font-medium transition-all ${
                        lastExported.verified
                          ? 'border-emerald-800 bg-emerald-950 text-emerald-300'
                          : 'border-(--line) bg-(--bg) text-(--accent)'
                      }`}
                      title="Perform a bit-exact roundtrip import check on the exported file"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{lastExported.verified ? 'Verified' : 'Verify Export'}</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-center gap-4 border-t border-(--line) p-4">
                <div className="relative flex h-32 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-(--line) bg-(--bg) shadow-inner">
                  <CardAvatar
                    src={coverUrl}
                    name={d?.name || ''}
                    alt={d?.name || 'Character Cover'}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                    fallbackClassName="text-3xl"
                    fallbackIconClassName="w-8 h-8 mb-1 opacity-60"
                    emptyLabel="No Cover"
                  />
                </div>

                <div className="space-y-2.5 text-center">
                  <p className="text-xs leading-relaxed text-(--muted)">
                    Upload custom artwork, or export a high-res visual card poster PNG
                    directly with embedded CCv3 specification metadata.
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleCoverUpload}
                      className="hidden"
                    />

                    <button
                      onClick={() => coverInputRef.current?.click()}
                      className="flex min-h-11 items-center gap-1.5 rounded-[10px] border border-(--line) bg-(--bg) px-3 py-1.5 text-sm font-medium text-(--text)"
                    >
                      <Upload className="h-4 w-4" />
                      Upload Image
                    </button>

                    <button
                      onClick={() => handleExport('visual_png')}
                      disabled={isExportingVisual}
                      className="flex min-h-11 items-center gap-1.5 rounded-[10px] bg-(--clay) px-3 py-1.5 text-sm font-semibold text-white touch-fast active:opacity-90 disabled:opacity-50"
                      title="Export visual character card poster as spec-compliant PNG image"
                    >
                      <FileImage className="h-4 w-4 shrink-0" />
                      <span>{isExportingVisual ? 'Exporting Visual...' : 'Export Visual PNG'}</span>
                    </button>

                    <button
                      onClick={handlePreviewVisualCard}
                      disabled={isGeneratingPreview}
                      className="flex min-h-11 items-center gap-1.5 rounded-[10px] border border-(--line) bg-(--bg) px-3 py-1.5 text-sm font-medium text-(--accent) disabled:opacity-50"
                      title="Preview the rendered visual card image poster"
                    >
                      {isGeneratingPreview ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Eye className="h-4 w-4 shrink-0" />
                      )}
                      <span>Preview poster</span>
                    </button>

                    {coverUrl && (
                      <button
                        onClick={removeCardCoverImage}
                        className="flex min-h-11 items-center gap-1.5 rounded-[10px] border border-(--line) bg-(--bg) px-3 py-1.5 text-sm font-medium text-(--muted)"
                      >
                        <Trash2 className="h-4 w-4" />
                        Remove Cover
                      </button>
                    )}
                  </div>
                </div>
              </div></div>,
  };


  return (
    <div className="subview-container grid min-h-0 flex-1 md:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)_260px]">
      {/* List column: Forge header, field rows, remaining sections */}
      <div className="flex min-h-0 min-w-0 flex-col md:border-r md:border-(--line)">
        <ContextBar />
        <div className="min-h-0 flex-1 overflow-y-auto pb-[calc(96px+env(safe-area-inset-bottom,0px))] md:pb-4">
          <div>
            {fields.map((field) => (
              <button
                key={field.key}
                type="button"
                onClick={() => setEditorField(field.key)}
                aria-current={paneField.key === field.key ? 'true' : undefined}
                className={`flex min-h-11 w-full items-center gap-3 border-b border-(--line) px-4 py-1 text-left touch-fast ${
                  !sectionKey && paneField.key === field.key ? 'md:bg-(--surface)' : ''
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold leading-tight text-(--text)">
                    {field.label}
                  </span>
                  <span className="block truncate text-[13px] leading-tight text-(--muted)">
                    {field.value.trim() ? field.value.replace(/\s+/g, ' ') : 'Empty'}
                  </span>
                </span>
                {field.tokens !== null && (
                  <span className="shrink-0 text-[13px] text-(--muted)">{field.tokens} tok</span>
                )}
                <ChevronRight className="h-5 w-5 shrink-0 text-(--muted)" aria-hidden="true" />
              </button>
            ))}
          </div>

          <div>
            {sections.map((sec) => (
              <button
                key={sec.key}
                type="button"
                onClick={() => setEditorField(`section:${sec.key}`)}
                aria-current={sectionKey === sec.key ? 'true' : undefined}
                className={`flex min-h-11 w-full items-center gap-3 border-b border-(--line) px-4 py-1 text-left touch-fast ${
                  sectionKey === sec.key ? 'md:bg-(--surface)' : ''
                }`}
              >
                {sec.icon}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold leading-tight text-(--text)">
                    {sec.title}
                  </span>
                  <span
                    title={sec.key === 'health' ? 'Estimated tokens' : undefined}
                    className="block truncate text-[13px] leading-tight text-(--muted)"
                  >
                    {sec.subtitle}
                  </span>
                </span>
                {sec.key === 'health' && (
                  <>
                    {warnings.length === 0 ? (
                      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-800/60 bg-emerald-950/40 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        OK
                      </span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-800/80 bg-amber-950/40 px-2.5 py-1 text-xs font-semibold text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                        {warnings.length} alerts
                      </span>
                    )}
                  </>
                )}
                <ChevronRight className="h-5 w-5 shrink-0 text-(--muted)" aria-hidden="true" />
              </button>
            ))}
          </div>

          {/* In-flow, so it never covers list content. */}
          <div className="px-4 py-2">
            <button
              type="button"
              onClick={() => setChatPreviewOpen(true)}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-(--clay) px-4 text-[15px] font-semibold text-white touch-fast active:opacity-90"
            >
              <MessageSquare className="h-4 w-4" />
              Test chat
            </button>
          </div>
        </div>
      </div>

      {/* Editor pane: full-screen overlay on phone, column from tablet up */}
      <section
        aria-label={sectionKey ? `${sectionTitle} screen` : `${paneField.label} editor`}
        className={
          selectedField || sectionKey
            ? 'fixed inset-0 z-[45] flex min-h-0 flex-col bg-(--bg) pb-[env(safe-area-inset-bottom,0px)] md:static md:z-auto md:pb-0'
            : 'hidden min-h-0 flex-col md:flex'
        }
      >
        <div className="flex min-h-[52px] shrink-0 items-center gap-1 border-b border-(--line) px-2 pt-[env(safe-area-inset-top,0px)] md:pt-0">
          <button
            type="button"
            onClick={closePane}
            aria-label="Back to fields"
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--muted) touch-fast md:hidden"
          >
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1 px-1">
            <p className="truncate text-[15px] font-semibold leading-tight text-(--text)">
              {sectionKey ? sectionTitle : paneField.label}
            </p>
            <p className="truncate text-xs leading-tight text-(--muted)">
              {!sectionKey && paneField.tokens !== null ? `${paneField.tokens} tok · ` : ''}
              {saveLabel}
            </p>
          </div>
          {!sectionKey && paneField.regenerate && (
            <button
              type="button"
              onClick={() =>
                handleRegenerateField(
                  paneField.key as 'description' | 'personality' | 'scenario' | 'first_mes',
                  paneField.label
                )
              }
              disabled={pendingFieldEdits[paneField.key]?.isGenerating}
              aria-label={`Regenerate ${paneField.label} with AI`}
              title="Regenerate with AI"
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-(--accent) touch-fast disabled:opacity-50"
            >
              {pendingFieldEdits[paneField.key]?.isGenerating ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Sparkles className="h-5 w-5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={closePane}
            className="min-h-11 shrink-0 rounded-[10px] px-3 text-[15px] font-semibold text-(--accent) touch-fast md:hidden"
          >
            Done
          </button>
        </div>

        {sectionKey ? (
          <div className="min-h-0 flex-1 overflow-y-auto pb-[calc(96px+env(safe-area-inset-bottom,0px))] md:pb-4">{sectionContent[sectionKey]}</div>
        ) : (
          <>
        {paneField.key === 'name' ? (
          <div className="p-3">
            <input
              type="text"
              aria-label={paneField.label}
              value={paneField.value}
              onChange={(e) => updateField(paneField.key, e.target.value)}
              placeholder={paneField.placeholder}
              className="min-h-11 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 py-2 text-base text-(--text) focus:outline-none"
            />
          </div>
        ) : (
          <textarea
            aria-label={paneField.label}
            value={paneField.value}
            onChange={(e) => updateField(paneField.key, e.target.value)}
            placeholder={paneField.placeholder}
            className="m-3 min-h-[200px] flex-1 resize-none rounded-[10px] border border-(--line) bg-(--surface) p-3 text-base leading-relaxed text-(--text) focus:outline-none"
          />
        )}

        <div className="shrink-0 space-y-3 px-3 pb-3">
          {paneField.regenerate &&
            renderFieldDiff(
              paneField.key as 'description' | 'personality' | 'scenario' | 'first_mes',
              paneField.label
            )}
          {paneField.key === 'first_mes' && (
            <button
              type="button"
              onClick={() => {
                setChatPreviewGreetingIndex(0);
                setChatPreviewOpen(true);
              }}
              className="flex min-h-11 items-center gap-2 rounded-[10px] border border-(--line) bg-(--surface) px-4 text-sm font-semibold text-(--text) touch-fast"
            >
              <MessageSquare className="h-4 w-4 text-(--accent)" />
              Test in Chat Preview
            </button>
          )}
        </div>
          </>
        )}
      </section>

      {/* Inspector (desktop) */}
      <aside
        aria-label="Card inspector"
        className="hidden min-h-0 overflow-y-auto border-l border-(--line) p-4 pb-8 xl:block"
      >
        <p className="text-[32px] font-semibold leading-none text-(--text)">{totalTokens}</p>
        <p className="mt-1 text-[13px] text-(--muted)">tokens sent now, estimated</p>
        <div className="mt-4 space-y-2 text-sm">
          {warnings.length > 0 ? (
            warnings.map((w, idx) => (
              <p key={idx} className="flex items-start gap-2 text-(--text)">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                <span>{w}</span>
              </p>
            ))
          ) : (
            <p className="text-(--muted)">No issues</p>
          )}
        </div>
        <div className="mt-5 border-t border-(--line) pt-2">
          {[
            {
              label: 'Export card',
              icon: <Download className="h-4 w-4 shrink-0 text-(--accent)" />,
              onSelect: () => setEditorSectionRequest('export'),
            },
            {
              label: 'Test chat',
              icon: <MessageSquare className="h-4 w-4 shrink-0 text-(--accent)" />,
              onSelect: () => setChatPreviewOpen(true),
            },
            {
              label: 'Create variant',
              icon: <GitCompare className="h-4 w-4 shrink-0 text-(--accent)" />,
              onSelect: () => {
                if (activeCardUuid) void createVariant(activeCardUuid);
              },
            },
            {
              label: 'Snapshots',
              icon: <History className="h-4 w-4 shrink-0 text-(--accent)" />,
              onSelect: () => setEditorSectionRequest('snapshots'),
            },
            {
              label: 'Pre-flight audit',
              icon: <Zap className="h-4 w-4 shrink-0 text-(--accent)" />,
              onSelect: () => setPreFlightAuditOpen(true),
            },
          ].map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={action.onSelect}
              className="flex min-h-11 w-full items-center gap-3 rounded-[10px] px-2 text-left text-[15px] text-(--text) touch-fast hover:bg-(--surface)"
            >
              {action.icon}
              {action.label}
            </button>
          ))}
        </div>
      </aside>

      <ExportVerifyModal
        cardData={d}
        isPreviewModalOpen={isPreviewModalOpen}
        setIsPreviewModalOpen={(open) => (open ? setIsPreviewModalOpen(true) : closePreviewModal())}
        previewDataUrl={previewDataUrl}
        handleExport={handleExport}
        diffSnapshot={diffSnapshot}
        setDiffSnapshot={setDiffSnapshot}
        restoreSnapshot={restoreSnapshot}
        showConfirmDialog={async (msg, title) => {
          return await useDialogStore.getState().showConfirm(msg, title, {
            variant: 'warning',
            confirmText: 'Restore Snapshot',
          });
        }}
        verifyReport={verifyReport}
        setVerifyReport={setVerifyReport}
      />
    </div>
  );
};
