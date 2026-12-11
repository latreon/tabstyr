import { beforeEach, describe, expect, test } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { MAX_QUEUED_EVENTS, createAnonId, enqueueUsageEvents, getUsageState, resetUsageId, setUsageConsent } from '@/lib/usage/store';

const click = { e: 'click', s: 'popup', p: { id: 'ok' } } as const;

describe('usage store', () => {
  beforeEach(() => fakeBrowser.reset());

  test('is off by default', async () => {
    expect(await getUsageState()).toMatchObject({ enabled: false, anon: '', queue: [] });
  });

  test('anon ids are 32 hex characters', () => {
    expect(createAnonId()).toMatch(/^[a-f0-9]{32}$/);
    expect(createAnonId()).not.toBe(createAnonId());
  });

  test('turning on makes an id and keeps it', async () => {
    const first = await setUsageConsent(true);
    expect(first.enabled).toBe(true);
    expect(first.anon).toMatch(/^[a-f0-9]{32}$/);
    expect((await setUsageConsent(true)).anon).toBe(first.anon);
  });

  test('turning off deletes the id and unsent events', async () => {
    await setUsageConsent(true);
    await enqueueUsageEvents([click]);
    const off = await setUsageConsent(false);
    expect(off).toMatchObject({ enabled: false, anon: '', queue: [] });
  });

  test('events are only queued while on', async () => {
    await enqueueUsageEvents([click]);
    expect((await getUsageState()).queue).toHaveLength(0);
    await setUsageConsent(true);
    await enqueueUsageEvents([click]);
    expect((await getUsageState()).queue).toHaveLength(1);
  });

  test('the queue keeps the newest events up to the cap', async () => {
    await setUsageConsent(true);
    await enqueueUsageEvents(Array.from({ length: MAX_QUEUED_EVENTS + 20 }, () => click));
    expect((await getUsageState()).queue).toHaveLength(MAX_QUEUED_EVENTS);
  });

  test('reset gives a new id and clears the queue, only while on', async () => {
    expect((await resetUsageId()).anon).toBe('');
    const on = await setUsageConsent(true);
    await enqueueUsageEvents([click]);
    const reset = await resetUsageId();
    expect(reset.anon).not.toBe(on.anon);
    expect(reset.queue).toHaveLength(0);
  });

  test('ignores broken stored data', async () => {
    await fakeBrowser.storage.local.set({ usage: { enabled: 'yes', anon: 5, queue: 'x', lastSentAt: 'no' } });
    expect(await getUsageState()).toMatchObject({ enabled: false, anon: '', queue: [], lastSentAt: 0 });
  });
});
