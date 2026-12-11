import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { getUsageState, setUsageConsent } from '@/lib/usage/store';
import { initUsage, trackEvent, trackFlow } from '@/lib/usage/track';

vi.mock('@/lib/db/repo', () => ({ getAllDailyStats: vi.fn(async () => [{ date: '2026-01-01' }, { date: '2026-01-02' }]) }));

async function flush() {
  Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.waitFor(async () => expect((await getUsageState()).queue.length).toBeGreaterThan(0));
  return (await getUsageState()).queue;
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
  afterEach(async () => {
    await setUsageConsent(false);
    vi.restoreAllMocks();
  });

  test('records nothing while stats are off', async () => {
    const add = vi.spyOn(document, 'addEventListener');
    await initUsage('popup');
    expect(add).not.toHaveBeenCalledWith('click', expect.anything(), true);
    trackFlow('wipe', 'start');
    click(document.getElementById('marked')!);
    expect((await getUsageState()).queue).toHaveLength(0);
  });

  test('records clicks, the first action, plain controls and dead clicks as ids only', async () => {
    await setUsageConsent(true);
    await initUsage('dashboard');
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
    expect(JSON.stringify(queue)).not.toContain('github');
    expect(queue.every((event) => event.s === 'dashboard')).toBe(true);
  });

  test('records a rage click on three fast clicks', async () => {
    await setUsageConsent(true);
    await initUsage('popup');
    const button = document.getElementById('marked')!;
    click(button);
    click(button);
    click(button);
    expect((await flush()).filter((event) => event.e === 'rage_click')).toHaveLength(1);
  });

  test('records time hovered, flows and session on hide', async () => {
    await setUsageConsent(true);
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
    await setUsageConsent(true);
    await initUsage('popup');
    window.dispatchEvent(new ErrorEvent('error', { message: 'secret https://bank.example' }));
    const queue = await flush();
    expect(queue.find((event) => event.e === 'error')?.p).toEqual({ code: 'js_error' });
    expect(JSON.stringify(queue)).not.toContain('bank');
  });

  test('stops when stats are turned off', async () => {
    await setUsageConsent(true);
    await initUsage('popup');
    await setUsageConsent(false);
    await vi.waitFor(() => undefined);
    click(document.getElementById('marked')!);
    document.dispatchEvent(new Event('visibilitychange'));
    expect((await getUsageState()).queue).toHaveLength(0);
  });
});
