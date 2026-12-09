import React from "react";
import { tr, useLang } from "../../lang";
import { fetchChart } from "../../api/markets";
import type { ChartData, Holding, PortfolioState, WatchItem } from "../../api/markets";
import PriceChart from "./PriceChart";
import {
  SESSION_COLOR,
  SESSION_LABEL,
  color,
  ghostButton,
  iconButton,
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

const RANGES: [string, string][] = [
  ["1d", "1D (5 min)"],
  ["1m", "1M"],
  ["3m", "3M"],
  ["6m", "6M"],
  ["1y", "1Y"],
  ["5y", "5Y"],
];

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
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let live = true;
    setData(null);
    setError(null);
    fetchChart(symbol, range)
      .then((d) => live && setData(d))
      .catch((e) => live && setError((e as Error).message));
    return () => {
      live = false;
    };
  }, [symbol, range]);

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
      <div style={{ ...panel, width: "min(860px, 96vw)", marginBottom: 0 }}>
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
          {RANGES.map(([k, l]) => (
            <button
              key={k}
              style={seg(k === range)}
              onClick={() => {
                setRange(k);
                prefStore.set("pfChartRange", k);
              }}
            >
              {l}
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
        </div>
        {error ? (
          <div style={{ color: "#d88383", padding: 30 }}>{error}</div>
        ) : !data ? (
          <div style={{ ...muted, padding: 40 }}>⏳ Loading chart…</div>
        ) : (
          <PriceChart
            candles={data.candles}
            type={type}
            prevClose={range === "1d" ? data.prev_close : null}
            intraday={range === "1d"}
          />
        )}
        {data?.stale ? <div style={muted}>Nasdaq did not answer; showing the last stored chart.</div> : null}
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
