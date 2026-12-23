import type { CharacterCardV3 } from '../schemas/cardSchema';
import { buildExampleDialogueBlock } from '../services/conversationEngine';
import { resolveMacros } from './macroParser';
import { scanLorebook } from './lorebookScan';
import { countTokens } from './tokenizer';
import { depthPromptOf, lorebookEntryTitle } from './lorebookTitles';

/**
 * The one definition of "tokens sent now" for a single card, used by the
 * Forge header, the desktop inspector, the Details token budget and the
 * Prompt tab, so every surface shows the same number and the Prompt rows
 * add up to it.
 *
 * Counted as sent (mirrors buildSystemPrompt in conversationEngine, plus
 * the initial greeting that sits in the chat history):
 *   system prompt, description, personality, scenario, active lorebook
 *   entries (constant, plus any triggered by the Prompt tab's sample
 *   input), example dialogue, post-history instructions, first message.
 * Not counted: creator notes, alternate/group greetings (only the chosen
 * greeting is sent), name/tags/metadata, relationships and group-scene
 * text (single-card view).
 */
export interface SentPromptPart {
  id: string;
  title: string;
  content: string;
  tokens: number;
}

export interface SentPrompt {
  parts: SentPromptPart[];
  totalTokens: number;
  /** System-prompt parts joined, as assembled for the model. */
  assembledPrompt: string;
  lorebookEntriesTriggered: number;
  triggeredLorebookDetails: Array<{ key: string; comment: string; content: string; tokens: number }>;
  evictedLorebookDetails: Array<{ key: string; comment: string; content: string; tokens: number }>;
  alwaysOnTokens: number;
  firstMesTokens: number;
}

export function buildSentPrompt(
  d: CharacterCardV3['data'],
  provider?: string,
  sampleUserInput = ''
): SentPrompt {
  const userName = 'User';
  const transcriptMessages = [d.first_mes || '', ...(sampleUserInput.trim() ? [sampleUserInput.trim()] : [])].filter(Boolean);

  let lorebookSystemText = '';
  let lorebookEntriesTriggered = 0;
  let triggeredLorebookDetails: SentPrompt['triggeredLorebookDetails'] = [];
  let evictedLorebookDetails: SentPrompt['evictedLorebookDetails'] = [];

  if (d.character_book) {
    const scan = scanLorebook(d.character_book, transcriptMessages);
    const activeResults = scan.activatedEntries;
    evictedLorebookDetails = scan.evictedEntries.map((r) => ({ key: [...r.matchedPrimaryKeys, ...r.matchedSecondaryKeys].join(', ') || 'constant', comment: lorebookEntryTitle(r.entry), content: r.cleanContent, tokens: countTokens(r.cleanContent, true, provider) }));
    if (activeResults.length > 0) {
      triggeredLorebookDetails = activeResults.map((r) => {
        const allMatchedKeys = [...r.matchedPrimaryKeys, ...r.matchedSecondaryKeys];
        return {
          key: allMatchedKeys.join(', ') || 'constant',
          comment: lorebookEntryTitle(r.entry),
          content: r.cleanContent,
          tokens: countTokens(r.cleanContent, true, provider),
        };
      });
      lorebookSystemText = activeResults.map((r) => r.cleanContent).join('\n\n');
      lorebookEntriesTriggered = activeResults.length;
    }
  }

  const rawParts: Array<{ id: string; title: string; content: string }> = [
    {
      id: 'system_prompt',
      title: 'System Prompt',
      content: resolveMacros(d.system_prompt || '', { charName: d.name, userName }),
    },
    {
      id: 'description',
      title: 'Description',
      content: d.description
        ? resolveMacros(`Description: ${d.description}`, { charName: d.name, userName })
        : '',
    },
    {
      id: 'personality',
      title: 'Personality',
      content: d.personality
        ? resolveMacros(`Personality: ${d.personality}`, { charName: d.name, userName })
        : '',
    },
    {
      id: 'scenario',
      title: 'Scenario',
      content: d.scenario
        ? resolveMacros(`Scenario: ${d.scenario}`, { charName: d.name, userName })
        : '',
    },
    {
      id: 'lorebook',
      title: 'Lorebook (Active)',
      content: lorebookSystemText
        ? resolveMacros(`[Lorebook Information]\n${lorebookSystemText}`, {
            charName: d.name,
            userName,
          })
        : '',
    },
    {
      id: 'mes_example',
      title: 'Example dialogue',
      content: resolveMacros(buildExampleDialogueBlock(d.mes_example), {
        charName: d.name,
        userName,
      }),
    },
    {
      id: 'post_history',
      title: 'Post-History',
      content: d.post_history_instructions
        ? resolveMacros(d.post_history_instructions, { charName: d.name, userName })
        : '',
    },
    {
      id: 'depth_prompt',
      title: 'Depth prompt',
      content: depthPromptOf(d) ? resolveMacros(depthPromptOf(d)!.prompt, { charName: d.name, userName }) : '',
    },
    {
      id: 'first_mes',
      title: 'First message',
      content: d.first_mes ? resolveMacros(d.first_mes, { charName: d.name, userName }) : '',
    },
  ];

  const parts = rawParts.filter((part) => part.id !== 'depth_prompt' || part.content).map((part) => ({
    ...part,
    tokens: countTokens(part.content, true, provider),
  }));
  const totalTokens = parts.reduce((sum, part) => sum + part.tokens, 0);
  // The greeting travels as a chat message, not inside the system prompt.
  const assembledPrompt = parts
    .filter((part) => part.id !== 'first_mes' && part.id !== 'depth_prompt')
    .map((part) => part.content)
    .filter(Boolean)
    .join('\n\n');

  return {
    parts,
    totalTokens,
    assembledPrompt,
    lorebookEntriesTriggered,
    triggeredLorebookDetails,
    evictedLorebookDetails,
    firstMesTokens: parts.find((x) => x.id === 'first_mes')?.tokens ?? 0,
    alwaysOnTokens: totalTokens - (parts.find((x) => x.id === 'first_mes')?.tokens ?? 0),
  };
}
