# TabStyr Extension — Exhaustive Deep Audit Prompt

**Codebase:** `/Users/fardakarimov/Desktop/Playground/extension/tabstyr`
**Version:** 2.0.3
**Stack:** Vue 3 (Composition API `<script setup>`), TypeScript, WXT, IndexedDB (`idb`), Playwright E2E, Vitest

---

## INSTRUCTIONS FOR THE AUDITOR

You are performing an exhaustive quality, correctness, security, and UX audit of the TabStyr browser extension. Read every source file. Trace every code path. Verify every calculation. Test every edge case.

For each section:
1. Read the actual source code — verify against this prompt's claims
2. Trace data flow end-to-end for each user action
3. Compute expected results manually for sample inputs and compare
4. Check every error path and edge case
5. Verify accessibility (ARIA, keyboard, screen reader)
6. Verify security (no data leaks, no injection, no privilege escalation)
7. Identify performance issues (O(n^2), unnecessary re-renders, blocking ops)
8. Verify i18n completeness across all 11 locales
9. Identify untested code paths

Report findings as: **CRITICAL** (data loss, security, crash), **HIGH** (broken feature, wrong calculation), **MEDIUM** (UX bug, edge case), **LOW** (code quality, polish).

---

## SECTION 1: TRACKING ENGINE

### 1.1 TrackerEngine State Machine (lib/tracker/engine.ts, 285 lines)

**Constants (verify exact values):**
- `MIN_SESSION_MS = 250` — Floor for stored slices. Drops zero/negative spans (backward clock jumps) and sub-frame artifacts. Deliberately below 1s; 1000ms would discard 20× 900ms visits (18s of browsing).
- `MAX_SESSION_MS = 1,800,000` (30 min) — Sleep/suspend backstop for non-media sessions. A 2-hour video still counts ~2 hours because media sessions use the higher cap.
- `ABSOLUTE_MAX_SESSION_MS = 86,400,000` (24h) — Hard ceiling for EVERY session including media. Catches system clock jumps (NTP, manual change, VM resume).
- `HEARTBEAT_MS = 60,000` (1 min) — What we credit when a slice exceeds its cap (one heartbeat after start, not the full cap).
- `STALL_GRACE_MS = HEARTBEAT_MS` (60,000) — Alias used in closed() method.

**Private fields:**
- `focused: OpenSession | null` — Currently focused tab session
- `audio: Map<number, OpenSession>` — Background audio sessions keyed by tabId
- `idle: boolean` — Whether system is idle

**constructor(state?: EngineState | null):** If state provided, shallow-copies focused (or null), builds audio Map from state.audio array (default []), sets idle from state.isIdle (default false).

**getState(): EngineState** — Returns shallow copies of focused, audio array, and isIdle.

**private closed(open: OpenSession, now: number, forceCap = false): ClosedSession[]**
- `dur = now - open.start`
- If `dur < MIN_SESSION_MS` → return `[]` (drops backward clock jumps where now < start)
- `cappable = forceCap || (!open.audio && !open.audible)`
- `cap = cappable ? MAX_SESSION_MS : ABSOLUTE_MAX_SESSION_MS`
- `end = dur > cap ? open.start + STALL_GRACE_MS : now`
- Returns `[{ ...open, end }]`

**handleFocus(tabId, url, now, audible = false): ClosedSession[]**
- Sets `this.idle = false`
- `page = pageOf(url)`
- **Redundant re-focus guard:** If `focused && focused.tabId === tabId && focused.url === page` → only updates `focused.audible = audible`, returns `[]`
- Otherwise: closes current focused session, closes any background audio for same tabId (and deletes from map)
- `domain = domainOf(url)`; if `isWebDomain(domain)` → creates new focused session `{ tabId, url: page, domain, start: now, audio: false, audible }`; else `focused = null`

**setFocusedAudible(audible: boolean): void** — If focused exists, sets `focused.audible = audible`.

**handleBlur(now): ClosedSession[]** — Closes focused session if exists, sets `focused = null`.

**handleIdle(now): ClosedSession[]**
- Closes ALL background audio sessions, clears audio map
- Sets `this.idle = true`
- If `focused?.audible` → return (keep session open for media being watched)
- Otherwise: close focused session, set `focused = null`

**handleLocked(now): ClosedSession[]** — Closes focused with `forceCap = true`, closes ALL audio with `forceCap = true`, clears both, sets `idle = true`.

**checkpoint(now): ClosedSession[]**
- If focused:
  - If `this.idle && !this.focused.audible` → close with `forceCap = true`, set `focused = null` (user is away, no media)
  - Else → close with `forceCap = stalled(focused, now)`. If emitted, re-base `focused.start = now`
- For each audio entry: same pattern — close with stalled flag, re-base if emitted

**private stalled(open, now): boolean** — Returns `now - open.start > MAX_SESSION_MS`

**reconcile(liveTabIds: Set<number>, now): ClosedSession[]** — Service-worker cold start. Force-caps everything (`forceCap = true`). If tab no longer in liveTabIds, drops session. If tab alive and emitted, re-bases start to now.

**syncAudio(audible: Array<{tabId, url}>, now): ClosedSession[]**
- Builds keep set from audible tabs (skips focused tab, skips non-web domains)
- Adds new audio sessions for unknown tabIds
- Closes any audio session whose tabId is NOT in keep set

**handleUrlChange(tabId, url, now): ClosedSession[]**
- `domain = domainOf(url)`, `web = isWebDomain(domain)`, `page = pageOf(url)`
- **Focused tab navigation:** If `focused.tabId === tabId && focused.url !== page`:
  - Closes current focused session
  - If `web`: if `closed` emitted anything → `start = now`; else `start = this.focused.start` (preserves sub-1s time)
  - If not web: `focused = null`
- **Audio tab domain change:** If audio exists and `a.domain !== domain`: close old, set new audio session if web, else delete

**handleTabReplaced(removedTabId, addedTabId, _now): ClosedSession[]** — Remaps focused tab if matches removedTabId; remaps audio entry. Returns `[]` (no sessions closed).

