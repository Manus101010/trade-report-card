import { describe, expect, it } from "vitest";
import { cardFor, shortWallet, valueFontSize } from "@/app/card";
import { summaryLine, tilesFor } from "@/app/tiles";
import { getReport } from "@/lib/data/get";
import { sampleReport, SAMPLE_WALLET } from "@/lib/data/sample";

describe("share card copy", () => {
  const r = sampleReport("UTC");
  const card = cardFor(r, "sample");

  it("shortens wallets", () => {
    expect(shortWallet(SAMPLE_WALLET)).toBe("DrCG...3UC4");
    expect(shortWallet("abc")).toBe("abc");
  });

  it("matches the page tiles and carries attribution", () => {
    const { tiles, risk } = tilesFor(r);
    expect(card.tiles.map((t) => t.value)).toEqual(tiles.map((t) => t.value));
    expect(card.tiles).toHaveLength(6);
    expect(card.risk).toBe(risk);
    expect(card.subtitle).toBe("118 swaps, 99 tokens, sample data");
    expect(card.footer).toBe("Data by CoinGecko API");
    expect(cardFor(r, "live").subtitle).toBe("118 swaps, 99 tokens");
    expect(cardFor({ ...r, swaps: 1, tokens: 1 }, "live").subtitle).toBe("1 swap, 1 token");
  });

  it("has no dashes or advice", () => {
    const all = JSON.stringify(card);
    expect(all).not.toMatch(/[–—]/);
    expect(all.toLowerCase()).not.toMatch(/you should|buy now|sell now/);
  });
});

describe("execution tile wording", () => {
  const base = sampleReport("UTC");
  const value = (avgPct: number) => tilesFor({ ...base, execution: { avgPct, priced: 5, notEnoughData: 0 } }).tiles[0].value;
  it("says in line with market when the average rounds to zero", () => {
    expect(value(-0.001)).toBe("In line with market");
    expect(value(0.004)).toBe("In line with market");
    expect(value(0)).toBe("In line with market");
  });
  it("keeps better and worse for visible differences", () => {
    expect(value(0.12)).toBe("0.12% better");
    expect(value(-0.3)).toBe("0.30% worse");
  });
});

describe("getReport without keys", () => {
  it("serves the sample wallet and refuses others", async () => {
    const saved = { cg: process.env.COINGECKO_API_KEY, h: process.env.HELIUS_API_KEY };
    delete process.env.COINGECKO_API_KEY; delete process.env.HELIUS_API_KEY;
    try {
      const ok = await getReport(SAMPLE_WALLET, "UTC");
      expect(ok.ok && ok.source).toBe("sample");
      const no = await getReport("11111111111111111111111111111111", "UTC");
      expect(no.ok).toBe(false);
      if (!no.ok) expect(no.status).toBe(503);
    } finally {
      if (saved.cg) process.env.COINGECKO_API_KEY = saved.cg;
      if (saved.h) process.env.HELIUS_API_KEY = saved.h;
    }
  });
});

describe("valueFontSize", () => {
  it("steps down for longer values", () => {
    expect(valueFontSize("62%")).toBe(34);
    expect(valueFontSize("x".repeat(23))).toBe(26);
    expect(valueFontSize("x".repeat(31))).toBe(22);
  });
});

describe("share and count wording", async () => {
  const { share, plural } = await import("@/lib/format");
  it("only shows 0% or 100% when exact", () => {
    expect(share(199 / 200)).toBe("99%");
    expect(share(1)).toBe("100%");
    expect(share(1 / 300)).toBe("1%");
    expect(share(0)).toBe("0%");
    expect(share(0.894)).toBe("89%");
  });
  it("uses singular for one", () => {
    expect(plural(1, "token")).toBe("1 token");
    expect(plural(2, "token")).toBe("2 tokens");
    const base = sampleReport("UTC");
    const t = tilesFor({ ...base, missingTokens: 0, execution: { avgPct: 0.2, priced: 1, notEnoughData: 0 }, winRate: { wins: 1, losses: 0, rate: 1 } }).tiles;
    expect(t[0].detail).toBe("Average of 1 recent swap against the pool's minute candle.");
    expect(t[1].detail).toBe("1 of 1 token closed with a realised profit.");
  });
});

describe("summary line", () => {
  it("uses singular counts and marks sample data", () => {
    expect(summaryLine({ swaps: 1, tokens: 1 }, "live")).toBe("1 swap, 1 token");
    expect(summaryLine({ swaps: 118, tokens: 99 }, "sample")).toBe("118 swaps, 99 tokens, sample data");
  });
});
