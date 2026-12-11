import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { beforeEach, describe, expect, test } from 'vitest';
import worker, { MAX_EVENTS_PER_ANON_PER_DAY, deleteExpired, handleRequest, type D1Like, type D1Statement, type Env } from '../../usage-worker/src/index';
import { REPORT_VIEWS } from '../../usage-worker/src/reports';

// Loaded with require because vite does not list node:sqlite as a built-in on every Node 22.
const { DatabaseSync: Database } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

// A real SQLite database behind the same small interface the worker uses for D1.
function createDatabase(): D1Like & { raw: DatabaseSync } {
  const raw = new Database(':memory:');
  raw.exec(readFileSync('usage-worker/schema.sql', 'utf8'));
  const statement = (sql: string, values: SQLInputValue[] = []): D1Statement => ({
    bind: (...next) => statement(sql, next as SQLInputValue[]),
    run: async () => raw.prepare(sql).run(...values),
    all: async <Row>() => ({ results: raw.prepare(sql).all(...values) as Row[] }),
    first: async <Row>() => (raw.prepare(sql).get(...values) as Row | undefined) ?? null,
  });
  return {
    raw,
    prepare: (sql) => statement(sql),
    batch: async (statements) => {
      for (const item of statements) await item.run();
    },
  };
}

const anon = 'ab'.repeat(16);
const context = { v: '2.5.0', browser: 'chrome', os: 'mac', lang: 'en', viewport: 'lg' };
const now = new Date('2026-06-17T10:00:00Z');
const post = (body: unknown, path = '/v1/events') => new Request(`https://x.test${path}`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'content-type': 'text/plain' } });

