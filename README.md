# Riftline

A no-login spectator view for the [Riftbound North American Regional Championships](https://playriftbound.com/en-US/events/117670866933751199), December 11–13, 2026. Player follows stay in local storage. The site serves a single event, with two six-round Swiss stages and a Top 8. Before knockout pairings are published the bracket is explicitly provisional.

## Development

Use Node 24 and pnpm 10.34.6. Run `pnpm install --frozen-lockfile`, then `pnpm dev`. Without database URLs the development server keeps its latest snapshot in memory. With `MYSQL_URL` and `REDIS_URL` supplied in the environment, it restores the newest verified snapshot on startup. Use a trusted MySQL certificate or supply its PEM authority via `MYSQL_CA`. On Kiln’s isolated private database network, the MySQL image generates a self-signed certificate. For those private hosts alone, in the absence of a CA, the client requires encryption but does not verify the certificate chain. Test and build with `pnpm test`, `pnpm typecheck`, `pnpm lint`, and `pnpm build`. Run the production build with `pnpm start`.

## Data and availability

The event page embeds public spectator data in Next.js responses. This format is undocumented and may change. No login, participant-only deck data, Riot key or Zero integration is used. The Effect client reads the event on one shared cadence, roughly every minute while active and hourly after completion. It honors Retry-After and backs off on failures. A Redis lease coordinates overlapping deploys. New snapshots must pass schema and completeness checks before replacing the previous good one. MySQL stores compressed event revisions in `riftbound_snapshots`. Redis stores the most recent copy. Neither database needs a public port.

The server publishes freshness signals over `/api/stream`. TanStack Query retrieves snapshots from `/api/scores` and feeds a TanStack DB live collection for matches. A 75-second client check covers missed events. Manual refresh rechecks the server immediately and shares the same upstream rate limit. Standings are the last published round. Scores come from game outcomes and team outcomes, since match status alone may lag. The countdown is an estimate.

## Deployment

Kiln follows `kiln.yaml` from main and supplies both connection URLs. Check `/api/health` for the last successful upstream check and source update. Status `cached` means the last good event is still available, while HTTP 503 means there is no usable snapshot. Look for the snapshot-saved log with both stores true. If the source changes, test the parser against a public event response before deploying changes. Keep identifiers as strings throughout routing and rendering.

Use `pnpm build` to assign a single release ID to the client and server. The server announces it on each new score stream connection. Visible tabs also check `/api/health` every minute and on return. A confirmed build change reloads the tab after a pause in activity. The URL keeps the current round and player or match. Session storage carries filters, sort order, expanded lists, schedule and bracket selections, and scroll position across the reload. Normal score changes never initiate a reload.

The public site and player/match previews use Riot artwork. Credits are in `public/art/credits.txt`. This fan project is unaffiliated with Riot. See [Riot’s Riftbound policies](https://developer.riotgames.com/policies/riftbound) for registration and use restrictions. This repository does not establish a license or permission for automated data ingestion.

## Link previews

The page and the 1200 × 480 social image share one presentation model. The player card uses the size of the published standings for its rank denominator. Its last match can be newer than that ranking. Table counts exclude byes, and bracket previews stay provisional until elimination pairings arrive. Following links show public roster counts only.

Use the copy-link icon to share a score revision. The page continues to show current results. The revision in the URL lets a newly shared link get a fresh preview when scores change. Previously posted embeds may stay cached by the chat platform.

The server draws with Barlow Condensed, Inter and a small [Noto Sans SC character subset](https://fonts.google.com/noto/specimen/Noto+Sans+SC) for event names. See `public/fonts/OFL.txt` for its license.
