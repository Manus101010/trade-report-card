import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  USDC, USDT, WSOL, avgWinLoss, bestWorstHour, closedLots, closedPositions, executionQuality, hourOf, largestVolumeShare,
  longTailVsMajors, lotUsdReturnPct, median, parseSwap, parseSwaps, pickCandle, priceAt,
  seriesReturnPct, tokenStatsFromCg, tradedTokens, typicalHold, vsMarketPct, winRate,
  type Candle, type ClosedLot, type HeliusTx, type PriceSeries, type Swap, type TokenStat,
} from "../index";

const load = (f: string) => JSON.parse(readFileSync(`fixtures/${f}`, "utf8"));
const WALLET = "DrCGQYmxENb6xv5UhPzTU6TBKLifqmTvpZAhf7NA3UC4";
const TOK = "TokenMint1111111111111111111111111111111111";
const TOK2 = "TokenMint2222222222222222222222222222222222";

const swap = (p: Partial<Swap>): Swap => ({ sig: "s", ts: 0, token: TOK, quote: USDC, side: "buy", quoteAmount: 1, tokenAmount: 1, ...p });
const lot = (p: Partial<ClosedLot>): ClosedLot => ({ token: TOK, quote: USDC, qty: 1, buyTs: 0, sellTs: 60, buyPrice: 1, sellPrice: 1, returnPct: 0, ...p });
const stat = (p: Partial<TokenStat>): TokenStat => ({ address: "a", symbol: "A", name: "A", realizedPnlUsd: null, unrealizedPnlUsd: null, buyUsd: 0, sellUsd: 0, buyCount: 0, sellCount: 0, ...p });

describe("parseSwap", () => {
  const base: HeliusTx = { signature: "x", timestamp: 100, fee: 5000, feePayer: "W", accountData: [], tokenTransfers: [] };

  it("reads a SOL buy from native balance change and adds back the fee", () => {
    const tx = { ...base, accountData: [{ account: "W", nativeBalanceChange: -2_000_005_000 }], tokenTransfers: [{ mint: TOK, tokenAmount: 50, toUserAccount: "W", fromUserAccount: "P" }] };
    expect(parseSwap(tx, "W")).toEqual({ sig: "x", ts: 100, token: TOK, quote: WSOL, side: "buy", quoteAmount: 2, tokenAmount: 50 });
  });

  it("ignores wSOL legs so a wrap is not double counted", () => {
    const tx = { ...base, feePayer: "other", accountData: [{ account: "W", nativeBalanceChange: 1_500_000_000 }], tokenTransfers: [
      { mint: TOK, tokenAmount: 10, fromUserAccount: "W", toUserAccount: "P" },
      { mint: WSOL, tokenAmount: 1.5, fromUserAccount: "P", toUserAccount: "W" },
    ] };
    expect(parseSwap(tx, "W")).toMatchObject({ side: "sell", quote: WSOL, quoteAmount: 1.5, tokenAmount: 10 });
  });

  it("reads a USDC sell", () => {
    const tx = { ...base, tokenTransfers: [
      { mint: TOK, tokenAmount: 4, fromUserAccount: "W", toUserAccount: "P" },
      { mint: USDC, tokenAmount: 400, fromUserAccount: "P", toUserAccount: "W" },
    ] };
    expect(parseSwap(tx, "W")).toMatchObject({ side: "sell", quote: USDC, quoteAmount: 400, tokenAmount: 4 });
  });

  it("rejects failed, token to token, same direction, and third party transactions", () => {
    const sell = [{ mint: TOK, tokenAmount: 4, fromUserAccount: "W", toUserAccount: "P" }];
    expect(parseSwap({ ...base, transactionError: "x", tokenTransfers: [...sell, { mint: USDC, tokenAmount: 1, toUserAccount: "W" }] }, "W")).toBeNull();
    expect(parseSwap({ ...base, tokenTransfers: [...sell, { mint: TOK2, tokenAmount: 1, toUserAccount: "W" }] }, "W")).toBeNull();
    expect(parseSwap({ ...base, tokenTransfers: [...sell, { mint: USDC, tokenAmount: 1, fromUserAccount: "W" }] }, "W")).toBeNull();
    expect(parseSwap({ ...base, tokenTransfers: [{ mint: TOK, tokenAmount: 4, fromUserAccount: "A", toUserAccount: "B" }] }, "W")).toBeNull();
  });

  it("dedupes and sorts oldest first", () => {
    const mk = (sig: string, ts: number): HeliusTx => ({ ...base, signature: sig, timestamp: ts, tokenTransfers: [
      { mint: TOK, tokenAmount: 1, fromUserAccount: "W" }, { mint: USDC, tokenAmount: 1, toUserAccount: "W" }] });
    expect(parseSwaps([mk("b", 20), mk("a", 10), mk("b", 20)], "W").map((s) => s.sig)).toEqual(["a", "b"]);
  });

  it("keeps a buy before a sell in the same second, by slot or by Helius newest first order", () => {
    const leg = (side: "buy" | "sell") => side === "buy"
      ? [{ mint: TOK, tokenAmount: 10, toUserAccount: "W" }, { mint: USDC, tokenAmount: 10, fromUserAccount: "W" }]
      : [{ mint: TOK, tokenAmount: 10, fromUserAccount: "W" }, { mint: USDC, tokenAmount: 12, toUserAccount: "W" }];
    const mk = (sig: string, side: "buy" | "sell", slot?: number): HeliusTx => ({ ...base, signature: sig, timestamp: 50, slot, tokenTransfers: leg(side) });
    // Slots say the buy came first, even if the input lists it first.
    expect(parseSwaps([mk("b", "buy", 7), mk("s", "sell", 8)], "W").map((s) => s.sig)).toEqual(["b", "s"]);
    // Same slot: Helius lists newest first, so the later listed transaction is the older one.
    const swaps = parseSwaps([mk("s", "sell", 7), mk("b", "buy", 7)], "W");
    expect(swaps.map((s) => s.sig)).toEqual(["b", "s"]);
    expect(closedLots(swaps)).toHaveLength(1);
    expect(closedLots(swaps)[0].returnPct).toBeCloseTo(20);
  });
});

