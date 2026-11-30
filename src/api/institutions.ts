/**
 * Institutions and well-known investors (quant_ai markets/institutions.py, 2026-11-29): tracked funds' 13F
 * positions, 5%+ stakes (13D / 13G), insiders' trades (Form 4), short interest and news about short sellers,
 * activists and famous funds.
 */
import { authHeaders, hostUrl } from "../auth";
import { MARKETS_BASE } from "./markets";

export type FundStyle = "conviction" | "quant";
export type PositionStatus = "new" | "added" | "trimmed" | "exited" | "held" | "none";

export interface FundPosition {
  fund: string; name: string; zh: string; who: string; style: FundStyle;
  period: string; quarter: string; prev_period: string | null; filed: string | null; stale: boolean;
  shares: number; prev_shares: number; value: number; pct_book: number | null;
  status: PositionStatus; change_pct: number | null;
  puts: number; puts_value: number; prev_puts: number; calls: number; calls_value: number;
}

export interface OwnershipFiling {
  accession: string; form: string; filed: string; event_date: string | null; issuer_name: string | null;
  ticker: string | null; filer_cik: number | null; filer_name: string | null; pct: number | null; shares: number | null;
  prev_pct: number | null; kind: "13D" | "13G"; fund: string | null; url: string;
}

export interface InsiderTrade {
  accession: string; seq: number; ticker: string; owner: string; title: string; tx_date: string; code: string | null;
  shares: number | null; price: number | null; value: number | null; owned_after: number | null; plan: number;
  direction: number; url: string; filed: string;
}

export interface ShortState {
  date: string; shares_short: number | null; prior_shares: number | null; prior_date: string | null;
  pct_float: number | null; ratio: number | null; float_shares: number | null; inst_pct: number | null;
  insider_pct: number | null; change_pct: number | null;
  history: { date: string; shares_short: number | null; pct_float: number | null }[];
}

export interface InstNews {
  url: string; date: string; title: string; source: string | null; actor: string; actor_name: string;
  actor_kind: "short" | "activist" | "fund"; direction: number; symbols: string[];
}

export interface InstitutionDetail {
  symbol: string; funds: FundPosition[]; ownership: OwnershipFiling[]; insiders: InsiderTrade[];
  short: ShortState | null; news: InstNews[];
}

export interface InstitutionSummary {
  funds: { holders: number; quarter: string | null; new: number; added: number; trimmed: number; exited: number;
           puts: number; names: string[]; quant_holders: number; quant_puts: number };
  insiders: { buys: number; buy_value: number; sells: number; sell_value: number; planned_sells: number };
  stakes_90d: number;
  news_30d: number;
  latest: { kind: string; date: string; who: string; title?: string; value?: number | null; pct?: number | null;
            prev_pct?: number | null; direction?: number } | null;
  short: ShortState | null;
}

export interface InstitutionsMeta {
  last_run: Record<string, number>;
  cusips_pending: number;
  funds: { key: string; name: string; zh: string; who: string; style: FundStyle; quarter: string | null }[];
}

export interface FeedItem {
  kind: "13f" | "stake" | "insider" | "short" | "news";
  date: string; symbols: string[]; actor: string; actor_zh: string; who?: string; style?: FundStyle | null;
  news_kind?: "short" | "activist" | "fund"; direction: number; text: string; text_zh: string;
  detail: string; detail_zh: string; url: string; value?: number | null; planned?: boolean; followed: boolean;
}

async function call<T>(path: string): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(`${MARKETS_BASE}${path}`, { headers: authHeaders() });
  } catch {
    throw new Error(`quant_ai is not reachable on ${hostUrl(18000)}`);
  }
  const body = await resp.json().catch(() => ({}));
  if (!resp.ok || body.status !== "success") throw new Error(body.message || body.detail || `HTTP ${resp.status}`);
  return body as T;
}

export const fetchInstitutionSummary = () =>
  call<{ symbols: Record<string, InstitutionSummary>; meta: InstitutionsMeta }>("/institutions/summary");
export const fetchInstitutionDetail = (symbol: string) =>
  call<InstitutionDetail>(`/institutions/${encodeURIComponent(symbol)}`);
export const fetchInstitutionFeed = (days: number, scope: "all" | "mine") =>
  call<{ items: FeedItem[]; days: number; scope: string; meta: InstitutionsMeta }>(`/institutions/feed?days=${days}&scope=${scope}`);
