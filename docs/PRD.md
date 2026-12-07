# TabStyr Product Requirements Document (PRD)

| Field | Value |
|---|---|
| Product | TabStyr |
| Document version | 1.0 |
| Product version covered | 2.4.0 |
| Date | 2026-12-06 |
| Owner | latreon |
| Status | Written from the shipped code and docs |
| License | MIT |
| Source of truth | This repo (`README.md`, `CHANGELOG.md`, `docs/KNOWN-LIMITATIONS.md`, code) |

This document describes what TabStyr is, who it is for, what it does, and how
it must behave. It is written from the code that ships in 2.4.0. Where the code
does not answer a question, the item is listed under "Open questions" (section 30).

Requirement IDs use these prefixes:

| Prefix | Area |
|---|---|
| G | Goal |
| NG | Non-goal |
| P | Persona |
| US | User story |
| FR | Functional requirement |
| NFR | Non-functional requirement |
| PR | Privacy and security requirement |
| UX | UI and design requirement |
| DR | Data requirement |
| AC | Acceptance criterion |
| R | Risk |
| Q | Open question |

---

## Table of contents

1. Summary
2. Problem statement
3. Vision and positioning
4. Goals
5. Non-goals
6. Target users and personas
7. User stories
8. Scope and platform matrix
9. Core concepts and metric definitions
10. Tracking engine requirements
11. Categories, rules, and focus requirements
12. Popup and side panel requirements
13. Dashboard requirements
14. Tab manager requirements
15. Work log and reports requirements
16. Insights requirements
17. Budgets and notifications requirements
18. Settings requirements
19. Data, backup, and restore requirements
20. Privacy and security requirements
21. Internationalization requirements
22. Design system and visual requirements
23. Accessibility requirements
24. Performance and reliability requirements
25. Architecture overview
26. Data model
27. Quality, testing, and release requirements
28. Metrics for product success
29. Risks and mitigations
30. Open questions
31. Roadmap candidates
32. Glossary
33. Appendices
34. to 48. Part II: detailed design, features, and logic (after the appendices)
49. to 65. Part III: UX flows, scenarios, and test cases (after Part II)

---

## 1. Summary

TabStyr is a browser extension that measures active foreground time on tabs and
websites. It turns that time into a dashboard, trends, an hourly heatmap,
category and focus breakdowns, daily budgets, and stale tab reminders.

Everything is local. There is no server, no account, no analytics, and no
network request. Data lives in the browser's IndexedDB and extension storage.

Key facts:

- Name: TabStyr.
- Tagline: "See how you really use your browser, privately."
- Price: free, MIT license. Optional tips through Polar.
- Built with Vue 3, TypeScript, WXT, Vite, IndexedDB.
- Tested with Vitest (unit) and Playwright (end to end).
- Ships to Chrome Web Store and Firefox AMO. Edge Add-ons and Mac App Store are not live.
- 11 interface languages.
- Dark and light themes.
- Landing site at tabstyr.com (separate app in `landing/`).

## 2. Problem statement

People lose hours in the browser and can't see where the time goes.

Existing tools have trade-offs:

- System-level trackers (RescueTime) need an account, send data to a server, and cost money.
- Manual timers (Toggl Track) need the user to start and stop entries.
- Browser history shows visits, not time spent.
- Most tab managers show open tabs but not how long each site is used.

Users who care about privacy have no simple option that:

1. Tracks browser time on its own.
2. Keeps every byte on the device.
3. Is free and open source.
4. Gives useful charts without setup.

TabStyr fills this gap for browser time only.

## 3. Vision and positioning

### 3.1 Vision

A person installs TabStyr, does nothing else, and a day later knows where their
browser time went. They trust it because the code is open and the extension has
no network access.

### 3.2 Positioning statement

For people who want to understand their browser habits without giving data to a
company, TabStyr is a free, local, open source time tracker for browser tabs.
Unlike RescueTime and Toggl Track, it needs no account and has no server.

### 3.3 Honest scope

TabStyr only sees browser tabs. It does not see other apps. The product says so
in the README and does not claim to replace system-level tools.

### 3.4 Brand

- Mark: a progress ring with clock hands (`assets/icon.svg`, `components/RingLogo.vue`).
- Ring gradient: violet `#6d28d9` to blue `#1d4ed8`. Hands: `#8b8bfa`.
- Voice: plain, calm, honest. No hype. No guilt about "wasting time".
- Badge in the app: "0 bytes leave your device".

## 4. Goals

| ID | Goal | How we know |
|---|---|---|
| G1 | Track active foreground time per tab and domain with no setup | Install, browse, see data on the next popup open |
| G2 | Keep all data on the device | Zero network requests, strict CSP, no host permissions |
| G3 | Make the main number honest | Headline total equals sum of listed sites, background audio shown apart |
| G4 | Turn raw time into clear insight | Trends, heatmap, categories, focus, comparisons, insights |
| G5 | Help users act | Budgets, session alerts, stale tab nudges, tab manager with undo |
| G6 | Give users control of their data | Export, import, merge, encrypted backup, wipe, exclusions |
| G7 | Work in the user's language and theme | 11 languages, dark, light, system |
| G8 | Be accessible | Keyboard use, focus rings, contrast at WCAG AA, screen reader labels |
| G9 | Stay reliable | Restart safe, sleep safe, corrupt data safe |
| G10 | Stay small and fast | Light popup, no heavy runtime work in the background |

## 5. Non-goals

| ID | Non-goal | Reason |
|---|---|---|
| NG1 | Track apps outside the browser | Browser extensions can't see them |
| NG2 | Cloud sync or accounts | Breaks the local-only promise |
| NG3 | Team reports or admin views | Single person product |
| NG4 | Read page content | No host permissions by design |
| NG5 | Block sites or enforce limits | TabStyr informs, it does not control |
| NG6 | Ads or analytics | Breaks trust |
| NG7 | Per-site deletion of history | Known limit. Use wipe or wait for the 90 day window |
| NG8 | Track time across devices | Each browser keeps its own data. Merge import is the manual path |
| NG9 | Track private or incognito windows by default | Browser setting decides if the extension runs there |
| NG10 | Payments or paid tiers | Product is free. Tips are optional and external |

## 6. Target users and personas

### P1. Privacy-first knowledge worker

- Age 25 to 45. Uses the browser for most work.
- Wants to know the split between work and distraction.
- Refuses tools that upload browsing history.
- Success: opens the dashboard weekly, checks focus percent.

### P2. Developer

- Many tabs open: docs, issues, repos, AI chats.
- Wants a standup or invoice list of sites used that day.
- Success: uses "What did I work on?" and CSV export.

### P3. Student

- Mixes study sites and social media.
- Wants a daily budget on social and media.
- Success: sets a budget and gets one gentle notification.

### P4. Tab hoarder

- Has dozens of open tabs, many forgotten.
- Wants to see stale tabs and close them with undo.
- Success: uses the tab manager and "Close duplicates".

### P5. Quantified-self fan

- Likes charts, heatmaps, streaks, and year summaries.
- Wants a shareable story without exposing site names.
- Success: exports a backup and opens Browsing Wrapped.

### P6. Privacy reviewer

- Store reviewer or security-minded user.
- Reads the manifest, permissions, and CSP.
- Success: finds no host permissions, no network, clear reasons for each permission.

## 7. User stories

### 7.1 Install and first run

- US-1. As a new user, I want tracking to start on install, with no setup.
- US-2. As a new user, I want a short welcome that says what is tracked, to build trust.
- US-3. As a new user, I want to see which categories exist. I want to know how sites are sorted.
- US-4. As a new user, I want to skip or close the welcome at any step.

### 7.2 Daily use

- US-5. As a user, I want to click the toolbar icon and see today's total.
- US-6. As a user, I want to see my top sites today with icons.
- US-7. As a user, I want to see how many tabs are stale.
- US-8. As a user, I want to pause tracking in one click.
- US-9. As a user, I want to see the pause state on the toolbar icon.
- US-10. As a user, I want a side panel that stays open and refreshes itself.

### 7.3 Insight

- US-11. As a user, I want to pick any of the last 90 days.
- US-12. As a user, I want day, week, and month trends.
- US-13. As a user, I want to compare this week with last week by category.
- US-14. As a user, I want an hourly heatmap of when I browse.
- US-15. As a user, I want to open a site and see its own trend, sessions, and share.
- US-16. As a user, I want short insight lines such as streaks and busiest day.
- US-17. As a user, I want a focus percent with a target and a streak.

### 7.4 Control

- US-18. As a user, I want to change the category of a site with one click.
- US-19. As a user, I want rules that sort unknown sites by a text match.
- US-20. As a user, I want page rules such as `youtube.com/shorts`.
- US-21. As a user, I want my own categories with a name, color, and focus type.
- US-22. As a user, I want to exclude sites from tracking.
- US-23. As a user, I want a daily minute limit per category.
- US-24. As a user, I want an alert after a long stay on a distracting site.
- US-25. As a user, I want to set the stale threshold and idle timeout.

### 7.5 Tabs

- US-26. As a user, I want a list of open tabs with last active time.
- US-27. As a user, I want to jump to, close, or close all listed tabs.
- US-28. As a user, I want Undo after closing tabs.
- US-29. As a user, I want to close duplicate tabs and keep the newest.

### 7.6 Data

- US-30. As a user, I want a full JSON backup.
- US-31. As a user, I want to protect a backup with a passphrase.
- US-32. As a user, I want scheduled backups to my downloads folder.
- US-33. As a user, I want to restore a backup by merge or replace.
- US-34. As a user, I want to export one day as CSV or a PNG card.
- US-35. As a user, I want to wipe all data in one action.
- US-36. As a user, I want to import a CSV of daily totals.

### 7.7 Sharing and support

- US-37. As a user, I want a shareable Wrapped story that stays in my browser.
- US-38. As a user, I want to hide site names on the share card.
- US-39. As a user, I want to support the project with a tip, but never be forced to.

---

## 8. Scope and platform matrix

### 8.1 Browsers

| Browser | Build | Status |
|---|---|---|
| Chrome | MV3, `dist/chrome-mv3` | Full, live on Chrome Web Store |
| Edge | MV3 Chromium build | Full, store listing not live. Loads unpacked |
| Brave, Opera, Vivaldi, Arc | MV3 Chromium build | Full |
| Firefox 115+ | MV2, `dist/firefox-mv2` | Supported, live on AMO. Letter chips replace favicons |
| Safari 16.4+ | MV2 converted with Xcode | Reduced features, not on the Mac App Store |

### 8.2 Platform differences

| Feature | Chromium | Firefox | Safari |
|---|---|---|---|
| Favicons from browser | Yes (`favicon` permission) | No, letter chips | No, letter chips |
| `unlimitedStorage` | Yes | No (would prompt) | No |
| Side panel | Yes (Chrome, Edge) | Sidebar | Reduced |
| CSP form | MV3 object | MV2 string | MV2 string |
| Gecko id | n/a | `tabstyr@latreon.github.io` | n/a |
| Min version | Current MV3 | 115.0 | 16.4 |

### 8.3 Surfaces

| Surface | File | Purpose |
|---|---|---|
| Background worker | `entrypoints/background.ts` | Tracking, alarms, notifications, maintenance |
| Popup | `entrypoints/popup/` | Quick view of today |
| Side panel | `entrypoints/sidepanel/` | Popup view that stays open |
| Dashboard | `entrypoints/dashboard/` | Full analysis, settings, data |
| Landing site | `landing/` | Marketing, Wrapped, blog |
| Privacy page | `public/privacy.html` | In-extension policy |

### 8.4 Permissions

| Permission | Platform | Reason |
|---|---|---|
| `tabs` | All | Read active tab URL and title |
| `storage` | All | Save settings and small state |
| `idle` | All | Pause when the user is away |
| `alarms` | All | Heartbeat and daily maintenance |
| `notifications` | All | Optional reminders |
| `webNavigation` | All | Detect single-page app route changes |
| `downloads` | All | Optional scheduled backup file |
| `favicon` | Chromium | Site icons |
| `unlimitedStorage` | Chromium | Stop eviction of history |
| `sidePanel` | Chromium | Show the popup view in the side panel |

No host permissions. No content scripts. The extension can't read page content.

---

## 9. Core concepts and metric definitions

### 9.1 Active time

- Definition: total tracked time minus background audio time.
- This is the primary number on every screen.
- It excludes internal pages such as `chrome://` and the new tab page.
- The headline total must equal the sum of the sites listed.

### 9.2 Background audio time

- Time when a tab plays audio while it is not the focused tab.
- Shown apart, for example `♪ +30m`.
- Never added to active time.
- Can be turned off with the audio setting.

### 9.3 Session

- One continuous stretch of foreground time on one tab and page.
- Split every minute by a heartbeat.
- Capped at 30 minutes of normal time. A sleeping machine can't inflate totals that way.
- Media playback is exempt from the 30 minute cap. Long videos report full time.
- Absolute ceiling per session: 24 hours.
- Minimum session length: 250 ms. Shorter ones are dropped.

### 9.4 Sessionization

- Adjacent sessions on the same page are stitched if the gap is 90 seconds or less.
- Stitching is used for the work log and domain detail views.

### 9.5 Focus percent

- Formula: productive divided by (productive plus distracting).
- Work and Dev count as productive by default.
- Social and Media count as distracting by default.
- Other categories are neutral and ignored.
- The user can reassign any category to productive, distracting, or neutral.
- Default target: 50 percent. User can change it.

### 9.6 Streak

- Count of consecutive days that meet the focus target.
- Shown for today in the Focus tile.
- Insight line appears at 2 or more days.

### 9.7 Stale tab

- A tab not focused for longer than the stale threshold (default 3 days) and not snoozed.
- Threshold is user-set.

### 9.8 Open tabs by time

- For each site currently open: its total active time over the 90 day window.
- Built from daily per-domain totals.
- Stable across restarts because it does not depend on tab IDs.

### 9.9 Day key

- Days are bucketed by the device's local date.
- A time zone change can shift the day a total is filed under. This is accepted (see known limits).

### 9.10 Monthly roll-up

- Compact per-domain monthly totals. No URLs and no timestamps.
- Kept up to 60 months.
- Powers long range trends after raw data is pruned.

### 9.11 Retention windows

| Data | Retention |
|---|---|
| Raw sessions | 90 days |
| Daily per-domain totals | 90 days |
| Page level history | 90 days |
| Monthly roll-up | 60 months |
| Settings | Until wipe |
| Tab metadata | Current open tabs plus restore state |

---

## 10. Tracking engine requirements

Source: `lib/tracker/engine.ts`, `aggregate.ts`, `session-alert.ts`, `stale.ts`,
`entrypoints/background.ts`.

### 10.1 What is tracked

- FR-1. The engine must attribute foreground time to the focused tab of the focused window.
- FR-2. The engine must record the domain, the page path, and the tab title.
- FR-3. The engine must ignore internal browser pages and extension pages.
- FR-4. The engine must track `localhost` and private IPv4 addresses as web pages and group them under Dev (see `isLocalDevHost`).
- FR-5. The engine must strip the query string from page paths.
- FR-6. The engine must treat `www.` and the bare domain as one site.

### 10.2 Start and stop

- FR-7. A session starts when a tab becomes active in a focused window.
- FR-8. A session ends when the tab changes, the window loses focus, the user goes idle, or the page navigates.
- FR-9. A session must end and a new one start when a single-page app changes route (via `webNavigation`).
- FR-10. A session must end when the user pauses tracking.
- FR-11. No session may start for an excluded domain.
- FR-12. When a site is added to the excluded list while open, tracking for it must stop at once.

### 10.3 Idle

- FR-13. The engine must pause when the browser reports idle.
- FR-14. The idle timeout is user-set in seconds. Default 180.
- FR-15. The idle detection interval must be set from a sanitized number only (no NaN).
- FR-16. Media playback must keep a session alive where the code treats it as active use.

### 10.4 Heartbeat

- FR-17. A heartbeat alarm runs every minute.
- FR-18. Each heartbeat checkpoints the open session to the database.
- FR-19. A stall grace of one heartbeat period lets the engine detect a worker that was suspended.
- FR-20. If the worker was suspended, the elapsed gap must not be counted as active time beyond the cap.

### 10.5 Audio

- FR-21. The engine must track tabs that are audible and not focused as background audio.
- FR-22. Background audio time must be stored separately from active time.
- FR-23. When audio tracking is off, no background audio is recorded.

### 10.6 Restart safety

- FR-24. Each tab gets a stable key. Per-tab totals survive browser restarts.
- FR-25. On startup the engine restores state and rematches tab metadata by URL.
- FR-26. If a URL drifted (fragment dropped, redirect), rematch falls back to the domain.
- FR-27. Rematch errors may misattribute per-tab display but must never change daily or domain totals.

### 10.7 Pause

- FR-28. Pause stops all new tracking until resumed.
- FR-29. The toolbar icon badge shows a pause mark while paused.
- FR-30. Pause state persists across browser restarts.
- FR-31. Pause is available in the popup and in Settings.

### 10.8 Badge

- FR-32. The badge refresh interval is 10 minutes.
- FR-33. The badge must reflect the pause state without delay.
- FR-33a. Badge text shows the stale count (empty when zero) on a rust color `#b0552f`. While paused it shows ❚❚ on gray `#6b7280`.

### 10.9 Daily maintenance

- FR-34. A daily alarm runs about one minute after install, then every 24 hours.
- FR-35. Maintenance prunes sessions and daily totals older than 90 days.
- FR-36. Maintenance rolls pruned data into the monthly roll-up before removal.
- FR-37. Maintenance prunes the monthly roll-up beyond 60 months.
- FR-38. Maintenance must be safe to run twice (idempotent).

### 10.10 Write path

- FR-39. Sessions are committed to the database in batches.
- FR-40. Sessions and their daily deltas are written in one transaction. The max merge is used by CSV import and backup merge, which stops a repeat import from double counting.
- FR-41. When storage is full, the engine must stop writing, keep running, and show a storage-full notification.
- FR-42. The database connection must reset after a quota or connection error.

### 10.11 Acceptance criteria for tracking

| ID | Given | When | Then |
|---|---|---|---|
| AC-1 | A fresh install | The user browses 2 minutes on one site | Popup shows about 2 minutes for that site |
| AC-2 | A focused tab | The user is idle past the timeout | Tracking stops at the idle point |
| AC-3 | A laptop sleeps for 8 hours | The user wakes it | Total grows by at most the cap, not 8 hours |
| AC-4 | A YouTube tab plays a 2 hour video | The user watches | Full watch time counts (media exempt from the 30 minute cap) |
| AC-5 | Audio plays in a background tab | 10 minutes pass | Background audio shows 10 minutes, active time does not grow |
| AC-6 | `reddit.com` is excluded | The user opens `old.reddit.com` | No session starts |
| AC-7 | Tracking is paused | The user browses | No time is recorded |
| AC-8 | The browser restarts | The user reopens the same tabs | Per-tab totals stay attached to the right tabs, when URLs match |
| AC-9 | Storage is full | A write fails | A notification shows, the worker keeps running |
| AC-10 | A single-page app changes route | The user moves between two pages | Time is split between the two paths |

---

## 11. Categories, rules, and focus requirements

Source: `lib/categories.ts`, `lib/settings.ts`, `lib/productivity.ts`,
`components/CategoryPicker.vue`, `components/CustomizationPanel.vue`,
`components/FocusCategoriesTile.vue`.

### 11.1 Built-in categories

| Category | Color | Default focus type |
|---|---|---|
| Work | `#6366f1` indigo | Productive |
| Dev | `#10b981` emerald | Productive |
| AI | `#65a30d` lime | Productive |
| Finance | `#0d9488` teal | Neutral |
| Social | `#ec4899` pink | Distracting |
| Media | `#f59e0b` amber | Distracting |
| News | `#06b6d4` cyan | Neutral |
| Shopping | `#8b5cf6` violet | Neutral |
| Other | `#94a3b8` slate | Neutral |

The default focus map lives in `CATEGORY_PRODUCTIVITY` in `lib/categories.ts`.
Work, Dev and AI count as productive by default. The README now says the same. The in-app Focus note still says only "Work & Dev" (see Q-3).

### 11.2 Classification order

1. Per-site override set by the user (exact domain match).
2. User rule. A rule that contains a "/" (page rule) wins over a site rule. Rules match as a case-insensitive substring.
3. Local dev host (`localhost`, private IPv4): Dev.
4. Built-in site list, matched on dot boundaries, first list that matches wins.
5. Fallback: Other.

- FR-43. The first matching step wins.
- FR-44. Classification must be the same on every screen.
- FR-45. A change must apply everywhere at once, including past data in the 90 day window.

### 11.3 Per-site override

- FR-46. Clicking the category dot next to a site opens a small color picker of categories.
- FR-47. Choosing a category saves an override for that domain.
- FR-48. The override list is capped at 5,000 entries.
- FR-49. Each domain key is at most 253 characters.

### 11.4 Category rules

- FR-50. A rule is a text pattern plus a target category.
- FR-51. A rule matches any address that contains the text.
- FR-52. Patterns are lowercased and trimmed.
- FR-53. Patterns are at most 100 characters.
- FR-54. At most 100 rules.
- FR-55. A duplicate pattern is refused with a message.
- FR-56. A rule may include a path, for example `youtube.com/shorts`.
- FR-57. A rule target must be a built-in or a custom category.
- FR-58. Removing a custom category also removes rules that point to it.

