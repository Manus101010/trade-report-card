# Demo video script (target 2:30, hard limit 3:00)

Record the live site in a desktop browser at 1280 wide, with Phantom or Solflare installed. Keep the cursor slow. Times are cumulative.

## 0:00 to 0:20 The hook
Screen: home page.
Say: "This is Trading Report Card. Paste or connect any Solana wallet and you get a report card on how it actually trades. Not what it holds: how well it executes. Everything here is data only, no advice, and the market data is from the CoinGecko API."

## 0:20 to 0:45 Connect a wallet
Screen: click "Connect wallet", pick Phantom, approve.
Say: "Wallet connect is read only. It takes your public address and never asks you to sign anything. The report starts loading straight away."
(If your own wallet has little history, use "Try a sample wallet" here instead and say so.)

## 0:45 to 1:45 The six tiles
Screen: hover each tile in turn.
- Execution vs market: "Each recent swap is compared with the pool's minute candle from CoinGecko's onchain OHLCV endpoint at that exact minute. This number is how much better or worse than the market you filled, on average."
- Win rate and average win vs average loss: "These come from CoinGecko's wallet PnL endpoint: share of tokens closed in profit, and how big wins are next to losses."
- Typical hold time: "Buys matched to sells, first in first out, then the median."
- Best and worst hour: "Which hour of the day, in your own time zone, your positions did best and worst."
- Long tail vs majors: "Tokens outside the CoinGecko top 100, compared with what SOL and BTC did over the same holding periods. Long Tail is the theme, so this is the question: did the long tail beat just holding the majors?"
- Risk line: "And one line on concentration: your largest single token as a share of volume."

## 1:45 to 2:15 Share card
Screen: scroll to "Share your report card", click "Download image", open the PNG.
Say: "Every report becomes a shareable image, generated on the server, with CoinGecko attribution on it."

## 2:15 to 2:40 How it is built
Screen: GitHub README, the endpoints table.
Say: "Swaps come from Helius, rebuilt from raw transfers because many Solana routers leave the parsed swap empty. Six CoinGecko endpoints do the rest: wallet PnL, token pools, minute candles, the top 100 list, the coin list with Solana addresses, and SOL and BTC price history. Every stats function has unit tests. All of it was built from 1 December."

## 2:40 to 2:50 Close
Screen: back to the report.
Say: "Trading Report Card. Data by CoinGecko API. Thanks for watching."
