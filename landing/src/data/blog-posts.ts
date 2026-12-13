export interface BlogPost {
  slug: string;
  title: string;
  date: string; // YYYY-MM-DD
  excerpt: string;
  body: string; // markdown, rendered via @/lib/markdown
}

// Written by the maker, grounded in the actual codebase, no fabricated
// stats, quotes, or user counts. Body markdown covers the subset
// lib/markdown.ts supports: # to ###### headings, bullets, numbered lists,
// bold/italic/code, [text](url) links, > quotes.
export const BLOG_POSTS: BlogPost[] = [
  {
    slug: 'how-tabstyr-counts-active-time',
    title: 'How TabStyr counts your active time',
    date: '2026-07-13',
    excerpt:
      "Second-by-second tracking sounds simple until you hit idle time, background audio, sleeping laptops, and browser crashes. Here's what actually happens under the hood.",
    body: `"Active time" sounds like a simple thing to measure. It isn't, once you account for how people actually use a browser.

## The basic idea

TabStyr watches which tab has focus and books time to it while your browser window is focused, your OS isn't idle, and (if the tab isn't producing audio) you've interacted recently enough to count as "here." Switch tabs, and the clock moves with you. Nothing is measured server-side, there's no server. It's a background script counting seconds and writing them to your browser's own IndexedDB.

## Where it gets interesting

**Idle detection.** If you stop moving the mouse or typing for longer than your configured threshold (default: 3 minutes), the active tab stops accruing time. Reading a long article without touching the keyboard for 10 minutes will eventually pause, unless that tab is also playing audio, which brings us to:

**Audio is tracked separately.** A YouTube video playing in a background tab while you work in another one is real usage, but it isn't *active* usage of the tab playing it. TabStyr counts it, but as its own bucket, so your active-time total never gets inflated by "a video was open somewhere."

**Sleep and lock are capped, not exact.** Close your laptop lid for three hours and TabStyr doesn't book three hours of active time. Non-media sessions open when the OS sleeps or locks get closed and capped at 30 minutes, long enough to not lose a real short break, short enough that a multi-hour sleep never shows up as multi-hour "activity."

**Crashes lose at most a minute.** Time is checkpointed to storage every 60 seconds. If Chrome crashes or gets force-quit, you lose at most the seconds since the last checkpoint for whichever tab was in focus, everything before that is already saved.

**There's a 24-hour ceiling.** No single session, even an uncapped media session, can accumulate more than 24 hours. If your system clock jumps (an NTP correction, a VM resuming from a snapshot), TabStyr can't be tricked into showing days of bogus activity.

## Why this level of detail matters

Most of the value of a time tracker is trust. If the number on the dashboard doesn't match what you *feel* like you did today, you stop looking at it. Getting idle detection, audio handling, and crash recovery right isn't glamorous, but it's the difference between a number you check because it's honest and a number you ignore because it's noise.

If you want the exhaustive list of edge cases and deliberate limitations (there are a few, calendar-day-only buckets, no cross-app tracking, local-dev hosts grouped together), the [README's Scope & limitations section](https://github.com/latreon/tabstyr#scope--limitations) has all of them.`,
  },
  {
    slug: 'why-tabstyr-has-no-servers',
    title: "Why TabStyr has no servers (and what that actually means)",
    date: '2026-07-13',
    excerpt:
      'No account, no cloud sync, no analytics beacon, not as a privacy slogan, but as an actual architectural constraint. Here is what that rules out and what it costs.',
    body: `"Privacy-focused" gets printed on a lot of software that still phones home for analytics, crash reports, or a sign-in check. TabStyr's claim is narrower and more literal: there is no server for it to phone home *to*.

## What "no servers" actually means

Every session TabStyr records, which tab, how long, when, is written to [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) inside your browser profile. That's it. There's no account to create because there's nowhere to send an account's data. There's no cloud sync because there's no cloud. The extension's [Content Security Policy](https://developer.chrome.com/docs/extensions/mv3/manifest/content_security_policy/) is set to \`connect-src 'none'\` on its own pages, a network request to anywhere isn't just avoided, it's blocked at the platform level.

## What that rules out

Being local-only isn't free. It rules out:

- **Cross-device sync**, automatically. If you want your data on a second machine, you export a backup file and import it there yourself, optionally encrypted with a passphrase before it ever leaves the device.
- **Any second opinion on your data.** There's no dashboard you can check from your phone. It's a browser extension; your data lives where the browser lives.
- **Remote debugging or crash reporting.** If something breaks, we find out from a GitHub issue, not a telemetry beacon.

For a tool whose entire premise is "tell me the truth about my own screen time," that trade felt like the right one to make deliberately, not something to work around later with an opt-out toggle.

## The parts people don't think about

Local-only also shapes decisions that aren't obviously "privacy" features:

**Encrypted backups use real cryptography**, not obfuscation, AES-256-GCM with a PBKDF2-derived key, computed with the browser's own [Web Crypto API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API). A wrong passphrase fails to decrypt cleanly rather than returning garbage data, because authenticated encryption catches tampering by construction.

**Import is hardened, not just parsed.** A backup file is untrusted input the moment it's dropped into the restore dialog, even if it's your own file. Every record is type-checked, sizes are capped, and the passphrase KDF's iteration count is clamped to a safe range, so a crafted file can't be used to exhaust CPU or corrupt the database.

**The marketing site doesn't get a pass either.** The landing page you're reading this on ships with zero analytics by default, no Cloudflare beacon, no Plausible, nothing, until a token is deliberately pasted into a config file before a build. "No tracking" isn't a claim that stops at the extension's edge.

## Verifying it yourself

The whole point of "no servers" as a claim rather than a slogan is that it's checkable. The repo is [open source (MIT)](https://github.com/latreon/tabstyr), open a network tab, use the extension, and count the requests. There should be exactly zero to anywhere but the browser's own extension pages.`,
  },
  {
    slug: 'tabstyr-vs-rescuetime-vs-toggl',
    title: 'TabStyr vs. RescueTime vs. Toggl Track: which one do you actually need?',
    date: '2026-10-06',
    excerpt:
      "They all show you where your time went, but they solve different problems for different people. A quick breakdown of who each tool is actually for.",
    body: `*Prices and features checked on October 6, 2026. Links to each source are below.*

People land on TabStyr's page after searching for a "RescueTime alternative" or a "private screen time tracker," and the honest answer is: it depends what you're trying to measure.

## What each tool actually is

**RescueTime** tracks activity across your computer, phone, and browser, not just browser tabs, and sends it to its own servers for the dashboards and weekly reports. If you want to know how much time you spend in Slack vs. your code editor vs. your browser, RescueTime is built for exactly that. It needs an account and a paid plan: there is no permanent free plan, only a 14-day trial, with personal plans from $7 a month billed yearly ([pricing](https://www.rescuetime.com/pricing)).

**Toggl Track** is a manual-first time tracker built for billing and project accounting, you start a timer, tag it to a client or project, and stop it. The core workflow assumes you're deliberately tracking work to invoice against. It's account-based with data on Toggl's servers, and it has a free plan plus paid plans from $9 per user a month ([pricing](https://toggl.com/track/pricing/)).

**TabStyr** only sees browser tabs. It doesn't know or care what's happening in your terminal or your email client. In exchange, there's no account, no server, and no setup beyond installing the extension, it starts working the moment you add it.

## The actual decision

If the honest answer to "where does my time go" requires knowing about apps outside the browser, TabStyr isn't going to give you that picture, you want RescueTime. If you're tracking billable hours against specific clients or projects, you want Toggl's tagging and invoicing workflow, not a passive tracker.

If the question is narrower, "how much of my browser time today was GitHub vs. Twitter vs. actual work sites, and can I see that without creating an account or sending my browsing history anywhere", that's the specific problem TabStyr is built to answer, and it's the one thing the other two can't do without a server in the loop.

## A quick side-by-side

- **Scope**, TabStyr: browser tabs only. RescueTime: computer, phone, and browser. Toggl: manual and timer entries.
- **Data location**, TabStyr: your device only. RescueTime: RescueTime's servers. Toggl: Toggl's servers.
- **Account**, TabStyr: not required. RescueTime: required. Toggl: required.
- **Price**, TabStyr: free. RescueTime: paid plans after a 14-day trial. Toggl: free plan + paid plans.
- **Best for**, TabStyr: browser-only insight without an account. RescueTime: a whole-computer usage picture. Toggl: billable time & project accounting.

## Closer alternatives

If you want a local-first tracker but not TabStyr, two tools are closer to it than RescueTime or Toggl:

**ActivityWatch** is free, open-source (MPL-2.0) and local-first: your data stays on your own device. It runs as a desktop app on Windows, macOS, and Linux (plus Android) and tracks active apps and window titles, with Chrome and Firefox extensions for browser activity ([activitywatch.net](https://activitywatch.net/)). Pick it if you want the whole-computer picture without sending data to a server, and you are fine installing a desktop app.

**Browlytics** is a Chrome extension that, like TabStyr, tracks time per website, groups it into categories, and says all data stays on your device with no account ([Chrome Web Store listing](https://chromewebstore.google.com/detail/browlytics-browser-time-t/iebmkodailohbjgfkajfjfmpjhfpdheg)). Pick it if you want a smaller, simpler browser tracker. TabStyr also runs on Firefox, comes in 11 interface languages, and has focus scoring, an activity heatmap, stale-tab reminders, encrypted backups, and open-source code.

None of these are strictly "better", they're answering different questions. Pick based on which question you're actually asking.

The [full README comparison table](https://github.com/latreon/tabstyr#tabstyr-vs-rescuetime--toggl-track) has the RescueTime and Toggl breakdown at a glance.`,
  },
  {
    slug: 'cut-browser-time-with-budgets-and-focus',
    title: 'How to spend less time on distracting sites without relying on willpower',
    date: '2026-11-20',
    excerpt:
      'Daily budgets, a focus split you define yourself, and a continuous-session nudge. How to set each one up in TabStyr so the browser tells you when you are drifting.',
    body: `*Based on TabStyr 2.5.0. Every setting below exists in the extension today.*

## In short

- Set a **daily budget** in minutes for the one or two categories that eat your day. TabStyr marks a category once it goes over and sends one gentle notification per day.
- Pick which categories count as **productive** and set a target. The focus score then measures your own definition, not a generic one.
- Turn on the **continuous-session alert** to get a nudge after a set number of minutes straight on one distracting site.
- None of this needs an account, and none of it sends your browsing anywhere.

## Start by looking, not limiting

Before you set any limit, look at a normal week. Open the dashboard and check the **By category** tile and the **Trend** chart in week view. Limits that match your real habits last. A limit set from a guess usually gets switched off by Thursday.

If a site sits in the wrong category, click its category dot and pick another one. The change applies everywhere, so your budgets and focus numbers use the right data from then on.

## Daily budgets

A budget is a minute limit per category. Social at 30 minutes and Media at 45 is a common starting point, but the right numbers are the ones your own week suggests.

- When a category goes over, the dashboard marks it.
- One notification fires per day. It does not repeat every few minutes.
- Optionally, the same alert also shows as a small message on the page you are viewing, with a link to the dashboard. This needs the optional all-sites permission. TabStyr does not read page content, the permission only lets it show the message.

The page alert is best effort. It shows once a day, only on the tab you are looking at, and not on pages the browser protects, such as store pages, the PDF viewer and internal browser pages. The system notification still fires there.

## A focus split you define

Focus in TabStyr is your own productive-versus-distracting split. You choose which categories count as productive, and you set the target. A daily streak shows for today. If your job is social media, Social can count as productive. Nothing is hard-coded.

Custom categories help here. Add a category with a name, a color and a focus type, then assign sites to it, for example a "Research" category for the docs you read all day.

## The continuous-session alert

Budgets are about the total. The continuous-session alert is about the moment you realize you have been on one site for 40 minutes. Set the number of minutes, and TabStyr nudges you after that long straight on one distracting site. Setting it to 0 turns it off. Productive and neutral sites are never interrupted.

## When you need a quiet day

Two controls help when you do not want tracking at all:

- **Pause tracking** stops all tracking with one click in the popup or in Settings. The toolbar icon shows a pause mark while it is on.
- **Never-track sites** keeps a site, and its subdomains, from starting a session. Time already recorded stays until it ages out or you use **Wipe all data**.

## Quick answers

**Does a budget block the site?** No. TabStyr never blocks or closes anything on its own. It tells you, and you decide.

**Can I see how last week compared?** Yes. The comparison tile shows the last 7 or 30 finished days against the period before, per category. Today is not counted until it is over.

**Where is the data?** In your browser's own IndexedDB. See [why TabStyr has no servers](/blog/why-tabstyr-has-no-servers).`,
  },
  {
    slug: 'read-your-browsing-heatmap',
    title: 'How to read your browsing heatmap and trend charts',
    date: '2026-11-27',
    excerpt:
      'The heatmap, the trend chart and the daily breakdown answer different questions. Here is what each one shows and how to use it to change one habit at a time.',
    body: `*Based on TabStyr 2.5.0. Charts fill in as you browse, so a new install shows little for the first day or two.*

## In short

- The **activity heatmap** shows which hours of which days you browse most. Use it to find a pattern, not a single day.
- The **trend chart** has day, week and month views. Use it to see direction over time.
- The **daily breakdown** lets you open any of the last 90 days. Use it to find out what a specific day was made of.
- The **comparison** puts your last 7 or 30 finished days next to the period before.

## The heatmap: when, not what

Each cell is an hour of a day of the week, and its color shows how much you browsed then. It does not tell you what you did, it tells you when.

Look for three things:

- **A dark block late in the evening.** Work that slides into the night is easy to miss day by day, and obvious here.
- **A thin, even band during work hours.** That usually means steady work. A patchy band with bright spikes often means a day of context switching.
- **A bright weekday morning cell on a site you did not plan for.** This is the classic "I only opened it for a second" slot.

## The trend chart: direction

Switch between day, week and month. Day view is noisy by design. Week and month views smooth it out and show whether your average is going up or down.

In day view, click a bar to open that day's breakdown. You can also focus a bar and press Enter.

## The daily breakdown: what a day was made of

Pick any of the last 90 days with the previous and next buttons or the date picker. **By category**, **Top sites** and **Focus** follow the day you picked, and so does the **What did I work on?** log. The focus streak shows for today only.

This is the view to open when a number looks wrong. A surprising Tuesday is usually one site that you can name once you see the list.

## The comparison: this period against the last one

The comparison uses the last 7 or 30 finished days and the same length before that. Today is not counted, because a half-finished day would always look like a drop. It is broken down by category, so you can see that Dev went up while Media went down, instead of one blurry total.

## One habit at a time

A simple routine that works:

- Once a week, open the week view and the comparison.
- Pick the one category that moved the wrong way.
- Open the heatmap and find the hours where it lives.
- Set a [daily budget](/blog/cut-browser-time-with-budgets-and-focus) for that category only.

Changing one thing and checking it next week tells you more than ten changes at once.

## Quick answers

**Why does my total look lower than the time I sat at the computer?** TabStyr counts active foreground time. Idle time and sleep are not counted, and background audio is shown separately. [How active time is counted](/blog/how-tabstyr-counts-active-time) explains each rule.

**Are the charts based on URLs I visited?** They are based on time per site and per category, kept in your browser. Raw sessions and daily totals are kept for 90 days, and a compact per-domain monthly total (no URLs) is kept for up to 60 months.`,
  },
  {
    slug: 'clean-up-stale-and-duplicate-tabs',
    title: 'How to clean up stale and duplicate tabs without losing anything',
    date: '2026-12-02',
    excerpt:
      'Stale tabs pile up quietly. How the TabStyr tab manager lists them, how snooze and undo keep you safe, and how Close duplicates decides which copy to keep.',
    body: `*Based on TabStyr 2.5.0.*

## In short

- Click the **Stale tabs** tile in the dashboard, or the stale count in the popup, to open the tab manager.
- You can jump to a tab, close it, **Snooze** it, or **Close all stale**.
- Every close shows an **Undo** toast that reopens the tabs in their original window.
- **Close duplicates** keeps the visible copy of a page and closes the rest.

## What "stale" means here

A stale tab is one you have not looked at for longer than your stale threshold, which you can change in Settings. The point is a gentle nudge, not an automatic cleanup. TabStyr does not close tabs by itself.

## The tab manager

Click the **Open tabs** or **Stale tabs** tile and a centered window lists those tabs alphabetically. Each row shows the favicon, the domain and when the tab was last active.

From there:

- **Jump** to a tab to decide whether it still matters.
- **Close** it if it does not.
- **Snooze** it if it does, but not now. A snoozed tab drops off the stale list for a while.
- **Close all stale** clears the whole stale list in one go. This button appears in the stale list only.

## Undo is the safety net

Closing 30 tabs in one click feels risky. Every close shows an **Undo** toast, and Undo reopens the tabs in their original window. That is why a bulk close is a reasonable first step instead of a scary last one.

## Duplicates

When the same page is open more than once, **Close duplicates** keeps the visible tab, or the most recently used copy if none is visible, and closes the rest. You do not have to work out which of five identical tabs is the real one.

## Open tabs by time

The **Open tabs by time** list shows, for each site you have open, its total active time over the last 90 days, with a count of open tabs for that site. It helps you answer "is this site worth keeping tabs open for?" with data instead of a feeling.

## A five-minute routine

- Open the stale list.
- Close all stale, then check the Undo toast.
- Undo only if you see something you need.
- Run Close duplicates once.
- Snooze anything you will want next week.

## Quick answers

**Does TabStyr read what is on my tabs?** No. It uses only the tab metadata the browser already gives extensions, which is the URL and the title. See [what TabStyr does not measure](/blog/what-tabstyr-does-not-measure).

**Does a snoozed tab get closed later?** No. Snooze only hides it from the stale list for a while.`,
  },
  {
    slug: 'back-up-and-move-your-tabstyr-data',
    title: 'How to back up, encrypt and move your TabStyr data to another device',
    date: '2026-12-08',
    excerpt:
      'There is no cloud, so your backup file is your sync. How export, encrypted backups, scheduled backups, Merge and Replace work, and how long data is kept.',
    body: `*Based on TabStyr 2.5.0.*

## In short

- **Export** gives you a full JSON backup you can restore later.
- **Encrypted backup** protects the file with a passphrase of your choice, using AES-256-GCM.
- **Scheduled backup** saves a file to your downloads folder weekly, every 2 weeks or monthly. It is off by default and the file is not encrypted.
- **Restore** has two modes: **Merge** adds a backup to your current data, **Replace** overwrites everything.

## Why a file instead of sync

TabStyr has no account and no server, so nothing can sync your data for you. A backup file is the whole mechanism, and that is a feature: the file only goes where you put it. The background is in [why TabStyr has no servers](/blog/why-tabstyr-has-no-servers).

## Making a backup

Open Settings and use **Export** to save a full JSON backup. You can also export a single day's work log as CSV or as a PNG report card, which is handy for standups and invoices.

## Encrypting it

If the file will travel through email or a shared drive, add a passphrase. The key is derived with PBKDF2-SHA-256 and the data is encrypted with AES-256-GCM, all in your browser through the Web Crypto API. A wrong passphrase fails cleanly instead of returning garbage. Passphrases are counted by characters, and long Unicode passphrases work.

There is no recovery. If you lose the passphrase, the file cannot be opened by anyone, including the maker. Store it in a password manager.

## Scheduled backups

Turn on a scheduled backup and TabStyr saves a JSON file to your downloads folder on the schedule you pick. It needs the downloads permission, and it is off by default. The scheduled file is labeled as not encrypted, so treat your downloads folder accordingly.

## Moving to a new device

- On the old device, export a backup (encrypted if you like).
- Move the file by whatever route you trust.
- On the new device, open Settings and restore it.

Choose **Replace** on a fresh install. Choose **Merge** to combine the backup with data you already have, for example to join two devices. Restoring a backup replaces your settings, and merging keeps the larger monthly total and says so. Restore and merge reject files that are damaged or older than the history TabStyr keeps.

## How long data is kept

- Raw sessions and daily totals are kept in a rolling 90-day window and pruned automatically.
- A compact per-domain monthly roll-up, with no URLs and no timestamps, is kept for up to 60 months so long-range trends survive pruning.
- **Wipe all data** removes everything in one click.

## Quick answers

**Can I make a Wrapped from a backup?** Yes. Drop an exported backup on [tabstyr.com/wrapped](/wrapped). The file is read in your browser and never uploaded, and the share card can hide site names.

**Is an imported file trusted?** No. Records are type-checked, sizes are capped, and spreadsheet formulas in exports are escaped.`,
  },
  {
    slug: 'what-tabstyr-does-not-measure',
    title: 'What TabStyr does not measure, and why that is on purpose',
    date: '2026-12-12',
    excerpt:
      'Every tracker has limits. An honest list of what TabStyr leaves out, from other apps to per-video detail, so you can decide whether it answers your question.',
    body: `*Based on TabStyr 2.5.0 and the project's published list of known limitations.*

## In short

- TabStyr sees **browser tabs only**, not other apps.
- It counts **active foreground time**, so sleep, lock and idle time do not inflate your totals.
- Some limits are deliberate trade-offs that keep the numbers honest and the data on your device.

## Only the browser

TabStyr does not know what happens in your terminal, your editor or your email client. If you need a whole-computer picture, a system-level tool fits better, and the [comparison with RescueTime and Toggl](/blog/tabstyr-vs-rescuetime-vs-toggl) lays out who each tool is for.

## Active time, not open time

The headline number is the time a tab was in focus while you were at the computer. Idle time pauses the clock, sleep and lock sessions are capped, and no session can exceed 24 hours, even if the system clock jumps. Background audio is counted but shown separately so it never inflates your active total. The rules are explained in [how TabStyr counts your active time](/blog/how-tabstyr-counts-active-time).

## Days follow your clock

Daily totals are filed under your device's local date, so "today" matches your wall clock. If you change timezone while travelling, rows recorded before the change keep their original local dates. Counting stays correct, only the day a total is filed under can shift on the day you change zones.

## Pages, not individual views

For single-page apps, TabStyr attributes time to the page path and drops the query string. Two YouTube videos both count as the watch page. Domain and category totals are not affected.

## Stopping is not deleting

Pause and the never-track list only stop future tracking. Time already recorded stays until it ages out or you use **Wipe all data**. There is no per-site delete. An entry for a site also covers its subdomains, so reddit.com covers old.reddit.com but not notreddit.com.

## Best-effort features

- The on-page budget alert shows once a day, only on the tab you are viewing, and not on pages the browser protects. The system notification still fires there.
- Optional anonymous usage stats are off by default. They are sent when a page is hidden, at most once every 5 minutes, so a closed browser can leave a few events unsent. Turning the switch off deletes your anonymous id and asks the server to delete its rows.

## Edge cases around restarts

After a browser restart, TabStyr matches saved tabs to restored ones. With several tabs open on the same domain, the per-tab attribution can land on the wrong one of them. That only affects how an individual tab is shown, not your totals.

## Why publish this

A tracker you cannot audit is a tracker you cannot trust. The full list is in the repository, along with the code. See the [source on GitHub](https://github.com/latreon/tabstyr).

## Quick answers

**Does TabStyr read page content?** No. It uses only the URL and title that the browser already provides to extensions.

**Can I verify the data stays local?** Yes. Open the network tab, use the extension and count the requests. See [why TabStyr has no servers](/blog/why-tabstyr-has-no-servers).`,
  },
];