describe("parseSwap token account rent", () => {
  const base: HeliusTx = { signature: "r", timestamp: 100, fee: 5000, feePayer: "W", accountData: [], tokenTransfers: [] };
  it("leaves out rent for a new token account on a buy", () => {
    const tx = { ...base,
      accountData: [
        { account: "W", nativeBalanceChange: -100_000_000 - 2_039_280 - 5000 },
        { account: "ATA", nativeBalanceChange: 2_039_280, tokenBalanceChanges: [{ userAccount: "W", mint: TOK }] },
      ],
      tokenTransfers: [{ mint: TOK, tokenAmount: 1000, toUserAccount: "W", fromUserAccount: "P" }] };
    expect(parseSwap(tx, "W")).toMatchObject({ side: "buy", quote: WSOL, tokenAmount: 1000 });
    expect(parseSwap(tx, "W")!.quoteAmount).toBeCloseTo(0.1, 9);
  });
  it("leaves out rent returned when a sell closes the token account", () => {
    const tx = { ...base, feePayer: "other",
      accountData: [
        { account: "W", nativeBalanceChange: 250_000_000 + 2_039_280 },
        { account: "ATA", nativeBalanceChange: -2_039_280, tokenBalanceChanges: [{ userAccount: "W", mint: TOK }] },
      ],
      tokenTransfers: [{ mint: TOK, tokenAmount: 1000, fromUserAccount: "W", toUserAccount: "P" }] };
    expect(parseSwap(tx, "W")!.quoteAmount).toBeCloseTo(0.25, 9);
  });
  it("ignores accounts owned by others and the wallet's wSOL account", () => {
    const tx = { ...base, feePayer: "other",
      accountData: [
        { account: "W", nativeBalanceChange: 250_000_000 },
        { account: "POOL", nativeBalanceChange: -9_000_000, tokenBalanceChanges: [{ userAccount: "P", mint: TOK }] },
        { account: "WSOLACC", nativeBalanceChange: 7_000_000, tokenBalanceChanges: [{ userAccount: "W", mint: WSOL }] },
      ],
      tokenTransfers: [{ mint: TOK, tokenAmount: 1000, fromUserAccount: "W", toUserAccount: "P" }] };
    expect(parseSwap(tx, "W")!.quoteAmount).toBeCloseTo(0.25, 9);
  });
});

