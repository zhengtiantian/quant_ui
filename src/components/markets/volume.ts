/** The held and watched stocks' volume figures (quant_ai /portfolio/volume, 2026-11-21): fetched once for the
 *  Holdings page and shared by the Volume column of both tables. The server works out the month and year once
 *  per completed US session; while it does ("refreshing") the page asks again shortly. Today's volume by
 *  session (2026-12-04) changes every minute from the overnight open (21:00 ET the evening before, 2026-12-06)
 *  to 20:00 ET, so the page asks every minute then. */
import React from "react";
import { fetchVolume } from "../../api/markets";
import type { SessionVolume, VolumeState } from "../../api/markets";

const RETRY_MS = 20_000;
const LIVE_MS = 60_000;
const POLL_MS = 30 * 60_000;

const live = (r: VolumeState) => {
  const t = r.today;
  return !!t && (t.session !== "closed" || (t.day === t.trading_day && !t.final));
};

export function useVolume(): VolumeState | null {
  const [st, setSt] = React.useState<VolumeState | null>(null);
  React.useEffect(() => {
    let timer = 0;
    let alive = true;
    const load = () => {
      fetchVolume()
        .then((r) => {
          if (!alive) return;
          setSt(r);
          timer = window.setTimeout(load, r.refreshing ? RETRY_MS : live(r) ? LIVE_MS : POLL_MS);
        })
        .catch(() => { if (alive) timer = window.setTimeout(load, POLL_MS); });
    };
    load();
    return () => { alive = false; window.clearTimeout(timer); };
  }, []);
  return st;
}

/** The day's volume for the Volume column: today so far while a session is on (0 before the first trade),
 *  the latest day's total from the overnight session through after hours once 20:00 ET has passed; null when the
 *  figures are not for the trading day the clock is in (the daily bar stands in then). */
export interface DayVolume extends SessionVolume { day: string; live: boolean }

export function dayVolume(st: VolumeState | null, symbol: string): DayVolume | null {
  const t = st?.today;
  if (!t) return null;
  const on = t.session !== "closed";
  const r = t.day === t.trading_day ? t.symbols[symbol] : undefined;
  if (r) return { ...r, day: t.trading_day, live: on };
  return on ? { overnight: null, pre: null, regular: null, post: null, total: 0, day: t.trading_day, live: true } : null;
}
