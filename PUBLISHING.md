# Publishing Past Self

Past Self ships as one ad-free web game. GitHub Pages serves the repository root of `main` at https://mr-grj.github.io/past-self/, and the same files work offline as a PWA.

## Commands

| Command | What it does |
| --- | --- |
| `npm ci && npx playwright install chromium firefox webkit` | One-time setup. Playwright is the only dependency, dev-only, never shipped. |
| `npm start` / `docker compose up` | Serve the repo on port 8080 for development. |
| `npm test` | Node: simulation, features, determinism fingerprint, stages, Drift, the truth tests for its eras, package contents. About two minutes. |
| `npm run test:browser` | Builds the web package, then runs the browser suites on Chromium. This is what CI runs. |
| `npm run test:browser:all` | The same suites on Chromium, Firefox and WebKit. |
| `npm run build` | `dist/past-self-web.zip`: the same game as GitHub Pages, ready to host anywhere. |
| `npm run release` | `npm test`, then build and run the browser suites on all three engines. |

The build is byte-for-byte reproducible (fixed timestamps, sorted entries). It stamps the service worker cache version and `config.build` with a hash of the contents, and refuses to write a package that has dev files, tests, tools, SQL, markdown, absolute paths, missing references or secret keys.

## Configuration (`src/config.js`)

| Key | Default | Notes |
| --- | --- | --- |
| `lbPollSec` | `60` | Side leaderboard refresh. It only polls while visible, not during non-daily runs. |
| `lbSideVerify` | `12` | Rows the side panel verifies by replay. The full board verifies all. |
| `tipUrl` | empty | Shows a TIP button on the menu that opens this link. Hidden when empty. |
| `supabaseUrl`, `supabaseAnonKey` | the live project | The leaderboard. The key must be a publishable key. Empty turns the leaderboard off. |
| `shareUrl` | the GitHub Pages URL | Base of shared replay and Haunt a Friend links. |

## Tests

- `tests/*.test.js` (Node, no dependencies) run in `npm test`.
- `tests/browser/` (Playwright, development only; the build refuses to package `tests/`):
  - `fingerprint.js`: the determinism hash in Node and every browser.
  - `ui.js`: gameplay, screens, leaderboard, replays, haunt, field guide, gates, perks, forks, shards, warp, hunt, volt, blackout, spare revives, the Journey (map, all 36 stages, bosses, Time Loop, prizes), missions, Drift (steering, field guide, rewards, rewind, radar, leaving it, all 40 places, the seven crossings, quests, the museum, flying from later eras, old and broken saves), kill-cam, medals, twists, records, rift skins and shapes, ships, music, songs and settings, on phone and desktop, served from the repo itself.
  - `build.js`: the packaged `dist/past-self-web.zip`, unzipped and served from its own origin. It covers the first visit, ten window sizes from 800x450 to 1920x1080, portrait and landscape phones and a tablet, 30/60/144/165 Hz, safe areas, a 6x CPU throttle, the privacy notice, and the PWA offline and update path.
- Screenshots and the unpacked build go to `dist/test-output/`, which is gitignored.
- CI (`.github/workflows/test.yml`): `npm test` and `npm run test:browser` on every push and pull request.

## Local testing

- Mock leaderboard: `?mocklb=30&me=5&lat=300`. Bot and fast-forward: `?bot=1&ff=60&go=over&seed=197&once=1`.
- Force a new item into a run: `?force=stasis|haste|echo`. Play the original rules: `?rules=1`.
- Drift: `?drift=1&place=giza`, `?drift=1&cross=hole`, `?drift=1&era=4`, and `&museum=3&found=20` for a half full museum. `&quick=1` skips the wormhole.
- Once a year, check the facts in `src/drift-eras.js` that carry a year: Jonathan, the kakapo count, Voyager.

All of these flags work only on localhost. `src/dev.js` (the mocks) is never packaged.

## Shipping an update

1. `npm run release`. It must end with `BROWSER TESTS PASSED (chromium, firefox, webkit)`.
2. Push to `main`. GitHub Pages serves the repo root. If the list of cached files changed, bump `VERSION` in `sw.js` (the packaged build stamps it automatically). Songs live in their own cache so players keep them across releases: if you replace a song under the same file name, bump the number in `MEDIA` in `sw.js`.
3. If `supabase/schema.sql` changed, apply it by hand in the Supabase SQL editor (see below).