describe("execution quality", () => {
  const candles: Candle[] = [[600, 1, 1, 1, 10], [720, 1, 1, 1, 12], [1200, 1, 1, 1, 99]];

  it("picks the latest candle at or before the swap minute", () => {
    expect(pickCandle(candles, 779)).toEqual({ candle: candles[1], gapMin: 0 });
    expect(pickCandle(candles, 900)).toEqual({ candle: candles[1], gapMin: 3 });
    expect(pickCandle(candles, 599)).toBeNull();
    expect(pickCandle(candles, 720 + 31 * 60)?.candle).toBe(candles[2]);
    expect(pickCandle([[0, 1, 1, 1, 1]], 31 * 60)).toBeNull();
  });

  it("scores sells above market and buys below market as better", () => {
    expect(vsMarketPct({ side: "sell", quoteAmount: 102, tokenAmount: 10 }, 10)).toBeCloseTo(2);
    expect(vsMarketPct({ side: "buy", quoteAmount: 102, tokenAmount: 10 }, 10)).toBeCloseTo(-2);
    expect(vsMarketPct({ side: "buy", quoteAmount: 99, tokenAmount: 10 }, 10)).toBeCloseTo(1);
  });

  it("averages priced swaps and counts the rest", () => {
    expect(executionQuality([1, -3, null, undefined, 0.5])).toEqual({ avgPct: -0.5, priced: 3, notEnoughData: 2 });
    expect(executionQuality([null])).toEqual({ avgPct: null, priced: 0, notEnoughData: 1 });
  });
});

describe("win rate, average win and loss, risk", () => {
  const stats = [stat({ realizedPnlUsd: 300, buyUsd: 100, sellUsd: 400, symbol: "BIG" }), stat({ realizedPnlUsd: 100, buyUsd: 50, sellUsd: 50 }),
    stat({ realizedPnlUsd: -50, buyUsd: 200, sellUsd: 150 }), stat({ realizedPnlUsd: 0 }), stat({ realizedPnlUsd: null })];

  it("counts tokens with a realised result only", () => {
    expect(winRate(stats)).toEqual({ wins: 2, losses: 1, rate: 2 / 3 });
    expect(winRate([stat({})]).rate).toBeNull();
  });

  it("averages wins and losses", () => {
    expect(avgWinLoss(stats)).toEqual({ avgWinUsd: 200, avgLossUsd: 50, ratio: 4 });
    expect(avgWinLoss([stat({ realizedPnlUsd: 5 })])).toEqual({ avgWinUsd: 5, avgLossUsd: null, ratio: null });
  });

  it("finds the largest share of volume", () => {
    expect(largestVolumeShare(stats)).toMatchObject({ symbol: "BIG", volumeUsd: 500, totalUsd: 950, share: 500 / 950 });
    expect(largestVolumeShare([])).toBeNull();
  });

  it("leaves SOL, USDC and USDT out of the traded tokens", () => {
    const quoteRows = [WSOL, USDC, USDT].map((address) => stat({ address, realizedPnlUsd: 3, buyUsd: 9000, sellUsd: 9000 }));
    const kept = tradedTokens([...quoteRows, ...stats]);
    expect(kept).toEqual(stats);
    expect(winRate(kept)).toEqual({ wins: 2, losses: 1, rate: 2 / 3 });
    expect(largestVolumeShare(kept)?.symbol).toBe("BIG");
  });
});

