import { browser } from 'wxt/browser';
import { getSettings } from '@/lib/settings';
import { dateKey } from '@/lib/time';
import type { Settings } from '@/lib/types';
import { bucketCount, bucketDays, bucketViewport } from './buckets';
import {
  MAX_BATCH_EVENTS,
  USAGE_BROWSERS,
  USAGE_OS,
  type UsageBatch,
  type UsageContext,
  type UsageEvent,
  type UsageProps,
} from './events';
import { getUsageState, updateUsageState } from './store';

// Where stats go. Empty means this build has no stats: nothing is collected or sent and
// the manifest keeps connect-src 'none'. Set WXT_USAGE_ENDPOINT when you build.
export const USAGE_ENDPOINT = ((import.meta.env.WXT_USAGE_ENDPOINT as string | undefined) ?? '').replace(/\/+$/, '');
export const MIN_SEND_GAP_MS = 5 * 60_000;

function detectBrowser(userAgent: string): UsageContext['browser'] {
  if (/Edg\//.test(userAgent)) return 'edge';
  if (/OPR\/|Opera/.test(userAgent)) return 'opera';
  if (/Firefox\//.test(userAgent)) return 'firefox';
  if (/Chrome\//.test(userAgent)) return 'chrome';
  if (/Safari\//.test(userAgent)) return 'safari';
  return 'other';
}

function detectOs(userAgent: string): UsageContext['os'] {
  if (/Android/.test(userAgent)) return 'android';
  if (/Mac OS X|Macintosh/.test(userAgent)) return 'mac';
  if (/Windows/.test(userAgent)) return 'windows';
  if (/Linux|X11/.test(userAgent)) return 'linux';
  return 'other';
}

export function buildUsageContext(): UsageContext {
  const userAgent = navigator.userAgent;
  const browserName = detectBrowser(userAgent);
  const osName = detectOs(userAgent);
  return {
    v: browser.runtime.getManifest().version,
    browser: USAGE_BROWSERS.includes(browserName) ? browserName : 'other',
    os: USAGE_OS.includes(osName) ? osName : 'other',
    lang: (navigator.language || 'en').split('-')[0]!.toLowerCase(),
    viewport: bucketViewport(window.innerWidth),
  };
}

/** Coarse picture of the settings. Only buckets and on/off values, never lists or names. */
export function buildSettingsSnapshot(settings: Settings): UsageProps {
  const focus = settings.focusTarget;
  return {
    theme: settings.theme,
    stale: bucketDays(settings.staleDays),
    audio: settings.audioEnabled,
    notify: settings.notificationsEnabled,
    page_toast: settings.pageToast,
    backup: settings.autoExportDays <= 0 ? 'off' : settings.autoExportDays <= 7 ? 'weekly' : settings.autoExportDays <= 14 ? 'biweekly' : 'monthly',
    categories: bucketCount(settings.customCategories.length),
    excluded: bucketCount(settings.excludedDomains.length),
    budgets: bucketCount(Object.keys(settings.categoryBudgets).length),
    focus: focus < 35 ? '10-30' : focus < 55 ? '35-50' : focus < 75 ? '55-70' : '75-90',
    paused: settings.trackingPaused,
  };
}

/** Marks today's settings snapshot as taken. Returns true when it was not taken yet. */
export async function claimSettingsSnapshot(now = Date.now()): Promise<boolean> {
  const day = dateKey(now);
  let isFirst = false;
  await updateUsageState((state) => {
    isFirst = state.lastSnapshotDay !== day;
    return isFirst ? { lastSnapshotDay: day } : {};
  });
  return isFirst;
}

/** Sends the queue in batches. At most once every 5 minutes, also after a failed send. */
export async function sendQueuedUsage(now = Date.now()): Promise<boolean> {
  if (!USAGE_ENDPOINT || !(await getSettings()).usageStatsEnabled) return false;
  // The attempt is claimed before the request, so a second page or a failed send waits for the gap.
  let isClaimed = false;
  const state = await updateUsageState((current) => {
    isClaimed = !!current.anon && current.queue.length > 0 && now - current.lastSentAt >= MIN_SEND_GAP_MS;
    return isClaimed ? { lastSentAt: now } : {};
  });
  if (!isClaimed) return false;
  const events: UsageEvent[] = state.queue.slice(0, MAX_BATCH_EVENTS);
  const batch: UsageBatch = { anon: state.anon, ctx: buildUsageContext(), events };
  let response: Response;
  try {
    // text/plain keeps this a simple request, so the browser sends no preflight first.
    response = await fetch(`${USAGE_ENDPOINT}/v1/events`, { method: 'POST', body: JSON.stringify(batch), headers: { 'content-type': 'text/plain' }, keepalive: true });
  } catch {
    return false;
  }
  // A rejected batch (4xx except 429) can never succeed, so it is dropped too.
  const isRejected = response.status >= 400 && response.status < 500 && response.status !== 429;
  if (!response.ok && !isRejected) return false;
  await updateUsageState((latest) => (latest.anon === state.anon ? { queue: latest.queue.slice(events.length) } : {}));
  return response.ok;
}

/** Asks the stats server to delete everything held for this anonymous id. Errors are ignored. */
export async function deleteRemoteUsage(): Promise<void> {
  if (!USAGE_ENDPOINT) return;
  try {
    const { anon } = await getUsageState();
    if (anon) await fetch(`${USAGE_ENDPOINT}/v1/me`, { method: 'DELETE', body: JSON.stringify({ anon }), headers: { 'content-type': 'text/plain' }, keepalive: true });
  } catch {
    // The local copy is removed either way.
  }
}
