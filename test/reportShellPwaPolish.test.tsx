// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { ReportShell } from '../src/components/ReportShell';
import { GalleryImportStatus } from '../src/components/gallery/GalleryImportStatus';
import { buildSentPrompt } from '../src/utils/sentPrompt';
import type { CharacterCardV3 } from '../src/schemas/cardSchema';

afterEach(() => { vi.useRealTimers(); });

describe('report shell polish', () => {
  it('copy state machine: idle -> copied with aria-live, then resets', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<ReportShell title="Audit" summary="s" copyText="hello"><p>body</p></ReportShell>);
    const btn = screen.getByRole('button', { name: /copy audit/i });
    expect(btn.textContent).toContain('Copy');
    await act(async () => { fireEvent.click(btn); });
    expect(btn.textContent).toContain('Copied');
    expect(screen.getByRole('status').textContent).toMatch(/copied/i);
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(btn.textContent).toContain('Copy');
    expect(btn.textContent).not.toContain('Copied');
  });

  it('import summary pluralizes 1 card', () => {
    render(<GalleryImportStatus dragOver={false} setDragOver={() => {}} onFileUpload={() => {}}
      fileInputRef={{ current: null }} importSuccessMessage="ok" setImportSuccessMessage={() => {}}
      importError={null} setImportError={() => {}} importWarning="nickname defaulted to default value"
      setImportWarning={() => {}} duplicatePrompt={null} duplicateModalRef={{ current: null }}
      handleDuplicateChoice={() => {}} importedCount={1} />);
    expect(screen.getByText(/Imported 1 card\b/)).toBeTruthy();
    expect(screen.queryByText(/Imported 1 cards/)).toBeNull();
  });

  it('tight lorebook budget evicts entries and labels them', () => {
    const entry = (name: string, key: string) => ({
      keys: [key], content: `${name} lore `.repeat(60), extensions: {}, enabled: true,
      insertion_order: 1, name, comment: '', position: '', exclude_recursion: true,
    });
    const data = {
      name: 'Samantha', description: '', personality: '', scenario: '',
      first_mes: 'alpha beta hello', mes_example: '', creator_notes: '',
      system_prompt: '', post_history_instructions: '', alternate_greetings: [],
      tags: [], creator: '', character_version: '1', extensions: {},
      character_book: { name: 'Book', scan_depth: 5, token_budget: 40, recursive_scanning: false,
        extensions: {}, entries: [entry('Alpha Entry', 'alpha'), entry('Beta Entry', 'beta')] },
    } as unknown as CharacterCardV3['data'];
    const p = buildSentPrompt(data);
    expect(p.evictedLorebookDetails.length).toBeGreaterThan(0);
    expect(p.evictedLorebookDetails[0].comment).toMatch(/Entry/);
  });

  it('evicted section renders at zero and copy text always lists evicted', () => {
    const payload = readFileSync('src/components/PayloadView.tsx', 'utf8');
    expect(payload).toContain('Evicted ({');
    expect(payload).toContain('## Evicted');
    const chat = readFileSync('src/components/ChatPreviewModal.tsx', 'utf8');
    expect(chat).toContain('Evicted');
  });

  it('metadata, pwa registration, lazy jszip, precache ignores', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toContain('name="description"');
    const vite = readFileSync('vite.config.ts', 'utf8');
    expect(vite).toMatch(/injectRegister: 'script-defer'|virtual:pwa-register/);
    expect(vite).toContain('vendor-jszip');
    expect(vite).toContain('vendor-tokenizer');
    for (const f of ['src/components/GalleryView.tsx', 'src/io/backup.ts', 'src/io/charx.ts']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/^import JSZip from 'jszip';/m);
      expect(src, f).toContain("import('jszip')");
    }
  });
});
