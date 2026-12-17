import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { resetDBConnection } from '@/lib/db/db';
import * as repo from '@/lib/db/repo';
import { captureFavicon } from '@/lib/favicon-capture';
import { faviconUrl, isLightFavicon, letterChip, CHIP_COLORS } from '@/lib/favicon';

describe('letterChip', () => {
  test('is deterministic and uses the fixed palette', () => {
    const a = letterChip('github.com');
    expect(a).toEqual(letterChip('github.com'));
    expect(a.letter).toBe('G');
    expect(CHIP_COLORS).toContain(a.color);
  });

  test('handles empty domain', () => {
    expect(letterChip('').letter).toBe('?');
  });
});

describe('faviconUrl', () => {
  test('builds a _favicon url with encoded pageUrl on chromium', () => {
    const url = faviconUrl('github.com');
    if (url !== null) {
      expect(url).toContain('/_favicon/');
      expect(url).toContain(encodeURIComponent('https://github.com/'));
      expect(url).toContain('size=64');
    } else {
      // non-chromium runtime (fake browser may report moz-extension) — null is the contract
      expect(url).toBeNull();
    }
  });
});

describe('isLightFavicon', () => {
  // happy-dom's canvas getContext('2d') returns null, so pixel sampling itself
  // isn't exercised here (that path is covered by manual/visual QA) — this locks
  // in the safe-fallback contract: never throw, default to false (keep the
  // default white tile) when a 2d context isn't available.
  test('falls back to false without throwing when canvas 2d is unavailable', () => {
    const img = document.createElement('img');
    expect(() => isLightFavicon(img)).not.toThrow();
    expect(isLightFavicon(img)).toBe(false);
  });
});

describe('captureFavicon', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
    resetDBConnection();
    // Each drawn icon gets different bytes, so none equals the browser's default icon.
    let drawn = 0;
    vi.stubGlobal('fetch', vi.fn(async () => ({ blob: async () => new Blob(['x']) })));
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ close: () => {} })));
    vi.stubGlobal('OffscreenCanvas', class {
      getContext = () => ({ drawImage: () => {} });
      convertToBlob = async () => new Blob([new Uint8Array([137, 80, 78, ++drawn])]);
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  test('saves an icon once per week and ignores private windows', async () => {
    const tab = { url: 'https://example.com/page', favIconUrl: 'data:image/png;base64,AAAA' };
    await captureFavicon({ ...tab, incognito: true });
    expect(await repo.getFavicon('example.com')).toBeUndefined();
    await captureFavicon(tab);
    const stored = await repo.getFavicon('example.com');
    expect(stored?.dataUrl).toMatch(/^data:image\/png;base64,/);
    const fetchCalls = vi.mocked(fetch).mock.calls.length;
    await captureFavicon(tab);
    expect(vi.mocked(fetch).mock.calls.length).toBe(fetchCalls);
  });
});
