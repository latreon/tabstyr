import { describe, expect, test } from 'vitest';
import { bucketCount, bucketDays, bucketMs, bucketScroll, bucketViewport } from '@/lib/usage/buckets';
import { MAX_BATCH_EVENTS, sanitizeBatch, sanitizeContext, sanitizeEvent } from '@/lib/usage/events';

const context = { v: '2.5.0', browser: 'chrome', os: 'mac', lang: 'en', viewport: 'lg' };
const anon = 'a'.repeat(32);

describe('buckets', () => {
  test('milliseconds', () => {
    expect([0, 1_000, 5_000, 20_000, 45_000, 100_000, 400_000].map(bucketMs)).toEqual(['<1s', '1-3s', '3-10s', '10-30s', '30-60s', '1-3m', '3m+']);
  });
  test('counts', () => {
    expect([0, 2, 4, 8, 15, 99].map(bucketCount)).toEqual(['0', '1-2', '3-5', '6-10', '11-20', '21+']);
  });
  test('history days', () => {
    expect([0, 5, 20, 50, 90].map(bucketDays)).toEqual(['0', '1-7', '8-30', '31-60', '61-90']);
  });
  test('scroll depth and viewport', () => {
    expect([0.1, 0.6, 0.9, 1].map(bucketScroll)).toEqual(['25', '50', '75', '100']);
    expect([300, 600, 900, 1600].map(bucketViewport)).toEqual(['xs', 'sm', 'md', 'lg']);
  });
});

describe('sanitizeEvent', () => {
  test('accepts a valid click', () => {
    expect(sanitizeEvent({ e: 'click', s: 'popup', p: { id: 'popup_pause' } })).toEqual({ e: 'click', s: 'popup', p: { id: 'popup_pause' } });
  });

  test.each([
    'github.com',
    'https://example.com/path',
    'My Bank - Login',
    'a.b',
    'Has Space',
    '1leading_digit',
    'x'.repeat(41),
    '',
  ])('rejects an id that looks like a site, URL or title: %s', (id) => {
    expect(sanitizeEvent({ e: 'click', s: 'dashboard', p: { id } })).toBeNull();
    expect(sanitizeEvent({ e: 'dead_click', s: 'dashboard', p: { id } })).toBeNull();
  });

  test('rejects unknown events, surfaces and extra or missing props', () => {
    expect(sanitizeEvent({ e: 'page_url', s: 'popup', p: {} })).toBeNull();
    expect(sanitizeEvent({ e: 'click', s: 'landing', p: { id: 'ok' } })).toBeNull();
    expect(sanitizeEvent({ e: 'click', s: 'popup', p: { id: 'ok', url: 'x' } })).toBeNull();
    expect(sanitizeEvent({ e: 'click', s: 'popup', p: {} })).toBeNull();
    expect(sanitizeEvent({ e: 'hover', s: 'popup', p: { id: 'ok', time: '12ms' } })).toBeNull();
    expect(sanitizeEvent({ e: 'error', s: 'popup', p: { code: 'TypeError: x is undefined' } })).toBeNull();
    expect(sanitizeEvent({ e: 'settings', s: 'dashboard', p: { theme: 'dark' } })).toBeNull();
  });

  test('rejects non objects', () => {
    for (const value of [null, undefined, 1, 'click', [], { e: 'click', s: 'popup' }]) expect(sanitizeEvent(value)).toBeNull();
  });

  test('checks boolean props', () => {
    const settings = { theme: 'dark', stale: '8-30', audio: true, notify: false, page_toast: false, backup: 'weekly', categories: '3-5', excluded: '0', budgets: '1-2', focus: '55-70', paused: false };
    expect(sanitizeEvent({ e: 'settings', s: 'dashboard', p: settings })).not.toBeNull();
    expect(sanitizeEvent({ e: 'settings', s: 'dashboard', p: { ...settings, audio: 'yes' } })).toBeNull();
  });
});

describe('sanitizeContext and sanitizeBatch', () => {
  test('context needs fixed words and a version', () => {
    expect(sanitizeContext(context)).toEqual(context);
    expect(sanitizeContext({ ...context, v: 'latest' })).toBeNull();
    expect(sanitizeContext({ ...context, browser: 'Mozilla/5.0' })).toBeNull();
    expect(sanitizeContext({ ...context, lang: 'en-US-x-private-use' })).toBeNull();
    expect(sanitizeContext(null)).toBeNull();
  });

  test('keeps valid events and drops the rest', () => {
    const batch = sanitizeBatch({ anon, ctx: context, events: [{ e: 'click', s: 'popup', p: { id: 'ok' } }, { e: 'nope' }, null] });
    expect(batch?.events).toHaveLength(1);
  });

  test('rejects a bad anon id, no events, or no valid events', () => {
    const events = [{ e: 'click', s: 'popup', p: { id: 'ok' } }];
    expect(sanitizeBatch({ anon: 'short', ctx: context, events })).toBeNull();
    expect(sanitizeBatch({ anon, ctx: context, events: [] })).toBeNull();
    expect(sanitizeBatch({ anon, ctx: context, events: [{ e: 'x' }] })).toBeNull();
    expect(sanitizeBatch({ anon, ctx: context })).toBeNull();
    expect(sanitizeBatch(null)).toBeNull();
  });

  test('caps the batch size', () => {
    const events = Array.from({ length: MAX_BATCH_EVENTS + 50 }, () => ({ e: 'click', s: 'popup', p: { id: 'ok' } }));
    expect(sanitizeBatch({ anon, ctx: context, events })?.events).toHaveLength(MAX_BATCH_EVENTS);
  });
});
