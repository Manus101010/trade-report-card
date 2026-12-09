import type { Report } from "@/lib/data/report";
import { tilesFor } from "./tiles";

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

/** Font size for a card tile value so long values stay on two lines at most. */
export function valueFontSize(value: string): number {
  if (value.length > 30) return 22;
  if (value.length > 22) return 26;
  return 34;
}

/** Copy for the share card. Built from tilesFor so it always matches the page. */
export function cardFor(r: Report, source: "live" | "sample"): CardData {
  const { tiles, risk } = tilesFor(r);
  return {
    wallet: shortWallet(r.wallet),
    subtitle: `${r.swaps} swaps, ${r.tokens} tokens${source === "sample" ? ", sample data" : ""}`,
    tiles: tiles.map((t) => ({ title: t.title, value: t.value, empty: Boolean(t.empty) })),
    risk,
    footer: "Data by CoinGecko API",
  };
}
