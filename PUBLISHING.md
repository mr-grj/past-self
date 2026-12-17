# Publishing Past Self

One codebase, four packages. The standalone site stays ad-free; portal builds differ only by a generated `src/config.js`, a looser CSP and the missing PWA files.

## Commands

| Command | What it does |
| --- | --- |
| `npm ci && npx playwright install chromium firefox webkit` | One-time setup. Playwright is the only dependency, dev-only, never shipped. |
| `npm start` / `docker compose up` | Serve the repo on port 8080 for development. |
| `npm test` | Node: simulation, features, determinism fingerprint, platform/ad state machine, package contents. About 5s. |
| `npm run test:browser` | Builds the packages, then runs the browser suites on Chromium. This is what CI runs. |
| `npm run test:browser:all` | The same suites on Chromium, Firefox and WebKit. |
| `npm run build` | All four packages into `dist/`. |
| `npm run build:web` | `dist/past-self-web.zip`: the standalone PWA, same as GitHub Pages. |
| `npm run build:crazygames:basic` | `dist/past-self-crazygames-basic.zip`: CrazyGames SDK, ads off. |
| `npm run build:crazygames:full` | `dist/past-self-crazygames-full.zip`: CrazyGames SDK, ads on. |
| `npm run build:poki` | `dist/past-self-poki.zip`: Poki SDK, ads on, leaderboard off. |
| `npm run assets` | Regenerates covers, Poki screenshots and preview videos into `dist/submission/` (needs `ffmpeg`, about 5 minutes; the video step prints one line per cut). |
| `npm run assets:compare` | Builds `dist/submission/compare/` (thumbnail sheet, video frames, `index.html` with both videos side by side) from `dist/submission/original/` and the current assets. |
| `npm run release` | `npm test`, then build every package and run the browser suites on all three engines. |

Each command rewrites only its own zip. Builds are byte-for-byte reproducible (fixed timestamps, sorted entries), and the build refuses to write a package that has dev files, absolute paths, missing references, PWA files on a portal, ads in the web or Basic build, or secret keys.

## The builds

| | web | crazygames-basic | crazygames-full | poki |
| --- | --- | --- | --- | --- |
| SDK loaded | none | CrazyGames v3 | CrazyGames v3 | Poki v2 |
| Ads | never | never | interstitial + rewarded | interstitial + rewarded |
| Progress | localStorage | CrazyGames Data module | CrazyGames Data module | localStorage |
| Leaderboard | yes | yes | yes | off until Poki approves the domain |
| Share links | `mr-grj.github.io/#w=` | CrazyGames invite link | CrazyGames invite link | Poki shareable URL |
| Service worker, manifest | yes | no | no | no |
| CSP | strict, `script-src 'self'` | `object-src`, `base-uri`, `form-action` only | same | same |

Portal CSP exception: the portal SDKs inject their own ad scripts, frames and network calls from domains we do not control, so a `script-src`/`connect-src` allow-list would silently break ads. Portal builds keep `object-src 'none'; base-uri 'none'; form-action 'none'` and the game never renders untrusted HTML (names are escaped and limited to `[A-Za-z0-9 _.-]`).

The platform is chosen only by the build config. Hostnames and referrers are never used, so the GitHub Pages game can never load an ad SDK, even inside a portal iframe.

## Configuration (`src/config.js`)

| Key | Default | Notes |
| --- | --- | --- |
| `platform` | `web` | `web`, `crazygames`, `poki`. |
| `ads` | `false` | Monetization on. Only takes effect with an SDK that initialised. |
| `rewardedDouble` | `true` | Optional ×2 coins on the game over screen (needs `doubleMinCoins`, default 10). |
| `rewardedShopCoins` | `true` | +60 coins in the shop, 5 a day. |
| `rewardedRevive` | `false` | Ad-gated revive in normal runs. Off: CrazyGames forbids an ad offer on every death, and revive is free everywhere else. Daily runs always keep the free revive so the shared leaderboard stays fair. |
| `interstitialEvery` | `3` | Runs between interstitials. Poki build: 1 (Poki paces ads itself). |
| `interstitialMinGapSec` | `180` | Matches CrazyGames' 3 minute midgame cooldown. Poki: 0. |
| `interstitialFirstAfterSec` | `180` | Seconds of actual play in a session before the first interstitial. Poki: 0. |
| `interstitialOnResume` | `false` | Poki: `true` (their event order is stop, commercialBreak, start on unpause). |
| `lbPollSec` | `60` | Side leaderboard refresh. It only polls while visible, not during non-daily runs. |
| `lbSideVerify` | `12` | Rows the side panel verifies by replay. The full board verifies all. |
| `adTimeouts` | load 8s, init 8s, start 10s, cap 150s | See "Ad safety" below. |

