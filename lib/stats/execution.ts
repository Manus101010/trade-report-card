import type { Candle, Swap } from "./types";

/**
 * Pick the candle for a swap: the latest minute candle at or before the swap's minute,
 * no more than maxGapMin minutes earlier. Minute candles only exist for minutes with trades.
 */
export function pickCandle(candles: Candle[], swapTs: number, maxGapMin = 30): { candle: Candle; gapMin: number } | null {
  const minute = Math.floor(swapTs / 60) * 60;
  let best: Candle | null = null;
  for (const c of candles) if (c[0] <= minute && (!best || c[0] > best[0])) best = c;
  if (!best) return null;
  const gapMin = (minute - best[0]) / 60;
  return gapMin <= maxGapMin ? { candle: best, gapMin } : null;
}

/** Execution price in quote per token. */
export const execPrice = (s: Pick<Swap, "quoteAmount" | "tokenAmount">) => s.quoteAmount / s.tokenAmount;

/**
 * Percent better (positive) or worse (negative) than the candle close.
 * Selling above the close is better; buying below the close is better.
 */
export function vsMarketPct(s: Pick<Swap, "side" | "quoteAmount" | "tokenAmount">, close: number): number {
  const pct = ((execPrice(s) - close) / close) * 100;
  return s.side === "buy" ? -pct : pct;
}

/** Tile 1. Average of vsMarketPct over swaps that could be priced. null rows are skipped. */
export function executionQuality(values: (number | null | undefined)[]) {
  const priced = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  return {
    avgPct: priced.length ? priced.reduce((a, b) => a + b, 0) / priced.length : null,
    priced: priced.length,
    notEnoughData: values.length - priced.length,
  };
}
