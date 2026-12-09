# Progress

- [x] Session 1: Data spike (pushed as caf729e, kill check passed)
- [x] Session 2: Stats engine (PR #1, merged)
- [x] Session 3: Page (PR #2): wallet input, loading state, 6 tiles, /api/report
- [x] Session 4: Share card image (PR #3): `/api/card` PNG via next/og, preview, download and copy link on the page
- [x] Session 5: Wallet connect and polish (PR #4). Deploy happens through Vercel GitHub integration once Manus links it
- [x] Session 6: README, screenshots, demo script (PR #5). All six sessions done

## How it works now
- `app/page.tsx` (client) calls `/api/report?wallet=&tz=`. The route (`app/api/report/route.ts`) fetches live data when COINGECKO_API_KEY and HELIUS_API_KEY are set, otherwise serves the sample wallet from fixtures and returns a friendly 503 for others.
- Live pipeline in `lib/data/fetchers.ts`: Helius swaps (5 pages), CoinGecko PnL, pricing of the 20 most recent swaps, top 100 Solana mints (coins/markets plus coins/list include_platform), SOL and BTC market_chart/range. Only the mocked network tests cover it; it has never run against the real APIs.
- `lib/data/report.ts` combines everything; `app/tiles.ts` turns it into tile copy.
- `lib/data/get.ts` `getReport()` is the single loader for both `/api/report` and `/api/card`, so the card and page always use the same data path.
- Wallet connect: `app/providers.tsx` wraps the app in Connection, Wallet and WalletModal providers (Wallet Standard, so Phantom, Solflare, Backpack appear without adapters; wallets=[], autoConnect off; read only, nothing is signed). `ConnectButton` in `app/page.tsx` opens the modal; on connect the address fills the input and the report loads once.
- react and react-dom are pinned to the exact same version (19.3.1). The wallet adapter pulled react forward and a mismatch breaks `next build`; keep them in step.
- `app/card.ts` `cardFor()` builds card copy from `tilesFor()`; `app/api/card/route.tsx` renders a 1200x675 PNG (next/og, built into Next, no extra dependency). Cached 5 minutes. For a live wallet the card route rebuilds the report, so it costs a second set of API calls (Next fetch revalidate caching should absorb most of them).

## Notes for next sessions
- All sessions are done. Later runs: fixes and polish within CLAUDE.md scope only.
- Session 6 added README.md, `docs/screenshots/` (report, share card, connect modal, mobile; taken with Playwright against `next start`, sample wallet) and `docs/demo-script.md` (about 2:50).
- Session 6 headless check: sample flow shows 6 tiles, wallet modal opens, `/api/card` returns a PNG, no console errors.
- Worth checking: sample wallet shows "$33.5K vs <$1" for average win vs average loss. Average loss under $1 may be real (82 of 92 winners) but deserves a look against the PnL fixture.
- Live data still needs COINGECKO_API_KEY and HELIUS_API_KEY in the cloud environment (not set on 9 or 10 Dec runs). Once set: run the live route against the sample wallet and one wallet that buys and sells, save fixtures, check numbers, and retake screenshots if a wallet fills every tile.
- The fixture wallet has no buys in its last 118 swaps, so hold time, best/worst hour and long tail show "Not enough data" for it.
- CoinGecko PnL fixture returned 100 of 116 tokens. Check whether the endpoint pages.

## MANUS: to submit
1. Add the two keys to the Claude Code cloud environment, and import the repo into Vercel with the same keys (gives the live link).
2. Click Connect once on the live site with Phantom or Solflare and check the report loads.
3. Make the GitHub repo public.
4. Record the demo video from `docs/demo-script.md` (under 3 min).
5. Submit the form: live link, repo link, video, screenshots from `docs/screenshots/`.
