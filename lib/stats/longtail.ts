import { STABLE_MINTS, WSOL, type ClosedLot, type PriceSeries } from "./types";

/** Latest price at or before ts (unix seconds). null if the series starts after ts. */
export function priceAt(series: PriceSeries, ts: number): number | null {
  const ms = ts * 1000;
  let lo = 0, hi = series.length - 1, found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid][0] <= ms) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found < 0 ? null : series[found][1];
}

/** Percent change of a series between two times, or null if either price is missing. */
export function seriesReturnPct(series: PriceSeries, from: number, to: number): number | null {
  const a = priceAt(series, from), b = priceAt(series, to);
  return a && b ? ((b - a) / a) * 100 : null;
}

/** A lot's return in USD terms. SOL quoted lots are converted with the SOL price series. */
export function lotUsdReturnPct(lot: ClosedLot, sol: PriceSeries): number | null {
  if (STABLE_MINTS.has(lot.quote)) return lot.returnPct;
  if (lot.quote === WSOL) {
    const solPct = seriesReturnPct(sol, lot.buyTs, lot.sellTs);
    return solPct === null ? null : ((1 + lot.returnPct / 100) * (1 + solPct / 100) - 1) * 100;
  }
  return null;
}

/**
 * Tile 6. For closed lots of tokens outside the CoinGecko top 100, compare the average USD
 * return with what SOL and BTC did over the same holding periods.
 * top100Mints holds Solana mint addresses of top 100 coins.
 */
export function longTailVsMajors(lots: ClosedLot[], top100Mints: Set<string>, sol: PriceSeries, btc: PriceSeries) {
  const rows: { t: number; s: number; b: number }[] = [];
  for (const l of lots) {
    if (top100Mints.has(l.token)) continue;
    const t = lotUsdReturnPct(l, sol);
    const s = seriesReturnPct(sol, l.buyTs, l.sellTs);
    const b = seriesReturnPct(btc, l.buyTs, l.sellTs);
    if (t === null || s === null || b === null) continue;
    rows.push({ t, s, b });
  }
  if (!rows.length) return null;
  const avg = (k: "t" | "s" | "b") => rows.reduce((a, r) => a + r[k], 0) / rows.length;
  return { lots: rows.length, longTailAvgPct: avg("t"), solAvgPct: avg("s"), btcAvgPct: avg("b") };
}
