import React from "react";
import { fetchInstitutionDetail } from "../../api/institutions";
import type { FundPosition, InsiderTrade, InstitutionDetail, InstitutionSummary, PositionStatus } from "../../api/institutions";
import { tr, useLang } from "../../lang";
import type { Lang } from "../../lang";
import { DOWN, FLAT, UP, cell, muted, pill, right, sub, th, usd, volumeText } from "./format";

/**
 * Institutions on one stock (quant_ai markets/institutions.py, 2026-11-29).
 *
 * The table cell has three lines: how many tracked funds hold it in their newest 13F and how many added or
 * trimmed; the newest insider buy, 5% stake or short-seller / activist headline; and short interest against
 * the float with its change on the prior month. The expanded row lists each part in full.
 */

const money = (v?: number | null): string => {
  if (v == null) return "—";
  const a = Math.abs(v);
  const s = a >= 1e9 ? `$${(a / 1e9).toFixed(1)}B` : a >= 1e6 ? `$${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `$${(a / 1e3).toFixed(0)}K` : `$${a.toFixed(0)}`;
  return v < 0 ? `-${s}` : s;
};
const md = (iso?: string | null) => (iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : "");
const dirColor = (d?: number) => (d && d > 0 ? UP : d && d < 0 ? DOWN : FLAT);
// "Capital World Investors" -> "Capital World", "FMR LLC" -> "FMR", "SK Square Co., Ltd." -> "SK Square"
const shortFiler = (name?: string | null): string => {
  const words = (name ?? "").replace(/[.,]/g, " ").split(/\s+/)
    .filter((w) => w && !/^(llc|inc|corp|corporation|co|company|lp|ltd|limited|plc|the|&|n|v|sa|ag)$/i.test(w));
  return words.slice(0, 2).join(" ").slice(0, 18);
};

const STATUS_TEXT: Record<PositionStatus, [string, string]> = {
  new: ["New", "新建仓"], added: ["Added", "加仓"], trimmed: ["Trimmed", "减仓"], exited: ["Sold out", "清仓"],
  held: ["Held", "持平"], none: ["—", "—"],
};
const STATUS_COLOR: Record<PositionStatus, string> = { new: UP, added: UP, trimmed: DOWN, exited: DOWN, held: FLAT, none: FLAT };

const CODE_TEXT: Record<string, [string, string]> = {
  P: ["Buy", "公开市场买入"], S: ["Sale", "卖出"], A: ["Grant", "授予"], M: ["Exercise", "行权"], X: ["Exercise", "行权"],
  F: ["Tax withheld", "扣税"], G: ["Gift", "赠与"], D: ["To company", "返还公司"], C: ["Conversion", "转换"], J: ["Other", "其他"],
};

const latestLine = (l: InstitutionSummary["latest"], lang: Lang): { text: string; color: string; title: string } | null => {
  if (!l) return null;
  const when = md(l.date);
  if (l.kind === "insider_buy") {
    return { text: `${tr(lang, "Insider buy", "高管买入")} ${money(l.value)} · ${when}`, color: UP, title: `${l.who} (${l.title}) · ${l.date}` };
  }
  if (l.kind.startsWith("stake_")) {
    const kind = l.kind.slice(6);
    const pctText = l.pct != null ? `${l.pct.toFixed(1)}%` : "";
    const down = l.pct != null && l.prev_pct != null && l.pct < l.prev_pct;
    return { text: `${kind} ${shortFiler(l.who)} ${pctText} · ${when}`, color: down ? DOWN : kind === "13D" ? "#e3b177" : FLAT,
             title: `${l.who}: ${pctText}${l.prev_pct != null ? ` (${tr(lang, "was", "之前")} ${l.prev_pct.toFixed(1)}%)` : ""} · ${l.date}` };
  }
  if (l.kind.startsWith("news_")) {
    const k = l.kind.slice(5);
    const label = k === "short" ? tr(lang, "Short report", "做空报告") : k === "activist" ? tr(lang, "Activist", "激进投资者") : tr(lang, "Fund news", "基金新闻");
    return { text: `${label} · ${l.who} · ${when}`, color: dirColor(l.direction), title: `${l.who} · ${l.date}` };
  }
  return null;
};

export const InstitutionCell: React.FC<{ s?: InstitutionSummary; open: boolean; onToggle: () => void }> = ({ s, open, onToggle }) => {
  const [lang] = useLang();
  if (!s) {
    return <button type="button" onClick={onToggle} style={{ ...pill(FLAT), cursor: "pointer", background: "transparent" }}
                   title={tr(lang, "Not fetched yet", "还没取到")}>{tr(lang, "Institutions", "机构")} {open ? "▴" : "▾"}</button>;
  }
  const f = s.funds;
  const up = f.new + f.added, down = f.trimmed + f.exited;
  const latest = latestLine(s.latest, lang);
  const sh = s.short;
  const fundTitle = [
    tr(lang, `Conviction funds holding it in their ${f.quarter ?? "newest"} 13F: ${f.holders}`, `${f.quarter ?? "最新"} 13F 中持有它的集中持股基金：${f.holders} 家`),
    f.names.length ? f.names.join(", ") : "",
    up || down ? tr(lang, `${f.new} new, ${f.added} added, ${f.trimmed} trimmed, ${f.exited} sold out`, `新建仓 ${f.new}、加仓 ${f.added}、减仓 ${f.trimmed}、清仓 ${f.exited}`) : "",
    f.puts ? tr(lang, `${f.puts} hold puts`, `${f.puts} 家持有看跌期权`) : "",
    f.quant_holders ? tr(lang, `Also held by ${f.quant_holders} quant / multi-strategy funds${f.quant_puts ? ` (${f.quant_puts} with puts, mostly hedges)` : ""}`,
                         `另有 ${f.quant_holders} 家量化/多策略基金持有${f.quant_puts ? `（${f.quant_puts} 家有看跌期权，多为对冲）` : ""}`) : "",
    s.insiders.buys || s.insiders.sells ? tr(lang, `Insiders, 90 days: ${s.insiders.buys} buys ${money(s.insiders.buy_value)}, ${s.insiders.sells} sales ${money(s.insiders.sell_value)} (${s.insiders.planned_sells} on a 10b5-1 plan)`,
                                            `近 90 天高管：买入 ${s.insiders.buys} 笔 ${money(s.insiders.buy_value)}，卖出 ${s.insiders.sells} 笔 ${money(s.insiders.sell_value)}（${s.insiders.planned_sells} 笔为 10b5-1 预设计划）`) : "",
  ].filter(Boolean).join("\n");
  return (
    <div style={{ minWidth: 128, whiteSpace: "nowrap" }}>
      <button type="button" onClick={onToggle} title={fundTitle}
              style={{ background: "transparent", border: 0, padding: 0, cursor: "pointer", color: "inherit", textAlign: "left", font: "inherit" }}>
        <b>{f.holders ? tr(lang, `${f.holders} funds`, `${f.holders} 家基金`) : tr(lang, "No funds", "无跟踪基金")}</b>
        {up ? <span style={{ color: UP, marginLeft: 5, fontSize: 12 }}>▲{up}</span> : null}
        {down ? <span style={{ color: DOWN, marginLeft: 3, fontSize: 12 }}>▼{down}</span> : null}
        {f.puts ? <span style={{ color: DOWN, marginLeft: 4, fontSize: 11 }} title={tr(lang, "Funds holding puts", "持有看跌期权的基金")}>P{f.puts}</span> : null}
        <span style={{ ...muted, marginLeft: 4 }}>{open ? "▴" : "▾"}</span>
      </button>
      {latest ? <span style={{ ...sub, color: latest.color }} title={latest.title}>{latest.text}</span>
        : <span style={sub}>{s.insiders.sells ? `${tr(lang, "Insider sales", "高管卖出")} ${money(s.insiders.sell_value)} · 90d` : "—"}</span>}
      {sh && sh.pct_float != null ? (
        <span style={sub} title={tr(lang, `Short interest on ${sh.date}: ${volumeText(sh.shares_short)} shares, ${sh.ratio ?? "?"} days to cover`,
                                     `${sh.date} 空头：${volumeText(sh.shares_short)} 股，回补 ${sh.ratio ?? "?"} 天`)}>
          {tr(lang, "Short", "空头")} {sh.pct_float.toFixed(1)}%
          {sh.change_pct != null ? <span style={{ color: sh.change_pct > 0 ? DOWN : UP, marginLeft: 4 }}>{sh.change_pct > 0 ? "▲" : "▼"}{Math.abs(sh.change_pct).toFixed(0)}%</span> : null}
        </span>
      ) : <span style={sub}>{tr(lang, "Short", "空头")} —</span>}
    </div>
  );
};

const FundRow: React.FC<{ f: FundPosition; lang: Lang }> = ({ f, lang }) => (
  <tr style={f.stale ? { opacity: 0.55 } : undefined}>
    <td style={cell}><b>{lang === "zh" ? f.zh : f.name}</b><span style={sub}>{f.who}{f.stale ? ` · ${tr(lang, "newest", "最新")} ${f.quarter}` : ""}</span></td>
    <td style={{ ...cell, ...right }}>{f.shares ? volumeText(f.shares) : "—"}
      {f.prev_period ? <span style={sub}>{tr(lang, "was", "之前")} {f.prev_shares ? volumeText(f.prev_shares) : "0"}</span> : null}</td>
    <td style={{ ...cell, ...right }}>{f.value ? money(f.value) : "—"}</td>
    <td style={{ ...cell, ...right }}>{f.pct_book != null && f.shares ? `${f.pct_book.toFixed(f.pct_book < 1 ? 2 : 1)}%` : "—"}</td>
    <td style={cell}>
      <span style={pill(STATUS_COLOR[f.status])}>{tr(lang, ...STATUS_TEXT[f.status])}
        {f.change_pct != null && (f.status === "added" || f.status === "trimmed") ? ` ${f.change_pct > 0 ? "+" : ""}${f.change_pct.toFixed(0)}%` : ""}</span>
    </td>
    <td style={cell}>
      {f.puts ? <span style={{ color: DOWN }}>{tr(lang, "Puts", "看跌")} {volumeText(f.puts)} <span style={muted}>({money(f.puts_value)})</span></span> : null}
      {f.calls ? <span style={{ color: UP, marginLeft: f.puts ? 8 : 0 }}>{tr(lang, "Calls", "看涨")} {volumeText(f.calls)} <span style={muted}>({money(f.calls_value)})</span></span> : null}
      {!f.puts && !f.calls ? <span style={muted}>—</span> : null}
    </td>
  </tr>
);

const InsiderRow: React.FC<{ r: InsiderTrade; lang: Lang }> = ({ r, lang }) => {
  const code = r.code ? CODE_TEXT[r.code] : undefined;
  const c = r.code === "P" ? UP : r.code === "S" ? DOWN : FLAT;
  return (
    <tr>
      <td style={cell}>{r.tx_date}</td>
      <td style={cell}><b>{r.owner}</b><span style={sub}>{r.title}</span></td>
      <td style={cell}><span style={pill(c)}>{code ? tr(lang, code[0], code[1]) : r.code}</span>
        {r.plan && r.code === "S" ? <span style={{ ...muted, marginLeft: 4 }} title={tr(lang, "Scheduled in advance under a 10b5-1 plan", "按事先设定的 10b5-1 计划执行")}>10b5-1</span> : null}</td>
      <td style={{ ...cell, ...right }}>{r.shares != null ? volumeText(r.shares) : "—"}</td>
      <td style={{ ...cell, ...right }}>{r.price ? usd(r.price) : "—"}</td>
      <td style={{ ...cell, ...right, color: c }}>{r.value ? money(r.value) : "—"}</td>
      <td style={{ ...cell, ...right }}>{r.owned_after != null ? volumeText(r.owned_after) : "—"}</td>
      <td style={cell}><a href={r.url} target="_blank" rel="noreferrer" style={{ color: "#81dad3" }}>Form 4 ↗</a></td>
    </tr>
  );
};

const H: React.FC<{ children: React.ReactNode; note?: string }> = ({ children, note }) => (
  <div style={{ margin: "12px 0 4px", display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
    <b style={{ fontSize: 13.5 }}>{children}</b>{note ? <span style={muted}>{note}</span> : null}
  </div>
);

const linkBtn: React.CSSProperties = { marginTop: 4, background: "transparent", border: 0, padding: 0, color: "#81dad3", cursor: "pointer", fontSize: 12 };

/** The expanded row. refreshKey reloads it when the summary's data changes. */
export const InstitutionsPanel: React.FC<{ symbol: string; refreshKey?: string | number | null }> = ({ symbol, refreshKey }) => {
  const [lang] = useLang();
  const [data, setData] = React.useState<InstitutionDetail | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [showQuant, setShowQuant] = React.useState(false);
  const [allInsiders, setAllInsiders] = React.useState(false);
  React.useEffect(() => {
    let live = true;
    fetchInstitutionDetail(symbol).then((d) => { if (live) { setData(d); setError(null); } })
      .catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [symbol, refreshKey]);

  if (error) return <div style={{ color: DOWN }}>{tr(lang, "Institutions failed to load", "机构数据加载失败")}: {error}</div>;
  if (!data) return <div style={muted}>⏳ {tr(lang, "Loading institutions…", "正在加载机构数据…")}</div>;
  const conv = data.funds.filter((f) => f.style === "conviction");
  const quant = data.funds.filter((f) => f.style === "quant");
  const fundsShown = showQuant ? data.funds : conv;
  const q = data.funds.find((f) => !f.stale)?.quarter;
  const insiders = allInsiders ? data.insiders : data.insiders.filter((r) => r.code === "P" || r.code === "S");
  const sh = data.short;
  return (
    <div style={{ padding: "4px 0 8px", fontSize: 13 }}>
      <H note={tr(lang, `${q ?? ""} 13F: long positions filed within 45 days of the quarter's end. Puts and calls are listed options; US rules do not disclose short sales.`,
                       `${q ?? ""} 13F：季度结束后 45 天内披露的多头持仓；看跌/看涨是上市期权，美国不披露卖空持仓。`)}>
        🐋 {tr(lang, "Tracked funds", "跟踪的基金")}
      </H>
      {fundsShown.length ? (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>{tr(lang, "Fund", "基金")}</th><th style={{ ...th, ...right }}>{tr(lang, "Shares", "股数")}</th>
            <th style={{ ...th, ...right }}>{tr(lang, "Value", "市值")}</th><th style={{ ...th, ...right }}>{tr(lang, "Of its book", "占其组合")}</th>
            <th style={th}>{tr(lang, "This quarter", "本季")}</th><th style={th}>{tr(lang, "Options", "期权")}</th></tr></thead>
          <tbody>{fundsShown.map((f) => <FundRow key={f.fund} f={f} lang={lang} />)}</tbody>
        </table>
      ) : <div style={muted}>{tr(lang, "None of the tracked conviction funds holds it.", "跟踪的集中持股基金都没有持有。")}</div>}
      {quant.length ? (
        <button type="button" onClick={() => setShowQuant(!showQuant)} style={linkBtn}>
          {showQuant ? tr(lang, "Hide", "收起") : tr(lang, "Show", "显示")} {quant.length} {tr(lang, "quant / multi-strategy funds (thousands of positions; options are often hedges)", "家量化/多策略基金（持仓上千只，期权多为对冲）")} {showQuant ? "▴" : "▾"}
        </button>
      ) : null}

      <H note={tr(lang, "Schedules 13D (activist) and 13G (passive), each filer's newest", "13D（主动/激进）与 13G（被动），每家只列最新一份")}>
        📑 {tr(lang, "5%+ holders", "持股 5% 以上")}
      </H>
      {data.ownership.length ? (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>{tr(lang, "Filer", "申报人")}</th><th style={th}>{tr(lang, "Form", "表格")}</th>
            <th style={{ ...th, ...right }}>{tr(lang, "Stake", "持股")}</th><th style={{ ...th, ...right }}>{tr(lang, "Shares", "股数")}</th>
            <th style={th}>{tr(lang, "Filed", "申报日")}</th><th style={th} /></tr></thead>
          <tbody>{data.ownership.map((o) => (
            <tr key={o.accession}>
              <td style={cell}><b>{o.filer_name}</b></td>
              <td style={cell}><span style={pill(o.kind === "13D" ? "#e3b177" : FLAT)}>{o.form.replace("SCHEDULE ", "")}</span></td>
              <td style={{ ...cell, ...right }}>{o.pct != null ? `${o.pct.toFixed(2)}%` : "—"}
                {o.prev_pct != null ? <span style={{ ...sub, color: (o.pct ?? 0) >= o.prev_pct ? UP : DOWN }}>{tr(lang, "was", "之前")} {o.prev_pct.toFixed(2)}%</span> : null}</td>
              <td style={{ ...cell, ...right }}>{o.shares ? volumeText(o.shares) : "—"}</td>
              <td style={cell}>{o.filed}</td>
              <td style={cell}><a href={o.url} target="_blank" rel="noreferrer" style={{ color: "#81dad3" }}>SEC ↗</a></td>
            </tr>
          ))}</tbody>
        </table>
      ) : <div style={muted}>{tr(lang, "No 13D / 13G on file since 2025.", "2025 年以来没有 13D / 13G。")}</div>}

      <H note={tr(lang, "Form 4, last 180 days. An open-market buy is the signal people watch; most sales are pre-scheduled.",
                       "Form 4，近 180 天。公开市场买入最受关注；多数卖出是预先设定的。")}>
        👔 {tr(lang, "Insiders", "公司内部人")}
      </H>
      {insiders.length ? (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>{tr(lang, "Date", "日期")}</th><th style={th}>{tr(lang, "Who", "人员")}</th><th style={th}>{tr(lang, "Trade", "交易")}</th>
            <th style={{ ...th, ...right }}>{tr(lang, "Shares", "股数")}</th><th style={{ ...th, ...right }}>{tr(lang, "Price", "价格")}</th>
            <th style={{ ...th, ...right }}>{tr(lang, "Value", "金额")}</th><th style={{ ...th, ...right }}>{tr(lang, "Owns after", "交易后持有")}</th><th style={th} /></tr></thead>
          <tbody>{insiders.slice(0, allInsiders ? 120 : 25).map((r) => <InsiderRow key={`${r.accession}-${r.seq}`} r={r} lang={lang} />)}</tbody>
        </table>
      ) : <div style={muted}>{tr(lang, "No open-market buys or sales in 180 days.", "近 180 天没有公开市场买卖。")}</div>}
      {data.insiders.length > insiders.length || allInsiders ? (
        <button type="button" onClick={() => setAllInsiders(!allInsiders)} style={linkBtn}>
          {allInsiders ? tr(lang, "Buys and sales only", "只看买卖") : tr(lang, `Also grants, exercises and tax withholding (${data.insiders.length - insiders.length})`, `也显示授予、行权和扣税（${data.insiders.length - insiders.length}）`)}
        </button>
      ) : null}

      <H note={tr(lang, "FINRA, twice a month, via Yahoo. Who is short is not disclosed in the US.", "FINRA 每月两次，经 Yahoo；美国不披露谁在做空。")}>
        📉 {tr(lang, "Short interest", "空头仓位")}
      </H>
      {sh ? (
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <span><span style={muted}>{tr(lang, "Of float", "占流通股")} </span><b>{sh.pct_float != null ? `${sh.pct_float.toFixed(2)}%` : "—"}</b></span>
          <span><span style={muted}>{tr(lang, "Shares short", "空头股数")} </span>{volumeText(sh.shares_short)}
            {sh.change_pct != null ? <span style={{ color: sh.change_pct > 0 ? DOWN : UP }}> {sh.change_pct > 0 ? "+" : ""}{sh.change_pct.toFixed(1)}% {tr(lang, "vs", "对比")} {sh.prior_date}</span> : null}</span>
          <span><span style={muted}>{tr(lang, "Days to cover", "回补天数")} </span>{sh.ratio ?? "—"}</span>
          <span><span style={muted}>{tr(lang, "Institutions own", "机构持股")} </span>{sh.inst_pct != null ? `${sh.inst_pct.toFixed(1)}%` : "—"}
            <span style={muted}> · {tr(lang, "insiders", "内部人")} </span>{sh.insider_pct != null ? `${sh.insider_pct.toFixed(1)}%` : "—"}</span>
          <span style={muted}>{tr(lang, "as of", "截至")} {sh.date}</span>
        </div>
      ) : <div style={muted}>{tr(lang, "Not fetched yet.", "还没取到。")}</div>}

      <H note={tr(lang, "Headlines naming this company and a short seller, an activist or a tracked fund, last 120 days", "近 120 天点名该公司的做空机构、激进投资者或跟踪基金的新闻")}>
        📰 {tr(lang, "News", "新闻")}
      </H>
      {data.news.length ? data.news.map((n) => (
        <div key={n.url} style={{ padding: "3px 0" }}>
          <span style={{ ...muted, marginRight: 6 }}>{n.date}</span>
          <span style={{ ...pill(dirColor(n.direction)), marginRight: 6 }}>{n.actor_name}</span>
          <a href={n.url} target="_blank" rel="noreferrer" style={{ color: "#dfe3e7" }}>{n.title}</a>
          {n.source ? <span style={muted}> · {n.source}</span> : null}
        </div>
      )) : <div style={muted}>{tr(lang, "None.", "没有。")}</div>}
    </div>
  );
};
