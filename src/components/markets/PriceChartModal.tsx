import React from "react";
import { tr, useLang } from "../../lang";
import { fetchChart } from "../../api/markets";
import type { Candle, ChartData, Holding, PortfolioState, WatchItem } from "../../api/markets";
import PriceChart from "./PriceChart";
import {
  SESSION_COLOR,
  SESSION_LABEL,
  color,
  ghostButton,
  iconButton,
  intervalMinutes,
  intervalName,
  muted,
  panel,
  panelHead,
  pct,
  pill,
  qty,
  shortName,
  signed,
  usd,
} from "./format";

// Each range with the finest bars CNBC keeps for it (2026-12-21): 1-minute bars go back ~30 days and
// hourly ones ~3 months, so 6M and longer stay daily.
const RANGES: { key: string; label: string; interval: string }[] = [
  { key: "1d", label: "1D", interval: "1min" },
  { key: "1w", label: "1W", interval: "5min" },
  { key: "1m", label: "1M", interval: "30min" },
  { key: "3m", label: "3M", interval: "1h" },
  { key: "6m", label: "6M", interval: "1d" },
  { key: "1y", label: "1Y", interval: "1d" },
  { key: "5y", label: "5Y", interval: "1d" },
];
const rangeSpec = (key: string) => RANGES.find((r) => r.key === key) ?? RANGES[0];

// Charts already fetched on this page, so reopening a stock or going back to a range draws at once while
// the server is asked again; the other ranges are fetched one by one behind the one shown.
const MEMO_MAX = 150;
const PREFETCH_FRESH_MS = 60_000;
const POLL_MS = 1500;
const POLL_MAX = 20;          // wait up to 30 s for a refresh under way
const LIVE_MS = 60_000;       // an open chart is fetched again this often while the page is in view
const LIVE_CHECK_MS = 15_000;
const chartMemo = new Map<string, { data: ChartData; at: number }>();
const memoKey = (symbol: string, range: string) => `${symbol}|${range}`;
const remember = (symbol: string, range: string, data: ChartData) => {
  const k = memoKey(symbol, range);
  chartMemo.delete(k);
  chartMemo.set(k, { data, at: Date.now() });
  if (chartMemo.size > MEMO_MAX) chartMemo.delete(chartMemo.keys().next().value as string);
};

// Candles narrower than MIN_CANDLE_PX cannot be read: in candle view intraday bars are merged into the
// first of these sizes that leaves room for each, never across a session. The line keeps every bar.
const MIN_CANDLE_PX = 2.5;
const CHART_SIDE_PX = 124;  // window margins, panel padding and the chart's own margins and price labels
const MERGE_MINUTES = [5, 15, 30, 60, 120, 240];
const mergeBars = (candles: Candle[], minutes: number): Candle[] => {
  const step = minutes * 60;
  const out: Candle[] = [];
  for (const c of candles) {
    const t = c.time as number;
    const b = t - (t % step);
    const prev = out[out.length - 1];
    if (prev && prev.session === c.session && prev.time === b) {
      prev.high = Math.max(prev.high, c.high);
      prev.low = Math.min(prev.low, c.low);
      prev.close = c.close;
      prev.volume = prev.volume == null || c.volume == null ? null : prev.volume + c.volume;
    } else {
      // a session that starts inside the bucket (09:30 in an hourly one) starts its own candle there
      out.push({ ...c, time: prev && prev.time === b ? t : b });
    }
  }
  return out;
};
const forCandles = (data: ChartData, maxCandles: number): { candles: Candle[]; interval: string } => {
  const base = intervalMinutes(data.interval);
  if (base == null) return { candles: data.candles, interval: data.interval };
  // On the 1D chart the count is of the whole day, so candles do not narrow as the day goes on.
  const fits = (m: number, merged: Candle[]) =>
    (data.axis ? (data.axis.end - data.axis.start) / 60 / m : merged.length) <= maxCandles;
  if (fits(base, data.candles)) return { candles: data.candles, interval: data.interval };
  let best = { candles: data.candles, interval: data.interval };
  for (const m of MERGE_MINUTES.filter((m) => m > base)) {
    best = { candles: mergeBars(data.candles, m), interval: m < 60 ? `${m}min` : `${m / 60}h` };
    if (fits(m, best.candles)) break;
  }
  return best;
};

