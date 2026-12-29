import { authHeaders, hostUrl } from "../auth";
/**
 * The user's portfolio, global markets and daily briefs, served by quant_ai's markets routes
 * on the host (/api/markets/...). Those routes answer only requests from this machine, which
 * the browser is, so no token is attached.
 *
 * Replaces api/holdings.ts (quant_api's Java/MySQL holdings), which is deprecated: the
 * portfolio moved from job_agent's dashboard into quant_ai on 2026-10-22.
 */

export const MARKETS_BASE = `${hostUrl(18000)}/api/markets`;

export type Session = "overnight" | "pre" | "regular" | "post" | "closed";
export type Side = "buy" | "sell" | "dividend" | "fee" | "split";

export interface Quote {
  symbol?: string;
  name?: string;
  price?: number | null;
  prev_close?: number | null;
  session?: Session;
  regular_price?: number | null;
  session_change?: number | null;
  session_change_pct?: number | null;
  // The day is measured from this price (2026-11-12): the previous trading day's after-hours end
  // ("post_close"), or the previous regular close when that could not be fetched ("prev_close").
  ref_price?: number | null;
  ref_date?: string | null;
  ref_basis?: "post_close" | "prev_close" | null;
  stale?: boolean;
  pending?: boolean;
  error?: string;
  fetched_at?: number;
  // "nasdaq" | "nasdaq-batch" normally; "cnbc" in extended/closed sessions or when Nasdaq did not answer
  source?: string;
  price_basis?: string;
  volume?: number | null;      // shares traded in the latest session (today's so far while it trades)
}

export type LotOrderStatus = "open" | "partial" | "closed";

export interface LotAllocationInput {
  buy_id: number;
  quantity: number;
}

export interface BuyOrderMatchSlice {
  sell_id: number;
  trade_date: string;
  quantity: number;
  sell_price: number;
  pnl: number;
  explicit: boolean;
}

export interface BuyOrderLot {
  id: number;
  trade_date: string;
  symbol: string;
  quantity: number;
  price: number;
  fee: number;
  unit_cost: number;
  note: string;
  open_qty: number;
  closed_qty: number;
  status: LotOrderStatus;
  realized_pnl: number;
  matches: BuyOrderMatchSlice[];
  fifo_open_qty: number;
  fifo_closed_qty: number;
  fifo_status: LotOrderStatus;
  fifo_realized_pnl: number;
  split_factor?: number;
  live_price?: number | null;
  price_diff_pct?: number | null;
  open_market_value?: number;
  open_cost?: number;
  open_pnl?: number;
  open_pnl_pct?: number | null;
}

export interface MatchedBuyLotSlice {
  buy_id: number;
  buy_date: string;
  buy_price: number;
  unit_cost: number;
  quantity: number;
  pnl: number;
  explicit: boolean;
}

export interface SellOrderRecord {
  id: number;
  trade_date: string;
  symbol: string;
  quantity: number;
  price: number;
  fee: number;
  note: string;
  avg_cost: number;
  profit: number;
  fifo_profit: number;
  swing_unit_cost: number;
  swing_profit: number;
  lot_allocations: LotAllocationInput[] | null;
  matched_lots: MatchedBuyLotSlice[];
}

export interface Holding {
  symbol: string;
  quantity: number;
  cost: number;
  avg_cost: number;
  fifo_cost: number;
  fifo_avg_cost: number;
  realized: number;
  fifo_realized: number;
  dividends: number;
  trades: number;
  quote: Quote;
  market_value?: number;
  unrealized?: number;
  unrealized_pct?: number | null;
  fifo_unrealized?: number;
  day_change?: number | null;
  day_change_pct?: number | null;
  day_pnl?: number | null;
  ref_change?: number | null;
  ref_change_pct?: number | null;
  ref_pnl?: number | null;
  // the week: from the after-hours end before this trading week (normally last Friday), on today's shares
  week_ref_price?: number | null;
  week_ref_date?: string | null;
  week_change?: number | null;
  week_change_pct?: number | null;
  week_pnl?: number | null;
  weight?: number | null;
  buy_orders?: BuyOrderLot[];
  sell_orders?: SellOrderRecord[];
  swing_realized?: number;
  open_lots_cost?: number;
  open_lots_avg?: number | null;
  open_lots_unrealized?: number;
  breakeven_price?: number | null;
  raw_breakeven_price?: number | null;
}

export interface WatchItem {
  symbol: string;
  note?: string;
  quote: Quote;
  day_change?: number | null;
  day_change_pct?: number | null;
  ref_change?: number | null;
  ref_change_pct?: number | null;
}

export interface Transaction {
  id: number;
  trade_date: string;
  trade_time?: string | null;
  symbol: string;
  side: Side;
  quantity: number;
  price: number;
  fee: number;
  fx_rate_eur?: number | null;
  note?: string;
  budget_sync?: number;
  budget_entry_id?: number | null;
  sale_avg_cost?: number;           // sells: the average cost the sale realised against
  sale_profit?: number;             // sells: (price - that average) x shares - fee
  sale_fifo_profit?: number;
  sale_swing_cost?: number;
  sale_swing_profit?: number;
  lot_allocations?: LotAllocationInput[] | null;
  matched_lots?: MatchedBuyLotSlice[];
}

export interface Totals {
  market_value: number;
  cost: number;
  day_pnl: number;
  day_pnl_pct: number | null;
  ref_pnl?: number;
  ref_pnl_pct?: number | null;
  ref_basis?: "post_close" | "prev_close" | "mixed" | null;
  realized: number;
  dividends: number;
  unrealized: number;
  unrealized_pct: number | null;
  fifo_cost: number;
  fifo_unrealized: number;
  fifo_realized: number;
  fees?: number;
  swing_realized?: number;
  open_lots_cost?: number;
  unpriced_count?: number;
  total_cost_all?: number;
  total_fifo_cost_all?: number;
}

export interface BackupStatus {
  ok: boolean | null;
  at: string | null;
  error: string | null;
  target_dir_exists: boolean;
  target_exists: boolean;
  pending: boolean;
}

export interface GlobalItem {
  symbol: string;
  name: string;
  price?: number;
  change?: number;
  change_pct?: number;
  prev_close?: number;
  currency?: string;
  trade_time?: string;
  full_name?: string;
  fetched_at?: number | null;
}

export interface Exchange {
  code: string;
  name: string;
  open: boolean;
  local_time: string;
  hours: string;
  tz: string;
  indices: GlobalItem[];
  stocks: GlobalItem[];
}

