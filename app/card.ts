import type { Report } from "@/lib/data/report";
import { summaryLine, tilesFor } from "./tiles";

export interface CardData {
  wallet: string;
  subtitle: string;
  tiles: { title: string; value: string; empty: boolean }[];
  risk: string;
  footer: string;
}

/** Shorten a wallet for display: first 4 and last 4 characters. */
export function shortWallet(w: string): string {
  return w.length > 12 ? `${w.slice(0, 4)}...${w.slice(-4)}` : w;
}

/** Font size for a card tile value so it stays inside the tile (two lines only at the smallest size). */
export function valueFontSize(value: string): number {
  if (value.length > 30) return 22;
  if (value.length > 16) return 26;
  return 34;
}

/** Copy for the share card. Built from tilesFor so it always matches the page. */
export function cardFor(r: Report, source: "live" | "sample"): CardData {
  const { tiles, risk } = tilesFor(r);
  return {
    wallet: shortWallet(r.wallet),
    subtitle: summaryLine(r, source),
    tiles: tiles.map((t) => ({ title: t.title, value: t.value, empty: Boolean(t.empty) })),
    risk,
    footer: "Data by CoinGecko API",
  };
}
