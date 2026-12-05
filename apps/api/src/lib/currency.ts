import { config } from "../config";
import { AppError } from "../utils";

/** Units of each currency per 1 USD (static fallback table; replace/extend with a paid FX feed if needed). */
export const STATIC_USD_RATES: Record<string, number> = {
  USD: 1, INR: 83.0, EUR: 0.92, GBP: 0.79, JPY: 150, AUD: 1.52, CAD: 1.36, SGD: 1.34,
  AED: 3.6725, CNY: 7.2, CHF: 0.88, NZD: 1.65, ZAR: 18.5, SEK: 10.5, BRL: 5.0, MXN: 17.0,
  THB: 35.5, SAR: 3.75, HKD: 7.8, KRW: 1350, MYR: 4.7, IDR: 15800,
};

export const SUPPORTED_CURRENCIES = Object.keys(STATIC_USD_RATES);

export interface RateTable {
  provider: "static" | "live";
  asOf: string;
  rates: Record<string, number>; // per 1 USD
}

export function staticTable(): RateTable {
  return { provider: "static", asOf: "built-in", rates: { ...STATIC_USD_RATES } };
}

/** 1 `from` = ? `to` */
export function rateBetween(from: string, to: string, table: RateTable): number {
  const f = from.toUpperCase();
  const t = to.toUpperCase();
  if (f === t) return 1;
  const rf = table.rates[f];
  const rt = table.rates[t];
  if (!rf || !rt) throw new AppError(400, `Unsupported currency: ${!rf ? f : t}`, "unsupported_currency");
  return rt / rf;
}

export function convert(amount: number, from: string, to: string, table: RateTable): number {
  return amount * rateBetween(from, to, table);
}

let cache: { table: RateTable; at: number } | null = null;
const TTL_MS = 6 * 60 * 60 * 1000;

/** Returns the active rate table. `FX_PROVIDER=live` pulls open.er-api.com (cached 6h) and falls back to static. */
export async function getRates(): Promise<RateTable> {
  if (config.fxProvider !== "live") return staticTable();
  if (cache && Date.now() - cache.at < TTL_MS) return cache.table;
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error(`fx http ${res.status}`);
    const json = (await res.json()) as { rates?: Record<string, number>; time_last_update_utc?: string };
    if (!json.rates) throw new Error("fx payload missing rates");
    const table: RateTable = {
      provider: "live",
      asOf: json.time_last_update_utc || new Date().toISOString(),
      rates: { ...STATIC_USD_RATES, ...json.rates },
    };
    cache = { table, at: Date.now() };
    return table;
  } catch (err) {
    console.warn("[fx] live rates unavailable, using static table:", (err as Error).message);
    return cache?.table ?? staticTable();
  }
}

export const currencyCode = (c: string) => c.trim().toUpperCase();
