import { QUOTE_MINTS, type TokenStat } from "./types";

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Read token_stats from GET /onchain/wallets/{address}/pnl. */
export function tokenStatsFromCg(json: any): TokenStat[] {
  const rows: any[] = json?.data?.attributes?.token_stats ?? [];
  return rows.map((r) => ({
    address: r.address,
    symbol: r.symbol ?? "",
    name: r.name ?? "",
    realizedPnlUsd: num(r.realized_pnl_usd),
    unrealizedPnlUsd: num(r.unrealized_pnl_usd),
    buyUsd: num(r.total_buy_usd) ?? 0,
    sellUsd: num(r.total_sell_usd) ?? 0,
    buyCount: num(r.total_buy_count) ?? 0,
    sellCount: num(r.total_sell_count) ?? 0,
  }));
}

/**
 * Tokens the wallet traded that are not in token_stats (total_tokens minus the rows we hold).
 * Rows come sorted by realised PnL, best first, so any missing ones have the lowest results.
 */
export function missingTokens(json: any): number {
  const a = json?.data?.attributes;
  const total = num(a?.total_tokens);
  return total === null ? 0 : Math.max(0, total - (a?.token_stats?.length ?? 0));
}

/**
 * Drop SOL, USDC and USDT rows. They are the money the wallet trades with, not positions: the rest
 * of the report treats them as quote assets, and a stablecoin's "profit" is peg noise. Left in,
 * they count as wins or losses and can top the volume share line.
 */
export function tradedTokens(stats: TokenStat[]): TokenStat[] {
  return stats.filter((s) => !QUOTE_MINTS.has(s.address));
}

/** Tile 2. Share of tokens with a realised profit, among tokens with a realised result. */
export function winRate(stats: TokenStat[]) {
  let wins = 0, losses = 0;
  for (const s of stats) {
    if (s.realizedPnlUsd === null || s.realizedPnlUsd === 0) continue;
    if (s.realizedPnlUsd > 0) wins++;
    else losses++;
  }
  const total = wins + losses;
  return { wins, losses, rate: total ? wins / total : null };
}

/** Tile 3. Average realised win and average realised loss per token, in USD. Loss is a positive number. */
export function avgWinLoss(stats: TokenStat[]) {
  const wins = stats.map((s) => s.realizedPnlUsd).filter((v): v is number => v !== null && v > 0);
  const losses = stats.map((s) => s.realizedPnlUsd).filter((v): v is number => v !== null && v < 0).map((v) => -v);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const avgWinUsd = avg(wins);
  const avgLossUsd = avg(losses);
  return { avgWinUsd, avgLossUsd, ratio: avgWinUsd !== null && avgLossUsd ? avgWinUsd / avgLossUsd : null };
}

/** Risk line. Largest single token share of total traded volume (buys plus sells, USD). */
export function largestVolumeShare(stats: TokenStat[]) {
  let total = 0;
  let top: TokenStat | null = null;
  for (const s of stats) {
    const v = s.buyUsd + s.sellUsd;
    total += v;
    if (!top || v > top.buyUsd + top.sellUsd) top = s;
  }
  if (!top || total <= 0) return null;
  const volumeUsd = top.buyUsd + top.sellUsd;
  return { address: top.address, symbol: top.symbol, volumeUsd, totalUsd: total, share: volumeUsd / total };
}
