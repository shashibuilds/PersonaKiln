// @vitest-environment jsdom
import '../test/setup';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const STATIC_VENDOR_IMPORT =
  /^\s*import\s+(?:[^'";]*\s+from\s+)?['"](?:gpt-tokenizer|@google\/genai)['"]/m;

describe('lazy tokenizer and GenAI SDK loading', () => {
  it('tokenizer.ts and llmAdapter.ts have no static vendor imports', () => {
    for (const file of ['src/utils/tokenizer.ts', 'src/services/llmAdapter.ts']) {
      const source = readFileSync(join(process.cwd(), file), 'utf8');
      expect(source, file).not.toMatch(STATIC_VENDOR_IMPORT);
    }
  });

  it('countTokens falls back to char ratio, then switches to exact once loaded', async () => {
    vi.resetModules();
    const tok = await import('../src/utils/tokenizer');
    const text = 'hello world '.repeat(20);
    const fallback = Math.ceil(text.length / 4);

    const listener = vi.fn();
    const unsubscribe = tok.subscribeTokenizer(listener);
    const versionBefore = tok.getTokenizerVersion();

    // Encoder not loaded yet: synchronous char-ratio estimate.
    expect(tok.countTokens(text, false, 'openai')).toBe(fallback);
    // Char-ratio providers keep their behaviour regardless of load state.
    expect(tok.countTokens(text, false, 'anthropic')).toBe(Math.ceil(text.length / 3.5));

    await expect(tok.ensureTokenizerLoaded()).resolves.toBe(true);

    // Subscribers are notified so token displays re-render with exact counts.
    expect(listener).toHaveBeenCalled();
    expect(tok.getTokenizerVersion()).toBeGreaterThan(versionBefore);
    unsubscribe();

    // Exact cl100k count now, and the earlier fallback was not cached
    // under the exact key (otherwise this would still return the fallback).
    const exact = tok.countTokens(text, false, 'openai');
    expect(exact).toBe(41);
    expect(exact).not.toBe(fallback);
    expect(tok.countTokens(text, false, 'openai')).toBe(exact);
    expect(tok.countTokens(text, false, 'anthropic')).toBe(Math.ceil(text.length / 3.5));
  });
});
