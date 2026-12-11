import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { resetDBConnection } from '@/lib/db/db';
import * as repo from '@/lib/db/repo';
import { invalidateSettings, saveSettings } from '@/lib/settings';
import { getAllowedUntilSeconds } from '@/lib/site-limits';
import { dateKey } from '@/lib/time';
import Pause from '@/entrypoints/pause/App.vue';

const ORIGINAL = 'https://www.youtube.com/watch?v=1';
let wrapper: VueWrapper | null = null;
const replace = vi.fn();

async function mountPause(search: string) {
  vi.stubGlobal('location', { search, replace });
  wrapper = mount(Pause);
  await vi.waitFor(() => expect(wrapper!.find('.message, .breathe').exists()).toBe(true));
  await flushPromises();
  return wrapper;
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  globalThis.indexedDB = new IDBFactory();
  resetDBConnection();
  fakeBrowser.reset();
  invalidateSettings();
  replace.mockClear();
  await saveSettings({ siteLimits: { 'youtube.com': 30 } });
  await repo.commitSessions([], [{ date: dateKey(Date.now()), domain: 'youtube.com', seconds: 1850, audioSeconds: 0 }]);
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('pause page', () => {
  test('shows the usage and keeps "Take 5 more minutes" disabled during the countdown', async () => {
    const w = await mountPause(`?to=${encodeURIComponent(ORIGINAL)}`);
    expect(w.get('.message').text()).toContain('30m 50s');
    expect(w.get('.message').text()).toContain('youtube.com');
    const [extend, close] = w.findAll('button');
    expect(extend!.attributes('disabled')).toBeDefined();
    expect(close!.attributes('disabled')).toBeUndefined();
    expect(w.get('.countdown-label').text()).toContain('10');
  });

  test('enables the button after 10 seconds and grants 5 minutes before going back', async () => {
    const w = await mountPause(`?to=${encodeURIComponent(ORIGINAL)}`);
    vi.advanceTimersByTime(10_500);
    await flushPromises();
    const extend = w.findAll('button')[0]!;
    expect(extend.attributes('disabled')).toBeUndefined();
    await extend.trigger('click');
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith(ORIGINAL));
    expect(await getAllowedUntilSeconds('youtube.com', dateKey(Date.now()))).toBe(1850 + 300);
  });

  test('closes the tab through the tabs API', async () => {
    const tab = await fakeBrowser.tabs.create({ url: 'about:blank' });
    vi.spyOn(fakeBrowser.tabs, 'getCurrent').mockResolvedValue(tab as never);
    const remove = vi.spyOn(fakeBrowser.tabs, 'remove').mockResolvedValue();
    const w = await mountPause(`?to=${encodeURIComponent(ORIGINAL)}`);
    await w.findAll('button')[1]!.trigger('click');
    await vi.waitFor(() => expect(remove).toHaveBeenCalledWith(tab.id));
  });

  test('falls back to window.close when there is no current tab', async () => {
    vi.spyOn(fakeBrowser.tabs, 'getCurrent').mockResolvedValue(undefined);
    const close = vi.spyOn(window, 'close').mockImplementation(() => {});
    const w = await mountPause(`?to=${encodeURIComponent(ORIGINAL)}`);
    await w.findAll('button')[1]!.trigger('click');
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
  });

  test.each(['', '?to=https%3A%2F%2Fevil.com%2F', '?to=javascript%3Aalert(1)'])('refuses %s and offers only Close tab', async (search) => {
    const w = await mountPause(search);
    expect(w.findAll('button')).toHaveLength(1);
    expect(w.find('.message').exists()).toBe(false);
    expect(replace).not.toHaveBeenCalled();
  });
});
