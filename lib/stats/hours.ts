import type { ClosedLot } from "./types";

/** Hour of day 0 to 23 for a unix time in an IANA time zone. */
export function hourOf(ts: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone }).formatToParts(new Date(ts * 1000));
  return Number(parts.find((p) => p.type === "hour")!.value) % 24;
}

export interface HourBucket {
  hour: number;
  trades: number;
  avgReturnPct: number;
}

/**
 * Tile 5. Group closed lots by the local hour the position was opened and average their return.
 * Hours with fewer than minTrades lots are left out. Needs at least two qualifying hours,
 * and no result when every qualifying hour has the same average (no best or worst to show).
 */
export function bestWorstHour(lots: ClosedLot[], timeZone: string, minTrades = 3) {
  const sums = new Map<number, { n: number; sum: number }>();
  for (const l of lots) {
    const h = hourOf(l.buyTs, timeZone);
    const b = sums.get(h) ?? { n: 0, sum: 0 };
    b.n++;
    b.sum += l.returnPct;
    sums.set(h, b);
  }
  const byHour: HourBucket[] = [...sums]
    .map(([hour, b]) => ({ hour, trades: b.n, avgReturnPct: b.sum / b.n }))
    .sort((a, b) => a.hour - b.hour);
  const ok = byHour.filter((b) => b.trades >= minTrades);
  if (ok.length < 2) return { best: null, worst: null, byHour };
  const best = ok.reduce((a, b) => (b.avgReturnPct > a.avgReturnPct ? b : a));
  const worst = ok.reduce((a, b) => (b.avgReturnPct < a.avgReturnPct ? b : a));
  if (best.avgReturnPct === worst.avgReturnPct) return { best: null, worst: null, byHour };
  return { best, worst, byHour };
}
