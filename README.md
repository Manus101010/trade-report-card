# Trading Report Card

Paste or connect a Solana wallet and get a trader's report card: six tiles, one risk line and a shareable image. Data only, no advice.

Entry for the CoinGecko API x Superteam "Long Tail" Solana hackathon, Trading & Financial Markets track.

Data by CoinGecko API.

![Report for the sample wallet](docs/screenshots/1-report.png)

## What it shows

| Tile | How it is worked out |
| --- | --- |
| Execution vs market | Each recent swap's price compared with the pool's minute candle at that moment. Average % better or worse than market. Swaps with no candle nearby are marked "not enough data" and left out. |
| Win rate | Share of tokens with a realised result that closed in profit. |
| Average win vs average loss | Realised profit per winning token vs realised loss per losing token. |
| Typical hold time | Median time between a buy and the matching sell (first in, first out). |
| Best and worst hour | Average return on positions opened in each hour of the day, in the viewer's local time. |
| Long tail vs majors | Average return on positions in tokens outside the CoinGecko top 100, next to SOL and BTC over the same holding periods. |
| Risk line | Largest single token share of traded volume. |

Below the tiles is a 1200x675 share card (PNG) you can download or link to.

![Share card](docs/screenshots/2-share-card.png)

## How CoinGecko API is used

All market data comes from the CoinGecko Pro API (`https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`).

| Endpoint | Used for |
| --- | --- |
| `GET /onchain/wallets/{address}/pnl?networks=solana` | Per token average buy and sell, trade counts, realised and unrealised PnL. Drives win rate, average win vs loss and the risk line. |
| `GET /onchain/networks/solana/tokens/{address}/pools` | Finds each token's main pool, matching the quote token (SOL or USDC) of the swap. |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/minute` | The minute candle around each swap, for execution quality. |
| `GET /coins/markets` and `GET /coins/list?include_platform=true` | The top 100 coins and their Solana mint addresses, to split long tail tokens from majors. |
| `GET /coins/{id}/market_chart/range` | SOL and BTC prices over the same periods as each closed position. |

Responses are cached (Next.js fetch revalidation: minutes for wallet data, a day for pools, candles and the top 100 list).

## How Solana is used

- Swaps come from Helius (`/v0/addresses/{address}/transactions?type=SWAP`). Many routers (Titan, OKX, Meteora, Pump) leave the parsed swap event empty, so each swap is rebuilt from token transfers and the wallet's net native SOL change, counting only transactions where the wallet itself sent or received.
- Wallet connect uses `@solana/wallet-adapter-react` with Wallet Standard, so Phantom, Solflare and Backpack appear without extra adapters. It is read only: the app takes the public address and never asks you to sign anything.

![Connect wallet](docs/screenshots/3-connect-wallet.png)

## Run it locally

```bash
npm install
cp .env.example .env.local   # then fill in COINGECKO_API_KEY and HELIUS_API_KEY
npm run dev                  # http://localhost:3000
npm test                     # unit tests for every stats function
```

Without keys the app still runs: "Try a sample wallet" loads a saved fixture wallet, and other wallets get a friendly message. Keys live only in `.env.local`, which is gitignored.

To deploy, import the repo into Vercel and add the same two environment variables.

## Code map

- `lib/stats/` pure functions for the six tiles and the risk line, with tests in `lib/stats/__tests__`
- `lib/data/` live fetchers (Helius, CoinGecko), report assembly and fixture loader
- `app/page.tsx` the one page; `app/api/report` JSON report; `app/api/card` share card PNG
- `fixtures/` saved API responses for the sample wallet
- `spike/` the first day data spike script

## Built during the hackathon (from 1 Dec 2026)

Everything in this repo was built from 1 Dec 2026:

1. Data spike: fetched one wallet's swaps and PnL, priced swaps against minute candles (7 of 10 within 0.5% of the candle close), saved fixtures.
2. Stats engine: pure, tested functions for all six tiles and the risk line.
3. Page: wallet input, loading state, six tiles.
4. Share card image via `next/og`.
5. Wallet connect and polish.
6. README, screenshots and demo script.

## Limits

- Only the most recent swaps are priced against minute candles, to keep API calls down.
- The saved sample data holds 100 of the wallet's 116 tokens, and the 16 missing ones have the lowest results. The report says so: the win rate reads "At most" and the average loss reads "incomplete". With live keys the app pages through all tokens.
- Hold time, best hour and long tail need matched buys and sells. The sample wallet has no buys in its recent history, so those tiles show "Not enough data" for it.

Mobile view:

<img src="docs/screenshots/4-mobile.png" width="300" alt="Mobile view">

Data by CoinGecko API. Not financial advice.
