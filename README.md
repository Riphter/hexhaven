# Hexhaven

A turn-based village game for 1–10 players in the browser. Everyone starts as a nobody in a small
village on a hex map and grows themselves and the village together, with AI villagers filling the trades
nobody plays. Seasons, 10 classes, crafting, trade, raids, a council and more.

**Play:** open `index.html` in a browser, or the GitHub Pages link once it is switched on (see below).

## Working on the game with Claude Code
Open this repository in Claude Code and describe what you want in plain words, for example:

> Make Millbrook sell salt 10% cheaper.
> Add a fishing perk at level 20 that gives an extra fish sometimes.
> The Town tab looks crowded on my phone, tidy it up.

Claude reads `CLAUDE.md` automatically, finds the right code, makes the change, runs the tests,
updates the docs and saves it (a "commit"). Every commit is an undo point: you can always say
"undo the last change".

Tips that save usage:
- Put several changes in one message.
- For small tweaks say "no screenshots, no simulations".
- Be specific ("10% cheaper" rather than "rebalance").
- Start a new chat for each new feature or batch.

## What's where
| Path | What |
| --- | --- |
| `index.html` | The page and all styles |
| `js/` | The game: `content.js` (data and numbers), `engine.js` (rules), `ai.js` (AI villagers), `store.js` (saves), `ui.js` (screens) |
| `docs/RULES.md` | How the game works now |
| `docs/CODEMAP.md` | Which code belongs to which system |
| `docs/IDEAS.md` | Ideas not built yet |
| `docs/design-history.md` | The original design document and changelog (archive) |
| `dev/` | Test tools: quick test, balance simulation, screenshots |
| `CLAUDE.md` | Instructions Claude reads before working |

## One-time setup on GitHub
1. Upload this folder to a new repository (see the step-by-step in the chat where it was prepared).
2. **Publish the game:** repository **Settings → Pages → Source: GitHub Actions**. After the next
   change (or Actions → publish → Run workflow) the game is live at
   `https://<your-username>.github.io/<repository-name>/`. Every later change goes live by itself.
3. The green tick / red cross next to each change on GitHub shows whether the quick test passed.

**Saves:** the game saves in your browser, per web address. To bring a save from the old claude.ai
version: open the old claude.ai version, Menu → **Copy save**; then on the new page, Menu → **Load save** and paste it.
