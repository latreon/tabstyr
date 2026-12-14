# TabStyr usage worker

Receives optional, anonymous usage stats from people who turned them on. Cloudflare Worker plus D1.
It checks every event against `lib/usage/events.ts`, stores no IP address, and deletes data after 13 months.

## Deploy

```sh
cd usage-worker
npx wrangler login
npx wrangler d1 create tabstyr-usage      # paste database_id into wrangler.toml
npm run db:init
npx wrangler secret put ADMIN_TOKEN       # choose a long random token
npm run deploy
```

Set `WXT_USAGE_ENDPOINT` to the worker address (for example `https://tabstyr-usage.<account>.workers.dev`) when you build the extension.

## Routes

- `POST /v1/events` stores a batch (max 64 KB, 100 events, 2000 events per id per day).
- `DELETE /v1/me` with `{ "anon": "<id>" }` deletes all rows for that id.
- `GET /v1/health` returns `{ "ok": true }`.
- `GET /v1/report?view=<name>&days=30` needs `Authorization: Bearer <ADMIN_TOKEN>`. Views: overview, daily, retention, features, attention, funnels, repeated, errors, load.
- `DELETE /v1/admin/events` needs the same token and deletes every stored event.
- `GET /admin` is the stats dashboard: key numbers, a daily chart, report tabs and a "Wipe all stats" button. Open `https://tabstyr-usage.<account>.workers.dev/admin` and paste the admin token.
