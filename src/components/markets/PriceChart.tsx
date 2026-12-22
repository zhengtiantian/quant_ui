/**
 * A dependency-free SVG price chart: a thin line by default, candles on request, with the volume of each
 * bar underneath (2026-11-26) on the same time axis. Intraday charts mark the four sessions (overnight,
 * pre-market, regular, after hours) with tinted bands, a coloured strip under the prices and a legend
 * (2026-12-21). The 1D chart is drawn on a fixed axis covering the whole trading day, from the overnight
 * open at 21:00 ET the evening before to the end of after-hours, so it fills in from the left as the day
 * trades; longer charts place their bars side by side.
 */
import React from "react";
import type { Candle, ChartAxis } from "../../api/markets";
import { tr, useLang } from "../../lang";
import { DOWN, SESSION_COLOR, SESSION_NAME, UP, intervalMinutes, num, volumeText } from "./format";

// The chart takes its box's width (the window follows the browser's width since 2026-12-21) at a fixed
// height, so a wide window gives a wider chart, not a taller one.
const DEFAULT_W = 760;
const MIN_W = 420;
const TICK_PX = 120;        // about one time label per this many pixels
const PAD = { l: 8, r: 58, t: 10, b: 24 };
const PRICE_H = 266;
const GAP = 12;
const VOL_H = 72;
const VOL_TOP = PAD.t + PRICE_H + GAP;
const H = VOL_TOP + VOL_H + PAD.b;
const CLIP = 3;
const VOL_CAP = 4;          // the volume scale stops at this many times the 90th percentile bar
const BAND_MAX_DAYS = 25;   // longer intraday charts (3M hourly) are too dense to tint by session
const SESSIONS = ["overnight", "pre", "regular", "post"];

// Intraday times are US-Eastern wall-clock encoded as UTC (see markets/portfolio.py).
const two = (n: number) => String(n).padStart(2, "0");
const hhmm = (t: number) => {
  const d = new Date(t * 1000);
  return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
};
const mmdd = (t: number) => {
  const d = new Date(t * 1000);
  return `${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}`;
};
/** The trading day of an intraday bar: from 21:00 ET it belongs to the next day's overnight session. */
const tradingDay = (t: number) => mmdd(new Date(t * 1000).getUTCHours() >= 21 ? t + 4 * 3600 : t);

type Band = { session: string; x0: number; x1: number };
type Tick = { x: number; text: string; anchor: "start" | "middle" | "end" };

