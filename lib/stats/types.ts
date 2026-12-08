export const WSOL = "So11111111111111111111111111111111111111112";
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
export const QUOTE_MINTS = new Set([WSOL, USDC, USDT]);
export const STABLE_MINTS = new Set([USDC, USDT]);

export type Side = "buy" | "sell";

/** One swap of exactly one quote asset (SOL, USDC or USDT) against one other token. */
export interface Swap {
  sig: string;
  ts: number; // unix seconds
  token: string; // mint
  quote: string; // quote mint
  side: Side;
  quoteAmount: number;
  tokenAmount: number;
}

/** A matched buy and sell (first in, first out) for one token and quote asset. */
export interface ClosedLot {
  token: string;
  quote: string;
  qty: number;
  buyTs: number;
  sellTs: number;
  buyPrice: number; // quote per token
  sellPrice: number;
  returnPct: number; // in quote terms
}

/** Per token figures from the CoinGecko wallet PnL endpoint. */
export interface TokenStat {
  address: string;
  symbol: string;
  name: string;
  realizedPnlUsd: number | null;
  unrealizedPnlUsd: number | null;
  buyUsd: number;
  sellUsd: number;
  buyCount: number;
  sellCount: number;
}

/** CoinGecko OHLCV row: [unix seconds, open, high, low, close, volume]. */
export type Candle = [number, number, number, number, number, number?];

/** CoinGecko market_chart prices: [unix milliseconds, price in USD]. */
export type PriceSeries = [number, number][];
