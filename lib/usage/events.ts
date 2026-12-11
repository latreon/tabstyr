import { COUNT_BUCKETS, DAY_BUCKETS, MS_BUCKETS, SCROLL_BUCKETS, VIEWPORT_BUCKETS } from './buckets';

// The one list of what optional usage stats may contain. The extension builds events
// from it and the stats worker checks every incoming event against the same list, so
// nothing outside it (a site, a URL, a title, free text) is ever stored. Every value
// is an id set in our own markup, a fixed word, or a coarse bucket.

export const USAGE_SURFACES = ['dashboard', 'popup', 'sidepanel'] as const;
export const USAGE_BROWSERS = ['chrome', 'edge', 'firefox', 'safari', 'opera', 'other'] as const;
export const USAGE_OS = ['mac', 'windows', 'linux', 'android', 'other'] as const;
export const USAGE_THEMES = ['light', 'dark', 'system'] as const;
export const USAGE_FLOWS = [
  'onboarding', 'export_json', 'export_csv', 'export_encrypted', 'import_csv', 'restore', 'merge', 'decrypt',
  'wipe', 'page_toast', 'consent',
] as const;
export const USAGE_STEPS = ['start', 'done', 'fail', 'cancel'] as const;
export const USAGE_ERROR_CODES = ['js_error', 'promise_rejection', 'load_failed'] as const;
const BACKUP_VALUES = ['off', 'weekly', 'biweekly', 'monthly'] as const;
const FOCUS_VALUES = ['10-30', '35-50', '55-70', '75-90'] as const;

export type UsageSurface = (typeof USAGE_SURFACES)[number];

// 'id' is a short snake_case name from our markup. A list means one of those words.
type PropSpec = 'id' | 'bool' | readonly string[];

export const USAGE_EVENTS = {
  app_open: { load: MS_BUCKETS, history: DAY_BUCKETS },
  session: { length: MS_BUCKETS, scroll: SCROLL_BUCKETS },
  click: { id: 'id' },
  first_action: { id: 'id', after: MS_BUCKETS },
  hover: { id: 'id', time: MS_BUCKETS },
  view: { id: 'id', time: MS_BUCKETS },
  rage_click: { id: 'id' },
  dead_click: { id: 'id' },
  flow: { flow: USAGE_FLOWS, step: USAGE_STEPS },
  error: { code: USAGE_ERROR_CODES },
  settings: {
    theme: USAGE_THEMES, stale: DAY_BUCKETS, audio: 'bool', notify: 'bool', page_toast: 'bool', backup: BACKUP_VALUES,
    categories: COUNT_BUCKETS, excluded: COUNT_BUCKETS, budgets: COUNT_BUCKETS, focus: FOCUS_VALUES, paused: 'bool',
  },
} as const satisfies Record<string, Record<string, PropSpec>>;

export type UsageEventName = keyof typeof USAGE_EVENTS;
export type UsageProps = Record<string, string | boolean>;

/** One event on the wire: name, surface, props. No time: the worker records the day. */
export interface UsageEvent {
  e: UsageEventName;
  s: UsageSurface;
  p: UsageProps;
}

export interface UsageContext {
  v: string;
  browser: (typeof USAGE_BROWSERS)[number];
  os: (typeof USAGE_OS)[number];
  lang: string;
  viewport: (typeof VIEWPORT_BUCKETS)[number];
}

export interface UsageBatch {
  anon: string;
  ctx: UsageContext;
  events: UsageEvent[];
}

export const MAX_BATCH_EVENTS = 100;
export const USAGE_ID_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;
const ANON_PATTERN = /^[a-f0-9]{32}$/;
const VERSION_PATTERN = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const LANGUAGE_PATTERN = /^[a-z]{2,3}(-[A-Za-z0-9]{2,4})?$/;

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T => list.includes(value as T);

function isValidProp(spec: PropSpec, value: unknown): boolean {
  if (spec === 'bool') return typeof value === 'boolean';
  if (spec === 'id') return typeof value === 'string' && USAGE_ID_PATTERN.test(value);
  return isOneOf(spec, value);
}

/** Checks one event against the list. Unknown names, keys or values give null. */
export function sanitizeEvent(raw: unknown): UsageEvent | null {
  if (!isRecord(raw) || !isRecord(raw.p)) return null;
  if (!isOneOf(Object.keys(USAGE_EVENTS) as UsageEventName[], raw.e) || !isOneOf(USAGE_SURFACES, raw.s)) return null;
  const specs: Record<string, PropSpec> = USAGE_EVENTS[raw.e];
  const keys = Object.keys(specs);
  if (Object.keys(raw.p).length !== keys.length) return null;
  const props: UsageProps = {};
  for (const key of keys) {
    const value = raw.p[key];
    if (!isValidProp(specs[key]!, value)) return null;
    props[key] = value as string | boolean;
  }
  return { e: raw.e, s: raw.s, p: props };
}

export function sanitizeContext(raw: unknown): UsageContext | null {
  if (!isRecord(raw)) return null;
  const { v, browser, os, lang, viewport } = raw;
  if (typeof v !== 'string' || !VERSION_PATTERN.test(v)) return null;
  if (!isOneOf(USAGE_BROWSERS, browser) || !isOneOf(USAGE_OS, os) || !isOneOf(VIEWPORT_BUCKETS, viewport)) return null;
  if (typeof lang !== 'string' || !LANGUAGE_PATTERN.test(lang)) return null;
  return { v, browser, os, lang, viewport };
}

/** Checks a whole batch. Invalid events are dropped. No valid event, id or context gives null. */
export function sanitizeBatch(raw: unknown): UsageBatch | null {
  if (!isRecord(raw) || typeof raw.anon !== 'string' || !ANON_PATTERN.test(raw.anon)) return null;
  const ctx = sanitizeContext(raw.ctx);
  if (!ctx || !Array.isArray(raw.events)) return null;
  const events = raw.events.slice(0, MAX_BATCH_EVENTS).flatMap((event) => sanitizeEvent(event) ?? []);
  return events.length ? { anon: raw.anon, ctx, events } : null;
}
