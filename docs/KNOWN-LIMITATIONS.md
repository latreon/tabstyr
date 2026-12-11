# Known Limitations & Accepted Edge Cases

These are deliberate trade-offs, not bugs. They are low-impact and documented here
so they aren't mistaken for defects during review or QA.

## Tracking

- **Local-time day keys.** Daily totals are bucketed by the device's local date
  (`lib/time.ts` `dateKey`). If you change timezone while travelling, the rows
  recorded before the change keep their original local-date keys. Counting stays
  correct; only the day a total is filed under can shift on a timezone-change day.
  Chosen over UTC so "today" always matches the user's wall clock.

- **SPA breakdown is path-granular, not per-view.** In-page navigations are
  attributed to the normalized page path (`pageOf` strips the query string). Two
  YouTube videos both map to `youtube.com/watch`, so the per-page breakdown groups
  by path, not by individual video. Domain and category totals are unaffected.

- **Cold-start key attribution (first event after browser restart).** On a cold
  start the engine restores in parallel with `onStartup`'s tab-meta rematch
  (`entrypoints/background.ts`). If a tab-activated event lands in the sub-second
  window before rematch completes, that single session may get a fresh per-tab key
  instead of the restored one. At most one session's per-tab attribution is
  affected; daily/domain totals are never wrong.

- **Restart rematch when several tabs share a domain.** `rematchTabMeta`
  (`lib/tracker/stale.ts`) falls back to a domain-level match when a restored URL
  drifted (dropped fragment, redirect). With two+ tabs on the same domain the
  stable per-tab key can be assigned to the wrong one of them. This only scrambles
  per-tab display attribution after a restart, not totals.

## Privacy controls

- **Never-track entries cover subdomains.** An entry for `reddit.com` also skips
  `old.reddit.com`, but not `notreddit.com`. A pasted address is reduced to its
  host without `www.`, so `https://www.reddit.com/r/all` becomes `reddit.com`.
- **Stopping is not deleting.** Pause and the never-track list only stop future
  tracking. Time already recorded for a site stays until it ages out (90 days for
  sessions and daily totals, 60 months for monthly totals) or you use
  **Wipe all data**. There is no per-site delete.
- **The page budget alert is best effort.** It shows once a day, only on the tab you are
  looking at, and not on pages the browser protects (store pages, the PDF viewer, internal
  pages). The system notification still fires there. Revoking the all-sites access in the
  browser turns it off without changing the setting.

## Tab manager

- **Undo reopens a fresh tab, not the original.** Closing a tab from the manager
  removes it; the Undo toast re-creates it via `browser.tabs.create` from the
  stored URL (`entrypoints/dashboard/App.vue`). The tab's scroll position, form
  state, and history stack are not restored — only the URL. Undo is also limited
  to `http(s)` URLs; internal pages (`chrome://`, extension pages) can't be
  reopened by URL, so no Undo is offered when only those were closed.

- **Window restore is best-effort.** Undo reopens each tab in its original window
  when that window still exists, else the current window. Window identity comes
  from the live `windowId` at load time; stale-tab items only carry it when the
  tab is still open at that moment.

- **Single browser instance only.** The manager lists `browser.tabs.query({})`
  for the local browser instance. A second device — or a separate Chrome install
  on another monitor/machine — runs its own copy of the extension with its own
  tab list and storage. Tabs that appear to cross devices do so via Chrome's own
  profile sync, which the extension can neither read nor target, so it can't know
  or restore which device/sync session a tab belonged to.

## Window snapshots

- **A snapshot can be up to 15 minutes old.** Tabs opened or closed since the last
  snapshot are not in it. A window closed by mistake is not saved at that moment
  (its tabs can't be read after it closes); the last snapshot taken before the close
  is the one to restore from, and history is kept for 24 hours (up to 100).

- **Restore opens the saved pages fresh.** Only URL, title, and pinned state are
  saved. Scroll position, form state, tab groups, and history are not. Pages that
  are already open are opened again, and very large windows open all tabs at once.

- **Only `http(s)` tabs in normal windows.** Private windows, popups, and browser or
  extension pages are skipped. Snapshots are not in backups and are deleted by
  "Wipe all data" or by turning the setting off.

- **After a crash the first snapshot may be partial.** If the browser is still
  restoring windows when the next snapshot is taken, that partial state is saved as
  a new snapshot. The earlier one stays in the list.

## Data

- **The focus streak stops at 90 days.** Daily rows are pruned after 90 days (the
  older time lives only in the monthly archive), so the streak is counted over that
  window and cannot be longer.

## Testing

- **The e2e suite does not cover the worker lifecycle.** The Playwright tests keep
  the background worker alive, so worker eviction and wake-up, browser restart,
  system sleep and the storage-write failure path are covered only by the unit tests
  with fake timers and a fake browser. Those paths have not been run in a real
  browser by the suite.

- **Visual baselines are per platform.** macOS and Linux each have their own. The Linux
  ones were made in the same Playwright container the CI e2e job runs in. Regenerate
  them there after a UI change.

## Performance

- **Domain-detail modal recomputes on open.** Opening a site's detail view filters
  the 90-day session set for that domain and runs `coalesceSessions` /
  `topSubPages` over it (`components/DomainDetail.vue`). For a very heavy single
  domain this is a brief synchronous pass. It is user-initiated and one-shot (not a
  hot path), so it is left un-cached for simplicity.

## i18n

- **Duration unit suffixes are not localized.** `formatDuration` emits compact
  `m` / `h` / `d` suffixes (`"3h 12m"`). These are treated as quasi-universal
  symbols and kept un-translated so the pure time utility (also used by
  background notifications) needs no i18n dependency.
- **Traditional Chinese uses the Simplified catalog.** Browsers set to `zh-TW` or
  `zh-HK` resolve to `zh-CN`, because no Traditional catalog exists. Users can still
  pick another language in Settings.
