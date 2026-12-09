import { ImageResponse } from "next/og";
import { NextResponse } from "next/server";
import { cardFor, valueFontSize } from "@/app/card";
import { getReport } from "@/lib/data/get";
import { isWallet, safeTimeZone } from "@/lib/format";

export const runtime = "nodejs";
export const maxDuration = 60;

const C = { bg: "#020617", tile: "#0f172a", border: "#1e293b", text: "#f1f5f9", muted: "#94a3b8", dim: "#64748b", accent: "#34d399", warn: "#fcd34d" };

export async function GET(req: Request) {
  const url = new URL(req.url);
  const wallet = (url.searchParams.get("wallet") ?? "").trim();
  const timeZone = safeTimeZone(url.searchParams.get("tz"));
  if (!isWallet(wallet)) return NextResponse.json({ error: "That does not look like a Solana wallet address." }, { status: 400 });

  const r = await getReport(wallet, timeZone);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  const card = cardFor(r.report, r.source);

  const image = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.bg, color: C.text, padding: 56, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 22, color: C.accent, letterSpacing: 2 }}>TRADING REPORT CARD</div>
            <div style={{ fontSize: 44, marginTop: 6 }}>{card.wallet}</div>
          </div>
          <div style={{ fontSize: 22, color: C.muted }}>{card.subtitle}</div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 20, marginTop: 36 }}>
          {card.tiles.map((t) => (
            <div key={t.title} style={{ display: "flex", flexDirection: "column", width: 344, height: 150, padding: 24, background: C.tile, border: `2px solid ${C.border}`, borderRadius: 18 }}>
              <div style={{ fontSize: 20, color: C.muted }}>{t.title}</div>
              <div style={{ fontSize: valueFontSize(t.value), marginTop: 14, color: t.empty ? C.dim : C.text }}>{t.value}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", marginTop: 24, fontSize: 20, color: C.warn }}>{card.risk}</div>
        <div style={{ display: "flex", marginTop: "auto", justifyContent: "space-between", fontSize: 18, color: C.dim }}>
          <div>{card.footer}</div>
          <div>Data only, not advice</div>
        </div>
      </div>
    ),
    { width: 1200, height: 675 },
  );
  image.headers.set("Cache-Control", "public, max-age=300");
  return image;
}