export interface Country {
  code: string;
  name: string;
  flag: string;
  open: boolean;
  exchanges: Exchange[];
}

export interface GlobalState {
  regions: { name: string; countries: Country[] }[];
  any_open: boolean;
  refreshing: boolean;
  refresh_seconds: number | null;
}

export interface PortfolioState {
  transactions: Transaction[];
  holdings: Holding[];
  closed: Holding[];
  watchlist: WatchItem[];
  /** the Indices module's quotes, refreshed with the holdings (2026-11-04) */
  indices?: IndexItem[];
  totals: Totals;
  problems: string[];
  session: Session;
  session_label: string;
  refresh_seconds: number | null;
  watch_refresh_seconds: number | null;
  next_session_in: number | null;
  us_time: string;
  usd_cny: number | null;
  tx_types: Record<Side, string>;
  server_time: number;
  refreshing: boolean;
  global: GlobalState;
  cash: number;
  backup?: BackupStatus;
  /** analysts' consensus per held or watched stock (quant_ai markets/analysts.py, 2026-11-11) */
  analysts?: Record<string, AnalystSummary>;
}

// ---- Analysts' ratings and price targets (Yahoo via yfinance; one row per firm, its newest change + history)
export interface AnalystChange {
  firm: string;
  graded_at: string;            // UTC, ISO
  direction: -1 | 0 | 1;        // downgrade or cut target / neither / upgrade or raised target
  action?: string | null;
  tier1?: boolean;
  pt_change_pct?: number | null;
  text: string;
  text_zh?: string;
}

export interface AnalystDrift30d {
  target_mean_chg_pct?: number | null;
  buy_pct_chg?: number | null;
  since_day: string;
  snapshots: number;
}

export interface AnalystSummary {
  target_mean?: number | null;
  target_median?: number | null;
  target_high?: number | null;
  target_low?: number | null;
  price?: number | null;
  buy?: number;
  hold?: number;
  sell?: number;
  analysts?: number | null;
  fetched_at?: number | null;
  error?: string | null;
  error_at?: number | null;
  up_30d: number;
  down_30d: number;
  upgrades_30d?: number;
  downgrades_30d?: number;
  pt_up_30d?: number;
  pt_down_30d?: number;
  pt_avg_chg_30d?: number | null;
  tier1_down_7d?: number;
  drift_30d?: AnalystDrift30d | null;
  /** the newest change when it is under 7 days old */
  latest: AnalystChange | null;
  /** highest-priority change in the last 7 days (never masked by minor/neutral updates) */
  top_alert?: AnalystChange | null;
  recent_7d?: AnalystChange[];
}

export interface AnalystNews {
  title: string;
  url: string;
  date: string;                 // YYYYMMDD
  source?: string | null;
}

export interface AnalystHistoryItem {
  graded_at: string;
  action: string | null;
  rating: string | null;
  from_rating: string | null;
  target: number | null;
  prior_target: number | null;
  pt_change_pct?: number | null;
  direction: -1 | 0 | 1;
  text: string;
  text_zh?: string;
}

export interface AnalystFirm {
  firm: string;
  graded_at: string;
  age_days: number;
  stale: boolean;               // newest change over a year old: probably no longer covering
  tier1?: boolean;
  rating: string | null;        // the firm's own word (Overweight, Market Perform...)
  rating_bucket: "Buy" | "Hold" | "Sell" | null;
  from_rating: string | null;
  action: string | null;        // up / down / main / init / reit
  target: number | null;
  prior_target: number | null;
  pt_change_pct?: number | null;
  direction: -1 | 0 | 1;
  text: string;
  text_zh?: string;
  news: AnalystNews | null;
  history_count?: number;
  history?: AnalystHistoryItem[];
}

export interface AnalystDetail {
  symbol: string;
  summary: AnalystSummary | Record<string, never>;
  firms: AnalystFirm[];
  refresh?: {
    symbol: string;
    status: string;
    new_changes?: number;
    headlines?: number;
    error?: string;
  };
}

export interface Candle {
  time: number | string;
  open: number;
  high: number;
  low: number;
  close: number;
  /** null: not known (an after-hours bar the quote's per-minute readings do not cover). */
  volume: number | null;
  session?: Session;
  partial?: boolean;
}

/** The 1D chart's fixed time axis: the whole trading day, from its overnight session at 21:00 ET the evening
 * before to the end of after-hours (ET wall-clock encoded as UTC seconds, like intraday candle times). */
export interface ChartAxis {
  day: string;
  start: number;
  end: number;
  sessions: { session: Session; start: number; end: number }[];
}

export interface ChartData {
  symbol: string;
  range: string;
  /** Bar size: 1min, 5min, 30min, 1h or 1d. */
  interval: string;
  candles: Candle[];
  prev_close?: number | null;
  axis?: ChartAxis | null;
  /** An expired chart from the cache... */
  stale?: boolean;
  /** ...with a refresh under way behind it: ask again shortly. */
  refreshing?: boolean;
  /** 1D: each session's volume where known (extended sessions from the quote's per-minute readings). */
  session_volume?: Partial<Record<Session, number>>;
  /** Some after-hours bars have no volume: CNBC's own after-hours figures carry junk prints. */
  post_volume_unknown?: boolean;
}

export type BriefKind = "asia_europe" | "us" | "outlook" | "flash";

export interface BriefMeta {
  id: number;
  kind: BriefKind;
  session_date: string;
  topic: string;
  status: "running" | "done" | "failed";
  attempts: number;
  trigger: string;
  started_at: number | null;
  finished_at: number | null;
  duration_s: number | null;
  headline_zh: string | null;
  headline_en: string | null;
  error: string | null;
  model: string | null;
  cost_usd: number | null;
}

export interface Prediction {
  id: number;
  brief_id: number;
  kind: BriefKind;
  symbol: string;
  name: string | null;
  exchange: string;
  target_date: string;
  op: ">=" | "<=" | "abs>=" | "abs<=";
  threshold: number;
  confidence: number | null;
  text_zh: string | null;
  text_en: string | null;
  status: "pending" | "hit" | "miss" | "void";
  actual: number | null;
  note: string | null;
}

export interface BriefPeerTrigger {
  symbol: string;
  name?: string;
  move_pct: number | null;
  session?: string | null;
}

export interface Brief extends BriefMeta {
  body_zh: string | null;
  body_en: string | null;
  sources: { title: string; url: string }[];
  predictions: Prediction[];
  context: {
    symbol: string;
    name: string;
    move_pct: number | null;
    session: string | null;
    peers?: BriefPeerTrigger[];
  } | null;
}

