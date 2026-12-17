import { browser } from 'wxt/browser';
import { TrackerEngine } from '@/lib/tracker/engine';
import { rollup } from '@/lib/tracker/aggregate';
import { findSleepable, findStale, rematchTabMeta, shouldNotify } from '@/lib/tracker/stale';
import { advanceSessionAlertState, shouldNotifySessionAlert, type SessionAlertState } from '@/lib/tracker/session-alert';
import { staleNotification, storageFullNotification, budgetNotification, sessionAlertNotification, pageToastLabels } from '@/lib/i18n/notify';
import { PAGE_TOAST_SECONDS, renderPageToast } from '@/lib/page-toast';
import { getSettings, invalidateSettings } from '@/lib/settings';
import { categorize, categoryProductivityOf, groupByCategory } from '@/lib/categories';
import { activeSeconds } from '@/lib/metrics';
import { exceededBudgets, shouldNotifyBudget } from '@/lib/budgets';
import * as repo from '@/lib/db/repo';
import { isQuotaError } from '@/lib/db/errors';
import { addDays, dateKey, RETENTION_DAYS } from '@/lib/time';
import { MAX_MONTHLY_RETENTION_MONTHS, monthKeyBefore } from '@/lib/monthly';
import { toJsonBackup } from '@/lib/export';
import { domainOf, isWebDomain, pageOf } from '@/lib/domain';
import { isExcludedDomain } from '@/lib/excluded-domains';
import { UNINSTALL_FEEDBACK_URL } from '@/lib/links';
import { captureFavicon, captureOpenTabFavicons } from '@/lib/favicon-capture';
import { recordInstallDate } from '@/lib/review-prompt';
import { deleteRemoteUsage } from '@/lib/usage/send';
import { USAGE_STORAGE_KEY } from '@/lib/usage/store';
import type { ClosedSession, EngineState, Session, Settings } from '@/lib/types';

// Firefox MV2 builds expose browserAction; Chromium MV3 exposes action.
const actionApi = browser.action ?? (browser as unknown as { browserAction: typeof browser.action }).browserAction;

const DAY_MS = 86_400_000;
// Stale-tab staleness is a days-granularity threshold, so the badge doesn't need a
// full tabMeta scan + tabs.query every heartbeat minute. Refresh it on real
// mutations (tab add/remove, settings, startup, daily) and otherwise at most this
// often. Deliberately a TIMESTAMP interval, not a "every Nth heartbeat" counter: an
// MV3 worker is evicted ~30s after each event, so a per-worker tick counter reset to
// 0 on nearly every alarm and the Nth tick was effectively never reached.
const BADGE_REFRESH_MS = 10 * 60_000;
// Cap stored tab titles. Titles are persisted in tabMeta and included in JSON
// exports; a page can set an arbitrarily long document.title, so bound it (the UI
// already truncates for display; this bounds storage + export). Well under the
// importer's 2048 ceiling.
const TITLE_MAX = 256;

// storage.session is MV3-era (Chrome 102+, Firefox 115+, Safari 16.4+). Where it's
// absent (older Safari, etc.) `browser.storage.session` is undefined and a direct
// call would throw — degrade gracefully: the engine just rebuilds from tabs.query()
// via reconcile() on the next cold start instead of restoring its in-memory state.
const sessionStore = {
  async get(key: string): Promise<Record<string, unknown>> {
    try {
      return (await browser.storage.session?.get(key)) ?? {};
    } catch {
      return {};
    }
  },
  async set(items: Record<string, unknown>): Promise<void> {
    try {
      await browser.storage.session?.set(items);
    } catch {
      /* storage.session unavailable — state is recomputed on cold start */
    }
  },
  async remove(key: string): Promise<void> {
    try {
      await browser.storage.session?.remove(key);
    } catch {
      /* storage.session unavailable */
    }
  },
};

