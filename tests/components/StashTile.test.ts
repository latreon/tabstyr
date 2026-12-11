import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { browser } from 'wxt/browser';
import { resetDBConnection } from '@/lib/db/db';
import * as repo from '@/lib/db/repo';
import StashTile from '@/components/StashTile.vue';
import type { Stash } from '@/lib/types';

const NOW = new Date(2026, 11, 11, 14, 5).getTime();
const trip: Stash = {
  id: 'trip',
  name: 'Trip',
  savedAt: NOW,
  tabs: [
    { url: 'https://a.com/1', title: 'First', domain: 'a.com' },
    { url: 'https://b.com/2', title: '', domain: 'b.com' },
  ],
};
const old: Stash = { id: 'old', name: 'Old', savedAt: NOW - 86_400_000, tabs: [{ url: 'https://c.com/', title: 'C', domain: 'c.com' }] };

async function mountTile(stashes: Stash[] = [trip, old]) {
  for (const stash of stashes) await repo.putStash(stash);
  const wrapper = mount(StashTile);
  await flushPromises();
  return wrapper;
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  resetDBConnection();
  vi.restoreAllMocks();
});

describe('StashTile', () => {
  test('shows the empty state', async () => {
    const wrapper = await mountTile([]);
    expect(wrapper.find('.st-empty').exists()).toBe(true);
  });

  test('lists groups newest first and expands one to its links', async () => {
    const wrapper = await mountTile();
    expect(wrapper.findAll('.st-name').map((node) => node.text())).toEqual(['Trip', 'Old']);
    expect(wrapper.find('.st-links').exists()).toBe(false);
    await wrapper.get('.st-toggle').trigger('click');
    expect(wrapper.findAll('.st-link-title').map((node) => node.text())).toEqual(['First', 'b.com']);
    await wrapper.get('.st-toggle').trigger('click');
    expect(wrapper.find('.st-links').exists()).toBe(false);
  });

  test('opens a link in a new tab, or focuses the tab that already has it', async () => {
    const wrapper = await mountTile();
    await wrapper.get('.st-toggle').trigger('click');
    const query = vi.spyOn(browser.tabs, 'query').mockResolvedValue([] as never);
    const create = vi.spyOn(browser.tabs, 'create').mockResolvedValue({} as never);
    await wrapper.get('.st-link').trigger('click');
    await flushPromises();
    expect(create).toHaveBeenCalledWith({ url: 'https://a.com/1' });

    query.mockResolvedValue([{ id: 7, url: 'https://a.com/1' }] as never);
    const update = vi.spyOn(browser.tabs, 'update').mockResolvedValue({ windowId: 3 } as never);
    vi.spyOn(browser.windows, 'update').mockResolvedValue({} as never);
    await wrapper.get('.st-link').trigger('click');
    await flushPromises();
    expect(update).toHaveBeenCalledWith(7, { active: true });
    expect(create).toHaveBeenCalledTimes(1);
  });

  test('opens the whole group in a new window', async () => {
    const wrapper = await mountTile();
    const create = vi.spyOn(browser.windows, 'create').mockResolvedValue({} as never);
    await wrapper.get('.st-actions .btn').trigger('click');
    expect(create).toHaveBeenCalledWith({ url: ['https://a.com/1', 'https://b.com/2'] });
  });

  test('renames a group and keeps the old name for an empty one', async () => {
    const wrapper = await mountTile();
    await wrapper.findAll('.st-actions .btn')[1]!.trigger('click');
    await wrapper.get('.st-input').setValue('  Apartment hunt ');
    await wrapper.get('.st-rename').trigger('submit');
    await vi.waitFor(() => expect(wrapper.findAll('.st-name')[0]!.text()).toBe('Apartment hunt'));

    await wrapper.findAll('.st-actions .btn')[1]!.trigger('click');
    await wrapper.get('.st-input').setValue('   ');
    await wrapper.get('.st-rename').trigger('submit');
    await vi.waitFor(() => expect(wrapper.find('.st-rename').exists()).toBe(false));
    expect(wrapper.findAll('.st-name')[0]!.text()).toBe('Apartment hunt');

    await wrapper.findAll('.st-actions .btn')[1]!.trigger('click');
    await wrapper.findAll('.st-rename .btn')[1]!.trigger('click');
    expect(wrapper.find('.st-rename').exists()).toBe(false);
  });

  test('deleting a group takes two clicks', async () => {
    const wrapper = await mountTile();
    const remove = () => wrapper.findAll('.st-actions .btn-danger')[0]!;
    await remove().trigger('click');
    expect(await repo.getAllStashes()).toHaveLength(2);
    await remove().trigger('click');
    await vi.waitFor(async () => expect((await repo.getAllStashes()).map((stash) => stash.id)).toEqual(['old']));
  });

  test('removing a link keeps the group, and removing the last link deletes it', async () => {
    const wrapper = await mountTile();
    await wrapper.get('.st-toggle').trigger('click');
    await wrapper.get('.st-link-row .btn').trigger('click');
    await vi.waitFor(async () => expect((await repo.getAllStashes()).find((stash) => stash.id === 'trip')!.tabs).toHaveLength(1));
    await vi.waitFor(() => expect(wrapper.findAll('.st-link-row')).toHaveLength(1));
    await wrapper.get('.st-link-row .btn').trigger('click');
    await vi.waitFor(async () => expect((await repo.getAllStashes()).map((stash) => stash.id)).toEqual(['old']));
  });

  test('reloads when the page becomes visible again', async () => {
    const wrapper = await mountTile([]);
    await repo.putStash(trip);
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(wrapper.findAll('.st-name')).toHaveLength(1));
    wrapper.unmount();
  });
});
