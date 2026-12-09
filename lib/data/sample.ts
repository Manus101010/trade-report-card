// The committed fixture wallet, used when live keys are not configured.
import pnl from "@/fixtures/DrCGQYmx-cg-pnl.json";
import txs from "@/fixtures/DrCGQYmx-helius-swaps.json";
import priced from "@/fixtures/DrCGQYmx-priced-swaps.json";
import type { HeliusTx } from "@/lib/stats";
import { buildReport } from "./report";

export const SAMPLE_WALLET = "DrCGQYmxENb6xv5UhPzTU6TBKLifqmTvpZAhf7NA3UC4";

export function sampleReport(timeZone: string) {
  return buildReport({
    wallet: SAMPLE_WALLET,
    txs: txs as unknown as HeliusTx[],
    pnlJson: pnl,
    executionValues: (priced as { vsClosePct?: number }[]).map((p) => p.vsClosePct ?? null),
    top100Mints: new Set(),
    sol: [],
    btc: [],
    timeZone,
  });
}