Interstitials only ever play when the player presses PLAY AGAIN (or, on Poki, RESUME). Never during a run, on menu navigation, during a replay or after a rewarded ad (a rewarded ad resets the counters, so two ads never chain).

### Ad safety

Every request settles exactly once. If `adStarted` has not arrived after 10s, the request fails and the game is released. If it starts later, the game blocks input and mutes again until that ad ends. A started ad that never reports back is released after 150s. Rewards are granted only on `adStarted` followed by `adFinished` (CrazyGames) or `rewardedBreak` resolving `true` (Poki). `adError`, timeouts, cancellations, duplicate callbacks and a missing or blocked SDK never grant anything. While an ad is pending, a full-screen veil blocks pointer input and the keyboard handler ignores keys. Audio is muted on `adStarted` and restored on settle. Gameplay events are never sent while an ad is active, and `gameplayStart`/`gameplayStop` are de-duplicated. On CrazyGames, focus loss pauses the game without `gameplayStop`, as their docs ask.

## Tests

- `tests/*.test.js` (Node, no dependencies) run in `npm test`.
- `tests/browser/` (Playwright, development only; the build refuses to package `tests/`):
  - `fingerprint.js`: the determinism hash in Node and every browser.
  - `ui.js`: 29 scenarios × phone and desktop on the repo itself.
  - `packages.js`: 46 scenarios. Each `dist/*.zip` is unzipped and served from its own origin, with the SDK URLs answered by `tests/browser/mocks/`. It covers:
    - lifecycle events and every rewarded outcome
    - ad blocker and interstitial pacing
    - Basic to Full save migration, Data module outages, guest login and account switching
    - auto-username, muteAudio and invite links
    - a blocked SDK, Poki
    - all ten CrazyGames embed sizes, mobile, safe areas
    - 30/60/144/165 Hz, a 6× CPU throttle
    - the privacy notice
    - the PWA offline and update path
- Screenshots and unpacked packages go to `dist/test-output/`, which is gitignored.
- CI (`.github/workflows/test.yml`): `npm test` and `npm run test:browser` on every push and pull request.

## Local testing

- Mock ads on the dev server: `http://localhost:8080/?ads=mock`. Add `&adres=ok|error|unfilled|adblock|hang|nostart|dup|late` to simulate outcomes.
- Mock leaderboard: `?mocklb=30&me=5&lat=300`. Bot and fast-forward: `?bot=1&ff=60&go=over&seed=197&once=1`.
- Real SDKs: serve a built package from 127.0.0.1, e.g. `unzip -o dist/past-self-crazygames-full.zip -d /tmp/cg && python3 -m http.server -d /tmp/cg 9000`, then open `http://127.0.0.1:9000/`. The CrazyGames SDK runs in its local mode there: overlay instead of real ads, a demo user. CrazyGames' own test flags work: `?muteAudio=true`, `?user_response=user1|logged_out`. Poki's SDK can be checked the same way with the Poki zip, or in the Poki Inspector.
- The dev server's strict CSP blocks third-party SDKs on purpose, so portal behaviour is tested from the built packages.

All of these flags work only on localhost. `src/dev.js` (the mocks) is never packaged.

## CrazyGames

Portal: https://developer.crazygames.com · Docs: https://docs.crazygames.com/requirements/intro/

### Promotional assets

Everything is rendered from the real simulation, so nothing in the covers or videos is staged by hand.

- **Covers** (`tools/press.js`, driven by `tools/assets/covers.js`): a single frame from bot run seed 247592081 at step 2670, pinned in `covers.js`. It shows the player diving between three of its past selves toward a fresh gem, with nothing touching. Sprites are drawn 1.35× larger than in game and the camera is zoomed in, so the action reads at 100 to 200 px wide. The player, gem and nearby ghosts stay out of the top-left corner (badges) and the bottom 12 to 14% (hover labels). Run `SCENE=search node tools/assets/covers.js` to search for a new scene.
- **Videos** (`tools/assets/video.js`): four hard cuts from one real-time bot run (seed 9984). There is no fast-forward between frames: each cut starts by fast-forwarding the simulation, then records at 60 fps.

  | Video time | Run time | What happens |
  | --- | --- | --- |
  | 0 to 0.5s | | The static cover |
  | 0.5 to 4s | 0 to 3.5s | The first gem; PAST YOU #1 steps out of the rift and replays the path |
  | 4 to 9s | 16 to 21s | ×7 to ×10 chains, 6 to 9 ghosts |
  | 9 to 16s | 27 to 34s | ×10 CHAIN +100, two rewind pickups (ERASED), a CLOSE! graze, 10 to 11 ghosts |
  | 16 to 19.1s | 46.7 to 49.8s | 13 ghosts, then the crash |

  Override the cuts with `SEED=... CUTS='[[from,secs],...]'`.
