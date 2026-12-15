import { afterEach, describe, expect, it, vi } from "vitest";
import { duration, hourLabel, isWallet, pct, safeTimeZone, share, usd } from "@/lib/format";
import { buildReport, lotRange } from "../report";
import { sampleReport, SAMPLE_WALLET } from "../sample";
import { heliusContinueFrom, heliusSwaps, mapLimit, pickPool, priceRange, priceSwaps, rangeWindows, top100Mints, walletPnl } from "../fetchers";
import { missingTokens, USDC, WSOL, type HeliusTx, type Swap } from "@/lib/stats";
import { tilesFor } from "@/app/tiles";

describe("format", () => {
  it("validates wallets", () => {
    expect(isWallet(SAMPLE_WALLET)).toBe(true);
    expect(isWallet("0xabc")).toBe(false);
    expect(isWallet("O".repeat(40))).toBe(false);
  });
  it("formats numbers", () => {
    expect(pct(1.234)).toBe("+1.23%");
    expect(pct(-0.5, 1)).toBe("−0.5%");
    expect(pct(-0.001)).toBe("0.00%");
    expect(usd(33545.68)).toBe("$33.5K");
    expect(usd(2_500_000)).toBe("$2.5M");
    expect(usd(-12.5)).toBe("−$12.50");
    expect(usd(0.004)).toBe("<$1");
    expect(usd(999.996)).toBe("$1.0K");
    expect(usd(999_990)).toBe("$1.0M");
    expect(usd(-999_960_000)).toBe("−$1.0B");
    expect(usd(999.99)).toBe("$999.99");
    expect(share(0.16999)).toBe("17%");
  });
  it("formats durations and hours", () => {
    expect(duration(30)).toBe("under a minute");
    expect(duration(3600)).toBe("1 hour");
    expect(duration(2 * 86400 + 3 * 3600 + 120)).toBe("2 days 3 hours");
    expect(duration(86400 + 120)).toBe("1 day");
    expect(duration(5400)).toBe("1 hour 30 minutes");
    expect(hourLabel(0)).toBe("12am");
    expect(hourLabel(12)).toBe("12pm");
    expect(hourLabel(15)).toBe("3pm");
  });
  it("falls back to UTC for bad time zones", () => {
    expect(safeTimeZone("Australia/Sydney")).toBe("Australia/Sydney");
    expect(safeTimeZone("Not/AZone")).toBe("UTC");
    expect(safeTimeZone(null)).toBe("UTC");
  });
});

describe("sample report and tiles", () => {
  const r = sampleReport("Australia/Sydney");
  it("builds the fixture wallet report", () => {
    expect(r.swaps).toBe(118);
    expect(r.tokens).toBe(99);
    expect(r.execution.priced).toBe(7);
    expect(r.winRate.rate).toBeCloseTo(81 / 91);
    expect(r.risk?.symbol).toBe("MSTRx");
    expect(r.hold.medianSeconds).toBeNull();
  });
  it("maps to six tiles with plain copy and no dashes", () => {
    const { tiles, risk } = tilesFor(r);
    expect(tiles).toHaveLength(6);
    expect(tiles[0].value).toBe("0.07% worse");
    expect(tiles[1].value).toBe("At most 89%");
    expect(tiles[1].detail).toBe("81 of 91 tokens closed with a realised profit. 16 tokens with the lowest results are missing from this data.");
    expect(tiles[2].value).toBe("$34.0K vs incomplete");
    expect(tiles[3].empty).toBe(true);
    expect(risk).toBe("Largest single token: MSTRx at 17% of traded volume ($493.1K of $2.9M). 16 tokens not counted.");
    const all = JSON.stringify({ tiles, risk });
    expect(all).not.toMatch(/[–—]/);
    expect(all.toLowerCase()).not.toMatch(/you should|buy now|sell now/);
  });
});

