# Progress

- [x] Session 1: Data spike (pushed as caf729e, kill check passed)
- [x] Session 2: Stats engine (PR #1, merged)
- [x] Session 3: Page (PR #2): wallet input, loading state, 6 tiles, /api/report
- [x] Session 4: Share card image (PR #3): `/api/card` PNG via next/og, preview, download and copy link on the page
- [ ] Session 5: Wallet connect, polish, deploy to Vercel (needs Manus)
- [ ] Session 6: README, screenshots, demo script

## How it works now
- `app/page.tsx` (client) calls `/api/report?wallet=&tz=`. The route (`app/api/report/route.ts`) fetches live data when COINGECKO_API_KEY and HELIUS_API_KEY are set, otherwise serves the sample wallet from fixtures and returns a friendly 503 for others.
- Live pipeline in `lib/data/fetchers.ts`: Helius swaps (5 pages), CoinGecko PnL, pricing of the 20 most recent swaps, top 100 Solana mints (coins/markets plus coins/list include_platform), SOL and BTC market_chart/range. Only the mocked network tests cover it; it has never run against the real APIs.
- `lib/data/report.ts` combines everything; `app/tiles.ts` turns it into tile copy.
- `lib/data/get.ts` `getReport()` is the single loader for both `/api/report` and `/api/card`, so the card and page always use the same data path.
- `app/card.ts` `cardFor()` builds card copy from `tilesFor()`; `app/api/card/route.tsx` renders a 1200x675 PNG (next/og, built into Next, no extra dependency). Cached 5 minutes. For a live wallet the card route rebuilds the report, so it costs a second set of API calls (Next fetch revalidate caching should absorb most of them).

## Notes for next sessions
- Session 5 (next): wallet connect with @solana/wallet-adapter-react (Phantom, Solflare). On connect, fill the input with the public key and load the report. Wrap providers in a client component in layout. Test headless what can be tested (button renders, no console errors, sample flow still works). Record that Manus must click Connect once on the live site. Polish: card tile values longer than about 26 characters may wrap; check with a live wallet that has data in every tile. Vercel deploys via its GitHub integration if Manus linked it.
- Live data still needs COINGECKO_API_KEY and HELIUS_API_KEY in the cloud environment (not set on 9 Dec run). Once keys are in the environment: run the live route against the sample wallet and one wallet that buys and sells, save fixtures, and check the numbers.
- The fixture wallet has no buys in its last 118 swaps, so hold time, best/worst hour and long tail show "Not enough data" for it.
- CoinGecko PnL fixture returned 100 of 116 tokens. Check whether the endpoint pages.
- Manus to do once: add the two keys to the Claude Code cloud environment, and import the repo into Vercel with the same keys.