### 11.5 Page rules

- FR-59. A user can give one part of a site its own category from the site detail view.
- FR-60. Page rules apply to the 90 day window where page history exists.

### 11.6 Custom categories

- FR-61. A custom category has a name, a hex color, and a focus type.
- FR-62. Name is 1 to 24 characters after trim.
- FR-63. A name can't match a built-in or another custom name, ignoring case.
- FR-64. A color must be a valid hex value.
- FR-65. At most 20 custom categories.
- FR-66. New custom categories default to neutral focus type.
- FR-67. The focus type and the budget are edited in the Focus categories tile.
- FR-68. Built-in categories can't be renamed or removed.
- FR-69. A rejected save (bad hex, duplicate) must show an error and keep the list unchanged.

### 11.7 Excluded sites

- FR-70. The user can add a domain or paste a full address.
- FR-71. The stored value is the host without `www.`.
- FR-72. An entry covers all subdomains. `reddit.com` covers `old.reddit.com` and not `notreddit.com`.
- FR-73. Invalid input shows an error.
- FR-74. Duplicates show an error.
- FR-75. At most 200 entries.
- FR-76. Adding or removing an entry notifies the background worker at once.
- FR-77. Excluding a site keeps time already recorded. Only wipe removes it.
- FR-78. The UI text must say that excluding stops tracking and does not delete.

### 11.8 Focus categories tile

- FR-79. The user can set productive, distracting, or neutral for every category.
- FR-80. The user can set the focus target percent.
- FR-81. The user can set a daily budget in minutes per category (up to 1,440).
- FR-82. Changes must update Focus percent and the streak.

### 11.9 Acceptance criteria for categories

| ID | Given | When | Then |
|---|---|---|---|
| AC-11 | A site in News | The user picks Work from the dot | The site is Work in every chart |
| AC-12 | A rule `yandex` to Work | The user visits `yandex.ru` | Time counts as Work |
| AC-13 | A custom category "Learning" | The user adds it with `#6366f1` | It shows in every category picker |
| AC-14 | A custom name `work` | The user tries to add it | An error says the category exists |
| AC-15 | A custom category with rules | The user removes the category | Its rules are removed too |
| AC-16 | Page rule `youtube.com/shorts` to Media | The user views Shorts | Shorts time counts as Media, other YouTube keeps its category |
| AC-17 | 20 custom categories exist | The user adds one more | The save is refused |

---

## 12. Popup and side panel requirements

Source: `entrypoints/popup/App.vue`, `entrypoints/sidepanel/`.

### 12.1 Content

- FR-83. Show today's active total with a delta against the weekly average.
- FR-84. Show background audio time when it is above zero.
- FR-85. Show top sites today with favicons, domain, and time.
- FR-86. Each top site is a button that opens that domain.
- FR-87. Show the open tab count.
- FR-88. Show the stale tab count as a button that opens the stale manager in the dashboard.
- FR-89. Show a link to the dashboard.
- FR-90. Show a pause and resume button next to the theme toggle.
- FR-91. Show a theme toggle (system, light, dark behavior).
- FR-92. Show an empty state when nothing is tracked: "No activity tracked yet today."
- FR-93. Show an error state with a retry hint if stats can't load.
- FR-94. Show the privacy badge "0 bytes leave your device".

### 12.2 Side panel

- FR-95. The side panel shows the same view as the popup.
- FR-96. It refreshes every 30 seconds.
- FR-97. On Firefox it is a sidebar.

### 12.3 Behavior

- FR-98. The popup must open fast. It reads cached theme before paint to avoid a flash.
- FR-99. The popup must not need the dashboard to be open.
- FR-100. The popup width and height must be stable, with no layout jump.

### 12.4 Acceptance criteria

| ID | Given | When | Then |
|---|---|---|---|
| AC-18 | 5 stale tabs | The user clicks the stale count | The dashboard opens with the stale manager |
| AC-19 | Tracking is on | The user clicks pause | Icon shows the pause mark and the button says resume |
| AC-20 | Dark theme set | The user opens the popup | No white flash |
| AC-21 | Side panel open | 30 seconds pass | Numbers refresh |

---

## 13. Dashboard requirements

Source: `entrypoints/dashboard/App.vue` and components.

### 13.1 Layout

- FR-101. A header with the logo, privacy badge, support button, and theme toggle.
- FR-102. A section titled "Daily breakdown" with a date navigator.
- FR-103. Today's view comes first.
- FR-104. A collapsible group "Trends and patterns". It remembers open or closed.
- FR-105. A collapsible group "Tabs, categories and settings". It remembers open or closed.
- FR-106. The layout is a grid of tiles that adapts to narrow widths.

### 13.2 Date navigation

- FR-107. Previous and next buttons move one day.
- FR-108. Next is disabled on today.
- FR-109. A date button opens a date picker.
- FR-110. The picker shows a month grid with weekday headers in the user's locale.
- FR-111. Days outside the 90 day window or in the future are muted and not selectable.
- FR-112. The selected day uses the app accent gradient.
- FR-113. Clicking a day in the trend chart selects that day.
- FR-114. Category, top sites, and focus follow the picked day.

### 13.3 Hero tile ("Today · active")

- FR-115. Show the active total in large type with a gradient text style.
- FR-116. Show a sparkline of the day.
- FR-117. Show the change against the daily average, with an up or down word.
- FR-118. Show background audio time when present.
- FR-119. Show an empty message when there is no data.

### 13.4 Stat tiles

- FR-120. "Open tabs" tile with count and a "Manage" link to the tab manager.
- FR-121. "Stale tabs" tile with count and a "Review and close" link.
- FR-122. Both tiles are buttons that open the tab manager.

### 13.5 Category tile ("Today by category")

- FR-123. A stacked bar of category shares.
- FR-124. A legend with category name and time.
- FR-125. Colors match the category colors.
- FR-126. The total is shown on the right.

### 13.6 Top sites tile

- FR-127. A ranked list of sites with a favicon chip, domain, bar, and time.
- FR-128. All bars use the same accent gradient as other fills.
- FR-129. Bar width is relative to the top site.
- FR-130. A site name can be clicked to open the detail view.
- FR-131. Long domains are cut with an ellipsis.

### 13.7 Focus tile

- FR-132. Show focus percent in large type with a unit.
- FR-133. Show the streak with a flame mark.
- FR-134. Show a bar for productive and distracting share.
- FR-135. Show a legend with productive and distracting time.
- FR-136. Show a note that explains the formula and the target.
- FR-137. Show an empty message when there is no data.

### 13.8 Trend chart

- FR-138. Views: day (last 10 days), week (last 8 weeks, 7 days each), month (last 60 days grouped by calendar month, first and last month marked partial).
- FR-139. Bars use the accent gradient. The latest period has full opacity.
- FR-140. The Y axis uses "nice" steps (5 minutes up to 12 hours).
- FR-141. Gridlines are dashed and subtle.
- FR-142. A tooltip shows the date and time on hover or focus.
- FR-143. In day mode, a click selects the day. No gray background is drawn behind the selected bar.
- FR-144. The latest bar has no glow shadow.
- FR-145. Bars animate in once with a short rise.
- FR-146. Bars are keyboard focusable with a visible focus ring.

### 13.9 Focus trend

- FR-147. Bars show focus percent per period.
- FR-148. Good days use the positive color, others use the negative color.
- FR-149. A partial (current) period uses a hatched style.
- FR-150. Same tooltip and keyboard rules as the trend chart.
- FR-151. No glow shadow on the latest bar.

### 13.10 Comparison tile

- FR-152. Compare this week with last week, or this month with last month.
- FR-153. Show a per category delta in percent and time.
- FR-154. Use the shared accent gradient for the active toggle.

### 13.11 Heatmap tile

- FR-155. A grid of weekday by hour.
- FR-156. Week order starts on Monday (1 to 6, then Sunday).
- FR-157. Color intensity shows time.
- FR-158. A tooltip shows the cell time.
- FR-159. A domain detail view shows its own heatmap.

### 13.12 Insights tile

- FR-160. Show short lines from the insights engine (section 16).
- FR-161. Show nothing when there is nothing useful.

### 13.13 Productivity tile

- FR-162. Show productive and distracting time split for the picked day.

### 13.14 Tab table ("Open tabs by time")

- FR-163. List each site with an open tab, its 90 day active time, and the open tab count.
- FR-164. Sortable by time and by name.
- FR-165. A category dot opens the category picker.
- FR-166. The list must be stable across restarts.

### 13.15 Domain detail

- FR-167. A modal with the site's trend, sessions, share of total, and heatmap.
- FR-168. A sub page breakdown by path (see `topSubPages`).
- FR-169. A category dot beside each page sets a page rule.
- FR-170. The modal traps focus and closes with Escape.
- FR-171. Data is computed on open from the 90 day session set.

### 13.16 Privacy dialog

- FR-172. The privacy badge opens the policy as an overlay, with no new tab.
- FR-173. The overlay traps focus and closes with Escape.

### 13.17 Review prompt

- FR-174. After 6 days from install, show a one-time "Enjoying TabStyr?" prompt.
- FR-175. Buttons: "Rate it" and "No thanks".
- FR-176. Dismiss must be remembered and never shown again.
- FR-177. The prompt must never block the dashboard.

### 13.18 Support

- FR-178. A coffee button links to the Polar tip page.
- FR-179. Support is optional and never gates a feature.

### 13.19 Acceptance criteria

| ID | Given | When | Then |
|---|---|---|---|
| AC-22 | Today is Dec 6 | The user opens the picker | Dec 6 is selected, future days are muted |
| AC-23 | A day with data | The user clicks its bar | Category, top sites, and focus show that day |
| AC-24 | Keyboard only | The user tabs through the trend bars | Each bar shows a focus ring and a tooltip |
| AC-25 | A trend bar is selected | The user looks at it | No gray box and no glow appear |
| AC-26 | The user collapses a group | The user reloads | The group stays collapsed |
| AC-27 | Top sites has 4 rows | The user views it | All 4 bars use the same gradient as the date picker's selected day |
| AC-28 | No data today | The user opens the dashboard | Hero and focus tiles show empty messages |

---

## 14. Tab manager requirements

Source: `components/TabsModal.vue`, `lib/tracker/stale.ts`.

- FR-180. A centered modal lists open tabs or stale tabs, depending on the tile clicked.
- FR-181. Items are sorted by name.
- FR-182. Each item shows the favicon, domain, title, and last active time.
- FR-183. Last active time uses words such as "active just now", "active 5m ago", "active 3h ago", "active 2d ago", or "never focused".
- FR-184. A click on an item jumps to that tab.
- FR-185. A close button closes one tab.
- FR-186. "Close all" closes every listed tab. In the stale view the label is "Close all stale".
- FR-187. "Close duplicates" keeps the most recently used copy and closes the rest.
- FR-188. The duplicate button shows the count and is hidden when there are none.
- FR-189. Every close shows a toast with Undo.
- FR-190. Undo reopens tabs from the saved URLs, in their original window when it still exists.
- FR-191. Undo works only for `http` and `https` URLs. No Undo is offered for internal pages.
- FR-192. The list shows an empty state: "No open tabs." or "No stale tabs, nice and tidy."
- FR-193. The modal traps focus and closes with Escape.
- FR-194. The manager lists tabs from this browser instance only.

Known limits: Undo does not restore scroll position, form state, or history.
Window restore is best effort.

### Acceptance criteria

| ID | Given | When | Then |
|---|---|---|---|
| AC-29 | 3 tabs on the same page | The user clicks "Close duplicates" | 2 close, the most recent stays, Undo is offered |
| AC-30 | A closed tab | The user clicks Undo | The tab reopens with the same URL |
| AC-31 | A stale view | The user clicks "Close all stale" | Only stale tabs close |
| AC-32 | A `chrome://` tab closed | The toast shows | No Undo is offered |

---

## 15. Work log and reports requirements

Source: `components/WorkLog.vue`, `lib/worklog.ts`, `lib/report.ts`,
`lib/report-card.ts`, `lib/export.ts`.

- FR-195. "What did I work on?" lets the user pick a day.
- FR-196. It lists sites with time, merged by sessionization (90 second stitch).
- FR-197. "Copy" puts a clean site list on the clipboard, for standups or invoices.
- FR-198. "CSV" downloads the day as a CSV file.
- FR-199. "PNG" downloads a report card image.
- FR-200. The report card is 1000 px wide and about A4 portrait height.
- FR-201. The report card shows at most 18 rows.
- FR-202. The card uses the app theme colors and the brand mark.
- FR-203. Report generation runs in the browser only.
- FR-204. Download file names include the date.

---

## 16. Insights requirements

Source: `lib/insights.ts`, `components/InsightsTile.vue`.

| Insight | Text pattern | Rule |
|---|---|---|
| Streak | "On a {days}-day focus streak" | Show at 2 or more days |
| Week up | "Active time up {pct}% vs last week" | When the change is up |
| Week down | "Active time down {pct}% vs last week" | When the change is down |
| Category up | "{category} up {pct}% vs last week" | Shift of 15 percent or more |
| Category down | "{category} down {pct}% vs last week" | Shift of 15 percent or more |
| Peak hour | "Most active around {hour} on {weekday}" | From the heatmap |
| Busiest day | "{weekday} is your busiest day" | From weekday totals |
| Focus hit | "Focus {pct}% today, above your {target}% goal" | Focus meets target |
| Focus under | "Focus {pct}% today, goal is {target}%" | Focus below target |

- FR-205. Lines must be short and neutral. No scolding.
- FR-206. Lines are translated in all 11 languages.
- FR-207. The tile hides when there are no lines.
- FR-208. Lines appear in a fixed order: streak, week change, biggest category shift, peak hour, busiest day, today's focus.

---

## 17. Budgets and notifications requirements

Source: `lib/budgets.ts`, `lib/i18n/notify.ts`, `lib/tracker/session-alert.ts`.

### 17.1 Daily budgets

- FR-209. A budget is a minute limit per category, set in the Focus categories tile.
- FR-210. The range is 1 to 1,440 minutes. Empty means no budget.
- FR-211. The dashboard marks a category that is over budget.
- FR-212. At most one budget notification fires per day in total, when any category crosses its limit.
- FR-213. Text: "Daily budget reached: {category}".
- FR-214. The notification must not repeat on the same day, even for another category.

### 17.2 Session alert

- FR-215. After N minutes straight on one distracting site, show one notification.
- FR-216. Default N is 30. Range 0 to 180. Zero turns it off.
- FR-217. Text: "You've been on {domain} for {minutes}+ min".
- FR-218. Productive and neutral sites never trigger it.
- FR-219. A heartbeat gap above 3 minutes resets the run.
- FR-220. A stale start must not trigger a false alert.
- FR-221. After an alert, the same stay must not alert again until the user leaves and returns.

### 17.3 Stale tab nudge

- FR-222. A notification says "{count} tabs untouched for {days}+ days".
- FR-223. It runs in the daily maintenance pass.
- FR-224. It must not fire more than once a day.

### 17.4 Storage full

- FR-225. A notification warns when storage is full and writes fail.
- FR-226. The text is translated.

### 17.5 Global switch

- FR-227. A setting turns all notifications on or off. Default on.
- FR-228. When off, no notification of any kind fires.
- FR-229. Notification text uses the user's chosen language, not the browser's.

### Acceptance criteria

| ID | Given | When | Then |
|---|---|---|---|
| AC-33 | Social budget 30 min | Social time reaches 30 min | One notification fires that day |
| AC-34 | Session alert 30 min | 31 minutes on a Media site | One notification fires |
| AC-35 | Session alert 30 min | 31 minutes on a Work site | No notification |
| AC-36 | Notifications off | Any trigger | No notification |
| AC-37 | Alert fired | The user stays 10 more minutes | No second alert |

---

## 18. Settings requirements

Source: `components/SettingsPanel.vue`, `lib/settings.ts`.

### 18.1 Settings and defaults

| Setting | Key | Default | Range or values |
|---|---|---|---|
| Stale threshold (days) | `staleDays` | 3 | 1 to 60 |
| Idle timeout (seconds) | `idleSeconds` | 180 | 15 to 600 |
| Track background audio | `audioEnabled` | true | On or off |
| Theme | `theme` | `system` | system, light, dark |
| Language | `language` | `auto` | auto or one of 11 locales |
| Custom categories | `customCategories` | empty | Up to 20 |
| Category overrides | `categoryOverrides` | empty | Up to 5,000 |
| Category rules | `categoryRules` | empty | Up to 100 |
| Category focus types | `categoryProductivity` | Built-in map | productive, distracting, neutral |
| Focus target (percent) | `focusTarget` | 50 | 10 to 90 |
| Category budgets | `categoryBudgets` | empty | 1 to 1,440 minutes per category, absent means off |
| Onboarded | `onboarded` | false | Set after the welcome |
| Notifications | `notificationsEnabled` | true | On or off |
| Session alert (minutes) | `sessionAlertMinutes` | 30 | 0 to 180, 0 is off |
| Excluded domains | `excludedDomains` | empty | Up to 200 |
| Tracking paused | `trackingPaused` | false | On or off |
| Auto backup (days) | `autoExportDays` | 0 | 0 off, or 1 to 365 (the UI offers 7, 14, 30) |

### 18.2 Rules for every setting

- FR-230. Every setting must be sanitized when read and when written.
- FR-231. A bad value (NaN, Infinity, wrong type) falls back to its default.
- FR-232. A save re-reads the stored value inside a cross-context lock before merging.
- FR-233. The merged result is sanitized before it is stored. A raw patch is never stored.
- FR-234. After each save, other open pages are told with a `settings-changed` message.
- FR-235. The background worker must read the new value at once, not after a cache expiry.
- FR-236. A failed save shows a toast: "Could not save".
- FR-237. A page must mirror prop changes from the parent, because the browser does not deliver runtime messages to the sender's own page.

### 18.3 Settings tile content

- FR-238. Stale threshold control (number stepper).
- FR-239. Idle timeout control (number stepper).
- FR-240. Background audio toggle (toggle switch).
- FR-241. Notifications toggle.
- FR-242. Session alert minutes control.
- FR-243. Language select with the 11 languages and "Auto".
- FR-244. Theme control.
- FR-245. Pause tracking control.
- FR-246. Backup, restore, scheduled backup, encrypted backup, and wipe controls (section 19).
- FR-247. Link to Browsing Wrapped.
- FR-248. Link to the privacy policy overlay.
- FR-249. Link to support.

### 18.4 Custom section (Customization panel)

This panel was redesigned in 2.4.0 work for simplicity and alignment.

- UX-1. Title "Custom". Three blocks: Custom categories, Custom category rules, Excluded sites.
- UX-2. Custom categories and Custom category rules sit side by side. Excluded sites spans the full width below, with one divider above.
- UX-3. Each block has a title, one short hint, a list, and one add row.
- UX-4. The add rows of the two top blocks line up at the bottom of their columns, even when hints differ in height.
- UX-5. The add row is flat: no extra boxed frame around it.
- UX-6. Empty states are one line of muted text. No dashed boxes.
- UX-7. Category rows are compact: a color bar, swatch, name, focus pill, delete button. No hover lift.
- UX-8. Excluded sites show as small chips that wrap onto more lines.
- UX-9. The add button is disabled until the input has text.
- UX-10. Errors show under the add row in the warning color.
- UX-11. A toast confirms each add and remove.
- UX-12. Narrow widths (760 px and below) stack the blocks in one column.
- UX-13. In light theme the border color is darker inside this panel for contrast.
- UX-14. Inputs are 34 px tall. The color picker and select match that height.

### Acceptance criteria

| ID | Given | When | Then |
|---|---|---|---|
| AC-38 | The Custom section is open | The user views both top blocks | The two add rows share the same vertical position |
| AC-39 | No excluded sites | The user views the block | A single muted line shows, with no dashed border |
| AC-40 | A window narrower than 760 px | The user opens Settings | Blocks stack with no clipped borders |
| AC-41 | Empty input | The user looks at Add | The button is disabled |

---

## 19. Data, backup, and restore requirements

Source: `lib/export.ts`, `lib/restore.ts`, `lib/merge.ts`, `lib/crypto.ts`,
`lib/import-csv.ts`, `lib/db/`.

### 19.1 Export

- FR-250. "Export" writes a full JSON backup with a schema version (now 3).
- FR-251. The backup holds sessions, daily stats, monthly roll-ups, tab metadata, and settings.
- FR-252. The file name includes the date.
- FR-253. Export runs in the browser. Nothing is uploaded.

### 19.2 Encrypted backup

- FR-254. The user can protect an export with a passphrase.
- FR-255. Minimum passphrase length is 10 characters.
- FR-256. Encryption uses AES-256-GCM.
- FR-257. The key comes from PBKDF2 with SHA-256.
- FR-258. The iteration count is stored in the file and clamped between 200,000 and 2,000,000 on read, to block downgrade and CPU abuse.
- FR-259. A wrong passphrase or a changed file fails with an error. It never returns garbage data.
- FR-260. The passphrase is never stored.
- FR-261. The UI warns that a lost passphrase can't be recovered.

### 19.3 Scheduled backup