describe("closed lots and hold time", () => {
  it("matches first in first out and splits partial lots", () => {
    const lots = closedLots([
      swap({ ts: 0, side: "buy", tokenAmount: 10, quoteAmount: 10 }),
      swap({ ts: 100, side: "buy", tokenAmount: 10, quoteAmount: 20 }),
      swap({ ts: 400, side: "sell", tokenAmount: 15, quoteAmount: 45 }),
    ]);
    expect(lots).toHaveLength(2);
    expect(lots[0]).toMatchObject({ qty: 10, buyTs: 0, sellTs: 400, buyPrice: 1, sellPrice: 3, returnPct: 200 });
    expect(lots[1]).toMatchObject({ qty: 5, buyTs: 100, buyPrice: 2, returnPct: 50 });
  });

  it("merges a buy sold in parts into one position with weighted sell price and time", () => {
    const lots = closedLots([
      swap({ ts: 0, side: "buy", tokenAmount: 10, quoteAmount: 10 }),
      swap({ ts: 100, side: "sell", tokenAmount: 2, quoteAmount: 4 }),
      swap({ ts: 400, side: "sell", tokenAmount: 8, quoteAmount: 8 }),
      swap({ ts: 500, side: "buy", tokenAmount: 5, quoteAmount: 5 }),
      swap({ ts: 600, side: "sell", tokenAmount: 5, quoteAmount: 10 }),
    ]);
    expect(lots).toHaveLength(3);
    const pos = closedPositions(lots);
    expect(pos).toHaveLength(2);
    // 2 tokens sold at 2 and 8 at 1: sell price 1.2, return 20%, average sell time 340.
    expect(pos[0]).toMatchObject({ qty: 10, buyTs: 0, sellTs: 340, buyPrice: 1 });
    expect(pos[0].sellPrice).toBeCloseTo(1.2);
    expect(pos[0].returnPct).toBeCloseTo(20);
    expect(pos[1]).toEqual(lots[2]);
    expect(typicalHold(pos)).toEqual({ medianSeconds: 220, lots: 2 });
  });

  it("keeps buys of different tokens or quotes apart when merging", () => {
    const lots = [lot({ token: "A", quote: WSOL, buyTs: 0, sellTs: 10 }), lot({ token: "B", buyTs: 0, sellTs: 20 }), lot({ token: "A", quote: USDC, buyTs: 0, sellTs: 30 })];
    expect(closedPositions(lots)).toEqual(lots);
    expect(closedPositions([])).toEqual([]);
  });

  it("ignores sells with no earlier buy and keeps quotes separate", () => {
    expect(closedLots([swap({ side: "sell" })])).toEqual([]);
    expect(closedLots([swap({ side: "buy", quote: WSOL }), swap({ ts: 5, side: "sell", quote: USDC })])).toEqual([]);
  });

  it("takes the median hold", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
    expect(typicalHold([lot({ buyTs: 0, sellTs: 60 }), lot({ buyTs: 0, sellTs: 600 }), lot({ buyTs: 100, sellTs: 3700 })])).toEqual({ medianSeconds: 600, lots: 3 });
  });
});

describe("best and worst hour", () => {
  // 2026-01-01T00:00:00Z
  const T = 1767225600;

  it("converts to local hour", () => {
    expect(hourOf(T, "UTC")).toBe(0);
    expect(hourOf(T, "Australia/Sydney")).toBe(11);
    expect(hourOf(T + 23 * 3600, "UTC")).toBe(23);
  });

  it("averages return by opening hour, skipping thin hours", () => {
    const at = (h: number, r: number) => lot({ buyTs: T + h * 3600, returnPct: r });
    const lots = [at(1, 10), at(1, 20), at(1, 30), at(2, -5), at(2, -15), at(2, -10), at(3, 500)];
    const r = bestWorstHour(lots, "UTC", 3);
    expect(r.best).toEqual({ hour: 1, trades: 3, avgReturnPct: 20 });
    expect(r.worst).toEqual({ hour: 2, trades: 3, avgReturnPct: -10 });
    expect(r.byHour.map((b) => b.hour)).toEqual([1, 2, 3]);
    expect(bestWorstHour(lots, "Australia/Sydney", 3).best?.hour).toBe(12);
    expect(bestWorstHour(lots.slice(0, 3), "UTC").best).toBeNull();
  });

  it("returns no best or worst when all qualifying hours tie", () => {
    const at = (h: number, r: number) => lot({ buyTs: T + h * 3600, returnPct: r });
    const lots = [at(1, 10), at(1, 10), at(1, 10), at(2, 10), at(2, 10), at(2, 10)];
    const r = bestWorstHour(lots, "UTC", 3);
    expect(r.best).toBeNull();
    expect(r.worst).toBeNull();
    expect(r.byHour).toHaveLength(2);
  });
});

