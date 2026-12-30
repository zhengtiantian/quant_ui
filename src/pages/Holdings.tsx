import React from "react";
import { tr, useLang } from "../lang";
import {
  addWatch,
  deleteTransaction,
  downloadTransactionsCsv,
  fetchDailyAction,
  fetchDevilsAdvocate,
  fetchNewsJudgments,
  fetchPortfolio,
  removeWatch,
  requestDevilsAdvocate,
  saveTransaction,
  setCash,
  triggerBackupNow,
} from "../api/markets";
import type { DailyAction, DailyActionPortfolio, DevilsAdvocateReply, WeekReports, NewsJudgmentReply, PerStockCatalysts, PortfolioState, Side, Transaction } from "../api/markets";
import NewsHint from "../components/markets/NewsHint";
import DevilsAdvocate from "../components/markets/DevilsAdvocate";
import HintScores from "../components/markets/HintScores";
import { ActionCell } from "../components/markets/ActionCell";
import { PriceCell, Tag, refTitle, weekTitle } from "../components/markets/PriceCell";
import { PriceChartModal } from "../components/markets/PriceChartModal";
import { MarketWeatherBanner } from "../components/markets/MarketWeatherBanner";
import { AnalystCell, AnalystsPanel } from "../components/markets/AnalystsPanel";
import { InstitutionCell, InstitutionsPanel } from "../components/markets/InstitutionsPanel";
import { fetchInstitutionSummary } from "../api/institutions";
import type { InstitutionSummary } from "../api/institutions";
import CatalystsPanel, { StockCatalystButton } from "../components/markets/CatalystsPanel";
import LotManagerModal, { StockLotButton } from "../components/markets/LotManagerModal";
import CgtReportModal from "../components/markets/CgtReportModal";
import RevolutImportModal from "../components/markets/RevolutImportModal";
import RiskSettingsModal from "../components/markets/RiskSettingsModal";
import { ResearchDrawer, StockResearchButton } from "../components/markets/ResearchDrawer";
import { PortfolioReviewDrawer } from "../components/markets/PortfolioReviewDrawer";
import GlobalMarkets from "../components/markets/GlobalMarkets";
import IndicesPanel from "../components/markets/IndicesPanel";
import VolumeCell from "../components/markets/VolumeCell";
import { dayVolume, useVolume } from "../components/markets/volume";
import {
  DOWN, SESSION_COLOR, SESSION_LABEL, UP, cell, color, ghostButton, iconButton, muted, panel, panelHead, panelTitle,
  pct, pill, qty, right, signed, sub, th, usd,
} from "../components/markets/format";

/**
 * The user's own portfolio (moved from job_agent's dashboard into quant_ai on 2026-10-22).
 *
 * Trades are the source of truth: holdings, both average costs (the user's rule, where a sale
 * leaves the average unchanged, and FIFO, the Irish CGT basis) and P&L are derived server-side
 * from them. Prices come from Nasdaq including pre-market and after hours. The page polls at
 * the pace the server sends (5 s in any session from 10:00 to 22:00 Dublin, otherwise 5 s regular /
 * 30 s pre and after hours, not at all while closed) and only while it is visible; the server answers from stored quotes at once and refreshes them in the
 * background, so "refreshing" means "look again in 2 s".
 */

const PALETTE = ["#79cde2", "#b07fdc", "#e3b177", "#78e3c2", "#d78484", "#7e9cdd", "#d685a9", "#b6de7d", "#e19d7a", "#7eddd5"];
const TX_COLOR: Record<string, string> = { buy: "#84d6a3", sell: "#d88383", dividend: "#79cde2", fee: "#99a0a8", split: "#b59bf0" };
const store = {
  get: (k: string, d: string) => { try { return localStorage.getItem(k) || d; } catch { return d; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* per-viewer convenience only */ } },
};