- FR-262. Off by default.
- FR-263. Options: weekly, every 2 weeks, monthly.
- FR-264. The file is saved to the normal downloads location through the `downloads` permission.
- FR-265. No upload and no server.
- FR-266. The schedule runs in the daily maintenance pass.
- FR-267. A failed download must not break maintenance.

### 19.4 Restore

- FR-268. The user picks a JSON or encrypted backup file.
- FR-269. If the file is encrypted, the UI asks for the passphrase.
- FR-270. Two modes: Merge and Replace.
- FR-271. Merge combines the backup with current data, with no wipe. It is meant to sync a second device.
- FR-272. Replace overwrites everything. It asks for confirmation first with the title "Replace all data?".
- FR-273. The merge must never double count the same day and domain (max merge).
- FR-274. Restore must validate every record.
- FR-275. The size limit is 64 MB.
- FR-276. Record caps apply: 200,000 daily stats, 200,000 monthly rows, 1,000,000 sessions, 20,000 tab metadata rows, 1,000 settings keys.
- FR-277. Timestamps beyond about year 2100 are rejected.
- FR-278. A single session longer than 24 hours is rejected.
- FR-279. A per-domain daily total above 90,000 seconds is rejected.
- FR-280. A per-domain monthly total above 31 times that is rejected.
- FR-281. URL length is capped at 4,096. Title length at 2,048. Key length at 256.
- FR-282. Restored settings go through the same sanitizer as live settings.
- FR-283. A bad file shows a clear error and changes nothing.
- FR-284. After restore, all pages refresh and the worker reloads its cache.

### 19.5 CSV

- FR-285. A day's work log exports as CSV.
- FR-286. CSV import reads daily per-domain totals.
- FR-287. CSV import caps rows at 500,000 and a day total at 90,000 seconds per domain.
- FR-288. Rows with invalid dates are skipped and counted. They must not crash the import (fixed in 2.4.0 work).
- FR-289. The import shows how many rows were added and skipped.

### 19.6 Wipe

- FR-290. "Wipe all data" deletes sessions, daily stats, monthly roll-ups, tab metadata, the saved engine state, and the notification and backup state keys. Settings, the install date, and the review prompt dismissal are kept.
- FR-291. It asks for confirmation with the title "Delete all data?".
- FR-292. It is the only way to remove recorded time for a site.
- FR-293. After wipe, the app returns to the empty state without a reload loop.

### 19.7 Storage layer

- FR-294. IndexedDB holds sessions, daily stats, monthly roll-ups, and tab metadata.
- FR-295. `browser.storage.local` holds settings and small state.
- FR-296. A quota error resets the connection and shows the storage-full notification.
- FR-297. The database opens once and is shared by the worker and pages.
- FR-298. Schema changes must have an upgrade path. Existing data must survive updates.

### Acceptance criteria

| ID | Given | When | Then |
|---|---|---|---|
| AC-42 | A backup made on device A | The user merges it on device B | Totals on B equal the per-day max, not the sum |
| AC-43 | An encrypted backup | The user enters a wrong passphrase | Restore fails, data is unchanged |
| AC-44 | A file of 70 MB | The user picks it | Restore is refused with a size error |
| AC-45 | A CSV with 3 bad dates | The user imports it | Good rows import, 3 are reported as skipped |
| AC-46 | Scheduled backup set to weekly | 7 days pass | A JSON file appears in Downloads |
| AC-47 | The user wipes data | The user reopens the dashboard | Empty states show everywhere |

---

## 20. Privacy and security requirements

Source: `docs/store/privacy-policy.md`, `wxt.config.ts`, `public/privacy.html`.

### 20.1 Privacy

- PR-1. The extension collects nothing and sends nothing.
- PR-2. No servers, no accounts, no cloud sync.
- PR-3. No analytics, no ads, no third-party code.
- PR-4. It reads only the tab metadata the browser gives to extensions (URL and title).
- PR-5. It does not read page content.
- PR-6. It requests no host permissions and ships no content scripts.
- PR-7. On uninstall, the browser opens a feedback page on tabstyr.com. Sending feedback there is optional. The extension sends no data to that page.
- PR-8. Firefox manifest declares `data_collection_permissions` with `required: ['none']`, nested under `gecko`.
- PR-9. The in-app badge "0 bytes leave your device" must stay true.
- PR-10. The policy is viewable inside the app as an overlay.

### 20.2 Security

- PR-11. Strict CSP on extension pages:
  `default-src 'self'; script-src 'self'; object-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'`.
- PR-12. The same CSP string is shared by MV3 and MV2 builds to prevent drift.
- PR-13. No `fetch` or XHR in the extension code.
- PR-14. No remote scripts and no `eval`.
- PR-15. Backup import is hardened: every record is type checked and capped.
- PR-16. Encrypted backups use authenticated encryption.
- PR-17. The KDF iteration count is clamped on read.
- PR-18. Rendering of user text (titles, category names) must escape HTML. Vue templates handle this.
- PR-19. Category names are limited to 24 characters and sanitized.
- PR-20. Hex colors are validated before they reach CSS.
- PR-21. Share and report images are drawn in the browser. No upload.

### 20.3 Wrapped privacy

- PR-22. Browsing Wrapped on tabstyr.com reads the dropped backup in the browser only.
- PR-23. The file is never uploaded.
- PR-24. The share card can hide site names.
- PR-25. The file size limit on the landing site matches the 64 MB restore limit.

### 20.4 Acceptance criteria

| ID | Given | When | Then |
|---|---|---|---|
| AC-48 | A built extension | A reviewer reads the manifest | No host permissions, CSP has `connect-src 'none'` |
| AC-49 | The network panel is open | The user uses every feature | Zero requests from the extension |
| AC-50 | A crafted backup with huge values | The user restores it | Values are rejected or clamped, no crash |

---

## 21. Internationalization requirements

Source: `lib/i18n/`, `public/_locales/`, `landing/src/i18n/`.

### 21.1 Languages

| Code | Language |
|---|---|
| en | English |
| es | Español |
| de | Deutsch |
| fr | Français |
| it | Italiano |
| pt-BR | Português (Brasil) |
| ru | Русский |
| tr | Türkçe |
| ja | 日本語 |
| ko | 한국어 |
| zh-CN | 中文(简体) |

### 21.2 Rules

- FR-298i. Language `auto` follows the browser. Any other value overrides it.
- FR-299. Every UI string comes from a locale file. No hard-coded text in components.
- FR-300. Every key in `en.json` must exist in all other locales.
- FR-301. Plural forms use vue-i18n pipe syntax (for example "{count} tab | {count} tabs").
- FR-302. Dates and weekday names follow the chosen language (`setDateLocale`).
- FR-303. Notification text is built in the worker with the user's chosen language.
- FR-304. Store listing text (name, description) is translated in `public/_locales`.
- FR-305. The layout must handle long German words. Text may break inside a narrow tile.
- FR-306. Duration suffixes (`m`, `h`, `d`) are not translated. This is a known limit.
- FR-307. Right-to-left languages are out of scope for now.

### 21.3 Acceptance criteria

| ID | Given | When | Then |
|---|---|---|---|
| AC-51 | Language set to Deutsch | The user opens the dashboard | All text is German, no raw keys show |
| AC-52 | Language set to Japanese | A budget notification fires | The text is Japanese |
| AC-53 | A new key added to `en.json` | The i18n test runs | The test fails until all locales have it |

---

## 22. Design system and visual requirements

Source: `assets/theme.css`, `components/ui/`.

### 22.1 Principles

- UX-20. Calm and clear. Few borders, few shadows, no decoration without a job.
- UX-21. One accent system. Every filled accent control reads as the same family.
- UX-22. Data first. Charts and numbers are the focus, chrome stays quiet.
- UX-23. Same look in popup, side panel, and dashboard.

### 22.2 Color

| Token | Value | Use |
|---|---|---|
| `--accent-gradient` | `linear-gradient(90deg, #6d28d9, #1d4ed8)` | Every fill: buttons, bars, toggles, selected day, progress |
| `--accent-grad-strong` | alias of `--accent-gradient` | Older name, kept for existing rules |
| `--accent-text-gradient` | violet `#a78bfa` to blue `#60a5fa` (dark) | Gradient text only, such as the big number |
| `--accent` | `#8b8bfa` dark, `#6d5cf0` light | Focus rings, links |
| `--accent-muted` | translucent accent | Soft glows on hover |
| `--on-accent` | `#ffffff` | Text on gradient fills |
| `--positive` | green | Good deltas, productive |
| `--negative` | red | Bad deltas, distracting |
| `--warn` | orange | Warnings, delete hover |

- UX-24. White text on the fill gradient must pass WCAG AA (4.5:1). The pair measures about 7.1 and 6.7.
- UX-25. Gradient text uses the lighter pair, because the dark pair reads poorly on dark surfaces.
- UX-26. No fill may use the old light gradient. Top sites bars, the logo ring, the hero sparkline, and the extension icon use the dark pair.
- UX-27. Surfaces use tokens (`--surface`, `--card`, `--card-strong`, `--border`, `--divider`, `--row-hover`, `--bar-track`, `--popover`).
- UX-28. Light and dark themes define every token. Colors outside tokens are not allowed in components, except chart stops and category colors.

### 22.3 Shape, spacing, type

| Scale | Values |
|---|---|
| Radius | 14 px tiles, 8 px controls, 999 px pills |
| Spacing | 4, 8, 12, 16, 24, 32 px |
| Type | 11, 13, 15, 20, 28, 36 px, plus a fluid hero size |
| Font | InterVariable, bundled. Falls back to system UI fonts |

- UX-29. Every gap and padding maps to the spacing scale where possible.
- UX-30. Tiles use a soft shadow in light and a top highlight in dark.

### 22.4 Components

| Component | File | Notes |
|---|---|---|
| ToggleSwitch | `components/ui/ToggleSwitch.vue` | Accent gradient when on |
| NumberStepper | `components/ui/NumberStepper.vue` | Minus, value, plus |
| SelectBox | `components/ui/SelectBox.vue` | Custom listbox, keyboard support |
| ColorPicker | `components/ui/ColorPicker.vue` | Swatch plus hex, popover |
| DatePicker | `components/ui/DatePicker.vue` | Month grid, accent selected day |
| FaviconChip | `components/FaviconChip.vue` | Browser favicon, or letter chip |
| RingLogo | `components/RingLogo.vue` | Brand mark |
| ThemeToggle | `components/ThemeToggle.vue` | System, light, dark |
| CategoryPicker | `components/CategoryPicker.vue` | Quick colored list |
| StatTile | `components/StatTile.vue` | Label, value, link |

### 22.5 Buttons

- UX-31. `.btn-primary`: accent gradient, white text, bold, lifts 1 px on hover, presses on active.
- UX-32. `.btn-ghost`: bordered, accent on hover.
- UX-33. `.btn-danger`: transparent with warn border.
- UX-34. Disabled buttons use 50 percent opacity and a not-allowed cursor.
- UX-35. Focus ring: 2 px accent outline with 2 px offset.

### 22.6 Charts

- UX-36. Bars: rounded top corners, minimum height 2 px, rise animation once.
- UX-37. Hover brightens the bar. No gray column behind a selected bar. No glow on the latest bar.
- UX-38. Gridlines are dashed and use the divider color.
- UX-39. Tooltips use the popover token and the pop shadow.
- UX-40. Empty bars use the bar-track color.
- UX-41. Reduced motion: animations must respect the user's setting.

### 22.7 Themes

- UX-42. Three modes: system, light, dark.
- UX-43. The chosen theme is cached before paint, to avoid a flash.
- UX-44. The theme applies to popup, side panel, dashboard, report cards, and the privacy page.

### 22.8 Onboarding card

- UX-45. A modal with a gradient top line.
- UX-46. Three steps with a progress bar made of three segments. Active segments use the accent gradient.
- UX-47. Steps: "You're all set", "Just browse normally", "Check back tomorrow".
- UX-48. Buttons: Back (from step 2), Next, and "Got it" on the last step. A close button is always present.
- UX-49. A category color legend shows below the last step.
- UX-50. Closing at any step marks the user as onboarded.

### 22.9 Extension icon

- UX-51. The icon is a ring with a progress arc and clock hands, no plate.
- UX-52. Arc gradient uses the dark accent pair. Hands use `#8b8bfa`. Track uses `#3a3a4a`.
- UX-53. All sizes (16, 32, 48, 96, 128, 256, 512) come from one SVG by `scripts/make-icons.mjs`.
- UX-54. The landing favicons and the Safari 1024 icon come from the same source.

---

## 23. Accessibility requirements

- NFR-1. All actions work with the keyboard.
- NFR-2. Every focusable element has a visible focus ring.
- NFR-3. Modals trap focus, restore focus on close, and close with Escape.
- NFR-4. Buttons with icons only have an `aria-label`.
- NFR-5. Charts expose bar values through labels and tooltips on focus.
- NFR-6. Toasts and errors use live regions (`role="status"`, `role="alert"`).
- NFR-7. Color is never the only signal. Productive and distracting also use words.
- NFR-8. Text contrast meets WCAG AA in both themes.
- NFR-9. Toggle switches expose their state (`aria-pressed` or `aria-checked`).
- NFR-10. The date picker is usable by keyboard.
- NFR-11. Motion respects `prefers-reduced-motion`.
- NFR-12. An automated accessibility test (`e2e/a11y.spec.ts`) must pass.

---

## 24. Performance and reliability requirements

### 24.1 Performance

- NFR-13. The popup shows data within one second on a typical machine.
- NFR-14. The background worker does little work per event. Writes are batched.
- NFR-15. The dashboard handles 90 days of heavy use without freezing.
- NFR-16. Opening a domain detail recomputes once on open. For a very heavy domain this is a short blocking pass. It is accepted.
- NFR-17. The built extension is small (about 940 kB total for Chromium in 2.4.0).
- NFR-18. No runtime network wait, because there is no network.
- NFR-19. Fonts are bundled. No font requests.

### 24.2 Reliability

- NFR-20. The worker may be suspended at any time. State must be recoverable from storage.
- NFR-21. A crash in one component must not stop tracking.
- NFR-22. Corrupt settings fall back to defaults without a crash.
- NFR-23. A failed write is retried or reported. It must not silently lose data.
- NFR-24. Backup merge and CSV import are idempotent (max merge).
- NFR-25. Updates keep user data. An update test (`e2e/update.spec.ts`) covers it.
- NFR-26. Install, lifecycle, and restart flows are covered by e2e tests.

### 24.3 Compatibility

- NFR-27. Chromium MV3 current stable.
- NFR-28. Firefox 115 and newer.
- NFR-29. Safari 16.4 and newer, with reduced features.
- NFR-30. Screens from 360 px to large desktop.

---

## 25. Architecture overview

### 25.1 Stack

| Layer | Choice |
|---|---|
| Framework | Vue 3 (Composition API, `<script setup>`) |
| Language | TypeScript |
| Build | WXT plus Vite |
| Storage | IndexedDB (history), `storage.local` (settings) |
| i18n | vue-i18n |
| Unit tests | Vitest with happy-dom |
| E2E tests | Playwright in Chromium |
| CI | GitHub Actions |
| Landing | Separate Vue app in `landing/` |

### 25.2 Folders

| Path | Content |
|---|---|
| `entrypoints/` | Background, popup, dashboard, side panel |
| `components/` | Tiles, modals, charts |
| `components/ui/` | Small reusable controls |
| `composables/` | `useTheme`, `useLocale`, `useFocusTrap`, `useStats` |
| `lib/` | Pure logic: categories, metrics, export, restore, merge, crypto |
| `lib/db/` | IndexedDB access |
| `lib/tracker/` | Engine, aggregation, session alert, stale detection |
| `lib/i18n/` | Locale setup, locale files, notification text |
| `assets/` | Theme CSS and the icon source |
| `public/` | Icons, fonts, locales, privacy page |
| `scripts/` | Icon, promo, and store asset generators |
| `tests/` | Unit tests |
| `e2e/` | Playwright tests |
| `docs/` | Store text, limits, testing notes |
| `landing/` | tabstyr.com site |

### 25.3 Data flow

1. Browser events (tab activated, window focus, idle, navigation, audio) reach the background worker.
2. The tracker engine turns them into sessions.
3. Sessions are committed to IndexedDB in batches. Daily stats are applied with a max merge.
4. Pages read from IndexedDB and settings from storage.
5. A `settings-changed` message tells other contexts to reload settings.
6. The daily alarm prunes, rolls up, notifies, and runs scheduled backup.

### 25.4 Key modules

| Module | Job |
|---|---|
| `lib/tracker/engine.ts` | Session start, stop, heartbeat, caps |
| `lib/tracker/aggregate.ts` | Roll sessions into daily and monthly totals |
| `lib/tracker/stale.ts` | Find stale tabs, rematch tab metadata |
| `lib/tracker/session-alert.ts` | Long stay logic |
| `lib/categories.ts` | Categorize a domain or page |
| `lib/productivity.ts` | Focus percent |
| `lib/budgets.ts` | Budget checks |
| `lib/insights.ts` | Insight lines |
| `lib/trend.ts`, `lib/monthly.ts` | Trend and long range series |
| `lib/heatmap.ts` | Hour by weekday grid |
| `lib/comparison.ts` | Period compare |
| `lib/sessionize.ts` | Stitch sessions |
| `lib/subpages.ts` | Page breakdown for a domain |
| `lib/worklog.ts`, `lib/report.ts`, `lib/report-card.ts` | Work log and PNG card |
| `lib/export.ts`, `lib/restore.ts`, `lib/merge.ts`, `lib/crypto.ts`, `lib/import-csv.ts` | Data portability |
| `lib/wrapped*.ts` | Wrapped story, persona, card |
| `lib/settings.ts` | Defaults, sanitizers, save lock |

---

## 26. Data model

### 26.1 Session (store `sessions`)

| Field | Meaning |
|---|---|
| `id` | Auto increment key |
| `tabId` | Browser tab id at the time (volatile) |
| `tabKey` | Stable per-tab key used for attribution across restarts |
| `url` | Normalized page address (see section 36), at most 4,096 chars |
| `domain` | Host as seen, for example `www.youtube.com` |
| `start`, `end` | Timestamps in ms |
| `audio` | True for a background audio session |
| `audible` | True when the focused tab was playing media (lifts the 30 minute cap) |

Indexes: `by-start`, `by-end`, `by-tab`, `by-key`.

### 26.2 Daily stat (store `dailyDomainStats`, key `[date, domain]`)

| Field | Meaning |
|---|---|
| `date` | Local `YYYY-MM-DD` |
| `domain` | Host |
| `seconds` | Seconds attributed to the domain that day |
| `audioSeconds` | The part of that time that was background audio |

### 26.3 Monthly roll-up (store `monthlyDomainStats`, key `[month, domain]`)

| Field | Meaning |
|---|---|
| `month` | Local `YYYY-MM` |
| `domain` | Host |
| `seconds`, `audioSeconds` | Same meaning as daily stat |

### 26.4 Tab metadata (store `tabMeta`, key `tabId`)

| Field | Meaning |
|---|---|
| `tabId` | Current browser tab id (volatile) |
| `key` | Stable identity that survives restart |
| `url`, `title` | Last known page address and title (title cut to 256 chars) |
| `lastActiveAt` | Last focus time |
| `createdAt` | First seen time |
| `snoozedUntil` | Optional. Data field only. No screen sets it today |

Database name: `tab-time`. Current version: 4. Upgrade steps: v1 creates sessions, daily stats and tab meta. v2 adds the `by-key` index. v3 adds the monthly store. v4 re-adds the `by-end` index.

### 26.5 Settings object

See section 18.1.

### 26.6 Backup file

| Field | Meaning |
|---|---|
| Schema version | 3 |
| Sessions, daily stats, monthly stats, tab meta | Arrays, capped on restore |
| Settings | Object, sanitized on restore |
| Encryption envelope | `enc` AES-GCM, `kdf` PBKDF2, iterations, salt (16 bytes), IV (12 bytes), ciphertext, all base64 |

### 26.7 Data requirements

- DR-1. Day keys use local dates.
- DR-2. Domains are lowercase, without `www.`.
- DR-3. Page paths have no query string.
- DR-4. Every stored number is finite and within its cap.
- DR-5. Backup schema changes bump the version and keep older versions readable.
- DR-6. Nothing outside the retention windows is kept, except settings.

---

## 27. Quality, testing, and release requirements

### 27.1 Quality gates

| Gate | Command | Must |
|---|---|---|
| Types | `npm run typecheck` | Zero errors |
| Unit | `npm test` | All pass (929 at 2.4.0) |
| E2E | `npm run build && npm run e2e` | All pass |
| Lint | ESLint config in repo | Clean |
| Build | `npm run build`, `build:firefox`, `build:safari` | All succeed |

### 27.2 Test coverage areas

- Every `lib/` module has unit tests.
- An end to end tracking flow test runs engine, key stamp, database, and read path.
- Playwright covers install, lifecycle, update, tracking, SPA live tracking, keyboard use, accessibility, i18n, settings, data, backup, visual snapshots, and store screenshots.
- Visual snapshots guard the look of the dashboard and popup.

### 27.3 Release

- FR-310. Version comes from `package.json`. The README badge syncs from it.
- FR-311. `npm run zip` builds the Chromium store zip. `npm run zip:firefox` builds the Firefox zip.
- FR-312. The Firefox source zip excludes landing build output, e2e screenshots, store assets, and test results.
- FR-313. `CHANGELOG.md` is refreshed after each release.
- FR-314. Store images and the demo video are generated by scripts in `scripts/`.
- FR-315. Release 2.4.0 is the current version.

