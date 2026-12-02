// Tiny cached fetch for the data spike. Never logs keys or full URLs with keys.
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const CACHE = ".cache/spike";
mkdirSync(CACHE, { recursive: true });

export function env(name) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is empty. Fill it in .env.local`);
  return v;
}

// label = safe, key-free description used for the cache key and logs
export async function cachedGet(label, url, headers = {}) {
  const file = `${CACHE}/${createHash("sha1").update(label).digest("hex")}.json`;
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const res = await fetch(url, { headers: { accept: "application/json", ...headers } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${label}`);
  const json = await res.json();
  writeFileSync(file, JSON.stringify(json));
  console.log(`  fetched ${label}`);
  return json;
}

export const cg = (path) =>
  cachedGet(`cg:${path}`, `https://pro-api.coingecko.com/api/v3${path}`, {
    "x-cg-pro-api-key": env("COINGECKO_API_KEY"),
  });

export const helius = (path, params = "") =>
  cachedGet(
    `helius:${path}?${params}`,
    `https://api.helius.xyz${path}?api-key=${env("HELIUS_API_KEY")}${params ? "&" + params : ""}`,
  );
