import React from "react";
import { fetchAnalysts } from "../../api/markets";
import type { AnalystChange, AnalystDetail, AnalystFirm, AnalystSummary } from "../../api/markets";
import { tr, useLang } from "../../lang";
import type { Lang } from "../../lang";
import { DOWN, FLAT, UP, cell, muted, pct, pill, right, sub, th, usd } from "./format";

/**
 * Wall Street analysts on one stock (quant_ai markets/analysts.py).
 *
 * The table cell surfaces the highest-priority change from the last 7 days (top_alert) so a Tier-1
 * downgrade or deep target cut is never masked by a newer neutral reiteration. The expanded panel adds
 * manual refresh, quick filters (all / 30d / bearish / Tier-1), 30d drift, and per-firm history.
 */

const BUCKET_COLOR: Record<string, string> = { Buy: UP, Hold: FLAT, Sell: DOWN };
const T1_COLOR = "#e3b177";
const arrow = (d: number) => (d > 0 ? "▲" : d < 0 ? "▼" : "•");
const dirColor = (d: number) => (d > 0 ? UP : d < 0 ? DOWN : FLAT);

const ago = (iso: string, lang: Lang) => {
  const days = Math.max(0, Math.floor((Date.now() - Date.parse(`${iso}Z`)) / 86400000));
  if (days <= 0) return tr(lang, "today", "今天");
  if (days === 1) return tr(lang, "1 day ago", "1 天前");
  if (days < 60) return tr(lang, `${days} days ago`, `${days} 天前`);
  const months = Math.round(days / 30);
  if (months < 24) return tr(lang, `${months} months ago`, `${months} 个月前`);
  const years = Math.round(days / 365);
  return tr(lang, `${years} years ago`, `${years} 年前`);
};

const changeText = (c: AnalystChange, lang: Lang) => (lang === "zh" && c.text_zh ? c.text_zh : c.text);

type FilterKind = "all" | "recent" | "down" | "tier1";

const filterBtn = (active: boolean): React.CSSProperties => ({
  background: active ? "rgba(129,218,211,0.16)" : "transparent",
  border: `1px solid ${active ? "#81dad3" : "rgba(153,160,168,0.28)"}`,
  color: active ? "#81dad3" : "#99a0a8",
  borderRadius: 6,
  padding: "2px 8px",
  fontSize: 11.5,
  cursor: "pointer",
});

