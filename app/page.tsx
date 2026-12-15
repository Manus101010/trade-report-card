"use client";

import { useEffect, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import type { Report } from "@/lib/data/report";
import { isWallet } from "@/lib/format";
import { summaryLine, tilesFor } from "./tiles";

const SAMPLE = "DrCGQYmxENb6xv5UhPzTU6TBKLifqmTvpZAhf7NA3UC4";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; report: Report; source: "live" | "sample"; cardUrl: string };

export default function Home() {
  const [wallet, setWallet] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const { publicKey } = useWallet();
  const lastKey = useRef<string | null>(null);
  // Live reports can take up to a minute. Only the latest request may update the page, so a slow
  // earlier wallet cannot replace the report for the wallet asked for last.
  const requestId = useRef(0);

  // When a wallet connects, fill the input with its address and load the report once.
  useEffect(() => {
    const key = publicKey?.toBase58() ?? null;
    if (key && key !== lastKey.current) load(key);
    lastKey.current = key;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicKey]);

  async function load(address: string) {
    const w = address.trim();
    const id = ++requestId.current;
    setWallet(w);
    if (!isWallet(w)) return setState({ kind: "error", message: "That does not look like a Solana wallet address." });
    setState({ kind: "loading" });
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const qs = `wallet=${encodeURIComponent(w)}&tz=${encodeURIComponent(tz)}`;
      const res = await fetch(`/api/report?${qs}`);
      // A platform timeout answers with a plain text page, not JSON.
      const j = await res.json().catch(() => null);
      if (id !== requestId.current) return;
      if (!res.ok || !j) return setState({ kind: "error", message: j?.error ?? "The report took too long to load. Try again in a minute." });
      setState({ kind: "done", report: j.report, source: j.source, cardUrl: `/api/card?${qs}` });
    } catch {
      if (id !== requestId.current) return;
      setState({ kind: "error", message: "Could not reach the server. Check your connection and try again." });
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:py-16">
      <header className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Trading Report Card</h1>
        <p className="mt-2 text-slate-400">Paste a Solana wallet to see how it trades. Data only, no advice.</p>
      </header>

      <form
        className="flex flex-col gap-3 sm:flex-row"
        onSubmit={(e) => { e.preventDefault(); load(wallet); }}
      >
        <input
          aria-label="Solana wallet address"
          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 font-mono text-sm outline-none focus:border-emerald-400"
          placeholder="Solana wallet address"
          value={wallet}
          onChange={(e) => setWallet(e.target.value)}
          spellCheck={false}
        />
        <button
          type="submit"
          disabled={state.kind === "loading"}
          className="rounded-lg bg-emerald-500 px-5 py-3 font-medium text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
        >
          {state.kind === "loading" ? "Loading" : "Get report card"}
        </button>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <ConnectButton />
        <button type="button" onClick={() => load(SAMPLE)} className="text-emerald-400 underline underline-offset-4">
          Try a sample wallet
        </button>
      </div>

      <section className="mt-10" aria-live="polite">
        {state.kind === "loading" && <Loading />}
        {state.kind === "error" && <p className="rounded-lg border border-rose-800 bg-rose-950/40 p-4 text-rose-200">{state.message}</p>}
        {state.kind === "done" && <Results report={state.report} source={state.source} cardUrl={state.cardUrl} />}
      </section>

      <footer className="mt-16 text-xs text-slate-500">Data by CoinGecko API. Swaps from Helius.</footer>
    </main>
  );
}

function ConnectButton() {
  const { publicKey, connecting, disconnect } = useWallet();
  const { setVisible } = useWalletModal();
  if (publicKey) {
    const k = publicKey.toBase58();
    return (
      <span className="text-slate-400">
        Connected {k.slice(0, 4)}...{k.slice(-4)}{" "}
        <button type="button" onClick={() => disconnect()} className="text-emerald-400 underline underline-offset-4">
          Disconnect
        </button>
      </span>
    );
  }
  return (
    <button type="button" onClick={() => setVisible(true)} disabled={connecting} className="text-emerald-400 underline underline-offset-4 disabled:opacity-60">
      {connecting ? "Connecting" : "Connect wallet"}
    </button>
  );
}

function Loading() {
  return (
    <div>
      <p className="mb-4 text-sm text-slate-400">Reading swaps and pricing them against minute candles. This can take up to a minute.</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-36 animate-pulse rounded-xl border border-slate-800 bg-slate-900" />
        ))}
      </div>
    </div>
  );
}

function Results({ report, source, cardUrl }: { report: Report; source: "live" | "sample"; cardUrl: string }) {
  const { tiles, risk } = tilesFor(report);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 text-sm text-slate-400">
        <span className="font-mono break-all">{report.wallet}</span>
        <span>{summaryLine(report, source)}</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((t) => (
          <article key={t.title} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="text-sm text-slate-400">{t.title}</h2>
            <p className={`mt-2 text-2xl font-semibold ${t.empty ? "text-slate-500" : ""}`}>{t.value}</p>
            <p className="mt-2 text-sm text-slate-400">{t.detail}</p>
          </article>
        ))}
      </div>
      <p className="mt-4 rounded-lg border border-amber-900/60 bg-amber-950/30 p-4 text-sm text-amber-200">{risk}</p>
      <p className="mt-3 text-xs text-slate-500">Data by CoinGecko API</p>
      <ShareCard url={cardUrl} wallet={report.wallet} />
    </div>
  );
}

function ShareCard({ url, wallet }: { url: string; wallet: string }) {
  const [copied, setCopied] = useState(false);
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(url, window.location.href).toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked, the image link still works */ }
  }
  return (
    <section className="mt-10" aria-label="Share card">
      <h2 className="mb-3 text-lg font-semibold">Share your report card</h2>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="Report card image" width={1200} height={675} className="w-full rounded-xl border border-slate-800" />
      <div className="mt-3 flex flex-wrap gap-3">
        <a href={url} download={`report-card-${wallet.slice(0, 6)}.png`} className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-emerald-400">
          Download image
        </a>
        <button type="button" onClick={copyLink} className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:border-emerald-400">
          {copied ? "Link copied" : "Copy image link"}
        </button>
      </div>
    </section>
  );
}
