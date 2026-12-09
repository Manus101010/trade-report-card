import { NextResponse } from "next/server";
import { getReport } from "@/lib/data/get";
import { isWallet, safeTimeZone } from "@/lib/format";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const wallet = (url.searchParams.get("wallet") ?? "").trim();
  const timeZone = safeTimeZone(url.searchParams.get("tz"));
  if (!isWallet(wallet)) return NextResponse.json({ error: "That does not look like a Solana wallet address." }, { status: 400 });

  const r = await getReport(wallet, timeZone);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ source: r.source, report: r.report });
}
