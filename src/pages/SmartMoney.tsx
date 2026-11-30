import React from "react";
import { fetchInstitutionFeed } from "../api/institutions";
import type { FeedItem, InstitutionsMeta } from "../api/institutions";
import { DOWN, FLAT, UP, ghostButton, muted, panel, panelHead, panelTitle, pill } from "../components/markets/format";
import { tr, useLang } from "../lang";
import type { Lang } from "../lang";

/**
 * Smart money (2026-11-29): what well-known investors and insiders did, newest first (quant_ai
 * markets/institutions.py). Tracked funds' quarterly 13F changes, 5%+ stakes (13D / 13G) filed within days,
 * insiders' open-market buys and sales on the followed stocks, short-interest jumps, and headlines about short
 * sellers, activists and famous funds. "My stocks" keeps the held and watched ones.
 */

// The filter chips: news is split by who it is about, so fund chatter can be hidden while short reports stay
type Kind = "stake" | "13f" | "insider" | "short" | "news_short" | "news_activist" | "news_fund";
const KINDS: { id: Kind; en: string; zh: string; color: string }[] = [
  { id: "stake", en: "5%+ stakes", zh: "5% 以上持股", color: "#e3b177" },
  { id: "13f", en: "13F", zh: "13F 持仓", color: "#81dad3" },
  { id: "insider", en: "Insiders", zh: "内部人", color: "#b9a3e3" },
  { id: "news_short", en: "Short sellers", zh: "做空机构", color: "#d88383" },
  { id: "news_activist", en: "Activists", zh: "激进投资者", color: "#e3b177" },
  { id: "news_fund", en: "Fund news", zh: "基金新闻", color: "#9fb4c8" },
  { id: "short", en: "Short interest", zh: "空头仓位", color: "#c98f8f" },
];
const KIND_OF = Object.fromEntries(KINDS.map((k) => [k.id, k])) as Record<Kind, (typeof KINDS)[number]>;
const kindOf = (it: FeedItem): Kind => (it.kind === "news" ? (`news_${it.news_kind ?? "fund"}` as Kind) : it.kind);
const dirColor = (d: number) => (d > 0 ? UP : d < 0 ? DOWN : FLAT);
const dirMark = (d: number) => (d > 0 ? "▲" : d < 0 ? "▼" : "•");

const ago = (t: number | undefined, lang: Lang) => {
  if (!t) return tr(lang, "not yet", "尚未");
  const m = Math.max(0, Math.round((Date.now() / 1000 - t) / 60));
  return m < 60 ? tr(lang, `${m} min ago`, `${m} 分钟前`) : tr(lang, `${Math.round(m / 60)} h ago`, `${Math.round(m / 60)} 小时前`);
};

const chip = (active: boolean): React.CSSProperties => ({
  ...ghostButton, padding: "3px 10px", fontSize: 12.5, borderRadius: 999,
  background: active ? "#2f4a47" : "#23272c", color: active ? "#dff7f4" : "#aeb4ba",
  border: `1px solid ${active ? "#52736e" : "#434b56"}`,
});

const Row: React.FC<{ it: FeedItem; lang: Lang }> = ({ it, lang }) => {
  const k = KIND_OF[kindOf(it)];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "104px 1fr", gap: 10, padding: "7px 0", borderBottom: "1px solid #3e4752" }}>
      <div style={{ whiteSpace: "nowrap" }}>
        <span style={{ ...pill(k.color) }}>{tr(lang, k.en, k.zh)}</span>
      </div>
      <div style={{ minWidth: 0, lineHeight: 1.45 }}>
        <span style={{ color: dirColor(it.direction), fontSize: 12, marginRight: 6 }}>{dirMark(it.direction)}</span>
        {it.symbols.map((s) => (
          <span key={s} style={{ fontWeight: 700, fontSize: 12.5, padding: "0 6px", borderRadius: 6, marginRight: 6,
                                 background: it.followed ? "#3a3320" : "#2a2f35", color: it.followed ? "#f0d9a8" : "#dfe3e7" }}
                title={it.followed ? tr(lang, "Held or watched", "持有或关注") : undefined}>{s}</span>
        ))}
        <a href={it.url} target="_blank" rel="noreferrer" style={{ color: "#dfe3e7", textDecoration: "none", fontWeight: it.kind === "news" ? 400 : 600 }}>
          {lang === "zh" ? it.text_zh : it.text}
        </a>
        {it.planned ? <span style={{ ...muted, marginLeft: 6 }} title={tr(lang, "Scheduled in advance under a 10b5-1 plan", "按事先设定的 10b5-1 计划执行")}>10b5-1</span> : null}
        <div style={{ ...muted, marginTop: 2 }}>
          {[it.kind === "news" ? it.actor : it.style === "quant" ? tr(lang, "quant fund", "量化基金") : "", lang === "zh" ? it.detail_zh : it.detail]
            .filter(Boolean).join(" · ")}
        </div>
      </div>
    </div>
  );
};

