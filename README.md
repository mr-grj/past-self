# PAST SELF

> Every gem you grab summons your past self. Don't touch it.

**[▶ Play in your browser](https://mr-grj.github.io/past-self/)** · no install, no account, one thumb.

An arcade game where the enemy is you. Every gem opens a rift, and a ghost of you steps out to replay
your entire run, move for move. Play well and the arena fills up with your greatest hits. Play badly
and it fills up anyway.

## How to play

- **Steer:** hold the left or right half of the screen (or ← → / A D). Let go to fly straight. Prefer a joystick? Turn it on in settings (gear, top right), then drag anywhere toward where you want to go.
- **◆ Gems:** grab them in the first half of their timer to chain up to ×10. Wait too long and the
  gem turns into a ghost anyway. Procrastination has consequences.
- **Near misses:** brush past a ghost for bonus points. Brushing *into* one ends the run.
- **⟲ Rewind (purple):** erases the past self nearest to you. If only life worked like that.
- **◌ Phase (green):** 3.5 s of flying through ghosts, and each one still counts as a near miss.
- **Hunt (pink):** for 4 s it is your turn. Fly into your past selves to catch them.
- **Gates:** two rings, two perks. Fly through one, keep it for the run, and start a new chapter without your old ghosts.

## Features

- **Drift:** an endless flight to the right, up and down only. It starts calm and stays as calm as you do: the path you fly lies ahead of you again a stretch later, and every gem you took on it sends a past self back along it. A hit rewinds time and lets you try again, until your lights run out. Travel from the age of fossils to the end of time, and see your whole flight drawn as one line.
- **Journey:** 35 short stages across seven eras, each with a bronze, silver and gold target, and rules of their own: live walls, one miss, against the clock. Every era ends in a boss fight against your own earlier rounds. Beat it to open the next era and win something coins can't buy. After the last one comes the Time Loop, which has no end.
- **Daily challenge:** one level for everyone, every day, with a global leaderboard.
- **Race your best:** on the daily, today's best run flies alongside you as a harmless outline, with a live ahead or behind count.
- **Your nemesis:** the game remembers which Past You keeps getting you. Outlast it for bonus coins.
- **Your form:** a sparkline of your last 20 runs in the records, with an honest one-line trend.
- **Eras:** every second you survive moves you from Fossil to the End of Time, reskinning the arena and bringing new stages, ships and songs.
- **Haunt a friend:** open a shared run and play inside it. Their whole path becomes a ghost you have to outlive.
  Haunt runs share as one link with both runs inside (`…/#h=<theirs>.<yours>`) and never touch the leaderboard.
- **Replays:** watch any run back or share it as a link (`…/#w=<replay>`).
- **Music that listens to you:** it opens up as your multiplier climbs, sinks during stasis, and plays backwards while the kill-cam shows what got you.
- **Customise:** ships, trail and ghost colours, rift colours and shapes, songs, plus limited seasonal drops.

Songs, the font, the icons and a few effects come from generous people: see [CREDITS.txt](CREDITS.txt).

## Fair by design

The simulation is fully deterministic: integer headings, a Taylor-series trig table, no `Math.sin`.
A run is just a seed plus its inputs, run-length encoded into a URL (about 0.5–2 KB per minute), and
it replays bit-identically in Chrome, Firefox and Safari. Every leaderboard score is re-simulated in
your browser before it's shown. You can't fake your past. You can only outrun it.

## Run locally

`npm start` (or `docker compose up`) serves it on port 8080. `npm test` runs the simulation, feature and build tests,
including a determinism fingerprint that every engine has to match bit for bit; `npm run test:browser` adds the Playwright
suites. `npm run build` packs the game into `dist/past-self-web.zip`; [PUBLISHING.md](PUBLISHING.md)
has the rest. [Privacy](https://mr-grj.github.io/past-self/privacy.html).
