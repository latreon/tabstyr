# TabStyr — Store Listing Copy

Copy/paste into the Chrome Web Store, Edge Add-ons, and Firefox AMO listings.
Adjust lengths per store limits where noted.

## Name

TabStyr — Local Browsing Time Tracker

## Short description (≤132 chars, Chrome)

See how you really use your browser — active time per site, trends, heatmaps,
and focus. 100% private, all data stays local.

## Summary (Firefox AMO, ≤250 chars)

TabStyr tracks your active time per tab and site and turns it into trends, an
hourly heatmap, category and focus breakdowns, and gentle stale-tab nudges.
Your browsing data stays on your device — no accounts, no ads, nothing sold.

## Detailed description

TabStyr shows how you actually spend time in your browser — and keeps every
byte of it on your own machine.

WHAT YOU GET
• Today at a glance — active time, vs your weekly average, with a sparkline.
• Any day, not just today — pick one of the last 90 days and see its categories,
  top sites, and focus.
• Trends — day, week, and month views.
• Activity heatmap — see which hours of which days you browse most.
• Time by category — Work, Dev, Finance, Social, Media, News, Shopping. Hundreds
  of sites recognized worldwide; re-classify any site.
• Focus — your own split of productive vs distracting time. You choose which
  categories count and set the target; a streak shows for today.
• Top sites & per-tab table — with a detail view for any site.
• "What did I work on?" — follows the day you picked and lets you copy a tidy list of sites, perfect for
  standups and invoices, or export it as CSV or a PNG report card.
• Pause tracking with one click, and keep chosen sites off the record entirely.
• Daily budgets — set a limit per category. An optional alert can also appear on the page you are viewing, with a link to the dashboard (off by default; needs all-sites access, nothing is read from pages).
• Stale-tab nudges — a badge count and an optional once-a-day reminder for tabs
  you've forgotten.
• Tab manager — click the Open-tabs or Stale-tabs tile for a tidy, alphabetical
  list: jump to any tab, close one or close them all, with one-tap Undo.
• Week-over-week & month-over-month comparison, with per-category deltas.
• Export — your full history as JSON, plus passphrase-encrypted backups you can restore on any device.

PRIVACY FIRST — YOUR BROWSING DATA NEVER LEAVES YOUR DEVICE
• 100% local. Stored in your browser (IndexedDB). Detailed history is kept for
  90 days; monthly per-site totals for up to 60 months.
• No accounts, no ads, nothing sold. By default the extension makes no network
  requests. Optional anonymous usage stats are off until you turn them on in the
  welcome tour or Settings. They send only counts of button use, load times and basic
  errors, never sites, URLs or titles, and you can see exactly what is sent. Links (the optional "Buy me a coffee" button, the website, the
  review page, sites from your history) open in a new tab only when you click them.
• Doesn't read page content — only the tab info the browser already provides.
• Your data is portable without a cloud: passphrase-encrypted backup (AES-256-GCM),
  restore on any device, or wipe everything in one click.
• Unlike cloud trackers, nothing is ever uploaded — there's no backend to upload to.

HONEST METRICS
The headline number is your active foreground time. Background audio is counted
and shown separately, so your totals never exceed real time at the computer.

Open source. Works on Chrome and other Chromium-based browsers.

> Chrome Web Store note: do NOT list competing browser brands (Edge, Brave, Opera,
> Vivaldi, Arc, Firefox, …) in the CWS description — it is rejected as "keyword
> spam" (irrelevant/excessive keywords). Keep the per-browser support matrix in
> README.md / docs/store/browser-support.md instead.

## Category

Productivity

## Keywords / tags

time tracking, screen time, productivity, browsing time, focus,
privacy, local, heatmap, website usage

## Single purpose (Chrome Web Store requirement)

TabStyr measures and displays the time you spend on browser tabs and websites,
entirely on your own device, to help you understand and manage your browsing.

## Permission justifications (Chrome Web Store review)

- tabs: Read the active tab's URL/title to attribute browsing time to the correct
  site. No page content is accessed.
- storage: Persist usage statistics and user settings locally.
- idle: Pause time tracking when the user is away so totals stay accurate.
- alarms: Run periodic checkpoints and a once-daily maintenance/notification task.
- notifications: Show optional reminders (stale tabs, daily category limits, long sessions) and a storage-full warning.
- webNavigation: Detect in-page (single-page-app) route changes on the active tab
  so browsing time is attributed to the page actually viewed. Only the focused
  tab's top-frame URL is read; no page content is accessed.
- downloads: Save the optional scheduled backup file to the downloads folder (off by default). Nothing is uploaded.
- favicon: Display website icons in lists (Chromium only).
- sidePanel: Show the popup view in the browser's side panel (Chromium only).
- scripting (Chromium) with optional all-sites access: Draw the optional daily budget alert on the page the user is viewing. Off by default. The user grants access in Settings and can revoke it. Nothing is read from pages.
- unlimitedStorage: Keep the user's locally stored history from being evicted by the browser when disk space runs low. All data stays on the device; nothing is uploaded.

## Screenshots & promo images

- Promo tiles: `docs/store/promo/*.png` (regenerate with `node scripts/make-promo.mjs`).
- UI screenshots: `docs/store/screenshots/*.png` — popup + dashboard, light + dark,
  refreshed from the current build (`npm run e2e`). These show seeded sample data,
  not empty states. Recapture if the UI changes again before submitting.

## Privacy policy URL

Use the live policy page on the marketing site:

  https://tabstyr.com/privacy

The same policy also ships inside the extension at `/privacy.html` (linked from the
popup and dashboard). Keep the wording on tabstyr.com/privacy, this file, and the
in-extension page in sync.
