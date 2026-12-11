import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  SNAPSHOTS_KEY,
  addSnapshot,
  buildSnapshot,
  countTabs,
  loadSnapshots,
  pruneSnapshots,
  restoreAllWindows,
  restoreWindow,
  type WindowSnapshot,
} from '@/lib/snapshots';

const NOW = Date.UTC(2026, 11, 11, 12, 0);
const HOUR = 3_600_000;

const tab = (url: string, index: number, extra: Partial<Browser.tabs.Tab> = {}) =>
  ({ id: index + 1, index, url, title: `Title ${index}`, windowId: 1, highlighted: false, active: false, pinned: false, incognito: false, ...extra }) as Browser.tabs.Tab;
const win = (tabs: Browser.tabs.Tab[], extra: Partial<Browser.windows.Window> = {}) =>
  ({ id: 1, focused: false, incognito: false, type: 'normal', alwaysOnTop: false, tabs, ...extra }) as Browser.windows.Window;
const snapshotOf = (takenAt: number, urls: string[]): WindowSnapshot => ({
  takenAt,
  windows: [{ focused: true, tabs: urls.map((url) => ({ url, title: url, pinned: false })) }],
});

beforeEach(() => {
  fakeBrowser.reset();
});

describe('buildSnapshot', () => {
  test('keeps http(s) tabs in strip order with pinned state and the focused flag', () => {
    const snapshot = buildSnapshot(
      [win([tab('https://b.com/', 1), tab('https://a.com/', 0, { pinned: true }), tab('http://c.com/', 2)], { focused: true })],
      NOW,
    );
    expect(snapshot).toEqual({
      takenAt: NOW,
      windows: [
        {
          focused: true,
          tabs: [
            { url: 'https://a.com/', title: 'Title 0', pinned: true },
            { url: 'https://b.com/', title: 'Title 1', pinned: false },
            { url: 'http://c.com/', title: 'Title 2', pinned: false },
          ],
        },
      ],
    });
  });

  test('skips private windows, private tabs, popups and non-web pages', () => {
    const snapshot = buildSnapshot(
      [
        win([tab('https://secret.com/', 0)], { incognito: true }),
        win([tab('https://popup.com/', 0)], { type: 'popup' }),
        win([tab('chrome-extension://abc/dashboard.html', 0), tab('chrome://settings', 1), tab('about:blank', 2), tab('https://ok.com/', 3), tab('https://p.com/', 4, { incognito: true })]),
        win([tab('chrome://newtab', 0)]),
      ],
      NOW,
    );
    expect(snapshot.windows).toHaveLength(1);
    expect(snapshot.windows[0]!.tabs.map((saved) => saved.url)).toEqual(['https://ok.com/']);
  });

  test('bounds long titles and drops oversized urls', () => {
    const snapshot = buildSnapshot([win([tab('https://a.com/', 0, { title: 'x'.repeat(500) }), tab(`https://a.com/${'p'.repeat(3000)}`, 1), tab('https://b.com/', 2, { title: undefined })])], NOW);
    expect(snapshot.windows[0]!.tabs.map((saved) => saved.title.length)).toEqual([120, 0]);
  });

  test('a window without tabs property is skipped', () => {
    expect(buildSnapshot([{ id: 1, focused: true, incognito: false, alwaysOnTop: false } as Browser.windows.Window], NOW).windows).toEqual([]);
  });
});

describe('addSnapshot', () => {
  test('puts the newest first', () => {
    const history = [snapshotOf(NOW - HOUR, ['https://a.com/'])];
    const next = addSnapshot(history, snapshotOf(NOW, ['https://a.com/', 'https://b.com/']), NOW);
    expect(next.map((snapshot) => snapshot.takenAt)).toEqual([NOW, NOW - HOUR]);
  });

  test('never saves an empty state, so a fresh browser start keeps the pre-crash snapshot', () => {
    const history = [snapshotOf(NOW - HOUR, ['https://a.com/'])];
    expect(addSnapshot(history, { takenAt: NOW, windows: [] }, NOW)).toBe(history);
  });

  test('skips an unchanged state, ignoring titles and which window is focused', () => {
    const history = [snapshotOf(NOW - HOUR, ['https://a.com/'])];
    const same = { takenAt: NOW, windows: [{ focused: false, tabs: [{ url: 'https://a.com/', title: 'Renamed (3)', pinned: false }] }] };
    expect(addSnapshot(history, same, NOW)).toBe(history);
  });

  test('a pinned change counts as a change', () => {
    const history = [snapshotOf(NOW - HOUR, ['https://a.com/'])];
    const pinned = { takenAt: NOW, windows: [{ focused: true, tabs: [{ url: 'https://a.com/', title: '', pinned: true }] }] };
    expect(addSnapshot(history, pinned, NOW)).toHaveLength(2);
  });
});

