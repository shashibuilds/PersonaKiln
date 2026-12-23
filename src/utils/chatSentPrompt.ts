import {
  buildSystemPrompt,
  type ChatMessage,
  type SceneCharacter,
} from '../services/conversationEngine';
import type { LorebookScanDebugInfo } from './lorebookScan';
import { countTokens } from './tokenizer';

/**
 * The exact prompt Chat Preview sends next for the primary character, and
 * its estimated token total: assembled system prompt (card fields, user
 * persona, system lorebook entries, example dialogue, post-history) plus
 * depth lorebook injections plus the transcript message texts exactly as
 * they travel. The greeting is part of the transcript, so the chosen
 * alternate greeting is what counts.
 */
export interface ChatSentPrompt {
  systemPrompt: string;
  depthInjections: { depth: number; content: string }[];
  lorebookDebug?: LorebookScanDebugInfo;
  totalTokens: number;
}

export function buildChatSentPrompt(
  sceneCharacters: SceneCharacter[],
  messages: ChatMessage[],
  userName: string,
  userPersonaDescription: string,
  provider?: string
): ChatSentPrompt | null {
  const primary = sceneCharacters[0];
  if (!primary) return null;
  const { systemPrompt, depthInjections, lorebookDebug } = buildSystemPrompt(
    primary,
    messages,
    sceneCharacters,
    userName,
    userPersonaDescription
  );
  const totalTokens =
    countTokens(systemPrompt, true, provider) +
    depthInjections.reduce(
      (sum, inj) => sum + countTokens(inj.content, true, provider),
      0
    ) +
    messages.reduce((sum, m) => sum + countTokens(m.text, true, provider), 0);
  return { systemPrompt, depthInjections, lorebookDebug, totalTokens };
}
