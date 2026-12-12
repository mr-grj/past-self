# PAST SELF

> Every gem you grab summons your past self, replaying your exact moves. Don't touch it.

A one-thumb arcade game where **your own history is the enemy**. Each gem you collect opens a rift at
the origin, and a ghost of you steps out and replays your whole run, move for move. The better you
play, the more of your past selves fill the arena. Every run is different because the level is built
from *you*.

- **Controls:** hold the left or right half of the screen (or ← / →, A / D) to steer. Release to go straight.
- **Gems ◆:** grab them in the first half of their timer to keep a chain going (×2 … ×10 multiplier). If the timer runs out, the gem turns into a ghost anyway ("TOO SLOW!").
- **Near misses:** brush past a ghost without touching it for bonus points.
- **⟲ Rewind gem (purple):** erases the past self nearest to you.
- **◌ Phase gem (green):** 3.5s of passing through ghosts.
- **Daily run:** the same seed for everyone each day, with a shareable result.

## Why it's addictive (by design)

| Hook | How |
|---|---|
| Instant retry | Runs last 15–60s. Space/tap restarts with no loading. |
| "That was MY fault" | Every death is caused by your own earlier path, never by randomness. |
| Pitch ladder | Each chained gem plays one note higher on a pentatonic scale. |
| Near-miss rewards | Risky play earns points, a whoosh and a little screen shake. |
| Continue offer | Shows how close you are to your best ("12 away from your best"). |
| Meta progression | Coins → 9 skins, 3 rotating missions that scale up, daily streak bonus. |
| Social | Daily seed + Wordle-style share text. |

## Run locally

```sh
npm start          # python3 -m http.server 8080  → open http://localhost:8080
npm test           # headless sim tests (determinism, collisions, bot playthroughs)
npm run zip        # dist/past-self.zip for portal upload
```

No build step and no dependencies. Plain HTML/CSS/JS with a canvas renderer and synthesized
WebAudio sound, so there are no art or audio assets to license.

Debug URL flags: `?bot=1` (autopilot plays), `&ff=20` (fast-forward 20s), `&go=over|continue`,
`?ads=mock` (fake ad overlays to test the monetization flow).

## Monetization ($0 cost)

All revenue comes from free revenue-share channels. There are no upfront costs and no paid services.

1. **Web game portals (main revenue).** They host the game, bring the traffic and share ad revenue.
   - **CrazyGames:** free developer portal, upload the zip. The SDK is already integrated (`src/ads.js`) and auto-detected by hostname.
   - **Poki:** apply through their developer page (selective). The SDK is already integrated and auto-detected.
2. **Rewarded ads** (players opt in, which gives the best eCPM and keeps players happy):
   - Revive once per run (clears nearby ghosts)
   - Double coins after a run
   - +60 coins in the shop (5/day)
3. **Interstitials:** at most every 3rd game-over and ≥ 90s apart (`src/config.js`).
4. **Own site (GitHub Pages, free):** ad-free PWA. Rewarded buttons still grant the reward, so the game is never broken. Add an optional Ko-fi tip link via `tipUrl` in `src/config.js`.
5. **itch.io:** upload the zip as "pay what you want" (free + optional tips).

Without an ad network every reward is free, so the game never punishes players who don't see ads.

## Files

```
index.html          UI screens + HUD
style.css           neon look
src/config.js       ad provider, interstitial pacing, tip/share URLs
src/sim.js          deterministic fixed-step simulation (also runs in Node)
src/render.js       canvas rendering, particles, shake
src/audio.js        synthesized SFX
src/ads.js          CrazyGames / Poki / mock / none adapter
src/storage.js      save data, skins, missions, streaks
src/main.js         game flow, input, screens
sw.js               offline cache (self-hosted build only)
tests/sim.test.js   headless tests
```

## Ideas for v2

- Global daily leaderboard (free tier: Supabase or Firebase)
- "Watch my run" replays shared as URL-encoded input logs (the sim is deterministic, so a run is just its inputs)
- Seasonal skins and a ghost-colour shop
