# PAST SELF

> Every gem you grab summons your past self. Don't touch it.

**[▶ Play in your browser](https://mr-grj.github.io/past-self/)** · no install, no account, one thumb.

An arcade game where the enemy is you. Every gem opens a rift, and a ghost of you steps out to replay
your entire run, move for move. Play well and the arena fills up with your greatest hits. Play badly
and it fills up anyway.

## How to play

- **Steer:** hold the left or right half of the screen (or ← → / A D). Let go to fly straight.
- **◆ Gems:** grab them in the first half of their timer to chain up to ×10. Wait too long and the
  gem turns into a ghost anyway. Procrastination has consequences.
- **Near misses:** brush past a ghost for bonus points. Brushing *into* one ends the run.
- **⟲ Rewind (purple):** erases the past self nearest to you. If only life worked like that.
- **◌ Phase (green):** 3.5 s of flying through ghosts, and each one still counts as a near miss.

## Features

- **Daily challenge:** one level for everyone, every day, with a global leaderboard.
- **Replays:** watch any run back or share it as a link (`…/#w=<replay>`).
- **Skins:** trail and ghost colours, plus limited seasonal drops.

## Fair by design

The simulation is fully deterministic: integer headings, a Taylor-series trig table, no `Math.sin`.
A run is just a seed plus its inputs, run-length encoded into a URL (about 0.5–2 KB per minute), and
it replays bit-identically in Chrome, Firefox and Safari. Every leaderboard score is re-simulated in
your browser before it's shown. You can't fake your past. You can only outrun it.

## Run locally

`npm start` (or `docker compose up`) serves it on port 8080, and `npm test` runs the simulation tests.
