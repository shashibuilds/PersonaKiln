import React, { useMemo } from 'react';
import { useCardStore } from '../store/useCardStore';
import { getTokenSchemeName } from '../utils/tokenizer';
import { buildSentPrompt } from '../utils/sentPrompt';
import { FlaskConical, FileText, Bot, ScrollText, GitPullRequest, Search, Zap, CheckCircle2, ChevronRight, MessageSquare, BookOpen } from 'lucide-react';
import { ContextBar } from './ContextBar';
import { ReportShell } from './ReportShell';
import { depthPromptOf } from '../utils/lorebookTitles';
import { useTokenizerVersion } from '../hooks/useTokenizerVersion';

export const PayloadView: React.FC = () => {
  const tokenizerVersion = useTokenizerVersion();
  const {
    activeCard,
    profiles,
    activeProfileUuid,
    setActiveTab,
    setEditorField,
    payloadSampleInput: sampleUserInput,
    setPayloadSampleInput: setSampleUserInput,
    setChatPreviewOpen,
  } = useCardStore();
  const activeProfile = profiles.find((p) => p.uuid === activeProfileUuid);
  const provider = activeProfile?.provider;

  const d = activeCard?.data;

  // One token definition everywhere (header, inspector, Details,
  // Prompt): buildSentPrompt. The sample input lives in the store so
  // triggered lorebook entries count identically on every surface.
  const sent = useMemo(
    () => {
      void tokenizerVersion; // recompute once the exact encoder loads
      return d
        ? buildSentPrompt(d, provider, sampleUserInput)
        : {
            parts: [],
            totalTokens: 0,
            assembledPrompt: '',
            lorebookEntriesTriggered: 0,
            triggeredLorebookDetails: [],
            evictedLorebookDetails: [],
            alwaysOnTokens: 0,
            firstMesTokens: 0,
          };
    },
    [d, provider, sampleUserInput, tokenizerVersion]
  );
  const sectionIcons: Record<string, React.ReactNode> = {
    system_prompt: <Bot className="w-4 h-4" />,
    description: <FileText className="w-4 h-4" />,
    personality: <FileText className="w-4 h-4" />,
    scenario: <ScrollText className="w-4 h-4" />,
    lorebook: <Search className="w-4 h-4" />,
    mes_example: <FileText className="w-4 h-4" />,
    post_history: <GitPullRequest className="w-4 h-4" />,
    depth_prompt: <GitPullRequest className="w-4 h-4" />,
    first_mes: <FileText className="w-4 h-4" />,
  };
  const sections = sent.parts.map((part) => ({ ...part, icon: sectionIcons[part.id] }));
  const totalTokens = sent.totalTokens;
  const lorebookEntriesTriggered = sent.lorebookEntriesTriggered;
  const triggeredLorebookDetails = sent.triggeredLorebookDetails;
  const evictedLorebookDetails = sent.evictedLorebookDetails;
  const assembledPrompt = sent.assembledPrompt;
  const depthPrompt = d ? depthPromptOf(d) : null;
  const payloadCopyText = [
    `# Live payload: ${d?.name || 'Untitled card'}`,
    `${sent.totalTokens} tokens sent now (estimated) · ${sent.alwaysOnTokens} always-on · ${sent.firstMesTokens} first message`,
    '',
    '## Breakdown',
    ...sent.parts.map((p) => `- ${p.title}: ${p.tokens} tok`),
    ...(depthPrompt ? ['', `## Depth prompt (depth ${depthPrompt.depth})`, depthPrompt.prompt] : []),
    ...(triggeredLorebookDetails.length ? ['', '## Triggered lorebook entries', ...triggeredLorebookDetails.map((x) => `- ${x.comment} (${x.tokens} tok, keys: ${x.key})`)] : []),
    '', `## Evicted by lorebook token budget (not sent) (${evictedLorebookDetails.length})`, ...(evictedLorebookDetails.length ? evictedLorebookDetails.map((x) => `- ${x.comment} (${x.tokens} tok, keys: ${x.key})`) : ['- none']),
    '', '## Assembled system prompt', assembledPrompt || '(empty)',
  ].join('\n');

  if (!d) {
    return (
      <div className="subview-container grid min-h-0 flex-1 md:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)_260px]">
        <div className="flex min-h-0 min-w-0 flex-col md:border-r md:border-(--line)">
          <ContextBar />
          <p className="p-6 text-[15px] text-(--muted)">
            Please select a character card to view the prompt payload.
          </p>
        </div>
        <div className="hidden md:block" />
        <div className="hidden border-l border-(--line) xl:block" />
      </div>
    );
  }

  const schemeName = getTokenSchemeName(provider);
  const displayTotalTokens = totalTokens;

  const barColors = ['#d0745c', '#d9ad4f', '#5fa77e', '#6c9bc7', '#9b7fc4', '#bd718f', '#7fae9b', '#c98a5a'];
  const fieldForSection: Record<string, string> = {
    system_prompt: 'system_prompt',
    description: 'description',
    personality: 'personality',
    scenario: 'scenario',
    post_history: 'post_history_instructions',
    mes_example: 'mes_example',
    first_mes: 'first_mes',
  };

  const openSection = (sectionId: string) => {
    if (sectionId === 'lorebook') {
      setActiveTab('lorebook');
      return;
    }
    const field = fieldForSection[sectionId];
    if (field) {
      setEditorField(field);
      setActiveTab('editor');
    }
  };

  return (
    <div className="subview-container flex min-h-0 flex-1 flex-col overflow-hidden md:grid md:grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)_260px]">
      {/* Forge header pinned above the mobile scroll container,
          matching EditorView; on md it heads the list column. */}
      <div className="shrink-0 md:col-start-1 md:row-start-1 md:border-r md:border-(--line)">
        <ContextBar />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto md:contents">
      {/* List column: total, stacked bar, per-part rows, trigger test */}
      <div className="flex min-w-0 flex-col md:col-start-1 md:row-start-2 md:min-h-0 md:border-r md:border-(--line)">
        <div className="md:min-h-0 md:flex-1 md:overflow-y-auto md:pb-4">
          <div className="px-4 pt-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-(--text)">
              <FlaskConical className="h-4 w-4 text-(--accent)" />
              Live Payload Assembly &amp; Trigger Test
            </h2>
            <p className="mt-3 text-[32px] font-semibold leading-none text-(--text)">
              {displayTotalTokens.toLocaleString()}
            </p>
            <p className="mt-1 text-[13px] text-(--muted)">
              tokens sent now, estimated · {schemeName}
            </p>
            <p className="mt-1 text-[12px] leading-snug text-(--muted)">
              Counts system prompt, description, personality, scenario, active
              lorebook, example dialogue, post-history instructions, the depth
              prompt when set, and the first message. Creator notes and
              alternate greetings are not sent.
            </p>
            <div className="mt-3 flex h-2 gap-[2px] overflow-hidden rounded-full bg-(--surface)" aria-hidden="true">
              {sections.map((sec, i) => (
                <div
                  key={sec.id}
                  style={{ flexGrow: sec.tokens, flexBasis: 0, backgroundColor: barColors[i % barColors.length] }}
                />
              ))}
            </div>
          </div>

          <div className="px-4 pt-3">
            <ReportShell
              title="Live payload breakdown"
              summary={`${displayTotalTokens.toLocaleString()} tokens · ${lorebookEntriesTriggered} lorebook triggered · ${evictedLorebookDetails.length} evicted${depthPrompt ? ' · depth prompt set' : ''}`}
              copyText={payloadCopyText}
            >
              <div className="space-y-3 text-sm text-(--text)">
                <p>{displayTotalTokens.toLocaleString()} tokens sent now, estimated · {sent.alwaysOnTokens} always-on · {sent.firstMesTokens} first message</p>
                <ul className="space-y-1">
                  {sections.map((sec) => (
                    <li key={sec.id} className="flex justify-between gap-3 border-b border-(--line) py-1">
                      <span>{sec.id === 'lorebook' ? 'Lorebook, active' : sec.title}</span>
                      <span className="shrink-0 text-(--muted)">{sec.tokens} tok</span>
                    </li>
                  ))}
                </ul>
                {depthPrompt && (
                  <div>
                    <h4 className="font-semibold">Depth prompt (depth {depthPrompt.depth})</h4>
                    <p className="whitespace-pre-wrap text-(--muted)">{depthPrompt.prompt}</p>
                  </div>
                )}
                {triggeredLorebookDetails.length > 0 && (
                  <div>
                    <h4 className="font-semibold">Triggered lorebook entries</h4>
                    {triggeredLorebookDetails.map((det, idx) => (
                      <div key={idx} className="border-b border-(--line) py-2">
                        <p className="font-semibold">{det.comment} <span className="font-normal text-(--muted)">· {det.tokens} tok · keys: {det.key}</span></p>
                        <p className="whitespace-pre-wrap font-mono text-xs text-(--muted)">{det.content}</p>
                      </div>
                    ))}
                  </div>
                )}
                {(
                  <div>
                    <h4 className="font-semibold">Evicted ({evictedLorebookDetails.length}){evictedLorebookDetails.length > 0 ? ' — by lorebook token budget (not sent)' : ' — none displaced by token budget or first-message scan'}</h4>
                    {evictedLorebookDetails.map((det, idx) => (
                      <div key={idx} className="border-b border-(--line) py-2">
                        <p className="font-semibold">{det.comment} <span className="rounded border border-(--line) px-1 text-xs">Evicted</span> <span className="font-normal text-(--muted)">· {det.tokens} tok · keys: {det.key}</span></p>
                        <p className="whitespace-pre-wrap font-mono text-xs text-(--muted)">{det.content}</p>
                      </div>
                    ))}
                  </div>
                )}
                <div>
                  <h4 className="font-semibold">Assembled system prompt</h4>
                  <pre className="whitespace-pre-wrap font-mono text-xs text-(--muted)">{assembledPrompt || '(empty)'}</pre>
                </div>
              </div>
            </ReportShell>
          </div>

          <div className="mt-3">
            {sections.map((sec, i) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => openSection(sec.id)}
                className="flex min-h-14 w-full items-center gap-3 border-b border-(--line) px-4 py-2 text-left touch-fast"
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: barColors[i % barColors.length] }}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold leading-tight text-(--text)">
                    {sec.id === 'lorebook' ? 'Lorebook, active' : sec.title}
                  </span>
                  <span className="block truncate text-[13px] leading-tight text-(--muted)">
                    {sec.id === 'lorebook'
                      ? `${lorebookEntriesTriggered} ${lorebookEntriesTriggered === 1 ? 'entry' : 'entries'} triggered`
                      : sec.id === 'depth_prompt'
                        ? `extensions.depth_prompt · depth ${depthPrompt?.depth ?? 4} · ${sec.content.replace(/\s+/g, ' ')}`
                        : sec.content.trim()
                        ? sec.content.replace(/\s+/g, ' ')
                        : 'Empty'}
                  </span>
                </span>
                <span className="shrink-0 text-[13px] text-(--muted)">{sec.tokens} tok</span>
                <ChevronRight className="h-5 w-5 shrink-0 text-(--muted)" aria-hidden="true" />
              </button>
            ))}
          </div>

          <div className="space-y-3 px-4 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="payload-sample-input" className="flex items-center gap-2 text-sm font-semibold text-(--text)">
                <Zap className="h-4 w-4 text-(--accent)" />
                Sample User Prompt / Trigger Test
              </label>
              {lorebookEntriesTriggered > 0 && (
                <span className="flex items-center gap-1 rounded-full border border-(--line) bg-(--surface) px-2 py-0.5 text-xs text-(--text)">
                  <CheckCircle2 className="h-3.5 w-3.5 text-(--accent)" /> {lorebookEntriesTriggered} lorebook {lorebookEntriesTriggered === 1 ? 'entry' : 'entries'} activated
                </span>
              )}
            </div>
            <p className="text-[13px] text-(--muted)">
              Enter sample user input to test how lorebook keys trigger and inject into the prompt footprint.
            </p>
            <input
              id="payload-sample-input"
              type="text"
              placeholder="Type or paste sample user message to test keyword activation (e.g. 'Tell me about the magic dragon in the forest')..."
              value={sampleUserInput}
              onChange={(e) => setSampleUserInput(e.target.value)}
              className="min-h-11 w-full rounded-[10px] border border-(--line) bg-(--surface) px-3 py-2.5 text-base text-(--text) placeholder:text-(--muted) focus:outline-none"
            />

            {triggeredLorebookDetails.length > 0 && (
              <div className="space-y-2 border-t border-(--line) pt-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-(--muted)">
                  Triggered Lorebook Content ({triggeredLorebookDetails.length})
                </span>
                {triggeredLorebookDetails.map((det, idx) => (
                  <div key={idx} className="space-y-1 rounded-xl border border-(--line) bg-(--surface) p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-(--text)">{det.comment}</span>
                      <div className="flex items-center gap-2 font-mono text-[10px] text-(--muted)">
                        <span>Keys: <span className="text-(--accent)">{det.key}</span></span>
                        <span className="rounded border border-(--line) bg-(--bg) px-1.5 py-0.5">{det.tokens} tokens</span>
                      </div>
                    </div>
                    <p className="line-clamp-3 font-mono text-[11px] leading-relaxed text-(--muted)">{det.content}</p>
                  </div>
                ))}
              </div>
            )}

            {(
              <div className="space-y-2 border-t border-(--line) pt-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-(--muted)">
                  Evicted ({evictedLorebookDetails.length}){evictedLorebookDetails.length > 0 ? ' — by lorebook token budget, not sent' : ' — none displaced'}
                </span>
                {evictedLorebookDetails.map((det, idx) => (
                  <div key={idx} className="space-y-1 rounded-xl border border-dashed border-(--line) bg-(--surface) p-3 text-xs opacity-80">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-(--text)">{det.comment}</span>
                      <div className="flex items-center gap-2 font-mono text-[10px] text-(--muted)">
                        <span className="rounded border border-(--line) bg-(--bg) px-1.5 py-0.5">Evicted</span>
                        <span>Keys: <span className="text-(--accent)">{det.key}</span></span>
                        <span className="rounded border border-(--line) bg-(--bg) px-1.5 py-0.5">{det.tokens} tokens</span>
                      </div>
                    </div>
                    <p className="line-clamp-3 font-mono text-[11px] leading-relaxed text-(--muted)">{det.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Assembled prompt pane */}
      <section aria-label="Assembled system prompt" className="flex min-w-0 flex-col pb-[calc(72px+env(safe-area-inset-bottom,0px))] md:col-start-2 md:row-start-1 md:row-span-2 md:min-h-0 md:pb-0">
        <div className="flex min-h-[52px] shrink-0 items-center gap-2 border-b border-(--line) px-4">
          <Bot className="h-4 w-4 text-(--muted)" aria-hidden="true" />
          <h3 className="flex-1 text-[15px] font-semibold text-(--text)">Assembled System Prompt</h3>
          <span className="rounded-full border border-(--line) bg-(--surface) px-2 py-0.5 text-xs text-(--muted)">
            Read-only Preview
          </span>
        </div>
        <div className="custom-scrollbar m-3 min-h-[320px] flex-1 overflow-y-auto whitespace-pre-wrap rounded-[10px] border border-(--line) bg-(--surface) p-4 font-mono text-xs leading-relaxed text-(--text) md:min-h-0">
          {assembledPrompt || <span className="italic text-(--muted)">The assembled system prompt is empty.</span>}
        </div>
      </section>

      {/* Inspector (desktop): same totals and rows as the list column */}
      <aside
        aria-label="Prompt inspector"
        className="hidden min-h-0 overflow-y-auto border-l border-(--line) p-4 xl:col-start-3 xl:row-start-1 xl:row-span-2 xl:block"
      >
        <p className="text-[32px] font-semibold leading-none text-(--text)">
          {displayTotalTokens.toLocaleString()}
        </p>
        <p className="mt-1 text-[13px] text-(--muted)">
          tokens sent now, estimated · {schemeName}
        </p>
        <div className="mt-3 flex h-2 gap-[2px] overflow-hidden rounded-full bg-(--surface)" aria-hidden="true">
          {sections.map((sec, i) => (
            <div
              key={sec.id}
              style={{ flexGrow: sec.tokens, flexBasis: 0, backgroundColor: barColors[i % barColors.length] }}
            />
          ))}
        </div>
        <div className="mt-4">
          {sections.map((sec, i) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => openSection(sec.id)}
              className="flex min-h-11 w-full items-center gap-2.5 border-b border-(--line) py-1.5 text-left touch-fast last:border-b-0"
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: barColors[i % barColors.length] }}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate text-sm text-(--text)">
                {sec.id === 'lorebook' ? 'Lorebook, active' : sec.title}
              </span>
              <span className="shrink-0 text-[13px] text-(--muted)">{sec.tokens} tok</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-[13px] text-(--muted)">
          {lorebookEntriesTriggered} lorebook {lorebookEntriesTriggered === 1 ? 'entry' : 'entries'} triggered by the sample input.
        </p>
        <div className="mt-5 border-t border-(--line) pt-2">
          {[
            {
              label: 'Test chat',
              icon: <MessageSquare className="h-4 w-4 shrink-0 text-(--accent)" />,
              onSelect: () => setChatPreviewOpen(true),
            },
            {
              label: 'Open Lorebook',
              icon: <BookOpen className="h-4 w-4 shrink-0 text-(--accent)" />,
              onSelect: () => setActiveTab('lorebook'),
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
      </div>
    </div>
  );
};