export interface PredictionStats {
  total: number;
  scored: number;
  hits: number;
  pending: number;
  hit_rate: number | null;
  brier: number | null;
  mean_confidence: number | null;
}

export interface CalibrationBucket {
  range: string;
  scored: number;
  hit_rate: number | null;
  mean_confidence?: number | null;
  gap?: number | null;
}

export interface Scorecard {
  overall: PredictionStats;
  deduped_overall?: PredictionStats;
  rolling_30d?: PredictionStats;
  by_kind: Record<string, PredictionStats>;
  by_horizon?: Record<string, PredictionStats>;
  by_op?: Record<string, PredictionStats>;
  calibration: CalibrationBucket[];
  legacy_excluded?: number;
  recent: Prediction[];
}

export interface BriefsResponse {
  briefs: BriefMeta[];
  kinds: Record<string, { title: string; due_session: string | null; running: boolean }>;
  claude_found: boolean;
  flash_threshold: number;
  bellwethers: Record<string, string>;
}

export interface MacroState {
  groups: { name: string; items: GlobalItem[] }[];
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(`${MARKETS_BASE}${path}`, { ...init, headers: { ...authHeaders(), ...(init?.headers as Record<string, string> | undefined) } });
  } catch {
    throw new Error(`quant_ai is not reachable on ${hostUrl(18000)}`);
  }
  const body = await resp.json().catch(() => ({}));
  if (!resp.ok || body.status !== "success") {
    throw new Error(body.message || body.detail || `HTTP ${resp.status}`);
  }
  return body as T;
}

const post = <T>(path: string, payload: unknown) =>
  call<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });

export const fetchPortfolio = (force = false) => call<PortfolioState>(`/portfolio/state${force ? "?force=1" : ""}`);
export const fetchAnalysts = (symbol: string, force = false) =>
  call<AnalystDetail>(`/analysts/${encodeURIComponent(symbol)}${force ? "?force=1" : ""}`);
/** prefetch: a range fetched ahead; the server never lets its refresh hold up the chart being looked at. */
export const fetchChart = (symbol: string, range: string, interval?: string, prefetch = false) =>
  call<ChartData>(
    `/portfolio/chart?symbol=${encodeURIComponent(symbol)}&range=${range}${interval ? `&interval=${interval}` : ""}${prefetch ? "&prefetch=1" : ""}`
  );

export interface SaveResult {
  id: number;
  state: PortfolioState;
}
export const saveTransaction = (data: Record<string, unknown>) => post<SaveResult>("/portfolio/tx/save", { data });
export const deleteTransaction = (id: number) => post<{ state: PortfolioState }>("/portfolio/tx/delete", { id });
export const addWatch = (symbol: string) => post<{ symbol: string; state: PortfolioState }>("/portfolio/watch/add", { symbol });
export const removeWatch = (symbol: string) => post<{ state: PortfolioState }>("/portfolio/watch/remove", { symbol });

export interface IrishCgtPeriodSummary {
  period: string;
  due_date: string;
  disposal_count: number;
  proceeds_usd: number;
  cost_usd: number;
  gross_gains_usd: number;
  allowable_losses_usd: number;
  restricted_losses_usd: number;
  net_gain_usd: number;
  proceeds_eur: number;
  cost_eur: number;
  gross_gains_eur: number;
  allowable_losses_eur: number;
  restricted_losses_eur: number;
  net_gain_eur: number;
  exemption_eur: number;
  taxable_gain_eur: number;
  estimated_tax_eur: number;
}

export interface IrishCgtDisposalRow {
  sell_id: number;
  sell_date: string;
  period: "initial" | "later";
  symbol: string;
  buy_id: number;
  buy_date: string;
  quantity: number;
  buy_cost_usd: number;
  buy_fx: number | null;
  buy_cost_eur: number | null;
  sell_proceeds_usd: number;
  sell_fx: number | null;
  sell_proceeds_eur: number | null;
  gain_usd: number;
  gain_eur: number | null;
  bed_and_breakfast: boolean;
  repurchase_buy_ids: number[];
  restricted_loss_eur: number;
  restricted_loss_usd: number;
  note: string;
}

export interface IrishCgtWarning {
  sell_id: number;
  sell_date: string;
  symbol: string;
  restricted_loss_usd: number;
  restricted_loss_eur: number | null;
  repurchase_buy_ids: number[];
}

export interface IrishCgtReport {
  year: number;
  available_years: number[];
  exemption_limit_eur: number;
  cgt_rate: number;
  initial_period: IrishCgtPeriodSummary;
  later_period: IrishCgtPeriodSummary;
  full_year: Omit<IrishCgtPeriodSummary, "period" | "due_date">;
  disposals: IrishCgtDisposalRow[];
  bed_and_breakfast_warnings: IrishCgtWarning[];
  missing_fx_dates: string[];
  fx_complete: boolean;
}

export interface RevolutImportRow {
  row: number;
  trade_date: string;
  trade_time: string | null;
  symbol: string;
  side: Side;
  quantity: number;
  price: number;
  fee: number;
  fx_rate_eur: number | null;
  request_id: string;
  note: string;
  reason?: string;
}

export interface RevolutPreviewResult {
  to_import: RevolutImportRow[];
  duplicates: RevolutImportRow[];
  ignored: { row: number; trade_date: string; type: string; reason: string }[];
  errors: string[];
  validation_problems: string[];
}

export interface RevolutCommitResult {
  imported: number;
  duplicates: number;
  ignored: number;
  state: PortfolioState;
}

async function downloadCsv(path: string, fallbackName: string): Promise<void> {
  const resp = await fetch(`${MARKETS_BASE}${path}`, { headers: { ...authHeaders() } });
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}));
    throw new Error(body.message || body.detail || `HTTP ${resp.status}`);
  }
  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const fetchIrishCgt = (year?: number) =>
  call<IrishCgtReport>(`/portfolio/cgt${year != null ? `?year=${year}` : ""}`);
export const downloadIrishCgtCsv = (year: number) =>
  downloadCsv(`/portfolio/cgt/export?year=${year}`, `irish_cgt_${year}.csv`);
export const downloadTransactionsCsv = () =>
  downloadCsv("/portfolio/tx/export", "portfolio_transactions.csv");
export const triggerBackupNow = () =>
  post<{ ok: boolean; backup: BackupStatus; state: PortfolioState }>("/portfolio/backup/now", {});
export const previewRevolutImport = (csvText: string, invertFx = true) =>
  post<RevolutPreviewResult>("/portfolio/import/revolut/preview", { csv_text: csvText, invert_fx: invertFx });
