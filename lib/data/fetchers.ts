// Server only. Live data from Helius and CoinGecko. Keys come from the environment and are never logged.
import { parseSwaps, pickCandle, vsMarketPct, type Candle, type HeliusTx, type PriceSeries, type Swap } from "@/lib/stats";

const CG = "https://pro-api.coingecko.com/api/v3";
const HOUR = 3600;

export const hasKeys = () => Boolean(process.env.COINGECKO_API_KEY && process.env.HELIUS_API_KEY);

const TIMEOUT_MS = 15_000;
const BUSY = new Set([429, 502, 503, 504]);

/** A failed API call. Its message is built here, so it is safe to show: no URL, header or key. */
export class ApiError extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}

/**
 * One API call with a time limit, so a stuck call cannot use up the whole request. A busy answer
 * (rate limit or gateway error) is tried once more after a short wait. Network errors are replaced
 * with our own text, because the original can quote the request, which holds a key.
 */
async function call(url: string, label: string, revalidate: number, headers: Record<string, string> = {}): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { accept: "application/json", ...headers },
        next: { revalidate },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      } as RequestInit);
    } catch {
      throw new ApiError(`${label} did not answer`);
    }
    if (attempt > 0 || !BUSY.has(res.status)) return res;
    const after = Number(res.headers.get("retry-after") ?? NaN);
    await new Promise((r) => setTimeout(r, Number.isFinite(after) ? Math.min(Math.max(after, 0), 3) * 1000 : 1000));
  }
}

async function readJson(res: Response, label: string): Promise<any> {
  try { return await res.json(); } catch { throw new ApiError(`${label} sent an incomplete answer`); }
}

async function getJson(url: string, headers: Record<string, string>, label: string, revalidate = HOUR) {
  const res = await call(url, label, revalidate, headers);
  if (!res.ok) throw new ApiError(`${label} failed with status ${res.status}`, res.status);
  return readJson(res, label);
}

export const cg = (path: string, revalidate?: number) =>
  getJson(`${CG}${path}`, { "x-cg-pro-api-key": process.env.COINGECKO_API_KEY ?? "" }, `CoinGecko ${path.split("?")[0]}`, revalidate);

/**
 * When a type filter finds no match in the stretch of history Helius searched, it answers with an
 * error (status 404) that names the signature to continue from, instead of an empty page.
 * Returns that signature, or null if the error is anything else.
 */
export function heliusContinueFrom(body: string): string | null {
  const m = /set to\s+`?([1-9A-HJ-NP-Za-km-z]{32,100})/.exec(body);
  return m ? m[1] : null;
}

/**
 * Up to `pages` pages of 100 swap transactions, newest first. If a later page fails, the newer
 * swaps already loaded are kept: a shorter recent history is still correct, so no need to fail.
 */
export async function heliusSwaps(wallet: string, pages = 5): Promise<HeliusTx[]> {
  const out: HeliusTx[] = [];
  let before = "";
  for (let p = 0; p < pages; p++) {
    const url = `https://api.helius.xyz/v0/addresses/${wallet}/transactions?api-key=${process.env.HELIUS_API_KEY}&type=SWAP&limit=100${before ? `&before=${before}` : ""}`;
    let page: HeliusTx[];
    try {
      const res = await call(url, "Helius swaps", 600);
      if (!res.ok) {
        const next = heliusContinueFrom(await res.text().catch(() => ""));
        if (!next || next === before) throw new ApiError(`Helius swaps failed with status ${res.status}`, res.status);
        before = next; // no swaps in that stretch, keep searching older history
        continue;
      }
      page = await readJson(res, "Helius swaps");
    } catch (e) {
      if (!out.length) throw e;
      console.error("Older swaps skipped:", e instanceof ApiError ? e.message : "unknown error");
      break;
    }
    if (!page.length) break;
    out.push(...page);
    before = page[page.length - 1].signature;
    if (page.length < 100) break;
  }
  return out;
}

/**
 * Wallet PnL, all pages merged into one response. The endpoint returns up to `per_page` tokens per
 * page sorted by realised PnL, so stopping at page 1 drops the biggest losers. When `total_tokens`
 * is given we page until it is reached, even if the server sends fewer rows than we asked for
 * (it may cap per_page). Rows are deduplicated by address, and a page that adds nothing new stops
 * the loop, in case the server ignores `page`.
 */
export async function walletPnl(wallet: string, maxPages = 5): Promise<any> {
  const PER_PAGE = 300;
  let first: any = null;
  const rows: any[] = [];
  const seen = new Set<string>();
  for (let page = 1; page <= maxPages; page++) {
    const json = await cg(`/onchain/wallets/${wallet}/pnl?networks=solana&per_page=${PER_PAGE}&page=${page}`, 600);
    const a = json?.data?.attributes;
    const pageRows: any[] = a?.token_stats ?? [];
    if (!first) first = json;
    let added = 0;
    for (const r of pageRows) {
      const key = `${r?.address ?? ""}|${r?.network ?? ""}`;
      if (r?.address && seen.has(key)) continue;
      if (r?.address) seen.add(key);
      rows.push(r);
      added++;
    }
    const total = Number(a?.total_tokens);
    if (!added) break;
    if (Number.isFinite(total) && total > 0) { if (rows.length >= total) break; }
    else if (pageRows.length < PER_PAGE) break;
  }
  if (first?.data?.attributes) first.data.attributes.token_stats = rows;
  return first;
}

