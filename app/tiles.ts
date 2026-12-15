import type { Report } from "@/lib/data/report";
import { duration, hourLabel, pct, plural, share, times, usd } from "@/lib/format";

export interface Tile {
  title: string;
  value: string;
  detail: string;
  empty?: boolean;
}

const NED = "Not enough data";

/** Turn a report into the six tiles and the risk line. Plain English, data only. */
export function tilesFor(r: Report): { tiles: Tile[]; risk: string } {
  const e = r.execution;
  const execution: Tile = e.avgPct === null
    ? { title: "Execution vs market", value: NED, detail: "No swaps could be matched to a minute candle.", empty: true }
    : {
        title: "Execution vs market",
        // Under 0.005% rounds to 0.00%, so "0.00% worse" would read oddly: say in line instead.
        value: Math.abs(e.avgPct) < 0.005
          ? "In line with market"
          : `${Math.abs(e.avgPct).toFixed(2)}% ${e.avgPct > 0 ? "better" : "worse"}`,
        detail: `Average of ${plural(e.priced, "recent swap")} against the pool's minute candle.${e.notEnoughData ? ` ${e.notEnoughData} had no candle nearby.` : ""}`,
      };

  // Missing tokens are always the lowest results: the true win rate can only be the same or lower,
  // and the average loss is not known. Say so rather than show a figure that is too good.
  const missing = r.missingTokens;
  const missingNote = `${plural(missing, "token")} with the lowest results ${missing === 1 ? "is" : "are"} missing from this data.`;

  const w = r.winRate;
  const win: Tile = w.rate === null
    ? { title: "Win rate", value: NED, detail: "No tokens with a realised result yet.", empty: true }
    : { title: "Win rate", value: missing ? `At most ${share(w.rate)}` : share(w.rate), detail: `${w.wins} of ${plural(w.wins + w.losses, "token")} closed with a realised profit.${missing ? ` ${missingNote}` : ""}` };

  const wl = r.winLoss;
  const winLoss: Tile = wl.avgWinUsd === null && wl.avgLossUsd === null
    ? { title: "Average win vs average loss", value: NED, detail: "No realised results yet.", empty: true }
    : missing
    ? {
        title: "Average win vs average loss",
        // With no loss seen yet, some wins may be missing too, so neither average is known.
        ...(wl.avgWinUsd !== null && wl.avgLossUsd !== null
          ? { value: `${usd(wl.avgWinUsd)} vs incomplete` }
          : { value: NED, empty: true }),
        detail: `Per token, realised. ${missingNote}`,
      }
    : {
        title: "Average win vs average loss",
        value: `${wl.avgWinUsd === null ? "none" : usd(wl.avgWinUsd)} vs ${wl.avgLossUsd === null ? "none" : usd(wl.avgLossUsd)}`,
        detail: wl.ratio === null
          ? "Per token, realised profit and loss."
          : wl.ratio >= 1
            ? `Per token, realised. Wins average ${times(wl.ratio)} the size of losses.`
            : `Per token, realised. Losses average ${times(1 / wl.ratio)} the size of wins.`,
      };

  const hold: Tile = r.hold.medianSeconds === null
    ? { title: "Typical hold time", value: NED, detail: "No matched buys and sells in recent swaps.", empty: true }
    : { title: "Typical hold time", value: duration(r.hold.medianSeconds), detail: `Median across ${plural(r.hold.lots, "closed position")}.` };

  const { best, worst } = r.hours;
  const hours: Tile = !best || !worst
    ? { title: "Best and worst hour", value: NED, detail: "Needs at least two hours with three or more closed positions.", empty: true }
    : {
        title: "Best and worst hour",
        value: `${hourLabel(best.hour)} best, ${hourLabel(worst.hour)} worst`,
        detail: `Average return on positions opened in that hour: ${pct(best.avgReturnPct, 1)} vs ${pct(worst.avgReturnPct, 1)}. Times in ${r.timeZone}.`,
      };

  const lt = r.longTail;
  const longTail: Tile = !lt
    ? { title: "Long tail vs majors", value: NED, detail: r.hold.lots ? "No closed positions outside the top 100 could be compared." : "No closed positions in tokens outside the top 100.", empty: true }
    : {
        title: "Long tail vs majors",
        value: `${pct(lt.longTailAvgPct, 1)} vs SOL ${pct(lt.solAvgPct, 1)}`,
        detail: `Average return on ${plural(lt.lots, "position")} outside the CoinGecko top 100. BTC over the same periods: ${pct(lt.btcAvgPct, 1)}.`,
      };

  const risk = r.risk
    ? `Largest single token: ${r.risk.symbol || "unknown"} at ${share(r.risk.share)} of traded volume (${usd(r.risk.volumeUsd)} of ${usd(r.risk.totalUsd)}).${missing ? ` ${plural(missing, "token")} not counted.` : ""}`
    : "Largest single token: not enough data.";

  return { tiles: [execution, win, winLoss, hold, hours, longTail], risk };
}

/** Line above the tiles: "118 swaps, 99 tokens, sample data". Singular for 1. */
export function summaryLine(r: Pick<Report, "swaps" | "tokens">, source: "live" | "sample"): string {
  return `${plural(r.swaps, "swap")}, ${plural(r.tokens, "token")}${source === "sample" ? ", sample data" : ""}`;
}
