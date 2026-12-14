# Anonymous usage stats: events

Always on in builds with a stats address (`WXT_USAGE_ENDPOINT`). In Firefox, only when the `technicalAndInteraction` data permission is granted. The single source of truth is `lib/usage/events.ts`. The extension builds events from it and the worker (`usage-worker/`) checks every incoming event against the same list. Anything else is dropped.

## What can be sent

Each event has a name, a surface (`dashboard`, `popup`, `sidepanel`) and a fixed set of props. A batch also carries the extension version, browser name, system name, language, a window size range and a random anonymous id. The worker adds the UTC day. It stores no IP address.

| Event | Props | When |
|---|---|---|
| `app_open` | `load` (time range), `history` (days of data, range) | A page opens |
| `click` | `id` | A marked control is clicked. A control without a mark reports its tile id |
| `first_action` | `id`, `after` (time range) | The first click after a page opens |
| `hover` | `id`, `time` (range) | Time spent over a marked tile, summed per page visit |
| `view` | `id`, `time` (range) | Time a marked tile was at least half visible |
| `rage_click` | `id` | Three clicks on one control within one second |
| `dead_click` | `id` | A click on something that does nothing. `id` is the tile id or `page` |
| `flow` | `flow`, `step` | Import, export, restore, merge, decrypt, wipe, page alert and welcome tour steps: `start`, `done`, `fail`, `cancel` |
| `error` | `code` | `js_error` or `promise_rejection`. Never the message |
| `session` | `length` (range), `scroll` (25, 50, 75, 100) | A page is hidden |
| `settings` | On or off values and ranges | At most once a day |

Ids match `^[a-z][a-z0-9_]{0,39}$`. Dots, slashes and spaces are not allowed, so a domain, URL or title cannot pass.

## Never collected

Websites, domains, URLs, page titles, time per site, exact times of day, IP addresses, free text.

## Marking the interface

- `data-track="id"` on a control: counts clicks and rage clicks.
- `data-track-area="id"` on a tile: names the tile for dead clicks and unmarked controls inside it.
- `data-track-hover="id"` and `data-track-view="id"` on a tile: time hovered and time visible.
- Flow steps call `trackFlow(flow, step)` from `lib/usage/track.ts`.

To add an event or a prop, change `lib/usage/events.ts` first, then the docs here, the privacy texts and the tests.

## Storage and deletion

- The anonymous id and unsent queue are stored in `storage.local` under `usage`, outside Settings, so a backup restore never copies them.
- The id is created with the first queued events. Removing the extension deletes it.
- At most one send every 5 minutes, up to 100 events per send. The worker keeps rows 13 months. The admin page can wipe all rows.

## Reading the numbers

Run the worker in `usage-worker/` and open `/admin` with the admin token. Saved reports: `retention` (day 1 and day 7), `features` (clicks by control), `attention` (hover and view time), `funnels` (flow steps), `repeated` (rage and dead clicks), `errors`, `load` (load time by history size).
