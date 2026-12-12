# PAST SELF

> Every gem you grab summons your past self, replaying your exact moves. Don't touch it.

**Play:** https://mr-grj.github.io/past-self/

A one-thumb arcade game where **your own history is the enemy**. Each gem you collect opens a rift at
the origin, and a ghost of you steps out and replays your whole run, move for move. The better you
play, the more of your past selves fill the arena.

- **Controls:** hold the left or right half of the screen (or ← / →, A / D) to steer. Release to go straight.
- **Gems ◆:** grab them in the first half of their timer to keep a chain going (×2 … ×10 multiplier). If the timer runs out, the gem turns into a ghost anyway.
- **Near misses:** brush past a ghost without touching it for bonus points.
- **⟲ Rewind gem (purple):** erases the past self nearest to you.
- **◌ Phase gem (green):** 3.5s of passing through ghosts.
- **Daily run:** the same seed for everyone each day, with a global leaderboard.
- **Replays:** every run can be watched back or shared as a link (`…/#w=<replay>`).
- **Skins:** trail colours and ghost colours, plus limited seasonal drops.

## Run locally

```sh
npm start          # python3 -m http.server 8080  → open http://localhost:8080
npm test           # headless tests: determinism, replays, anti-tamper, collisions
npm run zip        # dist/past-self.zip for portal upload
```

Debug URL flags: `?bot=1` (autopilot plays), `&ff=20` (fast-forward 20s), `&go=over|continue`,
`?ads=mock` (fake ad overlays).

## Replays & determinism

The simulation is fully deterministic across browsers. It uses only IEEE-exact arithmetic: an
integer heading with a trig table built from a Taylor series, and no `Math.sin`, `cos` or `hypot`.
So a run is just its seed plus its per-step inputs, run-length encoded into a URL-safe string
(roughly 0.5–2 KB per minute). Anyone can re-simulate a replay and check its score.

## Daily leaderboard (Supabase free tier)

1. Create a free project at supabase.com.
2. In SQL Editor, run [`supabase/schema.sql`](supabase/schema.sql).
3. Put the project URL and the **anon** key into `src/config.js` (`supabaseUrl`, `supabaseAnonKey`).

The anon key is public by design. The table has row-level security with no policies, so the
public can only call `submit_daily` (validated, keeps each player's best) and `top_daily`
(never exposes player ids). Every entry stores its replay, and the client re-simulates each one
before showing it, so faked scores never appear on the board. The leaderboard button stays hidden
until the config is filled in.