export const commitRevolutImport = (csvText: string, invertFx = true, syncCash = false) =>
  post<RevolutCommitResult>("/portfolio/import/revolut/commit", {
    csv_text: csvText,
    invert_fx: invertFx,
    sync_cash: syncCash,
  });

export const fetchMacro = () => call<MacroState>("/macro");

/** Indices module on the Holdings page (2026-11-04): picked from a catalog, kept server-side. */
export interface IndexItem extends GlobalItem {
  group: string;
}
export interface IndexCatalogEntry {
  symbol: string;
  name: string;
  group: string;
  shown: boolean;
}
export interface IndicesState {
  items: IndexItem[];
  catalog: IndexCatalogEntry[];
  refresh_seconds: number;
}
export const fetchIndices = () => call<IndicesState>("/indices");
export const setIndexShown = (symbol: string, shown: boolean) => post<IndicesState>("/indices", { symbol, shown });
/** A catalog index's or currency's chart (2026-12-29): closes only, t = epoch seconds (intraday) or YYYY-MM-DD. */
export type IndexChartRange = "1d" | "1w" | "1m" | "3m" | "6m" | "1y" | "5y" | "max";
export interface IndexChart {
  symbol: string;
  name: string;
  group: string;
  range: IndexChartRange;
  intraday: boolean;
  decimals: number;
  points: { t: number | string; c: number }[];
  first: number | null;
  last: number | null;
  change: number | null;
  change_pct: number | null;
}
export const fetchIndexChart = (symbol: string, range: IndexChartRange) =>
  call<IndexChart>(`/indices/chart?symbol=${encodeURIComponent(symbol)}&range=${range}`);
export const fetchBriefs = (kind = "", q = "") => {
  const qs = new URLSearchParams();
  if (kind) qs.set("kind", kind);
  if (q.trim()) qs.set("q", q.trim());
  const suffix = qs.toString();
  return call<BriefsResponse>(`/briefs${suffix ? `?${suffix}` : ""}`);
};
export const fetchBrief = (id: number) => call<{ brief: Brief }>(`/briefs/${id}`).then((r) => r.brief);
export const runBrief = (kind: string, symbol = "") => post<BriefsResponse & { started: boolean }>("/briefs/run", { kind, symbol });
export const retryBrief = (id: number) => post<BriefsResponse & { started: boolean }>(`/briefs/${id}/retry`, {});
export const fetchScorecard = (recent = 100) => call<Scorecard>(`/predictions/scorecard?recent=${recent}`);
export const setCash = (cash: number) => post<{ cash: number; state: PortfolioState }>("/portfolio/cash/set", { cash });
// ------------------------------------------------------------------ 3-Layer Upcoming Catalysts

export type CatalystLayer = "L1_calendar" | "L2_extracted" | "L3_web";
export type CatalystKind =
  | "earnings"
  | "dividend"
  | "split"
  | "macro"
  | "product"
  | "policy"
  | "legal"
  | "corporate"
  | "analyst";
export type CatalystBucket = "held" | "watchlist" | "macro" | "bellwether";

export interface CatalystSymbolMeta {
  symbol: string;
  name: string;
  bucket: "held" | "watchlist";
  quantity: number;
  weight_pct: number | null;
  unrealized_pct: number | null;
  price: number | null;
  day_change_pct: number | null;
}

export interface CatalystSource {
  title: string;
  url: string;
  layer: CatalystLayer | string;
  date?: string;
}

export interface CatalystEvent {
  id: string;
  event_sig?: string;
  layer: CatalystLayer;
  kind: CatalystKind;
  bucket: CatalystBucket;
  symbol: string;
  listed_as?: string;
  name: string;
  country?: string;
  flag?: string;
  date: string;
  date_precision: "exact" | "approx" | string;
  date_label?: string;
  days_away: number;
  when?: string;
  eps_forecast?: number | null;
  revenue_forecast?: number | null;
  forecast_currency?: string;
  implied_move_pct?: number | null;
  estimates?: number | null;
  fiscal_quarter?: string;
  amount?: number | null;
  pay_date?: string | null;
  currency?: string;
  estimated_payout_usd?: number | null;
  ratio?: string;
  gmt?: string;
  consensus?: string;
  previous?: string;
  weight_pct?: number | null;
  affected_symbols: string[];
  related_holdings: string[];
  impact_level: "high" | "medium" | "low";
  title_zh: string;
  title_en: string;
  detail_zh: string;
  detail_en: string;
  source_title: string;
  source_url: string;
  sources?: CatalystSource[];
  source_count?: number;
}

export interface PerStockCatalysts extends CatalystSymbolMeta {
  direct_count: number;
  spillover_count: number;
  macro_count: number;
  total_count: number;
  next_direct: CatalystEvent | null;
  direct: CatalystEvent[];
  spillover: CatalystEvent[];
  macro: CatalystEvent[];
}

export interface CollectionLayerStatus {
  layer?: string;
  status?: string;
  last_started_at?: number | null;
  last_finished_at?: number | null;
  items_saved?: number | null;
  error?: string | null;
  running: boolean;
  stored_count: number;
  claude_available?: boolean;
}

export interface CatalystsFeedResponse {
  from: string;
  to: string;
  days: number;
  scope: string;
  symbols_meta: CatalystSymbolMeta[];
  per_stock: Record<string, PerStockCatalysts>;
  collection: {
    L2_extracted: CollectionLayerStatus;
    L3_web: CollectionLayerStatus;
  };
  summary: {
    total: number;
    l1: number;
    l2: number;
    l3: number;
    earnings: number;
    macro: number;
    dividends: number;
    catalysts: number;
    held_events: number;
    watch_events: number;
    next_held: CatalystEvent | null;
    next_watch: CatalystEvent | null;
    dismissed_count?: number;
    calendar_coverage_days?: number;
  };
  timeline: CatalystEvent[];
  data_gaps: string[];
}

export const fetchCatalysts = (opts?: {
  scope?: string;
  days?: number;
  symbols?: string[];
  bellwethers?: boolean;
  force?: boolean;
}) => {
  const qs = new URLSearchParams();
  if (opts?.scope) qs.set("scope", opts.scope);
  if (opts?.days) qs.set("days", String(opts.days));
  if (opts?.symbols?.length) qs.set("symbols", opts.symbols.join(","));
  if (opts?.bellwethers === false) qs.set("bellwethers", "0");
  if (opts?.force) qs.set("force", "1");
  const q = qs.toString();
  return call<CatalystsFeedResponse>(`/catalysts${q ? `?${q}` : ""}`);
};

