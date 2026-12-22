import React, { useState, useMemo, useEffect } from 'react';
import { useCardStore } from '../store/useCardStore';
import { countTokens, countTokensAsync, getTokenSchemeName } from '../utils/tokenizer';
import { resolveMacros } from '../utils/macroParser';
import { scanLorebook } from '../utils/lorebookScan';
import { FlaskConical, FileText, Bot, ScrollText, GitPullRequest, Search, Zap, CheckCircle2, ChevronRight } from 'lucide-react';
import { ContextBar } from './ContextBar';

export const PayloadView: React.FC = () => {
  const { activeCard, activeCardRecord, profiles, activeProfileUuid, setActiveTab, setEditorField } = useCardStore();
  const activeProfile = profiles.find((p) => p.uuid === activeProfileUuid);
  const provider = activeProfile?.provider;

  const d = activeCard?.data;

  // Interactive sample user input for testing lorebook triggers
  const [sampleUserInput, setSampleUserInput] = useState<string>('');
  const [exactTokens, setExactTokens] = useState<number | null>(null);

  const {
    sections,
    totalTokens,
    lorebookEntriesTriggered,
    triggeredLorebookDetails,
  } = useMemo(() => {
    if (!d) return { sections: [], totalTokens: 0, lorebookEntriesTriggered: 0, triggeredLorebookDetails: [] };

    const userName = 'User';
    const transcriptMessages = sampleUserInput.trim() ? [sampleUserInput.trim()] : [];

    let lorebookSystemText = '';
    let lorebookEntriesTriggered = 0;
    let triggeredLorebookDetails: Array<{ key: string; comment: string; content: string; tokens: number }> = [];
    
    if (d.character_book) {
      const activeResults = scanLorebook(d.character_book, transcriptMessages).activatedEntries;
      if (activeResults.length > 0) {
        const systemEntries: string[] = [];
        triggeredLorebookDetails = activeResults.map((r) => {
          const entryTokens = countTokens(r.cleanContent, true, provider);
          systemEntries.push(r.cleanContent);
          const allMatchedKeys = [...r.matchedPrimaryKeys, ...r.matchedSecondaryKeys];
          return {
            key: allMatchedKeys.join(', ') || 'constant',
            comment: r.entry.comment || 'Lorebook Entry',
            content: r.cleanContent,
            tokens: entryTokens,
          };
        });

        if (systemEntries.length > 0) {
          lorebookSystemText = systemEntries.join('\n\n');
        }
        lorebookEntriesTriggered = activeResults.length;
      }
    }

    const sectionsData = [
      { id: 'system_prompt', title: 'System Prompt', content: resolveMacros(d.system_prompt || '', { charName: d.name, userName }), icon: <Bot className="w-4 h-4" /> },
      { id: 'description', title: 'Description', content: d.description ? resolveMacros(`Description: ${d.description}`, { charName: d.name, userName }) : '', icon: <FileText className="w-4 h-4" /> },
      { id: 'personality', title: 'Personality', content: d.personality ? resolveMacros(`Personality: ${d.personality}`, { charName: d.name, userName }) : '', icon: <FileText className="w-4 h-4" /> },
      { id: 'scenario', title: 'Scenario', content: d.scenario ? resolveMacros(`Scenario: ${d.scenario}`, { charName: d.name, userName }) : '', icon: <ScrollText className="w-4 h-4" /> },
      { id: 'lorebook', title: 'Lorebook (Active)', content: lorebookSystemText ? resolveMacros(`[Lorebook Information]\n${lorebookSystemText}`, { charName: d.name, userName }) : '', icon: <Search className="w-4 h-4" /> },
      { id: 'post_history', title: 'Post-History', content: d.post_history_instructions ? resolveMacros(d.post_history_instructions, { charName: d.name, userName }) : '', icon: <GitPullRequest className="w-4 h-4" /> },
    ];

    let runningTotal = 0;
    const finalSections = sectionsData.map((sec) => {
      const tokens = countTokens(sec.content, true, provider);
      runningTotal += tokens;
      return { ...sec, tokens };
    });

    return {
      sections: finalSections,
      totalTokens: runningTotal,
      lorebookEntriesTriggered,
      triggeredLorebookDetails,
    };
  }, [d, activeCardRecord, provider, sampleUserInput]);

  const assembledPrompt = sections
    .map((s) => s.content)
    .filter(Boolean)
    .join('\n\n');

  // Compute exact async token count when activeProfile is configured
  useEffect(() => {
    if (!assembledPrompt) return;
    let isCancelled = false;
    countTokensAsync(assembledPrompt, true, activeProfile).then((cnt) => {
      if (!isCancelled) {
        setExactTokens(cnt);
      }
    });
    return () => {
      isCancelled = true;
    };
  }, [assembledPrompt, activeProfile]);

  if (!d) {
    return (
      <div className="subview-container grid min-h-0 flex-1 md:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]">
        <div className="flex min-h-0 min-w-0 flex-col md:border-r md:border-(--line)">
          <ContextBar />
          <p className="p-6 text-[15px] text-(--muted)">
            Please select a character card to view the prompt payload.
          </p>
        </div>
        <div className="hidden md:block" />
      </div>
    );
  }

  const schemeName = getTokenSchemeName(provider);
  const displayTotalTokens = (assembledPrompt && exactTokens !== null) ? exactTokens : totalTokens;

  const barColors = ['#d0745c', '#d9ad4f', '#5fa77e', '#6c9bc7', '#9b7fc4', '#bd718f'];
  const fieldForSection: Record<string, string> = {
    system_prompt: 'system_prompt',
    description: 'description',
    personality: 'personality',
    scenario: 'scenario',
    post_history: 'post_history_instructions',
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
    <div className="subview-container grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[320px_minmax(0,1fr)] md:overflow-hidden xl:grid-cols-[340px_minmax(0,1fr)]">
      {/* List column: total, stacked bar, per-part rows, trigger test */}
      <div className="flex min-w-0 flex-col md:min-h-0 md:border-r md:border-(--line)">
        <ContextBar />
        <div className="pb-[calc(72px+env(safe-area-inset-bottom,0px))] md:min-h-0 md:flex-1 md:overflow-y-auto md:pb-4">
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
            <div className="mt-3 flex h-2 gap-[2px] overflow-hidden rounded-full bg-(--surface)" aria-hidden="true">
              {sections.map((sec, i) => (
                <div
                  key={sec.id}
                  style={{ flexGrow: sec.tokens, flexBasis: 0, backgroundColor: barColors[i % barColors.length] }}
                />
              ))}
            </div>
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
                <span className="flex items-center gap-1 rounded-full border border-emerald-800 bg-emerald-950 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" /> {lorebookEntriesTriggered} lorebook entry(ies) activated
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
                <span className="font-mono text-[10px] font-semibold uppercase text-(--muted)">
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
          </div>
        </div>
      </div>

      {/* Assembled prompt pane */}
      <section aria-label="Assembled system prompt" className="flex min-w-0 flex-col md:min-h-0">
        <div className="flex min-h-[52px] shrink-0 items-center gap-2 border-b border-(--line) px-4">
          <Bot className="h-4 w-4 text-(--muted)" aria-hidden="true" />
          <h3 className="flex-1 text-[15px] font-semibold text-(--text)">Assembled System Prompt</h3>
          <span className="rounded border border-(--line) bg-(--surface) px-2 py-0.5 font-mono text-[10px] text-(--muted)">
            Read-only Preview
          </span>
        </div>
        <div className="custom-scrollbar m-3 min-h-[320px] flex-1 overflow-y-auto whitespace-pre-wrap rounded-[10px] border border-(--line) bg-(--surface) p-4 font-mono text-xs leading-relaxed text-(--text) md:min-h-0">
          {assembledPrompt || <span className="italic text-(--muted)">The assembled system prompt is empty.</span>}
        </div>
      </section>
    </div>
  );
};
