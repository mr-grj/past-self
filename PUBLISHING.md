# Publishing Past Self

One codebase, four packages. The standalone site stays ad-free; portal builds differ only by a generated `src/config.js`, a looser CSP and the missing PWA files.

## Commands

| Command | What it does |
| --- | --- |
| `npm start` / `docker compose up` | Serve the repo on port 8080 for development. |
| `npm test` | Simulation, feature, determinism fingerprint, platform/ad state machine and package tests. |
| `npm run build` | All four packages into `dist/`. |
| `npm run build:web` | `dist/past-self-web.zip`: the standalone PWA, same as GitHub Pages. |
| `npm run build:crazygames:basic` | `dist/past-self-crazygames-basic.zip`: CrazyGames SDK, ads off. |
| `npm run build:crazygames:full` | `dist/past-self-crazygames-full.zip`: CrazyGames SDK, ads on. |
| `npm run build:poki` | `dist/past-self-poki.zip`: Poki SDK, ads on, leaderboard off. |
| `npm run release` | `npm test`, then every package. |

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

## Local testing

- Mock ads on the dev server: `http://localhost:8080/?ads=mock`. Add `&adres=ok|error|unfilled|adblock|hang|nostart|dup|late` to simulate outcomes.
- Mock leaderboard: `?mocklb=30&me=5&lat=300`. Bot and fast-forward: `?bot=1&ff=60&go=over&seed=197&once=1`.
- Real SDKs: serve a built package from 127.0.0.1, e.g. `unzip -o dist/past-self-crazygames-full.zip -d /tmp/cg && python3 -m http.server -d /tmp/cg 9000`, then open `http://127.0.0.1:9000/`. The CrazyGames SDK runs in its local mode there: overlay instead of real ads, a demo user. CrazyGames' own test flags work: `?muteAudio=true`, `?user_response=user1|logged_out`. Poki's SDK can be checked the same way with the Poki zip, or in the Poki Inspector.
- The dev server's strict CSP blocks third-party SDKs on purpose, so portal behaviour is tested from the built packages.

All of these flags work only on localhost. `src/dev.js` (the mocks) is never packaged.

## CrazyGames

Portal: https://developer.crazygames.com · Docs: https://docs.crazygames.com/requirements/intro/

### Basic Launch (now)

1. Create a developer account and click "Submit a game".
2. Engine: HTML5. Upload `dist/past-self-crazygames-basic.zip`.
3. Orientation: both (the arena is portrait and letterboxes in landscape). Mobile: yes.
4. Progress save: select the **Data module** toggle. The build saves through it. If it is not enabled, the game falls back to localStorage, but players then lose cross-device saves and you would have to migrate later.
5. Covers: `publish/crazygames/cover-landscape-1920x1080.png`, `cover-portrait-800x1200.png`, `cover-square-800x800.png`.
6. Videos: `publish/crazygames/preview-landscape-1920x1080.mp4` and `preview-portrait-1080x1620.mp4` (17.8s plus a 0.5s cover frame, 60 fps, H.264, no audio).
7. Description, controls, tags: `publish/metadata.md`.
8. Preview it in the portal's preview tool before submitting: start a run, pause with P, die, play again, share, and check the menu at the default embed size.

Basic Launch lasts 7 to 21 days (at least 7 days and 500 plays). It scores average playtime, day-1 retention, conversion (visits that play at least a minute) and cover CTR. Updates during Basic Launch are auto-approved.

### Full Launch (when invited)

1. Upload `dist/past-self-crazygames-full.zip` as an update to the same game. Saves carry over, since both builds use the Data module.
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
- Three gameplay screenshots: `publish/poki/screenshot-1.png`, `-2.png`, `-3.png` (each under 5 MiB).
- Description and "why it fits Poki": `publish/metadata.md`.
- Engine: custom. Already released elsewhere: yes (GitHub Pages; and CrazyGames if you launch there first).