const PriceChart: React.FC<{
  candles: Candle[];
  type: "line" | "candle";
  prevClose?: number | null;
  /** Bar size: 1min, 5min, 30min, 1h, ... or 1d. */
  interval: string;
  /** The 1D chart's whole-day axis; without it bars sit side by side. */
  axis?: ChartAxis | null;
  /** 1D: each session's volume where known, shown in its band. */
  sessionVolume?: Partial<Record<string, number>> | null;
  /** Some after-hours bars have no volume (see ChartData.post_volume_unknown). */
  postVolumeUnknown?: boolean;
}> = ({ candles, type, prevClose, interval, axis, sessionVolume, postVolumeUnknown }) => {
  const [lang] = useLang();
  const [hover, setHover] = React.useState<number | null>(null);
  const [box, setBox] = React.useState<HTMLDivElement | null>(null);
  const [W, setW] = React.useState(DEFAULT_W);
  React.useLayoutEffect(() => {
    if (!box) return;
    const fit = () => setW(Math.max(MIN_W, Math.round(box.clientWidth)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, [box]);
  if (!candles.length) return <div ref={setBox} style={{ padding: 40, color: "#99a0a8" }}>No data</div>;
  const name = (s: string) => (SESSION_NAME[s] ? tr(lang, SESSION_NAME[s][0], SESSION_NAME[s][1]) : s);
  const barMin = intervalMinutes(interval);
  const intraday = barMin != null;
  const timed = intraday && !!axis;
  const barSec = (barMin ?? 1440) * 60;
  const n = candles.length;

  const lows = candles.map((c) => (type === "line" ? c.close : c.low));
  const highs = candles.map((c) => (type === "line" ? c.close : c.high));
  if (prevClose) { lows.push(prevClose); highs.push(prevClose); }
  let lo = Math.min(...lows), hi = Math.max(...highs);
  if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
  const padY = (hi - lo) * 0.06;
  lo -= padY; hi += padY;
  const iw = W - PAD.l - PAD.r, ih = PRICE_H;
  const span = timed ? axis!.end - axis!.start : 1;
  const tx = (t: number) => PAD.l + ((t - axis!.start) / span) * iw;
  const step = timed ? (barSec / span) * iw : iw / n;
  const x = (i: number) => (timed ? tx(candles[i].time as number) + step / 2 : PAD.l + step * (i + 0.5));
  const y = (v: number) => PAD.t + (hi - v) / (hi - lo) * ih;
  const first = candles[0].close, last = candles[n - 1].close;
  const lineColor = last >= (prevClose ?? first) ? UP : DOWN;
  const ticks = Array.from({ length: 5 }, (_, i) => lo + (hi - lo) * (i + 0.5) / 5);
  const bw = Math.max(1, step * 0.65);

  // The first bar of each trading day, on intraday charts with bars side by side.
  const starts = intraday && !timed
    ? candles.flatMap((c, i) =>
        i === 0 || tradingDay(c.time as number) !== tradingDay(candles[i - 1].time as number) ? [i] : [])
    : [];
  // Session bands: on the 1D chart the whole day's four sessions, traded yet or not; on longer intraday
  // charts each run of bars from one session, up to BAND_MAX_DAYS days.
  const banded = timed || (intraday && starts.length <= BAND_MAX_DAYS);
  const bands: Band[] = [];
  if (timed) {
    for (const s of axis!.sessions) bands.push({ session: s.session, x0: tx(s.start), x1: tx(s.end) });
  } else if (banded) {
    candles.forEach((c, i) => {
      const s = c.session || "regular";
      const prev = bands[bands.length - 1];
      if (prev && prev.session === s) prev.x1 = PAD.l + step * (i + 1);
      else bands.push({ session: s, x0: PAD.l + step * i, x1: PAD.l + step * (i + 1) });
    });
  }

  // Time labels: the 1D chart's session boundaries; the first bar of each trading day (one label per
  // TICK_PX or so, with a faint line between days up to ten); as many evenly spaced dates on daily charts.
  const maxLabels = Math.max(6, Math.floor(W / TICK_PX));
  let xTicks: Tick[] = [];
  let dayLines: number[] = [];
  if (timed) {
    const pts = [axis!.sessions[0].start, ...axis!.sessions.map((s) => s.end)];
    xTicks = pts.map((t, k) => ({ x: tx(t), text: hhmm(t), anchor: k === 0 ? "start" : k === pts.length - 1 ? "end" : "middle" }));
  } else if (intraday) {
    const every = Math.ceil(starts.length / maxLabels);
    xTicks = starts.filter((_, k) => k % every === 0 && PAD.l + step * starts[k] < W - PAD.r - 36)
      .map((i) => ({ x: PAD.l + step * i, text: tradingDay(candles[i].time as number), anchor: "start" }));
    if (starts.length <= 10) dayLines = starts.slice(1).map((i) => PAD.l + step * i);
  } else {
    const long = n > 300;
    const idx = [...new Set(Array.from({ length: maxLabels }, (_, k) => Math.round((n - 1) * k / (maxLabels - 1))))];
    xTicks = idx.map((i, k) => {
      const t = String(candles[i].time);
      return { x: x(i), text: long ? t.slice(0, 7) : t.slice(5), anchor: k === 0 ? "start" : k === idx.length - 1 ? "end" : "middle" };
    });
  }

  // Volume: bars against what most bars reach. One bar more than CLIP times the next (the 16:00 closing
  // auction) would flatten all the others: the scale then follows the second largest, and it stops at
  // VOL_CAP times the 90th percentile. A taller bar is cut at the top, marked, with its full figure in the
  // tooltip. Extended-hours volume comes from the quote's per-minute readings since 2026-12-21 (CNBC's own
  // after-hours bars carry junk prints); an after-hours bar they do not cover has none and is not drawn.
  // A bar takes its candle's colour; on the line chart, where no candles are drawn, it is coloured by the
  // close against the bar before.
  const sorted = candles.map((c) => c.volume || 0).filter((v) => v > 0).sort((a, b) => a - b);
  const top1 = sorted[sorted.length - 1] ?? 0, top2 = sorted[sorted.length - 2] ?? 0;
  const p90 = sorted.length ? sorted[Math.floor(0.9 * (sorted.length - 1))] : 0;
  const maxVol = Math.min(top2 > 0 && top1 > CLIP * top2 ? top2 * 1.1 : top1, p90 > 0 ? VOL_CAP * p90 : Infinity);
  const vy = (v: number) => VOL_TOP + VOL_H - (maxVol > 0 ? Math.min(v, maxVol) / maxVol * VOL_H : 0);
  const barUp = (i: number) => {
    const c = candles[i];
    return type === "candle" || i === 0 ? c.close >= c.open : c.close >= candles[i - 1].close;
  };

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width * W;
    if (!timed) {
      const i = Math.floor((px - PAD.l) / step);
      setHover(i >= 0 && i < n ? i : null);
      return;
    }
    // The last bar that began at or before the pointer, until one bar past the latest.
    const t = axis!.start + (px - PAD.l) / iw * span;
    let a = 0, b = n - 1, k = -1;
    while (a <= b) {
      const m = (a + b) >> 1;
      if ((candles[m].time as number) <= t) { k = m; a = m + 1; } else b = m - 1;
    }
    setHover(k >= 0 && t <= (candles[n - 1].time as number) + barSec ? k : null);
  };
  const h = hover != null ? candles[hover] : null;
  const when = (c: Candle) =>
    typeof c.time === "string" ? c.time : timed ? hhmm(c.time) : `${mmdd(c.time)} ${hhmm(c.time)}`;

  return (
    <div ref={setBox} style={{ position: "relative" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" onMouseMove={onMove} onMouseLeave={() => setHover(null)}
           style={{ display: "block", fontFamily: "inherit" }}>
        {bands.map((b) => {
          const col = SESSION_COLOR[b.session] ?? "#7a838e";
          const op = b.session === "regular" ? 0.035 : 0.08;
          return (
            <g key={`${b.session}${b.x0}`}>
              <rect x={b.x0} y={PAD.t} width={b.x1 - b.x0} height={ih} fill={col} opacity={op} />
              <rect x={b.x0} y={VOL_TOP} width={b.x1 - b.x0} height={VOL_H} fill={col} opacity={op} />
              <rect x={b.x0} y={PAD.t + ih + 3} width={b.x1 - b.x0} height={4} fill={col} opacity={0.85} />
              {timed && b.x1 - b.x0 > 40 ? (
                <text x={(b.x0 + b.x1) / 2} y={PAD.t + 13} fontSize={11} fill={col} textAnchor="middle" opacity={0.95}>
                  {name(b.session)}
                  {sessionVolume?.[b.session] != null && b.x1 - b.x0 > 110
                    ? ` · ${volumeText(sessionVolume[b.session])}` : ""}
                </text>
              ) : null}
            </g>
          );
        })}
        {dayLines.map((dx) => (
          <line key={`d${dx}`} x1={dx} x2={dx} y1={PAD.t} y2={VOL_TOP + VOL_H} stroke="#6c747f" strokeWidth={0.5} strokeDasharray="2 3" />
        ))}
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#6c747f" strokeWidth={0.6} />
            <text x={W - PAD.r + 6} y={y(v) + 4} fontSize={11} fill="#99a0a8">{num(v)}</text>
          </g>
        ))}
        {prevClose ? (
          <line x1={PAD.l} x2={W - PAD.r} y1={y(prevClose)} y2={y(prevClose)} stroke="#7a838e" strokeDasharray="4 4" strokeWidth={0.8} />
        ) : null}
        {xTicks.map((t) => (
          <text key={`${t.x}${t.text}`} x={t.x} y={H - 6} fontSize={11} fill="#99a0a8" textAnchor={t.anchor}>{t.text}</text>
        ))}
        {type === "line" ? (
          <polyline fill="none" stroke={lineColor} strokeWidth={1.3} strokeLinejoin="round"
                    points={candles.map((c, i) => `${x(i)},${y(c.close)}`).join(" ")} />
        ) : (
          candles.map((c, i) => {
            const up = c.close >= c.open, col = up ? UP : DOWN;
            return (
              <g key={i}>
                <line x1={x(i)} x2={x(i)} y1={y(c.high)} y2={y(c.low)} stroke={col} strokeWidth={0.8} />
                <rect x={x(i) - bw / 2} width={bw} y={y(Math.max(c.open, c.close))}
                      height={Math.max(0.8, Math.abs(y(c.open) - y(c.close)))} fill={up ? "#23272c" : col} stroke={col} strokeWidth={0.8} />
              </g>
            );
          })
        )}
        {timed && type === "line" ? <circle cx={x(n - 1)} cy={y(last)} r={2.6} fill={lineColor} /> : null}

        {/* volume pane */}
        <line x1={PAD.l} x2={W - PAD.r} y1={VOL_TOP + VOL_H} y2={VOL_TOP + VOL_H} stroke="#6c747f" strokeWidth={0.6} />
        <line x1={PAD.l} x2={W - PAD.r} y1={VOL_TOP} y2={VOL_TOP} stroke="#4b545f" strokeWidth={0.5} strokeDasharray="2 3" />
        <text x={W - PAD.r + 6} y={VOL_TOP + 8} fontSize={11} fill="#99a0a8">{volumeText(maxVol)}</text>
        <text x={W - PAD.r + 6} y={VOL_TOP + VOL_H} fontSize={11} fill="#99a0a8">{tr(lang, "Vol", "成交量")}</text>
        {candles.map((c, i) => (c.volume != null && c.volume > 0 ? (
          <g key={`v${i}`}>
            <rect x={x(i) - bw / 2} width={bw} y={vy(c.volume)} height={Math.max(0.5, VOL_TOP + VOL_H - vy(c.volume))}
                  fill={barUp(i) ? UP : DOWN} opacity={c.partial ? 0.3 : hover === i ? 0.95 : 0.6} />
            {c.volume > maxVol ? <rect x={x(i) - bw / 2 - 1} width={bw + 2} y={VOL_TOP - 3} height={2} fill="#e4e5e7" /> : null}
          </g>
        ) : null))}

        {h ? <line x1={x(hover!)} x2={x(hover!)} y1={PAD.t} y2={VOL_TOP + VOL_H} stroke="#bbc0c5" strokeWidth={0.5} /> : null}
      </svg>
      {h ? (
        <div style={{ position: "absolute", top: timed ? 22 : 4, left: 8, fontSize: 12, background: "rgba(35,39,44,0.9)", padding: "2px 8px",
                      borderRadius: 6, border: "1px solid #434b56", fontVariantNumeric: "tabular-nums" }}>
          {when(h)}
          {intraday && h.session ? (
            <span style={{ color: SESSION_COLOR[h.session] }}>{` · ${name(h.session)}`}</span>
          ) : null}
          {type === "line" ? ` · ${num(h.close)}` : ` · O ${num(h.open)} H ${num(h.high)} L ${num(h.low)} C ${num(h.close)}`}
          {` · ${tr(lang, "Vol", "量")} ${h.volume == null ? tr(lang, "not recorded", "无记录") : volumeText(h.volume)}`}
          {h.partial ? tr(lang, " · today so far", " · 今日至今") : ""}
        </div>
      ) : null}
      {banded || postVolumeUnknown ? (
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center", fontSize: 12, color: "#99a0a8", marginTop: 2 }}>
          {(banded ? SESSIONS : []).map((s) => (
            <span key={s} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: SESSION_COLOR[s], opacity: 0.85 }} />
              {name(s)}
            </span>
          ))}
          {timed ? (
            <span>
              {tr(lang, `ET · ${axis!.day} · from ${hhmm(axis!.start)} the evening before to ${hhmm(axis!.end)}`,
                        `美东时间 · ${axis!.day} · 前一晚 ${hhmm(axis!.start)} 至当天 ${hhmm(axis!.end)}`)}
            </span>
          ) : null}
          {postVolumeUnknown ? (
            <span>
              {tr(lang, "After-hours volume only where the live quote was recorded (CNBC's minute figures are wrong)",
                        "盘后成交量只画有实时报价记录的时段（CNBC 的分钟数据不准）")}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

export default PriceChart;
