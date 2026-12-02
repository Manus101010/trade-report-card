# Trading Report Card (Long Tail hackathon entry)

## What this is
A web app: paste or connect a Solana wallet, get a trader's report card. Entry for the CoinGecko API x Superteam "Long Tail" Solana hackathon, Trading & Financial Markets track. Deadline 15 Dec 2026 23:59 UTC. Built from 1 Dec 2026.

## Scope (do not add anything else)
Six tiles plus one shareable report card image:
1. Execution quality: each swap price vs the pool's minute candle at that moment (average % better or worse than market)
2. Win rate
3. Average win vs average loss
4. Typical hold time
5. Best and worst hour of day to trade (user's local time)
6. Long tail vs majors: tokens outside the CoinGecko top 100 vs SOL and BTC over the same periods
Plus one risk line: largest single token share of volume.
OUT of scope: exchange CSVs, Hyperliquid, user accounts, payments, AI commentary.

## Data sources
- CoinGecko Pro API (base https://pro-api.coingecko.com/api/v3, header x-cg-pro-api-key, Analyst plan)
  - GET /onchain/wallets/{address}/pnl?networks=solana (per token avg buy/sell, counts, realised and unrealised PnL)
  - GET /onchain/networks/solana/pools/{pool}/ohlcv/minute (max 1000 candles per call, page with before_timestamp)
  - GET /onchain/networks/solana/tokens/{address}/pools (find a token's main pool)
  - /coins/markets for top 100 list; /coins/{id}/market_chart/range for SOL and BTC
- Helius free tier: GET /v0/addresses/{address}/transactions?type=SWAP (100 per page, page with before)
- Cache responses on disk during development to save API calls.

## Stack
Next.js (App Router) + TypeScript + Tailwind, deployed on Vercel. Solana wallet connect via @solana/wallet-adapter-react. Share card via @vercel/og or html-to-image.

## Rules
- Data only. No buy/sell suggestions, no signals, no "you should". Show "Data by CoinGecko API" wherever data appears.
- Keys live only in .env.local (gitignored). Commit .env.example with blank values. Never print keys.
- Numbers must be correct: unit test the stats functions with a fixture wallet.
- Plain English labels. No em or en dashes in UI copy.
- Keep it small: one page, six tiles, one card.

## Sessions (one job per session)
1. Data spike: fetch one wallet's swaps (Helius) and PnL (CoinGecko), price 10 swaps against minute candles. Save fixtures. KILL CHECK by Sun 7 Dec.
2. Stats engine: pure functions for the 6 tiles + risk line, with tests.
3. Page: wallet input, loading state, 6 tiles.
4. Share card image.
5. Wallet connect, polish, deploy to Vercel.
6. README (setup, How CoinGecko API is used, How Solana is used, what was built from 1 Dec), screenshots, demo script.

## Submission checklist
Live link, public GitHub repo, demo video under 3 min, README, .env.example, 2 to 4 screenshots, attribution visible.

## Spike findings (Session 1, 2 Dec 2026)
Kill check passed on wallet DrCGQYmx… (116 PnL tokens, 118 swaps): 7 of 10 swaps priced, all within 0.5% of the minute candle close.
- The transfer fallback is required. Titan, OKX, Meteora and Pump leave `events.swap` empty, so derive each swap from `tokenTransfers` and `nativeTransfers`.
- Only count swaps where the wallet itself is a party (sender or receiver in the transfers). Helius returns any transaction that mentions an address, which includes fee recipients and pools.
- Use the wallet's net native SOL change (`accountData` nativeBalanceChange, plus the fee if it paid) and ignore wSOL token legs. Summing both double counts when Jupiter wraps or unwraps wSOL.
- Quote assets seen are SOL and USDC. Match the pool whose quote token equals the swap's quote asset.
- Minute candles only exist for minutes with trades. If no candle is found near a swap, mark it "not enough data" and leave it out of the average.
- `networks` is required on the PnL endpoint. Wallets that never traded return HTTP 200 with zero tokens.
- Not yet tested: buys, wallets that hold wSOL long term, long histories (paging beyond 3 pages).
- Run the spike with `node --env-file=.env.local spike/run.mjs <wallet>`. Never `source` .env.local in a shell, it prints keys on errors.
