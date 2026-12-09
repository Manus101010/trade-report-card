# Progress

- [x] Session 1: Data spike (pushed as caf729e, kill check passed)
- [x] Session 2: Stats engine (PR #1, merged)
- [x] Session 3: Page (PR #2): wallet input, loading state, 6 tiles, /api/report
- [ ] Session 4: Share card image
- [ ] Session 5: Wallet connect, polish, deploy to Vercel (needs Manus)
- [ ] Session 6: README, screenshots, demo script

## How it works now
- `app/page.tsx` (client) calls `/api/report?wallet=&tz=`. The route (`app/api/report/route.ts`) fetches live data when COINGECKO_API_KEY and HELIUS_API_KEY are set, otherwise serves the sample wallet from fixtures and returns a friendly 503 for others.
- Live pipeline in `lib/data/fetchers.ts`: Helius swaps (5 pages), CoinGecko PnL, pricing of the 20 most recent swaps, top 100 Solana mints (coins/markets plus coins/list include_platform), SOL and BTC market_chart/range. Only the mocked network tests cover it; it has never run against the real APIs.
- `lib/data/report.ts` combines everything; `app/tiles.ts` turns it into tile copy.

## Notes for next sessions
- Session 4 (share card): build from `tilesFor(report)` so copy matches the page. @vercel/og route at `/api/card?wallet=` is the simplest path.
- Once keys are in the environment: run the live route against the sample wallet and one wallet that buys and sells, save fixtures, and check the numbers.
- The fixture wallet has no buys in its last 118 swaps, so hold time, best/worst hour and long tail show "Not enough data" for it.
- CoinGecko PnL fixture returned 100 of 116 tokens. Check whether the endpoint pages.
- Manus to do once: add the two keys to the Claude Code cloud environment, and import the repo into Vercel with the same keys.