const prefStore = {
  get: (k: string, d: string) => {
    try {
      return localStorage.getItem(k) || d;
    } catch {
      return d;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* ignore */
    }
  },
};

export const PriceChartModal: React.FC<{
  symbol: string;
  state: PortfolioState;
  onClose: () => void;
  onOpenEvents: (sym: string) => void;
  onOpenLots: (sym: string) => void;
}> = ({ symbol, state, onClose, onOpenEvents, onOpenLots }) => {
  const [lang] = useLang();
  const [range, setRange] = React.useState(() => prefStore.get("pfChartRange", "6m"));
  const [type, setType] = React.useState<"line" | "candle">(() =>
    prefStore.get("pfChartType", "line") === "candle" ? "candle" : "line"
  );
  const [data, setData] = React.useState<ChartData | null>(null);
  const [winWidth, setWinWidth] = React.useState(() => window.innerWidth);
  React.useEffect(() => {
    const onResize = () => setWinWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let live = true;
    let timer: number | undefined;
    let polls = 0;
    let prefetching = false;
    let lastLoad = 0;
    const spec = rangeSpec(range);
    const memo = chartMemo.get(memoKey(symbol, spec.key));
    setData(memo?.data ?? null);
    setError(null);
    const prefetch = async () => {
      if (prefetching) return;
      prefetching = true;
      for (const r of RANGES) {
        const m = chartMemo.get(memoKey(symbol, r.key));
        if (!live) return;
        if (r.key === spec.key || (m && Date.now() - m.at < PREFETCH_FRESH_MS)) continue;
        try {
          remember(symbol, r.key, await fetchChart(symbol, r.key, r.interval, true));
        } catch {
          /* fetched again when picked */
        }
      }
    };
    const load = (): Promise<void> => {
      lastLoad = Date.now();
      return fetchChart(symbol, spec.key, spec.interval)
        .then((d) => {
          if (!live) return;
          remember(symbol, spec.key, d);
          setData(d);
          window.clearTimeout(timer);
          // an expired chart came back while the server refreshes it: ask again shortly
          if (d.refreshing && polls < POLL_MAX) {
            polls += 1;
            timer = window.setTimeout(load, POLL_MS);
          } else {
            polls = 0;
          }
          void prefetch();
        })
        .catch((e) => {
          if (live && !chartMemo.has(memoKey(symbol, spec.key))) setError((e as Error).message);
        });
    };
    void load();
    // An open chart keeps up with the market (2026-12-22: one opened before the open stayed on pre-market);
    // nothing is fetched while the page is out of view, and coming back fetches within LIVE_CHECK_MS.
    const liveTimer = window.setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - lastLoad >= LIVE_MS) void load();
    }, LIVE_CHECK_MS);
    return () => {
      live = false;
      window.clearTimeout(timer);
      window.clearInterval(liveTimer);
    };
  }, [symbol, range]);
  const maxCandles = Math.max(120, Math.floor((winWidth - CHART_SIDE_PX) / MIN_CANDLE_PX));
  const shown = data
    ? type === "candle" ? forCandles(data, maxCandles) : { candles: data.candles, interval: data.interval }
    : null;
  const ivName = (iv: string) => tr(lang, intervalName(iv)[0], intervalName(iv)[1]);

  React.useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);

  const row: Holding | WatchItem | undefined =
    state.holdings.find((h) => h.symbol === symbol) || state.watchlist.find((w) => w.symbol === symbol);
  const q = row?.quote || {};
  const ref = q.ref_price ?? q.prev_close;
  const chg = q.price != null && ref ? q.price - ref : null;
  const held = row && "quantity" in row ? (row as Holding) : null;
  const seg = (on: boolean): React.CSSProperties => ({
    ...ghostButton,
    padding: "3px 10px",
    background: on ? "#2f746f" : "#23272c",
    color: on ? "#e4e5e7" : "#81dad3",
  });

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.5)",
        display: "grid",
        placeItems: "center",
        zIndex: 50,
      }}
    >
      {/* as wide as the browser, a little margin each side */}
      <div style={{ ...panel, width: "calc(100vw - 24px)", maxHeight: "calc(100vh - 24px)", overflowY: "auto",
                    boxSizing: "border-box", marginBottom: 0 }}>
        <div style={panelHead}>
          <div>
            <span style={{ fontSize: 20, fontWeight: 800 }}>{symbol}</span>{" "}
            <span style={muted}>{shortName(q.name)}</span>
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {held ? (
              <button
                style={{ ...ghostButton, padding: "3px 10px", fontSize: 12.5, borderRadius: 8 }}
                onClick={() => {
                  onClose();
                  onOpenLots(symbol);
                }}
              >
                {tr(lang, "📦 Lots / swings", "📦 批次/波段")}
              </button>
            ) : null}
            <button
              style={{ ...ghostButton, padding: "3px 10px", fontSize: 12.5, borderRadius: 8 }}
              onClick={() => {
                onClose();
                onOpenEvents(symbol);
              }}
            >
              {tr(lang, "🔭 Upcoming events", "🔭 未来事件")}
            </button>
            <button style={iconButton} onClick={onClose} title="Close (Esc)">
              ✕
            </button>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", marginBottom: 8 }}>
          <b style={{ fontSize: 18 }}>{usd(q.price)}</b>
          {chg != null ? (
            <span style={{ color: color(chg) }}>
              {signed(chg)} ({pct((chg / ref!) * 100)})
            </span>
          ) : null}
          {q.session ? <span style={pill(SESSION_COLOR[q.session])}>{SESSION_LABEL[q.session]}</span> : null}
          {q.regular_price && (q.session === "overnight" || q.session === "pre" || q.session === "post") ? (
            <span style={muted}>Close {usd(q.regular_price)}</span>
          ) : null}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
          {RANGES.map((r) => (
            <button
              key={r.key}
              style={seg(r.key === range)}
              title={tr(lang, `${intervalName(r.interval)[0]} bars`, `${intervalName(r.interval)[1]} K 线`)}
              onClick={() => {
                setRange(r.key);
                prefStore.set("pfChartRange", r.key);
              }}
            >
              {r.label}
            </button>
          ))}
          <span style={{ width: 12 }} />
          {(["line", "candle"] as const).map((k) => (
            <button
              key={k}
              style={seg(k === type)}
              onClick={() => {
                setType(k);
                prefStore.set("pfChartType", k);
              }}
            >
              {k === "line" ? "Line" : "Candles"}
            </button>
          ))}
          {shown ? (
            <span style={{ ...muted, fontSize: 12, alignSelf: "center", marginLeft: 6 }}>
              {shown.interval !== data!.interval
                ? tr(lang, `${ivName(shown.interval)} candles (line: ${ivName(data!.interval)})`,
                           `${ivName(shown.interval)}蜡烛（折线：${ivName(data!.interval)}）`)
                : tr(lang, `${ivName(shown.interval)} bars`, `${ivName(shown.interval)} K 线`)}
              {data?.refreshing ? tr(lang, " · updating…", " · 更新中…") : ""}
            </span>
          ) : null}
        </div>
        {error ? (
          <div style={{ color: "#d88383", padding: 30 }}>{error}</div>
        ) : !data || !shown ? (
          <div style={{ ...muted, padding: 40 }}>⏳ {tr(lang, "Loading chart…", "图表加载中…")}</div>
        ) : (
          <PriceChart
            candles={shown.candles}
            type={type}
            prevClose={range === "1d" ? data.prev_close : null}
            interval={shown.interval}
            axis={range === "1d" ? data.axis : null}
            sessionVolume={range === "1d" ? data.session_volume : null}
            postVolumeUnknown={!!data.post_volume_unknown}
          />
        )}
        {data?.stale && !data.refreshing ? (
          <div style={muted}>
            {tr(lang, "The data source did not answer; showing the last stored chart.", "数据源没有响应，显示的是上次保存的图表。")}
          </div>
        ) : null}
        {held ? (
          <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 8, fontSize: 13.5 }}>
            <span>
              Shares <b>{qty(held.quantity)}</b>
            </span>
            <span>
              Avg cost <b>{usd(held.avg_cost)}</b> <span style={muted}>FIFO {usd(held.fifo_avg_cost)}</span>
            </span>
            <span>
              Market value <b>{usd(held.market_value)}</b>
            </span>
            <span>
              Unrealised{" "}
              <b style={{ color: color(held.unrealized) }}>
                {signed(held.unrealized)} {pct(held.unrealized_pct)}
              </b>
            </span>
          </div>
        ) : (
          <div style={{ ...muted, marginTop: 8 }}>Watchlist, not held</div>
        )}
      </div>
    </div>
  );
};