describe("tokens missing from the PnL data", () => {
  const report = (vals: number[], total?: number) => tilesFor(buildReport({
    wallet: "W", txs: [], executionValues: [], top100Mints: new Set(), sol: [], btc: [], timeZone: "UTC",
    pnlJson: { data: { attributes: { total_tokens: total, token_stats: vals.map((v, i) => ({ address: `t${i}`, realized_pnl_usd: v })) } } },
  })).tiles;
  it("counts only what is missing", () => {
    const j = (total: unknown, n: number) => ({ data: { attributes: { total_tokens: total, token_stats: Array(n).fill({}) } } });
    expect(missingTokens(j(116, 100))).toBe(16);
    expect(missingTokens(j(3, 3))).toBe(0);
    expect(missingTokens(j(2, 3))).toBe(0);
    expect(missingTokens(j(undefined, 3))).toBe(0);
    expect(missingTokens(null)).toBe(0);
  });
  it("never shows an average loss it cannot know", () => {
    expect(report([300, -1], 3)[2].value).toBe("$300.00 vs incomplete");
    expect(report([300, -1], 3)[1].value).toBe("At most 50%");
    expect(report([300, -1], 3)[1].detail).toContain("1 token with the lowest results is missing from this data.");
    expect(report([300, 200], 3)[2]).toMatchObject({ value: "Not enough data", empty: true });
  });
  it("changes nothing when every token is there", () => {
    expect(report([300, -100], 2)[2].value).toBe("$300.00 vs $100.00");
    expect(report([300, -100], 2)[1].value).toBe("50%");
  });
});

describe("average win vs loss wording", () => {
  const pnl = (vals: number[]) => ({ data: { attributes: { token_stats: vals.map((v, i) => ({ address: `t${i}`, realized_pnl_usd: v })) } } });
  const detail = (vals: number[]) =>
    tilesFor(buildReport({ wallet: "W", txs: [], pnlJson: pnl(vals), executionValues: [], top100Mints: new Set(), sol: [], btc: [], timeZone: "UTC" })).tiles[2];
  it("says how many times bigger wins are when wins are larger", () => {
    expect(detail([300, -100]).detail).toBe("Per token, realised. Wins average 3.0 times the size of losses.");
    expect(detail([50_000, -1]).detail).toBe("Per token, realised. Wins average over 100 times the size of losses.");
  });
  it("turns the ratio round when losses are larger, instead of showing 0.0 times", () => {
    const t = detail([1, -400]);
    expect(t.value).toBe("$1.00 vs $400.00");
    expect(t.detail).toBe("Per token, realised. Losses average over 100 times the size of wins.");
    expect(detail([100, -250]).detail).toBe("Per token, realised. Losses average 2.5 times the size of wins.");
  });
});

describe("report with closed lots", () => {
  const W = "Wallet111111111111111111111111111111111111";
  const TOK = "Tok1111111111111111111111111111111111111111";
  const tx = (sig: string, ts: number, side: "buy" | "sell", usdc: number, tok: number): HeliusTx => ({
    signature: sig, timestamp: ts, fee: 0, feePayer: "x", tokenTransfers: [
      { mint: TOK, tokenAmount: tok, ...(side === "buy" ? { toUserAccount: W } : { fromUserAccount: W }) },
      { mint: USDC, tokenAmount: usdc, ...(side === "buy" ? { fromUserAccount: W } : { toUserAccount: W }) },
    ] });
  // Buys at 01:00 UTC on 1 Jan 2026, sells two hours later at double the price.
  const T = 1767229200;
  const txs = [tx("a", T, "buy", 10, 10), tx("b", T + 7200, "sell", 20, 10)];

  it("fills hold time and long tail", () => {
    const sol: [number, number][] = [[(T - 60) * 1000, 100], [(T + 7000) * 1000, 110]];
    const btc: [number, number][] = [[(T - 60) * 1000, 100], [(T + 7000) * 1000, 95]];
    const r = buildReport({ wallet: W, txs, pnlJson: {}, executionValues: [], top100Mints: new Set(), sol, btc, timeZone: "UTC" });
    expect(r.hold).toEqual({ medianSeconds: 7200, lots: 1 });
    expect(r.longTail).toEqual({ lots: 1, longTailAvgPct: 100, solAvgPct: expect.closeTo(10), btcAvgPct: expect.closeTo(-5) });
    const { tiles } = tilesFor(r);
    expect(tiles[3].value).toBe("2 hours");
    expect(tiles[5].value).toBe("+100.0% vs SOL +10.0%");
    expect(lotRange(txs, W)).toEqual({ from: T, to: T + 7200 });
    expect(lotRange([], W)).toBeNull();
  });
});