- **Landscape framing:** the arena is portrait, so a straight landscape capture uses about a third of the frame. The landscape video instead records a tall viewport and takes a 16:9 window that pans vertically with the player, keeping the gem and, in the first cut, the spawn rift in view. The full arena width (both walls) is always visible and the arena fills about two thirds of the frame, about 2× the original size. Nothing is stretched. The cost: at any moment about 45% of the arena's height is off screen. The real HUD is moved down with the window. The portrait video is a straight capture.
- **Originals for A/B tests:** `dist/submission/original/` holds the first set of covers and videos. `dist/` is not in git; to rebuild them, check out commit `d053c23` in a worktree and run `npm run assets` there. `npm run assets:compare` turns both sets into `dist/submission/compare/`.

### Basic Launch (now)

1. Create a developer account and click "Submit a game".
2. Engine: HTML5. Upload `dist/past-self-crazygames-basic.zip`.
3. Orientation: both (the arena is portrait and letterboxes in landscape). Mobile: yes.
4. Progress save: **"Yes, using the Data Module from the CrazyGames SDK"**, for this build and for Full Launch later. Without it the SDK throws `dataModuleDisabled`, and the game falls back to local storage on that device only. Signed-in players would then lose cross-device saves, and a later switch could not move a signed-in player's local save into their account.
5. Covers: `dist/submission/crazygames/cover-landscape-1920x1080.png`, `cover-portrait-800x1200.png`, `cover-square-800x800.png`.
6. Videos: `dist/submission/crazygames/preview-landscape-1920x1080.mp4` and `preview-portrait-1080x1620.mp4`. 19.1s, 60 fps, H.264, no audio, 5 to 7 MB. See "Promotional assets" above for what they show.
7. Description, controls, tags: `publish/metadata.md`.
8. Preview tool (crazygames.com/preview), Basic checks:
   1. First visit (private window, logged out): it lands straight in the arena, and one tap or arrow key starts the run.
   2. P pauses and Space resumes. Escape also pauses but leaves fullscreen.
   3. Die, PLAY AGAIN, die again. No ad, no ×2 button, no free-coins button, no ad-blocker note.
   4. Reload. Coins, skins and settings are still there, which proves the Data module is enabled. A "data module write failed" warning in the console means the toggle is off.
   5. Log in. The page reloads into the account. Play the daily: the leaderboard uses your CrazyGames username, and the public-name notice shows once.
   6. Share. You get a crazygames.com link with `czy_invite_params`. Open it in another window and it should start the replay. This last step can only be confirmed on CrazyGames.
   7. Menu → Privacy opens the notice in settings.
   8. Check the menu, a run and the game over screen at the default embed size, in fullscreen, and on a phone.

Basic Launch lasts 7 to 21 days (at least 7 days and 500 plays). It scores average playtime, day-1 retention, conversion (visits that play at least a minute) and cover CTR. Updates during Basic Launch are auto-approved.

### Full Launch (when invited)

1. Upload `dist/past-self-crazygames-full.zip` as an update to the same game, keeping the same Data Module progress-save setting. Saves carry over untouched: both builds read and write the same `pastself.v1` key, and the migration test checks a full Basic save (coins, skins, missions, stats, settings, daily replay, player ID) byte for byte across the upgrade, for guests and signed-in players.
2. In the preview tool, check:
   - The first interstitial comes after at least 3 minutes of play, on PLAY AGAIN only.
   - The ×2 video plays, pays once, and is hidden after use.
   - With an ad blocker, the ×2 button is gone and the shop shows the ad-blocker note.
   - The game stays muted when CrazyGames mutes audio.
   - When logged in, the leaderboard uses the CrazyGames username without asking.
   - Logging in mid-session reloads into the account's progress.
   - Share produces a crazygames.com link that opens the replay.
3. Invite links carry the replay code (up to 4000 characters, about two minutes of play). Longer runs share as text only. Confirm the link opens correctly in the preview.

### Progress and identity

- Logged-in players: the Data module syncs their save across devices. The random leaderboard player ID lives inside the save, so it follows the account.
- Guests: the Data module keeps a local guest save, and CrazyGames moves it to the account on first login if the account has no save.
- A save left in plain localStorage (e.g. from a session where the SDK was blocked) is copied into the Data module only for a guest, and only if it has more games played than the cloud save. A logged-in account is never overwritten from the device.
- Switching accounts reloads the page (CrazyGames does this), so each account sees only its own save.
- Leaderboard names: a logged-in player is named after their CrazyGames username automatically. If that name is taken, the name field is prefilled so they can tweak it. Guests type a name as before.

## Poki

Apply at https://developers.poki.com/share. You need:

- Playable link: https://mr-grj.github.io/past-self/ (ad-free standalone, no login).
- Three gameplay screenshots: `dist/submission/poki/screenshot-1.png`, `-2.png`, `-3.png` (each under 5 MiB).
- Description and "why it fits Poki": `publish/metadata.md`.
- Engine: custom. Already released elsewhere: yes (GitHub Pages; and CrazyGames if you launch there first).

Before Poki QA, upload `dist/past-self-poki.zip` to the Poki Inspector (https://inspector.poki.dev/) and check the event log: `gameLoadingFinished` once, `gameplayStart` on the first input, `stop → commercialBreak → start` around PLAY AGAIN and RESUME, and no events during breaks. The square thumbnail without text is `dist/submission/poki/thumbnail-1024.png`. Poki also requires an animated thumbnail before a global release; the portrait preview video is a starting point.

The leaderboard is off in the Poki build because Poki blocks external requests. To turn it on, request a CSP exception for `*.supabase.co` in Poki for Developers (they need the hosted privacy notice, https://mr-grj.github.io/past-self/privacy.html), then set `supabaseUrl` and `supabaseAnonKey` in the `poki` target in `tools/build.js`.

**Commercial terms.** Poki's preferred deal is web exclusive: on the open web the game may appear only on Poki (default term 5 years), which would rule out CrazyGames and probably the GitHub Pages version. Their non-exclusive option is a one-time license fee. Do not sign an exclusive deal while CrazyGames is live unless that is the plan, and get the exact wording about your own website in writing. CrazyGames Basic and Full Launch are non-exclusive.

## Shipping an update

1. `npm run release`. It must end with `BROWSER TESTS PASSED (chromium, firefox, webkit)`.
2. Standalone: push to `main` (GitHub Pages serves the repo root). If an offline cached file list changed, bump `VERSION` in `sw.js`. The packaged web build stamps it automatically.
3. CrazyGames: developer portal → your game → upload the new zip → preview → submit. During Basic Launch updates are auto-approved; after Full Launch they go through QA.
4. Poki: upload the zip in Poki for Developers once you have an agreement.

## What to watch

- CrazyGames developer dashboard: average playtime, day-1 retention, conversion, CTR during Basic Launch; then revenue, ad impressions per gameplay and eCPM after Full Launch.
- Supabase dashboard → Usage: egress, database size, API requests. Free plan quota: 5 GB egress, 500 MB database.

## Supabase

`supabase/schema.sql` is idempotent and upgrades the deployed schema in place:

- Names may be up to 20 characters (for CrazyGames usernames), with a server-side name filter.
- Per-IP rate limits: 30 submits and 600 replay downloads per minute.
- `my_rank`.
- An hourly `private.prune()` that deletes leaderboard rows older than 7 days, rate-limit rows older than an hour, and quota rows older than yesterday.
- Rules by day: replays now carry a rules number (1 is the original game, 2 adds stasis, haste, echo and skims). A daily run must use the rules of its day: rules 1 before 2026-12-18, rules 2 from then on (`private.rules_for`). The same date is `RULES2_DAY` in `src/sim.js`, and `npm test` fails if the two differ. Deploy the client and apply this schema on or before that day. If the release slips, move the date in both places first. After the cutover, the server refuses daily runs from cached old clients, so every board is played under one set of rules.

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
  - a random player ID, the chosen name (the CrazyGames username when signed in), scores and replays: public, about 7 days
  - a salted IP hash for rate limiting: up to 2 days, enforced by the hourly prune
  - Supabase's own short-lived request logs
- No analytics, and no ads on the standalone build. The portals' own policies cover their ads.
- Where players see the notice: the menu's "Privacy" link (only where the leaderboard runs), the settings screen, a one-line notice on the game over screen until the first leaderboard submission, and `privacy.html`. This is the simple, non-blocking notice CrazyGames recommends when a game collects data beyond SDK events.
- Content is PEGI 12 safe. Leaderboard names are filtered server-side.
- No third-party code or assets ship in the game: system fonts, WebAudio-generated sound, original SVG and canvas art. `tools/fonts/Nunito-Italic.ttf` (SIL OFL 1.1, licence file beside it, as the OFL requires) is used only to render the covers; OFL places no conditions on images made with it. Playwright (Apache-2.0) and ffmpeg are development tools only.
- The repository has no LICENSE file, which means all rights reserved by default. That is fine for commercial use, but the source is public. Consider adding an explicit "All rights reserved" notice so portals can see who owns it if a clone appears.

## Outstanding manual steps

These cannot be done or verified locally:

- Developer accounts (CrazyGames, Poki).
- The CrazyGames preview and QA, with real ad fill, real adblock and real login.
- Poki Inspector.
- Applying `supabase/schema.sql` and checking the rate-limit headers (step 5 above).
- Choosing categories and tags from the portal's own lists.
- A Poki animated thumbnail.
