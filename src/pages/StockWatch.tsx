import React from "react";
import { fetchStockWatch } from "../api/stockWatch";
import type { Condition, Offer, StockEvent, StockWatchData, Variant, WatchTarget } from "../api/stockWatch";
import { DOWN, FLAT, UP, cell, ghostButton, muted, panel, panelHead, panelTitle, pill, right, sub, th } from "../components/markets/format";
import { tr, useLang } from "../lang";
import type { Lang } from "../lang";

/**
 * Stock Watch (2026-12-26): the products being waited for on amazon.de. Each card answers one question, is it
 * in stock new and is it in stock like new, and lists the configurations that are. Read-only: stock_watch checks every 20 to 60 minutes.
 */

const REFRESH_MS = 5 * 60 * 1000;
const LATE_AFTER_S = 45 * 60;
const AMBER = "#e3b177";

const euro = (v: number | null | undefined) =>
  v == null ? "—" : `€${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const ago = (t: number | null | undefined, lang: Lang) => {
  if (!t) return tr(lang, "never", "从未");
  const m = Math.max(0, Math.round((Date.now() / 1000 - t) / 60));
  if (m < 60) return tr(lang, `${m} min ago`, `${m} 分钟前`);
  const h = Math.round(m / 60);
  return h < 48 ? tr(lang, `${h} h ago`, `${h} 小时前`) : tr(lang, `${Math.round(h / 24)} days ago`, `${Math.round(h / 24)} 天前`);
};

const clock = (t: number | null) => (t ? new Date(t * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "—");

const condName = (c: Condition, lang: Lang) => (c === "new" ? tr(lang, "New", "全新") : tr(lang, "Like new", "Like new"));

/** One condition's line in a card's header: price, then in stock / back-order / none. */
const ConditionLine: React.FC<{ c: Condition; t: WatchTarget; lang: Lang }> = ({ c, t, lang }) => {
  const s = t.stock[c];
  const incomplete = s.state !== "in" && t.variants.some((v) => v.checked_at == null);
  const [en, zh, color] = incomplete ? ["Not fully checked", "未查全", AMBER]
    : s.state === "in" ? ["In stock", "有货", UP] : s.state === "wait" ? ["Back-order", "要等货", AMBER] : ["None", "无货", FLAT];
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8 }}>
      <span style={muted}>{condName(c, lang)}</span>
      {s.from != null ? (
        <span style={{ fontSize: s.state === "in" ? 17 : 14, fontWeight: s.state === "in" ? 700 : 400, color: s.state === "in" ? UP : "#aeb4ba",
                       fontVariantNumeric: "tabular-nums" }}>
          {s.count > 1 ? tr(lang, "from ", "最低 ") : ""}{euro(s.from)}
        </span>
      ) : null}
      <span style={{ ...pill(color), minWidth: 64, textAlign: "center" }}>{tr(lang, en, zh)}</span>
    </div>
  );
};

/** Amazon's stock phrases about a returned item's condition; anything else is shown as Amazon wrote it. */
const NOTES: [RegExp, string, string][] = [
  [/Der Artikel wird in der Originalverpackung zugestellt\.?/g, "Comes in its original box.", "原包装发货。"],
  [/Der Artikel wird neu verpackt\.?/g, "Repackaged.", "重新包装。"],
  [/Verpackung ist beschädigt\.?/g, "Box damaged.", "包装有破损。"],
  [/Bildschirmfolie fehlt\.?/g, "Screen film missing.", "缺屏幕贴膜。"],
  [/Fehlendes Handbuch\.?/g, "Manual missing.", "缺说明书。"],
];
const noteText = (note: string, lang: Lang) => NOTES.reduce((s, [re, en, zh]) => s.replace(re, tr(lang, en, zh)), note);

/** When it would arrive: a date, or the fact that Amazon takes orders without having it. */
const arrival = (o: Offer, lang: Lang) => {
  if (!o.delivery) return tr(lang, "back-order, no date", "可下单，到货日未定");
  if (!o.eta) return o.delivery;
  const d = new Date(`${o.eta}T12:00:00`).toLocaleDateString(lang === "zh" ? "zh-CN" : "en-GB", { day: "numeric", month: "short" });
  return tr(lang, `arrives from ${d}`, `最早 ${d}送达`);
};

/** No date, or one more than three weeks off: worth noticing before ordering. */
const isFar = (o: Offer) => !o.in_stock || (o.eta != null && Date.parse(o.eta) - Date.now() > 21 * 86400 * 1000);

const OfferCell: React.FC<{ offer: Offer | null; low?: number | null; lang: Lang }> = ({ offer, low, lang }) => {
  if (!offer) return <td style={{ ...cell, ...right, color: "#6b737c" }}>—</td>;
  const amazon = /^Amazon\b/.test(offer.seller);
  return (
    <td style={{ ...cell, ...right }}>
      <span style={{ fontWeight: offer.in_stock ? 700 : 400, color: offer.in_stock ? UP : "#aeb4ba" }}>{euro(offer.price)}</span>
      <span style={{ ...sub, color: isFar(offer) ? AMBER : "#99a0a8" }}>{arrival(offer, lang)}</span>
      <span style={{ ...sub, color: amazon ? "#99a0a8" : AMBER }}
            title={amazon ? undefined : tr(lang, "Sold by a third party, not Amazon", "第三方卖家，不是亚马逊")}>
        {offer.seller || "?"}
      </span>
      {low != null && low < offer.price ? <span style={sub}>{tr(lang, "lowest seen", "见过最低")} {euro(low)}</span> : null}
    </td>
  );
};

const VariantTable: React.FC<{ variants: Variant[]; lang: Lang }> = ({ variants, lang }) => (
  <div style={{ overflowX: "auto" }}>
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
      <thead>
        <tr>
          <th style={th}>{tr(lang, "Configuration", "配置")}</th>
          <th style={{ ...th, ...right }}>Like new</th>
          <th style={{ ...th, ...right }}>{tr(lang, "New", "全新")}</th>
          <th style={{ ...th, ...right }}>{tr(lang, "Checked", "检查时间")}</th>
        </tr>
      </thead>
      <tbody>
        {variants.map((v) => (
          <tr key={v.asin}>
            <td style={{ ...cell, minWidth: 220 }}>
              <a href={v.url} target="_blank" rel="noreferrer" style={{ color: "#dfe3e7", fontWeight: v.hit ? 600 : 400 }}>{v.label}</a>
              {v.like_new?.note ? <span style={sub} title={v.like_new.note}>{noteText(v.like_new.note, lang)}</span> : null}
              {v.very_good?.in_stock && !v.like_new ? (
                <span style={sub}>{tr(lang, "Used, very good", "二手 Sehr gut（比 like new 低一档）")}: {euro(v.very_good.price)}</span>
              ) : null}
            </td>
            <OfferCell offer={v.like_new} low={v.low.like_new} lang={lang} />
            <OfferCell offer={v.new} low={v.low.new} lang={lang} />
            <td style={{ ...cell, ...right, ...muted, whiteSpace: "nowrap" }}>
              {ago(v.checked_at, lang)}
              {v.error ? <span style={{ ...sub, color: AMBER }} title={v.error}>{tr(lang, "last try failed", "最近一次失败")}</span> : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const Card: React.FC<{ t: WatchTarget; lang: Lang }> = ({ t, lang }) => {
  const [open, setOpen] = React.useState(true);   // everything shown; the button folds it away
  const hits = t.variants.filter((v) => v.hit).sort((a, b) => Number(!a.like_new?.in_stock) - Number(!b.like_new?.in_stock) || cheapest(a) - cheapest(b));
  const rest = t.variants.filter((v) => !v.hit);
  return (
    <section style={{ ...panel, borderColor: hits.length ? "#3c6e56" : "#434b56" }}>
      <div style={{ ...panelHead, alignItems: "center" }}>
        <div>
          <div style={panelTitle}>{lang === "zh" ? t.name_zh : t.name}</div>
          <span style={muted}>🔔 {tr(lang, "Alert when in stock", "到货提醒")}: {t.want.map((c) => condName(c, lang)).join(tr(lang, " or ", " 或 "))}</span>
        </div>
        {t.status === "not_listed"
          ? <span style={pill(FLAT)}>{tr(lang, "Not listed on amazon.de", "amazon.de 未上架")}</span>
          : <div style={{ display: "grid", gap: 6 }}><ConditionLine c="new" t={t} lang={lang} /><ConditionLine c="like_new" t={t} lang={lang} /></div>}
      </div>
      {hits.length ? <VariantTable variants={hits} lang={lang} /> : null}
      {t.status === "not_listed" ? (
        <div style={muted}>{tr(lang, "Amazon has no page for it yet. It is searched for once a day and added when it appears.",
                                  "亚马逊还没有这款的商品页。每天自动搜一次，上架后会自动加进来。")}</div>
      ) : null}
      {rest.length ? (
        <div style={{ marginTop: hits.length ? 10 : 0 }}>
          <button type="button" style={ghostButton} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "▾" : "▸"} {tr(lang, `${rest.length} ${hits.length ? "other " : ""}configuration${rest.length === 1 ? "" : "s"} not in stock`,
                                      `${hits.length ? "另外 " : ""}${rest.length} 个配置没有现货`)}
          </button>
          {open ? <div style={{ marginTop: 8 }}><VariantTable variants={rest} lang={lang} /></div> : null}
        </div>
      ) : null}
    </section>
  );
};

const cheapest = (v: Variant) => Math.min(...[v.new, v.like_new].map((o) => (o?.in_stock ? o.price : Infinity)));

const EventRow: React.FC<{ e: StockEvent; name: string; lang: Lang }> = ({ e, name, lang }) => {
  const cond = condName(e.cond, lang);
  const what = e.kind === "in" ? tr(lang, `${cond}: in stock at ${euro(e.price)}`, `${cond}：到货 ${euro(e.price)}`)
    : e.kind === "out" ? tr(lang, `${cond}: sold out (was ${euro(e.old_price)})`, `${cond}：卖完（之前 ${euro(e.old_price)}）`)
    : `${cond}: ${euro(e.old_price)} → ${euro(e.price)}`;
  const color = e.kind === "in" ? UP : e.kind === "out" ? FLAT : (e.price ?? 0) < (e.old_price ?? 0) ? UP : DOWN;
  return (
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", padding: "6px 0", borderBottom: "1px solid #3e4752", fontSize: 13.5 }}>
      <span style={{ ...muted, minWidth: 92 }}>{ago(e.at, lang)}</span>
      <span style={{ color, minWidth: 210 }}>{what}</span>
      <a href={`https://www.amazon.de/dp/${e.asin}?aod=1`} target="_blank" rel="noreferrer" style={{ color: "#dfe3e7" }}>{name} · {e.label}</a>
    </div>
  );
};

