// @vitest-environment jsdom
import '../test/setup';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, renderHook, act } from '@testing-library/react';
import React from 'react';
import fs from 'fs';
import path from 'path';
import { GalleryView } from '../src/components/GalleryView';
import { useCardStore } from '../src/store/useCardStore';
import { db } from '../src/db';
import { useModalA11y } from '../src/hooks/useModalA11y';

describe('empty-state import parity', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await db.cards.clear();
    useCardStore.setState({ cards: [], isLoadingCards: false, searchQuery: '', selectedTag: null, selectedCardUuids: [] });
  });
  it('Import card opens the Add card sheet with every import source', async () => {
    render(<GalleryView />);
    fireEvent.click(await screen.findByRole('button', { name: 'Import card' }));
    expect(await screen.findByRole('button', { name: /Import file/ })).toBeDefined();
    expect(screen.getByRole('button', { name: /Paste text/ })).toBeDefined();
    expect(screen.getByRole('button', { name: /Add from link/ })).toBeDefined();
  });
});

describe('modal Escape stack', () => {
  it('only the topmost modal closes on Escape', () => {
    const lower = vi.fn();
    const upper = vi.fn();
    renderHook(() => useModalA11y(true, lower));
    renderHook(() => useModalA11y(true, upper));
    act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(upper).toHaveBeenCalledTimes(1);
    expect(lower).not.toHaveBeenCalled();
  });
});

describe('chat header profile label', () => {
  it('drops the Profile: prefix below 400px instead of truncating it', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../src/components/ChatPreviewModal.tsx'), 'utf8');
    expect(src).toMatch(/hidden min-\[400px\]:inline[^<]*>Profile:/);
  });
});

describe('PWA icons and manifest screenshots', () => {
  it('icons regenerate from the forge-mark SVGs at build time', () => {
    // PNGs are build artifacts of scripts/generate-pwa-icons.js (prebuild),
    // so the SVG sources are the single source of truth.
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../package.json'), 'utf8'));
    expect(pkg.scripts.prebuild).toContain('generate-pwa-icons');
    const script = fs.readFileSync(path.resolve(__dirname, '../scripts/generate-pwa-icons.js'), 'utf8');
    for (const f of ['pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-192x192.png', 'pwa-maskable-512x512.png', 'apple-touch-icon.png', 'favicon.png', 'brand_logo.png']) {
      expect(script).toContain(f);
    }
    expect(script).toContain('generateIcon(180');
    expect(script).toContain('generateIcon(64');
    const maskable = fs.readFileSync(path.resolve(__dirname, '../public/forge-mark-maskable.svg'), 'utf8');
    expect(maskable).toContain('scale(1.12)');
    expect(maskable).toContain('fill="#22211E"');
  });
  it('manifest config declares narrow and wide screenshots that exist', () => {
    const vite = fs.readFileSync(path.resolve(__dirname, '../vite.config.ts'), 'utf8');
    expect(vite).toContain('screenshots');
    expect(vite).toContain("form_factor: 'narrow'");
    expect(vite).toContain("form_factor: 'wide'");
    expect(vite).toContain("sizes: '390x844'");
    expect(vite).toContain("sizes: '1280x800'");
  });
  it('screenshots ship as base64 text decoded at build time', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../package.json'), 'utf8'));
    expect(pkg.scripts.prebuild).toContain('decode-screenshots');
    const script = fs.readFileSync(path.resolve(__dirname, '../scripts/decode-screenshots.js'), 'utf8');
    expect(script).toContain('public/screenshots');
    const cases: Array<[string, number, number]> = [
      ['library-mobile.png.b64', 390, 844],
      ['library-desktop.png.b64', 1280, 800],
    ];
    for (const [file, width, height] of cases) {
      const b64 = fs.readFileSync(path.resolve(__dirname, '../scripts/assets', file), 'utf8');
      const png = Buffer.from(b64.replace(/\s/g, ''), 'base64');
      expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(png.readUInt32BE(16)).toBe(width);
      expect(png.readUInt32BE(20)).toBe(height);
    }
    const gitignore = fs.readFileSync(path.resolve(__dirname, '../.gitignore'), 'utf8');
    expect(gitignore).toContain('public/screenshots/*.png');
  });
});