describe("long tail vs majors", () => {
  const sol: PriceSeries = [[0, 100], [1_000_000, 110], [2_000_000, 121]];
  const btc: PriceSeries = [[0, 50_000], [2_000_000, 45_000]];

  it("looks up the price at or before a time", () => {
    expect(priceAt(sol, 999)).toBe(100);
    expect(priceAt(sol, 1000)).toBe(110);
    expect(priceAt(sol, 5000)).toBe(121);
    expect(priceAt([[5000, 1]], 1)).toBeNull();
    expect(seriesReturnPct(sol, 0, 2000)).toBeCloseTo(21);
  });

  it("converts SOL quoted lots to USD", () => {
    expect(lotUsdReturnPct(lot({ quote: USDC, returnPct: 7 }), sol)).toBe(7);
    // +10% in SOL while SOL rose 21% in USD = 1.1 * 1.21 - 1 = 33.1%
    expect(lotUsdReturnPct(lot({ quote: WSOL, returnPct: 10, buyTs: 0, sellTs: 2000 }), sol)).toBeCloseTo(33.1);
    expect(lotUsdReturnPct(lot({ quote: TOK2 }), sol)).toBeNull();
  });

  it("compares long tail lots with SOL and BTC over the same periods, skipping top 100", () => {
    const r = longTailVsMajors(
      [lot({ returnPct: 50, buyTs: 0, sellTs: 2000 }), lot({ returnPct: -10, buyTs: 0, sellTs: 1000 }), lot({ token: TOK2, returnPct: 999 })],
      new Set([TOK2]), sol, btc,
    );
    expect(r?.lots).toBe(2);
    expect(r?.longTailAvgPct).toBeCloseTo(20);
    expect(r?.solAvgPct).toBeCloseTo(15.5);
    expect(r?.btcAvgPct).toBeCloseTo(-5);
    expect(longTailVsMajors([], new Set(), sol, btc)).toBeNull();
  });
});

describe("fixture wallet DrCGQYmx", () => {
  const txs = load("DrCGQYmx-helius-swaps.json");
  const swaps = parseSwaps(txs, WALLET);
  const priced = load("DrCGQYmx-priced-swaps.json");
  const stats = tokenStatsFromCg(load("DrCGQYmx-cg-pnl.json"));

  it("parses all 118 swaps, all sells", () => {
    expect(swaps).toHaveLength(118);
    expect(swaps.every((s) => s.side === "sell")).toBe(true);
    expect(new Set(swaps.map((s) => s.token)).size).toBe(9);
  });

  it("matches the spike's execution prices", () => {
    const bySig = new Map(swaps.map((s) => [s.sig, s]));
    const ok = priced.filter((p: any) => p.execPrice !== undefined);
    expect(ok).toHaveLength(7);
    for (const p of ok) {
      const s = bySig.get(p.sig)!;
      expect(s.token).toBe(p.token);
      expect(vsMarketPct(s, p.candle.c)).toBeCloseTo(p.vsClosePct, 9);
    }
  });

  it("execution quality over the 10 priced swaps", () => {
    const r = executionQuality(priced.map((p: any) => p.vsClosePct ?? null));
    expect(r.priced).toBe(7);
    expect(r.notEnoughData).toBe(3);
    expect(r.avgPct).toBeCloseTo(-0.074998741, 8);
  });

  it("PnL tiles match values computed separately", () => {
    expect(stats).toHaveLength(100);
    expect(winRate(stats)).toEqual({ wins: 82, losses: 10, rate: 82 / 92 });
    const w = avgWinLoss(stats);
    expect(w.avgWinUsd).toBeCloseTo(33545.681263682, 4);
    expect(w.avgLossUsd).toBeCloseTo(0.0041345946, 9);
    const risk = largestVolumeShare(stats)!;
    expect(risk.symbol).toBe("MSTRx");
    expect(risk.volumeUsd).toBeCloseTo(493065.866688919, 4);
    expect(risk.share).toBeCloseTo(0.169999738, 8);
  });

  it("PnL tiles without the USDT row (quote assets are not positions)", () => {
    const traded = tradedTokens(stats);
    expect(traded).toHaveLength(99);
    expect(winRate(traded)).toEqual({ wins: 81, losses: 10, rate: 81 / 91 });
    expect(avgWinLoss(traded).avgWinUsd).toBeCloseTo(33959.793089662, 4);
    const risk = largestVolumeShare(traded)!;
    expect(risk.symbol).toBe("MSTRx");
    expect(risk.totalUsd).toBeCloseTo(2879020.268800211, 4);
    expect(risk.share).toBeCloseTo(0.171261686, 8);
  });

  it("has no closed lots, so hold time, hours and long tail show not enough data", () => {
    const lots = closedLots(swaps);
    expect(lots).toEqual([]);
    expect(typicalHold(lots).medianSeconds).toBeNull();
    expect(bestWorstHour(lots, "Australia/Sydney").best).toBeNull();
    expect(longTailVsMajors(lots, new Set(), [], [])).toBeNull();
  });
});