const newRequestId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const todayLocal = () => {
  const d = new Date(), p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

// ------------------------------------------------------------------ small pieces

const Kpi: React.FC<{ label: string; main: React.ReactNode; sub?: React.ReactNode; tint?: string }> = ({ label, main, sub: s, tint }) => (
  <div style={{ ...panel, marginBottom: 0, padding: "12px 14px" }}>
    <div style={{ ...muted, textTransform: "uppercase", letterSpacing: "0.04em", fontSize: 11.5 }}>{label}</div>
    <div style={{ fontSize: 22, fontWeight: 800, color: tint, fontVariantNumeric: "tabular-nums", margin: "2px 0" }}>{main}</div>
    {s ? <div style={{ ...muted, lineHeight: 1.5 }}>{s}</div> : null}
  </div>
);

// Cash available to invest, entered by hand: used for risk-budget and exposure caps.
const CashKpi: React.FC<{ cash: number; onSaved: (s: PortfolioState) => void; onError: (m: string) => void }> = ({ cash, onSaved, onError }) => {
  const [editing, setEditing] = React.useState(false);
  const [value, setValue] = React.useState(String(cash));
  const save = async () => {
    const v = parseFloat(value);
    if (!(v >= 0)) { onError("Cash must be a number of 0 or more"); return; }
    try { onSaved((await setCash(v)).state); setEditing(false); } catch (e) { onError((e as Error).message); }
  };
  return (
    <Kpi label="Cash available"
         main={editing ? (
           <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
             <input id="cash-input" type="number" step="any" min="0" value={value} autoFocus onChange={(e) => setValue(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") void save(); if (e.key === "Escape") setEditing(false); }}
                    style={{ width: 130, padding: "4px 8px", borderRadius: 8, border: "1px solid #4b545f", fontSize: 16 }} />
             <button style={{ ...ghostButton, padding: "3px 10px" }} onClick={() => void save()}>Save</button>
           </span>
         ) : <>{usd(cash)} <button style={iconButton} title="Edit" onClick={() => { setValue(String(cash)); setEditing(true); }}>✎</button></>}
         sub="Entered by hand · used for risk caps" />
  );
};

// ------------------------------------------------------------------ the trade form

interface FormState {
  id?: number; trade_date: string; trade_time: string; symbol: string; side: Side; price: string; quantity: string; amount: string;
  fee: string; fx_rate_eur: string; note: string; entry_mode: "quantity" | "amount"; sync_cash: boolean;
}

const TradeModal: React.FC<{
  initial: FormState; state: PortfolioState; onClose: () => void; onSaved: (s: PortfolioState, msg: string, err?: boolean) => void;
}> = ({ initial, state, onClose, onSaved }) => {
  const [f, setF] = React.useState<FormState>(initial);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const requestId = React.useRef(newRequestId());      // one id per form instance: a double submit stores one row
  const set = (k: keyof FormState, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));
  const trade = f.side === "buy" || f.side === "sell";
  const isSplit = f.side === "split";
  const byAmount = trade && f.entry_mode === "amount";
  const price = parseFloat(f.price);
  const shares = byAmount ? parseFloat(f.amount) / price : parseFloat(f.quantity);
  const held = state.holdings.find((h) => h.symbol === f.symbol.trim().toUpperCase());
  const [lang] = useLang();
  // "Sell all" fills in every share held (new sales only: an edited sale is already counted in `held`)
  const canSellAll = f.id == null && f.side === "sell" && held != null && held.quantity > 0;
  const sellAll = () => setF((p) => ({ ...p, entry_mode: "quantity", quantity: String(held!.quantity) }));
  let preview: React.ReactNode = null;
  if (trade && price > 0 && shares > 0) {
    const profit = f.id == null && f.side === "sell" && held ? shares * (price - held.avg_cost) - (parseFloat(f.fee) || 0) : null;
    preview = (
      <>
        {byAmount ? `≈ ${qty(shares)} shares` : `Total ${usd(shares * price)}`}
        {profit != null ? <> · at avg cost {usd(held!.avg_cost)}, expected profit <b style={{ color: profit >= 0 ? UP : DOWN }}>{signed(profit)}</b></> : null}
      </>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (trade) store.set("pfEntryMode", f.entry_mode);
      if (f.id == null && !isSplit) store.set("pfSyncCash", f.sync_cash ? "1" : "0");
      const r = await saveTransaction({
        id: f.id ? String(f.id) : "", request_id: f.id ? "" : requestId.current, trade_date: f.trade_date,
        trade_time: f.trade_time.trim() || undefined,
        symbol: f.symbol, side: f.side, price: f.price, quantity: f.quantity, amount: f.amount, entry_mode: f.entry_mode,
        fee: isSplit ? "0" : f.fee, fx_rate_eur: f.fx_rate_eur.trim() || undefined, note: f.note,
        sync_cash: isSplit ? false : f.sync_cash,
      });
      onSaved(r.state, "Saved");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const field: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 3, fontSize: 13, color: "#bbc0c5", marginBottom: 10 };
  const input: React.CSSProperties = { padding: "7px 9px", borderRadius: 8, border: "1px solid #4b545f", fontSize: 14 };
  return (
    <div onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
         style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "grid", placeItems: "center", zIndex: 50 }}>
      <form onSubmit={submit} style={{ ...panel, width: "min(460px, 94vw)", maxHeight: "92vh", overflow: "auto", marginBottom: 0 }}>
        <div style={{ ...panelHead }}><div style={panelTitle}>{f.id ? "Edit trade" : "Add a trade"}</div>
          <button type="button" style={iconButton} onClick={onClose}>✕</button></div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <label style={field}>Date<input style={input} type="date" required value={f.trade_date} onChange={(e) => set("trade_date", e.target.value)} /></label>
          <label style={field}>Time (optional)<input style={input} type="time" value={f.trade_time} onChange={(e) => set("trade_time", e.target.value)} /></label>
        </div>
        <label style={field}>Symbol<input style={{ ...input, textTransform: "uppercase" }} required placeholder="e.g. NVDA, VOO"
                                          value={f.symbol} onChange={(e) => set("symbol", e.target.value)} /></label>
        <label style={field}>Type
          <select style={input} value={f.side} onChange={(e) => set("side", e.target.value)}>
            {(Object.entries(state.tx_types) as [Side, string][]).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></label>
        <label style={field}>{isSplit ? "Split ratio (e.g. 10 = 10:1, 0.1 = 1:10)" : trade ? "Price (USD / share)" : "Amount (USD)"}
          <input style={input} type="number" step="any" min="0" required value={f.price} onChange={(e) => set("price", e.target.value)} /></label>
        {trade ? (
          <div style={{ ...field, flexDirection: "row", gap: 14, alignItems: "center" }}>
            <span>Enter by</span>
            <label><input type="radio" checked={f.entry_mode === "quantity"} onChange={() => set("entry_mode", "quantity")} /> Shares</label>
            <label><input type="radio" checked={f.entry_mode === "amount"} onChange={() => set("entry_mode", "amount")} /> Amount spent</label>
            {canSellAll ? (
              <button type="button" style={{ ...ghostButton, padding: "3px 10px", marginLeft: "auto" }} onClick={sellAll}
                      title={tr(lang, `Fill in all ${qty(held!.quantity)} shares held`, `填入持有的全部 ${qty(held!.quantity)} 股`)}>
                {tr(lang, "Sell all", "全部卖出")}
              </button>
            ) : null}
          </div>
        ) : null}
        {trade && !byAmount ? (
          <label style={field}>Shares (fractions allowed)
            <input style={input} type="number" step="any" min="0" required value={f.quantity} onChange={(e) => set("quantity", e.target.value)} /></label>
        ) : null}
        {byAmount ? (
          <label style={field}>Amount (USD, excluding fee)
            <input style={input} type="number" step="any" min="0" required value={f.amount} onChange={(e) => set("amount", e.target.value)} /></label>
        ) : null}
        {preview ? <div style={{ ...muted, margin: "-4px 0 10px" }}>{preview}</div> : null}
        {!isSplit ? (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label style={field}>Fee (USD, optional)<input style={input} type="number" step="any" min="0" value={f.fee} onChange={(e) => set("fee", e.target.value)} /></label>
            <label style={field}>FX USD→EUR (optional)<input style={input} type="number" step="any" min="0" placeholder="auto ECB" value={f.fx_rate_eur} onChange={(e) => set("fx_rate_eur", e.target.value)} /></label>
          </div>
        ) : null}
        <label style={field}>Note (optional)<input style={input} value={f.note} onChange={(e) => set("note", e.target.value)} /></label>
        {!isSplit ? (
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "#bbc0c5", marginBottom: 10, cursor: "pointer" }}>
            <input type="checkbox" checked={f.sync_cash} onChange={(e) => set("sync_cash", e.target.checked)} />
            Update available cash balance ({usd(state.cash)})
          </label>
        ) : null}
        {error ? <div style={{ color: DOWN, fontSize: 13, marginBottom: 8 }}>{error}</div> : null}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" style={ghostButton} onClick={onClose}>Cancel</button>
          <button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </div>
  );
};