### 27.4 Definition of done for a change

1. Types pass.
2. Unit tests pass.
3. The UI change is checked in a browser, in both themes.
4. The change keeps the privacy promise (no network, no new permission without a reason).
5. New text exists in all 11 locales.
6. The changelog has an entry when users see the change.

---

## 28. Metrics for product success

TabStyr collects no analytics. Success is read from public signals only.

| Signal | Source | Direction |
|---|---|---|
| Store installs | Chrome Web Store, AMO dashboards | Up |
| Store rating | Store pages | 4.5 or higher |
| Reviews text | Store pages | Mentions of privacy and accuracy |
| GitHub stars | GitHub | Up |
| Issues opened and closed | GitHub | Fast close of bugs |
| Wrapped visits | Landing host logs, if any | Up |
| Tip count | Polar | Up, optional |
| Uninstall feedback | Optional page on tabstyr.com | Reasons trend |

Quality targets (measured by tests, not by telemetry):

- Zero known data loss bugs open.
- Zero network requests from the extension.
- 100 percent of locale keys present in all languages.
- All e2e tests green on each release.

---

## 29. Risks and mitigations

| ID | Risk | Impact | Mitigation |
|---|---|---|---|
| R-1 | Worker suspension drops events | Lost time | Heartbeat checkpoints, stall grace, cap |
| R-2 | Browser reassigns tab ids after restart | Wrong per-tab totals | Stable keys and rematch |
| R-3 | Storage quota fills | Writes fail | Notification, `unlimitedStorage` on Chromium, 90 day pruning |
| R-4 | Crafted backup attacks | Crash or bloat | Type checks, caps, KDF clamp |
| R-5 | Users lose a passphrase | Backup unreadable | Clear warning in the UI |
| R-6 | Safari feature gaps | Confused users | Mark Safari as reduced, document it |
| R-7 | Store policy change | Delisting | Minimal permissions, clear reasons, open source |
| R-8 | Totals look too low | Distrust | Document the honest metric and the 30 minute cap |
| R-9 | Totals look too high | Distrust | Idle pause, audio separated, caps |
| R-10 | Locale drift | Broken text | i18n test for missing keys |
| R-11 | Design drift | Inconsistent look | One token set, one fill gradient, visual tests |
| R-12 | Time zone changes | Day shift | Accepted and documented |
| R-13 | Users expect cross-app tracking | Bad reviews | State the scope in the README and store text |
| R-14 | Users expect sync | Bad reviews | State local-only, offer merge import |

---

## 30. Open questions

- Q-1. Should private or incognito windows be tracked? Today the browser setting decides.
- Q-2. Should there be a per-site delete? Today only wipe or aging out removes data.
- Q-3. Resolved in the README (AI is productive, as in the code). Still open: the in-app Focus note (`focus.note`) names only Work and Dev in all 11 languages.
- Q-4. Resolved: the hero sparkline line uses `#6d28d9`. Check its contrast on the dark theme in a browser.
- Q-5. Decision: no outline. The gray column and the glow were removed on request.
- Q-6. When will Edge Add-ons and the Mac App Store listings go live?
- Q-7. Should long duration units (`m`, `h`, `d`) be translated?
- Q-8. Should the stale tab snooze be shown in the manager?
- Q-9. Do we want a one-click share of the weekly summary, without site names?
- Q-10. Is a keyboard shortcut for pause wanted?

---

## 31. Roadmap candidates

Not committed. Listed to keep the idea trail, ranked by fit with the product promise.

| Priority | Idea | Fit with local-only promise |
|---|---|---|
| High | Edge Add-ons listing | Yes |
| High | Mac App Store listing | Yes |
| Medium | Per-site delete | Yes |
| Medium | Weekly summary card without site names | Yes |
| Medium | Keyboard shortcut for pause | Yes |
| Medium | More built-in site lists per region | Yes |
| Low | Right-to-left language support | Yes |
| Low | Focus sessions (timer) | Yes |
| Low | Import from other trackers by CSV | Yes |
| Rejected | Cloud sync | No |
| Rejected | Accounts | No |
| Rejected | Analytics | No |

---

## 32. Glossary

| Term | Meaning |
|---|---|
| Active time | Foreground time minus background audio |
| Background audio | Audio from a tab that is not focused |
| Budget | Daily minute limit for one category |
| Category | A group of sites, such as Work or Media |
| Custom category | A category the user adds |
| Day key | The local date used to file a total |
| Domain | The site host without `www.` |
| Exclusion | A domain that is never tracked |
| Focus percent | Productive divided by productive plus distracting |
| Heartbeat | A one minute alarm that checkpoints the session |
| Idle | The user has not used the computer for the timeout |
| Monthly roll-up | Compact monthly totals kept for 60 months |
| Override | A user choice of category for one domain |
| Page rule | A category for a path inside a domain |
| Rule | A text match that sends an address to a category |
| Session | One continuous stretch of foreground time |
| Stale tab | A tab not focused past the threshold |
| Streak | Days in a row that meet the focus target |
| Wrapped | The shareable summary story on tabstyr.com |
| Wipe | Delete all stored data |

---

## 33. Appendices

### Appendix A. Tracking constants

| Constant | Value | File |
|---|---|---|
| Minimum session | 250 ms | `engine.ts` |
| Normal session cap | 30 minutes | `engine.ts` |
| Absolute session cap | 24 hours | `engine.ts` |
| Heartbeat | 60 seconds | `engine.ts` |
| Stall grace | 60 seconds | `engine.ts` |
| Alert heartbeat gap | 3 minutes | `session-alert.ts` |
| Stitch gap | 90 seconds | `sessionize.ts` |
| Raw retention | 90 days | `background.ts` |
| Monthly retention | 60 months | `background.ts` |
| Badge refresh | 10 minutes | `background.ts` |
| Review prompt delay | 6 days | `review-prompt.ts` |

### Appendix B. Limits

| Limit | Value |
|---|---|
| Custom categories | 20 |
| Category name length | 24 |
| Category rules | 100 |
| Rule pattern length | 100 |
| Overrides | 5,000 |
| Excluded domains | 200 |
| Domain length | 253 |
| Budget minutes | 1,440 |
| Session alert minutes | 180 |
| Backup size | 64 MB |
| Passphrase length (min) | 10 |
| KDF iterations | 200,000 to 2,000,000 |
| Report rows | 18 |
| CSV rows | 500,000 |

### Appendix C. Notification texts (English)

| Trigger | Text |
|---|---|
| Stale tabs | "{count} tabs untouched for {days}+ days" |
| Budget | "Daily budget reached: {category}" |
| Session alert | "You've been on {domain} for {minutes}+ min" |
| Storage full | Translated warning (see locale files) |

### Appendix D. Known limitations (from `docs/KNOWN-LIMITATIONS.md`)

1. Day keys use local time. A time zone change can shift one day's filing.
2. Page breakdown groups by path. Two YouTube videos share `youtube.com/watch`.
3. The first event after a cold start can get a fresh per-tab key. Totals stay right.
4. When several tabs share a domain, a restart can swap per-tab attribution. Totals stay right.
5. Excluded sites cover subdomains. Stopping is not deleting.
6. Undo reopens a fresh tab from the URL. It does not restore scroll, form state, or history.
7. Undo works only for `http` and `https` URLs.
8. Window restore is best effort.
9. The manager sees one browser instance only.
10. Domain detail recomputes on open.
11. Duration suffixes are not translated.

### Appendix E. Competitor comparison (checked 2026-10-06)

| | TabStyr | RescueTime | Toggl Track |
|---|---|---|---|
| Data location | Device only | Their servers | Their servers |
| Account | No | Yes | Yes |
| Price | Free | Paid plans, trial | Free plan, paid plans |
| Tracks | Browser tabs | All apps and browser | Manual or automatic entries |
| Source | Open (MIT) | Closed | Closed |
| Setup | Install | Install, account, sync | Install, account, workspace |

### Appendix F. Release 2.4.0 design changes covered here

1. One fill gradient across the app (`#6d28d9` to `#1d4ed8`).
2. Gradient text keeps a lighter pair for contrast.
3. Top sites bars, logo ring, hero sparkline fill, and extension icon use the dark pair.
4. Custom section simplified and aligned.
5. Gray selected column removed from the trend chart.
6. Glow shadow removed from the latest bar in the trend and focus trend charts.

### Appendix G. Test plan outline for a release

1. Install the build in a clean profile.
2. Walk through the welcome card.
3. Browse five sites for five minutes.
4. Check the popup total, top sites, and stale count.
5. Open the dashboard. Check every tile in dark and light.
6. Pick a past day with the date picker.
7. Change a site's category. Check that every chart follows.
8. Add a rule, a custom category, and an excluded site.
9. Set a budget and a session alert. Trigger both.
10. Pause and resume. Check the icon.
11. Export, wipe, restore (merge and replace).
12. Make an encrypted backup. Restore with a right and a wrong passphrase.
13. Import a CSV with a bad date row.
14. Close duplicate tabs and use Undo.
15. Switch to each of the 11 languages. Scan for raw keys and clipped text.
16. Run the keyboard path through popup and dashboard.
17. Check the network panel for zero requests.
18. Run typecheck, unit tests, and e2e.

### Appendix H. Approval

| Role | Name | Date | Status |
|---|---|---|---|
| Owner | latreon | | Pending |


---

# Part II. Detailed design, features, and logic

Part I states what the product must do. Part II states how each feature and
each rule works, in enough detail to rebuild or test it. Facts here come from
reading `lib/`, `entrypoints/background.ts`, and the locale file. Where a rule
is a target and not yet in code, it says "Target".

Added sections:

34. Tracking logic in detail
35. Event handling table
36. Page address handling and redaction
37. Categorization logic in detail
38. Metric and chart logic in detail
39. Notification logic in detail
40. Data portability logic in detail
41. Browsing Wrapped logic
42. Screen specifications
43. Interaction and state catalog
44. Design system in detail
45. Copy catalog
46. Storage keys, messages, and routes
47. Edge case catalog
48. Traceability matrix

---

## 34. Tracking logic in detail

### 34.1 Engine state

The engine (`TrackerEngine`) keeps three things:

| Part | Type | Meaning |
|---|---|---|
| `focused` | one open session or none | The tab the user is looking at |
| `audio` | map of tab id to open session | Tabs playing audio in the background |
| `idle` | boolean | The browser reported idle or locked |

An open session holds `tabId`, `url`, `domain`, `start`, `audio`, and `audible`.

The engine is a pure class. It takes a time value in every call and returns a
list of closed sessions. It never reads the clock and never writes to storage.
The background worker owns the clock and the storage.

The engine state is saved to session storage (`engineState`) after each change.
A new worker wake rebuilds the engine from it. Bad stored state is dropped by a
type guard, not trusted.

### 34.2 Closing a session (the core rule)

`closed(open, now, forceCap)` decides the end time:

1. Duration is `now - start`.
2. If duration is under 250 ms, drop it.
3. A session is "cappable" when it is not background audio and not audible, or when the caller forces the cap.
4. The cap is 30 minutes when cappable, else 24 hours.
5. If duration is over the cap, the end is `start + 60 seconds` (the stall grace), not `now`.
6. Otherwise the end is `now`.

Result: a laptop that slept for hours adds at most one minute. A real video
watch keeps its full length, up to 24 hours.

### 34.3 Focus change (`handleFocus`)

Called when a tab becomes active.

1. Clear idle.
2. Normalize the address to a page (section 36).
3. If the same tab and same page are already focused and the site is not excluded, update `audible` and return. No new session.
4. Close the current focused session.
5. If that tab was playing background audio, close the audio session too.
6. Start a new focused session only if the domain is a valid web domain and not excluded. Otherwise `focused` becomes none.

### 34.4 Blur (`handleBlur`)

The browser window lost focus. Close the focused session. Background audio
sessions stay open.

### 34.5 Idle (`handleIdle`)

1. Close and clear all background audio sessions.
2. Set idle.
3. If the focused tab is audible (the user may be watching), keep the session open.
4. Otherwise close the focused session.

### 34.6 Locked screen (`handleLocked`)

Close the focused session and every audio session with the cap forced. Set
idle. A locked screen never keeps a video session alive.

### 34.7 Checkpoint (`checkpoint`, every heartbeat)

1. If idle and the focused tab is not audible, close it with the cap forced and clear it.
2. Otherwise close the session as of now, and if it emitted, reopen a fresh session starting at now. This splits long stays into one minute pieces.
3. A session counts as stalled when it is older than 30 minutes. A stalled session is closed with the cap forced.
4. Do the same for each background audio session.

### 34.8 Reconcile

Used on worker wake. Close every open session with the cap forced, drop sessions
whose tab no longer exists, and reopen the rest starting at now.

### 34.9 Audio sync (`syncAudio`)

Input: the list of audible tabs.

1. Skip the focused tab. Its audio is part of active time.
2. Skip tabs whose domain is not a web domain.
3. Start an audio session for new audible tabs.
4. Close audio sessions for tabs that stopped playing.

When the audio setting is off, the list passed in is empty, and all audio
sessions close at once.

### 34.10 URL change (`handleUrlChange`)

Used for in-page navigation and for page loads in the same tab.

1. If the focused tab's page changed, close the session and start a new one for the new page. The new one keeps the audible flag.
2. If the new site is excluded or not a web domain, the focused session becomes none.
3. If the audio session's domain changed, close it and start a new one for the new domain, or drop it when excluded.

### 34.11 Tab replaced and tab removed

- Replaced (prerender swap): the session moves to the new tab id. Nothing is closed.
- Removed: close the focused and audio sessions of that tab.

### 34.12 Roll-up of sessions into days (`rollup`)

1. Walk each session from start to end.
2. Split at every local midnight. A session that crosses midnight counts on both days.
3. Add seconds to `(date, domain)`.
4. When the session is background audio, also add the seconds to `audioSeconds`.

### 34.13 Write path

1. `stampKeys` gives each closed session its `tabKey`, using the tab metadata.
2. `persist` writes sessions and daily deltas together in one transaction (`commitSessions`).
3. Sessions and their daily deltas go into one transaction. The two stores can't drift apart if the worker dies mid write. Deltas are added to the existing daily row.
4. On a quota error, `commitWithRecovery` resets the connection, tries again, and if it still fails shows the storage-full warning once per day.
5. When a write works again, the warning flag clears.

### 34.14 Worker lifecycle

- Event handlers run through a queue (`guard`), one at a time. Two events can't half-apply.
- Handlers catch their own errors and log them. An error never stops the queue.
- Alarms are created once (creating an existing alarm replaces it, which is safe).
- `onSuspend` flushes the open session to keep the tail since the last heartbeat. This is best effort.
- `onStartup` rematches saved tab metadata to live tabs by URL, then updates the badge.
- Incognito tabs are ignored.

### 34.15 Install

On first install the dashboard opens in a new tab. The welcome card is then seen,
and the install date is saved. Updates do not open a tab.

### 34.16 Uninstall

The browser opens the feedback page on tabstyr.com. The extension makes no
network call itself.

### 34.17 Acceptance criteria

| ID | Given | When | Then |
|---|---|---|---|
| AC-54 | A session open for 3 hours with no heartbeat | The next event closes it | It ends at start plus 60 seconds |
| AC-55 | An audible focused tab open for 3 hours | The next event closes it | It keeps its full 3 hours |
| AC-56 | A session from 23:50 to 00:20 | Roll-up runs | 10 minutes on day one, 20 minutes on day two |
| AC-57 | The user switches tabs 3 times in 100 ms | Events run | Sessions under 250 ms are dropped |
| AC-58 | The screen locks while a video plays | Lock event fires | Sessions close, none stays open |
| AC-59 | An incognito tab is focused | Focus event fires | Nothing is tracked |
| AC-60 | Two events arrive together | Handlers run | They run one after the other |
| AC-61 | The worker is killed mid session | The next event wakes it | The engine restores from saved state and at most one minute is lost |

---

## 35. Event handling table

| Browser event | Handler result |
|---|---|
| `tabs.onActivated` | Focus the new tab if its window is focused |
| `tabs.onUpdated` (url, audible, title) | URL change, audio sync, tab metadata update |
| `tabs.onRemoved` | Close its sessions, remove its metadata |
| `tabs.onReplaced` | Move sessions to the new tab id |
| `windows.onFocusChanged` | Blur when no window is focused, else focus the active tab of that window |
| `idle.onStateChanged` | `active` marks active and refocuses, `idle` closes the focused session, `locked` closes everything |
| `webNavigation.onHistoryStateUpdated` | Single-page app route change for the focused tab |
| `webNavigation.onReferenceFragmentUpdated` | Hash route change (hash routes count as pages) |
| `alarms.onAlarm: heartbeat` | Checkpoint, session alert check, budget check, throttled badge refresh |
| `alarms.onAlarm: daily` | Auto backup if due, prune, stale notification, badge refresh |
| `runtime.onInstalled` | On install: open dashboard, save install date |
| `runtime.onStartup` | Rematch tab metadata, refresh badge |
| `runtime.onSuspend` | Flush the open session |
| `runtime.onMessage: settings-changed` | Drop settings cache, reset idle interval, apply pause or resume at once, sync audio, refresh badge |
| `runtime.onMessage: wipe-data` | Delete all data and derived state, reset the engine |
| `notifications.onClicked` | Budget and session alerts open `dashboard.html#focus`. Others open `#stale` |

Message rules:

- FR-316. Only messages from this extension's own pages are accepted. The sender id must equal the extension id.
- FR-317. A web page or another extension can't send `wipe-data`.

---

## 36. Page address handling and redaction

Source: `lib/domain.ts`.

### 36.1 Domain

- `domainOf(url)` returns the host for `http` and `https`. For `blob:` it returns the host of the blob origin. For other schemes it returns the scheme name (for example `chrome`). A broken address returns `other`.
- `isWebDomain(domain)` is true for `localhost` and for valid DNS names with at least one dot, and for IPv4 literals whose parts are 0 to 255. Everything else is not a web domain and is never tracked.
- `displayDomain(domain)` strips a leading `www.`.

### 36.2 Page

`pageOf(url)` returns the stored page value:

- For `http` and `https`: scheme, host, the path, and the hash route (only a hash that starts with `#/`, without its query).
- The query string is removed.
- For `blob:` addresses the origin only.
- Other schemes return the address unchanged.

### 36.3 Redaction of secrets in paths

Before a path is stored, each segment is checked:

1. A segment that follows one of these words becomes `~redacted`: `reset`, `invite`, `invitation`, `token`, `verify`, `verification`, `confirm`, `activate`, `activation`, `magic`, `otp`, `unsubscribe`, `session`, `auth`.
2. A segment that looks like an opaque id becomes `~redacted`. Opaque means 20 or more characters of letters, digits, `-` and `_`, with at least one digit and one letter, and either an underscore or at most one dash.
3. A UUID segment becomes `~redacted`.

The same redaction runs on hash routes.

Goal: the stored history never holds reset links, invite tokens, or long ids.

### 36.4 Page path for rules

`pagePath(url)` returns the path without a trailing slash, plus the hash route. It is used for page rules and sub page breakdown.

### 36.5 Acceptance criteria

| ID | Given | When | Then |
|---|---|---|---|
| AC-62 | `https://site.com/reset/abc123` | Stored | Path is `/reset/~redacted` |
| AC-63 | `https://site.com/doc/3f2b8c1e-...uuid` | Stored | UUID part is `~redacted` |
| AC-64 | `https://site.com/page?token=1` | Stored | Query string is gone |
| AC-65 | `https://app.com/#/inbox?x=1` | Stored | Hash route `#/inbox` is kept, its query is not |
| AC-66 | `chrome://settings` | Focused | Not tracked |
| AC-67 | `http://192.168.1.5:3000` | Focused | Tracked, category Dev |
| AC-68 | `http://999.1.1.1` | Focused | Not a web domain, not tracked |

---

## 37. Categorization logic in detail

Source: `lib/categories.ts`.

### 37.1 Order

For a domain, `categorize` returns the first hit:

1. The per-domain override (exact key).
2. A user rule. Page rules (patterns that contain `/`) are checked first, then site rules. First match in list order wins. Matching is "the text appears in the value", case-insensitive.
3. Dev for `localhost` and private IPv4 addresses.
4. The built-in lists, in this order: Dev, AI, Work, Finance, Social, Media, News, Shopping.
5. Other.

### 37.2 Built-in matching

- A built-in token matches on dot boundaries, not as a raw substring.
- `x.com` matches `x.com` and `mobile.x.com`. It does not match `notx.com`.
- `amazon` matches `amazon.com` and `music.amazon.com`. It does not match `myamazon-clone.com`.
- Order matters. Specific tokens come before broad ones. Examples: `aws.amazon` (Dev) before `amazon` (Shopping). `music.amazon` and `read.amazon` (Media) before `amazon`.

### 37.3 Built-in list sizes (2.4.0)