/** Run tasks with a small concurrency limit. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}

/**
 * From a token's pools (as listed by CoinGecko, main pool first), the first pool that pairs the
 * token with the swap's quote asset. The token may be the pool's base or its quote (a SOL/TOKEN
 * pool lists SOL as base), so the side is returned for the OHLCV call. null if no pool pairs them.
 */
export function pickPool(pools: any[], token: string, quote: string): { address: string; side: "base" | "quote" } | null {
  const id = (p: any, k: string) => p?.relationships?.[k]?.data?.id;
  for (const p of pools) {
    const address = p?.attributes?.address;
    if (!address) continue;
    const base = id(p, "base_token"), q = id(p, "quote_token");
    if (q === `solana_${quote}` && base !== `solana_${quote}` && (!base || base === `solana_${token}`)) return { address, side: "base" };
    if (base === `solana_${quote}` && q === `solana_${token}`) return { address, side: "quote" };
  }
  return null;
}

/** Price the most recent `max` swaps against their pool's minute candle. null where not enough data. */
export async function priceSwaps(swaps: Swap[], max = 20): Promise<(number | null)[]> {
  const recent = swaps.slice(-max);
  // One pools lookup per token, shared across quote assets.
  const poolCache = new Map<string, Promise<any[]>>();
  const poolFor = async (token: string, quote: string) => {
    if (!poolCache.has(token)) poolCache.set(token, cg(`/onchain/networks/solana/tokens/${token}/pools`, 86400)
      .then((j: any) => j.data ?? [])
      .catch(() => []));
    return pickPool(await poolCache.get(token)!, token, quote);
  };
  return mapLimit(recent, 5, async (s) => {
    try {
      const pool = await poolFor(s.token, s.quote);
      if (!pool) return null;
      const minute = Math.floor(s.ts / 60) * 60;
      // token=base|quote asks for the traded token's price in the other token, whichever side it sits on.
      const j: any = await cg(`/onchain/networks/solana/pools/${pool.address}/ohlcv/minute?aggregate=1&limit=30&currency=token&token=${pool.side}&before_timestamp=${minute + 60}`, 86400);
      const picked = pickCandle((j.data?.attributes?.ohlcv_list ?? []) as Candle[], s.ts);
      return picked ? vsMarketPct(s, picked.candle[4]) : null;
    } catch { return null; }
  });
}

/** Solana mint addresses of the CoinGecko top 100 by market cap. */
export async function top100Mints(): Promise<Set<string>> {
  const [markets, list] = await Promise.all([
    cg("/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1", 86400),
    cg("/coins/list?include_platform=true", 86400),
  ]);
  const ids = new Set((markets as any[]).map((m) => m.id));
  const mints = new Set<string>();
  for (const c of list as any[]) if (ids.has(c.id) && c.platforms?.solana) mints.add(c.platforms.solana);
  return mints;
}

const DAY = 86400;
/** market_chart/range gives hourly prices for windows up to 90 days and daily prices beyond that. */
const HOURLY_WINDOW = 89 * DAY;

/**
 * Split [from, to] into windows of at most 89 days, newest first, so each call returns hourly
 * prices. A position held for minutes compared against daily SOL and BTC prices would read 0%,
 * and positions opened before the first daily point would be dropped. After `maxHourly` windows
 * the older rest is one window (daily prices, padded by a day so its first point is not late).
 */
export function rangeWindows(from: number, to: number, maxHourly = 4): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  let end = to + HOUR;
  const start = from - HOUR;
  while (end > start) {
    if (out.length === maxHourly) { out.push({ from: start - DAY, to: end }); break; }
    const begin = Math.max(start, end - HOURLY_WINDOW);
    out.push({ from: begin, to: end });
    end = begin;
  }
  return out;
}

/** USD price series for SOL or BTC over [from, to], merged from hourly windows, oldest first. */
export async function priceRange(id: "solana" | "bitcoin", from: number, to: number): Promise<PriceSeries> {
  const parts = await Promise.all(rangeWindows(from, to).map((w) =>
    cg(`/coins/${id}/market_chart/range?vs_currency=usd&from=${w.from}&to=${w.to}`, HOUR).then((j: any) => (j.prices ?? []) as PriceSeries)));
  const byTime = new Map<number, number>();
  for (const p of parts.flat()) byTime.set(p[0], p[1]);
  return [...byTime].sort((a, b) => a[0] - b[0]);
}

export { parseSwaps };
