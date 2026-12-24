import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// ZIP backup/restore, CharX import and bulk ZIP export lazy-load jszip.
// The chunk must be in the Workbox precache or those paths fail offline
// with "Failed to fetch dynamically imported module".
describe('offline ZIP chunk precache', () => {
  const vite = readFileSync('vite.config.ts', 'utf8');
  const globIgnores = vite.match(/globIgnores:\s*\[([^\]]*)\]/)?.[1] ?? '';

  it('does not exclude vendor-jszip from the precache', () => {
    expect(globIgnores).not.toContain('vendor-jszip');
  });

  it('still excludes the heavy optional genai/tokenizer chunks and screenshots', () => {
    expect(globIgnores).toContain('vendor-genai');
    expect(globIgnores).toContain('vendor-tokenizer');
    expect(globIgnores).toContain('screenshots/**');
  });

  it('still splits jszip into its own vendor chunk', () => {
    expect(vite).toContain("return 'vendor-jszip'");
  });
});
