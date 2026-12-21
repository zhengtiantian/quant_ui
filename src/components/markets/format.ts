/** Number formatting and shared styles for the portfolio, global markets and briefs pages. */
import type React from "react";

export const UP = "#84d6a3";
export const DOWN = "#d88383";
export const FLAT = "#99a0a8";

export const usd = (v: number | null | undefined, dp = 2): string =>
  v == null || Number.isNaN(v)
    ? "—"
    : `${v < 0 ? "-$" : "$"}${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
export const signed = (v: number | null | undefined, dp = 2): string =>
  v == null || Number.isNaN(v) ? "—" : `${v > 0 ? "+" : ""}${usd(v, dp)}`;
export const pct = (v: number | null | undefined): string =>
  v == null || Number.isNaN(v) ? "" : `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
export const qty = (v: number): string => v.toLocaleString("en-US", { maximumFractionDigits: 6 });
export const num = (v: number | null | undefined, dp = 2): string =>
  v == null ? "—" : v.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
/** Shares traded, compact: 132.7M, 1.25B. */
export const volumeText = (v?: number | null): string => {
  if (v == null || !Number.isFinite(v)) return "—";
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return String(Math.round(v));
};
export const color = (v: number | null | undefined): string =>
  v == null || Math.abs(v) < 1e-9 ? FLAT : v > 0 ? UP : DOWN;
export const shortName = (name?: string): string =>
  (name || "").replace(/ (Common Stock|Class [A-C] .*|Ordinary Shares.*)$/i, "");

export const SESSION_LABEL: Record<string, string> = {
  overnight: "Overnight", pre: "Pre-market", regular: "Open", post: "After hours", closed: "Closed",
};
export const SESSION_COLOR: Record<string, string> = {
  overnight: "#7fa6d9", pre: "#e3b177", regular: "#84d6a3", post: "#a17edd", closed: "#99a0a8",
};
/** The four trading sessions in a chart, in English and Chinese. */
export const SESSION_NAME: Record<string, [string, string]> = {
  overnight: ["Overnight", "夜盘"], pre: ["Pre-market", "盘前"], regular: ["Regular", "盘中"], post: ["After hours", "盘后"],
};

/** Minutes in a chart bar size such as 1min, 30min or 2h; null for daily bars. */
export const intervalMinutes = (iv: string): number | null => {
  const m = /^(\d+)(min|h)$/.exec(iv);
  return m ? Number(m[1]) * (m[2] === "h" ? 60 : 1) : null;
};

/** A bar size for people, in English and Chinese. */
export const intervalName = (iv: string): [string, string] => {
  const m = intervalMinutes(iv);
  if (m == null) return ["daily", "日线"];
  return m < 60 ? [`${m}-min`, `${m} 分钟`] : [m === 60 ? "hourly" : `${m / 60}-hour`, `${m / 60} 小时`];
};

export const panel: React.CSSProperties = {
  background: "rgba(35,39,44,0.88)", border: "1px solid #434b56", borderRadius: 14,
  padding: "14px 16px", marginBottom: 16, boxShadow: "0 1px 2px rgba(15,23,42,0.04)",
};
export const panelHead: React.CSSProperties = {
  display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 10,
};
export const panelTitle: React.CSSProperties = { fontWeight: 700, fontSize: 16 };
export const muted: React.CSSProperties = { color: "#99a0a8", fontSize: 12.5 };
export const cell: React.CSSProperties = {
  padding: "7px 10px", borderBottom: "1px solid #3e4752", fontVariantNumeric: "tabular-nums", verticalAlign: "top",
};
export const th: React.CSSProperties = {
  ...cell, fontSize: 11.5, color: "#99a0a8", textTransform: "uppercase", letterSpacing: "0.04em",
  borderBottom: "1px solid #434b56", textAlign: "left", fontWeight: 600, whiteSpace: "nowrap",
};
export const right: React.CSSProperties = { textAlign: "right" };
export const sub: React.CSSProperties = { display: "block", fontSize: 11.5, color: "#99a0a8" };
export const ghostButton: React.CSSProperties = {
  background: "#23272c", color: "#81dad3", border: "1px solid #52736e", padding: "0.4em 0.9em", fontSize: 13,
};
export const iconButton: React.CSSProperties = {
  background: "transparent", color: "#aeb4ba", border: "1px solid #434b56", padding: "2px 8px", fontSize: 12,
  marginLeft: 4, borderRadius: 8,
};

export const pill = (c: string): React.CSSProperties => ({
  display: "inline-block", fontSize: 11.5, fontWeight: 600, color: c, border: `1px solid ${c}55`,
  background: `${c}12`, borderRadius: 999, padding: "1px 8px", whiteSpace: "nowrap",
});