export const triggerCatalystsCollect = (layer: "l2" | "l3" | "all" = "l2", days = 45) =>
  post<{ started: string[]; layers: CatalystsFeedResponse["collection"] }>("/catalysts/collect", { layer, days });

export const dismissCatalyst = (payload: { event_id: string; event_sig?: string; title?: string }) =>
  post<{ dismissed: string; dismissed_count: number }>("/catalysts/dismiss", payload);

export const undismissCatalyst = (payload: { event_id?: string; clear_all?: boolean }) =>
  post<{ dismissed_count: number }>("/catalysts/undismiss", payload);

// ---------------- Q.10 Lot- & Inventory-Aware Swing / Dip Guardrail ----------------

export interface LotAdviceStats {
  bars: number;
  atr14: number | null;
  atr14_pct: number | null;
  rsi14: number | null;
  sma20: number | null;
  drop_1d_pct: number | null;
  drop_1d_atr: number | null;
  drop_3d_pct: number | null;
  drop_3d_atr: number | null;
  stabilized: boolean;
}

export interface LotAdviceCatalyst {
  date: string;
  days_away: number;
  title: string;
  category: string;
  impact: string;
  bucket: string;
}

export interface DipGuardrail {
  verdict: "green" | "amber" | "red";
  headline_zh: string;
  reasons_zh: string[];
  min_spacing_atr: number;
  anchor_lot_id: number | null;
  anchor_cost: number | null;
  latest_lot_id: number | null;
  latest_cost: number | null;
  evaluated_buy_price: number | null;
  spacing_vs_lowest_atr: number | null;
  suggested_buy_limit: number | null;
  recent_pair_tight: {
    lot_a_id: number;
    lot_a_cost: number;
    lot_b_id: number;
    lot_b_cost: number;
    gap_usd: number;
    gap_atr: number | null;
  } | null;
}

export interface LotExitPlan {
  buy_id: number;
  trade_date: string;
  unit_cost: number;
  open_qty: number;
  open_pnl: number | null;
  open_pnl_pct: number | null;
  pnl_atr: number | null;
  tp1_price: number | null;
  tp1_gain_usd: number | null;
  tp2_price: number | null;
  tp2_gain_usd: number | null;
  trail_stop_price: number | null;
  recommended_price: number | null;
  status_code: "hit_tp2" | "hit_tp1" | "green_hold" | "underwater_swing" | "deep_hold";
  advice_zh: string;
}

export interface LotAdviceResponse {
  status: string;
  symbol: string;
  generated_at: string;
  live_price: number | null;
  cash: number;
  symbol_weight_pct: number;
  semi_cluster_weight_pct: number;
  is_semi_cluster: boolean;
  stats: LotAdviceStats;
  empirical_oos: {
    universe_stocks: number;
    oos_years: string;
    oos_2atr_drop_events: number;
    follow_through_1atr_3d_pct: number;
    follow_through_15atr_3d_pct: number;
    immediate_tp15_hit_pct: number;
    immediate_tp15_mean_pct: number;
    spaced_15atr_fill_pct: number;
    spaced_15atr_tp20_hit_pct: number;
    spaced_15atr_mean_pct: number;
  };
  catalysts_7d: LotAdviceCatalyst[];
  has_binary_7d: boolean;
  dip_guardrail: DipGuardrail;
  lot_exit_plans: LotExitPlan[];
}

/** Volume of the held and watched stocks (quant_ai volume.py, 2026-11-21): the latest full session, the last
 *  month (21 sessions) and year (252), totals and average per session. A young listing has fewer sessions. */
export interface VolumeWindow { total: number; avg: number; sessions: number; from: string }
export interface VolumeStats { last_date: string; last_volume: number; month: VolumeWindow; year: VolumeWindow; stale?: boolean }
/** Today's volume by session (quant_ai session_volume.py, 2026-12-04): from 0 when the trading day opens (its overnight
 *  session, 21:00 ET the evening before, since 2026-12-06) through 20:00 ET. */
export interface SessionVolume { overnight?: number | null; pre: number | null; regular: number | null; post: number | null; total: number; at?: number }
export interface TodayVolume {
  day: string | null;            // the trading day the stored figures are for
  trading_day: string;           // the trading day the clock is in
  session: string;               // overnight / pre / regular / post / closed
  at?: number | null;
  final: boolean;                // the after-20:00 pass has run for `day`
  symbols: Record<string, SessionVolume>;
}
export interface VolumeState {
  today?: TodayVolume;
  session?: string;              // the latest completed US session the figures run to
  computed_at?: number;
  groups: { holdings: string[]; watchlist: string[] };
  symbols?: Record<string, VolumeStats>;
  errors?: Record<string, string>;
  windows?: { month: number; year: number };
  refreshing: boolean;
}
export const fetchVolume = () => call<VolumeState>("/portfolio/volume");

export const fetchLotAdvice = (symbol: string, buyPrice?: number | string | null) => {
  const qs = new URLSearchParams({ symbol });
  if (buyPrice !== undefined && buyPrice !== null && String(buyPrice).trim() !== "") {
    const n = Number(buyPrice);
    if (Number.isFinite(n) && n > 0) {
      qs.set("buy_price", String(n));
    }
  }
  return call<LotAdviceResponse>(`/portfolio/lot-advice?${qs.toString()}`);
};

export interface TaskMonitorSummary {
  running_count: number;
  success_today: number;
  failed_today: number;
  total_dags: number;
  active_dags: number;
  job_agent_online: boolean;
  scheduler_running: boolean;
  qdrant_lag?: number | null;
  url_retry_backlog?: number | null;
  backup_ok?: boolean | null;
}

export interface TaskMonitorDataHealth {
  qdrant: {
    points: number | null;
    mongo_matched: number | null;
    lag: number | null;
    ok: boolean;
    error?: string | null;
  };
  url_retry: {
    backlog: number | null;
    ok: boolean;
    error?: string | null;
  };
  backup: {
    ok: boolean;
    last_at?: number | null;
    last_iso?: string | null;
    dir_mounted?: boolean | null;
    error?: string | null;
  };
}

export interface RunningTaskItem {
  source: string;
  dag_id: string;
  task_id: string;
  run_id: string;
  name: string;
  name_en?: string;
  state: string;
  start_date: string | null;
  duration_seconds: number | null;
  can_view_log: boolean;
}

