import { sanitizeBatch } from '../../lib/usage/events';
import { REPORT_VIEWS, type ReportView } from './reports';

// The stats worker. It checks every event against the shared list in lib/usage/events.ts
// and stores no IP address. Nothing here is sold or shared.

export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  run(): Promise<unknown>;
  all<Row = Record<string, unknown>>(): Promise<{ results: Row[] }>;
  first<Row = Record<string, unknown>>(): Promise<Row | null>;
}
export interface D1Like {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<unknown>;
}
export interface Env {
  DB: D1Like;
  ADMIN_TOKEN?: string;
  ADMIN_PAGE?: { fetch(request: Request): Promise<Response> };
}

export const MAX_BODY_BYTES = 64 * 1024;
export const MAX_EVENTS_PER_ANON_PER_DAY = 2_000;
export const RETENTION_MONTHS = 13;
const DEFAULT_REPORT_DAYS = 30;
const MAX_REPORT_DAYS = 400;
const ANON_PATTERN = /^[a-f0-9]{32}$/;

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'content-type': 'application/json' } });
}

const today = (now: Date) => now.toISOString().slice(0, 10);

function daysAgo(now: Date, days: number): string {
  return today(new Date(now.getTime() - days * 86_400_000));
}

function monthsAgo(now: Date, months: number): string {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() - months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return today(new Date(Date.UTC(year, month, Math.min(now.getUTCDate(), lastDay))));
}

async function handleEvents(request: Request, env: Env, now: Date): Promise<Response> {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) return json({ error: 'too_large' }, 413);
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return json({ error: 'too_large' }, 413);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return json({ error: 'bad_json' }, 400);
  }
  const batch = sanitizeBatch(raw);
  if (!batch) return json({ error: 'invalid' }, 400);

  const day = today(now);
  const used = await env.DB.prepare('SELECT COUNT(*) AS total FROM events WHERE anon = ? AND day = ?').bind(batch.anon, day).first<{ total: number }>();
  if ((used?.total ?? 0) + batch.events.length > MAX_EVENTS_PER_ANON_PER_DAY) return json({ error: 'rate_limited' }, 429);

  // Each insert checks the count again, so two batches arriving together cannot pass the daily limit.
  const insert =
    'INSERT INTO events (day, anon, v, browser, os, lang, viewport, surface, event, props) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM events WHERE anon = ? AND day = ?) < ?';
  const { v, browser, os, lang, viewport } = batch.ctx;
  await env.DB.batch(
    batch.events.map((event) =>
      env.DB.prepare(insert).bind(day, batch.anon, v, browser, os, lang, viewport, event.s, event.e, JSON.stringify(event.p), batch.anon, day, MAX_EVENTS_PER_ANON_PER_DAY),
    ),
  );
  return json({ accepted: batch.events.length }, 202);
}

async function handleDelete(request: Request, env: Env): Promise<Response> {
  let anon: unknown;
  try {
    anon = (JSON.parse(await request.text()) as { anon?: unknown }).anon;
  } catch {
    return json({ error: 'bad_json' }, 400);
  }
  if (typeof anon !== 'string' || !ANON_PATTERN.test(anon)) return json({ error: 'invalid' }, 400);
  await env.DB.prepare('DELETE FROM events WHERE anon = ?').bind(anon).run();
  return json({ deleted: true });
}

function isAdmin(request: Request, env: Env): boolean {
  const expected = env.ADMIN_TOKEN;
  if (!expected) return false;
  const given = request.headers.get('authorization') ?? '';
  const wanted = `Bearer ${expected}`;
  if (given.length !== wanted.length) return false;
  let difference = 0;
  for (let index = 0; index < wanted.length; index++) difference |= given.charCodeAt(index) ^ wanted.charCodeAt(index);
  return difference === 0;
}

async function handleWipeAll(request: Request, env: Env): Promise<Response> {
  if (!isAdmin(request, env)) return json({ error: 'unauthorized' }, 401);
  await env.DB.prepare('DELETE FROM events').run();
  return json({ deleted: true });
}

async function handleReport(request: Request, env: Env, now: Date): Promise<Response> {
  if (!isAdmin(request, env)) return json({ error: 'unauthorized' }, 401);
  const url = new URL(request.url);
  const view = url.searchParams.get('view') as ReportView | null;
  if (!view || !Object.hasOwn(REPORT_VIEWS, view)) return json({ error: 'unknown_view', views: Object.keys(REPORT_VIEWS) }, 400);
  const requested = Number(url.searchParams.get('days'));
  const days = Number.isInteger(requested) && requested > 0 ? Math.min(requested, MAX_REPORT_DAYS) : DEFAULT_REPORT_DAYS;
  const { results } = await env.DB.prepare(REPORT_VIEWS[view]).bind(daysAgo(now, days)).all();
  return json({ view, days, rows: results });
}

export async function handleRequest(request: Request, env: Env, now = new Date()): Promise<Response> {
  try {
    return await routeRequest(request, env, now);
  } catch (error) {
    // Without this line a database failure leaves no trace.
    console.error('[usage] request failed', error);
    return json({ error: 'server_error' }, 500);
  }
}

async function routeRequest(request: Request, env: Env, now: Date): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method === 'GET' && pathname === '/v1/health') return json({ ok: true });
  if (request.method === 'POST' && pathname === '/v1/events') return handleEvents(request, env, now);
  if (request.method === 'DELETE' && pathname === '/v1/me') return handleDelete(request, env);
  if (request.method === 'DELETE' && pathname === '/v1/admin/events') return handleWipeAll(request, env);
  if (request.method === 'GET' && pathname === '/v1/report') return handleReport(request, env, now);
  // The dashboard page lives in the tabstyr-admin worker, reached through a service binding.
  if (request.method === 'GET' && pathname === '/admin' && env.ADMIN_PAGE) return env.ADMIN_PAGE.fetch(new Request(new URL('/', request.url)));
  return json({ error: 'not_found' }, 404);
}

export async function deleteExpired(env: Env, now = new Date()): Promise<void> {
  await env.DB.prepare('DELETE FROM events WHERE day < ?').bind(monthsAgo(now, RETENTION_MONTHS)).run();
}

export default {
  fetch: (request: Request, env: Env) => handleRequest(request, env),
  scheduled: (_controller: unknown, env: Env) => deleteExpired(env),
};
