# Progress

- [x] Session 1: Data spike (pushed as caf729e, kill check passed)
- [x] Session 2: Stats engine (PR auto/session-2, awaiting review)
- [ ] Session 3: Page (wallet input, loading state, 6 tiles)
- [ ] Session 4: Share card image
- [ ] Session 5: Wallet connect, polish, deploy to Vercel (needs Manus)
- [ ] Session 6: README, screenshots, demo script

## Notes for Session 3
- Stats live in lib/stats (import from "@/lib/stats"). All functions are pure; fetching is still to do.
- The fixture wallet has no buys in its last 118 swaps, so hold time, best/worst hour and long tail show "not enough data" for it. A second fixture wallet that buys and sells is needed (needs API keys, so on Manus's Mac).
- CoinGecko PnL fixture returned 100 of 116 tokens. Check whether the endpoint pages.
- Long tail needs top 100 coins as Solana mint addresses (coin id to mint mapping), plus SOL and BTC market_chart/range.
