import { beforeEach, describe, expect, test, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import OnboardingCard from '@/components/OnboardingCard.vue';
import SettingsPanel from '@/components/SettingsPanel.vue';
import UsageConsent from '@/components/UsageConsent.vue';
import { enqueueUsageEvents, getUsageState, setUsageConsent } from '@/lib/usage/store';

vi.mock('@/lib/usage/send', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/usage/send')>()), USAGE_ENDPOINT: 'https://stats.test' }));

describe('UsageConsent', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    fakeBrowser.runtime.getManifest = () => ({ version: '2.5.0' }) as never;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
  });

  test('is off by default and turning it on creates an id', async () => {
    const wrapper = mount(UsageConsent);
    await flushPromises();
    const toggle = wrapper.get('[role="switch"]');
    expect(toggle.attributes('aria-checked')).toBe('false');
    expect(wrapper.text()).toContain('Never sent');
    await toggle.trigger('click');
    await flushPromises();
    expect(toggle.attributes('aria-checked')).toBe('true');
    expect((await getUsageState()).anon).toMatch(/^[a-f0-9]{32}$/);
    expect(wrapper.emitted('message')?.[0]).toEqual(['Anonymous stats are on. Thank you.']);
  });

  test('turning off deletes the id', async () => {
    await setUsageConsent(true);
    const wrapper = mount(UsageConsent);
    await flushPromises();
    await wrapper.get('[role="switch"]').trigger('click');
    await flushPromises();
    expect(await getUsageState()).toMatchObject({ enabled: false, anon: '' });
  });

  test('shows exactly what is waiting to be sent', async () => {
    await setUsageConsent(true);
    await enqueueUsageEvents([{ e: 'click', s: 'popup', p: { id: 'popup_pause' } }]);
    const wrapper = mount(UsageConsent);
    await flushPromises();
    expect(wrapper.find('pre').exists()).toBe(false);
    await wrapper.findAll('button.link')[0]!.trigger('click');
    await flushPromises();
    expect(wrapper.get('pre').text()).toContain('"popup_pause"');
    expect(wrapper.get('pre').text()).toContain('"ctx"');
    await wrapper.findAll('button.link')[0]!.trigger('click');
    expect(wrapper.find('pre').exists()).toBe(false);
  });

  test('says so when nothing is waiting', async () => {
    const wrapper = mount(UsageConsent);
    await wrapper.get('button.link').trigger('click');
    await flushPromises();
    expect(wrapper.get('pre').text()).toBe('Nothing is waiting to be sent yet.');
  });

  test('reset needs stats on and gives a new id', async () => {
    const wrapper = mount(UsageConsent);
    await flushPromises();
    expect(wrapper.findAll('button.link')).toHaveLength(1);
    const { anon } = await setUsageConsent(true);
    const on = mount(UsageConsent);
    await flushPromises();
    await on.findAll('button.link')[1]!.trigger('click');
    await flushPromises();
    expect((await getUsageState()).anon).not.toBe(anon);
    expect(on.emitted('message')?.[0]?.[0]).toContain('New anonymous id');
  });

  test('shows an error when saving fails', async () => {
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValueOnce(new Error('full'));
    const wrapper = mount(UsageConsent);
    await flushPromises();
    await wrapper.get('[role="switch"]').trigger('click');
    await flushPromises();
    expect(wrapper.emitted('message')?.[0]).toEqual(['Could not save this choice. Try again.']);
    expect(wrapper.get('[role="switch"]').attributes('aria-checked')).toBe('false');
  });

  test('settings shows the switch when the build has a stats address', async () => {
    const wrapper = mount(SettingsPanel);
    await flushPromises();
    expect(wrapper.text()).toContain('Share anonymous usage stats');
  });

  test('onboarding adds a fourth step with the choice, and the legend stays on step 3', async () => {
    const wrapper = mount(OnboardingCard, { attachTo: document.body, global: { stubs: { teleport: true } } });
    await wrapper.get('.btn-primary').trigger('click');
    await wrapper.get('.btn-primary').trigger('click');
    expect(wrapper.findAll('.legend li')).toHaveLength(8);
    expect(wrapper.get('.btn-primary').text()).toBe('Next');
    await wrapper.get('.btn-primary').trigger('click');
    expect(wrapper.text()).toContain('Help improve TabStyr');
    expect(wrapper.find('[role="switch"]').exists()).toBe(true);
    expect(wrapper.find('.legend').exists()).toBe(false);
    expect(wrapper.get('.btn-primary').text()).toBe('Got it');
    await wrapper.get('.btn-primary').trigger('click');
    expect(wrapper.emitted('dismiss')).toHaveLength(1);
    wrapper.unmount();
  });
});
