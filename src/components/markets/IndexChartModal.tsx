/** The chart of one row of the indices module (2026-12-29, asked for the euro rates): a plain SVG line of
 *  closes over 1D, 1W, 1M, 3M, 6M, 1Y, 5Y or Max. Currencies trade round the clock, so unlike the stock chart
 *  there are no sessions and no volume. Intraday times are shown in the browser's time zone. */
import React from "react";
import { fetchIndexChart } from "../../api/markets";
import type { IndexChart, IndexChartRange } from "../../api/markets";
import { tr, useLang } from "../../lang";
import { DOWN, UP, iconButton, muted, num, panel, panelHead, panelTitle } from "./format";

const RANGES: [IndexChartRange, string, string][] = [
  ["1d", "1D", "1天"], ["1w", "1W", "1周"], ["1m", "1M", "1月"], ["3m", "3M", "3月"],
  ["6m", "6M", "半年"], ["1y", "1Y", "1年"], ["5y", "5Y", "5年"], ["max", "Max", "全部"],
];
const W = 760, H = 300, PAD = { l: 8, r: 64, t: 10, b: 24 };

const two = (n: number) => String(n).padStart(2, "0");
const localDay = (t: number) => { const d = new Date(t * 1000); return `${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const localTime = (t: number) => { const d = new Date(t * 1000); return `${two(d.getHours())}:${two(d.getMinutes())}`; };

const IndexChartModal: React.FC<{ symbol: string; title?: string; onClose: () => void }> = ({ symbol, title, onClose }) => {
  const [lang] = useLang();
  const L = (en: string, zh: string) => tr(lang, en, zh);
  const [range, setRange] = React.useState<IndexChartRange>("1m");
  const [data, setData] = React.useState<IndexChart | null>(null);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [hover, setHover] = React.useState<number | null>(null);

  React.useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    fetchIndexChart(symbol, range)
      .then((d) => { if (live) { setData(d); setHover(null); } })
      .catch((e: Error) => { if (live) setError(e.message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [symbol, range]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pts = data && data.range === range ? data.points : [];
  const dp = data?.decimals ?? 2;
  const n = pts.length;
  let chart: React.ReactNode = null;
  if (n) {
    const vals = pts.map((p) => p.c);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1e-12) { hi += 1e-4; lo -= 1e-4; }
    const pad = (hi - lo) * 0.06;
    lo -= pad; hi += pad;
    const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
    const x = (i: number) => PAD.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
    const y = (v: number) => PAD.t + ((hi - v) / (hi - lo)) * ih;
    const up = vals[n - 1] >= vals[0];
    const col = up ? UP : DOWN;
    const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * (i + 0.5)) / 5);
    const label = (i: number) => {
      const t = pts[i].t;
      if (typeof t === "number") return range === "1d" ? localTime(t) : localDay(t);
      return range === "5y" || range === "max" ? t.slice(0, 7) : t.slice(5);
    };
    const nLabels = Math.min(7, n);
    const idx = [...new Set(Array.from({ length: nLabels }, (_, k) => Math.round(((n - 1) * k) / Math.max(1, nLabels - 1))))];
    const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * W;
      const i = Math.round(((px - PAD.l) / iw) * (n - 1));
      setHover(i >= 0 && i < n ? i : null);
    };
    const h = hover != null ? pts[hover] : null;
    const when = (t: number | string) => (typeof t === "number" ? `${localDay(t)} ${localTime(t)}` : t);
    chart = (
      <div style={{ position: "relative" }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" onMouseMove={onMove} onMouseLeave={() => setHover(null)} style={{ display: "block" }}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#6c747f" strokeWidth={0.6} />
              <text x={W - PAD.r + 6} y={y(v) + 4} fontSize={11} fill="#99a0a8">{num(v, dp)}</text>
            </g>
          ))}
          <line x1={PAD.l} x2={W - PAD.r} y1={y(vals[0])} y2={y(vals[0])} stroke="#7a838e" strokeDasharray="4 4" strokeWidth={0.8} />
          {idx.map((i, k) => (
            <text key={i} x={x(i)} y={H - 6} fontSize={11} fill="#99a0a8"
                  textAnchor={k === 0 ? "start" : k === idx.length - 1 ? "end" : "middle"}>{label(i)}</text>
          ))}
          <polyline fill="none" stroke={col} strokeWidth={1.4} strokeLinejoin="round"
                    points={pts.map((p, i) => `${x(i)},${y(p.c)}`).join(" ")} />
          <circle cx={x(n - 1)} cy={y(vals[n - 1])} r={2.6} fill={col} />
          {h ? <line x1={x(hover!)} x2={x(hover!)} y1={PAD.t} y2={H - PAD.b} stroke="#bbc0c5" strokeWidth={0.5} /> : null}
          {h ? <circle cx={x(hover!)} cy={y(h.c)} r={3} fill="#e4e5e7" /> : null}
        </svg>
        {h ? (
          <div style={{ position: "absolute", top: 4, left: 8, fontSize: 12, background: "rgba(35,39,44,0.9)", padding: "2px 8px",
                        borderRadius: 6, border: "1px solid #434b56", fontVariantNumeric: "tabular-nums" }}>
            {when(h.t)} · {num(h.c, dp)}
            {vals[0] ? <span style={{ color: h.c >= vals[0] ? UP : DOWN }}>{` · ${h.c >= vals[0] ? "+" : ""}${((h.c / vals[0] - 1) * 100).toFixed(2)}%`}</span> : null}
          </div>
        ) : null}
      </div>
    );
  }

  const chg = data && data.range === range ? data : null;
  return (
    <div onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
         style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "grid", placeItems: "center", zIndex: 50 }}>
      <div style={{ ...panel, width: "min(860px, 96vw)", marginBottom: 0 }}>
        <div style={panelHead}>
          <div style={panelTitle}>
            {title || data?.name || symbol} <span style={{ ...muted, fontWeight: 400 }}>{symbol}</span>
            {chg?.last != null ? (
              <span style={{ marginLeft: 10, fontSize: 14 }}>
                {num(chg.last, dp)}
                {chg.change_pct != null ? (
                  <span style={{ color: (chg.change ?? 0) >= 0 ? UP : DOWN, marginLeft: 8 }}>
                    {(chg.change ?? 0) >= 0 ? "+" : ""}{num(chg.change, dp)} ({chg.change_pct > 0 ? "+" : ""}{chg.change_pct.toFixed(2)}%)
                  </span>
                ) : null}
              </span>
            ) : null}
          </div>
          <button type="button" style={iconButton} onClick={onClose}>✕</button>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
          {RANGES.map(([r, en, zh]) => (
            <button key={r} type="button" onClick={() => setRange(r)}
                    style={{ ...iconButton, marginLeft: 0, padding: "3px 12px",
                             ...(r === range ? { color: "#81dad3", borderColor: "#52736e", background: "#23272c" } : {}) }}>
              {L(en, zh)}
            </button>
          ))}
          {loading ? <span style={{ ...muted, alignSelf: "center" }}>{L("Loading…", "加载中…")}</span> : null}
        </div>
        {error ? <div style={{ ...muted, color: DOWN, padding: 20 }}>{error}</div>
          : n ? chart : <div style={{ ...muted, padding: 40 }}>{loading ? "" : L("No data", "暂无数据")}</div>}
        <div style={{ ...muted, marginTop: 4 }}>
          {L("CNBC · change over the range shown · dashed line: the range's first price", "CNBC · 涨跌按所选时间段计算 · 虚线：时间段起点价格")}
          {data?.intraday ? L(" · times in your time zone", " · 时间为本地时间") : ""}
          {range === "5y" ? L(" · weekly", " · 周线") : range === "max" ? L(" · monthly", " · 月线") : ""}
        </div>
      </div>
    </div>
  );
};

export default IndexChartModal;