Before Poki QA, upload `dist/past-self-poki.zip` to the Poki Inspector (https://inspector.poki.dev/) and check the event log: `gameLoadingFinished` once, `gameplayStart` on the first input, `stop → commercialBreak → start` around PLAY AGAIN and RESUME, and no events during breaks. The square thumbnail without text is `publish/poki/thumbnail-1024.png`. Poki also requires an animated thumbnail before a global release; the portrait preview video is a starting point.

The leaderboard is off in the Poki build because Poki blocks external requests. To turn it on, request a CSP exception for `*.supabase.co` in Poki for Developers (they need the hosted privacy notice, https://mr-grj.github.io/past-self/privacy.html), then set `supabaseUrl` and `supabaseAnonKey` in the `poki` target in `tools/build.js`.

**Commercial terms.** Poki's preferred deal is web exclusive: on the open web the game may appear only on Poki (default term 5 years), which would rule out CrazyGames and probably the GitHub Pages version. Their non-exclusive option is a one-time license fee. Do not sign an exclusive deal while CrazyGames is live unless that is the plan, and get the exact wording about your own website in writing. CrazyGames Basic and Full Launch are non-exclusive.

## Shipping an update

1. `npm run release`, which must end with `BUILD TESTS PASSED` and four `built dist/...` lines.
2. Standalone: push to `main` (GitHub Pages serves the repo root). If an offline cached file list changed, bump `VERSION` in `sw.js`. The packaged web build stamps it automatically.
3. CrazyGames: developer portal → your game → upload the new zip → preview → submit. During Basic Launch updates are auto-approved; after Full Launch they go through QA.
4. Poki: upload the zip in Poki for Developers once you have an agreement.

## What to watch

- CrazyGames developer dashboard: average playtime, day-1 retention, conversion, CTR during Basic Launch; then revenue, ad impressions per gameplay and eCPM after Full Launch.
- Supabase dashboard → Usage: egress, database size, API requests. Free plan quota: 5 GB egress, 500 MB database.

## Supabase

Apply `supabase/schema.sql` in the Supabase SQL editor. It is idempotent and upgrades the deployed schema in place:

- Names may be up to 20 characters, for CrazyGames usernames.
- Server-side name filter.
- Per-IP rate limits: 30 submits and 600 replay downloads per minute.
- `my_rank`.
- Automatic pruning of leaderboard rows older than 7 days.

The new client also works against the old schema, falling back to `my_daily`, so the order of deploys does not matter.

Security model: RLS is on, tables are not readable by `anon`, and all access goes through `security definer` RPCs with an empty `search_path`. The browser key is the publishable key. The server checks that a replay belongs to the day, carries the claimed score and is plausible. It cannot re-simulate, so every displayed row is re-simulated in the browser and fakes are hidden. If someone floods the top with fake runs, the fix is an Edge Function that runs `src/sim.js` on submit: one invocation per submission, 500k free a month. Until then, clean up by hand:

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

- Data collected: a random player ID, the chosen name, scores and replays (public, about 7 days), and a salted IP hash kept up to 2 days for rate limiting. The in-game settings screen and `privacy.html` say exactly this. No analytics, no ads on the standalone build. The portals' own policies cover their ads.
- Content is PEGI 12 safe. Leaderboard names are filtered server-side.
- No third-party code or assets ship in the game: system fonts, WebAudio-generated sound, original SVG and canvas art. `tools/fonts/Nunito-Italic.ttf` (SIL OFL, licence beside it) is used only to render the covers.
- The repository has no LICENSE file, which means all rights reserved by default. That is fine for commercial use, but the source is public. Consider adding an explicit "All rights reserved" notice so portals can see who owns it if a clone appears.

## Outstanding manual steps

These cannot be done or verified locally:

- Developer accounts (CrazyGames, Poki).
- The CrazyGames preview and QA, with real ad fill, real adblock and real login.
- Poki Inspector.
- Applying `supabase/schema.sql`.
- Choosing categories and tags from the portal's own lists.
- A Poki animated thumbnail.