## What to watch

- Supabase dashboard → Usage: egress, database size, API requests. Free plan quota: 5 GB egress, 500 MB database.

## Supabase

`supabase/schema.sql` is idempotent and upgrades the deployed schema in place:

- Names may be up to 20 characters on the server (the game lets players type up to 14), with a server-side name filter.
- Per-IP rate limits: 30 submits and 600 replay downloads per minute.
- `my_rank`.
- An hourly `private.prune()` that deletes leaderboard rows older than 7 days, rate-limit rows older than an hour, and quota rows older than yesterday.
- Rules by day: replays carry a rules number (1 is the original game, 2 adds stasis, haste, echo and skims, 3 adds time gates and chapters, shards, forks and daily twists, 4 adds warp gems, volt traps and rare spare revives, 5 adds perk gates, hunt gems, blackout traps and earlier powers). A daily run must use the rules of its day: rules 1 before 2026-12-18, rules 2 on 2026-12-18, rules 3 from 2026-12-19 to 2026-12-26, rules 4 from 2026-12-27 to 2027-01-02, rules 5 from 2027-01-03 (`private.rules_for`). The same dates are `RULES2_DAY` to `RULES5_DAY` in `src/sim.js`, and `npm test` fails if they differ. Deploy the client and apply this schema on or before the cutover day. If the release slips, move the date in both places first. After the cutover, the server refuses daily runs from cached old clients, so every board is played under one set of rules. Twists need nothing on the server: they come from the daily number, and the replay's daily number and day already pin them.

Old clients keep working: every existing function keeps its signature, and `my_daily` stays. The new client falls back to `my_daily` until `my_rank` exists, so the order of deploys does not matter.

The 7-day deletion only affects the server copy of daily boards. Nothing reads older days: the boards show today and yesterday, and submissions are only accepted for those two days. Personal bests, stats, missions and your best daily replay live in the player's save. Replay and Haunt a Friend links carry the whole replay in the URL. None of these touch the database.

### Applying it (Supabase dashboard, about 5 minutes)

1. **Enable the scheduler:** Database → Extensions → enable `pg_cron`. This is optional but recommended. Without it, pruning still runs on about 1% of submissions.
2. **Back up:** SQL editor → paste `supabase/backup.sql` → Run. It copies `daily_scores` and `names` into a private `backup` schema, and re-running never overwrites that copy. It prints the live and backed-up row counts, which should be equal.
3. **Migrate:** paste `supabase/schema.sql` → Run.
4. **Verify:** paste `supabase/verify.sql` → Run. Every `result` should match `expected`. Then run `select private.prune();` once, and rerun the verify script: the old-row counts go to 0. An hour later, "last scheduled prune" should say `succeeded`.
5. **Check the rate limit uses the real client IP:** from a terminal, send three requests that claim different IPs:

   ```sh
   for ip in 203.0.113.1 203.0.113.2 203.0.113.3; do
     curl -s -o /dev/null -w "%{http_code}\n" -X POST "https://jbengufwbvlqefhoikbk.supabase.co/rest/v1/rpc/daily_replays" \
       -H "apikey: sb_publishable_Mk7qKzXiKsiqPFbe4GBCJw_ih_FT37c" -H "Content-Type: application/json" \
       -H "X-Forwarded-For: $ip" -H "X-Real-IP: $ip" -d '{"p_day":"2026-12-12","p_rids":["probe"]}'
   done
   ```

   Then run in SQL: `select ip_hash, hits from private.rate where fn = 'replays' and bucket > now() - interval '5 minutes';`
   - One row with `hits = 3`: the limit keys on the real connection.
   - Three rows: those headers are spoofable on this project, so the limit can be bypassed. The rest of the migration is still safe, but the key order in `private.client_ip_hash()` needs adjusting.
   - No rows: no IP header reaches Postgres, and the limit is inactive. It fails open, so the game is unaffected.
6. **Play a daily run** on the live site and check it ranks.

### Rolling back

