/** The Volume column of the holdings and watchlist tables (2026-11-21): shares traded in a day, the last
 *  month (21 sessions) and the last year (252 sessions). "Day" (2026-12-04) starts at 0 when the trading day
 *  opens (since 2026-12-06 its overnight session, 21:00 ET the evening before; 04:00 pre-market until then) and
 *  adds up through pre-market, the regular session and after hours to 20:00 ET, then stays at that day's total
 *  until the next day opens; it is marked when it is 1.5x the month's average session or more. */
import React from "react";
import type { VolumeStats } from "../../api/markets";
import { tr, useLang } from "../../lang";
import { cell, right, sub, volumeText } from "./format";
import type { DayVolume } from "./volume";

const BUSY = 1.5;

const VolumeCell: React.FC<{ d?: DayVolume | null; v?: VolumeStats }> = ({ d, v }) => {
  const [lang] = useLang();
  const L = (en: string, zh: string) => tr(lang, en, zh);
  // The day from the session figures (overnight + pre-market + regular + after hours); the daily bar when there are none.
  const day = d ? d.total : v?.last_volume ?? null;
  const ratio = day != null && v?.month.avg ? day / v.month.avg : null;
  const busy = ratio != null && ratio >= BUSY;
  const part = (x: number | null) => (x == null ? "—" : volumeText(x));
  const night = d?.overnight ?? null;
  const parts = d ? L(`Overnight ${part(night)} · Pre-market ${part(d.pre)} · Regular ${part(d.regular)} · After hours ${part(d.post)}`,
                      `夜盘 ${part(night)} · 盘前 ${part(d.pre)} · 盘中 ${part(d.regular)} · 盘后 ${part(d.post)}`) : "";
  const title = v || d
    ? [
        d ? (d.live ? L(`Day: ${d.day} so far ${volumeText(d.total)} (from 21:00 ET the evening before)`, `日：${d.day} 截至目前 ${volumeText(d.total)}（前一晚美东 21:00 夜盘起）`)
                    : L(`Day: ${d.day}, 21:00 ET the evening before to 20:00 ET ${volumeText(d.total)}`, `日：${d.day} 前一晚美东 21:00 至 20:00 共 ${volumeText(d.total)}`))
          : v ? L(`Day: ${v.last_date}`, `日：${v.last_date}`) : "",
        parts,
        ratio != null ? L(`${ratio.toFixed(2)}x the month's average session`, `是近一个月日均的 ${ratio.toFixed(2)} 倍`) : "",
        v ? L(`Month: ${v.month.sessions} sessions from ${v.month.from}, ${volumeText(v.month.avg)} a day`,
              `月：${v.month.from} 起 ${v.month.sessions} 个交易日，日均 ${volumeText(v.month.avg)}`) : "",
        v ? L(`Year: ${v.year.sessions} sessions from ${v.year.from}, ${volumeText(v.year.avg)} a day`,
              `年：${v.year.from} 起 ${v.year.sessions} 个交易日，日均 ${volumeText(v.year.avg)}`) : "",
        v?.stale ? L("The latest fetch failed: last good figures", "最近一次没取到，沿用上次数据") : "",
      ].filter(Boolean).join("\n")
    : L("Volume figures not in yet", "成交量数据还没算好");
  // Three lines: the day (with its multiple of the month's average when busy), the month, the year.
  // A young listing's shorter windows are marked "*" and spelled out on hover.
  const short = v && (v.month.sessions < 21 || v.year.sessions < 252) ? "*" : "";
  return (
    <td style={{ ...cell, ...right, whiteSpace: "nowrap" }} title={title}>
      <b style={busy ? { color: "#e3b177" } : undefined}>{L("D", "日")} {volumeText(day)}</b>
      {busy ? <span style={{ color: "#e3b177", fontSize: 11.5, marginLeft: 4 }}>{ratio!.toFixed(1)}×</span> : null}
      <span style={sub}>{L("M", "月")} {volumeText(v?.month.total)}</span>
      <span style={sub}>{L("Y", "年")} {volumeText(v?.year.total)}{short}</span>
    </td>
  );
};

export default VolumeCell;
