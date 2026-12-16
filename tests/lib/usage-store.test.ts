import { beforeEach, describe, expect, test } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { MAX_QUEUED_EVENTS, createAnonId, enqueueUsageEvents, getUsageState } from '@/lib/usage/store';

const click = { e: 'click', s: 'popup', p: { id: 'ok' } } as const;

describe('usage store', () => {
  beforeEach(() => fakeBrowser.reset());

  test('starts empty, with no id until events are queued', async () => {
    expect(await getUsageState()).toMatchObject({ anon: '', queue: [] });
  });

  test('anon ids are 32 hex characters', () => {
    expect(createAnonId()).toMatch(/^[a-f0-9]{32}$/);
    expect(createAnonId()).not.toBe(createAnonId());
  });

  test('the first queued events create an id that then stays', async () => {
    const first = await enqueueUsageEvents([click]);
    expect(first.anon).toMatch(/^[a-f0-9]{32}$/);
    expect((await enqueueUsageEvents([click])).anon).toBe(first.anon);
  });

  test('the queue keeps the newest events up to the cap', async () => {
    await enqueueUsageEvents(Array.from({ length: MAX_QUEUED_EVENTS + 20 }, () => click));
    expect((await getUsageState()).queue).toHaveLength(MAX_QUEUED_EVENTS);
  });

  test('ignores broken stored data', async () => {
    await fakeBrowser.storage.local.set({ usage: { enabled: 'yes', anon: 5, queue: 'x', lastSentAt: 'no' } });
    expect(await getUsageState()).toMatchObject({ anon: '', queue: [], lastSentAt: 0 });
  });
});
