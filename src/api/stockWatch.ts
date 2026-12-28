/**
 * Stock Watch: is each watched product for sale on amazon.de, new or "like new", and at what price. Written
 * every 20 to 60 minutes by the separate stock_watch project; quant_ai hands its latest.json over (stock_watch_api.py).
 */
import { authHeaders, hostUrl } from "../auth";

export type Condition = "new" | "like_new";
export type StockStatus = "in_stock" | "out" | "not_listed" | "unknown";

export interface Offer {
  cond: string; price: number; seller: string; note: string;
  delivery: string;      // Amazon's words, German; empty = it can be ordered but has no date
  eta: string | null;    // the first delivery day, ISO
  in_stock: boolean;     // it has a delivery date, near or far
}

export interface Variant {
  asin: string; label: string; url: string;
  checked_at: number | null;             // last time its offers were read; null = never
  error: string | null;                  // why the newest attempt failed
  new: Offer | null; like_new: Offer | null; very_good: Offer | null;
  low: Record<Condition, number | null>; // lowest price seen since watching began
  hit: boolean;                          // in stock, new or like new
}

/** One condition across a product's configurations: in stock, only orderable without a date, or absent. */
export interface ConditionStock { state: "in" | "wait" | "none"; count: number; from: number | null }

export interface WatchTarget {
  id: string; name: string; name_zh: string;
  want: Condition[];                     // these raise an alert and decide status, from_price and in_stock
  stock: Record<Condition, ConditionStock>;
  status: StockStatus; from_price: number | null; in_stock: number;
  oldest_check: number | null; failing: number; variants: Variant[];
}

export interface StockEvent {
  id: number; at: number; target: string; asin: string; label: string; cond: Condition;
  kind: "in" | "out" | "price"; price: number | null; old_price: number | null; seller: string;
}

export interface StockWatchData {
  generated_at: number; site: string; location: string | null; discovered_at: number | null;
  last_run: { at: number; checked: number; failed: number; not_reached?: number; problems: string[]; refused?: boolean } | null;
  next_at: number | null;                // when the next check is planned
  slow: boolean;                         // Amazon refused a check within the last day: hourly for now
  targets: WatchTarget[]; events: StockEvent[];
}

export async function fetchStockWatch(): Promise<StockWatchData> {
  const res = await fetch(`${hostUrl(18000)}/api/stock-watch`, { headers: authHeaders() });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message ?? data?.detail ?? `HTTP ${res.status}`);
  return data as StockWatchData;
}
