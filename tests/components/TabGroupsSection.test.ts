import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import TabGroupsSection from '@/components/TabGroupsSection.vue';
import { i18n } from '@/lib/i18n';
import { formatDuration } from '@/lib/time';
import type { DailyStat } from '@/lib/types';

const tr = (key: string) => i18n.global.t(key);
const TODAY = '2026-06-11';

const STATS: DailyStat[] = [
  { date: TODAY, domain: 'github.com', seconds: 600, audioSeconds: 0 },
  { date: TODAY, domain: 'docs.dev', seconds: 60, audioSeconds: 0 },
  { date: '2026-06-10', domain: 'github.com', seconds: 9_999, audioSeconds: 0 },
];

// fakeBrowser has no tabGroups API and no permission prompt, so both are stubbed per test.
const browserStub = fakeBrowser as unknown as {
  permissions: { contains: ReturnType<typeof vi.fn>; request: ReturnType<typeof vi.fn> };
  tabGroups: { query: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; Color: Record<string, string> };
  tabs: { query: ReturnType<typeof vi.fn>; group: ReturnType<typeof vi.fn> };
};

let wrapper: VueWrapper | null = null;
let handledErrors: unknown[] = [];
let hasPermission = true;
let grantRequest = true;
let existingGroups: Array<{ id: number; title?: string; color: string }> = [];
let openTabs: Array<{ id?: number; url?: string; groupId: number }> = [];

beforeEach(() => {
  handledErrors = [];
  hasPermission = true;
  grantRequest = true;
  existingGroups = [];
  openTabs = [];
  browserStub.permissions = {
    contains: vi.fn(async () => hasPermission),
    request: vi.fn(async () => grantRequest),
  };
  browserStub.tabGroups = {
    query: vi.fn(async () => existingGroups),
    update: vi.fn(async () => ({})),
    Color: { BLUE: 'blue', PURPLE: 'purple', GREEN: 'green', PINK: 'pink', RED: 'red', YELLOW: 'yellow', ORANGE: 'orange', GREY: 'grey', CYAN: 'cyan' },
  };
  browserStub.tabs.query = vi.fn(async () => openTabs);
  let nextGroupId = 100;
  browserStub.tabs.group = vi.fn(async () => nextGroupId++);
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
});

async function mountSection(overrides: Record<string, string> = {}) {
  wrapper = mount(TabGroupsSection, {
    props: { stats: STATS, todayKey: TODAY, overrides, rules: [], custom: [] },
    global: { config: { errorHandler: (error: unknown) => handledErrors.push(error) } },
  });
  await flushPromises();
  return wrapper;
}

describe('TabGroupsSection', () => {
  test("lists groups by today's time, counting each site once and ignoring other days", async () => {
    existingGroups = [
      { id: 1, title: 'Small', color: 'red' },
      { id: 2, color: 'blue' },
    ];
    openTabs = [
      { id: 1, url: 'https://docs.dev/a', groupId: 1 },
      { id: 2, url: 'https://github.com/x', groupId: 2 },
      { id: 3, url: 'https://github.com/y', groupId: 2 },
      { id: 4, groupId: 2 },
    ];
    const w = await mountSection();
    const rows = w.findAll('.group-row');
    expect(rows.map((row) => row.get('.group-title').text())).toEqual([tr('tabs.untitledGroup'), 'Small']);
    expect(rows[0]!.get('.group-time').text()).toBe(formatDuration(600));
    expect(rows[1]!.get('.group-time').text()).toBe(formatDuration(60));
  });

  test('shows no list when the tab groups permission is missing', async () => {
    hasPermission = false;
    existingGroups = [{ id: 1, title: 'A', color: 'red' }];
    const w = await mountSection();
    expect(browserStub.tabGroups.query).not.toHaveBeenCalled();
    expect(w.find('.group-list').exists()).toBe(false);
  });

  test('does nothing when the permission request is refused', async () => {
    grantRequest = false;
    const w = await mountSection();
    await w.get('.group-button').trigger('click');
    await flushPromises();
    expect(browserStub.tabs.group).not.toHaveBeenCalled();
    expect(w.emitted('grouped')).toBeUndefined();
  });

  test('groups loose web tabs by category, then refreshes the list and emits grouped', async () => {
    openTabs = [
      { id: 1, url: 'https://github.com/a', groupId: -1 },
      { id: 2, url: 'https://github.com/b', groupId: -1 },
      { id: 3, url: 'https://github.com/c', groupId: 5 },
      { id: 4, url: 'https://docs.dev/a', groupId: -1 },
      { id: 5, url: 'chrome://extensions', groupId: -1 },
      { id: 6, url: 'chrome://settings', groupId: -1 },
      { id: 7, groupId: -1 },
      { url: 'https://github.com/d', groupId: -1 },
    ];
    const w = await mountSection({ 'github.com': 'Dev' });
    existingGroups = [{ id: 100, title: 'Dev', color: 'purple' }];
    await w.get('.group-button').trigger('click');
    await flushPromises();

    // Grouped tabs, internal pages and tabs without an id or url are skipped; a lone tab is not grouped.
    expect(browserStub.tabs.group).toHaveBeenCalledTimes(1);
    expect(browserStub.tabs.group).toHaveBeenCalledWith({ tabIds: [1, 2] });
    expect(browserStub.tabGroups.update).toHaveBeenCalledWith(100, expect.objectContaining({ color: 'purple' }));
    expect(w.emitted('grouped')).toHaveLength(1);
    expect(w.get('.group-title').text()).toBe('Dev');
    expect((w.get('.group-button').element as HTMLButtonElement).disabled).toBe(false);
  });

  test('falls back to cyan for a category without a color', async () => {
    openTabs = [
      { id: 1, url: 'https://a.com/', groupId: -1 },
      { id: 2, url: 'https://b.com/', groupId: -1 },
    ];
    const w = await mountSection({ 'a.com': 'Custom', 'b.com': 'Custom' });
    await w.get('.group-button').trigger('click');
    await flushPromises();
    expect(browserStub.tabGroups.update).toHaveBeenCalledWith(100, expect.objectContaining({ color: 'cyan' }));
  });

  test('re-enables the button when grouping fails', async () => {
    openTabs = [
      { id: 1, url: 'https://a.com/', groupId: -1 },
      { id: 2, url: 'https://b.com/', groupId: -1 },
    ];
    const w = await mountSection({ 'a.com': 'Dev', 'b.com': 'Dev' });
    browserStub.tabs.group = vi.fn(async () => {
      throw new Error('boom');
    });
    await w.get('.group-button').trigger('click');
    await flushPromises();
    expect(handledErrors).toHaveLength(1);
    expect(w.emitted('grouped')).toBeUndefined();
    expect((w.get('.group-button').element as HTMLButtonElement).disabled).toBe(false);
  });
});
