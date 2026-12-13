import { QUOTE_MINTS, WSOL, type Swap } from "./types";

// Minimal shape of a Helius enhanced transaction that we read.
export interface HeliusTx {
  signature: string;
  slot?: number;
  timestamp: number;
  fee: number;
  feePayer: string;
  transactionError?: unknown;
  accountData?: {
    account: string;
    nativeBalanceChange: number;
    tokenBalanceChanges?: { userAccount?: string; mint: string }[];
  }[];
  tokenTransfers?: { mint: string; tokenAmount: number; fromUserAccount?: string; toUserAccount?: string }[];
}

/**
 * Turn one Helius transaction into a Swap using the wallet's own net balance changes.
 * Works when events.swap is empty (Titan, OKX, Meteora, Pump). Returns null unless the
 * wallet moved exactly one quote asset and one other token in opposite directions.
 */
export function parseSwap(tx: HeliusTx, wallet: string): Swap | null {
  if (tx.transactionError) return null;
  const net = new Map<string, number>();
  const add = (mint: string, v: number) => net.set(mint, (net.get(mint) ?? 0) + v);

  // SOL: the wallet's net native change, adding back the fee if it paid. wSOL token legs are
  // skipped because they double count when the swap wraps or unwraps SOL.
  const acc = tx.accountData?.find((a) => a.account === wallet);
  if (acc) add(WSOL, (acc.nativeBalanceChange + (tx.feePayer === wallet ? tx.fee : 0)) / 1e9);
  // Token account rent: opening a token account for a new token moves about 0.002 SOL from the
  // wallet into that account, and closing it moves it back. That is not part of the trade price,
  // so add back the native change of the wallet's own token accounts (not wSOL ones).
  if (acc) {
    let rent = 0;
    for (const a of tx.accountData ?? []) {
      if (a.account === wallet) continue;
      const tbc = a.tokenBalanceChanges ?? [];
      if (tbc.some((c) => c.userAccount === wallet) && tbc.every((c) => c.mint !== WSOL)) rent += a.nativeBalanceChange;
    }
    if (rent) add(WSOL, rent / 1e9);
  }
  for (const t of tx.tokenTransfers ?? []) {
    if (t.mint === WSOL) continue;
    if (t.toUserAccount === wallet) add(t.mint, t.tokenAmount);
    if (t.fromUserAccount === wallet) add(t.mint, -t.tokenAmount);
  }

  const moved = [...net].filter(([m, v]) => Math.abs(v) > (m === WSOL ? 1e-6 : 1e-9));
  const quotes = moved.filter(([m]) => QUOTE_MINTS.has(m));
  const others = moved.filter(([m]) => !QUOTE_MINTS.has(m));
  if (quotes.length !== 1 || others.length !== 1) return null;
  const [quote, q] = quotes[0];
  const [token, a] = others[0];
  if (q * a >= 0) return null;
  return {
    sig: tx.signature,
    ts: tx.timestamp,
    token,
    quote,
    side: a > 0 ? "buy" : "sell",
    quoteAmount: Math.abs(q),
    tokenAmount: Math.abs(a),
  };
}

/**
 * Parse, drop duplicates, and sort oldest first. Block times are whole seconds and a second
 * holds two or three slots, so a buy and a quick sell can share a timestamp. Ties are broken by
 * slot, then by input position reversed (Helius lists newest first, also within a slot), so a
 * same second sell is not placed before the buy it closes.
 */
export function parseSwaps(txs: HeliusTx[], wallet: string): Swap[] {
  const seen = new Set<string>();
  const out: { s: Swap; slot: number; i: number }[] = [];
  txs.forEach((tx, i) => {
    if (seen.has(tx.signature)) return;
    seen.add(tx.signature);
    const s = parseSwap(tx, wallet);
    if (s) out.push({ s, slot: tx.slot ?? 0, i });
  });
  return out.sort((x, y) => x.s.ts - y.s.ts || x.slot - y.slot || y.i - x.i).map((o) => o.s);
}