export const AnalystCell: React.FC<{
  s?: AnalystSummary;
  price?: number | null;
  open: boolean;
  onToggle: () => void;
  lang?: Lang;
}> = ({ s, price, open, onToggle, lang: propLang }) => {
  const [ctxLang] = useLang();
  const lang = propLang ?? ctxLang;
  if (!s) {
    return (
      <button
        type="button"
        onClick={onToggle}
        style={{ ...pill(FLAT), cursor: "pointer", background: "transparent" }}
        title={tr(lang, "Not fetched yet: open to fetch now", "尚未抓取：点击展开立即抓取")}
      >
        {tr(lang, "Analysts", "分析师")} {open ? "▴" : "▾"}
      </button>
    );
  }
  const target = s.target_mean ?? s.target_median;
  const upside = target && price ? (target / price - 1) * 100 : null;
  const n = (s.buy ?? 0) + (s.hold ?? 0) + (s.sell ?? 0);
  const alert = s.top_alert ?? s.latest;
  const extra7d = Math.max(0, (s.recent_7d?.length ?? 0) - 1);

  const tooltipLines = [
    tr(lang, `${s.buy ?? 0} buy · ${s.hold ?? 0} hold · ${s.sell ?? 0} sell`, `买入 ${s.buy ?? 0} · 持有 ${s.hold ?? 0} · 卖出 ${s.sell ?? 0}`),
    ...(s.recent_7d?.length
      ? s.recent_7d.map((c) => `${c.tier1 ? "[T1] " : ""}${c.firm} (${c.graded_at.slice(5, 10)}): ${changeText(c, lang)}`)
      : alert
        ? [`${tr(lang, "Latest", "最新")}: ${alert.firm} · ${changeText(alert, lang)}`]
        : []),
    s.up_30d || s.down_30d
      ? tr(
          lang,
          `Last 30d (by firm): ${s.up_30d} up, ${s.down_30d} down`
          + (s.upgrades_30d || s.downgrades_30d ? ` (${s.upgrades_30d ?? 0} upgrades, ${s.downgrades_30d ?? 0} downgrades)` : ""),
          `近 30 天（按机构去重）：${s.up_30d} 家上调，${s.down_30d} 家下调`
          + (s.upgrades_30d || s.downgrades_30d ? `（评级上调 ${s.upgrades_30d ?? 0} / 下调 ${s.downgrades_30d ?? 0}）` : ""),
        )
      : "",
  ].filter(Boolean);

  return (
    <div style={{ minWidth: 120, whiteSpace: "nowrap" }}>
      <button
        type="button"
        onClick={onToggle}
        title={tr(lang, "Every firm's rating and price target", "查看各投行评级与目标价详情")}
        style={{ background: "transparent", border: 0, padding: 0, cursor: "pointer", color: "inherit", textAlign: "left", font: "inherit" }}
      >
        <b>{target ? usd(target, 0) : "—"}</b>
        <span style={{ ...muted, marginLeft: 4 }}>{open ? "▴" : "▾"}</span>
      </button>
      {n || alert || s.up_30d || s.down_30d ? (
        <span style={{ ...sub, whiteSpace: "nowrap" }} title={tooltipLines.join("\n")}>
          {n ? (
            <>
              <span style={{ display: "inline-flex", width: 44, height: 6, borderRadius: 3, overflow: "hidden", verticalAlign: "middle", marginRight: 4 }}>
                <i style={{ flex: s.buy ?? 0, background: UP }} /><i style={{ flex: s.hold ?? 0, background: FLAT }} /><i style={{ flex: s.sell ?? 0, background: DOWN }} />
              </span>
              {s.buy}/{s.hold}/{s.sell}
            </>
          ) : null}
          {alert ? (
            <span style={{ color: dirColor(alert.direction), marginLeft: n ? 6 : 0 }}>
              {arrow(alert.direction)}{" "}
              {alert.tier1 ? <span style={{ fontSize: 10, padding: "0 3px", borderRadius: 3, border: `1px solid ${T1_COLOR}`, color: T1_COLOR, marginRight: 3 }}>T1</span> : null}
              {ago(alert.graded_at, lang)}
              {extra7d > 0 ? <span style={{ ...muted, fontSize: 11 }}> +{extra7d}</span> : null}
            </span>
          ) : s.up_30d || s.down_30d ? (
            <span style={{ marginLeft: n ? 6 : 0 }}>
              <span style={{ color: UP }}>▲{s.up_30d}</span> <span style={{ color: DOWN }}>▼{s.down_30d}</span>
            </span>
          ) : null}
        </span>
      ) : null}
      {upside != null ? (
        <span
          style={{ ...sub, color: upside >= 0 ? UP : DOWN }}
          title={tr(lang, "Mean target upside vs current price", "一致预期均值目标价相对现价空间")}
        >
          {pct(upside)}
        </span>
      ) : null}
    </div>
  );
};

