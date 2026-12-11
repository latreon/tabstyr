import { beforeEach, describe, expect, test, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import CustomizationPanel from '@/components/CustomizationPanel.vue';
import { getSettings, invalidateSettings, saveSettings } from '@/lib/settings';

// The panel owns two pieces of persisted user configuration — custom categories and
// excluded sites — and it is the largest previously-untested component. Its job is
// to validate before writing and to keep its own view in step with what the
// sanitizer actually stored.

let sendMessage: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  fakeBrowser.reset();
  invalidateSettings();
  vi.restoreAllMocks();
  sendMessage = vi.spyOn(fakeBrowser.runtime, 'sendMessage').mockResolvedValue(undefined);
});

async function panel(props: Record<string, unknown> = {}) {
  const w = mount(CustomizationPanel, { props });
  await vi.waitFor(() => expect(w.html()).toContain('input'));
  return w;
}

// The first text input is the new-category name; it is followed by its own submit button.
const catInput = (w: VueWrapper) => w.findAll('input[type="text"]')[0]!;

async function addCategory(w: VueWrapper, name: string) {
  await catInput(w).setValue(name);
  await w.findAll('form')[0]!.trigger('submit'); // the category composer submits on Enter
}

describe('CustomizationPanel: custom categories', () => {
  test('adding a category persists it and tells the other contexts', async () => {
    const w = await panel();
    await addCategory(w, 'Learning');
    await vi.waitFor(async () => {
      expect((await getSettings()).customCategories.map((c) => c.name)).toContain('Learning');
    });
    expect(sendMessage).toHaveBeenCalledWith({ type: 'settings-changed' });
    expect(w.emitted('changed')).toBeTruthy();
  });

  test('a new category starts neutral so it cannot silently move the focus score', async () => {
    const w = await panel();
    await addCategory(w, 'Learning');
    await vi.waitFor(async () => {
      const cat = (await getSettings()).customCategories.find((c) => c.name === 'Learning');
      expect(cat?.productivity).toBe('neutral');
    });
  });

  test('a name colliding with a built-in is refused with a visible error', async () => {
    const w = await panel();
    await addCategory(w, 'Work');
    await w.vm.$nextTick();
    expect(w.text()).not.toBe('');
    expect((await getSettings()).customCategories).toEqual([]);
    expect(w.find('.rule-error, .cat-error, [role="alert"]').exists()).toBe(true);
  });

  test('a duplicate custom name is refused case-insensitively', async () => {
    await saveSettings({ customCategories: [{ name: 'Learning', color: '#22c55e', productivity: 'neutral' }] });
    const w = await panel({ custom: [{ name: 'Learning', color: '#22c55e', productivity: 'neutral' }] });
    await addCategory(w, 'learning');
    await w.vm.$nextTick();
    expect((await getSettings()).customCategories).toHaveLength(1);
  });

  test('a blank name is a no-op, not an error', async () => {
    const w = await panel();
    await addCategory(w, '   ');
    expect((await getSettings()).customCategories).toEqual([]);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  test('existing categories are listed and can be removed', async () => {
    const custom = [{ name: 'Learning', color: '#22c55e', productivity: 'neutral' as const }];
    await saveSettings({ customCategories: custom });
    const w = await panel({ custom });
    expect(w.text()).toContain('Learning');

    // The remove control sits inside the category list item.
    const remove = w.findAll('.cat-list button').at(-1)!;
    await remove.trigger('click');
    await vi.waitFor(async () => {
      const s = await getSettings();
      expect(s.customCategories).toEqual([]);
    });
    // The panel's own view reflects what the sanitizer stored, not what we sent.
    expect(w.text()).not.toContain('Learning');
  });
});

describe('CustomizationPanel: staying in sync', () => {
  test('adopts a settings-changed broadcast from another surface (e.g. a restore)', async () => {
    const w = await panel();
    await saveSettings({ excludedDomains: ['restored.example'] });
    invalidateSettings();
    await fakeBrowser.runtime.onMessage.trigger({ type: 'settings-changed' }, {}, () => {});
    await vi.waitFor(() => expect(w.text()).toContain('restored.example'));
  });

  test('ignores unrelated runtime messages', async () => {
    const w = await panel();
    const before = w.text();
    await fakeBrowser.runtime.onMessage.trigger({ type: 'wipe-data' }, {}, () => {});
    await w.vm.$nextTick();
    expect(w.text()).toBe(before);
  });

  test('mirrors prop updates from the parent without a round-trip', async () => {
    const w = await panel();
    await w.setProps({ excludedDomains: ['from-parent.example'] });
    expect(w.text()).toContain('from-parent.example');
  });
});

describe('CustomizationPanel: site limits', () => {
  const limitForm = (w: VueWrapper) => w.findAll('form')[2]!;
  async function addLimit(w: VueWrapper, site: string) {
    await limitForm(w).get('input[type="text"]').setValue(site);
    await limitForm(w).trigger('submit');
  }

  test('adding a site stores a normalized limit with the chosen minutes', async () => {
    const w = await panel();
    await addLimit(w, 'https://www.YouTube.com/watch');
    await vi.waitFor(async () => expect((await getSettings()).siteLimits).toEqual({ 'youtube.com': 30 }));
    expect(sendMessage).toHaveBeenCalledWith({ type: 'settings-changed' });
    expect(w.text()).toContain('youtube.com');
  });

  test('an invalid site or a duplicate shows an error and stores nothing new', async () => {
    const w = await panel();
    await addLimit(w, 'not a site');
    await vi.waitFor(() => expect(w.find('.rule-error').exists()).toBe(true));
    expect((await getSettings()).siteLimits).toEqual({});
    await saveSettings({ siteLimits: { 'reddit.com': 20 } });
    const fresh = await panel();
    await addLimit(fresh, 'reddit.com');
    await vi.waitFor(() => expect(fresh.find('.rule-error').exists()).toBe(true));
    expect((await getSettings()).siteLimits).toEqual({ 'reddit.com': 20 });
  });

  test('removing a site drops its limit', async () => {
    await saveSettings({ siteLimits: { 'reddit.com': 20, 'youtube.com': 30 } });
    const w = await panel();
    await vi.waitFor(() => expect(w.text()).toContain('reddit.com'));
    await w.get('button[aria-label*="reddit.com"]').trigger('click');
    await vi.waitFor(async () => expect((await getSettings()).siteLimits).toEqual({ 'youtube.com': 30 }));
  });
});
