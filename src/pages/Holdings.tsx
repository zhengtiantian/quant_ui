import React from "react";
import { tr, useLang } from "../lang";
import {
  addWatch,
  deleteTransaction,
  fetchChart,
  fetchDailyAction,
  fetchDevilsAdvocate,
  fetchFilingChanges,
  fetchNewsJudgments,
  fetchPortfolio,
  removeWatch,
  requestDevilsAdvocate,
  saveTransaction,
  setCash,
} from "../api/markets";
import type { ChartData, DailyAction, DailyActionPortfolio, DevilsAdvocateReply, FilingChangesReply, WeekReports, Holding, NewsJudgmentReply, PerStockCatalysts, PortfolioState, Side, Transaction, WatchItem } from "../api/markets";
import NewsHint from "../components/markets/NewsHint";
import DevilsAdvocate from "../components/markets/DevilsAdvocate";
import HintScores from "../components/markets/HintScores";
import FilingFlag from "../components/markets/FilingFlag";
import AdvisorPanel from "../components/markets/AdvisorPanel";
import { AnalystCell, AnalystsPanel } from "../components/markets/AnalystsPanel";
import { InstitutionCell, InstitutionsPanel } from "../components/markets/InstitutionsPanel";
import { fetchInstitutionSummary } from "../api/institutions";
import type { InstitutionSummary } from "../api/institutions";
import CatalystsPanel, { StockCatalystButton } from "../components/markets/CatalystsPanel";
import LotManagerModal, { StockLotButton } from "../components/markets/LotManagerModal";
import { ResearchDrawer, StockResearchButton } from "../components/markets/ResearchDrawer";
import { PortfolioReviewDrawer } from "../components/markets/PortfolioReviewDrawer";
import GlobalMarkets from "../components/markets/GlobalMarkets";
import IndicesPanel from "../components/markets/IndicesPanel";
import VolumeCell from "../components/markets/VolumeCell";
import { dayVolume, useVolume } from "../components/markets/volume";
import PriceChart from "../components/markets/PriceChart";
import {
  DOWN, SESSION_COLOR, SESSION_LABEL, UP, cell, color, ghostButton, iconButton, muted, panel, panelHead, panelTitle,
  pct, pill, qty, right, shortName, signed, sub, th, usd,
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
const RANGES: [string, string][] = [["1d", "1D (5 min)"], ["1m", "1M"], ["3m", "3M"], ["6m", "6M"], ["1y", "1Y"], ["5y", "5Y"]];
const TX_COLOR: Record<string, string> = { buy: "#84d6a3", sell: "#d88383", dividend: "#79cde2", fee: "#99a0a8" };

// Today's action (Q.13): one pill per holding; the orders under it; why, on click.
const ACTION_STYLE: Record<string, [string, string]> = {
  hold: ["Hold", "#99a0a8"], trim: ["Trim", "#e3b177"], add: ["Add", "#84d6a3"], earnings: ["Earnings", "#a17edd"], watch: ["Watch", "#99a0a8"],
};
const store = {
  get: (k: string, d: string) => { try { return localStorage.getItem(k) || d; } catch { return d; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* per-viewer convenience only */ } },
};

// The language is the dashboard's (lang.tsx: English unless switched), so one switch sets every panel.
// All text comes from the server in both languages; key lines show first, the rest under "More".
const ActionCell: React.FC<{ a?: DailyAction }> = ({ a }) => {
  const [open, setOpen] = React.useState(false);
  const [more, setMore] = React.useState(false);
  const [lang, setLang] = useLang();
  if (!a) return <span style={muted}>—</span>;
  const [enLabel, c] = ACTION_STYLE[a.action] || [a.action, "#99a0a8"];
  const t = (b: { en: string; zh: string } | undefined, fallback: string) => (b ? b[lang] : fallback);
  const label = t(a.action_label, enLabel);
  const notes: { en: string; zh: string; key: boolean; section?: string }[] = a.notes ?? a.reasons.map((r) => ({ en: r, zh: r, key: true }));
  const shown = notes.filter((n) => more || n.key);
  const blocks = lang === "zh" && a.blocks_zh ? a.blocks_zh : a.blocks;
  const choose = (l: "zh" | "en") => setLang(l);
  return (
    <div style={{ minWidth: open ? 150 : undefined }}>
      <button type="button" onClick={() => setOpen(!open)} title="Show why"
              style={{ ...pill(c), cursor: "pointer", background: "transparent" }}>{label} {open ? "▴" : "▾"}</button>
      {a.orders.map((o, i) => (
        <span key={i} style={sub}>{o.text ? o.text[lang] : <>{o.side === "sell" ? "Sell" : "Buy"} {o.shares} @ {usd(o.limit)}
          {o.hit_pct != null ? <span style={muted}> · reached {o.hit_pct}% of the time</span> : null}</>}</span>
      ))}
      {open ? (
        <div style={{ ...muted, marginTop: 4, maxWidth: 360, whiteSpace: "normal", lineHeight: 1.45 }}>
          <div style={{ display: "flex", gap: 4, marginBottom: 4 }}>
            {(["en", "zh"] as const).map((l) => (
              <button key={l} type="button" onClick={() => choose(l)}
                      style={{ ...pill(lang === l ? "#81dad3" : "#6b7178"), cursor: "pointer", background: "transparent", fontSize: 11 }}>
                {l === "zh" ? "中文" : "EN"}</button>
            ))}
          </div>
          <div style={{ color: "#bbc0c5" }}><b>{lang === "zh" && a.headline_zh ? a.headline_zh : a.headline}</b></div>
          {shown.map((n, i) => (
            <React.Fragment key={i}>
              {n.section && n.section !== shown[i - 1]?.section && a.labels?.[n.section] ? (
                <div style={{ color: "#81dad3", marginTop: i ? 6 : 2, fontSize: 12 }}>{a.labels[n.section][lang]}</div>
              ) : null}
              <div style={n.key ? undefined : { opacity: 0.8 }}>• {n[lang]}</div>
            </React.Fragment>
          ))}
          {more && blocks?.length ? <div style={{ marginTop: 4 }}>{t(a.labels?.blocked, "Buying is blocked")}: {blocks.join(lang === "zh" ? "；" : "; ")}</div> : null}
          {more ? <div style={{ marginTop: 4 }}>{t(a.labels?.basis, "Basis")}: {lang === "zh" && a.evidence_zh ? a.evidence_zh : a.evidence}</div> : null}
          {notes.some((n) => !n.key) || blocks?.length ? (
            <button type="button" onClick={() => setMore(!more)}
                    style={{ marginTop: 4, background: "transparent", border: 0, padding: 0, color: "#81dad3", cursor: "pointer", fontSize: 12 }}>
              {more ? `${t(a.labels?.less, "Less")} ▴` : `${t(a.labels?.more, "More")} ▾`}</button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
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


const Tag: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ fontSize: 10.5, color: "#aeb4ba", background: "#272e34", borderRadius: 4, padding: "0 4px", marginRight: 4 }}>{children}</span>
);

// Tooltip for the Today column: which price the move is measured from.
const refTitle = (q?: Holding["quote"]): string =>
  q?.ref_basis === "post_close" ? `vs after-hours close ${q.ref_date ?? ""} ${usd(q.ref_price)}`
    : q?.ref_basis === "prev_close" ? `vs prev close ${usd(q.ref_price)} (after-hours close not available)` : "";

// Lines 3–4 of the Change column: the move since the after-hours end before this trading week (normally last Friday).
const weekTitle = (h: Holding): string =>
  h.week_ref_price ? `Week: vs after-hours close ${h.week_ref_date ?? ""} ${usd(h.week_ref_price)} (on today's shares)` : "";

const PriceCell: React.FC<{ q: Holding["quote"] }> = ({ q }) => {
  const [lang] = useLang();
  if (q.price == null && q.pending) return <span style={muted}>⏳ Loading quote…</span>;
  if (q.price == null && /not found/i.test(q.error || "")) return <span style={{ color: DOWN }}>Symbol not found, check the spelling</span>;
  if (q.price == null) return <span style={{ color: DOWN }} title={q.error}>No quote</span>;
  const ext = q.session === "pre" || q.session === "post";
  const postClose = q.session === "closed" && q.price_basis === "post_close";
  const extMove = (ext || postClose) && q.regular_price && q.session_change_pct != null;
  // Up to three lines: the price with its session, the regular close, the extended-hours move. The rest is on hover.
  const details = [
    (ext || postClose) && q.regular_price ? `Close ${usd(q.regular_price)}` : "",
    extMove ? `${postClose ? "After hours" : SESSION_LABEL[q.session!]} ${pct(q.session_change_pct!)}` : "",
    q.ref_basis === "post_close" && q.ref_price
      ? `Prev after-hours close ${usd(q.ref_price)} (${q.ref_date ?? ""}, last trade by 19:59 ET)` : "",
    q.source === "cnbc" && q.session === "regular" ? "Nasdaq did not answer; quote from CNBC" : "",
  ].filter(Boolean).join("\n");
  return (
    <div style={{ whiteSpace: "nowrap" }} title={details || undefined}>
      <b>{usd(q.price)}</b>{" "}
      {q.session ? <span style={{ ...pill(SESSION_COLOR[q.session] || "#99a0a8"), fontSize: 10.5, padding: "0 6px" }}>{SESSION_LABEL[q.session] || q.session}</span> : null}
      {q.stale ? <span style={{ ...pill("#dd7e95"), fontSize: 10.5, padding: "0 6px", marginLeft: 4 }}>Stale</span> : null}
      {q.source === "cnbc" && q.session === "regular" ? <span style={{ ...pill("#99a0a8"), fontSize: 10.5, padding: "0 6px", marginLeft: 4 }}>CNBC</span> : null}
      {extMove ? (
        <>
          <span style={sub}>{tr(lang, "Close", "收盘")} {usd(q.regular_price)}</span>
          <span style={sub}>{postClose ? tr(lang, "AH", "盘后") : SESSION_LABEL[q.session!]} <span style={{ color: color(q.session_change) }}>{pct(q.session_change_pct!)}</span></span>
        </>
      ) : null}
    </div>
  );
};

// Cash available to invest, entered by hand: the holdings advisor sizes its buy ideas with it.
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
         sub="Entered by hand · used by the advisor to size buys" />
  );
};

// ------------------------------------------------------------------ the trade form

interface FormState {
  id?: number; trade_date: string; symbol: string; side: Side; price: string; quantity: string; amount: string;
  fee: string; note: string; entry_mode: "quantity" | "amount";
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
  const byAmount = trade && f.entry_mode === "amount";
  const price = parseFloat(f.price);
  const shares = byAmount ? parseFloat(f.amount) / price : parseFloat(f.quantity);
  const held = state.holdings.find((h) => h.symbol === f.symbol.trim().toUpperCase());
  let preview: React.ReactNode = null;
  if (trade && price > 0 && shares > 0) {
    const profit = f.side === "sell" && held ? shares * (price - held.avg_cost) - (parseFloat(f.fee) || 0) : null;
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
      const r = await saveTransaction({
        id: f.id ? String(f.id) : "", request_id: f.id ? "" : requestId.current, trade_date: f.trade_date,
        symbol: f.symbol, side: f.side, price: f.price, quantity: f.quantity, amount: f.amount, entry_mode: f.entry_mode,
        fee: f.fee, note: f.note,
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
      <form onSubmit={submit} style={{ ...panel, width: "min(440px, 92vw)", maxHeight: "92vh", overflow: "auto", marginBottom: 0 }}>
        <div style={{ ...panelHead }}><div style={panelTitle}>{f.id ? "Edit trade" : "Add a trade"}</div>
          <button type="button" style={iconButton} onClick={onClose}>✕</button></div>
        <label style={field}>Date<input style={input} type="date" required value={f.trade_date} onChange={(e) => set("trade_date", e.target.value)} /></label>
        <label style={field}>Symbol<input style={{ ...input, textTransform: "uppercase" }} required placeholder="e.g. NVDA, VOO"
                                          value={f.symbol} onChange={(e) => set("symbol", e.target.value)} /></label>
        <label style={field}>Type
          <select style={input} value={f.side} onChange={(e) => set("side", e.target.value)}>
            {(Object.entries(state.tx_types) as [Side, string][]).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></label>
        <label style={field}>{trade ? "Price (USD / share)" : "Amount (USD)"}
          <input style={input} type="number" step="any" min="0" required value={f.price} onChange={(e) => set("price", e.target.value)} /></label>
        {trade ? (
          <div style={{ ...field, flexDirection: "row", gap: 14, alignItems: "center" }}>
            <span>Enter by</span>
            <label><input type="radio" checked={f.entry_mode === "quantity"} onChange={() => set("entry_mode", "quantity")} /> Shares</label>
            <label><input type="radio" checked={f.entry_mode === "amount"} onChange={() => set("entry_mode", "amount")} /> Amount spent</label>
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
        <label style={field}>Fee (USD, optional)<input style={input} type="number" step="any" min="0" value={f.fee} onChange={(e) => set("fee", e.target.value)} /></label>
        <label style={field}>Note (optional)<input style={input} value={f.note} onChange={(e) => set("note", e.target.value)} /></label>
        {error ? <div style={{ color: DOWN, fontSize: 13, marginBottom: 8 }}>{error}</div> : null}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" style={ghostButton} onClick={onClose}>Cancel</button>
          <button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </div>
  );
};

// ------------------------------------------------------------------ the chart

const ChartModal: React.FC<{ symbol: string; state: PortfolioState; onClose: () => void; onOpenEvents: (sym: string) => void; onOpenLots: (sym: string) => void }> = ({ symbol, state, onClose, onOpenEvents, onOpenLots }) => {
  const [lang] = useLang();
  const [range, setRange] = React.useState(() => store.get("pfChartRange", "6m"));
  const [type, setType] = React.useState<"line" | "candle">(() => (store.get("pfChartType", "line") === "candle" ? "candle" : "line"));
  const [data, setData] = React.useState<ChartData | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    setData(null);
    setError(null);
    fetchChart(symbol, range).then((d) => live && setData(d)).catch((e) => live && setError((e as Error).message));
    return () => { live = false; };
  }, [symbol, range]);
  React.useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  const row: Holding | WatchItem | undefined = state.holdings.find((h) => h.symbol === symbol) || state.watchlist.find((w) => w.symbol === symbol);
  const q = row?.quote || {};
  const ref = q.ref_price ?? q.prev_close;
  const chg = q.price != null && ref ? q.price - ref : null;
  const held = row && "quantity" in row ? (row as Holding) : null;
  const seg = (on: boolean): React.CSSProperties => ({ ...ghostButton, padding: "3px 10px", background: on ? "#2f746f" : "#23272c", color: on ? "#e4e5e7" : "#81dad3" });
  return (
    <div onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
         style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "grid", placeItems: "center", zIndex: 50 }}>
      <div style={{ ...panel, width: "min(860px, 96vw)", marginBottom: 0 }}>
        <div style={panelHead}>
          <div><span style={{ fontSize: 20, fontWeight: 800 }}>{symbol}</span> <span style={muted}>{shortName(q.name)}</span></div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {held ? <button style={{ ...ghostButton, padding: "3px 10px", fontSize: 12.5, borderRadius: 8 }} onClick={() => { onClose(); onOpenLots(symbol); }}>{tr(lang, "📦 Lots / swings", "📦 批次/波段")}</button> : null}
            <button style={{ ...ghostButton, padding: "3px 10px", fontSize: 12.5, borderRadius: 8 }} onClick={() => { onClose(); onOpenEvents(symbol); }}>{tr(lang, "🔭 Upcoming events", "🔭 未来事件")}</button>
            <button style={iconButton} onClick={onClose} title="Close (Esc)">✕</button>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", marginBottom: 8 }}>
          <b style={{ fontSize: 18 }}>{usd(q.price)}</b>
          {chg != null ? <span style={{ color: color(chg) }}>{signed(chg)} ({pct(chg / ref! * 100)})</span> : null}
          {q.session ? <span style={pill(SESSION_COLOR[q.session])}>{SESSION_LABEL[q.session]}</span> : null}
          {q.regular_price && (q.session === "pre" || q.session === "post") ? <span style={muted}>Close {usd(q.regular_price)}</span> : null}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
          {RANGES.map(([k, l]) => <button key={k} style={seg(k === range)} onClick={() => { setRange(k); store.set("pfChartRange", k); }}>{l}</button>)}
          <span style={{ width: 12 }} />
          {(["line", "candle"] as const).map((k) => (
            <button key={k} style={seg(k === type)} onClick={() => { setType(k); store.set("pfChartType", k); }}>{k === "line" ? "Line" : "Candles"}</button>
          ))}
        </div>
        {error ? <div style={{ color: DOWN, padding: 30 }}>{error}</div>
          : !data ? <div style={{ ...muted, padding: 40 }}>⏳ Loading chart…</div>
          : <PriceChart candles={data.candles} type={type} prevClose={range === "1d" ? data.prev_close : null} intraday={range === "1d"} />}
        {data?.stale ? <div style={muted}>Nasdaq did not answer; showing the last stored chart.</div> : null}
        {held ? (
          <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 8, fontSize: 13.5 }}>
            <span>Shares <b>{qty(held.quantity)}</b></span>
            <span>Avg cost <b>{usd(held.avg_cost)}</b> <span style={muted}>FIFO {usd(held.fifo_avg_cost)}</span></span>
            <span>Market value <b>{usd(held.market_value)}</b></span>
            <span>Unrealised <b style={{ color: color(held.unrealized) }}>{signed(held.unrealized)} {pct(held.unrealized_pct)}</b></span>
          </div>
        ) : <div style={{ ...muted, marginTop: 8 }}>Watchlist, not held</div>}
      </div>
    </div>
  );
};

const MarketWeatherBanner: React.FC<{ portfolio: DailyActionPortfolio | null }> = ({ portfolio }) => {
  const [lang, setLang] = useLang();
  const m = portfolio?.market;
  if (!m) return null;

  const choose = (l: "zh" | "en") => setLang(l);
  const sev = m.severity || "info";
  const theme = sev === "critical"
    ? { bg: "rgba(216,131,131,0.11)", border: "rgba(216,131,131,0.52)", accent: "#f08c8c", icon: "🚨" }
    : sev === "warn"
      ? { bg: "rgba(227,177,119,0.10)", border: "rgba(227,177,119,0.48)", accent: "#e3b177", icon: "⚠️" }
      : { bg: "rgba(129,218,211,0.06)", border: "rgba(129,218,211,0.24)", accent: "#81dad3", icon: "🌤️" };

  const title = m.title?.[lang] || (lang === "zh" ? m.label_zh : m.label) || (lang === "zh" ? "市场状态" : "Market status");
  const detail = m.detail?.[lang] || "";
  const breaches = (lang === "zh" && portfolio?.breaches_zh?.length ? portfolio.breaches_zh : portfolio?.breaches) || [];
  const badDay = portfolio?.bad_day_loss;
  const budget = portfolio?.loss_budget_usd;
  const overBudget = badDay != null && budget != null && budget > 0 && badDay > budget;

  return (
    <div style={{
      background: theme.bg,
      border: `1px solid ${theme.border}`,
      borderRadius: 10,
      padding: "11px 14px",
      marginBottom: 14,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
        <span style={{ fontSize: 15, fontWeight: 700, color: theme.accent }}>{theme.icon} {title}</span>
        {m.tighten_buys ? (
          <span style={{ ...pill(theme.accent), fontSize: 11.5, background: "rgba(0,0,0,0.22)" }}>
            {lang === "zh" ? "买盘护栏收紧：暂停补仓 / 3×ATR 间距" : "Buy guardrails tightened: pause adds / 3×ATR spacing"}
          </span>
        ) : null}
        <span style={{ ...muted, fontSize: 11.5, marginLeft: "auto" }}>
          {lang === "zh" ? "市场恐慌与宏观天气（风险背景，非涨跌预测）" : "Market & macro weather (risk context, not a forecast)"}
        </span>
        <div style={{ display: "flex", gap: 4 }}>
          {(["en", "zh"] as const).map((l) => (
            <button key={l} type="button" onClick={() => choose(l)}
                    style={{ ...pill(lang === l ? "#81dad3" : "#6b7178"), cursor: "pointer", background: "transparent", fontSize: 11 }}>
              {l === "zh" ? "中文" : "EN"}
            </button>
          ))}
        </div>
      </div>

      {m.pills?.length ? (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: detail || breaches.length || overBudget ? 7 : 0 }}>
          {m.pills.map((p) => (
            <span key={p.id} style={{
              fontSize: 12,
              padding: "2px 8px",
              borderRadius: 999,
              border: `1px solid ${p.stress ? theme.border : "rgba(153,160,168,0.28)"}`,
              background: p.stress ? "rgba(216,131,131,0.16)" : "rgba(20,24,28,0.45)",
              color: p.stress ? theme.accent : "#cfd4da",
              fontWeight: p.stress ? 600 : 400,
            }}>
              <span style={{ opacity: 0.78, marginRight: 4 }}>{p.label}</span>{p.value}
            </span>
          ))}
        </div>
      ) : null}

      {detail ? <div style={{ fontSize: 12.5, color: "#cfd4da", lineHeight: 1.5 }}>{detail}</div> : null}

      {m.upcoming?.length ? (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 7, paddingTop: 6, borderTop: "1px solid rgba(255,255,255,0.08)", fontSize: 12 }}>
          <span style={{ color: "#99a0a8", fontWeight: 600 }}>
            {lang === "zh" ? "近期宏观 / 政策节点：" : "Upcoming macro / policy:"}
          </span>
          {m.upcoming.map((ev, idx) => {
            const isPolicy = ev.kind === "policy";
            const badgeColor = isPolicy ? "#b07fdc" : "#79cde2";
            const when = ev.days_away <= 0
              ? (lang === "zh" ? "今天" : "Today")
              : (lang === "zh" ? `${ev.days_away}天后` : `in ${ev.days_away}d`);
            return (
              <span key={`${ev.date}-${idx}`} style={{
                display: "inline-flex", alignItems: "center", gap: 4,
                padding: "2px 8px", borderRadius: 6,
                background: "rgba(20,24,28,0.52)",
                border: `1px solid ${isPolicy ? "rgba(176,127,220,0.35)" : "rgba(121,205,226,0.3)"}`,
                color: "#d9dde2",
              }}>
                <span style={{ color: badgeColor, fontWeight: 600 }}>
                  {isPolicy ? (lang === "zh" ? "政策" : "Policy") : (lang === "zh" ? "宏观" : "Macro")}
                </span>
                <span style={{ color: "#99a0a8" }}>{ev.date.slice(5)} ({when})</span>
                <span>{lang === "zh" ? ev.title_zh : ev.title_en}</span>
              </span>
            );
          })}
        </div>
      ) : null}

      {breaches.length || overBudget ? (
        <div style={{ fontSize: 12, color: "#e3b177", marginTop: 6, paddingTop: 6, borderTop: "1px solid rgba(255,255,255,0.08)", lineHeight: 1.45 }}>
          <b>{lang === "zh" ? "组合风控提醒：" : "Portfolio risk alert: "}</b>
          {[
            ...(overBudget ? [lang === "zh"
              ? `极端单日预计回撤 ${usd(badDay)}（超过 ${portfolio?.loss_budget_pct ?? 5}% 预算 ${usd(budget)}）`
              : `1-in-20 bad day ${usd(badDay)} (over ${portfolio?.loss_budget_pct ?? 5}% budget ${usd(budget)})`] : []),
            ...breaches,
          ].join(lang === "zh" ? " · " : " · ")}
        </div>
      ) : null}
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
  const [researchTarget, setResearchTarget] = React.useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const [catalystMap, setCatalystMap] = React.useState<Record<string, PerStockCatalysts>>({});
  const [catalystLang, setCatalystLang] = React.useState<"zh" | "en">("zh");
  const handleCatalystSummary = React.useCallback((m: Record<string, PerStockCatalysts>, l: "zh" | "en") => {
    setCatalystMap(m);
    setCatalystLang(l);
  }, []);
  const [filter, setFilter] = React.useState("");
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

  // Today's action changes slowly (the server caches it 10 minutes): fetched on open and every 10 minutes.
  const [actions, setActions] = React.useState<Record<string, DailyAction>>({});
  const [portfolioRisk, setPortfolioRisk] = React.useState<DailyActionPortfolio | null>(null);
  const [weekReports, setWeekReports] = React.useState<WeekReports | null>(null);
  React.useEffect(() => {
    const get = () => fetchDailyAction().then((r) => {
      setActions(Object.fromEntries(r.actions.map((a) => [a.symbol, a])));
      setPortfolioRisk(r.portfolio ?? null);
      setWeekReports(r.portfolio?.week_reports ?? null);
    }).catch(() => undefined);
    void get();
    const id = window.setInterval(() => { if (!document.hidden) void get(); }, 600000);
    return () => window.clearInterval(id);
  }, []);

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
  // Q.17.5: rewritten risk factors in the latest 10-K / 10-Q (written each weekday evening; checked half-hourly)
  const [filings, setFilings] = React.useState<FilingChangesReply | null>(null);
  React.useEffect(() => {
    const get = () => fetchFilingChanges().then(setFilings).catch(() => undefined);
    void get();
    const id = window.setInterval(() => { if (!document.hidden) void get(); }, 1800000);
    return () => window.clearInterval(id);
  }, []);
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
  const realized = t.realized + t.dividends;
  const fetched = Math.max(0, ...s.holdings.map((h) => h.quote?.fetched_at || 0));
  const age = fetched ? Math.max(0, Math.round(s.server_time + (Date.now() - loadedAt) / 1000 - fetched)) : null;
  const nextIn = Math.max(0, Math.round((nextAt - Date.now()) / 1000));
  const nextText = s.refreshing ? "Updating quotes…"
    : s.refresh_seconds ? `${nextIn} s until refresh`
    : s.global?.refresh_seconds ? `US closed · global markets refresh in ${nextIn} s`
    : `Market closed, no refresh; resumes at pre-market in ${Math.floor(nextIn / 3600)} h ${Math.round((nextIn % 3600) / 60)} m`;
  const txs = filter ? s.transactions.filter((x) => x.symbol === filter) : s.transactions;

  const editTx = (tx: Transaction | null, preset = "") => setForm(tx ? {
    id: tx.id, trade_date: tx.trade_date, symbol: tx.symbol, side: tx.side, price: String(tx.price), quantity: tx.quantity ? String(tx.quantity) : "",
    amount: "", fee: tx.fee ? String(tx.fee) : "", note: tx.note || "", entry_mode: "quantity",
  } : {
    trade_date: todayLocal(), symbol: preset || filter, side: "buy", price: "", quantity: "", amount: "", fee: "", note: "",
    entry_mode: store.get("pfEntryMode", "quantity") === "amount" ? "amount" : "quantity",
  });
  const delTx = async (tx: Transaction) => {
    if (!window.confirm(`Delete this trade?\n${tx.trade_date} ${tx.symbol} ${tx.quantity || ""} @ ${tx.price}`)) return;
    try { apply((await deleteTransaction(tx.id)).state); flash("Deleted"); } catch (e) { flash((e as Error).message, true); }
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
          const total = x.side === "buy" || x.side === "sell" ? x.quantity * x.price : x.price;
          return (
            <tr key={x.id}>
              <td style={cell}>{x.trade_date}</td><td style={cell}><b>{x.symbol}</b></td>
              <td style={cell}><span style={pill(TX_COLOR[x.side])}>{s.tx_types[x.side] || x.side}</span>
                {x.budget_entry_id ? <span style={{ ...muted, marginLeft: 4 }} title="Profit recorded in the budget stock item">→budget</span> : null}</td>
              <td style={{ ...cell, ...right }}>{x.quantity ? qty(x.quantity) : "—"}</td>
              <td style={{ ...cell, ...right }}>{usd(x.price)}</td><td style={{ ...cell, ...right }}>{usd(total)}</td>
              <td style={{ ...cell, ...right }}>{x.fee ? usd(x.fee) : "—"}</td>
              <td style={{ ...cell, ...right }} title="Average cost at the time of the sale">{x.sale_avg_cost != null ? usd(x.sale_avg_cost) : "—"}</td>
              <td style={{ ...cell, ...right, color: x.sale_profit == null ? undefined : x.sale_profit >= 0 ? UP : DOWN }}>
                {x.sale_profit != null ? signed(x.sale_profit) : "—"}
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
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
        <span style={pill(SESSION_COLOR[s.session] || "#99a0a8")}>US market · {SESSION_LABEL[s.session] || s.session}</span>
        <span style={muted}>ET {s.us_time} · {s.refresh_seconds ? (s.watch_refresh_seconds && s.watch_refresh_seconds !== s.refresh_seconds
          ? `Holdings every ${s.refresh_seconds} s, watchlist every ${s.watch_refresh_seconds} s` : `Every ${s.refresh_seconds} s auto-refresh`) : "Closed"}
          {age != null ? ` · Quotes ${age < 60 ? `${age} s` : `${Math.round(age / 60)} min`} ago` : ""} · {nextText}</span>
        <span style={{ ...muted, marginLeft: "auto" }}>Nasdaq quotes incl. pre-market (4:00–9:30 ET) and after hours (16:00–20:00 ET)</span>
        <button style={ghostButton} onClick={() => setReviewOpen(true)}>🛡️ {tr(pageLang, "Portfolio Review", "组合复核")}</button>
        <button style={ghostButton} onClick={() => { void load(true); flash("Refreshing quotes…"); }}>🔄 Refresh</button>
      </div>
      {error ? <div style={{ ...panel, color: DOWN }}>Quote refresh failed: {error}</div> : null}
      {s.problems.length ? <div style={{ ...panel, background: "#3d2f1d", color: "#db9780" }}>⚠️ {s.problems.join(" · ")}</div> : null}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginBottom: 16 }}>
        <Kpi label="Market value / cost" main={<>{usd(t.market_value)}<span style={{ fontSize: 14, color: "#99a0a8", fontWeight: 600 }}> / {usd(t.cost)}</span></>}
             sub={<>{t.cost > 0 ? <>Value is <span style={{ color: color(t.market_value - t.cost) }}>{(t.market_value / t.cost * 100).toFixed(1)}%</span></> : null}
               {cny(t.market_value) ? ` · ${cny(t.market_value)}` : ""}<br />FIFO cost {usd(t.fifo_cost)}</>} />
        <Kpi label="Unrealised P&L" main={signed(t.unrealized)} tint={color(t.unrealized)}
             sub={<><span style={{ color: color(t.unrealized) }}>{pct(t.unrealized_pct)}</span><br />FIFO <span style={{ color: color(t.fifo_unrealized) }}>{signed(t.fifo_unrealized)}</span></>} />
        <Kpi label="Today P&L" main={signed(t.ref_pnl ?? t.day_pnl)} tint={color(t.ref_pnl ?? t.day_pnl)}
             sub={<><span style={{ color: color(t.ref_pnl ?? t.day_pnl) }}>{pct(t.ref_pnl != null ? t.ref_pnl_pct ?? null : t.day_pnl_pct)}</span>
               {" · "}{t.ref_basis === "post_close" ? "vs prev after-hours close" : t.ref_basis === "mixed" ? "vs prev after-hours close (some vs prev close)" : "vs prev close"}</>} />
        <CashKpi cash={s.cash ?? 0} onSaved={(st) => { apply(st); flash("Cash saved"); }} onError={(m) => flash(m, true)} />
        {Math.abs(realized) > 1e-9 || Math.abs(t.fifo_realized) > 1e-9 ? (
          <Kpi label="Realised + dividends" main={signed(realized)} tint={color(realized)}
               sub={<>Sales {signed(t.realized)} · dividends {usd(t.dividends)}<br />FIFO sales <span style={{ color: color(t.fifo_realized) }}>{signed(t.fifo_realized)}</span></>} />
        ) : null}
      </div>

      <MarketWeatherBanner portfolio={portfolioRisk} />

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
                  <th style={{ ...th, ...right }} title={tr(pageLang, "Shares traded: a day (today so far from 04:00 ET pre-market through 20:00 after hours, or the latest day's total), the last month and the last year", "成交股数：日（今天美东 04:00 盘前起累加到 20:00 盘后收盘，收盘后为最近一天的总量）、近一个月、近一年")}>{tr(pageLang, "Volume", "成交量")}</th>
                  <th style={{ ...th, ...right }}>Avg cost</th><th style={{ ...th, ...right }}>Value / shares</th><th style={{ ...th, ...right }}>Unrealised P&L</th>
                  <th style={th}>Action</th><th style={th}>Events</th><th style={th}>Analysts</th>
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
                      <FilingFlag f={filings?.items[h.symbol]} labels={filings?.labels} />
                      <div>
                        <StockResearchButton symbol={h.symbol} onOpen={setResearchTarget} />
                      </div>
                    </td>
                    <td style={cell} onClick={(e) => e.stopPropagation()}>
                      <StockCatalystButton symbol={h.symbol} info={catalystMap[h.symbol]} lang={catalystLang} onOpen={setCatalystModal} />
                    </td>
                    <td style={cell} onClick={(e) => e.stopPropagation()}>
                      <AnalystCell s={s.analysts?.[h.symbol]} price={h.quote?.price} open={analystOpen === h.symbol}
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
                      <AnalystsPanel symbol={h.symbol} price={h.quote?.price} refreshKey={s.analysts?.[h.symbol]?.fetched_at} />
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

      <HintScores />

      <div style={panel}>
        <div style={panelHead}><div style={panelTitle}>👀 Watchlist · {s.watchlist.length}</div><span style={muted}>Stocks you follow without holding · click 🔭 Events to open upcoming catalysts modal</span></div>
        {s.watchlist.length ? (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <thead><tr><th style={th}>Stock</th><th style={th}>Price</th><th style={th}>Today</th><th style={{ ...th, ...right }} title={tr(pageLang, "Shares traded: a day (today so far from 04:00 ET pre-market through 20:00 after hours, or the latest day's total), the last month and the last year", "成交股数：日（今天美东 04:00 盘前起累加到 20:00 盘后收盘，收盘后为最近一天的总量）、近一个月、近一年")}>{tr(pageLang, "Volume", "成交量")}</th><th style={th}>Events</th><th style={th}>Analysts</th><th style={th}>{tr(pageLang, "Institutions", "机构")}</th><th style={{ ...th, ...right }} title="The price today's move is measured from">Ref price</th><th style={th} /></tr></thead>
              <tbody>{s.watchlist.map((w) => (
                <React.Fragment key={w.symbol}>
                <tr onClick={() => setChart(w.symbol)} style={{ cursor: "pointer" }} title="Click to see the chart">
                  <td style={cell} title={`${w.quote?.name || w.symbol}${w.note ? ` · ${w.note}` : ""}`}><b>{w.symbol}</b>
                    <NewsHint j={news?.hints[w.symbol]} labels={news?.labels} track={news?.track} />
                    <FilingFlag f={filings?.items[w.symbol]} labels={filings?.labels} /></td>
                  <td style={cell}><PriceCell q={w.quote || {}} /></td>
                  <td style={{ ...cell, color: color(w.ref_change ?? w.day_change) }} title={refTitle(w.quote)}><b>{pct(w.ref_change_pct ?? w.day_change_pct ?? null) || "—"}</b>
                    <span style={{ ...sub, color: color(w.ref_change ?? w.day_change) }}>{(w.ref_change ?? w.day_change) != null ? signed((w.ref_change ?? w.day_change)!) : ""}</span></td>
                  <VolumeCell d={dayVolume(volume, w.symbol)} v={volume?.symbols?.[w.symbol]} />
                  <td style={cell} onClick={(e) => e.stopPropagation()}>
                    <StockCatalystButton symbol={w.symbol} info={catalystMap[w.symbol]} lang={catalystLang} onOpen={setCatalystModal} />
                  </td>
                  <td style={cell} onClick={(e) => e.stopPropagation()}>
                    <AnalystCell s={s.analysts?.[w.symbol]} price={w.quote?.price} open={analystOpen === w.symbol}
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
                    <AnalystsPanel symbol={w.symbol} price={w.quote?.price} refreshKey={s.analysts?.[w.symbol]?.fetched_at} />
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

      <AdvisorPanel holdings={s.holdings} />

      <IndicesPanel live={s.indices} />

      <GlobalMarkets g={s.global} />

      <div style={panel}>
        <div style={panelHead}>
          <div style={panelTitle}>🧾 Transactions {filter
            ? <>· only {filter} <a href="#" onClick={(e) => { e.preventDefault(); setFilter(""); }}>(show all)</a></>
            : `· ${s.transactions.length}`}</div>
          <div style={{ display: "flex", gap: 8 }}>
            <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ borderRadius: 8, border: "1px solid #4b545f", padding: "4px 8px" }}>
              <option value="">All symbols</option>
              {[...new Set(s.transactions.map((x) => x.symbol))].sort().map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
            <button onClick={() => editTx(null)}>+ Add trade</button>
          </div>
        </div>
        {txs.length ? txTable(filter ? txs : txs.slice(0, 8)) : <div style={muted}>No transactions yet.</div>}
        {!filter && txs.length > 8 ? (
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

      {form ? <TradeModal initial={form} state={s} onClose={() => setForm(null)}
                          onSaved={(st, msg, err) => { apply(st); setForm(null); flash(msg, err); void load(); }} /> : null}
      {chart ? <ChartModal symbol={chart} state={s} onClose={() => setChart(null)} onOpenEvents={(sym) => setCatalystModal(sym)} onOpenLots={(sym) => setLotModal(sym)} /> : null}
      {lotModal ? <LotManagerModal symbol={lotModal} state={s} onClose={() => setLotModal(null)} onSaved={(st, msg) => { apply(st); flash(msg); void load(); }} onOpenChart={(sym) => setChart(sym)} /> : null}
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