| Category | Tokens | Examples |
|---|---|---|
| Dev | 105 | github, gitlab, stackoverflow, npmjs, vercel, aws.amazon, developer.mozilla, leetcode, coursera, udemy |
| AI | 19 | chatgpt, claude.ai, gemini.google, perplexity.ai |
| Work | 73 | gmail, docs.google, notion, slack |
| Finance | 77 | paypal, stripe.com, wise.com, large bank names across regions |
| Social | 39 | twitter, x.com, facebook, instagram, reddit, linkedin, tiktok, discord, whatsapp, regional networks |
| Media | 40 | youtube, netflix, spotify, twitch, music.amazon, regional video sites |
| News | 66 | cnn, bbc, nytimes, reuters, medium.com, substack.com, regional news |
| Shopping | 55 | amazon, ebay, etsy, aliexpress, regional stores |

The lists are international on purpose. Non-US users do not see most sites in Other.

### 37.4 Category cache

`makeCategorizer(overrides, rules)` builds one function with a cache. A pass over
thousands of stat rows calls the full logic once per distinct domain.

### 37.5 Page rules (`splitByPageRules`)

Goal: time on `youtube.com/shorts` counts as its own row, and the parent domain
keeps the rest.

1. Take rules whose pattern contains `/`.
2. For each non-audio session in the 90 day window, build `domain + path` in lowercase.
3. If the value contains a page rule pattern, add the session seconds to a moved total for `(date, domain, page)`.
4. For each moved total, take it from the domain's daily row. Never move more than the row holds (sessions can pass midnight).
5. Add a new row with the domain set to the page string and zero audio seconds.
6. The new row then categorizes by the page rule.

Limits: works only where raw sessions exist (90 days). Audio seconds are not moved.

### 37.6 Productivity of a category

- Built-in: read from the user's mapping (`categoryProductivity`).
- Custom: the category's own `productivity`.
- Unknown id: neutral.

### 37.7 Validation of stored values

A stored category value is valid when it is a built-in name or the name of an
existing custom category. Invalid overrides and rules are dropped on read.

### 37.8 Acceptance criteria

| ID | Given | When | Then |
|---|---|---|---|
| AC-69 | `console.aws.amazon.com` | Categorized | Dev, not Shopping |
| AC-70 | `music.amazon.com` | Categorized | Media |
| AC-71 | `notx.com` | Categorized | Other, not Social |
| AC-72 | Override `github.com` to Media and rule `github` to Work | Categorized | Media (override wins) |
| AC-73 | Rules `youtube` to Media and `youtube.com/shorts` to Work | Visiting Shorts | Work (page rule first) |
| AC-74 | A rule to a deleted custom category | Settings load | The rule is dropped |

---

## 38. Metric and chart logic in detail

### 38.1 Focus

Per day, every domain row adds its seconds to productive, distracting, or
neutral through its category. Then:

`focusPct = round(productive / (productive + distracting) * 100)`

When productive plus distracting is zero, focus is 0 and the day is "not judged".

### 38.2 Streak

Start at today and walk back one day at a time, up to 400 days.

- A day with no judged time is skipped. It neither adds nor breaks the streak.
- A judged day at or above the target adds 1.
- A judged day below the target stops the walk.

### 38.3 Today summary

Today focus percent, productive seconds, distracting seconds, neutral seconds,
streak days, and the target.

### 38.4 Activity trend

| Mode | Points | Detail |
|---|---|---|
| Day | 10 | The last 10 days, one bar each |
| Week | 8 | 56 days in 7 day chunks, labeled by the first day of each chunk |
| Month | 1 to 3 | The last 60 days grouped by calendar month. The first month (if it starts mid month) and the current month are marked partial |

Seconds come from daily stats. Selecting a bar in day mode selects that day.

### 38.5 Focus trend

Same shape as the activity trend. Each point holds focus percent and the
judged seconds. A point with no judged time shows as empty.

### 38.6 Chart scale

Y axis steps come from a fixed list: 5, 10, 15, 30 minutes, 1, 2, 3, 4, 6, 8, 12 hours. The chart picks the smallest step set that fits the biggest bar. X labels thin out by mode (`xTickEvery`).

### 38.7 Comparison

- Periods: week is 7 days, month is 30 days.
- Current window: the last N days including today. Previous window: the N days before that.
- For each category: current seconds, previous seconds, delta seconds, delta percent.
- Delta percent is `round((current - previous) / previous * 100)`. It is "none" when previous is 0.
- Categories sort by current time, then previous time.
- Subtitle says today is still counting.
- With too little history the tile shows "Not enough history yet".

### 38.8 Heatmap

