import type { LorebookEntry } from '../schemas/cardSchema';
export function lorebookEntryTitle(entry: Pick<LorebookEntry, 'name' | 'comment' | 'keys'>): string {
  return entry.name?.trim() || entry.comment?.trim() || (entry.keys?.filter(Boolean).join(', ') || 'Untitled entry');
}
export function depthPromptOf(data: { extensions?: Record<string, unknown> }): { prompt: string; depth: number } | null {
  const raw = data.extensions?.depth_prompt;
  if (!raw) return null;
  if (typeof raw === 'string') return raw.trim() ? { prompt: raw, depth: 4 } : null;
  if (typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const prompt = typeof o.prompt === 'string' ? o.prompt : '';
    if (!prompt.trim()) return null;
    return { prompt, depth: typeof o.depth === 'number' ? o.depth : 4 };
  }
  return null;
}