const SmartMoney: React.FC = () => {
  const [lang] = useLang();
  const [scope, setScope] = React.useState<"all" | "mine">("all");
  const [days, setDays] = React.useState(30);
  const [off, setOff] = React.useState<Set<Kind>>(new Set());
  const [items, setItems] = React.useState<FeedItem[] | null>(null);
  const [meta, setMeta] = React.useState<InstitutionsMeta | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [limit, setLimit] = React.useState(200);

  React.useEffect(() => {
    let live = true;
    const get = () => fetchInstitutionFeed(days, scope)
      .then((r) => { if (live) { setItems(r.items); setMeta(r.meta); setError(null); } })
      .catch((e: Error) => { if (live) setError(e.message); });
    void get();
    const id = window.setInterval(() => { if (!document.hidden) void get(); }, 600000);
    return () => { live = false; window.clearInterval(id); };
  }, [days, scope]);

  const shown = (items ?? []).filter((it) => !off.has(kindOf(it)));
  const counts = (items ?? []).reduce<Record<string, number>>((m, it) => ({ ...m, [kindOf(it)]: (m[kindOf(it)] ?? 0) + 1 }), {});
  const byDate: [string, FeedItem[]][] = [];
  for (const it of shown.slice(0, limit)) {
    const last = byDate[byDate.length - 1];
    if (last && last[0] === it.date) last[1].push(it);
    else byDate.push([it.date, [it]]);
  }
  const toggle = (k: Kind) => setOff((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  return (
    <div>
      <div style={panel}>
        <div style={panelHead}>
          <div style={panelTitle}>🐋 {tr(lang, "Smart money", "机构动向")}</div>
          <span style={muted}>{tr(lang, "Well-known funds, 5% holders, insiders and short sellers: SEC filings and news, newest first",
                                   "名人基金、5% 以上股东、公司内部人和做空机构：SEC 申报与新闻，按时间倒序")}</span>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
          <button type="button" style={chip(scope === "all")} onClick={() => setScope("all")}>{tr(lang, "All", "全部")}</button>
          <button type="button" style={chip(scope === "mine")} onClick={() => setScope("mine")}>{tr(lang, "My stocks", "我的股票")}</button>
          <span style={{ width: 1, height: 18, background: "#434b56", margin: "0 4px" }} />
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" style={chip(days === d)} onClick={() => setDays(d)}>{tr(lang, `${d} days`, `${d} 天`)}</button>
          ))}
          <span style={{ width: 1, height: 18, background: "#434b56", margin: "0 4px" }} />
          {KINDS.map((k) => (
            <button key={k.id} type="button" style={{ ...chip(!off.has(k.id)), borderColor: off.has(k.id) ? "#434b56" : `${k.color}88` }}
                    onClick={() => toggle(k.id)}>
              {tr(lang, k.en, k.zh)} <span style={{ opacity: 0.7 }}>{counts[k.id] ?? 0}</span>
            </button>
          ))}
        </div>
        {error ? <div style={{ color: DOWN }}>{tr(lang, "Failed to load", "加载失败")}: {error}</div> : null}
        {!items && !error ? <div style={muted}>⏳ {tr(lang, "Loading…", "加载中…")}</div> : null}
        {items && !shown.length ? <div style={muted}>{tr(lang, "Nothing in this window.", "这段时间没有。")}</div> : null}
        {byDate.map(([d, its]) => (
          <div key={d} style={{ marginBottom: 6 }}>
            <div style={{ ...muted, fontWeight: 700, color: "#c7ccd1", marginTop: 8 }}>{d}</div>
            {its.map((it, i) => <Row key={`${kindOf(it)}-${it.url}-${i}`} it={it} lang={lang} />)}
          </div>
        ))}
        {shown.length > limit ? (
          <button type="button" style={{ ...ghostButton, marginTop: 8 }} onClick={() => setLimit(limit + 200)}>
            {tr(lang, `Show more (${shown.length - limit})`, `显示更多（${shown.length - limit}）`)}
          </button>
        ) : null}
      </div>

      <div style={panel}>
        <div style={panelHead}><div style={panelTitle}>{tr(lang, "Sources", "数据来源")}</div></div>
        <div style={{ ...muted, lineHeight: 1.7 }}>
          <div>• <b>13F</b>: {tr(lang, "long positions and listed options of the tracked funds, filed up to 45 days after each quarter (mid-Feb, May, Aug, Nov). Short sales are not reported.",
                                 "跟踪基金的多头持仓和上市期权，每季度结束后 45 天内披露（2、5、8、11 月中旬），不含卖空。")}</div>
          <div>• <b>13D / 13G</b>: {tr(lang, "a holder crossing 5%; an activist (13D) must file within 5 business days.", "持股超过 5% 时申报；激进投资者（13D）需在 5 个工作日内申报。")}</div>
          <div>• <b>Form 4</b>: {tr(lang, "insiders' trades within 2 business days.", "公司内部人交易，2 个工作日内申报。")}</div>
          <div>• {tr(lang, "Short interest: FINRA twice a month; who is short is not disclosed in the US. Short-seller reports come from news.",
                     "空头仓位：FINRA 每月两次；美国不披露谁在做空，做空报告来自新闻。")}</div>
          {meta ? (
            <div style={{ marginTop: 6 }}>
              {tr(lang, "Updated", "更新")}: {tr(lang, "funds", "基金")} {ago(meta.last_run.funds, lang)} · {tr(lang, "filings", "申报")} {ago(meta.last_run.issuers, lang)} ·
              {" "}{tr(lang, "news", "新闻")} {ago(meta.last_run.news, lang)} · {tr(lang, "short", "空头")} {ago(meta.last_run.short, lang)}
              {meta.cusips_pending ? ` · ${tr(lang, `${meta.cusips_pending} securities still being matched to tickers`, `还有 ${meta.cusips_pending} 只证券在匹配代码`)}` : ""}
            </div>
          ) : null}
          {meta ? (
            <div style={{ marginTop: 6 }}>
              {tr(lang, "Tracked funds", "跟踪基金")}: {meta.funds.map((f) => `${lang === "zh" ? f.zh : f.name}${f.quarter ? "" : " (—)"}`).join(", ")}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default SmartMoney;
