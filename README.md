# Riftline

Riftline is a no-login spectator app. [Events](https://riftline.gg/events) searches PlayRiftbound by city (100 miles), start date and tournament type with cursor pagination. Paste a public Riot event link or numeric ID to open an event directly. Clearing the city returns to tracked events. Unlisted events require a link. Player follows and recent events stay in local storage. Legacy links with round, tab, player or match parameters still open the North American Regional Championships.

The home dashboard and global shortcut share a cached overview. Confirmed live public events take precedence by tier, then field size. Otherwise the earliest upcoming event wins, with tier breaking ties. Riot requires coordinates for discovery. With traffic, the server rotates through twelve city searches, at most one city and one candidate score check per minute, plus normal active score polling. This sample supplements the championship circuit and publicly listed tournaments opened on Riftline. It is not an exhaustive worldwide index. A scheduled start alone never marks an event live. The daily Legend spotlight uses completed events, requiring 100 matches per Legend and 50 per head-to-head pairing.

Public routes include `/events`, `/worlds`, `/players`, `/players/{id}` and `/events/{id}/{tab}`. Existing standings prize links resolve to `/events/{id}/prizes`. Player history uses exact Riot IDs from the saved roster index, excluding unlisted local events and team-only results. Legend ranks use completed solo Constructed results across all sets. Byes and unfinished matches do not count toward win rate. RC Best-Of badges use the last Swiss board, the Day 2 cut and the [published eligible sets](https://playriftbound.com/en-us/news/organizedplay/regional-championships-competitive-integrity-prizing/).

### Temporary UVS history

`python3 scripts/qualifiers.py /path/to/cache` rebuilds `archive/qualifiers.gz` from the 12 public qualifier pages and Stuttgart roster. Keep raw responses outside the repo. The server reads the packaged results locally. Conflicting same-round pairings without a clear winner are omitted. The qualifier pages and match links lead to the public UVS event.

UVS results share a stable UVS identifier. Only 2026 NA championship entrants can acquire an inferred link. A handle must match exactly after case, whitespace and NFC normalization, have at least three characters, identify one account on each system and have a top-64 result. Players at both championships need two such finishes. Guests are excluded. This can still misidentify someone. Inference never rewrites source rows. Set `RIFTLINE_UVS_BRIDGE=off` to disable inferred links and the background migration check.

The health check schedules one historical city every 12 hours through the cached Riot regional finder, coordinated by Redis. A completed public Riot tournament with results matching the location, type and date replaces its UVS counterpart in the directory, profiles and rankings. The check only sees public events exposed in the finder. Opening a matching Riot event also triggers reconciliation.

### Qualifier awards

`src/server/qualifier-awards.json` records each published Best-Of by UVS event ID, Legend code and original player key. The server applies it before linking accounts, aggregating stats or building profiles. A published award can fill a missing Legend. A conflicting registration suppresses the award. Recheck the source and update the mapping if a reimport changes an ID. When a Riot result replaces a UVS tournament its award mapping retires with it.

| Card pool | Published Best-Of lists | Awards per event |
| --- | --- | ---: |
| Origins | [Houston](https://riftbound.gg/houston-regional-qualifier-top-decks-for-every-champion/) and [Riot's recap](https://playriftbound.com/en-us/news/announcements/from-garen-to-annie-rq-houstons-top-decks/) | 16 |
| Spiritforged | [Bologna](https://playriftbound.com/en-us/news/organizedplay/the-best-decks-out-of-bologna/), [Las Vegas](https://playriftbound.com/en-us/news/organizedplay/vegas-top-decks/), [Lille](https://playriftbound.com/en-us/news/organizedplay/lilles-top-decks/), [Atlanta](https://playriftbound.com/en-us/news/organizedplay/atlantas-top-decks/) | 28 |
| Unleashed | [Sydney](https://playriftbound.com/en-us/news/organizedplay/sydneys-top-decks/), [Vancouver](https://playriftbound.com/en-us/news/organizedplay/vancouvers-top-decks/), [Utrecht](https://playriftbound.com/en-us/news/organizedplay/utrechts-top-decks/), [Hartford](https://playriftbound.com/en-us/news/hartfords-top-decks/) | 40 |
| Vendetta | [Barcelona](https://playriftbound.com/en-us/news/organizedplay/barcelonas-top-decks/), [Singapore](https://playriftbound.com/en-us/news/organizedplay/singapores-top-decks/), [Los Angeles](https://playriftbound.com/en-us/news/organizedplay/los-angeles-top-decks/) | 33 |

Final placements can differ from Swiss rank, and handles can change. The crosswalk uses event results, playoff progression and Legend registrations. Los Angeles credits Gremello for Rumble as published by Riot, despite the article listing a Legend rank of 2.

Only an explicit `DISQUALIFIED` participant or UVS registration status triggers a DQ. Drops, cancellations, missing ranks and match losses are inconclusive. Preserve match history and exclude disqualified entrants from prize eligibility. The public Riot participant statuses observed in December 2026 are `ACTIVE`, `DROPPED` and `ELIMINATED`.

## Historical Legend stats

[Stats](https://riftline.gg/stats) reads completed solo Constructed tournaments with published Legends from the saved archive, including the featured European and North American regionals. The page has no 100-event comparison cap. Each entry counts once per tournament. Combined win rates use summed records. The timeline shows changes in percentage points between appearances. Filter by set, event type, or inclusive UTC start dates. A [Legend matchup](https://riftline.gg/stats?legend=rad-149&vs=ogn-247) can be shared directly.

The server caches per-event summaries, refreshes changed records from MySQL and serves counts through `/api/stats`. Stats and their link previews never poll Riot. Search and filtering run locally on the summaries.

## Comparisons and qualification

The default Legend scope combines tracked solo Constructed events in the same release window. Select This event or choose individual events in Stats. Scopes persist in the URL. Release dates and announced exceptions approximate the card pool. Local format rules and ban lists may differ. Unknown pools, team events and other formats stay separate. Match estimates use only earlier rounds and selected events updated before the current tournament started. Counts are entries per tournament. Only stable IDs link player histories. Region-specific prize projections remain confined to North America.

Opening a completed listed event with published Legends adds it to the shared comparison archive. Up to 100 recent samples are kept alongside the two featured regionals. Stuttgart predates Riot’s finder. Its [public UVS results](https://locator.riftbound.uvsgames.com/events/1227032) are imported by `scripts/stuttgart.ts` using a TypeScript runner. Guangzhou and Shanghai start as official announcement previews and link to scores on a unique matching city, date and event type. The Worlds view shows eight quarterfinalists per regional under [Riot’s qualification rules](https://playriftbound.com/en-us/news/organizedplay/regional-championships-competitive-integrity-prizing/). Attendance and pass-downs require official confirmation.

## Development

Use Node 24 and pnpm 10.34.6. Run `pnpm install --frozen-lockfile`, then `pnpm dev`. Without database URLs the development server keeps its latest snapshot in memory. With `MYSQL_URL` and `REDIS_URL` supplied in the environment, it restores the newest verified snapshot on startup. Use a trusted MySQL certificate or supply its PEM authority via `MYSQL_CA`. On Kiln’s isolated private database network, the MySQL image generates a self-signed certificate. For those private hosts alone, in the absence of a CA, the client requires encryption but does not verify the certificate chain. Test and build with `pnpm test`, `pnpm typecheck`, `pnpm lint`, and `pnpm build`. Run the production build with `pnpm start`.

### Search visibility and local verification

The live player search links to an alphabetical directory at `/players/page/1`. It shares the sitemap’s paired public profiles, shows 100 names per page and uses the profile ID to break ties. The event finder links to `/events/page/1` for tracked tournaments in date order. The unfiltered stats page includes a linked Legend index. These routes work without scrolling or running scripts.

Run `pnpm test:seo` to build and exercise the server in-process. The check uses the packaged archive, synthetic North American results and mocked network responses with database connections disabled. It follows directory links, compares profiles and Legends against the local sitemap, and checks canonical URLs, search metadata, championship results and error responses. Fixture totals differ from production.

Event headers show the city and region. The map link, expandable venue address in the footer and structured data use the public address from PlayRiftbound’s tournament details. Only explicitly listed events with a street, city and country qualify. Search results alone do not establish visibility. The archived Stuttgart event uses the [public UVS listing](https://locator.riftbound.uvsgames.com/events/1227032). Older snapshots keep their city label until the next successful refresh.

After rollout, verify the sitemap and inspect representative rendered pages and chosen canonical URLs in Search Console.

## Data and availability

Riot’s public player site supplies persisted GraphQL operations for event search and pre-event registration. Open-Meteo resolves city searches. Published event pages include spectator scores and bye pairings in Next.js responses. This format is undocumented and may change. No login, participant-only deck data, Riot key or Zero integration is used. The Effect client reads the event on a shared per-event cadence, roughly every minute while active, every 15–60 minutes before the event, hourly after completion and daily after two days. It honors Retry-After and backs off on failures. A Redis lease coordinates overlapping deploys. New snapshots must pass schema and completeness checks before replacing the previous good one. MySQL stores compressed event revisions in `riftbound_snapshots`. Other event snapshots and comparison samples live in `riftbound_events`. Redis stores the most recent copy per event. Neither database needs a public port.

The HTTP client identifies itself as `Riftline/1.0 (+https://riftline.gg)`. Riftline caps outbound traffic at 48 requests per rolling minute and 8 per second. Searches stop at 30 and 5 respectively, reserving capacity for event reads. These are our own limits. Redis shares the budget, cooldown, per-event leases and search results across workers. Identical searches are coalesced for ten minutes and can serve saved results for up to a day on failure. The client only queries Riot through the server. Typing uses local filtering and debounced Open-Meteo suggestions.

The server publishes freshness signals over `/api/stream`. TanStack Query retrieves snapshots from `/api/scores` and feeds a TanStack DB live collection for matches. A 75-second client check covers missed events. Manual refresh rechecks the server immediately and shares the same upstream rate limit. Standings are the last published round. Scores come from game outcomes and team outcomes, since match status alone may lag. The countdown is an estimate.

## Deployment

Kiln follows `kiln.yaml` from main and supplies both connection URLs. Check `/api/health` for the last successful upstream check and source update. Status `cached` means the last good event is still available, while HTTP 503 means there is no usable snapshot. Look for the snapshot-saved log with both stores true. If the source changes, test the parser against a public event response before deploying changes. Keep identifiers as strings throughout routing and rendering.

Use `pnpm build` to assign a single release ID to the client and server. The server announces it on each new score stream connection. Visible tabs also check `/api/health` every minute and on return. A confirmed build change reloads the tab after a pause in activity. The URL keeps the current round and player or match. Session storage carries filters, sort order, expanded lists, schedule and bracket selections, and scroll position across the reload. Normal score changes never initiate a reload.

The public site and player/match previews use Riot artwork. Credits are in `public/art/credits.txt`. This fan project is unaffiliated with Riot. See [Riot’s Riftbound policies](https://developer.riotgames.com/policies/riftbound) for registration and use restrictions. This repository does not establish a license or permission for automated data ingestion.

### Domain cutover

The primary site is `https://riftline.gg`. Before rollout, check that Kiln can provision the apex, `www.riftline.gg` and `riftbound.qdev.gg` with TLS. Confirm mail delivery to `contact@riftline.gg` separately. The web routes do not provision an inbox.

- Keep the existing Umami website ID. Edit its Domain to `riftline.gg` at cutover. Verify a new pageview and a pre-cutover date range on the same dashboard. Historical hostname values stay as recorded.
- Check that an old tournament link redirects directly to the apex with a permanent 308, retains the round and match ID, and returns 200 at the destination. The old host, www alias and old route patterns all use 308 with a one-hour cache lifetime. Keep the old host online while old links circulate.
- Verify the canonical URL and social image on an event, a player and a Legend matchup. Submit `https://riftline.gg/sitemap.xml` to search consoles after the new site is live.
- Follows and recent events are origin-local browser data. No browser preferences are sent between domains. The old domain in calendar UIDs preserves existing reminder identities.

## Link previews

The page and the 1200 × 480 social image share one presentation model. The player card uses the size of the published standings for its rank denominator. Its last match can be newer than that ranking. Table counts exclude byes, and bracket previews stay provisional until elimination pairings arrive. Following links show public roster counts only.

Use the copy-link icon on player and match details to share a score revision. The page continues to show current results. The revision in the URL lets a newly shared link get a fresh preview when scores change. Previously posted embeds may stay cached by the chat platform.

The server draws with Barlow Condensed, Inter and a small [Noto Sans SC character subset](https://fonts.google.com/noto/specimen/Noto+Sans+SC) for event names. See `public/fonts/OFL.txt` for its license.
