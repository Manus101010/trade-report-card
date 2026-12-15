import {
  avgWinLoss, bestWorstHour, closedLots, closedPositions, executionQuality, largestVolumeShare, longTailVsMajors, missingTokens,
  parseSwaps, tokenStatsFromCg, tradedTokens, typicalHold, winRate, type HeliusTx, type PriceSeries,
} from "@/lib/stats";

export interface ReportInputs {
  wallet: string;
  txs: HeliusTx[];
  pnlJson: unknown;
  /** vsMarketPct per priced swap, null where no candle was found. */
  executionValues: (number | null)[];
  top100Mints: Set<string>;
  sol: PriceSeries;
  btc: PriceSeries;
  timeZone: string;
}

export type Report = ReturnType<typeof buildReport>;

/** Combine raw inputs into the numbers the page shows. Pure. */
export function buildReport(i: ReportInputs) {
  const swaps = parseSwaps(i.txs, i.wallet);
  const stats = tradedTokens(tokenStatsFromCg(i.pnlJson));
  // One entry per buy, so a position sold in parts counts once.
  const lots = closedPositions(closedLots(swaps));
  const hours = bestWorstHour(lots, i.timeZone);
  return {
    wallet: i.wallet,
    timeZone: i.timeZone,
    swaps: swaps.length,
    tokens: stats.length,
    /** Tokens left out of the PnL data. Always the lowest results, so losses are incomplete when above 0. */
    missingTokens: missingTokens(i.pnlJson),
    execution: executionQuality(i.executionValues),
    winRate: winRate(stats),
    winLoss: avgWinLoss(stats),
    hold: typicalHold(lots),
    hours: { best: hours.best, worst: hours.worst },
    longTail: longTailVsMajors(lots, i.top100Mints, i.sol, i.btc),
    risk: largestVolumeShare(stats),
  };
}

/** Earliest buy and latest sell across closed lots, for the SOL and BTC price range. */
export function lotRange(txs: HeliusTx[], wallet: string): { from: number; to: number } | null {
  const lots = closedLots(parseSwaps(txs, wallet));
  if (!lots.length) return null;
  return { from: Math.min(...lots.map((l) => l.buyTs)), to: Math.max(...lots.map((l) => l.sellTs)) };
}