1. SQL editor: paste the previous schema, `git show 8a90a63:supabase/schema.sql`, → Run. This restores the old function bodies.
2. Paste `supabase/rollback.sql` → Run. It unschedules the job and drops `my_rank`, the helpers, the rate table and the new index.
3. Optionally, restore rows that pruning removed:

   ```sql
   insert into public.daily_scores (day, player, name, score, gems, time_s, replay, created_at)
   select day, player, name, score, gems, time_s, replay, created_at from backup.daily_scores_pre_launch
   on conflict (day, player) do nothing;
   ```

4. When happy, drop the backup: `drop schema backup cascade;`

The 20-character name constraint stays after a rollback: it only allows more, and names saved in the meantime stay valid.

Tested locally on Supabase's own Postgres 17.12 image (non-superuser `postgres`, pg_cron 1.6.4) and on Postgres 16. The full cycle passed:

- the deployed schema with data, backup, migration, verification
- old and new client calls
- two real pg_cron runs removing 6,000 rows older than 7 days while keeping recent ones
- re-running the migration, rollback, old client after rollback, restore, and migrating again

### Security model

RLS is on, tables are not readable by `anon`, and all access goes through `security definer` RPCs with an empty `search_path`. The browser key is the publishable key. The server checks that a replay belongs to the day, carries the claimed score and is plausible. It cannot re-simulate, so every displayed row is re-simulated in the browser and fakes are hidden. Server-side re-simulation (an Edge Function running `src/sim.js`) is deferred until abuse appears. Until then, clean up by hand:

```sql
delete from public.daily_scores where day = current_date and name = 'Spammer';
delete from private.names where key = private.name_key('Spammer');
update public.daily_scores set name = 'Player' || left(player::text, 4) where name = 'RudeName';
```

### Cost estimate

Measured: the top-60 board is about 6 KB, replays are about 2 KB per minute of play (assume 4 KB for a top run). Assumptions per gameplay:

- 40% of sessions see the desktop side board: 5 polls, plus verifying 12 replays once per device per day.
- 10% open the full board: 50 replays once per device per day.
- 3% submit a daily run.

That is about 35 KB of egress per gameplay. Database rows: about 3% of a day's gameplays submit, kept 7 days, about 4.5 KB each.

| Monthly gameplays | Egress | Database | Plan |
| --- | --- | --- | --- |
| 10,000 | ~0.35 GB | ~0.3 MB | Free |
| 100,000 | ~3.5 GB | ~3 MB | Free (70% of the 5 GB egress quota) |
| 1,000,000 | ~35 GB | ~30 MB | Pro, $25/month (250 GB egress included) |
| 10,000,000 | ~350 GB | ~320 MB | Pro, ~$34/month (+100 GB at $0.09), maybe Small compute (+$5 after the $10 credit) |

Prices from supabase.com/pricing on 12 Dec 2026. Free plan projects pause after a week without traffic, and going over a Free quota can restrict the project (including HTTP 402 on every API call). The game treats that as "Leaderboard offline" and stays fully playable. Upgrade to Pro once egress passes about 60% of the quota, and keep the Pro spend cap on (the default), so an abuse spike stops the leaderboard instead of growing the bill.

## Privacy, content, licensing

- Data collected:
  - a random player ID, the chosen name, scores and replays: public, about 7 days
  - a salted IP hash for rate limiting: up to 2 days, enforced by the hourly prune
  - Supabase's own short-lived request logs
- No ads, no analytics, no tracking.
- Where players see the notice: the menu's "Privacy" link (only where the leaderboard runs), the settings screen, a one-line notice on the game over screen until the first leaderboard submission, and `privacy.html`.
- Content is PEGI 12 safe. Leaderboard names are filtered server-side.
- No third-party code ships in the game. Third-party assets are eight songs, two sound layers, five rift sprites and eight ships (all CC0), 45 icons from game-icons.net (CC BY 3.0, so their authors must stay credited) and the Oxanium font (OFL 1.1), listed with sources and hashes in `CREDITS.txt`. The repo is public, so only add assets whose licence allows redistributing the raw file. Playwright (Apache-2.0) is a development tool only.
- The repository has no LICENSE file, which means all rights reserved by default. The source is public, so consider adding an explicit "All rights reserved" notice to make ownership clear if a clone appears.
