// Display helpers. Plain English, no dashes.
export const isWallet = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s.trim());

export function safeTimeZone(tz: string | null | undefined): string {
  if (!tz) return "UTC";
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return tz; } catch { return "UTC"; }
}

export function pct(v: number, digits = 2): string {
  const s = Math.abs(v).toFixed(digits);
  const sign = Number(s) === 0 ? "" : v > 0 ? "+" : "−";
  return `${sign}${s}%`;
}

export function usd(v: number): string {
  const a = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  // Pick the unit after rounding, so 999,990 shows as $1.0M rather than $1000.0K.
  if (Number((a / 1e6).toFixed(1)) >= 1000) return `${sign}$${(a / 1e9).toFixed(1)}B`;
  if (Number((a / 1e3).toFixed(1)) >= 1000) return `${sign}$${(a / 1e6).toFixed(1)}M`;
  if (Number(a.toFixed(2)) >= 1000) return `${sign}$${(a / 1e3).toFixed(1)}K`;
  if (a >= 1) return `${sign}$${a.toFixed(2)}`;
  if (a === 0) return "$0";
  return `${sign}<$1`;
}

export function duration(seconds: number): string {
  const units: [number, string][] = [[86400, "day"], [3600, "hour"], [60, "minute"]];
  const parts: string[] = [];
  let rest = Math.round(seconds);
  for (const [size, name] of units) {
    const n = Math.floor(rest / size);
    if (n > 0 && parts.length < 2) { parts.push(`${n} ${name}${n === 1 ? "" : "s"}`); rest -= n * size; }
    else if (parts.length) break;
  }
  return parts.length ? parts.join(" ") : "under a minute";
}

export function hourLabel(h: number): string {
  const suffix = h < 12 ? "am" : "pm";
  const n = h % 12 === 0 ? 12 : h % 12;
  return `${n}${suffix}`;
}

/** Whole percent. Only exactly 0 or 1 shows as 0% or 100%: 199 wins of 200 reads 99%, not 100%. */
export function share(v: number): string {
  let n = Math.round(v * 100);
  if (n >= 100 && v < 1) n = 99;
  if (n <= 0 && v > 0) n = 1;
  return `${n}%`;
}

/** "1 swap", "3 swaps". */
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "12.3 times", capped at "over 100 times". For ratios of 1 or more. */
export function times(r: number): string {
  return r >= 100 ? "over 100 times" : `${r.toFixed(1)} times`;
}