describe('usage worker', () => {
  let db: ReturnType<typeof createDatabase>;
  let env: Env;
  beforeEach(() => {
    db = createDatabase();
    env = { DB: db, ADMIN_TOKEN: 'secret-token' };
  });
  const rows = () => db.raw.prepare('SELECT * FROM events').all() as Record<string, string>[];

  test('health', async () => {
    const response = await handleRequest(new Request('https://x.test/v1/health'), env, now);
    expect(await response.json()).toEqual({ ok: true });
  });

  test('stores valid events with the server day and no extra fields', async () => {
    const response = await handleRequest(post({ anon, ctx: context, events: [{ e: 'click', s: 'popup', p: { id: 'popup_pause' } }] }), env, now);
    expect(response.status).toBe(202);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({ day: '2026-06-17', anon, surface: 'popup', event: 'click', props: '{"id":"popup_pause"}', browser: 'chrome' });
    expect(Object.keys(rows()[0]!)).not.toContain('ip');
  });

  test('drops events that do not pass the list, and rejects a batch with none', async () => {
    const mixed = await handleRequest(post({ anon, ctx: context, events: [{ e: 'click', s: 'popup', p: { id: 'github.com' } }, { e: 'click', s: 'popup', p: { id: 'ok' } }] }), env, now);
    expect(mixed.status).toBe(202);
    expect(rows()).toHaveLength(1);
    const none = await handleRequest(post({ anon, ctx: context, events: [{ e: 'click', s: 'popup', p: { id: 'https://a.com' } }] }), env, now);
    expect(none.status).toBe(400);
    expect(rows()).toHaveLength(1);
  });

  test('rejects bad json and big bodies', async () => {
    expect((await handleRequest(post('{nope'), env, now)).status).toBe(400);
    expect((await handleRequest(post('x'.repeat(70_000)), env, now)).status).toBe(413);
  });

  test('limits events per anonymous id per day', async () => {
    const events = Array.from({ length: 100 }, () => ({ e: 'click', s: 'popup', p: { id: 'ok' } }));
    db.raw.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${MAX_EVENTS_PER_ANON_PER_DAY - 50}) INSERT INTO events (day, anon, v, browser, os, lang, viewport, surface, event, props) SELECT '2026-06-17', '${anon}', '2.5.0', 'chrome', 'mac', 'en', 'lg', 'popup', 'click', '{"id":"ok"}' FROM n`);
    expect((await handleRequest(post({ anon, ctx: context, events }), env, now)).status).toBe(429);
  });

  test('deletes everything for one anonymous id', async () => {
    await handleRequest(post({ anon, ctx: context, events: [{ e: 'click', s: 'popup', p: { id: 'ok' } }] }), env, now);
    await handleRequest(post({ anon: 'cd'.repeat(16), ctx: context, events: [{ e: 'click', s: 'popup', p: { id: 'ok' } }] }), env, now);
    const response = await handleRequest(new Request('https://x.test/v1/me', { method: 'DELETE', body: JSON.stringify({ anon }) }), env, now);
    expect(response.status).toBe(200);
    expect(rows()).toHaveLength(1);
    expect((await handleRequest(new Request('https://x.test/v1/me', { method: 'DELETE', body: '{"anon":"x"}' }), env, now)).status).toBe(400);
    expect((await handleRequest(new Request('https://x.test/v1/me', { method: 'DELETE', body: 'nope' }), env, now)).status).toBe(400);
  });

  test('reports need the admin token', async () => {
    const report = (headers: Record<string, string> = {}, query = 'view=features') => handleRequest(new Request(`https://x.test/v1/report?${query}`, { headers }), env, now);
    expect((await report()).status).toBe(401);
    expect((await report({ authorization: 'Bearer wrong-token' })).status).toBe(401);
    expect((await report({ authorization: 'Bearer secret-token' }, 'view=nope')).status).toBe(400);
    expect((await report({ authorization: 'Bearer secret-token' })).status).toBe(200);
    env.ADMIN_TOKEN = undefined;
    expect((await report({ authorization: 'Bearer secret-token' })).status).toBe(401);
  });

  test('every saved report runs and returns the expected numbers', async () => {
    const send = (body: unknown, when: Date) => handleRequest(post(body), env, when);
    const click = (id: string) => ({ e: 'click', s: 'dashboard', p: { id } });
    await send({ anon, ctx: context, events: [click('export'), click('export'), { e: 'rage_click', s: 'dashboard', p: { id: 'export' } }, { e: 'flow', s: 'dashboard', p: { flow: 'wipe', step: 'start' } }, { e: 'error', s: 'popup', p: { code: 'js_error' } }, { e: 'app_open', s: 'popup', p: { load: '1-3s', history: '8-30' } }, { e: 'hover', s: 'popup', p: { id: 'tile', time: '1-3s' } }] }, new Date('2026-06-10T10:00:00Z'));
    await send({ anon, ctx: context, events: [click('export')] }, new Date('2026-06-11T10:00:00Z'));
    const report = async (view: string) => ((await (await handleRequest(new Request(`https://x.test/v1/report?view=${view}&days=30`, { headers: { authorization: 'Bearer secret-token' } }), env, now)).json()) as { rows: Record<string, unknown>[] }).rows;
    for (const view of Object.keys(REPORT_VIEWS)) expect(Array.isArray(await report(view))).toBe(true);
    expect(await report('features')).toEqual([{ element: 'export', surface: 'dashboard', clicks: 3, users: 1 }]);
    expect(await report('retention')).toEqual([{ cohort: '2026-06-10', users: 1, day1: 1, day7: 0 }]);
    expect(await report('funnels')).toEqual([{ flow: 'wipe', step: 'start', total: 1, users: 1 }]);
    expect(await report('repeated')).toEqual([{ event: 'rage_click', element: 'export', total: 1, users: 1 }]);
    expect(await report('errors')).toMatchObject([{ code: 'js_error', total: 1 }]);
    expect(await report('load')).toEqual([{ history: '8-30', load: '1-3s', total: 1 }]);
    expect(await report('attention')).toEqual([{ event: 'hover', element: 'tile', time: '1-3s', total: 1 }]);
  });

  test('serves the admin page, answers CORS and unknown paths', async () => {
    const page = await handleRequest(new Request('https://x.test/admin'), env, now);
    expect(page.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(await page.text()).toContain('TabStyr usage');
    expect((await handleRequest(new Request('https://x.test/v1/events', { method: 'OPTIONS' }), env, now)).status).toBe(204);
    expect((await handleRequest(new Request('https://x.test/nope'), env, now)).status).toBe(404);
  });

  test('deletes events older than 13 months', async () => {
    for (const when of ['2025-05-01T00:00:00Z', '2025-06-20T00:00:00Z']) {
      await handleRequest(post({ anon, ctx: context, events: [{ e: 'click', s: 'popup', p: { id: 'ok' } }] }), env, new Date(when));
    }
    await deleteExpired(env, now);
    expect(rows().map((row) => row.day)).toEqual(['2025-06-20']);
  });

  test('the default export wires fetch and the cron', async () => {
    expect((await worker.fetch(new Request('https://x.test/v1/health'), env)).status).toBe(200);
    await worker.scheduled({}, env);
  });
});
