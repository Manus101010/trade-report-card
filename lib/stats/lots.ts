import type { ClosedLot, Swap } from "./types";

const EPS = 1e-12;

/**
 * Match sells to earlier buys of the same token and quote asset, first in first out.
 * Sells with no earlier buy in the history (bought before the history starts, or received
 * by transfer) are ignored. Open buys are not returned.
 */
export function closedLots(swaps: Swap[]): ClosedLot[] {
  const sorted = [...swaps].sort((a, b) => a.ts - b.ts);
  const open = new Map<string, { qty: number; ts: number; price: number }[]>();
  const lots: ClosedLot[] = [];
  for (const s of sorted) {
    const key = `${s.token}|${s.quote}`;
    const price = s.quoteAmount / s.tokenAmount;
    const queue = open.get(key) ?? [];
    open.set(key, queue);
    if (s.side === "buy") {
      queue.push({ qty: s.tokenAmount, ts: s.ts, price });
      continue;
    }
    let remaining = s.tokenAmount;
    while (remaining > EPS && queue.length) {
      const head = queue[0];
      const qty = Math.min(head.qty, remaining);
      lots.push({
        token: s.token,
        quote: s.quote,
        qty,
        buyTs: head.ts,
        sellTs: s.ts,
        buyPrice: head.price,
        sellPrice: price,
        returnPct: ((price - head.price) / head.price) * 100,
      });
      head.qty -= qty;
      remaining -= qty;
      if (head.qty <= EPS) queue.shift();
    }
  }
  return lots;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const a = [...values].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

/** Tile 4. Median time between buy and sell over closed lots, in seconds. */
export function typicalHold(lots: ClosedLot[]) {
  return { medianSeconds: median(lots.map((l) => l.sellTs - l.buyTs)), lots: lots.length };
}

/**
 * Merge lots that come from the same buy into one closed position. A buy sold in several parts
 * gives one lot per sell; counted as they are, one position sold in ten parts would count as ten
 * "closed positions" and outweigh the rest in hold time, best hour and long tail. The merged
 * position uses quantity weighted averages for sell price and sell time, so its return is exact
 * and its hold time is the average time each token was held. Only the sold part is included.
 */
export function closedPositions(lots: ClosedLot[]): ClosedLot[] {
  const groups = new Map<string, ClosedLot[]>();
  for (const l of lots) {
    const key = `${l.token}|${l.quote}|${l.buyTs}|${l.buyPrice}`;
    const g = groups.get(key);
    if (g) g.push(l); else groups.set(key, [l]);
  }
  return [...groups.values()].map((g) => {
    if (g.length === 1) return g[0];
    const qty = g.reduce((a, l) => a + l.qty, 0);
    const sellPrice = g.reduce((a, l) => a + l.sellPrice * l.qty, 0) / qty;
    const sellTs = Math.round(g.reduce((a, l) => a + l.sellTs * l.qty, 0) / qty);
    const { token, quote, buyTs, buyPrice } = g[0];
    return { token, quote, qty, buyTs, sellTs, buyPrice, sellPrice, returnPct: ((sellPrice - buyPrice) / buyPrice) * 100 };
  });
}