describe("live fetchers with a mocked network", () => {
  afterEach(() => vi.unstubAllGlobals());
  const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

  it("runs tasks with a concurrency limit and keeps order", async () => {
    let running = 0, peak = 0;
    const out = await mapLimit([1, 2, 3, 4, 5], 2, async (n) => {
      running++; peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running--; return n * 2;
    });
    expect(out).toEqual([2, 4, 6, 8, 10]);
    expect(peak).toBe(2);
  });

  it("prices swaps against the matching pool's candle and marks gaps as null", async () => {
    const TOK = "Tok1111111111111111111111111111111111111111";
    const calls: string[] = [];
    vi.stubGlobal("fetch", (url: string) => {
      calls.push(url);
      if (url.includes("/tokens/")) return ok({ data: [
        { attributes: { address: "SOLPOOL" }, relationships: { quote_token: { data: { id: `solana_${WSOL}` } } } },
        { attributes: { address: "USDCPOOL" }, relationships: { quote_token: { data: { id: `solana_${USDC}` } } } },
      ] });
      if (url.includes("/pools/USDCPOOL/")) return ok({ data: { attributes: { ohlcv_list: [[600, 1, 1, 1, 10, 0]] } } });
      return Promise.resolve(new Response("{}", { status: 500 }));
    });
    const s = (ts: number, quote: string): Swap => ({ sig: String(ts), ts, token: TOK, quote, side: "sell", quoteAmount: 102, tokenAmount: 10 });
    const out = await priceSwaps([s(630, USDC), s(640, WSOL), s(5000, USDC)]);
    expect(out[0]).toBeCloseTo(2);
    expect(out[1]).toBeNull();
    expect(out[2]).toBeNull();
    expect(calls.filter((u) => u.includes("/tokens/"))).toHaveLength(1);
  });

  it("picks a pool whichever side the token sits on", () => {
    const TOK = "Tok1111111111111111111111111111111111111111";
    const pool = (address: string, base: string, quote: string) =>
      ({ attributes: { address }, relationships: { base_token: { data: { id: `solana_${base}` } }, quote_token: { data: { id: `solana_${quote}` } } } });
    const pools = [pool("USDCPOOL", TOK, USDC), pool("SOLBASE", WSOL, TOK), pool("SOLQUOTE", TOK, WSOL)];
    expect(pickPool(pools, TOK, USDC)).toEqual({ address: "USDCPOOL", side: "base" });
    expect(pickPool(pools, TOK, WSOL)).toEqual({ address: "SOLBASE", side: "quote" });
    expect(pickPool([pool("X", "Other", WSOL)], TOK, WSOL)).toBeNull();
    expect(pickPool([], TOK, WSOL)).toBeNull();
  });

  it("asks for the token's side when it is the pool's quote", async () => {
    const TOK = "Tok1111111111111111111111111111111111111111";
    const calls: string[] = [];
    vi.stubGlobal("fetch", (url: string) => {
      calls.push(url);
      if (url.includes("/tokens/")) return ok({ data: [
        { attributes: { address: "SOLBASE" }, relationships: { base_token: { data: { id: `solana_${WSOL}` } }, quote_token: { data: { id: `solana_${TOK}` } } } },
      ] });
      if (url.includes("/pools/SOLBASE/") && url.includes("token=quote")) return ok({ data: { attributes: { ohlcv_list: [[600, 1, 1, 1, 10, 0]] } } });
      return Promise.resolve(new Response("{}", { status: 500 }));
    });
    const out = await priceSwaps([{ sig: "a", ts: 630, token: TOK, quote: WSOL, side: "buy", quoteAmount: 98, tokenAmount: 10 }]);
    expect(out[0]).toBeCloseTo(2);
  });

  it("pages wallet PnL until every token is in", async () => {
    const row = (i: number) => ({ address: `T${i}`, realized_pnl_usd: String(-i) });
    const calls: string[] = [];
    vi.stubGlobal("fetch", (url: string) => {
      calls.push(url);
      const page = Number(new URL(url).searchParams.get("page"));
      const rows = page === 1 ? Array.from({ length: 300 }, (_, i) => row(i)) : [row(300), row(301)];
      return ok({ data: { attributes: { total_tokens: 302, token_stats: rows } } });
    });
    const json = await walletPnl("W");
    expect(json.data.attributes.token_stats).toHaveLength(302);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("networks=solana");
    expect(calls[0]).toContain("per_page=300");
  });

  it("stops after one PnL page when the wallet has few tokens", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", (url: string) => { calls.push(url); return ok({ data: { attributes: { total_tokens: 1, token_stats: [{ address: "A" }] } } }); });
    expect((await walletPnl("W")).data.attributes.token_stats).toHaveLength(1);
    expect(calls).toHaveLength(1);
  });

  it("keeps paging PnL when the server caps the page size below what we asked", async () => {
    const calls: string[] = [];
    const rowsFor = (page: number) => Array.from({ length: page === 2 ? 16 : 100 }, (_, i) => ({ address: `T${page}-${i}` }));
    vi.stubGlobal("fetch", (url: string) => {
      calls.push(url);
      const page = Number(new URL(url).searchParams.get("page"));
      return ok({ data: { attributes: { total_tokens: 116, token_stats: rowsFor(page) } } });
    });
    expect((await walletPnl("W")).data.attributes.token_stats).toHaveLength(116);
    expect(calls).toHaveLength(2);
  });

  it("stops PnL paging when the server ignores the page number", async () => {
    const calls: string[] = [];
    const same = Array.from({ length: 100 }, (_, i) => ({ address: `T${i}` }));
    vi.stubGlobal("fetch", (url: string) => { calls.push(url); return ok({ data: { attributes: { total_tokens: 116, token_stats: same } } }); });
    expect((await walletPnl("W")).data.attributes.token_stats).toHaveLength(100);
    expect(calls).toHaveLength(2);
  });

  it("keeps searching older Helius history when a stretch has no swaps", async () => {
    const SIG = "5h6xBEauJ3PK6SWCZ1PGjBvj8vDdWG3KpwATGy1ARAXFSDwt8GFXM7W5Ncn16wmqokgpiKRLuS83KUxyZyv2sUYv";
    const msg = { error: `Failed to find events within the search period. To continue search, query the API again with the \`before\` parameter set to ${SIG}.` };
    expect(heliusContinueFrom(JSON.stringify(msg))).toBe(SIG);
    expect(heliusContinueFrom('{"error":"Too many requests"}')).toBeNull();
    const urls: string[] = [];
    vi.stubGlobal("fetch", (url: string) => {
      urls.push(url);
      return urls.length === 1
        ? Promise.resolve(new Response(JSON.stringify(msg), { status: 404 }))
        : ok([{ signature: "a", timestamp: 1, fee: 0, feePayer: "W" }]);
    });
    const txs = await heliusSwaps("W");
    expect(txs).toHaveLength(1);
    expect(urls[1]).toContain(`before=${SIG}`);
  });

  it("still fails on other Helius errors", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response('{"error":"Too many requests"}', { status: 429 })));
    await expect(heliusSwaps("W")).rejects.toThrow("status 429");
  });

  it("maps the top 100 to Solana mints", async () => {
    vi.stubGlobal("fetch", (url: string) => url.includes("/coins/markets")
      ? ok([{ id: "jupiter" }, { id: "bitcoin" }])
      : ok([{ id: "jupiter", platforms: { solana: "JUPmint" } }, { id: "bitcoin", platforms: {} }, { id: "other", platforms: { solana: "X" } }]));
    expect([...(await top100Mints())]).toEqual(["JUPmint"]);
  });

  it("splits long SOL and BTC ranges into hourly windows of at most 89 days", () => {
    const D = 86400;
    expect(rangeWindows(1000 * D, 1010 * D)).toEqual([{ from: 1000 * D - 3600, to: 1010 * D + 3600 }]);
    const w = rangeWindows(1000 * D, 1200 * D);
    expect(w.length).toBe(3);
    expect(w.every((x) => x.to - x.from <= 89 * D)).toBe(true);
    expect(w[0].to).toBe(1200 * D + 3600);
    expect(w[2].from).toBe(1000 * D - 3600);
    for (let i = 1; i < w.length; i++) expect(w[i].to).toBe(w[i - 1].from);
    // Past 4 hourly windows, the older rest is one daily window padded by a day.
    const long = rangeWindows(0, 1000 * D);
    expect(long.length).toBe(5);
    expect(long[4]).toEqual({ from: -3600 - D, to: long[3].from });
  });

  it("merges price windows into one sorted series without duplicates", async () => {
    const D = 86400;
    vi.stubGlobal("fetch", (url: string) => {
      const from = Number(/from=(-?\d+)/.exec(url)![1]);
      return ok({ prices: [[from * 1000, 1], [(from + 3600) * 1000, 2]] });
    });
    const s = await priceRange("solana", 1000 * D, 1200 * D);
    expect(s.length).toBe(6);
    for (let i = 1; i < s.length; i++) expect(s[i][0]).toBeGreaterThan(s[i - 1][0]);
  });
});