- A 7 by 24 grid of seconds (weekday by hour of day).
- Each session is split at every hour boundary and added to the right cell.
- Cells round to whole seconds. `max` is at least 1, to avoid divide by zero.
- Peak is the cell with the most time.
- Display order starts Monday and ends Sunday. A rolling order (ending on today's weekday) also exists in code.
- Source is raw sessions. It covers 90 days.

### 38.9 Insights

Built in this fixed order, each only when it applies:

1. Streak: when the streak is 2 days or more.
2. Week change: when the week delta percent exists and is not zero.
3. Category shift: the category with the biggest absolute delta percent, only when it is 15 percent or more and has a baseline.
4. Peak hour: from the heatmap, when there is data.
5. Busiest weekday: only when it differs from the weekday of the peak hour.
6. Focus today: "above goal" or "goal is" text, when today has a focus value.

### 38.10 Budgets

- Progress is active seconds divided by the budget in seconds.
- A category is "exceeded" when active seconds reach the budget.
- Exceeded check covers built-in categories and any custom category that has a budget.
- Active seconds equal the category seconds. Audio seconds are not added or taken away at this step.

### 38.11 Domain detail numbers

Last 14 days chart, activity by hour, total over 90 days, share of all time,
session count, average session, longest session, active days, audio time, and
top pages. Sessions are stitched with the 90 second rule (`coalesceSessions`)
before counting. A reload does not look like two visits.

### 38.12 Sub page breakdown

`topSubPages` groups a domain's sessions by page path and sums time. Query
strings are already gone. Two videos on one site share one path (known limit).

### 38.13 Work log

For one day: stitched visits per site, summed per site, sorted by time, with a
summary line "you spent {time} across {count} sites". Copy puts a plain list on
the clipboard. CSV and PNG use the same rows.

### 38.14 Report card

- Size 1000 px wide, about A4 portrait tall.
- Up to 18 site rows. More are cut.
- Drawn with a canvas in the page. Never uploaded.

### 38.15 Time helpers

- `dateKey` makes the local date key. `addDays` moves by days using local calendar days.
- `formatDuration` shows compact units such as `3h 12m`, `45s`.
- Day and month labels follow the chosen locale.

### 38.16 Acceptance criteria

| ID | Given | When | Then |
|---|---|---|---|
| AC-75 | 30 min Work, 30 min Media, 30 min Other | Focus is computed | 50 percent |
| AC-76 | Only neutral time today | Focus is computed | 0 percent, day not judged, streak not broken |
| AC-77 | Days: 60, 40, none, 70 percent, target 50 | Streak at today | The 70 day and the day before it (unjudged skip) count, the 40 day stops it |
| AC-78 | Previous window is 0 | Comparison is built | Percent shows as none, not infinity |
| AC-79 | A 90 minute session from 09:30 to 11:00 | Heatmap is built | 30 minutes land in hour 9 and 60 minutes in hour 10 |
| AC-80 | Category delta of 10 percent | Insights are built | No category line |
| AC-81 | Peak hour on Monday and busiest day Monday | Insights are built | Only the peak line shows |

---

## 39. Notification logic in detail

### 39.1 Shared rules

- Notifications use the `notifications` API. Where the API is missing (some Safari builds), the feature is skipped without error.
- Titles use "TabStyr". Text uses the chosen language.
- The global switch must be on.
- Clicking a notification opens the dashboard. Budget and session notifications open at `#focus`. Stale and others open at `#stale`.

### 39.2 Stale tabs

- When: the daily maintenance pass.
- Stale set: live tabs whose last active time is older than the threshold in days and that are not snoozed.
- Fire only if: no notification went out today, and at least one stale tab was not in the last notified list.
- State saved: last date and the tab ids that were listed.
- Text: "{count} tabs untouched for {days}+ days".

### 39.3 Budget

- When: every heartbeat. Returns early if notifications are off or no budget exists.
- Compute today's active seconds per category with the current rules.
- Fire only if: any category reached its budget and no budget notification went out today.
- State saved: last notified date.
- Text: "Daily budget reached: {category}" (the first exceeded category).
- It never blocks a site.

### 39.4 Session alert

State machine per focused domain:

| Input | Result |
|---|---|
| No focused domain | State cleared |
| Same domain, last heartbeat seen 3 minutes ago or less | Keep start, update seen |
| Different domain, or a gap over 3 minutes | New state, start now, not notified |

Notify when all are true: state exists, not yet notified, threshold above 0, the domain's category is distracting, and `now - start` is at or above the threshold.
After notify, the state is marked notified. It can't repeat during the same stay.

### 39.5 Storage full

- When: a write still fails after recovery.
- Once per day.
- Cleared when writes work again.
- The dashboard also shows an in-page banner: "Storage is full. New activity isn't being saved. Export a backup, then clear old data in Settings."

### 39.6 Badge

- Refresh at most every 10 minutes from the heartbeat, and at once after a settings change.
- Shows stale count, or the pause mark while paused.

---

## 40. Data portability logic in detail

### 40.1 Export JSON

- Contains schema version, export time, sessions, daily stats, monthly stats, tab metadata, settings.
- File name: `tabstyr-backup-YYYY-MM-DD.json`.
- Note in the UI: backups include open tab titles. Encrypt them if titles are sensitive.

### 40.2 Encrypted export

1. Derive a key with PBKDF2, SHA-256, 600,000 iterations, 16 byte random salt.
2. Encrypt with AES-256-GCM using a 12 byte random IV.
3. Store `enc`, `kdf`, iterations, salt, IV, ciphertext in a JSON envelope, all base64.
4. Passphrase needs 10 or more characters, typed twice. Mismatch shows "Passphrases do not match".

Reading:

- Salt, IV, and ciphertext have length limits (64, 32, and 96 MB in base64).
- Iterations outside 200,000 to 2,000,000 are refused.
- A failed GCM check shows "Wrong passphrase or corrupted file".

### 40.3 Scheduled backup

- Runs first in the daily pass, before pruning. A due backup still holds today's data.
- Skips if the `downloads` API is missing.
- Due when `now - lastExportAt` is at least the chosen days.
- Builds the same JSON as Export. Builds a `data:` URL (an MV3 worker has no `URL.createObjectURL`). Text is encoded as UTF-8 and base64 in chunks of 8,192 bytes. Accents and CJK survive, and a big file does not stall the worker.
- Downloads without a save dialog. Saves the last export time only on success.
- A failure is logged and does not stop maintenance.
- Scheduled backups are not encrypted.

### 40.4 Restore

1. Read the file. Refuse above 64 MB.
2. If the file is an encrypted envelope, ask for the passphrase, then decrypt.
3. Parse and validate (`parseBackup`). Wrong shape shows "That file isn't a valid TabStyr backup".
4. Show counts and the backup date.
5. User picks Merge or Replace.

Replace:

- Confirmation text lists daily records and sessions to restore, and says current data is deleted.
- `restoreAll` swaps everything in one go and restores settings through the sanitizer.
- Success text: "Restored {days} days, {sessions} sessions".

Merge (`mergeBackup`):

- Sessions: de-duplicate on `tabKey | start | end | domain | audio`. Local wins on a tie. Database ids are dropped.
- Daily stats: start from a roll-up of the merged sessions. Then for each `(date, domain)` in local and incoming, take the larger seconds and the larger audio seconds.
- Monthly stats: for each `(month, domain)` take the larger values.
- Settings (`mergeSettingsMaps`): rules are added when their pattern is new. Custom categories are added when their name is new (case-insensitive). Existing local entries stay.
- Success text: "Merged, {sessions} sessions combined".

Why max, not sum: importing the same backup twice must not double the totals.

### 40.5 Validation caps (restore and CSV)

See Appendix B and FR-275 to FR-281. Records that break a cap are skipped or the file is refused, with a clear message.

### 40.6 CSV import

- Input: a CSV with date, site, and time columns (a RescueTime export works).
- Output: daily rows marked as estimated.
- Caps: 500,000 rows, 90,000 seconds per domain per day.
- Bad dates are skipped.
- Messages: "Imported {count} entries (estimated)", "No usable rows found in that CSV", "Couldn't read that CSV, it needs date, site and time columns".

### 40.7 Wipe

- Dashboard sends `wipe-data`. The worker deletes all data and derived state, resets the engine, and refreshes the badge.
- Kept: settings, install date, review prompt dismissal.
- Confirmation title "Delete all data?". Button "Delete everything". Progress "Wiping…". Result "All data wiped".

### 40.8 Pruning (`pruneBefore`)

- Sessions older than 90 days and daily rows older than 90 days are removed.
- Before removal, the days are rolled into the monthly store.
- Monthly rows older than 60 months are removed.

### 40.9 Database recovery

- A `VersionError` (a newer database from a downgrade) opens the database at its current version instead of failing.
- A blocked upgrade closes the old connection. A terminated connection resets the handle.
- `backfillKeylessSessions` gives old sessions a `tabKey` in batches of 1,000 (migration to v2 keys).

---

## 41. Browsing Wrapped logic

Source: `lib/wrapped.ts`, `lib/wrapped-persona.ts`, `lib/wrapped-card.ts`, `landing/`.

### 41.1 Purpose

A shareable summary built from an exported backup. It runs fully in the browser
on tabstyr.com. The file is not uploaded.

### 41.2 Input

Daily stats, sessions, overrides, rules, the productivity map, custom categories.
Only web domains with active time above zero count.

### 41.3 Output fields

| Group | Fields |
|---|---|
| Window | start date, end date, days covered, span in days |
| Headline | total seconds, total audio seconds, daily average |
| Sites | top 5 sites, top site, distinct domains |
| Categories | list with seconds and percent, top category |
| Time of day | peak cell, chronotype |
| Days | busiest date and its seconds |
| Focus | focus percent, productive and distracting seconds, longest streak, target (50) |
| Visits | longest single visit, visit count |
| Identity | persona |

### 41.4 Persona

- The top category must own at least 35 percent of time to define the persona.
- Otherwise the persona is "explorer".

| Persona | Category | Emoji | Accent pair |
|---|---|---|---|
| builder | Dev | 🛠️ | `#10b981`, `#0f766e` |
| operator | Work | 🗂️ | `#6366f1`, `#4338ca` |
| socialite | Social | 💬 | `#ec4899`, `#be185d` |
| binger | Media | 🍿 | `#f59e0b`, `#b45309` |
| analyst | News | 📰 | `#06b6d4`, `#0e7490` |
| tycoon | Finance | 💹 | `#0d9488`, `#115e59` |
| collector | Shopping | 🛍️ | `#8b5cf6`, `#6d28d9` |
| wanderer | Other | 🧭 | `#64748b`, `#334155` |
| explorer | none dominant | 🌌 | `#7c3aed`, `#1d4ed8` |

AI maps to a persona through the persona map in code. Custom categories use the diffuse rule.

### 41.5 Chronotype

A time of day band must own at least 34 percent of hourly time.

| Chronotype | Emoji |
|---|---|
| earlyBird | 🌅 |
| daytimer | ☀️ |
| nightOwl | 🦉 |
| allHours | 🕛 |

### 41.6 Longest streak

The longest run of judged days at or above the target. Days with no judged time
are transparent: they neither break nor extend the run. A bounded loop protects
against a corrupt date pair.

### 41.7 Share card

- 1080 by 1920 px (story size).
- Option to hide site names.
- Drawn in the browser, saved as an image.

### 41.8 Entry points

- Settings has a hint and a button "Create your Wrapped" that opens tabstyr.com/wrapped.
- The landing page checks the file size against the same 64 MB limit.

---

## 42. Screen specifications

Each screen lists layout, content, states, and behavior.

### 42.1 Popup

Layout (top to bottom):

```
+----------------------------------------+
| (ring) TabStyr        [pause] [theme]  |
|----------------------------------------|
| TODAY                                  |
|  1h 24m   active today · vs weekly avg |
|  ^ 12%   ♪ +10m background audio       |
|----------------------------------------|
| [fav] github.com        ===========  42m |
| [fav] youtube.com       =======      28m |
| [fav] docs.google.com   ====         14m |
|----------------------------------------|
| 12 tabs                  [ 3 stale ]   |
|----------------------------------------|
| [ Dashboard ]                          |
+----------------------------------------+
```

States:

| State | What shows |
|---|---|
| Loading | "Loading…" |
| Populated | As above |
| Empty | "No activity tracked yet today." |
| Error | "Could not load stats, try reopening the popup." |
| Paused | Pause button shows the resume label. The icon badge shows ❚❚ |

Behavior:

- Each site row is a button that opens that domain (`openAria`: "Open {domain}, {time} today").
- The stale count is a button that opens the dashboard at `#stale`.
- Dashboard button opens the dashboard in a tab.
- The side panel version has the same content and refreshes every 30 seconds.

### 42.2 Dashboard header

- Left: ring logo and "TabStyr".
- Right: privacy badge, support button, theme toggle.
- The privacy badge opens the overlay (`#privacy` also opens it, then clears the hash).

### 42.3 Daily breakdown row

- Label "Daily breakdown".
- Right side: day navigator (previous, date button, next).
- The date button opens the date picker. Range starts at the first tracked day and ends today.

Date picker spec:

- Title shows month and year. Arrows move months.
- Weekday row uses the locale.
- A selected day uses the accent gradient with white text.
- Days outside the range are muted and not selectable.
- Keyboard: arrows move, Enter selects, Escape closes.

### 42.4 Today row layout (wide)

```
+--------------------+ +-----------+ +-----------+
| TODAY · ACTIVE     | | OPEN TABS | | STALE TABS|
| 27s   (sparkline)  | | 39        | | 0         |
|                    | | Manage -> | |           |
|                    | +-----------+ +-----------+
|                    | +-----------------------+
|                    | | TODAY BY CATEGORY     |
|                    | | [=====stacked bar===] |
|                    | | Other 22s  Dev 5s     |
+--------------------+ +-----------------------+
+---------------------------+ +----------------+
| TOP SITES TODAY           | | FOCUS TODAY    |
| [fav] site  ====== 16s    | | 100%  streak   |
+---------------------------+ +----------------+
+-------------------------------------------------+
| What did I work on?   [day nav] [Copy][CSV][PNG]|
+-------------------------------------------------+
> Trends and patterns          (collapsed group)
> Tabs, categories and settings (collapsed group)
```

Both groups are closed on a first visit. Their state is saved in local storage.

### 42.5 Hero tile

- Label "Today · active".
- Big number in gradient text.
- Sparkline under it. The line and area use the accent pair.
- Delta line "{pct}% vs daily average" with Up or Down.
- Audio line "♪ +{time} background audio" only when above zero.
- Empty: "Browse a little and your daily total shows up here."

### 42.6 Stat tiles

- Two tiles: open tabs, stale tabs.
- Each is a button. Label, big count, link text ("Manage" or "Review and close").
- Click opens the tab manager in that mode.

### 42.7 Category tile

- Title "Today by category" (or "By category · {date}" for another day).
- One stacked bar. Segments use category colors. A segment shows a budget marker when a budget exists.
- Legend: color dot, name, time. Over-budget categories are marked.
- Clicking a legend dot can open the category picker where the tile supports it.

### 42.8 Top sites tile

- Title "Top sites today" or "Top sites · {date}".
- Rows: favicon chip, domain, bar, time.
- Bars share one gradient: `#6d28d9` to `#1d4ed8`.
- Click opens the domain detail.
- Aria text: "View {domain} details, {time} active today".

### 42.9 Focus tile

- Title "Focus today" or "Focus · {date}".
- Big percent with a small percent sign.
- Streak chip "🔥 {count}-day streak" with a hover title "{count} days at {target}%+ focus".
- A two part bar for productive and distracting.
- Legend with times.
- Note with the formula and target.
- Empty: "No tracked activity yet today. Your focus split appears once you start browsing."

### 42.10 Work log

- Title "What did I work on?".
- Day navigation (previous day, next day).
- Summary "you spent {time} across {count} sites".
- Rows: favicon, domain, category dot, time. The dot opens the category picker. A row opens the domain detail.
- Buttons: Copy (changes to "Copied ✓"), CSV, PNG.
- Empty: "No activity tracked."

### 42.11 Trends group

Contents in order: insights tile, activity trend, focus trend, comparison, heatmap.

Activity trend:

- Title "Activity trend". Toggle Day, Week, Month.
- Bars use the accent gradient. Latest bar full opacity. No glow, no gray selected column.
- Week labels read "Week of {date}". Partial months read "partial".

Heatmap:

- Title "Activity heatmap". Right side shows "Peak · {label}".
- A 7 by 24 grid. A legend "Less" to "More".
- Aria label "Browsing activity by weekday and hour of day".

Comparison:

- Title "This week vs last week" or "This month vs last month".
- Toggle Week, Month. Sub line explains windows.
- Rows per category with delta words ("no change", "vs {time} before").
- Empty: "Not enough history yet. Check back after a few days."

### 42.12 Settings group

Contents in order: Focus categories tile, Open tabs by time table, Settings panel, Custom panel.

Focus categories tile:

- Title "Focus categories". Hint "Choose how each category counts toward your Focus %."
- A row per category (built-in and custom): color dot, name, productivity select, budget stepper (unit `m`, "off" when empty).
- Daily focus goal stepper (10 to 90).
- Budget hint: one gentle reminder a day, nothing is blocked.

Open tabs by time table:

- Title "Open tabs by time", sub "Active time per site, last 90 days".
- Columns: Site, Tracked, Last active. Tab count per site.
- Sortable. A row's category dot opens the picker. Empty: "No tracked tabs yet."

Settings panel (top to bottom):

1. Theme and language.
2. Stale after (days), Idle timeout (seconds) with hint.
3. Pause tracking with hint. Count background audio toggle.
4. Stale-tab reminders toggle with hint. Continuous-session alert minutes with hint.
5. Backup and restore: Export JSON, Encrypted…, Restore…, Merge hint, Import CSV, Scheduled backup select, backup note.
6. Browsing Wrapped hint and button.
7. Show intro again.
8. Wipe all data (danger button) and the uninstall note.

Custom panel: see section 18.4.

### 42.13 Domain detail modal

- Header: favicon, domain, category (dot opens picker), "Open ↗", close.
- Chart "Last 14 days".
- Hour chart "Activity by hour".
- Numbers: Total (90d), Share of all time, Sessions, Avg session, Longest session, Active days, Audio.
- Top pages list with category dots (set page rules).
- Closes with Escape or the close button.

### 42.14 Tab manager modal

See section 14. Header shows title and description (open: "Every tab currently open in your browser." stale: "Open for more than {days} days without focus."). Footer buttons: Close duplicates, Close all or Close all stale, Close.

### 42.15 Onboarding card

See section 22.8. Step labels "Step {n} of {total}". The card sits at the top of the dashboard until closed.

### 42.16 Review prompt

A small card: "Enjoying TabStyr? A quick review helps others find it." Buttons "Rate it", "No thanks". Shows after 6 days, once.

### 42.17 Privacy dialog

Title "Privacy". Badge text "0 bytes leave your device". Sections for what is stored, what is not collected, permissions, and the policy text. Closes with Escape.

### 42.18 Toasts

- A toast host with `role="status"` is always present.
- Toasts fade in and out. Dashboard toasts last 2.6 seconds, or 6 seconds when they offer Undo. Custom panel toasts last 2.4 seconds.

---

## 43. Interaction and state catalog

### 43.1 Controls

| Control | States | Notes |
|---|---|---|
| Primary button | default, hover (lift 1 px, brighter), active (press), focus ring, disabled (50 percent) | Gradient fill |
| Ghost button | default, hover (accent border and text), focus, disabled | |
| Danger button | default, hover (warn tint), focus, disabled | Used for wipe |
| Raw row delete (`✕`) | 55 percent opacity, hover or focus 100 percent with warn color | 26 px square |
| Toggle switch | off, on (gradient), focus, disabled | Exposes state to screen readers |
| Number stepper | minus, plus, value, min and max disable | Labels "Increase {label}", "Decrease {label}" |
| Select box | closed, open, option hover, selected | Keyboard: arrows, Enter, Escape |
| Color picker | closed, open | Quick colors, hue slider, hex input |
| Date picker | closed, open | See 42.3 |
| Chart bar | default, hover (brighten), focus ring, selected | No gray column |
| Chip (excluded site) | default, delete hover | Wraps |
| Category row | default | No lift |

### 43.2 Loading, empty, error

| Area | Loading | Empty | Error |
|---|---|---|---|
| Popup | Loading… | No activity tracked yet today. | Could not load stats, try reopening the popup. |
| Dashboard | Loading… | Per tile empty text | Could not load data, reload the page. With Retry |
| Storage | n/a | n/a | Banner: Storage is full |

### 43.3 Focus management

- Opening a modal moves focus into it.
- Closing returns focus to the control that opened it.
- Tab cycles inside the modal.

### 43.4 Keyboard map

| Key | Action |
|---|---|
| Tab, Shift+Tab | Move between controls |
| Enter, Space | Activate button, toggle, bar |
| Escape | Close modal, picker, or dropdown |
| Arrow keys | Move in select, date picker, and bars where supported |

### 43.5 Responsive rules

- Dashboard is a grid of tiles that shrinks to one column on narrow windows.
- The Custom panel stacks below 760 px.
- Popup has a fixed width.
- Long text cuts with an ellipsis in rows, and breaks inside narrow tiles for long words.

---

## 44. Design system in detail

### 44.1 Token groups

| Group | Tokens |
|---|---|
| Accent | `--accent-a`, `--accent-b`, `--accent`, `--accent-gradient`, `--accent-grad-strong`, `--accent-text-gradient`, `--accent-muted`, `--on-accent` |
| Surface | `--surface`, `--surface-glow`, `--card`, `--card-strong`, `--popover` |
| Line | `--border`, `--divider` |
| Text | `--text`, `--text-2`, `--text-3` |
| State | `--warn`, `--warn-bg`, `--warn-border`, `--positive`, `--negative`, `--negative-solid` |
| Chart | `--bar-track`, `--row-hover` |
| Elevation | `--shadow`, `--tile-shadow`, `--shadow-pop`, `--shadow-modal`, `--backdrop` |
| Shape | `--radius`, `--radius-sm`, `--radius-pill` |
| Space | `--sp-1` to `--sp-6`, `--space` |
| Type | `--text-xs` to `--text-2xl`, `--text-hero`, `--font-ui` |

### 44.2 Theme values (main ones)

| Token | Light | Dark |
|---|---|---|
| `--surface` | `#f4f5fa` | very dark navy gradient base |
| `--card` | `#ffffff` | translucent dark card |
| `--border` | `#e5e6ef` (panel override `#cdd0dd`) | translucent light line |
| `--text` | `#16161a` | near white |
| `--text-2` | `#44444c` | light gray |
| `--text-3` | `#6e6e78` | mid gray |
| `--accent` | `#6d5cf0` | `#8b8bfa` |
| `--warn` | `#c2410c` | orange |
| `--positive` | `#15803d` | green |
| `--negative` | `#dc2626` | lighter red |

Exact dark values live in `assets/theme.css`.

### 44.3 One gradient rule

- Fills (buttons, toggles, bars, progress, selected day, icon ring, logo ring, sparkline area): `linear-gradient(90deg, #6d28d9, #1d4ed8)`.
- Text only (big numbers): light pair `#a78bfa` to `#60a5fa` on dark, `#7c5cf0` to `#4f86f7` on light.
- Category and persona colors are data colors and stay as defined.
- A new component must use the tokens, not a fresh gradient.

### 44.4 Contrast

| Pair | Ratio | Rule |
|---|---|---|
| White on `#6d28d9` | about 7.1:1 | AA pass |
| White on `#1d4ed8` | about 6.7:1 | AA pass |
| Focus ring on surfaces | 3:1 or more | Light mode uses the darker accent |

### 44.5 Motion

| Motion | Duration | Notes |
|---|---|---|
| Button hover lift | 180 ms | 1 px |
| Button background change | 200 ms | |
| Bar rise on load | 550 ms, ease out | Once |
| Toast in and out | short fade | |
| Row hover | 120 ms | Background only |

All motion must stop or shrink when the user asks for reduced motion.

### 44.6 Layout grid

- Bento grid of tiles with a 16 px gutter (`--space`).
- Tile padding 16 px in the Custom panel and larger on data tiles.
- Tiles use `--radius` 14 px. Controls use 8 px. Pills 999 px.

### 44.7 Iconography

- Logo ring with clock hands. Tab and window icons are simple line shapes.
- Favicons come from the browser on Chromium. Elsewhere a letter chip on a color from the chip palette.
- Category dots are 6 to 8 px circles. Swatches are 16 px rounded squares.

### 44.8 Writing style in the UI

- Short sentences, plain words.
- No blame. Say what happened and what to do.
- Buttons are verbs: Add, Restore, Export, Close.
- Numbers use compact units (`3h 12m`).

### 44.9 Design acceptance checklist

1. Every filled accent control uses the one fill gradient.
2. No gray column or glow on chart bars.
3. No dashed empty boxes in the Custom panel.
4. No clipped borders at any width.
5. Controls in one row share one height.
6. Add rows in side by side columns line up.
7. Both themes checked for contrast.
8. Focus ring visible on every control.
9. No text clipped in the longest language (German).

---

## 45. Copy catalog

The locale file (`lib/i18n/locales/en.json`) holds all text. It has these groups:

| Group | Holds |
|---|---|
| `common` | Loading, errors, retry, storage full, today, empty words, stepper labels |
| `breakdown` | Daily breakdown title |
| `datePicker` | Picker labels |
| `privacy` | Privacy dialog and badge |
| `support` | Coffee button |
| `popup` | Popup labels |
| `hero` | Hero tile |
| `stat` | Open and stale tile labels |
| `tabs` | Tab manager |
| `categories`, `category` | Category names and picker text |
| `focus` | Focus tile and trend |
| `topSites` | Top sites |
| `trend` | Activity trend |
| `heatmap` | Heatmap |
| `comparison` | Comparison |
| `worklog` | Work log |
| `tabTable` | Open tabs by time |
| `domainDetail` | Domain detail |
| `settings` | Settings, Custom panel, backup, wipe (121 keys) |
| `onboarding` | Welcome card |
| `reviewPrompt` | Review card |
| `dashboard` | Group titles, stats aria label |
| `notification` | Notification text |
| `productivity` | Productive, distracting, neutral labels |
| `insights` | Insight lines |

Rules for copy:

- COPY-1. Never hard-code text in a component.
- COPY-2. A new key goes into all 11 locale files in the same change.
- COPY-3. Plural keys use the pipe form.
- COPY-4. Hints say what happens and what stays (for example "Time already recorded stays").
- COPY-5. Destructive actions name the effect ("This permanently removes every session, daily total, and tab record stored on this device").

Key confirmations (English):

| Action | Text |
|---|---|
| Settings saved | Settings saved |
| Settings failed | Could not save settings |
| Rule added | Rule added |
| Category added | Category added |
| Category removed | Category removed |
| Site excluded | Site excluded |
| Export | Exported JSON backup, Exported encrypted backup |
| Restore | Restored {days} days · {sessions} sessions |
| Merge | Merged, {sessions} sessions combined |
| CSV | Imported {count} entries (estimated) |
| Wipe | All data wiped |
| Intro | Intro will show on the dashboard |
| Tabs closed | Closed {count} tab or tabs, with Undo |

---

## 46. Storage keys, messages, and routes

### 46.1 `storage.local`

| Key | Holds |
|---|---|
| `settings` | The settings object |
| `installedAt` | Install timestamp |
| `reviewPromptDismissed` | Boolean |
| `notifyState` | Last stale notification date and tab ids |
| `budgetNotifyState` | Last budget notification date |
| `sessionAlertState` | Session alert state |
| `autoExportState` | Last scheduled export time |
| `keyMigrationV2` | Migration flag |
| `storageWarning`, `storageWarnDate` | Storage full flag and date |

### 46.2 `storage.session`

| Key | Holds |
|---|---|
| `engineState` | Engine snapshot |
| `badgeRefreshedAt` | Last badge refresh time |

### 46.3 Page `localStorage`

| Key | Holds |
|---|---|
| Group state key | Open or closed state of the two dashboard groups (both closed by default) |
| Theme cache | Last chosen theme, read before paint |

### 46.4 Runtime messages

| Message type | From | To | Effect |
|---|---|---|---|
| `settings-changed` | Any extension page | Worker and other pages | Reload settings, re-apply pause, idle interval, audio |
| `wipe-data` | Dashboard | Worker | Delete all data |

### 46.5 Dashboard routes (hash)

| Hash | Effect |
|---|---|
| `#privacy` | Open the privacy overlay, then clear the hash |
| `#stale` | Open the stale tab manager, then clear the hash |
| `#focus` | Scroll to the focus tile |

### 46.6 Notification ids

`tab-time-stale`, `tab-time-budget`, `tab-time-session`, `tab-time-storage-full`.

### 46.7 Alarms

| Name | Period |
|---|---|
| `heartbeat` | Every 1 minute |
| `daily` | Every 24 hours, first run about 1 minute after start |

---

## 47. Edge case catalog

| ID | Case | Expected result |
|---|---|---|
| E-1 | Two windows, two focused tabs | Only the focused tab of the focused window counts |
| E-2 | Window loses focus to another app | Session closes |
| E-3 | The user alt-tabs back within a second | A new session starts. Sessions under 250 ms are dropped |
| E-4 | Video in the focused tab, no input for 10 minutes | Session stays open (audible) |
| E-5 | Muted video in the focused tab | Not audible. Idle rules apply |
| E-6 | Music in a background tab, the user switches to it | Audio session closes, a focused session opens |
| E-7 | A tab navigates to an excluded site | Session ends, nothing new starts |
| E-8 | A site is excluded while it is focused | Tracking stops at once (settings message) |
| E-9 | The user un-pauses on the same tab | Counting starts at once |
| E-10 | System clock jumps back | A negative duration is dropped (under 250 ms rule) |
| E-11 | Time zone changes | Old rows keep their date keys (known limit) |
| E-12 | Session crosses midnight | Split across both days |
| E-13 | Prerender replaces a tab | Session moves to the new id |
| E-14 | The browser restarts with the same tabs | Tab metadata rematches by URL, then by domain |
| E-15 | Several tabs on one domain after restart | Per-tab attribution may swap. Totals stay right |
| E-16 | A page URL has a reset token | Token is redacted before storage |
| E-17 | A custom category is deleted | Its rules go. Overrides that point to it are dropped on read |
| E-18 | A custom category name equals a built-in in another case | Refused |
| E-19 | 21st custom category | Refused |
| E-20 | 101st rule | Refused by the sanitizer |
| E-21 | 201st excluded site | Refused by the sanitizer |
| E-22 | A settings value is NaN | Falls back to default |
| E-23 | Two dashboard tabs save settings at once | A lock serializes them, each re-reads before merge |
| E-24 | Backup from a newer schema | Handled by the version check. Unknown fields are ignored |
| E-25 | Same backup merged twice | Totals do not change (max merge) |
| E-26 | Wrong passphrase | Error, no data changes |
| E-27 | A backup above 64 MB | Refused |
| E-28 | CSV with no usable rows | Message, nothing imported |
| E-29 | The downloads API is missing | Scheduled backup is skipped |
| E-30 | Notifications API missing | Notifications are skipped |
| E-31 | Favicons are unavailable (Firefox, Safari) | Letter chips |
| E-32 | Storage quota exceeded | Warning, worker keeps running, data pruned only by the 90 day rule |
| E-33 | The worker is suspended for hours | Stall rule limits the gap to one minute |
| E-34 | A tab with no title | The domain is used as the title |
| E-35 | A very long title | Cut to 256 characters for tab metadata |
| E-36 | A day with only neutral time | Focus 0, not judged, streak untouched |
| E-37 | Previous period has no data | Percent shows as none |
| E-38 | The user picks a day with no data | Tiles show empty states |
| E-39 | Stale threshold changed | Stale count changes at once |
| E-40 | Language changed | All text and notification text switch |
| E-41 | Theme set to system and the OS theme changes | The app follows |
| E-42 | Undo after the window closed | Tab reopens in the current window |
| E-43 | Undo for an internal page | No Undo offered |
| E-44 | Duplicate tabs in different windows | Treated as the same page, newest kept |
| E-45 | Page rule on audio time | Audio seconds are not moved |

---

## 48. Traceability matrix

Maps goals to the requirement ranges that deliver them.

| Goal | Delivered by |
|---|---|
| G1 No setup | FR-7 to FR-12, FR-34, US-1, AC-1 |
| G2 Local only | PR-1 to PR-14, AC-48, AC-49 |
| G3 Honest metric | Section 9.1, 9.2, FR-21 to FR-23, AC-5 |
| G4 Insight | Section 13, 16, 38 |
| G5 Action | Section 14, 17, 39 |
| G6 Data control | Section 19, 40, FR-70 to FR-78 |
| G7 Language and theme | Section 21, 22 |
| G8 Accessibility | Section 23, 43 |
| G9 Reliability | Section 24, 34, 47 |
| G10 Small and fast | NFR-13 to NFR-19 |

| Feature | Code location | Test area |
|---|---|---|
| Tracking engine | `lib/tracker/engine.ts` | `tests/lib`, `e2e/tracking.spec.ts` |
| SPA tracking | `entrypoints/background.ts` | `e2e/spa-live.spec.ts` |
| Categories | `lib/categories.ts` | `tests/lib` |
| Settings | `lib/settings.ts` | `tests/lib`, `e2e/settings.spec.ts` |
| Backup, restore | `lib/export.ts`, `lib/restore.ts`, `lib/merge.ts` | `e2e/backup.spec.ts` |
| Data settings | `components/SettingsPanel.vue` | `e2e/settings-data.spec.ts` |
| Encryption | `lib/crypto.ts` | `tests/lib` |
| Insights, trend, heatmap | `lib/insights.ts`, `lib/trend.ts`, `lib/heatmap.ts` | `tests/lib` |
| Dashboard UI | `entrypoints/dashboard/App.vue` | `e2e/extension.spec.ts`, `e2e/visual.spec.ts` |
| Keyboard use | all UI | `e2e/keyboard.spec.ts` |
| Accessibility | all UI | `e2e/a11y.spec.ts` |
| i18n | `lib/i18n/` | `e2e/i18n.spec.ts` |
| Install and update | `entrypoints/background.ts` | `e2e/install.spec.ts`, `e2e/update.spec.ts` |
| Lifecycle | worker | `e2e/lifecycle.spec.ts` |

---

## Revision history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-06 | First full PRD from the 2.4.0 code |
| 1.1 | 2026-12-06 | Part II: detailed design, features, logic. Fixes to data model, classification order, trend ranges, budget and wipe rules |


---

# Part III. UX flows, scenarios, and test cases

Part III turns the rules of Parts I and II into things a person does and sees.
It has user journeys, step by step flows, state matrices, scenario catalogs, and
manual test cases. Each test case has an ID that a tester can cite.

Rules for this part:

- A flow describes the expected result. If the code differs, the code has a bug or the PRD is out of date.
- Items marked "Target" are wanted behavior that was not confirmed in code.
- Test case IDs use the prefix `TC-`.

Added sections:

49. User journeys
50. UX flows, step by step
51. Component state matrices
52. Scenario catalog by feature
53. Cross-browser scenarios
54. Language and locale scenarios
55. Theme and visual scenarios
56. Accessibility test cases
57. Performance and load scenarios
58. Failure and recovery scenarios
59. Security and privacy test cases
60. Manual test case library
61. UX principles and heuristics
62. Content and tone guide
63. Support and FAQ scenarios
64. Release checklist
65. Definition of done per area

---

## 49. User journeys

### J-1. First day

| Step | User does | Product does | User feels |
|---|---|---|---|
| 1 | Installs from the store | Opens the dashboard in a new tab, saves install date, starts tracking | It works at once |
| 2 | Reads the welcome card | Shows step 1 of 3: "You're all set" | Calm, informed |
| 3 | Clicks Next twice | Shows "Just browse normally", then "Check back tomorrow" with the category legend | Knows what to expect |
| 4 | Clicks "Got it" | Marks onboarding done, hides the card | Ready |
| 5 | Browses for an hour | Records sessions, updates badge | Nothing to do |
| 6 | Clicks the toolbar icon | Popup shows today's total and top sites | Sees proof it works |
| 7 | Opens the dashboard | Shows today, categories, focus, top sites | Understands the numbers |

Success: by step 6 the user sees a real number. Failure signal: an empty popup after an hour of browsing (see TC-2).

### J-2. Weekly check

| Step | User does | Product does |
|---|---|---|
| 1 | Opens the dashboard on Monday | Shows today first (empty or small) |
| 2 | Opens "Trends and patterns" | Expands the group, remembers it as open |
| 3 | Reads the insights tile | Shows streak, week change, peak hour |
| 4 | Switches the trend to Week | Shows 8 weekly bars |
| 5 | Reads "This week vs last week" | Shows delta per category |
| 6 | Opens the heatmap | Shows a 7 by 24 grid and the peak cell |
| 7 | Decides to cut Media time | Goes to Focus categories, sets a Media budget |

### J-3. Fixing a wrong category

| Step | User does | Product does |
|---|---|---|
| 1 | Sees a site in "Other" in Top sites | Shows the category dot beside it |
| 2 | Clicks the dot | Opens the quick category picker |
| 3 | Picks "Work" | Saves an override, closes the picker |
| 4 | Looks at the charts | Every chart and the focus percent update at once |
| 5 | Reloads | The change stays |

### J-4. Setting a focus goal and budget

| Step | User does | Product does |
|---|---|---|
| 1 | Opens "Tabs, categories and settings" | Expands the group |
| 2 | In Focus categories, sets Social to "distracting" | Saves, updates focus % |
| 3 | Sets a Social budget of 30 minutes | Saves, shows the budget marker on the category bar |
| 4 | Sets the daily focus goal to 60 | Saves, updates the streak |
| 5 | Browses social media for 30 minutes | Fires one notification "Daily budget reached: Social" |
| 6 | Clicks the notification | Opens the dashboard at the focus tile |

### J-5. Cleaning up tabs

| Step | User does | Product does |
|---|---|---|
| 1 | Sees "3 stale" in the popup | Shows the count as a button |
| 2 | Clicks it | Opens the dashboard, opens the stale tab manager |
| 3 | Reads the list | Shows favicon, domain, title, last active time |
| 4 | Clicks "Close all stale" | Closes them, shows a toast with Undo |
| 5 | Realizes one was needed | Clicks Undo within 6 seconds |
| 6 | Sees the tabs back | Reopened from saved URLs in their window |

### J-6. Moving to a new computer

| Step | User does | Product does |
|---|---|---|
| 1 | On the old computer: Settings, "Encrypted…" | Asks for a passphrase twice |
| 2 | Enters 10 or more characters | Downloads an encrypted backup |
| 3 | On the new computer: installs, opens Settings, "Restore…" | Asks for the file |
| 4 | Picks the file | Asks for the passphrase |
| 5 | Enters it | Shows counts, offers Merge or Replace |
| 6 | Picks Replace | Shows a confirmation, then restores |
| 7 | Reads the dashboard | History is there |

### J-7. Privacy check

| Step | User does | Product does |
|---|---|---|
| 1 | Clicks "0 bytes leave your device" | Opens the privacy overlay |
| 2 | Reads what is stored and not stored | Shows plain text |
| 3 | Adds a bank site to Excluded sites | Saves, stops tracking at once |
| 4 | Wants to remove old bank time | Reads that time stays and "Wipe all data" is the way |
| 5 | Decides to wipe | Confirms, data is deleted |

### J-8. Standup report

| Step | User does | Product does |
|---|---|---|
| 1 | Opens "What did I work on?" | Shows today's sites with time |
| 2 | Goes back one day | Shows yesterday |
| 3 | Clicks Copy | Copies a clean list, button says "Copied ✓" |
| 4 | Pastes it in chat | Gets a readable list |

### J-9. Year in review

| Step | User does | Product does |
|---|---|---|
| 1 | Exports a JSON backup | Downloads the file |
| 2 | Clicks "Create your Wrapped" | Opens tabstyr.com/wrapped |
| 3 | Drops the file | Reads it in the browser, builds the story |
| 4 | Turns on "hide site names" | Redraws the card |
| 5 | Saves the card image | Gets a 1080 by 1920 image |

### J-10. Stopping tracking for a while

| Step | User does | Product does |
|---|---|---|
| 1 | Clicks pause in the popup | Closes the open session, badge shows ❚❚ |
| 2 | Browses | Nothing is recorded |
| 3 | Clicks resume | Starts a session on the current tab at once |

### J-11. A developer on localhost

| Step | User does | Product does |
|---|---|---|
| 1 | Works on `localhost:3000` | Tracks it as a web page, category Dev |
| 2 | Works on `192.168.1.20:8080` | Tracks it, category Dev |
| 3 | Sees both in Top sites | Shows them with letter or generic icons |

### J-12. A student with limited attention

| Step | User does | Product does |
|---|---|---|
| 1 | Sets a session alert of 20 minutes | Saves |
| 2 | Watches videos for 20 minutes | Fires one notification for the site |
| 3 | Stays 10 more minutes | No second notification |
| 4 | Leaves and returns later | A new stay can alert again |

---

## 50. UX flows, step by step

### 50.1 Add a custom category

1. User opens the Custom panel.
2. Sees "No custom categories yet." and an add row: color picker, name field, Add.
3. Picks a color from quick colors, the hue slider, or a hex value.
4. Types a name up to 24 characters. Add turns on when the field has text.
5. Presses Enter or clicks Add.
6. If the name matches a built-in or another custom (any case), shows "A category with that name already exists."
7. If the save fails the check, shows "Could not add that category. Check the name and color."
8. On success: the row appears in the list, the field clears, a toast says "Category added".
9. The new category shows in every category picker and in Focus categories with "neutral" as its type.

### 50.2 Add a category rule

1. User types a pattern such as `yandex`.
2. Picks a category from the select (built-in and custom).
3. Clicks Add.
4. If the pattern exists: "That pattern already has a rule."
5. On success: the rule appears as `pattern → category`, toast "Rule added".
6. Charts update at once.
7. Failure toast: "Could not add rule".

### 50.3 Add a page rule

1. User opens a site's detail view.
2. Finds a page in "Top pages".
3. Clicks the dot beside it and picks a category.
4. The product saves a rule with a path pattern, for example `youtube.com/shorts`.
5. Time on that path moves to its own row and counts in the chosen category.
6. Note: only the last 90 days change, because only they have raw sessions.

### 50.4 Exclude a site

1. User types `reddit.com` or pastes `https://www.reddit.com/r/all`.
2. The product keeps only the host without `www.`.
3. Invalid input shows "Enter a site like reddit.com."
4. A duplicate shows "That site is already excluded."
5. On success: a chip appears, toast "Site excluded", the worker is told at once.
6. If the site is focused now, its session ends.
7. The hint says time already recorded stays and "Wipe all data" removes it.

### 50.5 Remove an excluded site

1. User clicks the `✕` on a chip (aria label "Stop excluding {domain}").
2. The chip disappears. The worker is told. Tracking resumes on the next focus.
3. Failure toast: "Could not remove that exclusion".

### 50.6 Change theme

1. User clicks the theme toggle.
2. The mode cycles through system, light, dark (the toggle shows the next mode in its label).
3. The page repaints at once. The choice is cached to avoid a flash on the next open.
4. The setting is saved.

### 50.7 Change language

1. User opens Settings and picks a language (or Auto).
2. All text changes at once, including dates.
3. Notification text uses the new language from then on.
4. The choice is saved.

### 50.8 Pause and resume

1. User clicks the pause button (popup) or the pause control (Settings).
2. The setting saves and a `settings-changed` message goes to the worker.
3. The worker closes the open session at once.
4. Badge shows ❚❚.
5. On resume, the worker refocuses the active tab and starts a session. If the same tab and page are already tracked, nothing changes.

### 50.9 Export a backup

1. Settings, "Export JSON".
2. A file `tabstyr-backup-YYYY-MM-DD.json` downloads.
3. Toast "Exported JSON backup". Failure: "Export failed".
4. Note under the buttons: backups include open tab titles.

### 50.10 Encrypted export

1. Settings, "Encrypted…". A small form opens.
2. Fields: Passphrase, Confirm passphrase. Hint says it can't be recovered.
3. Under 10 characters: "Use at least 10 characters."
4. Mismatch: "Passphrases do not match."
5. "Download encrypted" downloads the file. Toast "Exported encrypted backup". Failure: "Encryption failed".
6. "Cancel" closes the form and clears the fields.

### 50.11 Restore

1. Settings, "Restore…". File picker opens.
2. Too big: "That file is too large to be a TabStyr backup."
3. Unreadable: "Could not read that file."
4. Encrypted: asks "This backup is encrypted. Enter its passphrase to continue." Wrong passphrase: "Wrong passphrase or corrupted file."
5. Not a backup: "That file isn't a valid TabStyr backup."
6. Valid: shows the backup date and counts, with Merge and Replace.
7. Merge: runs at once, toast "Merged, {sessions} sessions combined".
8. Replace: opens "Replace all data?" with the counts and a red button "Replace data". Progress "Restoring…". Toast "Restored {days} days · {sessions} sessions". Failure "Restore failed".

### 50.12 Import a CSV

1. Settings, "Import CSV".
2. File needs date, site, and time columns.
3. Success: "Imported {count} entries (estimated)".
4. No usable rows: "No usable rows found in that CSV."
5. Bad format: "Couldn't read that CSV, it needs date, site and time columns."

### 50.13 Wipe all data

1. Settings, "Wipe all data" (danger style).
2. A confirmation opens: "Delete all data?" with the effect named.
3. "Delete everything" runs it. Progress "Wiping…". Toast "All data wiped".
4. Failure: "Wipe failed".
5. Settings, the install date, and the review prompt flag stay.

### 50.14 Scheduled backup

1. Settings, "Scheduled backup" select: Off, Weekly, Every 2 weeks, Monthly.
2. The choice saves.
3. In the daily pass, if due, a file downloads without a dialog.
4. The hint explains it has the same format as Export JSON.

### 50.15 Close a tab with Undo

1. In the tab manager, user clicks close on a row.
2. The tab closes. A toast says "Closed 1 tab" with "Undo".
3. The toast stays 6 seconds.
4. Undo reopens the tab from its URL in its window.

### 50.16 Close duplicates

1. The button "Close {count} duplicates" shows only when duplicates exist.
2. Click closes all but the most recently used copy of each page.
3. Toast with Undo.

### 50.17 Open a domain detail

1. User clicks a site in Top sites, the Work log, or the Open tabs table.
2. A modal opens with 14 day chart, hour chart, numbers, and top pages.
3. Focus moves into the modal.
4. Escape or the close button closes it and returns focus.

### 50.18 Pick a past day

1. User clicks the date button.
2. The picker opens at the current month.
3. User picks a day inside the 90 day range.
4. The category tile, top sites, focus tile, and work log show that day. Titles change to the "on {date}" form.
5. "Next" returns toward today.

### 50.19 Review prompt

1. On day 6 or later, if not dismissed, a card shows at the top of the dashboard.
2. "Rate it" opens the store page and marks it dismissed.
3. "No thanks" marks it dismissed.
4. It never shows with the onboarding card.

### 50.20 Show intro again

1. Settings, "Show intro again".
2. Toast "Intro will show on the dashboard".
3. The welcome card returns on the next dashboard load.

### 50.21 Notification click

1. Budget or session alert click opens `dashboard.html#focus`. The page scrolls the focus tile into view.
2. Stale tab click opens `dashboard.html#stale`. The stale manager opens if stale tabs exist.
3. The hash is removed from the address after it is handled.

---

## 51. Component state matrices

### 51.1 Day navigator

| State | Previous | Date button | Next |
|---|---|---|---|
| Today selected | Enabled if history exists | Shows date | Disabled |
| Past day | Enabled until the first day | Shows date | Enabled |
| First tracked day | Disabled | Shows date | Enabled |
| Picker open | Same | Pressed state | Same |

### 51.2 Date picker day cell

| State | Look | Selectable |
|---|---|---|
| Selected | Accent gradient, white bold text | Yes |
| Normal in range | Normal text | Yes |
| Hover | Row hover tint | Yes |
| Focus | Accent ring | Yes |
| Out of range | Muted | No |
| Future | Muted | No |
| Today (not selected) | Subtle mark | Yes |

### 51.3 Toggle switch

| State | Look | Aria |
|---|---|---|
| Off | Track gray, knob left | off |
| On | Track gradient, knob right | on |
| Focus | Accent ring | same |
| Disabled | 50 percent | disabled |

### 51.4 Number stepper

| State | Minus | Plus |
|---|---|---|
| Value above min and below max | Enabled | Enabled |
| At min | Disabled | Enabled |
| At max | Enabled | Disabled |
| Invalid typed value | Reverts to a clamped value | same |

Ranges: stale days 1 to 60, idle seconds 15 to 600, focus goal 10 to 90, budget 1 to 1,440, session alert 0 to 180.

### 51.5 Select box

| State | Look |
|---|---|
| Closed | Trigger shows the current label and a chevron |
| Open | Listbox below the trigger |
| Option hover | Row hover tint |
| Selected option | Check or accent text |
| Keyboard focus | Accent ring on the option |
| Disabled | 50 percent |

### 51.6 Color picker

| State | Content |
|---|---|
| Closed | Swatch, hex text, chevron |
| Open | Quick colors, hue slider, hex field, "Custom" label |
| Invalid hex typed | Not applied until valid |

### 51.7 Category picker (quick)

| State | Content |
|---|---|
| Open | A list of all categories with color dots, the current one marked |
| Choose | Saves override, closes |
| Escape | Closes with no change |

### 51.8 Chart bar

| State | Look |
|---|---|
| Normal | Gradient, 90 percent opacity |
| Latest period | Full opacity, no glow |
| Hover or focus | Brighter, tooltip |
| Selected (day mode) | No extra background. Marked by `aria-pressed` |
| Empty period | A 2 px track bar |
| Partial period (focus trend) | Hatched, 50 percent |

### 51.9 Tooltip

| Trigger | Content |
|---|---|
| Hover or focus a bar | Date label and time (activity), date and percent (focus) |
| Partial | Adds "partial" |
| Leave or blur | Hides |

### 51.10 Toast

| Kind | Duration | Action |
|---|---|---|
| Info or success | 2.6 s (dashboard), 2.4 s (Custom panel) | None |
| Undo | 6 s | Undo button |
| Error | Same as info | None |

### 51.11 Modal

| State | Behavior |
|---|---|
| Open | Backdrop shown, focus inside, page behind not interactive |
| Escape | Closes |
| Backdrop click | Closes (where the modal allows it) |
| Close | Returns focus to the opener |

### 51.12 Tab manager row

| State | Content |
|---|---|
| Normal | Favicon, domain, title, last active text, close |
| Never focused | Shows "never focused" |
| Hover | Row tint |
| Closing | Row removed with a toast |

### 51.13 Focus tile

| Data | Display |
|---|---|
| No tracked time | Empty message |
| Time but only neutral | 0 percent, bar empty, note shown |
| Both productive and distracting | Percent, two part bar, legend |
| Streak above 0 | Streak chip shows |

### 51.14 Hero tile

| Data | Display |
|---|---|
| No data | Empty message, no sparkline |
| Data, no average yet | Total only |
| Data and average | Total, sparkline, delta with Up or Down |
| Audio above 0 | Extra audio line |

### 51.15 Insights tile

| Data | Display |
|---|---|
| No lines | Tile hidden |
| 1 to 6 lines | List in the fixed order |

### 51.16 Onboarding card

| Step | Primary button | Back |
|---|---|---|
| 1 | Next | Hidden |
| 2 | Next | Shown |
| 3 | Got it | Shown |
| Any | Close icon always shown | |

### 51.17 Settings panel buttons

| Button | Enabled when | Result |
|---|---|---|
| Export JSON | Always | Download |
| Encrypted… | Always | Opens form |
| Download encrypted | Passphrase valid and matched | Download |
| Restore… | Always | File picker |
| Merge | A valid backup is loaded | Merge |
| Replace data | After the confirmation opens | Replace |
| Import CSV | Always | File picker |
| Delete everything | After the confirmation opens | Wipe |

### 51.18 Custom panel add buttons

| Button | Enabled when |
|---|---|
| Add category | Name has text after trim |
| Add rule | Pattern has text after trim |
| Add site | Input has text after trim |

---

## 52. Scenario catalog by feature

### 52.1 Tracking scenarios

| ID | Scenario | Expected |
|---|---|---|
| S-T1 | Read a long article with no input for 2 minutes | Still counted (idle timeout is 3 minutes) |
| S-T2 | Read for 5 minutes with no input | Time after 3 minutes is not counted |
| S-T3 | Switch between two tabs every 10 seconds | Time splits between the two sites |
| S-T4 | Open a site in a new window and focus it | Counts for that site |
| S-T5 | Two monitors, two windows, only one focused | Only the focused window counts |
| S-T6 | Minimize the browser | Session closes |
| S-T7 | Lock the computer | Sessions close |
| S-T8 | Watch a full-screen video without input | Counts (audible) |
| S-T9 | Pause a video and wait | Idle rules apply after the pause |
| S-T10 | Play music in tab A, work in tab B | B is active time, A is background audio |
| S-T11 | Audio setting off | No background audio is recorded |
| S-T12 | Single-page app navigation between two pages | Time splits by page |
| S-T13 | Hash-route navigation | Time splits by hash route |
| S-T14 | Download page or PDF viewer in a tab | Counts for the host |
| S-T15 | New tab page focused | Not counted |
| S-T16 | A `file://` page focused | Not counted |
| S-T17 | Extension page focused | Not counted |
| S-T18 | Incognito window focused | Not counted |
| S-T19 | The browser crashes and restarts | At most one minute lost |
| S-T20 | Update the extension while browsing | Tracking continues, data kept |

### 52.2 Category scenarios

| ID | Scenario | Expected |
|---|---|---|
| S-C1 | Change a site's category | All charts update, change persists |
| S-C2 | Add a rule that matches many domains | All matching domains move |
| S-C3 | Add a page rule | Only that path moves, within 90 days |
| S-C4 | Delete a custom category with rules | Rules removed |
| S-C5 | Rename a built-in | Not possible |
| S-C6 | Custom category with productive type | Counts toward focus |
| S-C7 | Two rules match one site | First in list order wins, page rules first |
| S-C8 | An override and a rule match one site | Override wins |
| S-C9 | A site with a dev local address | Dev |
| S-C10 | An unknown site | Other |

### 52.3 Focus and budget scenarios

| ID | Scenario | Expected |
|---|---|---|
| S-F1 | Only productive time | 100 percent |
| S-F2 | Only distracting time | 0 percent, day judged |
| S-F3 | Only neutral time | 0 percent, day not judged |
| S-F4 | Goal changed from 50 to 80 | Streak recalculates |
| S-F5 | Budget set to 1 minute | Notification fires after 1 minute in that category |
| S-F6 | Budget removed | Marker and notification stop |
| S-F7 | Two categories pass budget on one day | One notification only |
| S-F8 | Notifications off | No budget notification |
| S-F9 | Session alert set to 0 | Off |
| S-F10 | Session alert on a work site | No alert |

### 52.4 Tab manager scenarios

| ID | Scenario | Expected |
|---|---|---|
| S-M1 | No open tabs besides the dashboard | "No open tabs." |
| S-M2 | No stale tabs | "No stale tabs, nice and tidy." |
| S-M3 | Close one tab | Toast with Undo |
| S-M4 | Close all | Toast with Undo |
| S-M5 | Undo after 7 seconds | Toast is gone, no Undo (target: closed tabs may be reopened by the browser's own history) |
| S-M6 | Close an internal page | No Undo |
| S-M7 | Duplicates across windows | Newest copy kept |
| S-M8 | Jump to a tab in another window | Focuses that window and tab |
| S-M9 | Stale threshold raised | Stale list shrinks |

### 52.5 Data scenarios

| ID | Scenario | Expected |
|---|---|---|
| S-D1 | Export then wipe then replace | Data returns |
| S-D2 | Export then merge on the same device | Totals unchanged |
| S-D3 | Merge a backup from another device | Per day max for each site |
| S-D4 | Encrypted export, wrong passphrase on restore | Error, no change |
| S-D5 | Edited backup file | Fails GCM check or validation |
| S-D6 | Backup with a huge number | Rejected by caps |
| S-D7 | Scheduled backup weekly | File each 7 days |
| S-D8 | Downloads blocked by the browser | Failure logged, maintenance continues |
| S-D9 | CSV from another tracker | Daily estimates added |
| S-D10 | Same CSV twice | No change |
| S-D11 | Wipe | Data gone, settings kept |
| S-D12 | Data older than 90 days | Moves to monthly roll-up, raw removed |
| S-D13 | Data older than 60 months | Removed |

### 52.6 Notification scenarios

| ID | Scenario | Expected |
|---|---|---|
| S-N1 | Stale tabs on day one of detection | One notification |
| S-N2 | Same stale set the next day | No new notification |
| S-N3 | A new stale tab appears the next day | One notification |
| S-N4 | Notification click for stale | Opens stale manager |
| S-N5 | Storage full | One notification per day |
| S-N6 | Browser without notifications | Skipped without error |

---

## 53. Cross-browser scenarios

| ID | Scenario | Chrome | Firefox | Safari |
|---|---|---|---|---|
| X-1 | Tracking basic | Yes | Yes | Yes |
| X-2 | Favicons | Browser icons | Letter chips | Letter chips |
| X-3 | Side panel | Side panel | Sidebar | Reduced |
| X-4 | Notifications | Yes | Yes | May be missing, skipped |
| X-5 | Scheduled backup | Yes | Yes | Depends on downloads support |
| X-6 | Unlimited storage | Yes | No | No |
| X-7 | CSP | MV3 object | MV2 string | MV2 string |
| X-8 | Install opens dashboard | Yes | Yes | Yes |
| X-9 | Uninstall page | Yes | Yes | Depends |
| X-10 | Idle API | Yes | Yes | Reduced |
| X-11 | webNavigation SPA | Yes | Yes | Depends |
| X-12 | Min version | Current | 115 | 16.4 |

Rules:

- Every missing API must be guarded (`?.`) and degrade without an error.
- A feature that can't work on a platform must be hidden or explained, not broken.
- Store text must state Safari limits.

---

## 54. Language and locale scenarios

| ID | Scenario | Expected |
|---|---|---|
| L-1 | Auto language, browser in German | German |
| L-2 | Auto language, browser in an unsupported language | English |
| L-3 | Manual language override | Override wins |
| L-4 | Switch language with a modal open | Modal text updates |
| L-5 | Long German labels in narrow tiles | Break inside the tile, no overflow |
| L-6 | Japanese and Chinese dates | Locale format |
| L-7 | Russian plurals | Correct plural form (pipe syntax with locale rules) |
| L-8 | Notification text | Chosen language |
| L-9 | Custom category names | Shown as typed, not translated |
| L-10 | Category built-in names | Translated through `categories.*` |
| L-11 | Duration suffix | `m`, `h`, `d` in every language |
| L-12 | A missing key | Test fails before release |
| L-13 | Weekday order in the picker | Locale based start day (target) |
| L-14 | Store listing text | Translated through `_locales` |
| L-15 | Right-to-left | Not supported yet |

Checklist per language:

1. Popup has no clipped text.
2. Dashboard header fits.
3. Custom panel hints fit in two or three lines.
4. Buttons stay on one line or wrap cleanly.
5. Date picker weekday headers fit.
6. Notification text reads naturally.

---

## 55. Theme and visual scenarios

| ID | Scenario | Expected |
|---|---|---|
| V-1 | System dark, setting system | Dark |
| V-2 | System light, setting system | Light |
| V-3 | OS theme changes while open | App follows |
| V-4 | Setting dark in a light OS | Dark |
| V-5 | First paint in dark | No white flash (cached theme) |
| V-6 | Primary button in both themes | Same gradient, white text |
| V-7 | Top sites bars in both themes | Same gradient as the selected day |
| V-8 | Chart bars in both themes | Same gradient, no gray column, no glow |
| V-9 | Custom panel borders in light | Darker border token, no clipped edge |
| V-10 | Focus ring in light | Darker accent |
| V-11 | Tooltip in both themes | Popover token and pop shadow |
| V-12 | Report card in both themes | Matches the theme |
| V-13 | Icon on a light toolbar | Visible |
| V-14 | Icon on a dark toolbar | Visible |
| V-15 | High contrast OS mode | Text stays readable (target) |
| V-16 | Zoom 200 percent | No overlap, layout reflows |
| V-17 | Narrow window 360 px | One column, no horizontal scroll |
| V-18 | Wide window 2000 px | Content stays in a readable width |

Visual checks by screen:

| Screen | Checks |
|---|---|
| Popup | Spacing, alignment of rows, button sizes, no jump on load |
| Dashboard top | Header height, badge text, button alignment |
| Tiles | Equal padding, aligned titles, consistent label style (small caps, spaced) |
| Charts | Axis labels not overlapping, gridlines dashed, bars aligned to labels |
| Settings | Rows aligned, hints muted, danger button distinct |
| Custom panel | Two add rows aligned, chips wrap, one divider above Excluded sites |
| Modals | Centered, backdrop, close button reachable |
| Onboarding | Gradient top line, three progress segments, buttons right aligned |

---

## 56. Accessibility test cases

| ID | Test | Pass when |
|---|---|---|
| A-1 | Tab through the popup | Order is logical, every control focusable, ring visible |
| A-2 | Tab through the dashboard | Same |
| A-3 | Open each modal with the keyboard | Focus moves in, Escape closes, focus returns |
| A-4 | Operate the date picker with the keyboard | Select any valid day |
| A-5 | Operate select boxes with the keyboard | Open, move, choose, close |
| A-6 | Operate toggles with Space | State changes and is announced |
| A-7 | Screen reader on a chart | Bars have labels with date and time |
| A-8 | Screen reader on toasts | Messages are announced once |
| A-9 | Screen reader on errors | Announced as alerts |
| A-10 | Contrast check, light | Text and controls pass AA |
| A-11 | Contrast check, dark | Text and controls pass AA |
| A-12 | Color blind simulation | Productive and distracting are also named in text |
| A-13 | Reduced motion on | No bar rise animation, no lifts |
| A-14 | Zoom 200 percent | No loss of content |
| A-15 | Icon only buttons | Each has an aria label |
| A-16 | Language attribute | Page language matches the chosen language (target) |
| A-17 | Heading order | One main heading, logical sub headings |
| A-18 | Landmarks | Main area and regions labeled where used |
| A-19 | Category colors | Never the only cue in the legend |
| A-20 | Automated run | `e2e/a11y.spec.ts` passes |

---

## 57. Performance and load scenarios

| ID | Scenario | Expected |
|---|---|---|
| P-1 | 90 days of heavy use (about 1,000,000 sessions at the restore cap) | Dashboard loads without freezing |
| P-2 | 500 open tabs | Tab manager opens, list scrolls, no long freeze |
| P-3 | One domain with a huge session count | Detail opens after a short pass |
| P-4 | 20 custom categories and 100 rules | Charts render, categorizer cache keeps it fast |
| P-5 | 5,000 overrides | No visible delay |
| P-6 | A 60 MB backup | Restore runs with a progress state, no crash |
| P-7 | A 500,000 row CSV | Import completes, no crash |
| P-8 | Worker wakes after sleep | Restores engine state quickly |
| P-9 | Rapid tab switching | Queue keeps order, no lost events |
| P-10 | Popup opened 50 times | No leak, same load time |
| P-11 | Side panel open all day | Refresh every 30 seconds, no growth in memory (target) |
| P-12 | Scheduled backup of a large history | Chunked encoding, worker not stalled |

Budgets (target):

| Item | Budget |
|---|---|
| Popup to first data | Under 1 second |
| Dashboard to first paint | Under 1 second on a typical machine |
| Event handler | Under a few milliseconds of own work, plus the write |
| Extension size | Under 1 MB (940 kB at 2.4.0) |

---

## 58. Failure and recovery scenarios

| ID | Failure | Detection | Recovery | User sees |
|---|---|---|---|---|
| F-1 | Quota exceeded on write | Quota error | Reset connection, retry, then warn | Storage full notification and banner |
| F-2 | Database blocked by an upgrade | `blocking` callback | Close old connection | Nothing |
| F-3 | Database connection terminated | `terminated` callback | Reset handle, reopen on next use | Nothing |
| F-4 | Database is a newer version | `VersionError` | Open at the current version | Nothing |
| F-5 | Corrupt settings | Sanitizer | Fall back to defaults per field | Nothing, or defaults |
| F-6 | Corrupt engine state | Type guard | Start with empty state | At most a minute lost |
| F-7 | Corrupt backup | Validation | Refuse, no change | "That file isn't a valid TabStyr backup." |
| F-8 | Tampered encrypted backup | GCM check | Refuse | "Wrong passphrase or corrupted file." |
| F-9 | Save settings fails | Exception | Toast, keep old value | "Could not save settings" |
| F-10 | Worker killed mid session | Next wake | Restore from session storage | Nothing |
| F-11 | Downloads API missing | Feature check | Skip | Nothing |
| F-12 | Notifications API missing | Feature check | Skip | Nothing |
| F-13 | Favicon API missing | Platform | Letter chip | Chips |
| F-14 | Popup load error | Exception | Show error message | "Could not load stats, try reopening the popup." |
| F-15 | Dashboard load error | Exception | Show error and Retry | "Could not load data, reload the page." |
| F-16 | Clipboard denied | Exception | Keep button state, no crash | Copy fails quietly (target: a message) |
| F-17 | Wipe fails | Exception | Keep data | "Wipe failed" |
| F-18 | Restore fails halfway | Transaction | All or nothing | "Restore failed" |
| F-19 | Tab reopen fails on Undo | Exception | Skip that tab | Others reopen |
| F-20 | Time goes backwards | Negative duration | Drop session | Nothing |

---

## 59. Security and privacy test cases

| ID | Test | Pass when |
|---|---|---|
| SEC-1 | Read the manifest | No host permissions, no content scripts |
| SEC-2 | Read the CSP | Matches PR-11 |
| SEC-3 | Search the code for `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` | None in extension code |
| SEC-4 | Watch the network while using every feature | No requests |
| SEC-5 | Send `wipe-data` from a web page | Ignored (sender id check) |
| SEC-6 | Send `wipe-data` from another extension | Ignored |
| SEC-7 | Import a backup with script text in a title | Rendered as text, not run |
| SEC-8 | Import a backup with a huge KDF iteration count | Refused |
| SEC-9 | Import a backup with a tiny KDF iteration count | Refused |
| SEC-10 | Import a backup with a session over 24 hours | Rejected |
| SEC-11 | Visit a reset password link | Token is redacted in storage |
| SEC-12 | Visit a page with a UUID in the path | UUID redacted |
| SEC-13 | Check the stored query strings | None stored |
| SEC-14 | Check incognito | Nothing stored |
| SEC-15 | Excluded site | Nothing stored after exclusion |
| SEC-16 | Category name with HTML | Shown as text |
| SEC-17 | Color value with CSS text | Rejected by the hex check |
| SEC-18 | Encrypted backup content | No readable site names in the file |
| SEC-19 | Passphrase storage | Never stored or logged |
| SEC-20 | Uninstall | Browser deletes extension data. Feedback page is optional |

---

## 60. Manual test case library

Format: ID, steps, expected result.

### 60.1 Install and onboarding

| ID | Steps | Expected |
|---|---|---|
| TC-1 | Install in a clean profile | Dashboard opens, welcome card shows step 1 |
| TC-2 | Browse 2 minutes, open the popup | Total above 0 and top sites listed |
| TC-3 | Click Next twice, then Got it | Card closes and does not return after reload |
| TC-4 | Click the close icon on step 2 | Card closes, counted as onboarded |
| TC-5 | Settings, "Show intro again", reload | Card returns |
| TC-6 | Update the extension version | No new tab opens, data kept |

### 60.2 Tracking

| ID | Steps | Expected |
|---|---|---|
| TC-7 | Focus a site for 90 seconds | About 90 seconds recorded |
| TC-8 | Stop input for 4 minutes | Time stops near the idle timeout |
| TC-9 | Play a video unattended 10 minutes | 10 minutes recorded |
| TC-10 | Play audio in a background tab for 5 minutes | 5 minutes of background audio, active time unchanged |
| TC-11 | Pause, browse 1 minute, resume | The minute is not recorded |
| TC-12 | Exclude a site, visit it | Nothing recorded |
| TC-13 | Visit `chrome://extensions` | Nothing recorded |
| TC-14 | Visit `localhost` | Recorded as Dev |
| TC-15 | Use an incognito window | Nothing recorded |
| TC-16 | Restart the browser | Tab totals stay with the right sites |
| TC-17 | SPA site with two routes | Two pages in the domain detail |

### 60.3 Popup and side panel

| ID | Steps | Expected |
|---|---|---|
| TC-18 | Open the popup with no data | Empty message |
| TC-19 | Click a top site | Opens that domain |
| TC-20 | Click the stale count | Dashboard opens with the stale manager |
| TC-21 | Click pause | Badge shows ❚❚, button says resume |
| TC-22 | Toggle theme in the popup | Theme changes at once |
| TC-23 | Open the side panel and wait 30 seconds | Numbers refresh |

### 60.4 Dashboard

| ID | Steps | Expected |
|---|---|---|
| TC-24 | Open the dashboard | Today first, both groups closed |
| TC-25 | Open a group, reload | Group stays open |
| TC-26 | Pick a past day from the picker | Day tiles follow, titles show the date |
| TC-27 | Click a bar in the day trend | That day is selected, no gray column |
| TC-28 | Hover the latest bar | Brighter, no glow, tooltip shows |
| TC-29 | Switch the trend to Week and Month | Bars match section 38.4 |
| TC-30 | Open the heatmap, hover a cell | Tooltip with time |
| TC-31 | Open the comparison, switch to Month | 30 day windows |
| TC-32 | Click the Open tabs tile | Tab manager opens |
| TC-33 | Click a Top sites row | Domain detail opens |
| TC-34 | Press Escape in the detail | Closes, focus returns |
| TC-35 | Click the privacy badge | Overlay opens |

### 60.5 Categories and settings

| ID | Steps | Expected |
|---|---|---|
| TC-36 | Change a site's category from its dot | All charts follow |
| TC-37 | Add a rule `yandex` to Work | Matching sites move to Work |
| TC-38 | Add a duplicate rule | Error message |
| TC-39 | Add a custom category "Learning" | Appears in pickers |
| TC-40 | Add "work" as a custom category | Error "already exists" |
| TC-41 | Add 20 categories, then a 21st | 21st refused |
| TC-42 | Delete a custom category that has rules | Rules removed |
| TC-43 | Set a Social budget of 1 minute and browse Social | One notification |
| TC-44 | Set the focus goal to 80 | Streak and insight text change |
| TC-45 | Set session alert 1 minute on a Media site | One notification after a minute |
| TC-46 | Add `https://www.reddit.com/r/all` to Excluded | Chip shows `reddit.com` |
| TC-47 | Add `notadomain` to Excluded | Error "Enter a site like reddit.com." |
| TC-48 | Resize below 760 px | Custom panel stacks, no clipped borders |
| TC-49 | Compare the two add rows at wide width | Same vertical position |

### 60.6 Tab manager

| ID | Steps | Expected |
|---|---|---|
| TC-50 | Open 3 identical tabs, "Close duplicates" | 2 close, newest stays, Undo works |
| TC-51 | Close one tab, click Undo | Tab returns |
| TC-52 | Close a `chrome://` tab | No Undo |
| TC-53 | Click a row | Jumps to that tab |
| TC-54 | Raise the stale threshold | List shrinks |

### 60.7 Data

| ID | Steps | Expected |
|---|---|---|
| TC-55 | Export JSON | File `tabstyr-backup-YYYY-MM-DD.json` |
| TC-56 | Encrypt with a 9 character passphrase | "Use at least 10 characters." |
| TC-57 | Encrypt with mismatched passphrases | "Passphrases do not match." |
| TC-58 | Restore with a wrong passphrase | "Wrong passphrase or corrupted file." |
| TC-59 | Merge the same backup twice | Totals unchanged |
| TC-60 | Replace with a backup | Confirmation shows counts, then data matches the backup |
| TC-61 | Restore a 70 MB file | Size error |
| TC-62 | Import a CSV with bad dates | Good rows import, bad rows skipped |
| TC-63 | Schedule weekly, move the clock 7 days | File downloads |
| TC-64 | Wipe | Data gone, settings kept |

### 60.8 Wrapped and reports

| ID | Steps | Expected |
|---|---|---|
| TC-65 | Work log, Copy | Clipboard has a clean list |
| TC-66 | Work log, CSV | CSV file for the day |
| TC-67 | Work log, PNG | Report card image, up to 18 rows |
| TC-68 | Open Wrapped, drop a backup | Story builds, no upload in the network panel |
| TC-69 | Hide site names | Card shows no names |

### 60.9 Languages and themes

| ID | Steps | Expected |
|---|---|---|
| TC-70 | Switch to each of the 11 languages | No raw keys, no clipped text |
| TC-71 | Trigger a budget notification in Japanese | Japanese text |
| TC-72 | Switch themes in every surface | Consistent colors, one gradient |
| TC-73 | Reload in dark | No white flash |

---

## 61. UX principles and heuristics

1. **Zero setup.** The product works the moment it is installed.
2. **Show proof early.** The first popup open already shows a real number.
3. **One honest number.** Active time is the headline. Audio is shown apart.
4. **Calm, not guilt.** No red alarms for time spent. Budgets and alerts are gentle and rare (once a day, once per stay).
5. **Reversible by default.** Closing tabs has Undo. Rules and categories can be removed. Wipe and replace have explicit confirmations.
6. **Say what stays.** Pause, exclude, and wipe copy always says what happens to recorded time.
7. **Local first.** Nothing leaves the device. The badge keeps saying so.
8. **One look.** One fill gradient, one set of tokens, one control height per row.
9. **Fewer boxes.** Use space and one divider before another border or card.
10. **Keyboard first.** Every action works without a mouse.
11. **Progressive disclosure.** Today first. Trends and settings sit in groups that start closed.
12. **Plain language.** Short sentences. Verbs on buttons. No jargon.
13. **Consistent classification.** A category change shows up everywhere at once.
14. **Fail soft.** Missing APIs and bad files never crash the product. They show a message or skip.

Heuristic review checklist (for each new screen):

| Heuristic | Question |
|---|---|
| Visibility of state | Can the user see loading, empty, error, and success? |
| Match with the real world | Are words plain and familiar? |
| Control and freedom | Is there an undo, cancel, or close? |
| Consistency | Same control, same look, same place? |
| Error prevention | Are destructive actions confirmed and named? |
| Recognition over recall | Are options visible, not hidden? |
| Flexibility | Do keyboard and mouse both work? |
| Minimal design | Is every element needed? |
| Error recovery | Does the message say what to do next? |
| Help | Is the hint next to the control? |

---

## 62. Content and tone guide

### 62.1 Voice

Plain, calm, direct, honest. First person plural is avoided in the UI. The UI
speaks in short statements.

### 62.2 Patterns

| Situation | Pattern | Example |
|---|---|---|
| Empty | Say what is missing and when it appears | "Browse a little and your daily total shows up here." |
| Error | Say what failed and what to try | "Could not load data, reload the page." |
| Success | Short confirmation | "Rule added" |
| Destructive | Name the effect | "This permanently removes every session, daily total, and tab record stored on this device." |
| Hint | Say what changes and what stays | "Stops all tracking until you turn it back on. Recorded time stays." |
| Button | Verb | "Add", "Restore…", "Delete everything" |

### 62.3 Words to use and avoid

| Use | Avoid |
|---|---|
| Site | Website, domain (in UI text) |
| Tab | Page (when meaning a browser tab) |
| Active time | Screen time |
| Pause | Disable |
| Wipe all data | Reset |
| Backup | Dump |
| Stale tab | Dead tab |

### 62.4 Numbers

- Durations use `s`, `m`, `h`, `d` in compact form.
- Percent shows without a space before `%` in English.
- Dates follow the locale.

### 62.5 Notification copy rules

- Under about 60 characters.
- Title is "TabStyr".
- One idea per notification.
- No exclamation marks, no emoji.

---

## 63. Support and FAQ scenarios

| ID | Question | Answer source |
|---|---|---|
| FAQ-1 | Why is my total lower than I expect? | Idle timeout, 30 minute cap, excluded sites, internal pages not counted |
| FAQ-2 | Why is it higher than I expect? | Check the audio setting. Background audio shows apart and never adds to active time |
| FAQ-3 | Does it send my data anywhere? | No. No network requests. Uninstall feedback page is optional |
| FAQ-4 | Can it see my passwords or page content? | No. No host permissions, no content scripts |
| FAQ-5 | Why did a site land in the wrong category? | Change it from its dot, or add a rule |
| FAQ-6 | How do I stop tracking one site? | Add it to Excluded sites. Recorded time stays until wipe |
| FAQ-7 | How do I delete one site's history? | Not possible. Use Wipe all data or wait for the 90 day window |
| FAQ-8 | Does it track incognito? | No |
| FAQ-9 | How do I move to a new computer? | Export a backup, restore it with Replace or Merge |
| FAQ-10 | Can I sync two devices? | Use Merge on each. No automatic sync |
| FAQ-11 | What happens when I uninstall? | The browser deletes the extension data. Export first |
| FAQ-12 | Why are favicons letters in Firefox? | Firefox has no favicon API for extensions |
| FAQ-13 | Why does Safari have fewer features? | Safari API gaps. See browser support |
| FAQ-14 | What is Focus %? | Productive divided by productive plus distracting. Defaults: Work, Dev, AI productive. Social, Media distracting |
| FAQ-15 | How long is history kept? | 90 days of detail, 60 months of monthly totals |
| FAQ-16 | Why did a notification not show? | Notifications may be off in TabStyr or the OS |
| FAQ-17 | Why is the badge a number? | Stale tab count |
| FAQ-18 | Why is the badge ❚❚? | Tracking is paused |
| FAQ-19 | Is it free? | Yes. Tips are optional |
| FAQ-20 | Where is the source? | GitHub, MIT license |

---

## 64. Release checklist

Before every release:

1. Version in `package.json` is correct and the README badge synced.
2. `CHANGELOG.md` has an entry for user visible changes.
3. `npm run typecheck` passes.
4. `npm test` passes.
5. `npm run build` and `npm run e2e` pass.
6. `npm run build:firefox` and `npm run build:safari` succeed.
7. Manifest check: permissions unchanged, or the change is justified in the README table and store text.
8. CSP unchanged.
9. All locale files have the same keys.
10. Visual snapshots reviewed and updated on purpose.
11. Icons regenerated if the mark changed (`node scripts/make-icons.mjs`).
12. Store screenshots and promo images regenerated if the UI changed.
13. Privacy policy matches the code.
14. Manual run of TC-1 to TC-73 on at least Chrome. Firefox smoke run.
15. Zips built (`npm run zip`, `npm run zip:firefox`). Firefox source zip excludes the listed folders.
16. Store text updated and translated.
17. Tag and publish.

---

## 65. Definition of done per area

| Area | Done when |
|---|---|
| Tracking change | Unit tests for the engine pass. The tracking e2e passes. Edge cases in section 47 reviewed |
| Category change | Same result on every screen. Rule order unchanged unless intended. Tests pass |
| New setting | Default, range, sanitizer, UI control, hint text, 11 locales, restore path, and backup path all done |
| New tile | Loading, empty, error, populated states. Tokens only. Both themes. Keyboard. Aria labels. 11 locales |
| New notification | Global switch respected. Throttled. Click target defined. 11 locales. Skipped safely when unsupported |
| New data field | Schema version, upgrade path, backup, restore caps, merge rule, wipe |
| New permission | Reason in README table and store text. Review of user impact |
| Copy change | All 11 locales. Tone guide followed |
| Visual change | Both themes. Narrow and wide. Contrast. One gradient rule. Snapshots updated |
| Accessibility | Keyboard path, focus ring, labels, contrast, reduced motion |

---

## Revision history (continued)

| Version | Date | Change |
|---|---|---|
| 1.2 | 2026-12-06 | Part III: journeys, flows, state matrices, scenarios, test cases, UX principles, tone guide, FAQ, release checklist |
