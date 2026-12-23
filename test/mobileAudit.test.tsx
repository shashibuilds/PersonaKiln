// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ReportShell } from '../src/components/ReportShell';
import { classifyImportMessages } from '../src/utils/importReport';
import { lorebookEntryTitle } from '../src/utils/lorebookTitles';
import { buildSentPrompt } from '../src/utils/sentPrompt';
import { auditWritingQuality, applyWritingAutoFix } from '../src/utils/writingLint';
import type { CharacterCardV3 } from '../src/schemas/cardSchema';
import { convertV3ToV2, normalizeRawToV3Card } from '../src/io/converter';
import { readFileSync, readdirSync } from 'node:fs';

const card = (over: Partial<CharacterCardV3['data']> = {}): CharacterCardV3 => ({
  spec: 'chara_card_v3', spec_version: '3.0',
  data: { name: 'Samantha', description: 'A helper.', personality: '', scenario: '', first_mes: 'samantha speaking. Hello there, traveller, come in and sit by the fire a while.', mes_example: '', creator_notes: '<style>@import url(x);</style>', system_prompt: '', post_history_instructions: '', alternate_greetings: [], tags: [], creator: '', character_version: '1', extensions: { depth_prompt: { prompt: 'Remember { {{user}} }', depth: 1 } },
    character_book: { name: 'Book', scan_depth: 5, token_budget: 50000, recursive_scanning: true, extensions: {}, entries: [
      { keys: ['fire'], content: 'Fire lore '.repeat(20), extensions: {}, enabled: true, insertion_order: 1, name: 'Fire Entry', comment: 'Fire comment', position: '', exclude_recursion: true },
    ] }, ...over },
} as unknown as CharacterCardV3);

describe('mobile audit', () => {
  it('ReportShell copy + expand + fallback', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    Object.assign(navigator, { clipboard: { writeText } });
    render(<ReportShell title="Audit" summary="2 warnings" copyText={'# Audit\n- one'}><p>Detail body</p></ReportShell>);
    fireEvent.click(screen.getByRole('button', { name: /copy audit/i }));
    expect(await screen.findByDisplayValue(/# Audit/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /expand audit/i }));
    expect(screen.getByRole('dialog', { name: /audit/i })).toBeTruthy();
    expect(screen.getByText('Detail body')).toBeTruthy();
  });
  it('classifies routine defaults vs warnings', () => {
    const r = classifyImportMessages(['nickname defaulted to default value','creation_date defaulted to default value','use_regex defaulted','Parse error: bad png','missing greeting']);
    expect(r.details.length).toBe(3); expect(r.warnings.length).toBe(2);
    expect(r.details.join(' ')).toMatch(/left unset/);
  });
  it('lorebook title fallback', () => {
    expect(lorebookEntryTitle({ name: 'N', comment: 'C', keys: ['k'] } as never)).toBe('N');
    expect(lorebookEntryTitle({ comment: 'C', keys: ['k'] } as never)).toBe('C');
    expect(lorebookEntryTitle({ keys: ['k1','k2'] } as never)).toBe('k1, k2');
  });
  it('Forge prompt scan includes first_mes, depth_prompt counted, evicted labelled', () => {
    const p = buildSentPrompt(card().data);
    expect(p.lorebookEntriesTriggered).toBe(1);
    expect(p.parts.some((x) => x.id === 'depth_prompt' && x.tokens > 0)).toBe(true);
    expect(p.evictedLorebookDetails).toBeDefined();
  });
  it('preflight structural checks + case guard', () => {
    const r = auditWritingQuality(card());
    const ids = r.issues.map((i) => i.id);
    expect(ids).toContain('unescaped_macro_braces');
    expect(ids).toContain('lorebook_blank_position');
    expect(ids).toContain('lorebook_extreme_budget');
    expect(ids).toContain('creator_notes_raw_html');
    expect(ids).toContain('empty_mes_example');
    expect(ids).toContain('first_mes_lorebook_self_trigger');
    const issue = r.issues.find((i) => i.id === 'hardcoded_name_first_mes')!;
    expect(issue.autoFixAvailable).toBeFalsy();
    const fixed = applyWritingAutoFix(card(), issue);
    expect(fixed.data.first_mes).toContain('samantha speaking');
  });
  it('depth_prompt/extensions round-trip + creator_notes stays plain text', () => {
    const c = card(); (c.data.extensions as Record<string, unknown>).chub = { id: 7 };
    const v2 = convertV3ToV2(c);
    const back = normalizeRawToV3Card(JSON.parse(JSON.stringify(v2)));
    expect(back.card.data.extensions.depth_prompt).toEqual({ prompt: 'Remember { {{user}} }', depth: 1 });
    expect(back.card.data.creator_notes).toContain('<style>');
    const src = readdirSync('src/components').filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(`src/components/${f}`, 'utf8')).join('');
    expect(src).not.toContain('dangerouslySetInnerHTML');
  });
});