// ------------------------------------------------------------------ the page

const Holdings: React.FC = () => {
  const [pageLang] = useLang();
  const volume = useVolume();
  const [s, setS] = React.useState<PortfolioState | null>(null);
  const [loadedAt, setLoadedAt] = React.useState(0);
  const [nextAt, setNextAt] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<{ msg: string; err?: boolean } | null>(null);
  const [form, setForm] = React.useState<FormState | null>(null);
  const [chart, setChart] = React.useState<string | null>(null);
  const [analystOpen, setAnalystOpen] = React.useState<string | null>(null);   // the row whose analysts are expanded
  const [instOpen, setInstOpen] = React.useState<string | null>(null);         // the row whose institutions are expanded
  // Institutions per followed stock (quant_ai institutions.py): 13F funds, 5% stakes, insiders, short interest
  const [inst, setInst] = React.useState<{ symbols: Record<string, InstitutionSummary>; at: number } | null>(null);
  React.useEffect(() => {
    const get = () => fetchInstitutionSummary().then((r) => setInst({ symbols: r.symbols, at: Date.now() })).catch(() => undefined);
    void get();
    const id = window.setInterval(() => { if (!document.hidden) void get(); }, 600000);
    return () => window.clearInterval(id);
  }, []);
  const [catalystModal, setCatalystModal] = React.useState<string | null>(null);
  const [lotModal, setLotModal] = React.useState<string | null>(null);
  const [lotEditSellId, setLotEditSellId] = React.useState<number | null>(null);
  const [cgtOpen, setCgtOpen] = React.useState(false);
  const [revolutOpen, setRevolutOpen] = React.useState(false);
  const [riskSettingsOpen, setRiskSettingsOpen] = React.useState(false);
  const [backingUp, setBackingUp] = React.useState(false);
  const [researchTarget, setResearchTarget] = React.useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const [catalystMap, setCatalystMap] = React.useState<Record<string, PerStockCatalysts>>({});
  const [catalystLang, setCatalystLang] = React.useState<"zh" | "en">("zh");
  const handleCatalystSummary = React.useCallback((m: Record<string, PerStockCatalysts>, l: "zh" | "en") => {
    setCatalystMap(m);
    setCatalystLang(l);
  }, []);
  const [filter, setFilter] = React.useState("");
  const [yearFilter, setYearFilter] = React.useState("");
  const [sideFilter, setSideFilter] = React.useState("");
  const [watchInput, setWatchInput] = React.useState("");
  const [, setTick] = React.useState(0);
  const timer = React.useRef<number | undefined>(undefined);

  const flash = (msg: string, err = false) => {
    setToast({ msg, err });
    window.setTimeout(() => setToast(null), err ? 6000 : 2500);
  };
  const apply = (st: PortfolioState) => { setS(st); setLoadedAt(Date.now()); setError(null); };

  const load = React.useCallback(async (force = false) => {
    try {
      apply(await fetchPortfolio(force));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  React.useEffect(() => { void load(); }, [load]);

  // Today's action changes slowly (the server caches it 10 minutes; invalidated on write or forced Refresh).
  const [actions, setActions] = React.useState<Record<string, DailyAction>>({});
  const [portfolioRisk, setPortfolioRisk] = React.useState<DailyActionPortfolio | null>(null);
  const [weekReports, setWeekReports] = React.useState<WeekReports | null>(null);
  const refreshDailyAction = React.useCallback((force = false) =>
    fetchDailyAction(force).then((r) => {
      setActions(Object.fromEntries(r.actions.map((a) => [a.symbol, a])));
      setPortfolioRisk(r.portfolio ?? null);
      setWeekReports(r.portfolio?.week_reports ?? null);
    }).catch(() => undefined), []);
  React.useEffect(() => {
    void refreshDailyAction(false);
    const id = window.setInterval(() => { if (!document.hidden) void refreshDailyAction(false); }, 600000);
    return () => window.clearInterval(id);
  }, [refreshDailyAction]);

  // News storyline judgments (N.6) come every 30 minutes at most: fetched on open and every 5 minutes.
  const [news, setNews] = React.useState<NewsJudgmentReply | null>(null);
  React.useEffect(() => {
    const get = () => fetchNewsJudgments().then(setNews).catch(() => undefined);
    void get();
    const id = window.setInterval(() => { if (!document.hidden) void get(); }, 300000);
    return () => window.clearInterval(id);
  }, []);

  // The case against adding (Q.17.1): every 5 minutes, every 5 seconds while one is being written.
  const [advocate, setAdvocate] = React.useState<DevilsAdvocateReply | null>(null);
  const advocateBusy = Object.values(advocate?.items ?? {}).some((i) => i.status === "queued" || i.status === "running");
  const getAdvocate = React.useCallback(() => fetchDevilsAdvocate().then(setAdvocate).catch(() => undefined), []);
  React.useEffect(() => {
    void getAdvocate();
    const id = window.setInterval(() => { if (!document.hidden) void getAdvocate(); }, advocateBusy ? 5000 : 300000);
    return () => window.clearInterval(id);
  }, [getAdvocate, advocateBusy]);
  const askAdvocate = (symbol: string) => {
    requestDevilsAdvocate(symbol).then(() => getAdvocate()).catch((e) => flash(String(e?.message || e), true));
  };

  // Poll at the session's pace; the global markets keep a minute's pace while any exchange is open.
  React.useEffect(() => {
    if (!s) return;
    window.clearTimeout(timer.current);
    const g = s.global;
    let wait = s.refreshing || g?.refreshing ? 2 : (s.refresh_seconds || s.next_session_in || 3600);
    if (g?.refresh_seconds) wait = Math.min(wait, g.refresh_seconds);
    setNextAt(Date.now() + wait * 1000);
    timer.current = window.setTimeout(() => { if (!document.hidden) void load(); }, Math.min(wait, 86400) * 1000);
    return () => window.clearTimeout(timer.current);
  }, [s, load]);

  React.useEffect(() => {
    const onVis = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", onVis);
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => { document.removeEventListener("visibilitychange", onVis); window.clearInterval(id); };
  }, [load]);

  if (!s) return <div style={panel}>{error ? <span style={{ color: DOWN }}>Failed to load: {error}</span> : "⏳ Loading portfolio…"}</div>;

  const t = s.totals;
  const colors = Object.fromEntries(s.holdings.map((h, i) => [h.symbol, PALETTE[i % PALETTE.length]]));
  const cny = (v: number) => (s.usd_cny ? `≈ ¥${Math.round(v * s.usd_cny).toLocaleString()}` : "");
  const fetched = Math.max(0, ...s.holdings.map((h) => h.quote?.fetched_at || 0));
  const age = fetched ? Math.max(0, Math.round(s.server_time + (Date.now() - loadedAt) / 1000 - fetched)) : null;
  const nextIn = Math.max(0, Math.round((nextAt - Date.now()) / 1000));
  const nextText = s.refreshing ? "Updating quotes…"
    : s.refresh_seconds ? `${nextIn} s until refresh`
    : s.global?.refresh_seconds ? `US closed · global markets refresh in ${nextIn} s`
    : `Market closed, no refresh; resumes when the overnight session opens (21:00 ET) in ${Math.floor(nextIn / 3600)} h ${Math.round((nextIn % 3600) / 60)} m`;
  const txs = s.transactions.filter((x) => {
    if (filter && x.symbol !== filter) return false;
    if (yearFilter && !x.trade_date.startsWith(yearFilter)) return false;
    if (sideFilter && x.side !== sideFilter) return false;
    return true;
  });
  const hasTxFilter = Boolean(filter || yearFilter || sideFilter);

  const editTx = (tx: Transaction | null, preset = "") => {
    if (tx && tx.side === "sell" && tx.lot_allocations?.length) {
      setLotEditSellId(tx.id);
      setLotModal(tx.symbol);
      return;
    }
    setForm(tx ? {
      id: tx.id, trade_date: tx.trade_date, trade_time: tx.trade_time ? tx.trade_time.slice(0, 5) : "",
      symbol: tx.symbol, side: tx.side, price: String(tx.price), quantity: tx.quantity ? String(tx.quantity) : "",
      amount: "", fee: tx.fee ? String(tx.fee) : "",
      fx_rate_eur: tx.fx_rate_eur != null ? String(tx.fx_rate_eur) : "",
      note: tx.note || "", entry_mode: "quantity", sync_cash: false,
    } : {
      trade_date: todayLocal(), trade_time: "", symbol: preset || filter, side: "buy", price: "", quantity: "", amount: "", fee: "",
      fx_rate_eur: "", note: "", entry_mode: store.get("pfEntryMode", "quantity") === "amount" ? "amount" : "quantity",
      sync_cash: store.get("pfSyncCash", "0") === "1",
    });
  };
  const delTx = async (tx: Transaction) => {
    if (!window.confirm(`Delete this trade?\n${tx.trade_date} ${tx.symbol} ${tx.quantity || ""} @ ${tx.price}`)) return;
    try { apply((await deleteTransaction(tx.id)).state); flash("Deleted"); void refreshDailyAction(true); } catch (e) { flash((e as Error).message, true); }
  };
  const watch = async () => {
    const sym = watchInput.trim();
    if (!sym) return;
    try {
      const r = await addWatch(sym);
      apply(r.state); setWatchInput(""); flash(`Added to watchlist: ${r.symbol}`);
      void load();                          // the new symbol's quote is fetched in the background
    } catch (e) { flash((e as Error).message, true); }
  };
  const unwatch = async (sym: string) => {
    try { apply((await removeWatch(sym)).state); } catch (e) { flash((e as Error).message, true); }
  };

  const txTable = (list: Transaction[]) => (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
        <thead><tr>{["Date", "Symbol", "Type", "Qty", "Price / amount", "Total", "Fee", "Avg cost", "Realised", "Note", ""].map((h, i) =>
          <th key={h + i} style={{ ...th, ...(i >= 3 && i <= 8 ? right : {}) }}>{h}</th>)}</tr></thead>
        <tbody>{list.map((x) => {
          const isSplit = x.side === "split";
          const total = x.side === "buy" || x.side === "sell" ? x.quantity * x.price : isSplit ? null : x.price;
          return (
            <tr key={x.id}>
              <td style={cell}>
                {x.trade_date}
                {x.trade_time ? <span style={sub}>{x.trade_time.slice(0, 5)}</span> : null}
              </td><td style={cell}><b>{x.symbol}</b></td>
              <td style={cell}><span style={pill(TX_COLOR[x.side])}>{s.tx_types[x.side] || x.side}</span>
                {x.budget_entry_id ? <span style={{ ...muted, marginLeft: 4 }} title="Profit recorded in the budget stock item">→budget</span> : null}</td>
              <td style={{ ...cell, ...right }}>{x.quantity ? qty(x.quantity) : "—"}</td>
              <td style={{ ...cell, ...right }}>{isSplit ? `×${x.price}` : usd(x.price)}</td>
              <td style={{ ...cell, ...right }}>{total != null ? usd(total) : "—"}</td>
              <td style={{ ...cell, ...right }}>{x.fee ? usd(x.fee) : "—"}</td>
              <td style={{ ...cell, ...right }} title="Average cost at the time of the sale">{x.sale_avg_cost != null ? usd(x.sale_avg_cost) : "—"}</td>
              <td style={{ ...cell, ...right, color: x.sale_profit == null ? undefined : x.sale_profit >= 0 ? UP : DOWN }}>
                {x.sale_profit != null ? signed(x.sale_profit) : "—"}
                {x.sale_fifo_profit != null ? (
                  <span style={{ ...sub, color: color(x.sale_fifo_profit) }} title="Irish CGT FIFO realised P/L">
                    FIFO {signed(x.sale_fifo_profit)}
                  </span>
                ) : null}
                {x.lot_allocations?.length && x.sale_swing_profit != null ? (
                  <span style={{ ...sub, color: color(x.sale_swing_profit) }} title={tr(pageLang, "Swing profit on the buy lots chosen for the sale", "按所选买入批次计算的波段盈亏")}>
                    {tr(pageLang, "Swing", "波段")} {signed(x.sale_swing_profit)}
                  </span>
                ) : null}</td>
              <td style={cell}>{x.note}</td>
              <td style={{ ...cell, whiteSpace: "nowrap" }}>
                <button style={iconButton} title="Edit" onClick={() => editTx(x)}>✎</button>
                <button style={iconButton} title="Delete" onClick={() => void delTx(x)}>🗑</button>
              </td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );

  return (
    <div>
      <MarketWeatherBanner portfolio={portfolioRisk} />

      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
        <span style={pill(SESSION_COLOR[s.session] || "#99a0a8")}>US market · {SESSION_LABEL[s.session] || s.session}</span>
        <span style={muted}>ET {s.us_time} · {s.refresh_seconds ? (s.watch_refresh_seconds && s.watch_refresh_seconds !== s.refresh_seconds
          ? `Holdings every ${s.refresh_seconds} s, watchlist every ${s.watch_refresh_seconds} s` : `Every ${s.refresh_seconds} s auto-refresh`) : "Closed"}
          {age != null ? ` · Quotes ${age < 60 ? `${age} s` : `${Math.round(age / 60)} min`} ago` : ""} · {nextText}</span>
        <span style={{ ...muted, marginLeft: "auto" }}>Quotes incl. overnight (21:00–4:00 ET), pre-market (4:00–9:30) and after hours (16:00–20:00)</span>
        <button style={ghostButton} onClick={() => setRiskSettingsOpen(true)}>⚙️ {tr(pageLang, "Risk Rules", "风控阈值")}</button>
        <button style={ghostButton} onClick={() => setReviewOpen(true)}>🛡️ {tr(pageLang, "Portfolio Review", "组合复核")}</button>
        <button style={ghostButton} onClick={() => { void load(true); void refreshDailyAction(true); flash("Refreshing quotes & actions…"); }}>🔄 Refresh</button>
      </div>
      {error ? <div style={{ ...panel, color: DOWN }}>Quote refresh failed: {error}</div> : null}
      {s.problems.length ? <div style={{ ...panel, background: "#3d2f1d", color: "#db9780" }}>⚠️ {s.problems.join(" · ")}</div> : null}
      {s.backup && (s.backup.ok === false || !s.backup.target_dir_exists) ? (
        <div style={{ ...panel, background: "#391f1f", border: "1px solid #6d3030", color: "#e5a0a0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span>⚠️ {tr(pageLang, "Google Drive backup warning:", "Google Drive 自动备份异常：")} {s.backup.error || tr(pageLang, "Backup directory not mounted", "备份目录未挂载")}</span>
          <button
            type="button"
            style={{ ...ghostButton, padding: "4px 10px", fontSize: 12 }}
            disabled={backingUp}
            onClick={async () => {
              setBackingUp(true);
              try {
                const res = await triggerBackupNow();
                apply(res.state);
                flash(res.ok ? "Backup complete" : (res.backup.error || "Backup unavailable"), !res.ok);
              } catch (e) {
                flash((e as Error).message, true);
              } finally {
                setBackingUp(false);
              }
            }}
          >
            {backingUp ? "Backing up…" : tr(pageLang, "Retry backup", "立即重试备份")}
          </button>
        </div>
      ) : null}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginBottom: 16 }}>
        <Kpi label="Market value / cost" main={<>{usd(t.market_value)}<span style={{ fontSize: 14, color: "#99a0a8", fontWeight: 600 }}> / {usd(t.cost)}</span></>}
             sub={<>{t.cost > 0 ? <>Value is <span style={{ color: color(t.market_value - t.cost) }}>{(t.market_value / t.cost * 100).toFixed(1)}%</span></> : null}
               {cny(t.market_value) ? <>{" · "}<span title={tr(pageLang, "Market value / total invested, in CNY", "市值 / 总投入（人民币）")}>{cny(t.market_value)} / {cny(t.cost).replace("≈ ", "")}</span></> : null}<br />FIFO cost {usd(t.fifo_cost)}
               {(t.unpriced_count ?? 0) > 0 ? <><br />Excl. {t.unpriced_count} unpriced (all cost {usd(t.total_cost_all)})</> : null}</>} />
        <Kpi label="Unrealised P&L" main={signed(t.unrealized)} tint={color(t.unrealized)}
             sub={<><span style={{ color: color(t.unrealized) }}>{pct(t.unrealized_pct)}</span><br />FIFO <span style={{ color: color(t.fifo_unrealized) }}>{signed(t.fifo_unrealized)}</span>
               {(t.fees ?? 0) > 0 ? <><br />Fees {usd(t.fees)}</> : null}</>} />
        <Kpi label="Today P&L" main={signed(t.ref_pnl ?? t.day_pnl)} tint={color(t.ref_pnl ?? t.day_pnl)}
             sub={<><span style={{ color: color(t.ref_pnl ?? t.day_pnl) }}>{pct(t.ref_pnl != null ? t.ref_pnl_pct ?? null : t.day_pnl_pct)}</span>
               {" · "}{t.ref_basis === "post_close" ? "vs prev after-hours close" : t.ref_basis === "mixed" ? "vs prev after-hours close (some vs prev close)" : "vs prev close"}</>} />
        <CashKpi cash={s.cash ?? 0} onSaved={(st) => { apply(st); flash("Cash saved"); void refreshDailyAction(true); }} onError={(m) => flash(m, true)} />
      </div>

      <CatalystsPanel
        holdings={s.holdings}
        watchlist={s.watchlist}
        modalTarget={catalystModal}
        onChangeModalTarget={setCatalystModal}
        onOpenChart={(sym) => setChart(sym)}
        onSummaryMap={handleCatalystSummary}
      />

      <div style={panel}>
        {weekReports?.over && weekReports.text ? (
          <div style={{ ...muted, color: "#d9b36c", border: "1px solid #5a4a2a", borderRadius: 6, padding: "6px 10px", marginBottom: 8 }}
               title="Bad report nights come together: count holdings reporting in the same week as one exposure">
            ⚠ {weekReports.text[pageLang]}
          </div>
        ) : null}
        {portfolioRisk?.proxy_symbols?.length ? (
          <div style={{ ...muted, fontSize: 12, marginBottom: 6 }}>
            ℹ️ {tr(pageLang,
              `Short-history holdings (${portfolioRisk.proxy_symbols.join(", ")}) use scaled sector proxy (SOXX/SPY × 1.25) for EWMA covariance & loss budget.`,
              `上市/历史较短标的（${portfolioRisk.proxy_symbols.join(", ")}）已自动采用板块代理（SOXX/SPY × 1.25）参与协方差与单日亏损预算计算。`)}
          </div>
        ) : null}
        <div style={panelHead}><div style={panelTitle}>📈 Holdings · {s.holdings.length}</div>
          <span style={muted}>Mine: buys re-average, sales leave the average unchanged. FIFO: a sale takes the oldest shares first (the Irish CGT basis). Click a row for its chart, 📦 Lots for per-order statuses & swing lot matching, or 🔭 Events for upcoming catalysts</span></div>
        {s.holdings.length ? (
          <>
            <div style={{ display: "flex", height: 8, borderRadius: 4, overflow: "hidden", marginBottom: 8 }}>
              {s.holdings.filter((h) => h.weight).map((h) => <i key={h.symbol} title={`${h.symbol} ${h.weight!.toFixed(1)}%`} style={{ flex: h.weight!, background: colors[h.symbol] }} />)}
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
                <thead><tr>
                  <th style={th}>Stock</th><th style={th}>Price</th>
                  <th style={th} title={tr(pageLang, "Lines 1–2: since the previous trading day's after-hours close (% and $). Lines 3–4: since last Friday's after-hours close (% and $)",
                                           "第 1–2 行：对比上一交易日盘后收盘（百分比和美元）；第 3–4 行：对比上周五盘后收盘（百分比和美元）")}>{tr(pageLang, "Change", "涨跌")}</th>
                  <th style={{ ...th, ...right }} title={tr(pageLang, "Shares traded: a day (the trading day so far, from the overnight session at 21:00 ET the evening before through 20:00 after hours, or the latest day's total), the last month and the last year", "成交股数：日（交易日从前一晚美东 21:00 夜盘起累加到 20:00 盘后收盘，收盘后为最近一天的总量）、近一个月、近一年")}>{tr(pageLang, "Volume", "成交量")}</th>
                  <th style={{ ...th, ...right }}>Avg cost</th><th style={{ ...th, ...right }}>Value / shares</th><th style={{ ...th, ...right }}>Unrealised P&L</th>
                  <th style={th}>Action</th><th style={th}>Events</th><th style={th}>{tr(pageLang, "Analysts", "华尔街评级")}</th>
                  <th style={th} title={tr(pageLang, "Tracked funds in the newest 13F (▲ added / ▼ trimmed), the newest insider buy, 5% stake or short-seller / activist headline, and short interest", "最新 13F 中持有的跟踪基金（▲加仓/▼减仓）、最新的高管买入、5% 持股或做空/激进投资者新闻，以及空头仓位")}>{tr(pageLang, "Institutions", "机构")}</th>
                  <th style={th}>{tr(pageLang, "Lots / swings", "批次 / 波段")}</th>
                </tr></thead>
                <tbody>{s.holdings.map((h) => (
                  <React.Fragment key={h.symbol}>
                  <tr onClick={() => setChart(h.symbol)} style={{ cursor: "pointer" }} title="Click to see the chart">
                    <td style={{ ...cell, whiteSpace: "nowrap" }} title={h.quote?.name || h.symbol}><b><i style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: colors[h.symbol], marginRight: 6 }} />{h.symbol}</b></td>
                    <td style={cell}><PriceCell q={h.quote || {}} /></td>
                    <td style={{ ...cell, color: color(h.ref_change ?? h.day_change), whiteSpace: "nowrap" }}
                        title={[refTitle(h.quote), weekTitle(h)].filter(Boolean).join("\n")}><b>{pct(h.ref_change_pct ?? h.day_change_pct ?? null) || "—"}</b>
                      <span style={{ ...sub, color: color(h.ref_pnl ?? h.day_pnl) }}>{(h.ref_pnl ?? h.day_pnl) != null ? signed((h.ref_pnl ?? h.day_pnl)!) : ""}</span>
                      {h.week_change_pct != null ? (
                        <>
                          <span style={{ ...sub, color: color(h.week_change), marginTop: 3 }}><Tag>{tr(pageLang, "Week", "本周")}</Tag><b>{pct(h.week_change_pct)}</b></span>
                          <span style={{ ...sub, color: color(h.week_pnl) }}>{signed(h.week_pnl)}</span>
                        </>
                      ) : null}</td>
                    <VolumeCell d={dayVolume(volume, h.symbol)} v={volume?.symbols?.[h.symbol]} />
                    <td style={{ ...cell, ...right, whiteSpace: "nowrap" }} title={`Cost ${usd(h.cost)}`}><Tag>Mine</Tag><b>{usd(h.avg_cost)}</b>
                      <span style={sub}><Tag>FIFO</Tag>{usd(h.fifo_avg_cost)}</span></td>
                    <td style={{ ...cell, ...right, whiteSpace: "nowrap" }} title={`${qty(h.quantity)} shares${h.weight != null ? ` · ${h.weight.toFixed(1)}% of the portfolio` : ""}`}><b>{usd(h.market_value)}</b>
                      <span style={sub} title={tr(pageLang, "Total invested: average cost × shares", "总投入：均价 × 股数")}>{tr(pageLang, "Cost", "投入")} {usd(h.cost)}</span>
                      <span style={sub}>{h.quantity.toLocaleString("en-US", { maximumFractionDigits: 2 })} sh</span>
                      {h.weight != null ? <span style={sub}>{h.weight.toFixed(1)}% {tr(pageLang, "of total", "仓位")}</span> : null}</td>
                    <td style={{ ...cell, ...right, color: color(h.unrealized), whiteSpace: "nowrap" }}
                        title={`Mine ${signed(h.unrealized)} (${pct(h.unrealized_pct)}) · FIFO ${signed(h.fifo_unrealized)}`}><b>{signed(h.unrealized)}</b>
                      <span style={sub}><Tag>FIFO</Tag><span style={{ color: color(h.fifo_unrealized) }}>{signed(h.fifo_unrealized)}</span></span>
                      <span style={{ ...sub, color: color(h.unrealized) }}>{pct(h.unrealized_pct)}</span></td>
                    <td style={cell} onClick={(e) => e.stopPropagation()}>
                      {actions[h.symbol] || !news?.hints[h.symbol] ? <ActionCell a={actions[h.symbol]} /> : null}
                      <NewsHint j={news?.hints[h.symbol]} labels={news?.labels} track={news?.track} />
                      <DevilsAdvocate symbol={h.symbol} item={advocate?.items[h.symbol]} labels={advocate?.labels} onAsk={askAdvocate} />
                      <div>
                        <StockResearchButton symbol={h.symbol} onOpen={setResearchTarget} />
                      </div>
                    </td>
                    <td style={cell} onClick={(e) => e.stopPropagation()}>
                      <StockCatalystButton symbol={h.symbol} info={catalystMap[h.symbol]} lang={catalystLang} onOpen={setCatalystModal} />
                    </td>
                    <td style={cell} onClick={(e) => e.stopPropagation()}>
                      <AnalystCell s={s.analysts?.[h.symbol]} price={h.quote?.price} open={analystOpen === h.symbol} lang={pageLang}
                                   onToggle={() => setAnalystOpen(analystOpen === h.symbol ? null : h.symbol)} />
                    </td>
                    <td style={cell} onClick={(e) => e.stopPropagation()}>
                      <InstitutionCell s={inst?.symbols[h.symbol]} open={instOpen === h.symbol}
                                       onToggle={() => setInstOpen(instOpen === h.symbol ? null : h.symbol)} />
                    </td>
                    <td style={cell} onClick={(e) => e.stopPropagation()}>
                      <StockLotButton holding={h} onOpen={setLotModal} />
                    </td>
                  </tr>
                  {analystOpen === h.symbol ? (
                    <tr><td colSpan={12} style={{ ...cell, background: "rgba(20,24,28,0.5)" }}>
                      <AnalystsPanel symbol={h.symbol} price={h.quote?.price} refreshKey={s.analysts?.[h.symbol]?.fetched_at}
                                     lang={pageLang} onRefreshed={() => { void load(false); void refreshDailyAction(false); }} />
                    </td></tr>
                  ) : null}
                  {instOpen === h.symbol ? (
                    <tr><td colSpan={12} style={{ ...cell, background: "rgba(20,24,28,0.5)" }}>
                      <InstitutionsPanel symbol={h.symbol} refreshKey={inst?.at} />
                    </td></tr>
                  ) : null}
                  </React.Fragment>
                ))}</tbody>
              </table>
            </div>
          </>
        ) : <div style={muted}>No holdings.</div>}
      </div>

      <div style={panel}>
        <div style={panelHead}><div style={panelTitle}>👀 Watchlist · {s.watchlist.length}</div><span style={muted}>Stocks you follow without holding · click 🔭 Events to open upcoming catalysts modal</span></div>
        {s.watchlist.length ? (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <thead><tr><th style={th}>Stock</th><th style={th}>Price</th><th style={th}>Today</th><th style={{ ...th, ...right }} title={tr(pageLang, "Shares traded: a day (the trading day so far, from the overnight session at 21:00 ET the evening before through 20:00 after hours, or the latest day's total), the last month and the last year", "成交股数：日（交易日从前一晚美东 21:00 夜盘起累加到 20:00 盘后收盘，收盘后为最近一天的总量）、近一个月、近一年")}>{tr(pageLang, "Volume", "成交量")}</th><th style={th}>Events</th><th style={th}>{tr(pageLang, "Analysts", "华尔街评级")}</th><th style={th}>{tr(pageLang, "Institutions", "机构")}</th><th style={{ ...th, ...right }} title="The price today's move is measured from">Ref price</th><th style={th} /></tr></thead>
              <tbody>{s.watchlist.map((w) => (
                <React.Fragment key={w.symbol}>
                <tr onClick={() => setChart(w.symbol)} style={{ cursor: "pointer" }} title="Click to see the chart">
                  <td style={cell} title={`${w.quote?.name || w.symbol}${w.note ? ` · ${w.note}` : ""}`}><b>{w.symbol}</b>
                    <NewsHint j={news?.hints[w.symbol]} labels={news?.labels} track={news?.track} /></td>
                  <td style={cell}><PriceCell q={w.quote || {}} /></td>
                  <td style={{ ...cell, color: color(w.ref_change ?? w.day_change) }} title={refTitle(w.quote)}><b>{pct(w.ref_change_pct ?? w.day_change_pct ?? null) || "—"}</b>
                    <span style={{ ...sub, color: color(w.ref_change ?? w.day_change) }}>{(w.ref_change ?? w.day_change) != null ? signed((w.ref_change ?? w.day_change)!) : ""}</span></td>
                  <VolumeCell d={dayVolume(volume, w.symbol)} v={volume?.symbols?.[w.symbol]} />
                  <td style={cell} onClick={(e) => e.stopPropagation()}>
                    <StockCatalystButton symbol={w.symbol} info={catalystMap[w.symbol]} lang={catalystLang} onOpen={setCatalystModal} />
                  </td>
                  <td style={cell} onClick={(e) => e.stopPropagation()}>
                    <AnalystCell s={s.analysts?.[w.symbol]} price={w.quote?.price} open={analystOpen === w.symbol} lang={pageLang}
                                 onToggle={() => setAnalystOpen(analystOpen === w.symbol ? null : w.symbol)} />
                  </td>
                  <td style={cell} onClick={(e) => e.stopPropagation()}>
                    <InstitutionCell s={inst?.symbols[w.symbol]} open={instOpen === w.symbol}
                                     onToggle={() => setInstOpen(instOpen === w.symbol ? null : w.symbol)} />
                  </td>
                  <td style={{ ...cell, ...right }} title={refTitle(w.quote)}>{usd(w.quote?.ref_price ?? w.quote?.prev_close)}</td>
                  <td style={{ ...cell, whiteSpace: "nowrap" }} onClick={(e) => e.stopPropagation()}>
                    <StockResearchButton symbol={w.symbol} onOpen={setResearchTarget} compact />{" "}
                    <button style={iconButton} title="Add a buy" onClick={() => { setFilter(""); editTx(null, w.symbol); }}>+</button>
                    <button style={iconButton} title="Remove from watchlist" onClick={() => void unwatch(w.symbol)}>✕</button>
                  </td>
                </tr>
                {analystOpen === w.symbol ? (
                  <tr><td colSpan={10} style={{ ...cell, background: "rgba(20,24,28,0.5)" }}>
                    <AnalystsPanel symbol={w.symbol} price={w.quote?.price} refreshKey={s.analysts?.[w.symbol]?.fetched_at}
                                   lang={pageLang} onRefreshed={() => { void load(false); void refreshDailyAction(false); }} />
                  </td></tr>
                ) : null}
                {instOpen === w.symbol ? (
                  <tr><td colSpan={10} style={{ ...cell, background: "rgba(20,24,28,0.5)" }}>
                    <InstitutionsPanel symbol={w.symbol} refreshKey={inst?.at} />
                  </td></tr>
                ) : null}
                </React.Fragment>
              ))}</tbody>
            </table>
          </div>
        ) : null}
        <div style={{ display: "flex", gap: 8, marginTop: 10, maxWidth: 420 }}>
          <input value={watchInput} onChange={(e) => setWatchInput(e.target.value)} placeholder="Type a symbol to watch, e.g. AAPL"
                 onKeyDown={(e) => { if (e.key === "Enter") void watch(); }}
                 style={{ flex: 1, padding: "7px 9px", borderRadius: 8, border: "1px solid #4b545f", textTransform: "uppercase" }} />
          <button style={ghostButton} onClick={() => void watch()}>+ Add</button>
        </div>
      </div>

      <IndicesPanel live={s.indices} />

      <GlobalMarkets g={s.global} />

      <div style={panel}>
        <div style={panelHead}>
          <div style={panelTitle}>🧾 Transactions {hasTxFilter
            ? <>· {txs.length}/{s.transactions.length} <a href="#" onClick={(e) => { e.preventDefault(); setFilter(""); setYearFilter(""); setSideFilter(""); }}>(show all)</a></>
            : `· ${s.transactions.length}`}</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ borderRadius: 8, border: "1px solid #4b545f", padding: "4px 8px" }}>
              <option value="">All symbols</option>
              {[...new Set(s.transactions.map((x) => x.symbol))].sort().map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
            <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} style={{ borderRadius: 8, border: "1px solid #4b545f", padding: "4px 8px" }}>
              <option value="">All years</option>
              {[...new Set(s.transactions.map((x) => x.trade_date.slice(0, 4)))].sort().reverse().map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <select value={sideFilter} onChange={(e) => setSideFilter(e.target.value)} style={{ borderRadius: 8, border: "1px solid #4b545f", padding: "4px 8px" }}>
              <option value="">All types</option>
              {(Object.entries(s.tx_types) as [Side, string][]).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <button style={ghostButton} onClick={() => setRevolutOpen(true)}>📥 {tr(pageLang, "Revolut CSV", "导入 Revolut")}</button>
            <button style={ghostButton} onClick={() => setCgtOpen(true)}>🧾 {tr(pageLang, "Irish CGT", "爱尔兰 CGT 报税")}</button>
            <button style={ghostButton} onClick={() => void downloadTransactionsCsv().catch((e) => flash((e as Error).message, true))}>⬇️ {tr(pageLang, "Export CSV", "导出流水")}</button>
            <button onClick={() => editTx(null)}>+ Add trade</button>
          </div>
        </div>
        {txs.length ? txTable(hasTxFilter ? txs : txs.slice(0, 8)) : <div style={muted}>No transactions yet.</div>}
        {!hasTxFilter && txs.length > 8 ? (
          <details style={{ marginTop: 8 }}><summary style={{ cursor: "pointer", ...muted }}>Earlier transactions · {txs.length - 8}</summary>{txTable(txs.slice(8))}</details>
        ) : null}
      </div>

      {s.closed.length ? (
        <details style={panel}>
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>Closed positions · {s.closed.length}</summary>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5, marginTop: 8 }}>
            <thead><tr><th style={th}>Stock</th><th style={{ ...th, ...right }}>Realised P&L</th><th style={{ ...th, ...right }}>FIFO basis</th>
              <th style={{ ...th, ...right }}>Dividends</th><th style={{ ...th, ...right }}>Trades</th><th style={th} /></tr></thead>
            <tbody>{s.closed.map((p) => (
              <tr key={p.symbol}><td style={cell}><b>{p.symbol}</b></td>
                <td style={{ ...cell, ...right, color: color(p.realized) }}>{signed(p.realized)}</td>
                <td style={{ ...cell, ...right, color: color(p.fifo_realized) }}>{signed(p.fifo_realized)}</td>
                <td style={{ ...cell, ...right }}>{usd(p.dividends)}</td><td style={{ ...cell, ...right }}>{p.trades}</td>
                <td style={{ ...cell, ...right }}><button style={iconButton} onClick={() => setLotModal(p.symbol)}>{tr(pageLang, "📦 Lots", "📦 批次记录")}</button></td></tr>
            ))}</tbody>
          </table>
        </details>
      ) : null}

      <HintScores />

      {form ? <TradeModal initial={form} state={s} onClose={() => setForm(null)}
                          onSaved={(st, msg, err) => { apply(st); setForm(null); flash(msg, err); void load(); void refreshDailyAction(true); }} /> : null}
      {chart ? <PriceChartModal symbol={chart} state={s} onClose={() => setChart(null)} onOpenEvents={(sym) => setCatalystModal(sym)} onOpenLots={(sym) => setLotModal(sym)} /> : null}
      {lotModal ? (
        <LotManagerModal
          symbol={lotModal}
          state={s}
          initialEditSellId={lotEditSellId}
          onClose={() => { setLotModal(null); setLotEditSellId(null); }}
          onSaved={(st, msg) => { apply(st); flash(msg); void load(); void refreshDailyAction(true); }}
          onOpenChart={(sym) => setChart(sym)}
        />
      ) : null}
      {cgtOpen ? <CgtReportModal onClose={() => setCgtOpen(false)} /> : null}
      {revolutOpen ? (
        <RevolutImportModal
          onClose={() => setRevolutOpen(false)}
          onSaved={(st, msg) => { apply(st); flash(msg); void load(); void refreshDailyAction(true); }}
        />
      ) : null}
      {riskSettingsOpen ? (
        <RiskSettingsModal
          onClose={() => setRiskSettingsOpen(false)}
          onSaved={() => { flash("Risk rules saved"); void refreshDailyAction(true); }}
        />
      ) : null}
      <ResearchDrawer open={researchTarget !== null} symbol={researchTarget} onClose={() => setResearchTarget(null)} />
      <PortfolioReviewDrawer open={reviewOpen} onClose={() => setReviewOpen(false)} />
      {toast ? (
        <div style={{ position: "fixed", bottom: 20, right: 20, background: toast.err ? "#6e3535" : "#d6d9dc", color: "#e4e5e7", padding: "10px 14px",
                      borderRadius: 10, fontSize: 13.5, zIndex: 60, maxWidth: 420 }}>{toast.msg}</div>
      ) : null}
    </div>
  );
};

export default Holdings;
