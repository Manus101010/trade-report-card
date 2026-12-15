import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tilesFor } from "@/app/tiles";
import { getReport } from "../get";
import { SAMPLE_WALLET as W } from "../sample";

const T0 = 1_765_000_020;
const TOKEN = "TokenAAAA";
const tx = (signature: string, timestamp: number, sol: number, tokens: number) => ({
  signature, timestamp, fee: 0, feePayer: W,
  accountData: [{ account: W, nativeBalanceChange: sol * 1e9 }],
  tokenTransfers: [tokens > 0 ? { mint: TOKEN, tokenAmount: tokens, toUserAccount: W } : { mint: TOKEN, tokenAmount: -tokens, fromUserAccount: W }],
});

/** Whole live pipeline on a mocked network: one buy at 1 SOL, sold an hour later for 1.5 SOL. */
function mockNetwork(failing: RegExp | null) {
  vi.stubGlobal("fetch", (url: string) => {
    const ok = (b: unknown) => Promise.resolve(new Response(JSON.stringify(b), { status: 200 }));
    if (failing?.test(url)) return Promise.resolve(new Response("{}", { status: 500 }));
    if (url.includes("helius")) return ok([tx("s2", T0 + 3600, 1.5, -100), tx("s1", T0, -1, 100)]);
    if (url.includes("/pnl")) return ok({ data: { attributes: { total_tokens: 1, token_stats: [{ address: TOKEN, symbol: "AAA", realized_pnl_usd: "50", total_buy_usd: "100", total_sell_usd: "150" }] } } });
    if (url.includes("/pools?") || url.endsWith("/pools")) return ok({ data: [] });
    if (url.includes("/coins/markets")) return ok([{ id: "solana" }]);
    if (url.includes("/coins/list")) return ok([]);
    if (url.includes("/market_chart/range")) return ok({ prices: [[(T0 - 60) * 1000, 100], [(T0 + 3600) * 1000, 110]] });
    throw new Error(`unexpected call ${url}`);
  });
}

describe("getReport live", () => {
  beforeEach(() => {
    vi.stubEnv("COINGECKO_API_KEY", "test");
    vi.stubEnv("HELIUS_API_KEY", "test");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it("fills the long tail tile when every call works", async () => {
    mockNetwork(null);
    const r = await getReport(W, "UTC");
    if (!r.ok) throw new Error(r.error);
    expect(r.source).toBe("live");
    expect(r.report.longTail!.longTailAvgPct).toBeCloseTo(65, 6);
    expect(r.report.longTail!.solAvgPct).toBeCloseTo(10, 6);
  });

  it.each([["top 100", /coins\/markets/], ["coin list", /coins\/list/], ["SOL prices", /coins\/solana/], ["BTC prices", /coins\/bitcoin/]])(
    "keeps the other tiles when the %s call fails", async (_name, failing) => {
      mockNetwork(failing);
      const r = await getReport(W, "UTC");
      if (!r.ok) throw new Error(r.error);
      expect(r.report.longTail).toBeNull();
      expect(r.report.hold.medianSeconds).toBe(3600);
      expect(r.report.winRate.rate).toBe(1);
      expect(tilesFor(r.report).tiles[5].detail).toBe("No closed positions outside the top 100 could be compared.");
    });

  it("still reports an error when swaps or PnL fail", async () => {
    for (const failing of [/helius/, /\/pnl/]) {
      mockNetwork(failing);
      const r = await getReport(W, "UTC");
      expect(r.ok).toBe(false);
    }
  });
});
