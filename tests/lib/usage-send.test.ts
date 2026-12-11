import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { DEFAULT_SETTINGS } from '@/lib/settings';
import { enqueueUsageEvents, getUsageState, setUsageConsent } from '@/lib/usage/store';

const click = { e: 'click', s: 'popup', p: { id: 'ok' } } as const;

async function loadSender(endpoint: string) {
  vi.resetModules();
  vi.stubEnv('WXT_USAGE_ENDPOINT', endpoint);
  return import('@/lib/usage/send');
}

describe('usage sender', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    fakeBrowser.runtime.getManifest = () => ({ version: '2.5.0' }) as never;
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  test('sends nothing when the build has no endpoint', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { sendQueuedUsage } = await loadSender('');
    await setUsageConsent(true);
    await enqueueUsageEvents([click]);
    expect(await sendQueuedUsage()).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test('sends nothing while stats are off', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { sendQueuedUsage } = await loadSender('https://stats.test');
    expect(await sendQueuedUsage()).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test('sends the queue once, with fixed words only, and clears it', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 202 }));
    const { sendQueuedUsage, MIN_SEND_GAP_MS } = await loadSender('https://stats.test/');
    const { anon } = await setUsageConsent(true);
    await enqueueUsageEvents([click, click]);
    expect(await sendQueuedUsage(1_000_000)).toBe(true);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe('https://stats.test/v1/events');
    expect(init).toMatchObject({ method: 'POST', keepalive: true, headers: { 'content-type': 'text/plain' } });
    const body = JSON.parse(init!.body as string);
    expect(body.anon).toBe(anon);
    expect(body.events).toHaveLength(2);
    expect(Object.keys(body.ctx).sort()).toEqual(['browser', 'lang', 'os', 'v', 'viewport']);
    expect((await getUsageState()).queue).toHaveLength(0);

    await enqueueUsageEvents([click]);
    expect(await sendQueuedUsage(1_000_000 + MIN_SEND_GAP_MS - 1)).toBe(false);
    expect(await sendQueuedUsage(1_000_000 + MIN_SEND_GAP_MS)).toBe(true);
  });

  test('keeps the queue when the send fails', async () => {
    const { sendQueuedUsage } = await loadSender('https://stats.test');
    await setUsageConsent(true);
    await enqueueUsageEvents([click]);
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 500 }));
    expect(await sendQueuedUsage()).toBe(false);
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'));
    expect(await sendQueuedUsage()).toBe(false);
    expect((await getUsageState()).queue).toHaveLength(1);
  });

  test('turning off deletes the local id and asks the server to delete its rows', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    const { disableUsage } = await loadSender('https://stats.test');
    const { anon } = await setUsageConsent(true);
    await disableUsage();
    expect(await getUsageState()).toMatchObject({ enabled: false, anon: '' });
    expect(fetchSpy).toHaveBeenCalledWith('https://stats.test/v1/me', expect.objectContaining({ method: 'DELETE', body: JSON.stringify({ anon }) }));
    fetchSpy.mockRejectedValueOnce(new Error('offline'));
    await setUsageConsent(true);
    await expect(disableUsage()).resolves.toBeUndefined();
  });

  test('reset gives a new id', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    const { resetUsageIdAndData } = await loadSender('https://stats.test');
    await resetUsageIdAndData();
    expect((await getUsageState()).enabled).toBe(false);
    const first = await setUsageConsent(true);
    await resetUsageIdAndData();
    const after = await getUsageState();
    expect(after.enabled).toBe(true);
    expect(after.anon).not.toBe(first.anon);
  });

  test('the settings snapshot holds only buckets and on/off values', async () => {
    const { buildSettingsSnapshot } = await loadSender('');
    const snapshot = buildSettingsSnapshot({ ...DEFAULT_SETTINGS, excludedDomains: ['bank.example', 'a.test'], autoExportDays: 7, focusTarget: 60, trackingPaused: true });
    expect(snapshot).toMatchObject({ excluded: '1-2', backup: 'weekly', focus: '55-70', paused: true });
    expect(JSON.stringify(snapshot)).not.toContain('bank');
    for (const days of [0, 10, 30, 90]) expect(['off', 'biweekly', 'monthly']).toContain(buildSettingsSnapshot({ ...DEFAULT_SETTINGS, autoExportDays: days }).backup);
    for (const focus of [20, 40, 60, 80]) expect(buildSettingsSnapshot({ ...DEFAULT_SETTINGS, focusTarget: focus }).focus).toBeTruthy();
  });

  test('the snapshot is claimed once a day', async () => {
    const { claimSettingsSnapshot } = await loadSender('');
    expect(await claimSettingsSnapshot()).toBe(false);
    await setUsageConsent(true);
    expect(await claimSettingsSnapshot(Date.parse('2026-06-17T10:00:00'))).toBe(true);
    expect(await claimSettingsSnapshot(Date.parse('2026-06-17T20:00:00'))).toBe(false);
    expect(await claimSettingsSnapshot(Date.parse('2026-06-18T10:00:00'))).toBe(true);
  });

  test('context names the browser and system with fixed words', async () => {
    const { buildUsageContext } = await loadSender('');
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36 Edg/120');
    expect(buildUsageContext()).toMatchObject({ browser: 'edge', os: 'mac' });
    for (const [userAgent, browserName, osName] of [
      ['Mozilla/5.0 (X11; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0', 'firefox', 'linux'],
      ['Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537 OPR/100', 'opera', 'windows'],
      ['Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537', 'chrome', 'android'],
      ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Version/17 Safari/605', 'safari', 'mac'],
      ['curl/8', 'other', 'other'],
    ] as const) {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
      expect(buildUsageContext()).toMatchObject({ browser: browserName, os: osName });
    }
  });
});