const FirmRow: React.FC<{ f: AnalystFirm; lang: Lang }> = ({ f, lang }) => {
  const [histOpen, setHistOpen] = React.useState(false);
  const change = f.pt_change_pct ?? (f.target && f.prior_target ? ((f.target / f.prior_target - 1) * 100) : null);
  const lineText = lang === "zh" && f.text_zh ? f.text_zh : f.text;
  const bucketLabel = f.rating_bucket
    ? (lang === "zh" ? ({ Buy: "买入", Hold: "持有", Sell: "卖出" }[f.rating_bucket] ?? f.rating_bucket) : f.rating_bucket)
    : null;

  return (
    <React.Fragment>
      <tr style={f.stale ? { opacity: 0.5 } : undefined}>
        <td style={cell}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <b>{f.firm}</b>
            {f.tier1 ? (
              <span
                style={{ fontSize: 10, padding: "0 4px", borderRadius: 4, border: `1px solid ${T1_COLOR}`, color: T1_COLOR }}
                title={tr(lang, "Tier-1 / major research firm", "一线大行 / 核心芯片覆盖机构")}
              >
                T1
              </span>
            ) : null}
          </span>
          <span style={sub}>{ago(f.graded_at, lang)} · {f.graded_at.slice(0, 10)}</span>
        </td>
        <td style={cell}>
          {f.rating_bucket && bucketLabel ? <span style={pill(BUCKET_COLOR[f.rating_bucket])}>{bucketLabel}</span> : null}
          <span style={{ ...muted, marginLeft: 4 }}>{f.rating || "—"}</span>
        </td>
        <td style={{ ...cell, ...right }}>
          <b>{f.target ? usd(f.target, f.target >= 100 ? 0 : 2) : "—"}</b>
          {f.prior_target && f.prior_target !== f.target ? (
            <span style={sub}>
              {tr(lang, "from", "原")} {usd(f.prior_target, f.prior_target >= 100 ? 0 : 2)}
              {change != null ? <span style={{ color: change >= 0 ? UP : DOWN }}> ({pct(change)})</span> : null}
            </span>
          ) : null}
        </td>
        <td style={{ ...cell, whiteSpace: "normal", minWidth: 260 }}>
          <div>
            <span style={{ color: dirColor(f.direction) }}>{arrow(f.direction)}</span> {lineText}
            {f.history && f.history.length > 0 ? (
              <button
                type="button"
                onClick={() => setHistOpen(!histOpen)}
                style={{ marginLeft: 8, background: "transparent", border: 0, padding: 0, color: "#81dad3", cursor: "pointer", fontSize: 11.5 }}
                title={tr(lang, "Show prior rating & target changes by this firm", "展开该机构历史调价轨迹")}
              >
                {tr(lang, `${f.history_count ?? f.history.length} prior`, `历史 ${f.history_count ?? f.history.length}`)} {histOpen ? "▴" : "▾"}
              </button>
            ) : null}
          </div>
          {f.news ? (
            <span style={sub}>
              <a href={f.news.url} target="_blank" rel="noreferrer" style={{ color: "#81dad3" }}>{f.news.title}</a>
              {f.news.source ? <span style={muted}> · {f.news.source}</span> : null}
            </span>
          ) : null}
        </td>
      </tr>
      {histOpen && f.history?.length ? (
        <tr>
          <td colSpan={4} style={{ ...cell, paddingTop: 2, paddingBottom: 8, paddingLeft: 24, background: "rgba(255,255,255,0.02)" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: 12, color: "#aeb5bc" }}>
              {f.history.map((h, idx) => (
                <div key={`${h.graded_at}-${idx}`}>
                  <span style={muted}>{h.graded_at.slice(0, 10)}</span>{" "}
                  <span style={{ color: dirColor(h.direction) }}>{arrow(h.direction)}</span>{" "}
                  {lang === "zh" && h.text_zh ? h.text_zh : h.text}
                </div>
              ))}
            </div>
          </td>
        </tr>
      ) : null}
    </React.Fragment>
  );
};

