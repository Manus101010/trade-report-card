// One place that turns a wallet into a report. Used by /api/report and /api/card.
import { buildReport, lotRange, type Report } from "./report";
import { hasKeys, heliusSwaps, parseSwaps, priceRange, priceSwaps, top100Mints, walletPnl } from "./fetchers";
import { SAMPLE_WALLET, sampleReport } from "./sample";

export type GetReportResult =
  | { ok: true; source: "live" | "sample"; report: Report }
  | { ok: false; status: number; error: string };

export async function getReport(wallet: string, timeZone: string): Promise<GetReportResult> {
  if (!hasKeys()) {
    if (wallet === SAMPLE_WALLET) return { ok: true, source: "sample", report: sampleReport(timeZone) };
    return { ok: false, status: 503, error: "Live data is not switched on yet. Try the sample wallet." };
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
    return { ok: true, source: "live", report };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return { ok: false, status: 502, error: `Could not load this wallet. ${message}` };
  }
}
