# TabStyr — Store Listing Copy

Copy/paste into the Chrome Web Store, Edge Add-ons, and Firefox AMO listings.
Adjust lengths per store limits where noted.

## Name

TabStyr: Website Time Tracker

## Short description (≤132 chars, Chrome)

Track the time you spend on websites and tabs. Screen time per site, focus and daily limits. Private: it stays on your device.

## Summary (Firefox AMO, ≤250 chars)

Website time tracker: see how much screen time each site and tab takes, with
focus, daily limits, trends and an hourly heatmap. Private: your browsing
history stays on your device. No accounts, no ads, nothing sold.

## Detailed description

TabStyr is a website time tracker. It shows how much time you spend on each website and tab, and keeps your browsing history on your own device.

It measures the time you actively spend on each tab and site, then shows it in a calm dashboard: today first, then trends, an activity heatmap, categories and focus. No account and no setup.

WHAT YOU GET
• Today at a glance: active time, compared with your weekly average.
• Any day, not only today: pick one of the last 90 days and see its categories, top sites and focus.
• Trends: day, week and month views. Click a day in the chart to open it.
• Activity heatmap: see which hours of which days you browse most.
• Categories: Work, Dev, Finance, Social, Media, News and Shopping. Hundreds of sites are recognized. Move any site, add your own rules or create your own categories.
• Focus: your own split of productive and distracting time, with a daily target and a streak.
• Real site logos: each site shows its own icon, saved from your open tabs.
• Top sites and a per-tab table, with a detail view for any site.
• "What did I work on?": copy a tidy list of sites for standups, timesheets and invoices, or export it as CSV or an image.
• Daily budgets: set a time limit per category, with an optional alert on the page you are viewing.
• Stale-tab nudges: a badge count and an optional daily reminder for tabs you forgot.
• Tab manager: jump to any open tab, close one or close them all, with Undo.
• Week-over-week and month-over-month comparison, per category.
• Browsing Wrapped: turn a backup into a shareable story on tabstyr.com. The file is read in your browser and never uploaded.
• Pause tracking with one click, and keep chosen sites off the record.
• Export and backup: your full history as JSON, with optional passphrase encryption, and restore or merge it on any device.

PRIVACY
• Your browsing history is stored only in your browser (IndexedDB). Detailed history is kept for 90 days, and monthly totals per site for up to 60 months.
• No accounts, no ads, no telemetry, nothing sold.
• It never reads page content, only the tab details the browser already provides.
• Erase everything in one click.

HONEST METRICS
The main number is your active time in the front tab. Background audio is counted separately, which means your total never exceeds real time at the computer.

Open source. Works on Chrome and other Chromium browsers, in 12 languages.

Learn more: https://tabstyr.com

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
- Chrome Web Store screenshots (1280x800, max 5): `docs/store/slides/1-hero.png`, `3-popup.png`, `4-dashboard.png`, `6-heatmap.png`, `9-worklog.png` (regenerate with `node scripts/make-store-slides.mjs`).
- UI screenshots: `docs/store/screenshots/*.png` — popup + dashboard, light + dark,
  refreshed from the current build (`npm run e2e`). These show seeded sample data,
  not empty states. Recapture if the UI changes again before submitting.

## Privacy policy URL

Use the live policy page on the marketing site:

  https://tabstyr.com/privacy

The same policy also ships inside the extension at `/privacy.html` (opened with
`dashboard.html#privacy`). Keep the wording on tabstyr.com/privacy, this file, and the
in-extension page in sync.
