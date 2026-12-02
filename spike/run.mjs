// Session 1 data spike. Usage: node --env-file=.env.local spike/run.mjs <wallet> [swapsToPrice=10]
import { writeFileSync } from "node:fs";
import { cg, helius } from "./lib.mjs";

const wallet = process.argv[2];
const N = Number(process.argv[3] ?? 10);
const fx = (name) => `fixtures/${wallet.slice(0, 8)}-${name}.json`;
if (!wallet) throw new Error("Pass a wallet address");

const WSOL = "So11111111111111111111111111111111111111112";
const SOL_MINTS = new Set([WSOL]);

// 1. Helius swaps (up to 3 pages of 100 for the spike)
console.log("Helius swaps");
let swaps = [], before = "";
for (let p = 0; p < 3; p++) {
  const page = await helius(`/v0/addresses/${wallet}/transactions`, `type=SWAP&limit=100${before ? `&before=${before}` : ""}`);
  if (!page.length) break;
  swaps.push(...page);
  before = page[page.length - 1].signature;
}
writeFileSync(fx("helius-swaps"), JSON.stringify(swaps, null, 1));
console.log(`  ${swaps.length} swaps saved`);

// 2. CoinGecko wallet PnL
console.log("CoinGecko PnL");
let pnl = null;
try {
  pnl = await cg(`/onchain/wallets/${wallet}/pnl?networks=solana`);
  writeFileSync(fx("cg-pnl"), JSON.stringify(pnl, null, 1));
  console.log("  saved");
} catch (e) { console.log("  PNL FAILED:", e.message); }

// 3. Normalise a swap using the wallet's own net transfers (works when events.swap is empty).
// Result: { ts, sig, token, quote, side, quoteAmount, tokenAmount } for swaps with exactly one
// quote asset (SOL, USDC or USDT) against exactly one other token.
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const QUOTES = new Set([WSOL, USDC, USDT]);
function parse(tx) {
  const net = {};
  const add = (m, v) => (net[m] = (net[m] ?? 0) + v);
  // SOL: use the wallet's net native balance change (plus the fee it paid). Summing nativeTransfers
  // and wSOL token legs double counts when wSOL is wrapped/unwrapped inside the swap.
  const acc = (tx.accountData ?? []).find(a => a.account === wallet);
  if (acc) add(WSOL, (acc.nativeBalanceChange + (tx.feePayer === wallet ? tx.fee : 0)) / 1e9);
  for (const t of tx.tokenTransfers ?? []) {
    if (t.mint === WSOL) continue; // covered by native balance change above
    if (t.toUserAccount === wallet) add(t.mint, t.tokenAmount);
    if (t.fromUserAccount === wallet) add(t.mint, -t.tokenAmount);
  }
  const moved = Object.entries(net).filter(([m, v]) => Math.abs(v) > (m === WSOL ? 1e-6 : 1e-9));
  const quotes = moved.filter(([m]) => QUOTES.has(m));
  const others = moved.filter(([m]) => !QUOTES.has(m));
  if (quotes.length !== 1 || others.length !== 1) return null;
  const [quote, q] = quotes[0], [token, a] = others[0];
  if (q * a >= 0) return null; // must be opposite signs
  return { ts: tx.timestamp, sig: tx.signature, token, quote, side: a > 0 ? "buy" : "sell", quoteAmount: Math.abs(q), tokenAmount: Math.abs(a) };
}
const usable = swaps.map(parse).filter(Boolean);
const byQuote = {};
usable.forEach(u => (byQuote[u.quote.slice(0, 4)] = (byQuote[u.quote.slice(0, 4)] ?? 0) + 1));
console.log(`  ${usable.length}/${swaps.length} are single-quote swaps`, byQuote);

// 4. Price the first N usable swaps against the pool minute candle
console.log(`Pricing ${N} swaps against minute candles`);
const results = [];
for (const sw of usable.slice(0, N)) {
  const row = { sig: sw.sig, token: sw.token, quote: sw.quote.slice(0, 4), side: sw.side, ts: sw.ts };
  try {
    const pools = await cg(`/onchain/networks/solana/tokens/${sw.token}/pools`);
    const pool = (pools.data ?? []).find(p => p.relationships?.quote_token?.data?.id === `solana_${sw.quote}`);
    if (!pool) throw new Error(`no pool quoted in ${row.quote} among ${pools.data?.length ?? 0}`);
    row.pool = pool.attributes.address;
    const minute = Math.floor(sw.ts / 60) * 60;
    // candles only exist for minutes with trades, so take the 30 at or before the swap and use the latest
    const ohlcv = await cg(`/onchain/networks/solana/pools/${row.pool}/ohlcv/minute?aggregate=1&limit=30&currency=token&before_timestamp=${minute + 60}`);
    const list = ohlcv.data?.attributes?.ohlcv_list ?? [];
    const c = list.filter(x => x[0] <= minute).sort((a, b) => b[0] - a[0])[0];
    if (!c) throw new Error(`no candle in the 30 minutes up to ${minute}`);
    row.candleGapMin = (minute - c[0]) / 60;
    const [, o, h, l, cl] = c;
    const exec = sw.quoteAmount / sw.tokenAmount;
    const pct = ((exec - cl) / cl) * 100;
    row.execPrice = exec; row.candle = { o, h, l, c: cl };
    row.withinRange = exec >= l * 0.999 && exec <= h * 1.001;
    row.vsClosePct = sw.side === "buy" ? -pct : pct; // positive = better than market
  } catch (e) { row.error = e.message; }
  results.push(row);
  console.log(" ", row.sig.slice(0, 8), row.side, row.quote, row.error ? `ERR ${row.error}` : `gap ${row.candleGapMin}m, vs close ${row.vsClosePct.toFixed(2)}%, inRange=${row.withinRange}`);
}
writeFileSync(fx("priced-swaps"), JSON.stringify(results, null, 1));
const ok = results.filter(r => !r.error);
console.log(`\nKILL CHECK: ${ok.length}/${results.length} swaps priced, ${ok.filter(r => r.withinRange).length} within candle high/low, ${ok.filter(r => r.candleGapMin === 0).length} had a candle in the exact minute`);