// Display texts in Chinese come with "<field>_en" beside them (quant_ai task_monitor._add_english).
export interface JobAgentInfo {
  name: string;
  name_en?: string;
  url: string;
  port: number;
  is_online: boolean;
  is_scraping_now: boolean;
  schedule: string;
  schedule_en?: string;
  regions_summary?: string | null;
  regions_summary_en?: string | null;
  next_run: {
    next_run_iso: string;
    next_run_display: string;
    countdown: string;
    countdown_en?: string;
  };
  last_success?: string | null;
  last_full_sweep?: string | null;
  launchd_status: string;
  report?: {
    exists: boolean;
    path: string;
    modified_at: string;
    size_kb: number;
    summary: string;
    summary_en?: string;
  };
  has_log: boolean;
}

export interface AirflowTaskInstanceItem {
  task_id: string;
  state: string;
  start_date: string | null;
  end_date: string | null;
  duration: number | null;
}

export interface AirflowDagItem {
  dag_id: string;
  name: string;
  name_en?: string;
  category: string;
  category_en?: string;
  description: string;
  description_en?: string;
  is_paused: boolean;
  schedule: string;
  schedule_display: string;
  schedule_display_en?: string;
  next_run: string | null;
  last_run: {
    run_id: string;
    state: string;
    start_date: string | null;
    end_date: string | null;
    duration_seconds: number | null;
    progress: {
      total: number;
      success: number;
      running: number;
      failed: number;
      percent: number;
    };
  } | null;
  tasks: AirflowTaskInstanceItem[];
}

export interface SystemDaemonItem {
  id: string;
  name: string;
  name_en?: string;
  type: string;
  type_en?: string;
  label: string;
  port: number | null;
  is_port_open: boolean | null;
  pid: number | null;
  status: string;
  description: string;
  description_en?: string;
  log_path: string | null;
}

export interface TaskMonitorResponse {
  status: string;
  timestamp: string;
  summary: TaskMonitorSummary;
  data_health?: TaskMonitorDataHealth;
  running_tasks: RunningTaskItem[];
  job_agent: JobAgentInfo;
  airflow_dags: AirflowDagItem[];
  system_daemons: SystemDaemonItem[];
  categories?: { zh: string; en: string }[];   // the category filter, in order; zh is the category's key
}

export interface TaskLogResponse {
  status: string;
  source: string;
  target_id: string;
  run_id?: string | null;
  task_id?: string | null;
  path?: string;
  total_lines?: number;
  lines_returned?: number;
  log?: string;
  message?: string;
}

/** Today's and tomorrow's scheduled runs (Dublin days), in time order (2026-11-04). */
export type ScheduleState = "done" | "failed" | "running" | "pending" | "partial";
export interface ScheduleRun {
  source: "airflow" | "job_agent" | "briefs";
  key: string;
  name: string;
  at: string;
  day: string;
  time: string;
  state: ScheduleState;
  overdue: boolean;
  dag_id?: string;
  run_id?: string;
  log_task_id?: string | null;
  started?: string | null;
  ended?: string | null;
  duration_seconds?: number | null;
  tasks_done?: number;
  tasks_total?: number;
  after?: string;
  estimated?: boolean;
  manual?: boolean;
  error?: string | null;
  group?: boolean;
  runs?: ScheduleRun[];
  counts?: Record<"done" | "failed" | "running" | "pending", number>;
}
export interface ScheduleDay {
  date: string;
  label: string;
  weekday: string;
  counts: Record<"done" | "failed" | "running" | "pending", number>;
  items: ScheduleRun[];
}
export interface TaskScheduleResponse {
  now: string;
  timezone: string;
  days: ScheduleDay[];
  errors: string[];
}
export const fetchTaskSchedule = () => call<TaskScheduleResponse>("/tasks/schedule");

export const fetchTaskMonitorStatus = () => {
  return call<TaskMonitorResponse>("/tasks/monitor");
};

export const fetchTaskLog = (
  source: string,
  target_id: string = "",
  run_id: string = "",
  task_id: string = "",
  lines: number = 200
) => {
  const qs = new URLSearchParams({
    source,
    target_id,
    run_id,
    task_id,
    lines: String(lines),
  });
  return call<TaskLogResponse>(`/tasks/log?${qs.toString()}`);
};

// ------------------------------------------------------------------ today's action (Q.12 risk gate / Q.13, pilot on INTC)

