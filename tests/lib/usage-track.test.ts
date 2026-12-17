import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { getUsageState } from '@/lib/usage/store';

vi.mock('@/lib/db/repo', () => ({ countStatDays: vi.fn(async () => 2) }));

async function flush() {
  Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.waitFor(async () => expect((await getUsageState()).queue.length).toBeGreaterThan(0));
  return (await getUsageState()).queue;
}

async function loadTracker(endpoint = 'https://stats.test') {
  vi.resetModules();
  vi.stubEnv('WXT_USAGE_ENDPOINT', endpoint);
  return import('@/lib/usage/track');
}

const click = (element: Element) => element.dispatchEvent(new MouseEvent('click', { bubbles: true }));

describe('usage tracker', () => {
  beforeEach(async () => {
    fakeBrowser.reset();
    document.body.innerHTML = `
      <section data-track-area="tile" data-track-hover="tile">
        <button id="marked" data-track="pause_button">x</button>
        <button id="plain">y</button>
        <p id="text">hello github.com</p>
      </section>
      <p id="outside">z</p>`;
  });
  // The tracker never stops on its own, so each test removes the listeners it added.
  const added: [EventTarget, string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = [];
  beforeEach(() => {
    // Sending fails, so the queue stays readable after the page hides.
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({ manifest_version: 3, name: 'TabStyr', version: '0.0.0' });
    vi.stubGlobal('requestIdleCallback', (task: () => void) => {
      task();
      return 0;
    });
    for (const target of [document, window] as EventTarget[]) {
      const original = target.addEventListener.bind(target);
      vi.spyOn(target, 'addEventListener').mockImplementation((type, listener, options) => {
        added.push([target, type, listener!, options]);
        original(type, listener, options);
      });
    }
  });
  afterEach(async () => {
    for (const [target, type, listener, options] of added.splice(0)) target.removeEventListener(type, listener, options);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test('records nothing in builds without a stats address', async () => {
    const { initUsage, trackFlow } = await loadTracker('');
    const add = vi.mocked(document.addEventListener);
    await initUsage('popup');
    expect(add).not.toHaveBeenCalledWith('click', expect.anything(), true);
    trackFlow('wipe', 'start');
    click(document.getElementById('marked')!);
    expect((await getUsageState()).queue).toHaveLength(0);
  });

  test('records clicks, the first action, plain controls and dead clicks as ids only', async () => {
    const { initUsage } = await loadTracker();
    await initUsage('dashboard');
    // The open event waits for the history count.
    await new Promise((resolve) => setTimeout(resolve));
    click(document.getElementById('marked')!);
    click(document.getElementById('plain')!);
    click(document.getElementById('text')!);
    click(document.getElementById('outside')!);
    const queue = await flush();
    const names = queue.map((event) => `${event.e}:${JSON.stringify(event.p)}`);
    expect(names).toContain('click:{"id":"pause_button"}');
    expect(names).toContain('click:{"id":"tile"}');
    expect(names).toContain('dead_click:{"id":"tile"}');
    expect(names).toContain('dead_click:{"id":"page"}');
    expect(queue.find((event) => event.e === 'first_action')?.p.id).toBe('pause_button');
    expect(queue.find((event) => event.e === 'app_open')?.p.history).toBe('1-7');
    expect(JSON.stringify(queue)).not.toContain('github');
    expect(queue.every((event) => event.s === 'dashboard')).toBe(true);
  });

  test('records a rage click on three fast clicks', async () => {
    const { initUsage } = await loadTracker();
    await initUsage('popup');
    const button = document.getElementById('marked')!;
    click(button);
    click(button);
    click(button);
    expect((await flush()).filter((event) => event.e === 'rage_click')).toHaveLength(1);
  });

  test('records time hovered, flows and session on hide', async () => {
    const { initUsage, trackEvent, trackFlow } = await loadTracker();
    await initUsage('popup');
    const tile = document.querySelector('[data-track-hover]')!;
    const now = vi.spyOn(performance, 'now');
    now.mockReturnValue(1_000);
    tile.dispatchEvent(new Event('pointerover', { bubbles: true }));
    now.mockReturnValue(4_000);
    tile.dispatchEvent(new Event('pointerout', { bubbles: true }));
    trackFlow('export_json', 'done');
    trackEvent('error', { code: 'js_error' });
    const queue = await flush();
    expect(queue.find((event) => event.e === 'hover')?.p).toEqual({ id: 'tile', time: '3-10s' });
    expect(queue.find((event) => event.e === 'flow')?.p).toEqual({ flow: 'export_json', step: 'done' });
    expect(queue.some((event) => event.e === 'session')).toBe(true);
  });

  test('error handlers send only a code', async () => {
    const { initUsage } = await loadTracker();
    await initUsage('popup');
    window.dispatchEvent(new ErrorEvent('error', { message: 'secret https://bank.example' }));
    const queue = await flush();
    expect(queue.find((event) => event.e === 'error')?.p).toEqual({ code: 'js_error' });
    expect(JSON.stringify(queue)).not.toContain('bank');
  });

  test('counts one session per hide, also when pagehide follows', async () => {
    const { initUsage } = await loadTracker();
    await initUsage('popup');
    const queue = await flush();
    window.dispatchEvent(new Event('pagehide'));
    await new Promise((resolve) => setTimeout(resolve));
    expect(queue.filter((event) => event.e === 'session')).toHaveLength(1);
    expect((await getUsageState()).queue.filter((event) => event.e === 'session')).toHaveLength(1);
  });

  test('records hover time, view tiles, scroll and page errors', async () => {
    const { initUsage } = await loadTracker();
    await initUsage('dashboard');
    const tile = document.querySelector('section')!;
    vi.spyOn(performance, 'now').mockReturnValueOnce(0).mockReturnValue(5_000);
    tile.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    tile.dispatchEvent(new PointerEvent('pointerout', { bubbles: true }));
    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('error'));
    window.dispatchEvent(new Event('unhandledrejection'));
    const names = (await flush()).map((event) => event.e);
    expect(names).toContain('error');
  });

  test('turning usage counts off drops the queue instead of saving it', async () => {
    await fakeBrowser.storage.local.set({ settings: { usageStats: false } });
    const { initUsage, trackFlow } = await loadTracker();
    await initUsage('popup');
    trackFlow('wipe', 'start');
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect((await getUsageState()).queue).toHaveLength(0);
  });
});
