import { NextResponse } from "next/server";
import { buildReport, lotRange } from "@/lib/data/report";
import { hasKeys, heliusSwaps, parseSwaps, priceRange, priceSwaps, top100Mints, walletPnl } from "@/lib/data/fetchers";
import { SAMPLE_WALLET, sampleReport } from "@/lib/data/sample";
import { isWallet, safeTimeZone } from "@/lib/format";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const wallet = (url.searchParams.get("wallet") ?? "").trim();
  const timeZone = safeTimeZone(url.searchParams.get("tz"));
  if (!isWallet(wallet)) return NextResponse.json({ error: "That does not look like a Solana wallet address." }, { status: 400 });

  if (!hasKeys()) {
    if (wallet === SAMPLE_WALLET) return NextResponse.json({ source: "sample", report: sampleReport(timeZone) });
    return NextResponse.json({ error: "Live data is not switched on yet. Try the sample wallet." }, { status: 503 });
  }

  try {
    const [txs, pnlJson] = await Promise.all([heliusSwaps(wallet), walletPnl(wallet)]);
    const swaps = parseSwaps(txs, wallet);
    const range = lotRange(txs, wallet);
    const [executionValues, mints, sol, btc] = await Promise.all([
      priceSwaps(swaps),
      range ? top100Mints() : Promise.resolve(new Set<string>()),
      range ? priceRange("solana", range.from, range.to) : Promise.resolve([]),
      range ? priceRange("bitcoin", range.from, range.to) : Promise.resolve([]),
    ]);
    const report = buildReport({ wallet, txs, pnlJson, executionValues, top100Mints: mints, sol, btc, timeZone });
    return NextResponse.json({ source: "live", report });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: `Could not load this wallet. ${message}` }, { status: 502 });
  }
}
