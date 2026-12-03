// The fear index is not on Binance. Yahoo's chart JSON and the Cboe daily
// file both omit Access-Control-Allow-Origin, so a browser on this static
// page cannot read them directly. r.jina.ai echoes the page origin and returns
// the upstream body. Yahoo is the live-ish quote; Cboe's daily close is the
// fallback. Neither is an official Cboe widget.

const YAHOO_URL = "https://query2.finance.yahoo.com/v8/finance/chart/%5EVIX?range=5d&interval=1d";
const CBOE_URL = "https://cdn.cboe.com/api/global/us_indices/daily_prices/VIX_History.csv";
const RELAY = "https://r.jina.ai/";

export const VIX_ATTEMPTS = Object.freeze([
  { source: "yahoo", via: "relay", url: RELAY + YAHOO_URL },
  { source: "cboe", via: "relay", url: RELAY + CBOE_URL },
]);

export function parseYahooVix(text) {
  const raw = String(text || "");
  const price = raw.match(/"regularMarketPrice"\s*:\s*([0-9]+(?:\.[0-9]+)?)/);
  if (!price) return null;
  const value = Number(price[1]);
  if (!inVixRange(value)) return null;
  const time = raw.match(/"regularMarketTime"\s*:\s*(\d{9,12})/);
  const seconds = time ? Number(time[1]) : NaN;
  const asOf = seconds >= 946_684_800 && seconds <= 4_102_444_800 ? seconds * 1000 : null;
  return { value, asOf, source: "yahoo", label: "雅虎公开报价" };
}

export function parseCboeVix(text) {
  const lines = String(text || "").split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const cells = lines[i].split(",").map((cell) => cell.trim());
    if (cells.length < 5) continue;
    if (!/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(cells[0])) continue;
    const value = Number(cells[4]);
    if (!inVixRange(value)) continue;
    return { value, asOf: cells[0], source: "cboe", label: "Cboe 日线收盘" };
  }
  return null;
}

export async function fetchVix(fetchImpl = fetch, signal) {
  for (const attempt of VIX_ATTEMPTS) {
    if (signal?.aborted) return null;
    try {
      const response = await fetchImpl(attempt.url, { signal, cache: "no-store", mode: "cors" });
      if (!response?.ok) continue;
      const text = await response.text();
      const parsed = attempt.source === "yahoo" ? parseYahooVix(text) : parseCboeVix(text);
      if (parsed) return { ...parsed, via: attempt.via };
    } catch (error) {
      if (error?.name === "AbortError") return null;
    }
  }
  return null;
}

function inVixRange(value) {
  return value >= 3 && value <= 150;
}