describe('pruneSnapshots', () => {
  test('drops snapshots older than a day but always keeps the newest three', () => {
    const old = [1, 2, 3, 4, 5].map((day) => snapshotOf(NOW - day * 24 * HOUR, [`https://${day}.com/`]));
    expect(pruneSnapshots(old, NOW)).toHaveLength(3);
    const mixed = [snapshotOf(NOW - HOUR, ['https://a.com/']), snapshotOf(NOW - 2 * HOUR, ['https://b.com/']), snapshotOf(NOW - 3 * HOUR, ['https://c.com/']), snapshotOf(NOW - 30 * HOUR, ['https://d.com/'])];
    expect(pruneSnapshots(mixed, NOW)).toHaveLength(3);
  });

  test('caps the list at 100', () => {
    const many = Array.from({ length: 150 }, (_, position) => snapshotOf(NOW - position * 1000, [`https://${position}.com/`]));
    expect(pruneSnapshots(many, NOW)).toHaveLength(100);
  });
});

describe('loadSnapshots', () => {
  test('returns the stored list and ignores malformed entries', async () => {
    const good = snapshotOf(NOW, ['https://a.com/']);
    await fakeBrowser.storage.local.set({ [SNAPSHOTS_KEY]: [good, null, { takenAt: 'x' }, { takenAt: 1, windows: [{ tabs: [{ url: 5, title: '' }] }] }] });
    expect(await loadSnapshots()).toEqual([good]);
  });

  test('is empty when nothing or a non-list is stored', async () => {
    expect(await loadSnapshots()).toEqual([]);
    await fakeBrowser.storage.local.set({ [SNAPSHOTS_KEY]: 'nope' });
    expect(await loadSnapshots()).toEqual([]);
  });
});

test('countTabs adds up every window', () => {
  expect(countTabs({ takenAt: 1, windows: [snapshotOf(1, ['https://a.com/', 'https://b.com/']).windows[0]!, snapshotOf(1, ['https://c.com/']).windows[0]!] })).toBe(3);
});

describe('restore', () => {
  const pinnedWindow = {
    focused: true,
    tabs: [
      { url: 'https://a.com/', title: 'A', pinned: true },
      { url: 'https://b.com/', title: 'B', pinned: false },
      { url: 'chrome://settings', title: 'Settings', pinned: false },
    ],
  };

  test('opens one window with the web tabs and pins the pinned ones', async () => {
    const create = vi.spyOn(fakeBrowser.windows, 'create').mockResolvedValue({ id: 9, tabs: [{ id: 21, index: 1 }, { id: 20, index: 0 }] } as never);
    const update = vi.spyOn(fakeBrowser.tabs, 'update').mockResolvedValue({} as never);
    expect(await restoreWindow(pinnedWindow)).toBe(true);
    expect(create).toHaveBeenCalledWith({ url: ['https://a.com/', 'https://b.com/'], focused: true });
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(20, { pinned: true });
  });

  test('reads the tabs back when the browser does not return them from create', async () => {
    vi.spyOn(fakeBrowser.windows, 'create').mockResolvedValue({ id: 9 } as never);
    const query = vi.spyOn(fakeBrowser.tabs, 'query').mockResolvedValue([{ id: 30, index: 0 }, { id: 31, index: 1 }] as never);
    const update = vi.spyOn(fakeBrowser.tabs, 'update').mockResolvedValue({} as never);
    await restoreWindow(pinnedWindow);
    expect(query).toHaveBeenCalledWith({ windowId: 9 });
    expect(update).toHaveBeenCalledWith(30, { pinned: true });
  });

  test('reports failure when the browser opens no window', async () => {
    vi.spyOn(fakeBrowser.windows, 'create').mockResolvedValue(undefined as never);
    expect(await restoreWindow(pinnedWindow)).toBe(false);
  });

  test('does nothing for a window with no reopenable tab', async () => {
    const create = vi.spyOn(fakeBrowser.windows, 'create');
    expect(await restoreWindow({ focused: false, tabs: [{ url: 'chrome://settings', title: '', pinned: false }] })).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });

  test('is a no-op where the windows API is missing', async () => {
    const original = fakeBrowser.windows.create;
    (fakeBrowser.windows as { create?: unknown }).create = undefined;
    expect(await restoreWindow(pinnedWindow)).toBe(false);
    fakeBrowser.windows.create = original;
  });

  test('restores every window with the focused one last', async () => {
    const create = vi.spyOn(fakeBrowser.windows, 'create').mockResolvedValue({ id: 9, tabs: [] } as never);
    const snapshot: WindowSnapshot = {
      takenAt: NOW,
      windows: [
        { focused: true, tabs: [{ url: 'https://focused.com/', title: '', pinned: false }] },
        { focused: false, tabs: [{ url: 'https://other.com/', title: '', pinned: false }] },
        { focused: false, tabs: [{ url: 'chrome://x', title: '', pinned: false }] },
      ],
    };
    expect(await restoreAllWindows(snapshot)).toBe(2);
    expect(create.mock.calls.map(([options]) => options)).toEqual([
      { url: ['https://other.com/'], focused: false },
      { url: ['https://focused.com/'], focused: true },
    ]);
  });
});