export default defineBackground(() => {
  let enginePromise: Promise<TrackerEngine> | null = null;

  // Serialize every event handler through one promise chain. The handlers share a
  // single mutable TrackerEngine and mutate it across multiple awaits (tabs.get,
  // isInFocusedWindow, repo reads, persist). Running them concurrently let two
  // events interleave and corrupt focused/audio state or persist a stale snapshot
  // (last-writer-wins). Chaining makes each handler's read-mutate-persist atomic
  // with respect to the others; throughput is unaffected (events are sub-second).
  let queue: Promise<unknown> = Promise.resolve();

  // Last badge refresh, mirrored in storage.session so the cadence survives the
  // worker eviction that happens between heartbeats (see BADGE_REFRESH_MS).
  // null = not yet read this worker lifetime.
  let badgeRefreshedAt: number | null = null;
  // In-memory mirror of the persisted `storageWarning` flag. null = not yet read.
  // Avoids a storage.local round-trip on every successful commit.
  let storageWarned: boolean | null = null;

  // Wrap an async event listener so it runs after the previous handler finishes,
  // and so a thrown error is logged, not left as an unhandled rejection that
  // silently stops tracking for this worker.
  function guard<A extends unknown[]>(fn: (...a: A) => Promise<unknown>): (...a: A) => Promise<unknown> {
    return (...a: A) => {
      const run = queue
        .catch(() => {}) // a prior handler's failure must not break the chain
        .then(() => fn(...a))
        .then(
          (result) => result,
          (e) => {
            console.error('[tab-time] handler failed', e);
          },
        );
      queue = run;
      return run;
    };
  }

  // Single-threaded JS + the ??= singleton make concurrent listener access safe;
  // interleaved awaits can at worst lose a sub-second session between events,
  // which the 1-minute heartbeat checkpoint + reconcile bounds and repairs.
  function getEngine(): Promise<TrackerEngine> {
    enginePromise ??= (async () => {
      const { engineState } = await sessionStore.get('engineState');
      const eng = new TrackerEngine((engineState as EngineState) ?? null);
      const tabs = await browser.tabs.query({});
      const liveIds = new Set(tabs.flatMap((t) => (t.id ? [t.id] : [])));
      const closed = eng.reconcile(liveIds, Date.now());
      await persist(eng, closed);
      return eng;
    })().catch((e) => {
      // A failed init must not stick as a permanently-rejected promise (??= would
      // never retry it) — clear it so the next event rebuilds the engine.
      enginePromise = null;
      throw e;
    });
    return enginePromise;
  }

  // Attach each closed session's stable tab key (from persisted tabMeta) so per-tab
  // totals survive tabId reuse across restarts. Tabs that were focused/navigated
  // always have a meta+key (see touchTab); audio-only tabs that never had a meta
  // get a throwaway key — their sessions simply won't join any visible open tab.
  async function stampKeys(closed: ClosedSession[]): Promise<Session[]> {
    const keyByTab = new Map<number, string>();
    const out: Session[] = [];
    for (const s of closed) {
      let key = keyByTab.get(s.tabId);
      if (!key) {
        const meta = await repo.getTabMeta(s.tabId);
        key = meta?.key ?? crypto.randomUUID();
        keyByTab.set(s.tabId, key);
      }
      out.push({ ...s, tabKey: key });
    }
    return out;
  }

  async function persist(eng: TrackerEngine, closed: ClosedSession[]): Promise<void> {
    // Commit history before advancing the durable checkpoint. This favors preserving
    // measured time: if the commit fails, the old checkpoint remains retryable.
    if (closed.length) {
      const sessions = await stampKeys(closed);
      // Sessions + their daily rollup committed atomically (single transaction).
      try {
        await commitWithRecovery(sessions, rollup(sessions));
      } catch (error) {
        // `eng` has already rebased its open sessions. Discard this in-memory
        // instance so the next event reloads the still-old durable checkpoint and
        // retries the elapsed slice instead of continuing past uncommitted time.
        enginePromise = null;
        throw error;
      }
    }
    // Advance the durable checkpoint only after history is safely committed. If a
    // commit fails, the old state remains available and the elapsed slice is retried
    // after the next worker wake instead of being permanently forgotten.
    try {
      await browser.storage.session?.set({ engineState: eng.getState() });
    } catch (error) {
      // The old checkpoint predates the sessions just committed. Drop it, because a
      // cold start would credit that time a second time.
      await sessionStore.remove('engineState');
      throw error;
    }
  }

  // Commit sessions, recovering from a full disk instead of silently dropping
  // data. On QuotaExceededError: reclaim space by pruning past-retention rows and
  // retry once; if it still fails, warn the user (throttled) and leave a flag the
  // dashboard surfaces. Non-quota errors propagate to the guard() logger unchanged.
  async function commitWithRecovery(sessions: Session[], deltas: ReturnType<typeof rollup>): Promise<void> {
    try {
      await repo.commitSessions(sessions, deltas);
      await clearStorageWarning();
    } catch (e) {
      if (!isQuotaError(e)) throw e;
      const now = Date.now();
      try {
        await repo.pruneBefore(addDays(dateKey(now), -RETENTION_DAYS), now - RETENTION_DAYS * DAY_MS, monthKeyBefore(now, MAX_MONTHLY_RETENTION_MONTHS));
        await repo.commitSessions(sessions, deltas);
        await clearStorageWarning();
        return;
      } catch (retryErr) {
        if (isQuotaError(retryErr)) await warnStorageFull();
        throw retryErr;
      }
    }
  }

  // Persistent flag + one notification per day so a full disk is visible to the
  // user (notification + dashboard banner) without spamming on every write.
  async function warnStorageFull(): Promise<void> {
    try {
      const today = dateKey(Date.now());
      const { storageWarnDate } = await browser.storage.local.get('storageWarnDate');
      await browser.storage.local.set({ storageWarning: true });
      storageWarned = true;
      if (storageWarnDate === today) return; // already notified today
      await browser.storage.local.set({ storageWarnDate: today });
      if (browser.notifications) {
        const settings = await getSettings();
        await browser.notifications.create('tab-time-storage-full', {
          type: 'basic',
          iconUrl: browser.runtime.getURL('/icon/128.png'),
          title: 'TabStyr',
          message: storageFullNotification(settings.language),
        });
      }
    } catch {
      /* storage.local itself may be full — nothing more we can do */
    }
  }

  async function clearStorageWarning(): Promise<void> {
    try {
      // Read the persisted flag once per worker lifetime, then track it in memory —
      // the overwhelmingly common case (flag already false) does zero storage I/O.
      if (storageWarned === null) {
        const { storageWarning } = await browser.storage.local.get('storageWarning');
        storageWarned = !!storageWarning;
      }
      if (storageWarned) {
        await browser.storage.local.set({ storageWarning: false });
        storageWarned = false;
      }
    } catch {
      /* ignore */
    }
  }

  async function syncAudioSessions(eng: TrackerEngine, now: number): Promise<ClosedSession[]> {
    const settings = await getSettings();
    if (!settings.audioEnabled || settings.trackingPaused) return eng.syncAudio([], now);
    const audibleTabs = await browser.tabs.query({ audible: true });
    const audible = audibleTabs.flatMap((t) =>
      t.id && t.url && !t.incognito && !isExcludedDomain(domainOf(t.url), settings.excludedDomains)
        ? [{ tabId: t.id, url: t.url }]
        : [],
    );
    return eng.syncAudio(audible, now);
  }

  async function touchTab(
    tabId: number,
    now: number,
    prefetched?: { id?: number; url?: string; title?: string; incognito?: boolean } | null,
  ): Promise<void> {
    const tab = prefetched ?? (await browser.tabs.get(tabId).catch(() => null));
    if (!tab?.id) return;
    // Never persist anything about private windows.
    if (tab.incognito) return;
    const domain = domainOf(tab.url ?? '');
    // Only record metadata for real web pages — internal pages aren't "sites" and
    // shouldn't appear in the tab list or stale tracking. Same for a domain the
    // user excluded: it must be as invisible as an internal page.
    if (!isWebDomain(domain)) return;
    const settings = await getSettings();
    if (settings.trackingPaused || isExcludedDomain(domain, settings.excludedDomains)) return;
    const existing = await repo.getTabMeta(tab.id);
    await repo.upsertTabMeta({
      tabId: tab.id,
      key: existing?.key ?? crypto.randomUUID(),
      // Normalize: strip query + non-route fragments so tokens/PII never reach
      // tabMeta (which is included in JSON exports). pageOf keeps scheme+host+path
      // (+ #/ SPA route) — enough to rematch and display.
      url: pageOf(tab.url ?? ''),
      title: (tab.title ?? '').slice(0, TITLE_MAX),
      lastActiveAt: now,
      createdAt: existing?.createdAt ?? now,
      snoozedUntil: existing?.snoozedUntil,
    });
  }

  // True only when `windowId` is the browser's currently focused window. `tab.active`
  // is per-window (every window has one active tab), so without this a background
  // window's active tab could steal focus/audio tracking on URL/audio updates.
  // Platforms without the windows API degrade open (treat as focused) so tracking
  // still works there.
  async function isInFocusedWindow(windowId?: number): Promise<boolean> {
    if (windowId === undefined) return false;
    if (!browser.windows?.getLastFocused) return true;
    const win = await browser.windows.getLastFocused().catch(() => null);
    return !!win && win.focused === true && win.id === windowId;
  }

  // Refresh the badge only if it hasn't been refreshed within BADGE_REFRESH_MS.
  // The marker lives in storage.session (not a worker-scoped variable) so the
  // throttle is real across worker restarts instead of firing on every heartbeat.
  async function updateBadgeThrottled(now: number): Promise<void> {
    if (badgeRefreshedAt === null) {
      const { badgeRefreshedAt: stored } = await sessionStore.get('badgeRefreshedAt');
      badgeRefreshedAt = typeof stored === 'number' ? stored : 0;
    }
    if (now - badgeRefreshedAt < BADGE_REFRESH_MS) return;
    await updateBadge();
    badgeRefreshedAt = now;
    await sessionStore.set({ badgeRefreshedAt: now });
  }

  async function updateBadge(): Promise<void> {
    const [metas, settings, tabs] = await Promise.all([
      repo.getAllTabMeta(),
      getSettings(),
      browser.tabs.query({}),
    ]);
    const liveIds = new Set(tabs.flatMap((t) => (t.id ? [t.id] : [])));
    const stale = findStale(metas.filter((m) => liveIds.has(m.tabId)), Date.now(), settings.staleDays, settings.excludedDomains);
    // Paused overrides the stale count — it's the more important thing for the
    // user to notice at a glance, and this is the only always-visible signal
    // that nothing is being tracked right now.
    if (settings.trackingPaused) {
      await actionApi.setBadgeText({ text: '❚❚' });
      await actionApi.setBadgeBackgroundColor({ color: '#6b7280' });
      return;
    }
    await actionApi.setBadgeText({ text: stale.length ? String(stale.length) : '' });
    await actionApi.setBadgeBackgroundColor({ color: '#b0552f' });
  }

  // Shows the budget alert on the page the user is looking at. It needs the optional
  // all-sites permission, which the user grants in Settings and can revoke any time.
  async function showPageToast(message: string, language: string): Promise<void> {
    try {
      if (!(await browser.permissions.contains({ origins: ['<all_urls>'] }))) return;
      const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab?.id || !/^https?:/.test(tab.url ?? '')) return;
      const args = { message, ...pageToastLabels(language) };
      if (browser.scripting) {
        await browser.scripting.executeScript({ target: { tabId: tab.id }, func: renderPageToast, args: [args, PAGE_TOAST_SECONDS] });
      } else {
        await browser.tabs.executeScript(tab.id, { code: `(${renderPageToast.toString()})(${JSON.stringify(args)}, ${PAGE_TOAST_SECONDS})` });
      }
    } catch (error) {
      // Pages the browser protects (store pages, PDF viewer) refuse injection. The system notification still fired.
      console.warn('[background] page toast failed', error);
    }
  }

  // Per-category daily budget nudge. Sums today's active time per category and, if a
  // budget is crossed, fires at most ONE gentle notification per day (same throttle
  // shape as stale nudges). Analytics only — it never blocks a site. Runs on every
  // heartbeat: it returns before touching the database whenever notifications are off
  // or no budget is set, and gating it on a coarser cadence made it depend on worker
  // longevity, which MV3 does not provide.
  async function checkBudgets(now: number): Promise<void> {
    const settings = await getSettings();
    const canNotify = settings.notificationsEnabled && !!browser.notifications;
    if (!canNotify && !settings.pageToast) return;
    const budgets = settings.categoryBudgets;
    if (!budgets || Object.keys(budgets).length === 0) return;
    const today = dateKey(now);
    const stats = await repo.getStatsRange(today, today);
    // Feed ACTIVE seconds (audio excluded here — the single subtraction point) so
    // the budget helpers receive the same active-only shape the dashboard uses.
    const domains = stats
      .filter((s) => isWebDomain(s.domain))
      .map((s) => ({ domain: s.domain, seconds: activeSeconds(s), audioSeconds: 0 }));
    const slices = groupByCategory(domains, settings.categoryOverrides);
    const exceeded = exceededBudgets(slices, budgets);
    if (!exceeded.length) return;
    const { budgetNotifyState } = await browser.storage.local.get('budgetNotifyState');
    const prev = (budgetNotifyState as { lastDate: string }) ?? { lastDate: '' };
    if (!shouldNotifyBudget(exceeded, prev.lastDate, today)) return;
    // One nudge per day — name the first over-budget category (usually the only one).
    const message = budgetNotification(settings.language, exceeded[0]!);
    if (canNotify) {
      await browser.notifications.create('tab-time-budget', {
        type: 'basic',
        iconUrl: browser.runtime.getURL('/icon/128.png'),
        title: 'TabStyr',
        message,
      });
    }
    if (settings.pageToast) await showPageToast(message, settings.language);
    await browser.storage.local.set({ budgetNotifyState: { lastDate: today } });
  }

  // Continuous-session nudge: fires (at most once per uninterrupted visit) once the
  // currently-focused domain — if classified 'distracting' — has been continuously
  // in view for `sessionAlertMinutes`. Runs every heartbeat (not the coarser badge
  // cadence) so it fires promptly; the work itself is cheap (one settings read, one
  // categorize() call, one storage.local round-trip) and a no-op once the day's
  // settings are cached.
  async function checkSessionAlert(eng: TrackerEngine, now: number): Promise<void> {
    const settings = await getSettings();
    if (!settings.notificationsEnabled || !browser.notifications || settings.sessionAlertMinutes <= 0) return;
    const focused = eng.getState().focused;
    const domain = focused && isWebDomain(focused.domain) ? focused.domain : null;
    const { sessionAlertState } = await browser.storage.local.get('sessionAlertState');
    const prev = (sessionAlertState as SessionAlertState | undefined) ?? null;
    const state = advanceSessionAlertState(domain, prev, now);
    const category = domain ? categorize(domain, settings.categoryOverrides) : null;
    const isDistracting = !!category && categoryProductivityOf(category, settings.categoryProductivity, settings.customCategories) === 'distracting';
    const fire = shouldNotifySessionAlert(state, isDistracting, settings.sessionAlertMinutes, now);
    if (fire) {
      await browser.notifications.create('tab-time-session', {
        type: 'basic',
        iconUrl: browser.runtime.getURL('/icon/128.png'),
        title: 'TabStyr',
        message: sessionAlertNotification(settings.language, domain!, settings.sessionAlertMinutes),
      });
    }
    await browser.storage.local.set({ sessionAlertState: fire ? { ...state, notified: true } : state });
  }

  // Optional (off by default) scheduled backup: saves a JSON file to the
  // browser's normal downloads location on the same cadence as the manual
  // "Export JSON" button produces, via the `downloads` API since the service
  // worker has no page/DOM to drive a click-triggered <a download> like
  // lib/export.ts's downloadFile does. Absent on platforms without `downloads`
  // (degrades to a no-op, same as idle/notifications elsewhere in this file).
  async function runAutoExportIfDue(now: number): Promise<void> {
    if (!browser.downloads) return;
    const settings = await getSettings();
    if (settings.autoExportDays <= 0) return;
    const { autoExportState } = await browser.storage.local.get('autoExportState');
    const lastExportAt = (autoExportState as { lastExportAt?: number } | undefined)?.lastExportAt ?? 0;
    if (now - lastExportAt < settings.autoExportDays * DAY_MS) return;
    try {
      const [dailyStats, monthlyStats, sessions, tabMeta, favicons] = await Promise.all([
        repo.getAllDailyStats(),
        repo.getAllMonthlyStats(),
        repo.getAllSessions(),
        repo.getAllTabMeta(),
        repo.getAllFavicons(),
      ]);
      const json = toJsonBackup({ dailyStats, monthlyStats, sessions, tabMeta, settings, favicons }, now);
      // URL.createObjectURL doesn't exist in an MV3 service worker (confirmed:
      // it's simply absent, not just quota-limited) — a data: URL is the one
      // reliable way to hand file content to downloads.download() from here.
      // btoa() only accepts Latin1, so encode via TextEncoder first — a naive
      // btoa(json) would throw/corrupt on any non-Latin1 character (accents,
      // CJK, emoji — all realistic in a page title in the backup). Build the
      // Latin1 string in chunks: one character per byte on a multi-megabyte
      // backup rebuilt the string millions of times and stalled the worker.
      const bytes = new TextEncoder().encode(json);
      const chunks: string[] = [];
      for (let i = 0; i < bytes.length; i += 8192) {
        chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
      }
      const url = `data:application/json;base64,${btoa(chunks.join(''))}`;
      await browser.downloads.download({ url, filename: `tabstyr-backup-${dateKey(now)}.json`, saveAs: false });
      await browser.storage.local.set({ autoExportState: { lastExportAt: now } });
    } catch (e) {
      console.error('[tab-time] auto-export failed', e);
    }
  }

  async function runDailyMaintenance(now: number): Promise<void> {
    const today = dateKey(now);
    // Before pruning — an export that's about to become due should still see
    // today's data; pruning only ever drops rows already past the 90-day window.
    await runAutoExportIfDue(now);
    await repo.pruneBefore(addDays(today, -RETENTION_DAYS), now - RETENTION_DAYS * DAY_MS, monthKeyBefore(now, MAX_MONTHLY_RETENTION_MONTHS));

    const [settings, metas, tabs] = await Promise.all([
      getSettings(),
      repo.getAllTabMeta(),
      browser.tabs.query({}),
    ]);
    const liveIds = new Set(tabs.flatMap((t) => (t.id ? [t.id] : [])));
    const stale = findStale(metas.filter((m) => liveIds.has(m.tabId)), now, settings.staleDays, settings.excludedDomains);

    const { notifyState } = await browser.storage.local.get('notifyState');
    const prev = (notifyState as { lastDate: string; ids: number[] }) ?? { lastDate: '', ids: [] };
    // browser.notifications is absent on some platforms (e.g. Safari) — skip gracefully.
    // The reminder is opt-out via settings.notificationsEnabled.
    if (settings.notificationsEnabled && browser.notifications && shouldNotify(stale.map((m) => m.tabId), prev.ids, prev.lastDate, today)) {
      await browser.notifications.create('tab-time-stale', {
        type: 'basic',
        iconUrl: browser.runtime.getURL('/icon/128.png'),
        title: 'TabStyr',
        message: staleNotification(settings.language, stale.length, settings.staleDays),
      });
      await browser.storage.local.set({
        notifyState: { lastDate: today, ids: stale.map((m) => m.tabId) },
      });
    }
    await updateBadge();
  }

  // --- tracking events ---

  browser.tabs.onActivated.addListener(guard(async ({ tabId }) => {
    const eng = await getEngine();
    const now = Date.now();
    const tab = await browser.tabs.get(tabId).catch(() => null);
    if (!tab?.url || tab.incognito) {
      // Re-sync audio here too, exactly like every other focus path: switching to
      // an internal page (or a private window) can leave the tab we just left
      // playing media, and without this that became a background-audio session only
      // at the next heartbeat — losing up to a minute of audio time each time.
      const closed = eng.handleBlur(now);
      closed.push(...(await syncAudioSessions(eng, now)));
      await persist(eng, closed);
      return;
    }
    // Activation in a background window must not steal focus from the focused
    // window. Record the tab's metadata but leave the focused session intact.
    if (!(await isInFocusedWindow(tab.windowId))) {
      await touchTab(tabId, now, tab);
      await persist(eng, []);
      return;
    }
    const settings = await getSettings();
    const excluded = settings.trackingPaused || isExcludedDomain(domainOf(tab.url), settings.excludedDomains);
    const closed = eng.handleFocus(tabId, tab.url, now, !!tab.audible, excluded);
    closed.push(...(await syncAudioSessions(eng, now)));
    await touchTab(tabId, now, tab);
    await persist(eng, closed);
  }));

  // Optional-chained to match isInFocusedWindow, which already treats a missing
  // `windows` API as "degrade open". Registering this unguarded contradicted that:
  // if `windows` really were absent, the throw happened at worker start-up and took
  // EVERY listener below it with it — no tracking at all, the opposite of degrading.
  browser.windows?.onFocusChanged?.addListener(guard(async (windowId) => {
    const eng = await getEngine();
    const now = Date.now();
    // WINDOW_ID_NONE is -1 in every implementation; read it defensively so a partial
    // `windows` shim can't make this comparison throw.
    if (windowId === (browser.windows?.WINDOW_ID_NONE ?? -1)) {
      // Browser lost OS focus (user alt-tabbed to another app). Close the focused
      // session, but re-sync audio so a tab still playing media keeps counting as a
      // background-audio session — matching every other focus path. Without this,
      // audio time is lost until the browser regains focus.
      const closed = eng.handleBlur(now);
      closed.push(...(await syncAudioSessions(eng, now)));
      await persist(eng, closed);
      return;
    }
    const [tab] = await browser.tabs.query({ active: true, windowId });
    if (!tab?.id || !tab.url || tab.incognito) {
      const closed = eng.handleBlur(now);
      closed.push(...(await syncAudioSessions(eng, now)));
      await persist(eng, closed);
      return;
    }
    const settings = await getSettings();
    const excluded = settings.trackingPaused || isExcludedDomain(domainOf(tab.url), settings.excludedDomains);
    const closed = eng.handleFocus(tab.id, tab.url, now, !!tab.audible, excluded);
    closed.push(...(await syncAudioSessions(eng, now)));
    await touchTab(tab.id, now);
    await persist(eng, closed);
  }));

  // browser.idle is unavailable on some platforms (e.g. Safari). Without it,
  // tracking simply isn't idle-paused; the MAX_SESSION_MS cap still bounds gaps.
  browser.idle?.onStateChanged?.addListener(guard(async (state) => {
    const eng = await getEngine();
    const now = Date.now();
    if (state === 'active') {
      // Clear the idle flag FIRST: the user is demonstrably back even if the tab
      // they resumed on isn't trackable (internal page, private window), and the
      // early return below would otherwise leave `idle` set until the next focus
      // change — making checkpoint() force-close an open media session.
      eng.markActive();
      const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab?.id || !tab.url || tab.incognito) {
        await persist(eng, []);
        return;
      }
      const settings = await getSettings();
      const excluded = settings.trackingPaused || isExcludedDomain(domainOf(tab.url), settings.excludedDomains);
      // Input in another app also ends idle, and then the browser is not in front.
      const isBrowserFocused = await isInFocusedWindow(tab.windowId);
      const closed = isBrowserFocused ? eng.handleFocus(tab.id, tab.url, now, !!tab.audible, excluded) : [];
      closed.push(...(await syncAudioSessions(eng, now))); // resume audio after idle
      if (isBrowserFocused) await touchTab(tab.id, now);
      await persist(eng, closed);
    } else if (state === 'locked') {
      // Screen locked / system asleep — definitely away; close everything (capped).
      await persist(eng, eng.handleLocked(now));
    } else {
      // No input. A focused tab playing media keeps counting; otherwise we stop.
      await persist(eng, eng.handleIdle(now));
    }
  }));

  browser.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
    if (changeInfo.favIconUrl) void captureFavicon(tab);
  });

  browser.tabs.onUpdated.addListener(guard(async (tabId, changeInfo, tab) => {
    if (changeInfo.url === undefined && changeInfo.audible === undefined && changeInfo.title === undefined) return;
    if (tab.incognito) return; // never track private windows
    const eng = await getEngine();
    const now = Date.now();
    const closed: ClosedSession[] = [];
    if (changeInfo.url) {
      const settings = await getSettings();
      const excluded = settings.trackingPaused || isExcludedDomain(domainOf(changeInfo.url), settings.excludedDomains);
      const { focused, isIdle } = eng.getState();
      // `tab.active` alone is per-window — require the genuinely focused window so
      // a background window's active tab can't hijack the focused session.
      const inFocusedWin = !!tab.active && (await isInFocusedWindow(tab.windowId));
      // While the user is idle the navigation is background activity (a reload, a
      // redirect), so counting starts at the idle-to-active event instead.
      if (inFocusedWin && focused?.tabId !== tabId && !isIdle && isWebDomain(domainOf(changeInfo.url))) {
        // The active tab navigated from an untracked page (new-tab/internal/redirect)
        // to a real web page. The engine isn't tracking it yet, and no onActivated
        // will fire for an in-tab navigation — so start the session here. Without
        // this, "open browser → type a URL → read it" records zero time.
        closed.push(...eng.handleFocus(tabId, changeInfo.url, now, !!tab.audible, excluded));
      } else {
        closed.push(...eng.handleUrlChange(tabId, changeInfo.url, now, excluded));
      }
      if (tab.active) await touchTab(tabId, now, tab);
    }
    if (changeInfo.audible !== undefined) {
      // Only the focused window's active tab is the "focused media" tab.
      if (tab.active && eng.getState().focused?.tabId === tabId && (await isInFocusedWindow(tab.windowId))) {
        eng.setFocusedAudible(changeInfo.audible);
      }
      closed.push(...(await syncAudioSessions(eng, now)));
    }
    // A title-only change (e.g. an unread-count prefix) keeps the stored title fresh.
    if (changeInfo.title !== undefined && changeInfo.url === undefined && tab.active) await touchTab(tabId, now, tab);
    await persist(eng, closed);
  }));

  // In-page (SPA) navigation: pushState/replaceState route changes and #/ hash
  // routes that never reload the page, so `tabs.onUpdated` may not fire. We only
  // act on the focused tab's top frame and only when the normalized page actually
  // changes (pageOf strips query + non-route fragments), so this neither double-
  // counts with onUpdated (a duplicate URL no-ops) nor churns on token fragments.
  async function handleSpaNavigation(tabId: number, url: string): Promise<void> {
    const eng = await getEngine();
    const state = eng.getState();
    if (state.focused?.tabId !== tabId) return; // only the focused, tracked tab
    const now = Date.now();
    const before = state.focused.url;
    const settings = await getSettings();
    const closed = eng.handleUrlChange(tabId, url, now, isExcludedDomain(domainOf(url), settings.excludedDomains));
    if (!closed.length && eng.getState().focused?.url === before) return; // nothing changed
    await touchTab(tabId, now);
    await persist(eng, closed);
  }

  // webNavigation is absent on some platforms — optional-chain every hop so a
  // missing API degrades to onUpdated-only coverage instead of throwing.
  browser.webNavigation?.onHistoryStateUpdated?.addListener(
    guard(async (d: { tabId: number; frameId: number; url: string }) => {
      if (d.frameId !== 0) return; // top frame only — ignore iframe navigations
      await handleSpaNavigation(d.tabId, d.url);
    }),
  );
  browser.webNavigation?.onReferenceFragmentUpdated?.addListener(
    guard(async (d: { tabId: number; frameId: number; url: string }) => {
      if (d.frameId !== 0) return;
      await handleSpaNavigation(d.tabId, d.url);
    }),
  );

  browser.tabs.onRemoved.addListener(guard(async (tabId) => {
    const eng = await getEngine();
    await persist(eng, eng.handleTabRemoved(tabId, Date.now()));
    await repo.removeTabMeta(tabId);
    await updateBadge();
  }));

  // The browser kept a tab's content but changed its id (prerender activation,
  // discard/restore). Remap the live session and the stored tabMeta to the new
  // id so time keeps accruing and the stable per-tab key is preserved.
  // onReplaced (prerender/discard id swap) is Chromium-centric; absent on some
  // engines. Optional-chain the registration so it never throws at startup there.
  browser.tabs.onReplaced?.addListener(guard(async (addedTabId, removedTabId) => {
    const eng = await getEngine();
    eng.handleTabReplaced(removedTabId, addedTabId, Date.now());
    const meta = await repo.getTabMeta(removedTabId);
    if (meta) {
      await repo.upsertTabMeta({ ...meta, tabId: addedTabId });
      await repo.removeTabMeta(removedTabId);
    }
    await persist(eng, []);
  }));

  // --- alarms ---

  async function ensureAlarms(): Promise<void> {
    // alarms.create with an existing name REPLACES it — re-running this on every
    // worker wake would perpetually re-arm the 'daily' alarm. Create only if absent.
    if (!browser.alarms) return; // absent on some platforms — nothing can be scheduled
    if (!(await browser.alarms.get('heartbeat'))) {
      browser.alarms.create('heartbeat', { periodInMinutes: 1 });
    }
    if (!(await browser.alarms.get('daily'))) {
      browser.alarms.create('daily', { periodInMinutes: 60 * 24, when: Date.now() + 60_000 });
    }
  }
  void ensureAlarms();

  // One-time backfill so per-tab totals include history recorded before the stable
  // tab-key was introduced. Assigns each existing meta a key (if missing) and stamps
  // its same-run keyless sessions. Guarded by a flag so it runs at most once.
  async function migrateLegacySessionKeys(): Promise<void> {
    try {
      const { keyMigrationV2 } = await browser.storage.local.get('keyMigrationV2');
      if (keyMigrationV2) return;
      const metas = await repo.getAllTabMeta();
      const tabIdToKey = new Map<number, string>();
      for (const m of metas) {
        const key = m.key ?? crypto.randomUUID();
        if (!m.key) await repo.upsertTabMeta({ ...m, key });
        tabIdToKey.set(m.tabId, key);
      }
      await repo.backfillKeylessSessions(tabIdToKey);
      await browser.storage.local.set({ keyMigrationV2: true });
    } catch (e) {
      console.error('[tab-time] key migration failed', e);
    }
  }
  void migrateLegacySessionKeys();

  async function sleepIdleTabs(now: number): Promise<void> {
    const settings = await getSettings();
    if (!settings.autoSleepEnabled || !browser.tabs.discard) return;
    for (const tab of findSleepable(await browser.tabs.query({}), now, settings.autoSleepMinutes)) {
      // The tab may close or wake between the query and here; one failure must not stop the rest.
      await browser.tabs.discard(tab.id!).catch(() => undefined);
    }
  }

  browser.alarms?.onAlarm.addListener(guard(async (alarm) => {
    const now = Date.now();
    if (alarm.name === 'heartbeat') {
      const eng = await getEngine();
      // Refresh the focused tab's media state so an ongoing video keeps counting.
      const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
      if (tab?.id && tab.id === eng.getState().focused?.tabId) eng.setFocusedAudible(!!tab.audible);
      await persist(eng, eng.checkpoint(now));
      // After an update or browser start no focus event fires for the tab already in front.
      if (!eng.getState().focused && tab && (await isInFocusedWindow(tab.windowId))) {
        const settings = await getSettings();
        if (!settings.trackingPaused) await persist(eng, await refocusActiveTab(eng, settings, now));
      }
      // Reading one tab for days is activity, so keep it from turning stale.
      if (tab?.id && tab.id === eng.getState().focused?.tabId) await touchTab(tab.id, now, tab);
      // Every heartbeat, not the coarser badge cadence — a continuous-session nudge
      // needs to fire promptly once the threshold is crossed, not up to ~10 min late.
      await checkSessionAlert(eng, now);
      // Cheap and no-op when no budgets are set, so it runs every heartbeat rather
      // than on a cadence that a restarted worker would never reach.
      await checkBudgets(now);
      await sleepIdleTabs(now);
      // Badge is days-granularity — refresh at most every BADGE_REFRESH_MS.
      await updateBadgeThrottled(now);
    } else if (alarm.name === 'daily') {
      await runDailyMaintenance(now);
    }
  }));

  // --- lifecycle + UI commands ---

  // First install: open the dashboard so the onboarding intro is actually seen.
  // Without this a new user only sees the toolbar popup and the onboarding card
  // (which lives on the dashboard) would never surface. Only on 'install', never
  // on 'update'/'browser_update', so upgrades don't reopen a tab each time.
  browser.runtime.onInstalled.addListener((details) => {
    void captureOpenTabFavicons();
    if (details.reason === 'install') {
      void browser.tabs.create({ url: browser.runtime.getURL('/dashboard.html') });
      void recordInstallDate(Date.now());
    }
  });

  // Opened in a browser tab right before the extension is removed — the only
  // way to learn why someone left. Re-set on every worker wake (cheap, no
  // network call) rather than gating on 'install' so an update never leaves
  // it unset for a user who installed before this shipped.
  void browser.runtime.setUninstallURL?.(UNINSTALL_FEEDBACK_URL);

  browser.runtime.onStartup.addListener(guard(async () => {
    // Tab IDs reset on browser restart: re-match saved tabMeta to live tabs by URL.
    const [metas, tabs] = await Promise.all([repo.getAllTabMeta(), browser.tabs.query({})]);
    // Normalize the live URL the same way touchTab stores it, so the exact-URL
    // match still hits (stored meta.url is now pageOf-normalized).
    const live = tabs.flatMap((t) => (t.id && t.url && !t.incognito ? [{ id: t.id, url: pageOf(t.url) }] : []));
    await repo.replaceAllTabMeta(rematchTabMeta(metas, live));
    await updateBadge();
    void captureOpenTabFavicons();
  }));

  browser.notifications?.onClicked?.addListener((notificationId) => {
    // The budget nudge and the continuous-session nudge both open the dashboard to
    // the focus section; stale/other open the stale-tab manager (the historical default).
    const hash = notificationId === 'tab-time-budget' || notificationId === 'tab-time-session' ? '#focus' : '#stale';
    void browser.tabs.create({ url: browser.runtime.getURL(`/dashboard.html${hash}`) });
  });

  // Before the service worker unloads (idle eviction or browser close), flush the
  // open session's elapsed time so the ≤1-minute tail since the last heartbeat
  // isn't lost. Best-effort: the write may not finish if the worker is killed
  // immediately, but it's strictly better than dropping the tail every time.
  browser.runtime.onSuspend?.addListener(() => {
    const pendingEngine = enginePromise; // captured now: a wipe may null it before the queue runs
    if (!pendingEngine) return; // engine never woke this session — nothing open
    // Chain after any in-flight handler so the flush sees committed state, not a
    // half-applied mutation (same queue the guarded handlers use).
    queue = queue
      .catch(() => {})
      .then(async () => {
        const eng = await pendingEngine;
        await persist(eng, eng.checkpoint(Date.now()));
      })
      .catch((e) => {
        console.error('[tab-time] suspend flush failed', e);
      });
  });

  // Starts counting the tab that is active right now. A no-op if the engine already
  // tracks that tab+page (handleFocus's same-tab guard), or while the user is idle.
  async function refocusActiveTab(eng: TrackerEngine, settings: Settings, now: number): Promise<ClosedSession[]> {
    if (eng.getState().isIdle) return [];
    const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab?.id || !tab.url || tab.incognito) return [];
    const closed = eng.handleFocus(tab.id, tab.url, now, !!tab.audible, isExcludedDomain(domainOf(tab.url), settings.excludedDomains));
    await touchTab(tab.id, now, tab);
    return closed;
  }

  // Adaptation: onMessage listener receives (message: unknown, sender: MessageSender).
  // The async variant (OnMessageListenerAsync) matches this shape and returns Promise<unknown>.
  // We narrow the message type inline instead of declaring the param as { type?: string }.
  browser.runtime.onMessage.addListener(guard(async (message, sender) => {
    // Only act on messages from this extension's own pages — never a web page or
    // another extension (defense in depth; wipe-data is destructive).
    if ((sender as { id?: string })?.id !== browser.runtime.id) return;
    const msg = message as { type?: string } | null | undefined;
    if (msg?.type === 'settings-changed') {
      invalidateSettings(); // the dashboard just wrote new settings — drop stale cache
      const settings = await getSettings();
      browser.idle?.setDetectionInterval?.(settings.idleSeconds);
      const eng = await getEngine();
      const now = Date.now();
      // Pausing stops counting the instant it happens, rather than at the next tab
      // switch or heartbeat. Resuming re-focuses whatever tab is active right now.
      const closed = settings.trackingPaused ? eng.handleBlur(now) : await refocusActiveTab(eng, settings, now);
      // Apply audio on/off immediately rather than waiting for the next heartbeat.
      closed.push(...(await syncAudioSessions(eng, now)));
      await persist(eng, closed);
      await updateBadge();
    } else if (msg?.type === 'open-dashboard') {
      await browser.tabs.create({ url: browser.runtime.getURL('/dashboard.html') });
    } else if (msg?.type === 'wipe-data') {
      // The page shows the result, so a failed wipe answers instead of only logging.
      try {
        // Drop the in-memory engine first so its open session can't be written back
        // by the next heartbeat after the stores are cleared.
        enginePromise = null;
        await repo.wipeAll();
        await sessionStore.remove('engineState');
        // Everything derived from the wiped data goes too, so "delete everything"
        // really does. Deliberately KEPT: `installedAt` and `reviewPromptDismissed`
        // (install trivia, not user data — and clearing the dismissal would start
        // nagging someone who already said no), plus `settings`, which is the user's
        // preferences and has its own controls.
        await deleteRemoteUsage();
        await browser.storage.local.remove([
          USAGE_STORAGE_KEY,
          'notifyState',
          'keyMigrationV2',
          'budgetNotifyState',
          'sessionAlertState',
          'autoExportState',
          'storageWarning',
          'storageWarnDate',
        ]);
        storageWarned = null; // drop the in-memory mirror of the flag we just cleared
        const eng = await getEngine();
        await persist(eng, await refocusActiveTab(eng, await getSettings(), Date.now()));
        await updateBadge();
        return { ok: true };
      } catch (e) {
        console.error('[tab-time] wipe failed', e);
        return { ok: false };
      }
    }
  }));

  void getSettings().then((s) => browser.idle?.setDetectionInterval?.(s.idleSeconds));
});