**handleTabRemoved(tabId, now): ClosedSession[]** — Closes focused if matches, closes audio if matches, deletes from map.

**AUDIT CHECKS for 1.1:**
- [ ] Verify MIN_SESSION_MS=250 doesn't lose legitimate short sessions
- [ ] Verify MAX_SESSION_MS=30min doesn't clip long research sessions (it shouldn't — only non-media)
- [ ] Verify media sessions are correctly identified via `audible` flag
- [ ] Verify redundant re-focus guard doesn't miss real focus changes
- [ ] Verify handleIdle keeps media sessions alive correctly
- [ ] Verify handleLocked force-caps everything (screen lock = definitely away)
- [ ] Verify checkpoint heartbeat doesn't accumulate phantom time
- [ ] Verify handleUrlChange preserves original start for sub-1s SPA churn
- [ ] Verify handleTabReplaced works across prerender/discard
- [ ] Verify reconcile handles cold start after browser crash
- [ ] Verify syncAudio correctly identifies audible tabs
- [ ] Verify backward clock jumps are handled (negative durations dropped)
- [ ] Verify stalled detection (>30min gap) works for media sessions

### 1.2 Aggregation (lib/tracker/aggregate.ts, 35 lines)

**Function `rollup(sessions: ClosedSession[]): DailyStat[]`:**
- Builds `Map<string, DailyStat>` keyed by `"${date}|${domain}"`
- For each session, splits at local midnight:
  - `cursor = s.start`
  - While `cursor < s.end`:
    - `midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate()+1, 0,0,0,0).getTime()`
    - **DST fall-back guard:** If `midnight <= cursor` (DST boundary didn't advance), `segEnd = s.end` (attributes remainder to current day)
    - Else: `segEnd = Math.min(s.end, midnight)`
    - `date = dateKey(cursor)`, key = `"${date}|${s.domain}"`
    - Creates default stat `{ date, domain: s.domain, seconds: 0, audioSeconds: 0 }`
    - `secs = (segEnd - cursor) / 1000`
    - `stat.seconds += secs`; if `s.audio` → `stat.audioSeconds += secs`
    - `cursor = segEnd`
- Returns `[...map.values()]` — **NOT rounded** (rounding done at display/export edges to avoid accumulation error)

**AUDIT CHECKS for 1.2:**
- [ ] Verify DST fall-back edge: midnight computation that fails to advance attributes remainder correctly
- [ ] Verify rounding is NOT done here (accumulation error prevention)
- [ ] Verify sessions spanning multiple days are split correctly
- [ ] Verify audio flag is propagated to DailyStat

### 1.3 Session Alerts (lib/tracker/session-alert.ts, 52 lines)

**Interface `SessionAlertState`:** `{ domain: string, start: number, notified: boolean }`

**`advanceSessionAlertState(focusedDomain, prev, now): SessionAlertState | null`:**
- If `!focusedDomain` → `null`
- If `prev && prev.domain === focusedDomain` → return `prev` unchanged
- Otherwise: `{ domain: focusedDomain, start: now, notified: false }` (fresh start)

**`shouldNotifySessionAlert(state, isDistracting, thresholdMinutes, now): boolean`:**
- Returns `false` if: `!state`, `state.notified`, `thresholdMinutes <= 0`, or `!isDistracting`
- Otherwise: `now - state.start >= thresholdMinutes * 60_000`

**AUDIT CHECKS for 1.3:**
- [ ] Verify independent clock (not using OpenSession.start which engine rebases)
- [ ] Verify only fires for distracting categories
- [ ] Verify only once per continuous visit (notified flag)
- [ ] Verify reset on domain change

### 1.4 Background Service Worker (entrypoints/background.ts)

**Architecture:**
- Serialized event queue — all handlers run through one promise chain
- Engine initialized from `storage.session` (MV3) with `reconcile()` on cold start
- `persist()` saves engine state BEFORE committing slices (prevents double-counting if worker evicted)
- `commitWithRecovery()` on QuotaExceededError: prunes old data, retries once, warns user

**Event listeners (verify each is registered):**
- `tabs.onActivated` — focus tracking (respects focused window)
- `windows.onFocusChanged` — blur/focus with audio re-sync
- `idle.onStateChanged` — active/locked/idle handling
- `tabs.onUpdated` — URL changes, audible state, SPA navigation detection
- `tabs.onRemoved` — cleanup
- `tabs.onReplaced` — prerender/discard id remapping
- `webNavigation.onHistoryStateUpdated` / `onReferenceFragmentUpdated` — SPA route changes
- `alarms` — heartbeat (1min checkpoint + session alert + badge/budget every 10th tick) and daily (prune + auto-export + stale notification)
- `runtime.onInstalled` — opens dashboard on first install, records install date
- `runtime.onStartup` — rematches tabMeta to live tabs by URL
- `runtime.onSuspend` — best-effort flush of open session tail
- `runtime.onMessage` — settings-changed (invalidate cache, re-sync audio), wipe-data

**Constants:**
- `RETENTION_DAYS = 90`
- `MAX_MONTHLY_RETENTION_MONTHS = 60`
- `BADGE_HEARTBEAT_INTERVAL = 10`
- `TITLE_MAX = 256`

**Daily maintenance:** Auto-export if due → prune old data → stale-tab notification → badge update

**Cross-browser handling:** browserAction vs action, idle, notifications, windows, webNavigation, downloads, storage.session. Session storage fallback rebuilds from tabs.query().

**AUDIT CHECKS for 1.4:**
- [ ] Verify serialized event queue prevents concurrent mutation
- [ ] Verify persist() ordering (state before slices)
- [ ] Verify commitWithRecovery handles QuotaExceededError correctly
- [ ] Verify all event listeners are registered and handlers are correct
- [ ] Verify daily maintenance runs correctly
- [ ] Verify badge shows stale tab count
- [ ] Verify cross-browser API fallbacks work
- [ ] Verify session storage fallback rebuilds correctly
- [ ] Verify onSuspend flush is best-effort

---

## SECTION 2: DATA PERSISTENCE

### 2.1 Database Layer (lib/db/db.ts)

**Schema version 3 with stores:**
- `sessions` — autoIncrement key, indexes: by-start, by-tab, by-key
- `dailyDomainStats` — composite key [date, domain]
- `monthlyDomainStats` — composite key [month, domain] (v3 addition)
- `tabMeta` — keyPath tabId

**VersionError recovery:** Falls back to latest available version when newer build opened first.
**blocking handler:** Closes connection when another context wants the DB.

### 2.2 Repository (lib/db/repo.ts)

**Every function to verify:**
- `addSessions()` / `commitSessions()` — atomic session+dailyStats write
- `applyDailyStats()` — incremental merge (additive)
- `applyDailyStatsMax()` — MAX merge (for CSV imports)
- `getStatsRange()` / `getAllDailyStats()` / `getAllMonthlyStats()` / `getMonthlyRange()`
- `applyMonthlyStats()` — additive merge for monthly archive
- `getAllSessions()` / `getSessionsSince(ts)` / `getSecondsForKeys(keys)`
- `upsertTabMeta()` / `getTabMeta()` / `getAllTabMeta()` / `removeTabMeta()` / `replaceAllTabMeta()`
- `pruneBefore(cutoffDate, cutoffTs, monthlyCutoff)` — atomic archive-then-delete
- `backfillKeylessSessions(tabIdToKey)` — v1→v2 migration in 1K chunks
- `restoreAll(sessions, stats, tabMeta, monthlyStats)` — clear+write in single transaction
- `wipeAll()` — clears all stores

**AUDIT CHECKS for 2:**
- [ ] Verify atomic transactions (all-or-nothing)
- [ ] Verify pruneBefore archives daily→monthly before deleting
- [ ] Verify restoreAll uses Promise.allSettled for error handling
- [ ] Verify backfillKeylessSessions batches in 1K chunks
- [ ] Verify applyDailyStatsMax correctly handles CSV imports
- [ ] Verify VersionError recovery works
- [ ] Verify blocking handler closes connection properly

### 2.3 Error Handling (lib/db/errors.ts)

**`isQuotaError(e)`:** Detects by name `'QuotaExceededError'`, code 22, or nested `.target.error`.

---

## SECTION 3: SETTINGS & SANITIZATION

### 3.1 Settings (lib/settings.ts, 210 lines)

**Constants (verify exact values):**
- `MAX_RULES = 100`
- `MAX_PATTERN_LEN = 100`
- `MAX_OVERRIDES = 5,000`
- `MAX_DOMAIN_LEN = 253`
- `MAX_CUSTOM_CATEGORIES = 20`
- `MAX_CAT_NAME_LEN = 24`
- `MAX_SESSION_ALERT_MINUTES = 180`
- `HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i`
- `MAX_BUDGET_MINUTES = 1,440` (24h)

**DEFAULT_SETTINGS:**
- `staleDays: 3`, `idleSeconds: 180`, `audioEnabled: true`, `theme: 'system'`
- `customCategories: []`, `categoryOverrides: {}`, `categoryRules: []`
- `categoryProductivity: { Work: 'productive', Dev: 'productive', Finance: 'neutral', Social: 'distracting', Media: 'distracting', News: 'neutral', Shopping: 'distracting', Other: 'neutral' }`
- `focusTarget: 50`, `categoryBudgets: {}`, `onboarded: false`
- `notificationsEnabled: true`, `sessionAlertMinutes: 30`, `language: 'auto'`, `autoExportDays: 0`

**Sanitization functions — verify every clamp:**
- `staleDays`: `clamp(n, 1, 60)`
- `idleSeconds`: `clamp(n, 15, 600)`
- `focusTarget`: `clamp(Math.round(n), 10, 90)`
- `sessionAlertMinutes`: `clamp(Math.round(n), 0, 180)`
- `autoExportDays`: `<= 0 ? 0 : clamp(Math.round(n), 1, 365)`
- `language`: `.slice(0, 20)`
- `sanitizeCustomCategories()`: dedup by lowercase name, max 20, validates hex color, name max 24 chars, skips built-in collision
- `sanitizeOverrides()`: max 5,000 domain entries, domain max 253 chars
- `sanitizeRules()`: max 100, pattern max 100 chars, dedup by pattern
- `sanitizeProductivity()`: always returns complete mapping from CATEGORY_PRODUCTIVITY defaults
- `sanitizeBudgets()`: validates category IDs, clamps minutes 1–1,440

**Caching:** Module-level `let cache: Settings | null = null`. `getSettings()` returns cached if present. `invalidateSettings()` sets cache to null.

**AUDIT CHECKS for 3:**
- [ ] Verify every clamp range is correct
- [ ] Verify corrupt/stored values are silently clamped/dropped
- [ ] Verify cache invalidation works across contexts
- [ ] Verify custom categories can't collide with built-in names
- [ ] Verify budgets are clamped to valid range
- [ ] Verify autoExportDays=0 means disabled (not 1 day)

---

## SECTION 4: CATEGORIES & DOMAIN LOGIC

### 4.1 Categories (lib/categories.ts, 306 lines)

**Built-in categories:** `['Work', 'Dev', 'Finance', 'Social', 'Media', 'News', 'Shopping', 'Other']`

**CATEGORY_META colors:**
- Work: `#6366f1` (indigo), Dev: `#10b981` (emerald), Finance: `#0d9488` (teal)
- Social: `#ec4899` (pink), Media: `#f59e0b` (amber), News: `#06b6d4` (cyan)
- Shopping: `#8b5cf6` (violet), Other: `#94a3b8` (slate)

**Built-in rules (verify ALL patterns):**
- **Dev (82 tokens):** github, gitlab, bitbucket, gitea, gitee, git.sr.ht, sourcehut, codeberg, dev.azure, launchpad.net, stackoverflow, stackexchange, serverfault, superuser, askubuntu, npmjs, yarnpkg, pypi.org, rubygems, packagist, crates.io, pkg.go.dev, mvnrepository, nuget.org, hub.docker, docker.com, localhost, vercel, netlify, fly.dev, render.com, railway.app, cloudflare, digitalocean, heroku, supabase, firebase, mongodb, planetscale, sentry.io, datadoghq, grafana, circleci, jenkins, codepen, jsfiddle, codesandbox, replit, stackblitz, glitch.com, colab.research, jupyter, kaggle, huggingface, paperswithcode, developer.mozilla, readthedocs, devdocs, w3schools, freecodecamp, geeksforgeeks, leetcode, hackerrank, codeforces, codewars, dev.to, hashnode, jetbrains, postman, swagger.io, deno.com, terraform, kubernetes.io, aws.amazon, amazonaws, console.cloud.google, portal.azure, azure.microsoft, developer.apple, developer.android, developer.chrome, learn.microsoft, docs.python, nodejs.org, react.dev, vuejs.org, svelte.dev, angular.dev, rust-lang.org, go.dev, php.net, ruby-lang.org, postgresql.org, redis.io, coursera, udemy, edx.org, khanacademy, pluralsight, egghead.io, frontendmasters, exercism, codecademy, datacamp
- **Work (73 tokens):** mail.google, gmail, calendar.google, docs.google, drive.google, sheets.google, slides.google, meet.google, chat.google, forms.google, notion, slack, paymo, uptimerobot, jira, atlassian, confluence, figma, canva, linear.app, asana, trello, height.app, shortcut.com, zoom.us, outlook, office.com, office365, teams.microsoft, teams.live, sharepoint, onedrive, dropbox, box.com, webex, gotomeeting, whereby, basecamp, clickup, monday.com, miro.com, mural.co, airtable, coda.io, wrike, smartsheet, todoist, evernote, obsidian, loom.com, calendly, docusign, mail.proton, protonmail, mail.zoho, zoho, fastmail, mail.yandex, feishu, larksuite, dingtalk, mattermost, rocket.chat, workplace.com, salesforce, hubspot, zendesk, freshdesk, intercom, servicenow, workday, sap.com, oracle.com
- **Finance (verify all tokens)**
- **Social (verify all tokens)**
- **Media (verify all tokens)**
- **News (verify all tokens)**
- **Shopping (verify all tokens)**

**categorize() precedence chain:**
1. Explicit override (`categoryOverrides[domain]`)
2. User substring rules (`categoryRules`)
3. Local dev detection (`isLocalDevHost(domain)` → Dev)
4. Built-in rules (label-boundary matching, not raw substring)
5. Other (fallback)

**Label-boundary matching:** `x.com` matches `mobile.x.com` but NOT `notx.com`. Verify this is implemented correctly.

**makeCategorizer(overrides, rules):** Factory with per-domain cache for aggregation performance.

**AUDIT CHECKS for 4.1:**
- [ ] Verify ALL 300+ built-in rule patterns are correct
- [ ] Verify label-boundary matching prevents false positives
- [ ] Verify precedence chain is correct (override > rule > local dev > built-in > Other)
- [ ] Verify custom categories can't override built-in behavior
- [ ] Verify per-domain cache doesn't cause stale results after settings change
- [ ] Verify local dev hosts always map to Dev

### 4.2 Domain Logic (lib/domain.ts)

**Functions to verify:**
- `displayDomain(domain)` — strips `www.` prefix
- `pageOf(url)` — normalizes URL to scheme+host+path+hashRoute (strips query, OAuth tokens, secrets)
- `pagePath(url)` — display pathname with hash route
- `domainOf(url)` — extracts hostname, returns `'other'` for non-HTTP
- `isWebDomain(domain)` — validates as real hostname (dot-separated labels, localhost included, IPv6 excluded)
- `isLocalDevHost(domain)` — localhost or private IPv4 (127.x, 10.x, 172.16-31.x, 192.168.x, 169.254.x)

**Security:** pageOf strips OAuth tokens from hash fragments. isWebDomain rejects anything with path/query/fragment characters.

**AUDIT CHECKS for 4.2:**
- [ ] Verify pageOf correctly strips OAuth tokens
- [ ] Verify isWebDomain rejects malformed hostnames
- [ ] Verify isLocalDevHost covers all private IP ranges
- [ ] Verify domainOf returns 'other' for non-HTTP URLs
- [ ] Verify displayDomain only strips leading www.

---

## SECTION 5: PRODUCTIVITY & ANALYTICS

### 5.1 Productivity (lib/productivity.ts, 177 lines)

**Interface `DayFocus`:** `{ date, productive, distracting, neutral, total, focusPct }`

**`dailyFocus()` formula:**
- For each stat: categorize domain → get productivity → add seconds to productive/distracting/neutral
- `focusPct = denom ? Math.round((productive / denom) * 100) : 0` where `denom = productive + distracting` (neutral EXCLUDED from denominator)

**`focusStreak()` logic:**
- Loop up to 400 iterations backward from today
- If `judged > 0` (productive + distracting): if `focusPct >= target` → streak++; else break
- If `judged === 0`: transparent day (neutral-only or empty), keep scanning (neither extends nor breaks)

**`buildFocusTrend()` modes:**
- **day:** 10 days, each a FocusPoint
- **week:** 56 days, chunked into 7-day buckets (8 weeks). Sums productive/distracting per chunk.
- **month:** 60 days, grouped by YYYY-MM. `startPartial = !days[0].endsWith('-01')`.

**AUDIT CHECKS for 5.1:**
- [ ] Verify focusPct formula: productive / (productive + distracting) * 100
- [ ] Verify neutral time is excluded from denominator
- [ ] Verify weekly/monthly buckets sum underlying seconds (real ratios, not average of percentages)
- [ ] Verify streak handles transparent days correctly
- [ ] Verify 400-iteration limit prevents infinite loops
- [ ] Verify partial month detection is correct

### 5.2 Budgets (lib/budgets.ts, 58 lines)

**`activeCategorySeconds(slice)`:** Returns `Math.max(0, slice.seconds)` — does NOT subtract audio again (done upstream).

**`budgetProgress(slice, budgetMinutes)`:** Returns `Math.max(0, active / (budgetMinutes * 60))` — can be > 1.

**`exceededBudgets(slices, budgets)`:** Builds map from slices, checks CATEGORIES first then custom budget keys. Returns category IDs where `active >= budget * 60`.

**`shouldNotifyBudget(exceeded, lastNotifiedDate, today)`:** Returns `lastNotifiedDate !== today && exceeded.length > 0`.

**AUDIT CHECKS for 5.2:**
- [ ] Verify audio is NOT subtracted again (done upstream)
- [ ] Verify budgetProgress can return > 1 (over budget)
- [ ] Verify exceededBudgets checks CATEGORIES first
- [ ] Verify notification fires once per day (not per exceed event)

### 5.3 Comparison (lib/comparison.ts, 97 lines)

**Constants:** `PERIOD_DAYS = { week: 7, month: 30 }`

**`buildComparison()`:**
- Current window = last N days ending at todayKey (inclusive)
- Previous window = N days before current window
- `deltaPct = null` when previous is 0 (prevents division by zero)
- Categories sorted by `current desc, then previous desc`

**AUDIT CHECKS for 5.3:**
- [ ] Verify window boundaries are correct (inclusive/exclusive)
- [ ] Verify deltaPct returns null when previous is 0
- [ ] Verify category sorting is correct

### 5.4 Heatmap (lib/heatmap.ts, 80 lines)

**Constants:** `WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]` (Monday-first)

**`rollingWeekOrder(todayDow)`:** Returns 7-element array for rolling last-7-days ending today. Formula: `(todayDow - 6 + i + 7) % 7` for i=0..6.

**`buildHourlyHeatmap(sessions)`:**
- 7×24 grid, splits at hour boundaries
- DST fall-back: if `boundary <= cursor`, attributes remainder to current hour
- Rounds all cells at the end via `Math.round()`
- Returns `{ grid, max: Math.max(1, max), total: Math.round(total) }`

**`peakHour(data)`:** Returns hour with most time, or null if total=0. Uses strict `>` so first occurrence wins on ties.

**AUDIT CHECKS for 5.4:**
- [ ] Verify rolling week order is correct
- [ ] Verify DST fall-back doesn't lose time
- [ ] Verify rounding is done at end (not per-split)
- [ ] Verify max is clamped to >=1 (prevents /0)
- [ ] Verify peakHour tie-breaking behavior

### 5.5 Insights (lib/insights.ts, 115 lines)

**Constants:** `CATEGORY_SHIFT_MIN_PCT = 15`, `STREAK_MIN_DAYS = 2`

**Insight priority order:**
1. Focus streak (≥2 days)
2. Week-over-week total change (if deltaPct !== null && !== 0)
3. Biggest category shift (≥15% absolute change)
4. Peak hour
5. Busiest weekday (skipped if same as peak hour's weekday)
6. Today's focus vs goal (lowest priority)

**AUDIT CHECKS for 5.5:**
- [ ] Verify priority ordering is correct
- [ ] Verify busiest weekday is skipped when same as peak's weekday
- [ ] Verify category shift threshold is 15%
- [ ] Verify streak minimum is 2 days

### 5.6 Work Log (lib/worklog.ts, 54 lines)

**`workLogText(log)` format:**
- Header: `{longDateLabel(date)} — {formatDuration(total)}`
- If no total: `'No activity tracked.'`
- Otherwise: blank line, then `• {domain} — {formatDuration(seconds)}` per domain

### 5.7 Sub-pages (lib/subpages.ts, 44 lines)

**`topSubPages(sessions, limit=8)`:**
- Groups by `pagePath(url)`, calculates seconds, counts visits via `coalesceSessions`
- Sorted by `seconds desc, then path alphabetical`
- Returns top N + `otherCount`

### 5.8 Report (lib/report.ts, 110 lines)

**CSV escaping — `csvField(value)`:**
- **Formula injection protection:** If string matches `/^[=+\-@\t\r]/`, prepends single quote `'`
- **RFC 4180:** If contains `"`, `\n`, or `\r`, wraps in double-quotes, escapes internal `"` to `""`
- Numbers are never treated as formulas

**`hm(secs)`:** Formats as `H:MM`. Rounds to nearest minute first.

**AUDIT CHECKS for 5.8:**
- [ ] Verify CSV formula injection protection covers all dangerous prefixes
- [ ] Verify RFC 4180 escaping is correct
- [ ] Verify hm() rounding is correct

---

## SECTION 6: IMPORT/EXPORT & BACKUP

### 6.1 Export (lib/export.ts)

- `SCHEMA_VERSION = 3`
- `BackupData`: dailyStats, monthlyStats, sessions, tabMeta, settings
- `toJsonBackup(data, now)`: JSON with app/version/timestamp envelope
- `downloadCsv()`: UTF-8 BOM prefix for Excel compatibility

### 6.2 Import CSV (lib/import-csv.ts)

- Auto-detects columns: date/day, domain/activity/site/host/url, second/minute/hour/duration/time
- Infers unit: hour=3600, minute=60, default=1
- Caps: 500,000 rows, 90,000 seconds per (date, domain)
- Handles quoted fields with embedded commas
- Strips non-web activities

### 6.3 Merge (lib/merge.ts)

- Sessions: union by identity key (`tabKey|start|end|domain|audio`)
- DailyStats: re-derived from rollup + MAX against stored rows
- MonthlyStats: MAX per (month, domain)
- Settings maps: union (local wins on conflict)
- TabMeta: deliberately NOT merged (live browser state)

### 6.4 Restore (lib/restore.ts)

- `MAX_BACKUP_BYTES = 64MB`
- Validation per type:
  - DailyStat: valid date regex, web domain, seconds 0–90,000, audioSeconds ≤ seconds
  - MonthlyStat: valid month regex, same bounds
  - Session: valid URL, start < end, duration ≤ 24h, URL normalized via pageOf
  - TabMeta: requires http(s) URL, valid timestamps, bounded string lengths
  - Settings: max 1,000 keys
- Re-derives domain from normalized URL (prevents domain spoofing)
- Schema version check refuses newer-version backups

### 6.5 Encryption (lib/crypto.ts)

- PBKDF2: 600K iterations, SHA-256
- AES-GCM-256
- Decryption clamps iterations to [200K, 2M] (anti-downgrade, anti-CPU-exhaustion)
- Bounds: salt 64 bytes B64, IV 32 bytes B64, ciphertext 96MB B64
- `MIN_PASSPHRASE = 10`
- Zeroes plaintext byte buffer after encryption
- GCM authentication: wrong passphrase throws

**AUDIT CHECKS for 6:**
- [ ] Verify SCHEMA_VERSION is checked on restore
- [ ] Verify 64MB limit is enforced before parsing
- [ ] Verify all field validations per type
- [ ] Verify domain re-derivation prevents spoofing
- [ ] Verify encryption uses 600K PBKDF2 iterations
- [ ] Verify decryption iteration clamping works
- [ ] Verify passphrase minimum is 10 characters
- [ ] Verify plaintext buffer is zeroed
- [ ] Verify merge doesn't touch TabMeta
- [ ] Verify CSV import caps are enforced

---

## SECTION 7: UI COMPONENTS

### 7.1 Popup (entrypoints/popup/App.vue, 349 lines)

**Refs:** todaySeconds, weeklyAvgSeconds, weeklyActiveDays, topDomains, tabCount, staleCount, loading, loadError

**Data loading (verify):**
- Parallel fetches: today stats, week stats (last 7 days excluding today), tab metas, settings, browser.tabs.query
- Filters to web domains
- weeklyAvgSeconds weighted by active days (not flat /7)
- topDomains: top 5 by seconds, excluding 0
- tabCount: excludes extension's own tabs

**Template elements:**
- Header: RingLogo, brand, tab count, stale count, ThemeToggle
- Loading skeleton (pulse animation)
- Error state with retry button
- Hero: gradient total, delta arrow, "Active today"
- Top 5 sites: FaviconChip, domain, duration, track bar
- Footer: Dashboard CTA, conditional Stale button
- Conditional coffee support button

### 7.2 Dashboard (entrypoints/dashboard/App.vue, 475 lines)

**Hash routing:**
- `#privacy` → opens PrivacyDialog
- `#stale` → opens TabsModal (stale mode) if stale items exist
- `#focus` → scrolls #focus element into view

**Bento grid:** 3-column desktop, single-column mobile (<=760px)

**All tiles in order:** HeroTile, StatTile (open tabs), StatTile (stale tabs), CategoryChart, TopSitesChart, ProductivityTile, InsightsTile, TrendChart, FocusTrend, ComparisonTile, HeatmapTile, WorkLog, FocusCategoriesTile, TabTable, SettingsPanel, CustomizationPanel

**Modal management:** DomainDetail, TabsModal, PrivacyDialog, OnboardingCard, ReviewPrompt

**Toast system:** 2400ms default, 6000ms with undo. Undo reopens http(s) tabs in original window.

**AUDIT CHECKS for 7:**
- [ ] Verify all tiles render correctly
- [ ] Verify hash routing works for all 3 targets
- [ ] Verify modal focus traps work
- [ ] Verify toast timeout is correct
- [ ] Verify undo reopens tabs in correct window
- [ ] Verify mobile layout is single-column
- [ ] Verify loading skeleton matches bento layout

### 7.3 Settings Panel (components/SettingsPanel.vue, 811 lines)

**Controls to verify:**
- Language SelectBox (wide)
- Theme SelectBox (light/dark)
- staleDays NumberStepper (min=1, max=60)
- idleSeconds NumberStepper (min=15, max=600, step=15)
- Audio toggle
- Notifications toggle
- sessionAlertMinutes NumberStepper (min=0, max=180, step=5)
- focusTarget NumberStepper (min=10, max=90, step=5)
- Actions: Show Intro, Wipe buttons
- Export: autoExport SelectBox (off/weekly/biweekly/monthly), Export JSON, Encrypted toggle, Restore, Import CSV
- Encrypted export form: passphrase + confirm
- Restore: passphrase input, merge vs replace confirmation
- Wipe: confirmation modal

**Watch effects:**
- Auto-save: debounced 400ms after `loaded === true`
- Theme sync when changed externally
- Focus safe Cancel button on modal open

**AUDIT CHECKS for 7.3:**
- [ ] Verify debounced auto-save works correctly
- [ ] Verify all NumberStepper min/max/step values match settings sanitization
- [ ] Verify encrypted export validates passphrase length and match
- [ ] Verify restore handles both plain and encrypted backups
- [ ] Verify merge vs replace are distinct operations
- [ ] Verify wipe sends correct message to background
- [ ] Verify passphrase is cleared on unmount

### 7.4 All 30 Components — Accessibility Checklist

For EVERY interactive component, verify:
- [ ] ARIA roles are correct (switch, menu, menuitemradio, listbox, option, dialog, slider, group)
- [ ] Keyboard navigation works (Arrow keys, Home, End, Enter, Space, Escape)
- [ ] Focus management (focus trap in modals, roving tabindex in grids/menus)
- [ ] Screen reader labels (aria-label, aria-checked, aria-selected, aria-expanded, aria-haspopup, aria-activedescendant)
- [ ] Focus-visible styles (accent outline, no focus ring on mouse click)

### 7.5 UI Primitives — Detailed Verification

**ToggleSwitch (50 lines):**
- 44×24px (WCAG 2.2 target size)
- role=switch, aria-checked
- Knob: 18×18px, translates 20px right with cubic-bezier spring

**DatePicker (293 lines):**
- Calendar grid with roving tabindex
- Arrow keys: ±1/±7 days, Home/End for month boundaries
- min/max date constraints
- Popover placement (flips above if no room below)
- Focus returns to trigger on close

**NumberStepper (105 lines):**
- Validates on blur/Enter (not every keystroke)
- Falls back to modelValue if input is empty/invalid
- Disabled buttons at min/max

**SelectBox (193 lines):**
- listbox/option roles
- aria-activedescendant for screen reader tracking
- Smart placement (flips above when no room below)
- Keyboard: ArrowDown/Up, Enter/Space, Escape

**ColorPicker (451 lines):**
- 10 preset swatches
- SV plane (saturation/value 2D)
- Hue slider (0-360)
- Hex text input with validation
- HSV conversion (hexToHsv, hsvToHex)
- Smart popup placement

---

## SECTION 8: DATA FLOW & REACTIVITY

### 8.1 useStats Composable (composables/useStats.ts, 380 lines)

**Two-stage loading:**
1. Stage 1: Settings, 90-day stats, open tab metas, browser tab query (gates spinner)
2. Stage 2: Heavy 90-day session scan + synchronous heatmap build (loads after headline renders)

**Monotonic `loadToken`:** Prevents overlapping loads from clobbering state.

**Key computed properties to verify:**
- `activeStats` — filters to web domains, subtracts audioSeconds
- `weeklyAvgSeconds` — weighted by active days (not flat /7)
- `todayByCategory` — uses correct category lookup with user overrides
- `productivity` — matches lib/productivity.ts calculations
- `insights` — matches lib/insights.ts derivation
- `heatmap` — builds from recentSessions correctly
- `staleTabItems` — sorts oldest-first

**Mutation methods to verify:**
- `setCategoryOverride`, `setCategoryProductivity`, `setCustomProductivity`
- `setCategoryBudget` — broadcasts settings-changed to background
- `addCategoryRule`, `removeCategoryRule`
- `dismissOnboarding`
- `closeTab` / `closeTabs` — close + remove metas, silent refresh
- `snoozeTab` — postpone stale detection

**AUDIT CHECKS for 8.1:**
- [ ] Verify two-stage loading doesn't show stale data
- [ ] Verify loadToken prevents race conditions
- [ ] Verify weeklyAvgSeconds weighting is correct
- [ ] Verify category overrides are applied correctly
- [ ] Verify mutation methods broadcast settings-changed
- [ ] Verify closeTab removes metas correctly

### 8.2 useTheme Composable (48 lines)

- Maps 'system'|'dark'|'light' to concrete value via matchMedia
- Shared module-scope ref
- Anti-flash caching via dataset.theme + cacheTheme()
- System theme change tracked via matchMedia listener

### 8.3 useLocale Composable (23 lines)

- Module-scope ref, 'auto' default
- resolveLocale(pref) resolves via navigator.language
- Lazy-loads non-English locales via dynamic import()

---

## SECTION 9: SECURITY & PRIVACY

**Verify ALL of the following:**

- [ ] CSP: `connect-src 'none'` (zero network requests possible)
- [ ] CSP: `img-src 'self' data:` only
- [ ] CSP: `form-action 'none'`, `base-uri 'none'`
- [ ] No host permissions in manifest
- [ ] URL normalization strips OAuth tokens, query strings, PII
- [ ] CSV field escaping prevents formula injection
- [ ] Domain re-derivation on backup restore prevents spoofing
- [ ] Encrypted backups use PBKDF2 600K + AES-GCM-256
- [ ] Passphrase minimum 10 characters
- [ ] Plaintext buffer zeroed after encryption
- [ ] PrivacyDialog accurately describes what is/isn't tracked
- [ ] No data leaves the browser (verify no fetch/XMLHttpRequest/websocket)
- [ ] No eval() or remote script loading
- [ ] navigate.ts double-parses URLs to prevent javascript:/data:/file: smuggling

---

## SECTION 10: INTERNATIONALIZATION

**11 locales:** en, es, de, fr, it, pt-BR, ru, tr, ja, ko, zh-CN

**Verify:**
- [ ] English bundled eagerly, others lazy-loaded via dynamic import()
- [ ] Background notifications use lightweight inline strings (~80 strings total)
- [ ] All user-visible strings use i18n keys
- [ ] Pluralization works (pipe syntax in en.json)
- [ ] Parameterized strings render correctly
- [ ] No layout overflow in long translations (German compounds, CJK, Cyrillic)
- [ ] E2E i18n-overflow tests pass for de, ja, ru, tr
- [ ] resolveLocale('auto') correctly maps to browser locale

---

## SECTION 11: TESTING COVERAGE

**Unit tests (Vitest):** engine, settings, export, report, monthly, budgets, productivity, merge, domain, categories, time, insights, import-csv, crypto, db/repo, db-errors, subpages, wrapped, review-prompt, restore, favicon, color, i18n, session-alert, chart-scale

**Component tests:** OnboardingCard, ReviewPrompt, NumberStepper, SelectBox, ColorPicker, DatePicker, i18n-switch

**E2E tests (Playwright):**
- extension.spec.ts: 7 functional + visual tests
- spa-live.spec.ts: SPA tracking with real pushState
- i18n-overflow.spec.ts: layout overflow at 3 widths × 4 locales

**AUDIT CHECKS for 11:**
- [ ] Verify test coverage for all lib modules
- [ ] Verify test coverage for all components
- [ ] Verify E2E tests cover critical user flows
- [ ] Identify any untested code paths
- [ ] Check for flaky test patterns

---

## SECTION 12: WRAPPED (YEAR-IN-REVIEW)

**Constants:** `PERSONA_DOMINANCE = 0.35`, `CHRONOTYPE_DOMINANCE = 0.34`

**Chronotype bands:** earlyBird=[5-10], daytimer=[11-17], nightOwl=[18-23,0-4]. Uses per-hour intensity (sum/hours.length). Returns winning band if `seconds/total >= 0.34`, else `'allHours'`.

**Persona classification:** Requires ≥35% of total time in a single built-in category. Otherwise `'explorer'`. Maps: Dev→builder, Work→operator, Social→socialite, Media→binger, News→analyst, Finance→tycoon, Shopping→collector, Other→wanderer.

**Canvas rendering:** 1080×1920 (9:16 story). Steps: gradient background → radial glow → bottom vignette → translucent slab → header → persona ring → persona icon (Path2D) → hero number → highlight rows (max 4) with optional favicon chips → footer.

**AUDIT CHECKS for 12:**
- [ ] Verify chronotype band boundaries are correct
- [ ] Verify per-hour intensity calculation (not raw sum)
- [ ] Verify persona dominance threshold is 35%
- [ ] Verify explorer fallback works
- [ ] Verify canvas rendering produces correct output
- [ ] Verify coalesceSessions stitches heartbeat slices per-domain (not globally)
- [ ] Verify only foreground sessions used for heatmap/visits

---

## SECTION 13: CROSS-BROWSER COMPATIBILITY

- [ ] Chrome MV3: service_worker, action API, favicon permission
- [ ] Firefox MV2: background.scripts, browser_action, no favicon, stable add-on ID, data_collection_permissions: none
- [ ] Safari: graceful degradation of missing APIs
- [ ] All browser.* API calls have fallbacks or conditional checks
- [ ] Manifest CSP is correct for both MV3 (object) and MV2 (string)

---

## SECTION 14: WRAPPED CARD RENDERING

**Constants:** CARD_WIDTH=1080, CARD_HEIGHT=1920, FONT_STACK=InterVar system stack

**fitText algorithm:** Binary search for longest prefix fitting maxWidth, appends '...'. Returns '...' if nothing fits.

**Rendering pipeline (verify each step):**
1. Diagonal linear gradient (accentA → accentB)
2. Radial glow (center at cx,360, inner 60, outer 980)
3. Bottom vignette (CARD_HEIGHT-520 to bottom)
4. Translucent content slab (roundRect at 64,72)
5. Header (heading y=196, periodLabel y=248)
6. Persona ring (arc at cx,408 radius 94)
7. Persona icon (Path2D, 24×24 grid scaled to 96px)
8. Persona title (y=600, 72px)
9. Hero number (y=760, 150px) + caption (y=814)
10. Highlight rows (max 4, 148px tall, 22px gap, starting y=904)
11. Footer (y=CARD_HEIGHT-188 divider, y=CARD_HEIGHT-132 text)

**canvasToImageBlob:** JPEG q0.9 (opaque gradient = no alpha needed)

---

## SECTION 15: REPORT CARD RENDERING

**Constants:** REPORT_WIDTH=1000, REPORT_HEIGHT=1486, MARGIN=72, REPORT_MAX_ROWS=18, ROW_H=46

**ensureCardFont:** Awaits fonts.load for InterVar 700 and 400 weights, then fonts.ready. Best-effort.

**Rendering pipeline:**
1. Page fill: #1d1d26 (dark) or #ffffff (light)
2. Header (heading y=110, periodLabel y=150)
3. Horizontal line y=186
4. Total block (totalLabel y=240, totalValue y=320)
5. Category stacked bar (y=392+24, height 22)
6. Legend (colored dots + label + percentage)
7. Site rows (max 18, ROW_H=46, roundRect bands)
8. Footer (brand y=REPORT_HEIGHT-MARGIN+12, tagline right-aligned)

---

## SECTION 16: CHART SCALE

**NICE_STEPS_SECONDS:** [300, 600, 900, 1800, 3600, 7200, 10800, 14400, 21600, 28800, 43200]

**yTicks(maxSeconds):** Target = max(maxSeconds, 60) / 3. Finds first NICE_STEPS >= target. Fallback: ceil(target/3600)*3600. Returns 3 ticks.

**xTickEvery(mode):** Returns 2 for 'day', 1 for others.

**AUDIT CHECKS for 16:**
- [ ] Verify yTicks always returns 3 ticks
- [ ] Verify ticks[2] >= maxSeconds
- [ ] Verify xTickEvery spacing is correct

---

## SECTION 17: FAVICON HANDLING

**CHIP_COLORS:** 8 dark colors, all WCAG AA compliant for white text.

**faviconUrl(domain):** Chromium-only `_favicon` API. Returns null on non-Chromium.

**letterChip(domain):** DJB2-style hash: `hash = (hash * 31 + charCode) >>> 0`. Color = CHIP_COLORS[hash % 8].

**isLightFavicon(img):** Downsamples to 16×16 canvas. Perceived luminance: 0.299R + 0.587G + 0.114B. Threshold 225. Returns false on tainted canvas.

**AUDIT CHECKS for 17:**
- [ ] Verify CHIP_COLORS are all dark enough for white text contrast
- [ ] Verify letterChip hash is deterministic
- [ ] Verify isLightFavicon handles tainted canvas gracefully
- [ ] Verify faviconUrl returns null on non-Chromium

---

## SECTION 18: REVIEW PROMPT

**Constants:** `PROMPT_AFTER_DAYS = 6`, `DAY_MS = 86,400,000`

**Storage keys (standalone, outside settings):** `installedAt`, `reviewPromptDismissed`

**Logic:**
- `recordInstallDate(now)`: only writes if key doesn't exist (no-op on repeat)
- `shouldShowReviewPrompt(now)`: false if dismissed or no install date. True when `now - installedAt >= 6 * DAY_MS`
- `dismissReviewPrompt()`: sets dismissed = true

**AUDIT CHECKS for 18:**
- [ ] Verify 6-day threshold is correct
- [ ] Verify install date is not overwritten on replay
- [ ] Verify dismissed flag persists across sessions
- [ ] Verify storage keys are outside settings (not exported/synced)

---

## FINAL INSTRUCTIONS

After completing all sections above:

1. **Produce a findings report** organized by severity (CRITICAL → HIGH → MEDIUM → LOW)
2. **For each finding:** quote the exact file, line number, and code snippet
3. **Include a test plan** for each finding (how to reproduce, expected vs actual)
4. **Produce a coverage matrix** showing which sections have been fully verified
5. **Identify any gaps** in this audit prompt itself (features we missed)

The goal is ZERO bugs in production. Be relentless.
