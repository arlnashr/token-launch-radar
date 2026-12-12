# Token Launch Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/arlnashr/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/arlnashr/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

An entry for make.fun's **token-radar-01** bounty ("Build the best token launch radar").

The program reads the sealed DefiLlama snapshot at `/input/snapshot.json`, ranks every
pre-token protocol it can defend ranking by an implied launch value, and writes a static,
fully offline dashboard that shows the board, a detail view per protocol, filters, and a
concrete farm plan for every row.

## Run it

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

Node.js 22.18+, standard library only, no network. The program runs deterministically:
two runs write byte-identical output. It writes `board.json`, `data.js`, `dashboard/`,
`screenshots/` and `dossier.json` (via `buildDossier` from `vendor/makefun-board.ts`,
the kit's library, shipped byte for byte) into the output directory.

## The board

- **Coverage.** All 40 watchlist protocols, plus every other rankable pre-token protocol
  in the snapshot (158 more, 198 rows total). A protocol is pre-token when its record
  carries no token (no market cap, no CoinGecko id, no symbol). Rankable early protocols
  must also not be a wrapped, staked or bridged product of a token that already trades,
  not an exchange product, and not a versioned pool — the watchlist rule's exclusions,
  applied to the whole board. Live-token protocols are shown separately at the market's
  own market caps, never ranked against model values.
- **The model (radar-2).** `implied = TVL × categoryMultiple × growthMult × maturityMult × reachMult`,
  computed only from the snapshot's own figures, with every multiplier written on the row:
  - `categoryMultiple` — what one TVL dollar of that kind of protocol is worth as a token
    (chain 0.85, derivatives 0.60, DEX 0.55, lending/CDP 0.45, RWA 0.40, yield 0.35,
    curators/allocators 0.30, stablecoins 0.25, default 0.32), matched as a whole word so
    "Onchain Capital Allocator" prices as an allocator, not as a chain.
  - `growthMult` — `1 + clamp(change_7d, −50, 100)/100 × 0.60`: one week of momentum, damped.
  - `maturityMult` — `0.55 + 0.45 × √(min(age_days, 1460)/1460)`: a long record with no
    token is a launch candidate; unknown age counts as 365 days.
  - `reachMult` — `1 + 0.04 × min(chains − 1, 5)`: distribution reach of a launch.
  No protocol name is ever special-cased, and the dashboard recomputes each value live
  (`impliedOf` in `dashboard/app.js`) and shows the check against `board.json`.
- **Farm plans.** Seven steps per protocol, derived from its category, chains, TVL and
  age: wallet setup, the category's core action, a second-chain or second-session step,
  a weekly qualifying action, a hold period, a points-page check, and a farm log with an
  exit rule — each with a dollar cost and a time.

## The dashboard

`dashboard/` is three files (index.html, app.css, app.js; 29 KB total, well under the
dossier's 64 KB text cap): a dark radar theme, a sortable and filterable board (search,
category, chain, minimum TVL, watchlist-only), a per-protocol detail panel with the full
model breakdown and farm plan, a Live tokens tab, and a methodology section. It renders
with no network. The three screenshots in `screenshots/` are the board, Gauntlet's detail
view, and the board filtered to Dexs, rendered from this dashboard at 1440×900.

## Layout

- `main.ts` — the entry program (Node 22, standard library only).
- `lib/model.ts` — snapshot parsing, the radar-2 value model, farm plans, board checks.
- `vendor/makefun-board.ts` — the kit's dossier library, byte for byte.
- `dashboard/` — the static page. `screenshots/` — its three judged views.
- `LICENSE` — MIT, from the kit's starter.

An implied value is this board's own claim about what a token would be worth if the
protocol's record stayed as it is; it predicts neither that a token will be issued nor when.
