import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { resetDBConnection } from '@/lib/db/db';
import * as repo from '@/lib/db/repo';
import { toJsonBackup } from '@/lib/export';
import { parseBackup, restoreBackup } from '@/lib/restore';
import { DEFAULT_SETTINGS } from '@/lib/settings';
import { cleanStashName, defaultStashName, pickStashable, stashTabs, toStashTabs } from '@/lib/stash';
import type { Stash } from '@/lib/types';

const OWN = 'chrome-extension://abc/';
const NOW = new Date(2026, 11, 11, 14, 5).getTime();

const stash = (partial: Partial<Stash> = {}): Stash => ({
  id: 's1',
  name: 'Apartment hunt',
  savedAt: NOW,
  tabs: [{ url: 'https://a.com/x?q=1', title: 'A', domain: 'a.com' }],
  ...partial,
});

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  resetDBConnection();
  vi.restoreAllMocks();
});

describe('pickStashable', () => {
  test('keeps normal web tabs and skips pinned, private, internal and own pages', () => {
    const tabs = [
      { id: 1, url: 'https://a.com/' },
      { id: 2, url: 'https://pinned.com/', pinned: true },
      { id: 3, url: 'https://private.com/', incognito: true },
      { id: 4, url: 'chrome://extensions' },
      { id: 5, url: 'about:blank' },
      { id: 6, url: `${OWN}dashboard.html` },
      { id: 7, url: `https://long.com/${'x'.repeat(5000)}` },
      { id: 8 },
    ];
    expect(pickStashable(tabs, OWN).map((tab) => tab.id)).toEqual([1]);
  });
});

describe('toStashTabs', () => {
  test('saves a duplicate URL once and clips long titles', () => {
    const saved = toStashTabs([
      { id: 1, url: 'https://a.com/', title: 'x'.repeat(500) },
      { id: 2, url: 'https://a.com/', title: 'again' },
    ]);
    expect(saved).toHaveLength(1);
    expect(saved[0]!.title).toHaveLength(200);
    expect(saved[0]!.domain).toBe('a.com');
  });
});

describe('names', () => {
  test('trims, caps and falls back for an empty name', () => {
    expect(cleanStashName('  Trip  ', 'fallback')).toBe('Trip');
    expect(cleanStashName('   ', 'fallback')).toBe('fallback');
    expect(cleanStashName('y'.repeat(200), 'fallback')).toHaveLength(80);
  });

  test('default name is the first site plus the local date and time', () => {
    expect(defaultStashName([{ id: 1, url: 'https://www.github.com/a' }], NOW)).toBe('github.com · 2026-12-11 14:05');
  });
});

describe('stashTabs', () => {
  const liveTabs = [
    { id: 1, windowId: 10, url: 'https://a.com/' },
    { id: 2, windowId: 10, url: 'https://b.com/' },
    { id: 3, windowId: 20, url: 'https://c.com/' },
    { id: 4, windowId: 20, url: 'https://pinned.com/', pinned: true },
  ];

  test('saves first, then closes the tabs and keeps an otherwise empty window open', async () => {
    vi.spyOn(browser.tabs, 'query').mockResolvedValue(liveTabs as never);
    const create = vi.spyOn(browser.tabs, 'create').mockResolvedValue({} as never);
    const remove = vi.spyOn(browser.tabs, 'remove').mockResolvedValue(undefined as never);
    await stashTabs([{ id: 1, url: 'https://a.com/' }, { id: 2, url: 'https://b.com/' }, { id: 3, url: 'https://c.com/' }], 'Trip');
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({ windowId: 10, active: true });
    expect(remove).toHaveBeenCalledTimes(3);
    const [saved] = await repo.getAllStashes();
    expect(saved!.name).toBe('Trip');
    expect(saved!.tabs.map((tab) => tab.url)).toEqual(['https://a.com/', 'https://b.com/', 'https://c.com/']);
  });

  test('closes nothing when the save fails', async () => {
    vi.spyOn(browser.tabs, 'query').mockResolvedValue(liveTabs as never);
    const remove = vi.spyOn(browser.tabs, 'remove').mockResolvedValue(undefined as never);
    vi.spyOn(repo, 'putStash').mockRejectedValue(new Error('quota'));
    await expect(stashTabs([{ id: 1, url: 'https://a.com/' }], 'Trip')).rejects.toThrow('quota');
    expect(remove).not.toHaveBeenCalled();
  });

  test('a tab closed in the meantime does not stop the others', async () => {
    vi.spyOn(browser.tabs, 'query').mockResolvedValue(liveTabs as never);
    const remove = vi.spyOn(browser.tabs, 'remove').mockRejectedValueOnce(new Error('No tab')).mockResolvedValue(undefined as never);
    await stashTabs([{ id: 1, url: 'https://a.com/' }, { id: 3, url: 'https://c.com/' }], 'Trip');
    expect(remove).toHaveBeenCalledTimes(2);
  });
});

describe('stash storage', () => {
  test('stores, lists, replaces and deletes stashes', async () => {
    await repo.putStash(stash());
    await repo.putStash(stash({ name: 'Renamed' }));
    expect((await repo.getAllStashes()).map((item) => item.name)).toEqual(['Renamed']);
    await repo.deleteStash('s1');
    expect(await repo.getAllStashes()).toEqual([]);
  });

  test('merging a backup adds only unknown stashes', async () => {
    await repo.putStash(stash({ name: 'Local' }));
    await repo.addMissingStashes([stash({ name: 'Backup' }), stash({ id: 's2' })]);
    expect((await repo.getAllStashes()).map((item) => item.name).sort()).toEqual(['Local', 'Apartment hunt'].sort());
  });

  test('wipe removes stashes', async () => {
    await repo.putStash(stash());
    await repo.wipeAll();
    expect(await repo.getAllStashes()).toEqual([]);
  });
});

describe('backup', () => {
  const backup = (stashes?: Stash[]) =>
    toJsonBackup({ dailyStats: [], monthlyStats: [], sessions: [], tabMeta: [], stashes, settings: DEFAULT_SETTINGS }, NOW);

  test('stashes survive export and replace-restore', async () => {
    const file = backup([stash()]);
    await repo.wipeAll();
    await restoreBackup(parseBackup(file));
    expect(await repo.getAllStashes()).toEqual([stash()]);
  });

  test('a backup without stashes leaves saved stashes alone', async () => {
    await repo.putStash(stash());
    await restoreBackup(parseBackup(backup()));
    expect(await repo.getAllStashes()).toHaveLength(1);
  });

  test('import drops malformed stashes and non-web links', () => {
    const file = backup([stash(), stash({ id: 's2', tabs: [{ url: 'javascript:alert(1)', title: 'x', domain: 'x' }] })]);
    expect(parseBackup(file).stashes).toEqual([stash()]);
  });
});
