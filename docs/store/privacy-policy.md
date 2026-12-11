# TabStyr — Privacy Policy

_Last updated: 2026-12-11_

## Summary

**Your browsing data never leaves your device.** Everything TabStyr records about
the sites you visit stays in your browser. There are no accounts and no ads, and
nothing is sold or shared. By default the extension makes no network requests. If
you choose to turn on optional anonymous usage stats (off by default), it sends a
small set of counts about how the extension itself is used (see below). Other
outbound connections happen only when you click a link: the optional "Buy me a coffee" link (a Polar checkout page,
buy.polar.sh), the TabStyr website, the store review page, or a site from your own
history. Each opens in a new browser tab.

## What the extension stores

To show you your usage statistics, TabStyr stores the following **locally**, in
your browser's IndexedDB:

- **Session records** — start/end timestamps, the page's domain, and whether the
  tab was playing audio.
- **Daily per-domain totals** — aggregated seconds per site per day.
- **Monthly per-domain totals** — a compact roll-up (site, month, seconds) kept so
  long-range views survive pruning. It holds no URLs, timestamps, or session detail.
- **Open-tab metadata** — for tabs you've visited: title, URL, last-active time,
  and a randomly generated local identifier used to attribute time correctly.
- **Settings** — your preferences (stale threshold, idle timeout, theme,
  background-audio counting, category overrides, custom categories and the optional page alert).

Raw session records and daily totals are kept for a rolling **90-day window** and
pruned automatically. Before a day is pruned it is folded into the compact monthly
per-domain roll-up above, which is kept for up to 60 months to power long-range
trends. All of it stays on your device.

## What it does NOT do

- It does **not** send your browsing data off your device.
- It does **not** use cloud sync or third-party analytics. The optional anonymous
  usage stats go to TabStyr's own server, only if you turn them on.
- It does **not** sell or share any data, and never uses it for ads.
- It does **not** contain ads or trackers.
- It does **not** read page contents — only tab metadata (URL/title) provided by
  the browser's standard extension APIs.
- It does **not** contact any server on its own unless you turned on the optional
  usage stats. The optional "Buy me a coffee" link only opens a Polar checkout page
  in a new tab when you click it; nothing is sent.

## Optional anonymous usage stats (off by default)

You can turn this on in the welcome tour or in Settings, and off at any time. It
helps improve TabStyr.

- **Sent:** which buttons and tiles are clicked or hovered, how long screens take to
  load, how far you scroll, repeated clicks, whether import, export and restore
  steps finish, basic error types (a code only, never the message), a coarse picture
  of your settings (on or off values and ranges), the extension version, browser
  name, system name, language, window size range, and a random anonymous id.
- **Never sent:** websites, domains, URLs, page titles, time per site, exact times of
  day, or your IP address. The server does not store IP addresses.
- **Coarse:** times and counts are sent as ranges, such as "3-10 seconds".
- **Where:** one TabStyr server (a Cloudflare Worker and database). The extension
  may contact that one address only.
- **Use:** only to learn what to fix or improve. Never sold, never shared, never
  used for ads.
- **See it first:** Settings, "Show what is sent", lists the exact data waiting to be sent.
- **Delete it:** turning the switch off deletes your anonymous id and anything unsent,
  and asks the server to delete the data stored for that id. "Reset my anonymous id"
  does the same and starts a new id. Anything left is deleted after 13 months.
- **Limits:** at most one send every 5 minutes. Restoring a backup never turns it on.

## Permissions and why they're needed

| Permission | Purpose |
|---|---|
| `tabs` | See which tab is active and its URL/title to attribute time |
| `storage` | Save your stats and settings locally |
| `idle` | Pause tracking when you step away |
| `alarms` | Periodic checkpoints and the daily maintenance/notification |
| `notifications` | Optional reminders (stale tabs, daily category limits, long sessions) and a storage-full warning |
| `webNavigation` | Detect in-page (SPA) route changes on the active tab so time is credited to the page you're actually on |
| `downloads` | Optional scheduled backup export (off by default) — saves a JSON file to your device, never uploaded anywhere |
| `favicon` (Chromium only) | Show site icons in lists |
| `sidePanel` (Chromium only) | Show the popup view in the browser's side panel |
| `scripting` (Chromium only) | Draw the optional budget alert on the page you are viewing. Used only after you allow all-sites access |
| `unlimitedStorage` (Chromium only) | Keep your history from being cleared by the browser when the disk runs low. Nothing is sent anywhere |

No page access by default. If you turn on "Budget alerts on the page" in Settings, the browser asks for all-sites access (an optional permission). TabStyr only draws the alert there and reads nothing from the page.

## Your control over your data

- **Pause tracking** at any time from the popup or Settings, and add sites to a
  never-track list. Both stop future tracking only; time already recorded stays
  until you wipe it.
- **Export** your full history any time (JSON) from Settings.
- **Encrypted backup** — optionally protect a JSON backup with a passphrase
  (AES-256-GCM, key derived via PBKDF2). The passphrase never leaves your device
  and cannot be recovered.
- **Restore** from a backup file (plain or encrypted), on this or another device —
  portability with no server involved.
- **Wipe all data** with one click in Settings; this permanently deletes
  everything stored locally.
- Removing the extension deletes its local storage. The browser then opens a
  feedback page on tabstyr.com; sending feedback there is optional.

## Contact

Questions about privacy: open an issue on the project's repository.
