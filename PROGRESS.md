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
- Fix run 10 Dec (auto/fix-pnl-paging): the PnL endpoint pages (`page`, `per_page` up to 300, sorted by realised PnL desc). Page 1 alone dropped the biggest losers, which is why the sample shows "$33.5K vs <$1". `walletPnl()` now asks for per_page=300 and pages until `total_tokens` is reached (max 5 pages), with mocked tests. The committed fixture still has only 100 of 116 tokens, so the sample tiles still undercount losses until the fixture is refetched with keys. Paging params come from the CoinGecko docs and have not been tried live.
- Fix run 11 Dec (auto/fix-hour-tie): best and worst hour now shows "Not enough data" when every qualifying hour has the same average, instead of naming one hour as both. Test added (42 tests). Keys still not set.
- Fix run 11 Dec evening (auto/fix-ata-rent): `parseSwap` now nets out token account rent (about 0.002 SOL moved into a new token account on a first buy, returned when a sell closes it) by adding back the native change of the wallet's own non wSOL token accounts. Before, a small SOL buy of a new token looked about 2% dearer, and a USDC buy that opened a token account was dropped (two quote assets moved). 3 tests added (45 tests). The fixture has no rent events, so fixture numbers are unchanged; check on a buying wallet once keys are set.
- Fix run 12 Dec (auto/fix-pnl-page-size): `walletPnl()` stopped after page 1 whenever a page held fewer than 300 rows. The fixture shows the server sent 100 rows with total_tokens 116, so if the server caps per_page at 100 the earlier fix still dropped the losers. It now pages until total_tokens is reached, dedupes rows by address, and stops if a page adds nothing new (server ignoring `page`). 2 tests added (47 tests). Still untested live.
- Fix run 12 Dec afternoon (auto/fix-helius-continue): with `type=SWAP`, Helius answers a stretch of history that has no swaps with an error (status 404) naming the signature to continue from, rather than an empty page. Before, that made the whole report fail with "Could not load this wallet" for wallets whose recent activity is mostly non swaps. `heliusSwaps()` now follows that signature and keeps paging (each retry counts as one of the 5 pages); any other error still fails. 2 tests added (49 tests). The error wording comes from Helius docs and community reports, not a live call; check once keys are set.
- Fix run 12 Dec evening (auto/fix-ratio-wording): when average losses were bigger than average wins, the win vs loss tile said "Wins average 0.0 times the size of losses". It now says "Losses average N times the size of wins" (capped at "over 100 times"). `usd()` now picks its unit after rounding, so 999,990 shows "$1.0M" instead of "$1000.0K". 2 tests added (51 tests). Keys still not set.
- Fix run 13 Dec (auto/fix-quote-assets): the CoinGecko PnL list includes quote assets as tokens (the fixture has a USDT row, +$2.62, counted as a win). SOL, USDC and USDT are the money the wallet trades with, and the rest of the report already treats them that way, so `tradedTokens()` now drops them before win rate, average win vs loss, the risk line and the token count. Left in, a wallet that swaps SOL and USDC a lot would show USDC or SOL as its "largest single token". Sample now reads 81 of 91 wins (89%), $34.0K vs <$1, 99 tokens. 2 tests added (53 tests). Report, card and mobile screenshots retaken. Keys still not set.
- Fix run 13 Dec evening (auto/fix-execution-rounding): the execution tile showed "0.00% worse" when the average was a tiny negative number (and "0.00% better" for exactly zero). Anything under 0.005% either way now reads "In line with market"; sample value unchanged. 2 tests added (55 tests). Keys still not set.
- Fix run 13 Dec afternoon (auto/fix-count-wording): percentages (win rate, risk line) only read 0% or 100% when exact, so 199 wins of 200 shows 99% rather than 100%. Tile details now say "1 token", "1 recent swap", "1 closed position" instead of "1 tokens" and so on. Sample values unchanged (screenshots still valid). 2 tests added (57 tests). Keys still not set.
- Not changed, worth knowing: a token bought with SOL and sold for USDC (or the reverse) is not matched into a closed lot, because lots are matched per token and quote asset. Matters only for hold time, best hour and long tail; check on a live buying wallet before changing.
- Live data still needs COINGECKO_API_KEY and HELIUS_API_KEY in the cloud environment (not set on 9 or 10 Dec runs). Once set: run the live route against the sample wallet and one wallet that buys and sells, save fixtures, check numbers, and retake screenshots if a wallet fills every tile.
- The fixture wallet has no buys in its last 118 swaps, so hold time, best/worst hour and long tail show "Not enough data" for it.
- Once keys are set: refetch `fixtures/DrCGQYmx-cg-pnl.json` with all pages (expect 116 tokens), update the fixture test numbers, and retake the report screenshot.

## MANUS: to submit
1. Add the two keys to the Claude Code cloud environment, and import the repo into Vercel with the same keys (gives the live link).
2. Click Connect once on the live site with Phantom or Solflare and check the report loads.
3. Record the demo video from `docs/demo-script.md` (under 3 min).
4. Submit the form: live link, repo link, video, screenshots from `docs/screenshots/`.
