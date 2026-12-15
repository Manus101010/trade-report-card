// One place that turns a wallet into a report. Used by /api/report and /api/card.
import { buildReport, lotRange, type Report, type ReportInputs } from "./report";
import { ApiError, hasKeys, heliusSwaps, parseSwaps, priceRange, priceSwaps, top100Mints, walletPnl } from "./fetchers";
import { SAMPLE_WALLET, sampleReport } from "./sample";

export type GetReportResult =
  | { ok: true; source: "live" | "sample"; report: Report }
  | { ok: false; status: number; error: string };

type Majors = Pick<ReportInputs, "top100Mints" | "sol" | "btc">;
const NO_MAJORS: Majors = { top100Mints: new Set(), sol: [], btc: [] };

/**
 * Top 100 list plus SOL and BTC prices. Only the long tail tile uses them, so if any call fails
 * that tile shows "Not enough data" and the other five still load. All or nothing: without the
 * top 100 list every token would count as long tail, so the prices are dropped too.
 */
async function majorsData(range: { from: number; to: number }): Promise<Majors> {
  try {
    const [top100, sol, btc] = await Promise.all([
      top100Mints(),
      priceRange("solana", range.from, range.to),
      priceRange("bitcoin", range.from, range.to),
    ]);
    return { top100Mints: top100, sol, btc };
  } catch (e) {
    console.error("Long tail tile skipped:", e instanceof ApiError ? e.message : "unknown error");
    return NO_MAJORS;
  }
}

export async function getReport(wallet: string, timeZone: string): Promise<GetReportResult> {
  if (!hasKeys()) {
    if (wallet === SAMPLE_WALLET) return { ok: true, source: "sample", report: sampleReport(timeZone) };
    return { ok: false, status: 503, error: "Live data is not switched on yet. Try the sample wallet." };
  }
  try {
    const [txs, pnlJson] = await Promise.all([heliusSwaps(wallet), walletPnl(wallet)]);
    const swaps = parseSwaps(txs, wallet);
    const range = lotRange(txs, wallet);
    const [executionValues, majors] = await Promise.all([
      priceSwaps(swaps),
      range ? majorsData(range) : Promise.resolve(NO_MAJORS),
    ]);
    const report = buildReport({ wallet, txs, pnlJson, executionValues, ...majors, timeZone });
    return { ok: true, source: "live", report };
  } catch (e) {
    // The sample wallet always has saved data to show, labelled as sample data.
    if (wallet === SAMPLE_WALLET) return { ok: true, source: "sample", report: sampleReport(timeZone) };
    // Only our own messages are shown: anything else could quote a request that holds a key.
    if (e instanceof ApiError && e.status === 429) {
      return { ok: false, status: 503, error: "The data service is busy right now. Wait a minute and try again." };
    }
    const detail = e instanceof ApiError ? ` ${e.message}.` : "";
    return { ok: false, status: 502, error: `Could not load this wallet.${detail} Try again in a minute.` };
  }
}
