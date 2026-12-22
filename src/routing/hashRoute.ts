import type { TabType } from '../store/useCardStore';

/**
 * Hash-based routes. Hash routing needs no hosting rewrite (the Vercel project
 * has none, so path URLs such as /studio/x would 404 on refresh).
 *
 *   #/library
 *   #/forge[/<cardUuid>[/details[/<field-or-section>]|lorebook|prompt|assist]]
 *
 * The optional Details segment names the field or section open in the
 * editor pane, so the full-screen phone editor owns a history entry and
 * Back returns to Details instead of leaving the Forge.
 *   #/test[/<cardUuid>[/stress|enhancer]]
 *   #/settings[/<section>]
 *
 * The optional Settings segment names the section open on phone, so it
 * owns a history entry and Back returns to the section list.
 */
export interface Route {
  tab: TabType;
  /** null means "do not change the active card". */
  cardUuid: string | null;
  /**
   * Field open in the Details editor pane (a field key, or
   * 'section:<key>' for a Details section screen). Absent = none open.
   */
  editorField?: string | null;
  /** Settings section open on phone. Absent = the section list. */
  settingsSection?: string | null;
}

export const SETTINGS_SECTION_KEYS = [
  'appearance',
  'connections',
  'security',
  'usage',
  'backup',
  'app',
] as const;

export const EDITOR_FIELD_KEYS = [
  'name',
  'description',
  'personality',
  'scenario',
  'first_mes',
  'mes_example',
  'system_prompt',
  'post_history_instructions',
  'creator_notes',
] as const;

export const DETAILS_SECTION_KEYS = [
  'health',
  'greetings',
  'lorebook',
  'assets',
  'snapshots',
  'relationships',
  'info',
  'cover',
] as const;

export type Section = 'library' | 'forge' | 'test' | 'settings';

const FORGE_SEGMENTS: Record<string, TabType> = {
  details: 'editor',
  lorebook: 'lorebook',
  prompt: 'payload',
  assist: 'assistant',
};
const TEST_SEGMENTS: Record<string, TabType> = {
  stress: 'crucible',
  enhancer: 'enhancer',
};

const invert = (m: Record<string, TabType>) =>
  Object.fromEntries(Object.entries(m).map(([k, v]) => [v, k])) as Record<string, string>;
const FORGE_BY_TAB = invert(FORGE_SEGMENTS);
const TEST_BY_TAB = invert(TEST_SEGMENTS);

const UUID_RE = /^[A-Za-z0-9._-]{1,128}$/;

export function sectionOf(tab: TabType): Section {
  if (tab === 'gallery') return 'library';
  if (tab === 'settings') return 'settings';
  if (tab in TEST_BY_TAB) return 'test';
  return 'forge';
}

/** Returns null for an empty or unrecognised hash. */
export function parseHash(hash: string): Route | null {
  const parts = hash.replace(/^#/, '').split('/').filter(Boolean);
  if (parts.length === 0) return null;
  const [head, uuid, seg, ...rest] = parts;
  if (rest.length > 1) return null;

  if (head === 'library') return parts.length === 1 ? { tab: 'gallery', cardUuid: null } : null;
  if (head === 'settings') {
    if (parts.length === 1) return { tab: 'settings', cardUuid: null, settingsSection: null };
    if (parts.length === 2 && (SETTINGS_SECTION_KEYS as readonly string[]).includes(parts[1])) {
      return { tab: 'settings', cardUuid: null, settingsSection: parts[1] };
    }
    return null;
  }

  if (head === 'forge' || head === 'test') {
    if (uuid !== undefined && !UUID_RE.test(uuid)) return null;
    const table = head === 'forge' ? FORGE_SEGMENTS : TEST_SEGMENTS;
    const fallback: TabType = head === 'forge' ? 'editor' : 'crucible';
    if (seg !== undefined && !(seg in table)) return null;
    if (rest.length === 1) {
      if (head !== 'forge' || seg !== 'details' || uuid === undefined) return null;
      const pane = rest[0];
      if ((EDITOR_FIELD_KEYS as readonly string[]).includes(pane)) {
        return { tab: 'editor', cardUuid: uuid, editorField: pane };
      }
      if ((DETAILS_SECTION_KEYS as readonly string[]).includes(pane)) {
        return { tab: 'editor', cardUuid: uuid, editorField: `section:${pane}` };
      }
      return null;
    }
    return { tab: seg !== undefined ? table[seg] : fallback, cardUuid: uuid ?? null };
  }
  return null;
}

export function serializeRoute(route: Route): string {
  const section = sectionOf(route.tab);
  if (section === 'library') return '#/library';
  if (section === 'settings') {
    return route.settingsSection ? `#/settings/${route.settingsSection}` : '#/settings';
  }
  const base = section === 'forge' ? '#/forge' : '#/test';
  if (!route.cardUuid) return base;
  const seg = section === 'forge' ? FORGE_BY_TAB[route.tab] : TEST_BY_TAB[route.tab];
  const pane =
    route.tab === 'editor' && route.editorField
      ? `/${route.editorField.replace(/^section:/, '')}`
      : '';
  return `${base}/${route.cardUuid}/${seg}${pane}`;
}