/** A line the server writes in both languages (the page holds no Chinese of its own). */
export interface Bilingual { en: string; zh: string }
export interface DailyActionOrder {
  symbol: string;
  side: "buy" | "sell";
  shares: number;
  limit: number;
  atr_multiple?: number;
  hit_pct?: number;              // % of past large drops whose high reached this limit within valid_sessions
  valid_sessions?: number;
  cancel_before_report?: boolean;
  before_report?: boolean;
  text?: Bilingual;              // the order as one line
}
export interface DailyActionSuggestedLot {
  buy_id: number;
  trade_date: string;
  unit_cost: number;
  open_qty: number;
  pnl_per_share: number;
}
export interface DailyAction {
  symbol: string;
  action: "hold" | "trim" | "add" | "earnings" | "watch";
  action_label?: Bilingual;
  headline: string;
  headline_zh?: string;
  evidence: string;              // what the action rests on: a tested model, a rule, or the default
  evidence_zh?: string;
  orders: DailyActionOrder[];
  suggested_lots?: DailyActionSuggestedLot[];
  reasons: string[];             // the English lines (older replies have only these)
  notes?: (Bilingual & { key: boolean; section?: string })[];   // key lines show first, the rest under "More"
  blocks?: string[];             // what a buy would meet today
  blocks_zh?: string[];
  labels?: Record<string, Bilingual>;            // blocked / basis / more / less, and the section headings
  weight_pct?: number;
}
export interface MarketWeatherPill {
  id: string;
  label: string;
  value: string;
  stress: boolean;
}
export interface MarketUpcomingEvent {
  date: string;
  days_away: number;
  kind: "macro" | "policy";
  impact?: string;
  title_en: string;
  title_zh: string;
}
export interface MarketWeather {
  state: "fearful" | "tense" | "normal";
  severity: "critical" | "warn" | "info";
  tighten_buys: boolean;
  sector_stress?: boolean;
  vix?: number | null;
  vix_source?: string | null;
  vix_pctile?: number | null;
  spy_5d_pct?: number | null;
  spx_1d_pct?: number | null;
  sox_1d_pct?: number | null;
  soxx_5d_pct?: number | null;
  label?: string;
  label_zh?: string;
  title?: Bilingual;
  detail?: Bilingual;
  pills?: MarketWeatherPill[];
  upcoming?: MarketUpcomingEvent[];
  macro?: {
    level: "heavy" | "moderate" | "calm";
    flags: string[];
    headwind_count: number;
    us10y?: number | null;
    us2y?: number | null;
    dxy?: number | null;
    y10_chg60?: number | null;
    y2_chg60?: number | null;
    dxy_chg60?: number | null;
    credit_chg20?: number | null;
    credit_chg60?: number | null;
    oil?: number | null;
    brent?: number | null;
    oil_chg20?: number | null;
    oil_chg60?: number | null;
    hist_as_of?: string | null;
  };
}
export interface RiskSettings {
  max_symbol_pct: number;
  max_cluster_pct: number;
  min_cash_pct: number;
  budget_pct: number;
  cluster_symbols: string[];
}
export interface WeekReportTrimPriority {
  symbol: string;
  days_away: number;
  loss_usd: number;
  loss_pct: number;
  suggested_trim_usd: number;
  suggested_sell_usd?: number | null;
}
export interface DailyActionPortfolio {
  total: number;
  cash: number;
  cash_pct?: number;
  cluster_pct: number;
  max_symbol_pct: number;
  max_cluster_pct: number;
  min_cash_pct?: number;
  breaches: string[];
  breaches_zh?: string[];
  bad_day_loss?: number | null;
  exec_bad_day_loss_after?: number | null;
  proxy_symbols?: string[];
  loss_budget_usd?: number | null;
  loss_budget_pct?: number;
  settings?: RiskSettings;
  market?: MarketWeather | null;
  week_reports?: WeekReports | null;
}
export interface DailyActionReply {
  generated_at: string;
  symbols: string[];
  actions: DailyAction[];
  portfolio: DailyActionPortfolio;
}
// Holdings reporting within a week, their bad report nights summed against the loss budget (Q.17 round 4)
export interface WeekReports {
  symbols: string[];
  loss_usd: number;
  budget_usd: number;
  over: boolean;
  loss_pct: number | null;
  trim_priority?: WeekReportTrimPriority[];
  text?: Bilingual;
}
export interface DailyActionScoreRow {
  day: string;
  symbol: string;
  action: string;
  price: number | null;
  headline?: string | null;
  fill_hit?: boolean;
  gain_vs_open_pct?: number;
  drawdown_avoided_pct?: number;
  ret_1d_pct?: number;
  ret_5d_pct?: number;
  ret_15d_pct?: number;
}
export interface DailyActionScoreStat {
  count: number;
  scored: number;
  fill_rate_pct: number | null;
  mean_gain_vs_open_pct: number | null;
  mean_drawdown_avoided_pct: number | null;
  mean_ret_5d_pct: number | null;
  mean_ret_15d_pct: number | null;
}
export interface DailyActionScorecard {
  total_logged: number;
  scored: number;
  by_action: Record<string, DailyActionScoreStat>;
  recent: DailyActionScoreRow[];
}
export const fetchDailyAction = (force = false) => call<DailyActionReply>(`/portfolio/daily-action${force ? "?force=1" : ""}`);
export const fetchDailyActionScorecard = (recent = 30) =>
  call<DailyActionScorecard>(`/portfolio/daily-action/scorecard?recent=${recent}`);
export const fetchRiskSettings = () =>
  call<{ settings: RiskSettings }>("/portfolio/risk-settings").then((r) => r.settings);
export const saveRiskSettings = (payload: Partial<RiskSettings>) =>
  post<{ settings: RiskSettings }>("/portfolio/risk-settings", payload).then((r) => r.settings);

// ---- News storyline judgments (N.6, quant_ai markets/news_linkage.py): a hint under the Action pill, never advice
export interface NewsJudgment {
  symbol: string;
  at: string;                    // when the storylines fired and Claude judged them (UTC)
  direction: number;             // -2 strongly bearish .. 2 strongly bullish, over the next 1-20 trading days vs the market
  confidence?: string;
  novelty?: string;
  engine?: string;
  label: Bilingual;              // "News: Bearish"
  detail: Bilingual;             // confidence · how much is priced in
  summary: Bilingual;
  chain: string[];               // Claude's steps from the facts to the effect (English)
  chain_zh?: string[];           // Simplified Chinese causal chain
  watch: string[];               // next events that would change the judgment (English)
  watch_zh?: string[];           // Simplified Chinese watch points
  others: { symbol: string; direction: number; label: Bilingual; why: string; why_zh?: string }[];
  sources: { title: string; url: string }[];
  storylines: { head: string; reason: Bilingual; n24: number }[];
  after?: { h: number; excess: number; right: boolean | null }[];   // excess return vs SPY since the call (trading days)
}
export interface NewsTrackHorizon {
  calls: number;
  right: number;
  neutral?: number;
  mean_called_excess: number | null;
}
export interface NewsTrack {
  h1?: NewsTrackHorizon;
  h5?: NewsTrackHorizon;
  h20?: NewsTrackHorizon;
  by_confidence?: Record<string, Record<string, NewsTrackHorizon>>;
  by_novelty?: Record<string, Record<string, NewsTrackHorizon>>;
  by_reason?: Record<string, Record<string, NewsTrackHorizon>>;
  by_engine?: Record<string, Record<string, NewsTrackHorizon>>;
  spillover?: Record<string, NewsTrackHorizon>;
  text: Bilingual;
}
export interface NewsJudgmentReply {
  hints: Record<string, NewsJudgment>;
  labels: Record<string, Bilingual>;
  show_hours: number;
  track?: NewsTrack;             // every scored live call: overall + breakdowns
}
export interface NewsHistoryReply {
  items: NewsJudgment[];
  total: number;
  labels: Record<string, Bilingual>;
}
export const fetchNewsJudgments = () => call<NewsJudgmentReply>("/portfolio/news-linkage");
export const fetchNewsJudgmentHistory = (params?: {
  symbol?: string;
  limit?: number;
  include_neutral?: boolean;
  min_confidence?: string;
}) => {
  const qs = new URLSearchParams();
  if (params?.symbol) qs.set("symbol", params.symbol);
  if (params?.limit != null) qs.set("limit", String(params.limit));
  if (params?.include_neutral === false) qs.set("include_neutral", "0");
  if (params?.min_confidence) qs.set("min_confidence", params.min_confidence);
  const tail = qs.toString();
  return call<NewsHistoryReply>(`/portfolio/news-linkage/history${tail ? `?${tail}` : ""}`);
};