/** The expanded row. refreshKey is the summary's fetch time: a new fetch reloads the list. */
export const AnalystsPanel: React.FC<{
  symbol: string;
  price?: number | null;
  refreshKey?: number | null;
  lang?: Lang;
  onRefreshed?: () => void;
}> = ({ symbol, price, refreshKey, lang: propLang, onRefreshed }) => {
  const [ctxLang] = useLang();
  const lang = propLang ?? ctxLang;
  const [data, setData] = React.useState<AnalystDetail | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [refreshing, setRefreshing] = React.useState(false);
  const [refreshMsg, setRefreshMsg] = React.useState<string | null>(null);
  const [showStale, setShowStale] = React.useState(false);
  const [filter, setFilter] = React.useState<FilterKind>("all");

  React.useEffect(() => {
    let live = true;
    fetchAnalysts(symbol).then((d) => { if (live) { setData(d); setError(null); } })
      .catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [symbol, refreshKey]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshMsg(null);
    try {
      const d = await fetchAnalysts(symbol, true);
      setData(d);
      setError(null);
      if (d.refresh?.status === "rate_limited") {
        setRefreshMsg(tr(lang, "Yahoo 429 rate limited", "Yahoo 限流（429），稍后再试"));
      } else if (d.refresh?.status === "error") {
        setRefreshMsg(d.refresh.error || tr(lang, "Refresh failed", "刷新失败"));
      } else if (d.refresh) {
        setRefreshMsg(
          tr(
            lang,
            `+${d.refresh.new_changes ?? 0} changes · +${d.refresh.headlines ?? 0} headlines`,
            `新增 ${d.refresh.new_changes ?? 0} 条变动 · 匹配 ${d.refresh.headlines ?? 0} 条新闻`,
          ),
        );
      }
      onRefreshed?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRefreshing(false);
    }
  };

  if (error) return <div style={{ color: DOWN }}>{tr(lang, "Analysts failed to load:", "分析师数据加载失败：")} {error}</div>;
  if (!data) return <div style={muted}>⏳ {tr(lang, "Loading analysts…", "正在加载华尔街评级…")}</div>;

  const s = data.summary as AnalystSummary;
  const basePool = showStale || filter !== "all" ? data.firms : data.firms.filter((f) => !f.stale);
  const staleCount = data.firms.filter((f) => f.stale).length;
  const recentCount = data.firms.filter((f) => f.age_days <= 30).length;
  const downCount = data.firms.filter((f) => !f.stale && f.direction < 0).length;
  const tier1Count = data.firms.filter((f) => !f.stale && f.tier1).length;

  const shown = basePool.filter((f) => {
    if (filter === "recent") return f.age_days <= 30;
    if (filter === "down") return !f.stale && f.direction < 0;
    if (filter === "tier1") return !f.stale && Boolean(f.tier1);
    return true;
  });

  const target = s.target_mean ?? s.target_median;
  const drift = s.drift_30d;

  return (
    <div style={{ padding: "4px 0 8px" }}>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "baseline", marginBottom: 6 }}>
        <span>
          <span style={muted}>{tr(lang, "Mean target ", "一致目标价 ")}</span>
          <b>{usd(target, 0)}</b>
          {target && price ? <span style={{ color: target >= price ? UP : DOWN }}> {pct((target / price - 1) * 100)}</span> : null}
        </span>
        <span><span style={muted}>{tr(lang, "Median ", "中位 ")}</span>{usd(s.target_median, 0)}</span>
        <span><span style={muted}>{tr(lang, "Range ", "区间 ")}</span>{usd(s.target_low, 0)} – {usd(s.target_high, 0)}</span>
        <span>
          <span style={muted}>{tr(lang, "Analysts ", "覆盖人数 ")}</span>{s.analysts ?? "—"}
          {s.analysts ? (
            <span style={muted}>
              {" "}({s.buy} {tr(lang, "buy", "买")} · {s.hold} {tr(lang, "hold", "持")} · {s.sell} {tr(lang, "sell", "卖")})
            </span>
          ) : null}
        </span>
        {(s.up_30d || s.down_30d || s.pt_avg_chg_30d != null) ? (
          <span
            style={muted}
            title={tr(
              lang,
              `30d deduplicated by firm: ${s.upgrades_30d ?? 0} upgrades, ${s.downgrades_30d ?? 0} downgrades, ${s.pt_up_30d ?? 0} PT raises, ${s.pt_down_30d ?? 0} PT cuts`,
              `近 30 天（按机构去重）：评级上调 ${s.upgrades_30d ?? 0} / 下调 ${s.downgrades_30d ?? 0}，目标价上修 ${s.pt_up_30d ?? 0} / 下修 ${s.pt_down_30d ?? 0}`,
            )}
          >
            {tr(lang, "30d ", "近30天 ")}
            <span style={{ color: UP }}>↑{s.up_30d ?? 0}</span>{" "}
            <span style={{ color: DOWN }}>↓{s.down_30d ?? 0}</span>
            {s.pt_avg_chg_30d != null ? (
              <span style={{ color: s.pt_avg_chg_30d >= 0 ? UP : DOWN }}>
                {" "}({tr(lang, "avg PT", "均调幅")} {pct(s.pt_avg_chg_30d)})
              </span>
            ) : null}
          </span>
        ) : null}
        {drift && drift.target_mean_chg_pct != null ? (
          <span style={muted} title={tr(lang, `Snapshot trend since ${drift.since_day} (${drift.snapshots} days)`, `自 ${drift.since_day} 起的快照趋势（${drift.snapshots} 天）`)}>
            {tr(lang, "Consensus drift ", "目标价走势 ")}
            <span style={{ color: drift.target_mean_chg_pct >= 0 ? UP : DOWN }}>{pct(drift.target_mean_chg_pct)}</span>
          </span>
        ) : null}
        <span style={{ ...muted, marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 8 }}>
          <span>
            Yahoo · {s.fetched_at ? tr(lang, `updated ${Math.max(0, Math.round((Date.now() / 1000 - s.fetched_at) / 60))} min ago`, `${Math.max(0, Math.round((Date.now() / 1000 - s.fetched_at) / 60))} 分钟前更新`) : tr(lang, "not fetched yet", "尚未抓取")}
            {s.error ? <span style={{ color: DOWN }} title={s.error}> · {tr(lang, "last fetch failed", "上次抓取失败")}</span> : null}
          </span>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
            style={{
              background: "transparent",
              border: "1px solid rgba(129,218,211,0.4)",
              color: "#81dad3",
              borderRadius: 6,
              padding: "2px 8px",
              fontSize: 11.5,
              cursor: refreshing ? "wait" : "pointer",
              opacity: refreshing ? 0.6 : 1,
            }}
            title={tr(lang, "Force fetch latest Yahoo ratings & re-match news now", "立即强制抓取最新评级并重新关联新闻")}
          >
            {refreshing ? tr(lang, "Refreshing…", "刷新中…") : tr(lang, "🔄 Refresh", "🔄 刷新")}
          </button>
          {refreshMsg ? <span style={{ fontSize: 11.5, color: "#81dad3" }}>{refreshMsg}</span> : null}
        </span>
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
        <button type="button" style={filterBtn(filter === "all")} onClick={() => setFilter("all")}>
          {tr(lang, `All (${data.firms.filter((f) => !f.stale).length})`, `近一年活跃 (${data.firms.filter((f) => !f.stale).length})`)}
        </button>
        <button type="button" style={filterBtn(filter === "recent")} onClick={() => setFilter("recent")}>
          {tr(lang, `30d changes (${recentCount})`, `近 30 天变动 (${recentCount})`)}
        </button>
        <button type="button" style={filterBtn(filter === "down")} onClick={() => setFilter("down")}>
          {tr(lang, `Downgrades & cuts (${downCount})`, `降级 / 砍目标价 (${downCount})`)}
        </button>
        <button type="button" style={filterBtn(filter === "tier1")} onClick={() => setFilter("tier1")}>
          {tr(lang, `Tier-1 (${tier1Count})`, `一线大行 (${tier1Count})`)}
        </button>
      </div>

      {shown.length ? (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>
              <th style={th}>{tr(lang, "Firm", "机构")}</th>
              <th style={th}>{tr(lang, "Rating", "评级")}</th>
              <th style={{ ...th, ...right }}>{tr(lang, "Target", "目标价")}</th>
              <th style={th}>{tr(lang, "Latest change & news", "最新变动与新闻")}</th>
            </tr>
          </thead>
          <tbody>{shown.map((f) => <FirmRow key={f.firm} f={f} lang={lang} />)}</tbody>
        </table>
      ) : (
        <div style={muted}>{tr(lang, "No firms match this filter.", "当前筛选条件下暂无机构记录。")}</div>
      )}

      {filter === "all" && staleCount ? (
        <button
          type="button"
          onClick={() => setShowStale(!showStale)}
          style={{ marginTop: 6, background: "transparent", border: 0, padding: 0, color: "#81dad3", cursor: "pointer", fontSize: 12 }}
        >
          {showStale
            ? tr(lang, `Hide ${staleCount} firms with no change in over a year ▴`, `收起 ${staleCount} 家超过 1 年未更新的机构 ▴`)
            : tr(lang, `Show ${staleCount} firms with no change in over a year ▾`, `展开 ${staleCount} 家超过 1 年未更新的机构 ▾`)}
        </button>
      ) : null}
    </div>
  );
};