const StockWatch: React.FC = () => {
  const [lang] = useLang();
  const [data, setData] = React.useState<StockWatchData | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let live = true;
    const get = () => fetchStockWatch()
      .then((d) => { if (live) { setData(d); setError(null); } })
      .catch((e: Error) => { if (live) setError(e.message); });
    void get();
    const id = window.setInterval(() => { if (!document.hidden) void get(); }, REFRESH_MS);
    return () => { live = false; window.clearInterval(id); };
  }, []);

  const names = Object.fromEntries((data?.targets ?? []).map((t) => [t.id, (lang === "zh" ? t.name_zh : t.name).split(" · ")[0]]));
  const stale = data?.next_at ? Date.now() / 1000 - data.next_at > LATE_AFTER_S : false;
  const refused = data?.last_run?.refused ?? false;
  const place = data?.location === "Irland" ? tr(lang, "Ireland", "爱尔兰") : data?.location;

  return (
    <div>
      <div style={{ ...panelHead, marginBottom: 14 }}>
        <div style={{ ...panelTitle, fontSize: 18 }}>🛒 {tr(lang, "Stock Watch", "供货监控")}</div>
        {data ? (
          <span style={muted}>
            amazon.de · {tr(lang, "delivery to", "配送到")} {place ?? "?"} · {tr(lang, "last check", "上次检查")} {ago(data.last_run?.at, lang)} · {tr(lang, "next", "下次")} {clock(data.next_at)} ({data.slow ? tr(lang, "hourly for now, not at night", "暂时每小时一次，夜里不查") : tr(lang, "every 20–60 min, not at night", "随机间隔 20–60 分钟，夜里不查")})
          </span>
        ) : null}
      </div>
      {error ? <div style={{ ...panel, color: DOWN }}>{tr(lang, "Failed to load", "加载失败")}: {error}</div> : null}
      {!data && !error ? <div style={muted}>⏳ {tr(lang, "Loading…", "加载中…")}</div> : null}
      {refused || stale ? (
        <div style={{ ...panel, borderColor: "#7a6136", color: AMBER, fontSize: 13.5 }}>
          {refused
            ? tr(lang, "Amazon refused the last check. It is tried again once an hour; what you see is the last known state.",
                       "亚马逊拦截了最近一次检查，改为每小时试一次。下面显示的是最后一次查到的状态。")
            : tr(lang, "The planned check has not run. What you see may be out of date.", "计划的检查没有按时跑，下面的信息可能已过时。")}
        </div>
      ) : null}
      {data?.targets.map((t) => <Card key={t.id} t={t} lang={lang} />)}
      {data ? (
        <section style={panel}>
          <div style={panelHead}><div style={panelTitle}>{tr(lang, "Recent changes", "最近变化")}</div></div>
          {data.events.length
            ? data.events.map((e) => <EventRow key={e.id} e={e} name={names[e.target] ?? e.target} lang={lang} />)
            : <div style={muted}>{tr(lang, "Nothing has changed since watching began.", "开始监控以来还没有变化。")}</div>}
        </section>
      ) : null}
      {data ? (
        <div style={{ ...muted, lineHeight: 1.6 }}>
          {tr(lang, "Like new is Amazon's “Gebraucht – Wie neu”, mostly its own returns (Amazon Retourenkauf). In stock means Amazon gives a delivery date; back-order means it takes orders without one. Prices are before delivery. An arrival in a condition marked 🔔 sends a Mac notification.",
                    "Like new 对应亚马逊的 “Gebraucht – Wie neu”，多数是亚马逊自营退货（Amazon Retourenkauf）。有送达日期就算有货；“要等货”是能下单但没有送达日期。价格不含运费。🔔 标出的成色到货时会弹 Mac 通知。")}
        </div>
      ) : null}
    </div>
  );
};

export default StockWatch;