// ---- The case against adding (Q.17.1, quant_ai markets/devils_advocate.py): a hint before averaging down, never advice
export interface DevilsAdvocateAnswer {
  summary: Bilingual;
  base_rate: Bilingual;
  points: { zh: string; en: string; cites: string[] }[];
  would_weaken: Bilingual;
  strength: "strong" | "moderate" | "weak";
}
export interface DevilsAdvocateItem {
  id: number;
  symbol: string;
  day: string;                   // the New York session it was written in
  trigger: "manual" | "big_drop" | "add_block";
  status: "queued" | "running" | "done" | "invalid" | "error";
  requested_at: string;
  finished_at: string | null;
  price: number | null;
  answer: DevilsAdvocateAnswer | null;   // only when status is "done"
  sources: { id: string; title: string; url: string | null; time?: string; source?: string }[];
  facts: { id: string; text: string }[];
  engine?: string;
  error: string | null;
}
export interface DevilsAdvocateReply { items: Record<string, DevilsAdvocateItem>; labels: Record<string, Bilingual> }
export const fetchDevilsAdvocate = () => call<DevilsAdvocateReply>("/portfolio/devils-advocate");
export const requestDevilsAdvocate = (symbol: string) =>
  post<{ started: boolean; id?: number; reason?: string }>("/portfolio/devils-advocate", { symbol });

// ---- Blocked buys scored against having bought at that session's close (Q.17.0, quant_ai markets/hint_scores.py)
export interface HintSide { n: number; fell: number; loss_avoided: number | null; rose: number; gain_missed: number | null; net: number | null }
export interface HintGroup { fired: number; first_day: string; last_day: string; horizons: Record<string, { own: HintSide; vs_spy: HintSide }> }
export interface HintScoresReply {
  groups: Record<string, HintGroup>;
  labels: Record<string, Bilingual>;
  held_only?: boolean;
  total_rows?: number;
}
export const fetchHintScores = (heldOnly = false) =>
  call<HintScoresReply>(`/portfolio/hint-scores${heldOnly ? "?held_only=1" : ""}`);

// ---- Weekly keyword review (quant_ai markets/keyword_review.py; proposals from quant_data tools/keyword_refresh.py)
export type KeywordTier = "add" | "weak" | "model_none" | "unjudged";
export type KeywordDecision = "add" | "weak" | "reject";
export type KeywordHistory = "full" | "first_seen";

export interface KeywordExample {
  title: string;
  url: string;
  ts: string;
}

export interface KeywordProposal {
  id: string;
  set: "core" | "universe";
  symbol: string;
  name: string;
  term: string;
  kind: string | null;
  reason: string;
  tier: KeywordTier;
  co_mention: number;
  headlines_with_company: number;
  headlines_total: number;
  stories: number;
  sites: number;
  first_seen: string;
  examples: KeywordExample[];
  company_headlines: number;
  current_keywords: string[];
  ordinary_word?: boolean;
  caveat?: boolean;
  caveat_reason?: string | null;
  expired?: boolean;
  week: string;
  weeks_seen: string[];
  decision: KeywordDecision | null;
  decided_at: string | null;
  history: KeywordHistory;
  rescans: { since: string | null; at: string | null; kept: number | null; new_rows: number | null }[];
  in_rules: boolean;
  applied_at: string | null;
  decided_by: "auto" | "user" | null;
  decision_reason: string | null;
  confirmed_at: string | null;
  screen: KeywordScreen | null;
  auto_eligible: boolean;
  audit: KeywordAudit | null;
}

/** quant_data's collateral check of a suggestion (keyword_refresh.py screen). */
export interface KeywordScreen {
  at: string;
  history_months?: number;
  hist_headlines?: number;
  hist_with_company?: number;
  hist_co_mention?: number | null;
  extra_per_month?: number;
  neighbours?: [string, number][];
  others?: [string, number][];
  extra_examples?: KeywordExample[];
  claude?: { risky: boolean; other: string } | null;
  risks: { code: string; text: string }[];
}

/** What an added keyword brought in since it went into the rules (keyword_refresh.py audit). */
export interface KeywordAudit {
  days: number;
  by: "auto" | "user";
  brought_in?: number;
  kept?: number;
  keep_rate?: number | null;
  per_week?: number;
  verdict: "watching" | "confirmed" | "revert" | "poor" | "idle";
  reason?: string;
}

export interface KeywordScreenHealth {
  week: string | null;
  total: number;
  screened: number;
  claude_answered: number;
  claude_rate: number | null;
  degraded: boolean;
}

export interface KeywordRun {
  week: string;
  created: string | null;
  judged: string | null;
  headlines: number | null;
  candidates: number;
}

export interface KeywordReview {
  dir: string;
  runs: KeywordRun[];
  proposals: KeywordProposal[];
  auto: { enabled: boolean; preview_at: string | null; eligible: number };
  screen_health?: KeywordScreenHealth;
  audit_at: string | null;
}

export interface CoverageFlag { code: string; text: string; level: "alert" | "notice" }
export interface CoverageSample { title: string | null; url: string | null; date: string; why?: string; named?: boolean }
export interface CoverageCore {
  name: string;
  collected_7d: number;
  kept_7d: number;
  usual_collected: number;
  usual_kept: number;
  keep_rate_7d: number | null;
  usual_keep_rate: number | null;
  weeks: [number, number][];
  flags: CoverageFlag[];
  why: Record<string, number>;
  named_by_rule: Record<string, number>;
  gate_triggers?: Record<string, number>;
  kept?: CoverageSample[];
  lost?: CoverageSample[];
}
export interface CoverageUniverse {
  name: string;
  month: string;
  last_month: number;
  usual_month: number;
  months: number[];
  flags: CoverageFlag[];
}
export interface Coverage {
  at?: string;
  asof?: string;
  window?: [string, string];
  core?: Record<string, CoverageCore>;
  core_flagged?: string[];
  core_alerts?: string[];
  universe?: Record<string, CoverageUniverse>;
  universe_checked?: number;
  universe_flagged?: string[];
}
export interface KeywordSummary {
  pending: number;
  expired?: number;
  coverage_at: string | null;
  coverage_alerts: number;
  coverage_notices: number;
  auto_apply: boolean;
  screen_health?: KeywordScreenHealth;
}

export const fetchKeywordReview = () => call<KeywordReview>("/keywords/review");
export const decideKeywords = (ids: string[], decision: KeywordDecision | "pending" | "keep", history?: KeywordHistory) =>
  post<{ updated: number }>("/keywords/decide", { ids, decision, ...(history ? { history } : {}) });
export const fetchKeywordSummary = () => call<KeywordSummary>("/keywords/summary");
export const fetchCoverage = () => call<{ coverage: Coverage }>("/keywords/coverage").then((r) => r.coverage);
export const setKeywordAuto = (enabled: boolean) => post<{ auto_apply: boolean }>("/keywords/auto", { enabled });
