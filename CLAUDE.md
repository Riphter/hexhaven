# Hexhaven — instructions for Claude

Read this file first. It is short on purpose. Do **not** read whole source files: they are big
(ui.js ~280 KB, engine.js ~210 KB). Find the right spot, then read only those lines.

## The owner
- The owner (Riph) does not code. Explain results in plain language, no jargon, no code in replies
  unless asked. Keep replies short: what changed, what to try, one next step.
- Use sensible defaults instead of asking. Ask first (pitch ideas, get feedback) only for big
  redesigns, or when the owner asks for feedback before building.
- Game rules the owner cares about: the game must work well on phones; it stays long (barter only
  until the Town's bank); AI villagers follow the same rules as players (no cheating).

## What the game is
A browser village game (1–10 players, hex map, seasons, 10 classes, AI villagers). Plain HTML + JS,
no build step, no libraries. Open `index.html` in a browser to play. Saves live in the browser
(localStorage). Full current rules: `docs/RULES.md`.

## Files
| File | What is in it |
| --- | --- |
| `index.html` | Page skeleton and **all CSS** (phone layout under `@media (max-width:760px)`) |
| `js/content.js` | **All data and numbers** (`C.*`): items, recipes, classes, buildings, every tuning value |
| `js/engine.js` | **All rules** (`E.*` helpers, `A.*` actions). `Engine.apply(state, action, now)`; `resolveSeason` runs the season end; `E.migrate` upgrades old saves |
| `js/ai.js` | AI villagers. `AI.run(state)` after every action; `takeTurn` is one AI's season |
| `js/store.js` | Saving (localStorage; cloud save only when hosted as a claude.ai artifact) |
| `js/ui.js` | Everything drawn. Sends actions only, never changes state itself |
| `docs/RULES.md` | Current game rules per system (the reference, keep it up to date) |
| `docs/CODEMAP.md` | Which functions and constants belong to which system |
| `docs/IDEAS.md` | Ideas not built yet |
| `docs/design-history.md` | Old design doc / changelog. Archive: don't read unless digging into history |
| `dev/` | Test tools (see below) |

## How to find code (cheap)
1. `docs/CODEMAP.md` → names for the system you need.
2. `node dev/where.js <word>` → file and line of every definition containing that word.
   `node dev/where.js` alone prints each file's section outline.
3. `grep -n` for uses, then read ~50–150 lines around them.

## How the code works
- Every player click is an action `{type, pid, ...}` handled by `A.<type>` in engine.js via `E.apply`.
  Actions check, then change state; a thrown error = refused with a message.
- Randomness comes from the world seed (`E.makeRng`), so the same action always gives the same result.
- New state fields need a default in `E.migrate` so old saves keep working.
- UI: `render()` redraws from state. Popups: set `modal` to a string, `renderModal` draws it. Clicks
  are handled by `data-*` attributes in one delegated listener (search `data-` in the events section).
- Shared UI pieces: `card(title, sub, actions, cls, icon)`, `tileRow(tiles, 'compact'|'compact four')`,
  `shead(icon, title)`, `fold(id, icon, title, hint, body)`, `ilink(item)`, icon maps `IEMO SKEMO PEMO MEMO TEMO GEMO`.

## UI rule (every screen)
Show the key fact first (a number, a verdict, a button). Anything longer than a line or two goes
behind a tap: use `fold(...)` with a short hint on the right ("8 of 8 unlocked"). Long system
explanations go in the `?` help popups. No intro paragraphs at the top of tabs. Test on phone width.

## After every change
1. `npm test` (syntax check of every file + `dev/smoke.js`, about 10 seconds). Must pass.
2. Small change: that is enough. UI change: `node dev/mksave.js` then `python3 dev/shots.py <tab:sub>`
   and look at the PC and phone screenshots. Balance change or big feature: also `node dev/sim.js`.
   No long balance simulations unless asked or the change is a big feature.
3. Update `docs/RULES.md` (the section for that system; keep it current, not a changelog) and
   `docs/CODEMAP.md` if you added a system or moved things. Add new ideas to `docs/IDEAS.md`.
4. Commit with a plain-language message ("Millbrook sells salt 10% cheaper"), then push.
   The live game on GitHub Pages updates by itself a minute after the push.

## Dev tools (`dev/`)
| Command | What it does |
| --- | --- |
| `npm test` | Syntax check + smoke test (also runs on GitHub after every push) |
| `node dev/where.js [word]` | Code finder |
| `node dev/sim.js` | Balance sim: eras, wealth and idle by class, market gaps (`SEEDS=a,b S=60`) |
| `node dev/health.js` | Quick 28-season check of AI villagers |
| `CL=hunter node dev/why.js` | Why one class sits idle |
| `node dev/static.js` | Value per AP of every gather spot and recipe |
| `node dev/mksave.js` | Test save in `dev/out/` (edit its tweak section to set up a screen) |
| `python3 dev/shots.py [tab:sub]` | PC + phone screenshots into `dev/out/`, prints page errors |
| `python3 dev/sheet.py out.png a.png b.png` | Joins screenshots side by side |
Screenshots need `pip install playwright` and `playwright install chromium` once.
