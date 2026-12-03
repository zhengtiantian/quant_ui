import React from "react";
import { useLang } from "../../lang";
import { fetchNewsJudgmentHistory, type Bilingual, type NewsJudgment, type NewsTrack } from "../../api/markets";
import { DOWN, UP, muted, pill } from "./format";

/**
 * N.6: the newest news-storyline judgment of a stock (quant_ai /portfolio/news-linkage), shown under its
 * Action pill. A hint only: the action above it is unchanged. All words come from the server in both
 * languages; the language is the dashboard's (lang.tsx: English unless switched).
 */
const head: React.CSSProperties = { color: "#81dad3", marginTop: 6, fontSize: 12 };

function isNewsTrack(v: Bilingual | NewsTrack | undefined): v is NewsTrack {
  return Boolean(v && typeof v === "object" && "text" in v);
}

const fmtHorizon = (label: string, h?: { calls: number; right: number; mean_called_excess: number | null }) => {
  if (!h || !h.calls) return null;
  const ex = h.mean_called_excess != null ? ` ${h.mean_called_excess >= 0 ? "+" : ""}${h.mean_called_excess.toFixed(1)}%` : "";
  return `${label} ${h.right}/${h.calls}${ex}`;
};

const NewsHint: React.FC<{
  j?: NewsJudgment;
  labels?: Record<string, Bilingual>;
  track?: Bilingual | NewsTrack;
}> = ({ j, labels, track }) => {
  const [open, setOpen] = React.useState(false);
  const [showHist, setShowHist] = React.useState(false);
  const [hideNeutral, setHideNeutral] = React.useState(true);
  const [hist, setHist] = React.useState<NewsJudgment[] | null>(null);
  const [histLoading, setHistLoading] = React.useState(false);
  const [l] = useLang();

  React.useEffect(() => {
    if (!open || !showHist || !j?.symbol) return;
    let cancelled = false;
    setHistLoading(true);
    fetchNewsJudgmentHistory({ symbol: j.symbol, limit: 8, include_neutral: !hideNeutral })
      .then((res) => { if (!cancelled) setHist(res.items || []); })
      .catch(() => { if (!cancelled) setHist([]); })
      .finally(() => { if (!cancelled) setHistLoading(false); });
    return () => { cancelled = true; };
  }, [open, showHist, hideNeutral, j?.symbol]);

  if (!j) return null;
  const t = (k: string, fallback: string) => labels?.[k]?.[l] ?? fallback;
  const c = j.direction < 0 ? DOWN : j.direction > 0 ? UP : "#99a0a8";
  const when = new Date(j.at).toLocaleString("en-GB", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const chain = l === "zh" && j.chain_zh?.length ? j.chain_zh : j.chain;
  const watch = l === "zh" && j.watch_zh?.length ? j.watch_zh : j.watch;
  const trackText = isNewsTrack(track) ? track.text : track;
  const trackObj = isNewsTrack(track) ? track : undefined;
  const spilloverText = [
    fmtHorizon("1d", trackObj?.spillover?.h1),
    fmtHorizon("5d", trackObj?.spillover?.h5),
  ].filter(Boolean).join(" · ");
  const confMed = trackObj?.by_confidence?.medium?.h1;
  const confHigh = trackObj?.by_confidence?.high?.h1;
  const hiMedCalls = (confMed?.calls ?? 0) + (confHigh?.calls ?? 0);
  const hiMedRight = (confMed?.right ?? 0) + (confHigh?.right ?? 0);

  return (
    <div style={{ marginTop: 4 }} onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={() => setOpen(!open)} title={j.summary[l]}
              style={{ ...pill(c), cursor: "pointer", background: "transparent", fontWeight: j.direction ? 600 : 400 }}>
        {j.label[l]} {open ? "▴" : "▾"}</button>
      {open ? (
        <div style={{ ...muted, marginTop: 4, maxWidth: 400, whiteSpace: "normal", lineHeight: 1.45 }}>
          <div style={{ color: "#bbc0c5" }}>
            <b>{j.summary[l]}</b>
            {j.engine === "local_fallback" ? (
              <span style={{
                marginLeft: 6, fontSize: 11, padding: "1px 5px", borderRadius: 4,
                border: "1px solid #d99b26", color: "#e6b85c",
              }}>{t("local_fallback", "Local 9B fallback")}</span>
            ) : null}
          </div>
          <div>{j.detail[l]} · {t("judged", "Judged")} {when}</div>
          {j.after?.length ? (
            <div>{t("after", "Since the call, vs SPY")}: {j.after.map((a, i) => (
              <span key={i} style={{ color: a.excess < 0 ? DOWN : a.excess > 0 ? UP : undefined }}>
                {i ? " · " : ""}{a.h}{t("days", "d")} {a.excess > 0 ? "+" : ""}{a.excess.toFixed(1)}%{a.right == null ? "" : a.right ? " ✓" : " ✗"}
              </span>))}</div>
          ) : null}
          {j.storylines.length ? <div style={head}>{t("storylines", "Storylines")}</div> : null}
          {j.storylines.map((s, i) => <div key={i}>• {s.head} <span style={{ opacity: 0.8 }}>({s.reason[l]}, {s.n24}/24h)</span></div>)}
          {chain.length ? <div style={head}>{t("chain", "Why")}</div> : null}
          {chain.map((s, i) => <div key={i}>{i + 1}. {s}</div>)}
          {watch.length ? <div style={head}>{t("watch", "Watch for")}</div> : null}
          {watch.map((s, i) => <div key={i}>• {s}</div>)}
          {j.others.length ? <div style={head}>{t("others", "Other companies")}</div> : null}
          {j.others.map((o, i) => (
            <div key={i}>• <b style={{ color: o.direction < 0 ? DOWN : o.direction > 0 ? UP : undefined }}>{o.symbol} {o.label[l]}</b>: {l === "zh" && o.why_zh ? o.why_zh : o.why}</div>
          ))}
          {j.sources.length ? <div style={head}>{t("sources", "Sources")}</div> : null}
          {j.sources.map((s, i) => (
            <div key={i}>• {s.url ? <a href={s.url} target="_blank" rel="noreferrer" style={{ color: "#aeb4ba" }}>{s.title || s.url}</a> : s.title}</div>
          ))}
          <div style={{ marginTop: 6, opacity: 0.8 }}>{t("hint", "A hint from the news alone: the action above is unchanged.")}</div>
          {trackText ? <div style={{ opacity: 0.8 }}>{trackText[l]}</div> : null}
          {(spilloverText || hiMedCalls > 0) ? (
            <div style={{ opacity: 0.78, fontSize: 11.5 }}>
              {spilloverText ? `${t("spillover", "Peer spillover")}: ${spilloverText}` : ""}
              {spilloverText && hiMedCalls > 0 ? " · " : ""}
              {hiMedCalls > 0 ? `${t("by_confidence", "High/Med conf")} (1d): ${hiMedRight}/${hiMedCalls}` : ""}
            </div>
          ) : null}
          <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 10 }}>
            <button type="button" onClick={() => setShowHist(!showHist)}
                    style={{ background: "transparent", border: "1px solid #3c434a", color: "#9ecbd3",
                             borderRadius: 4, padding: "1px 6px", fontSize: 11.5, cursor: "pointer" }}>
              {t("history", "History")} {showHist ? "▴" : "▾"}
            </button>
            {showHist ? (
              <label style={{ fontSize: 11.5, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                <input type="checkbox" checked={hideNeutral} onChange={(e) => setHideNeutral(e.target.checked)} />
                {t("hide_neutral", "Hide neutral")}
              </label>
            ) : null}
          </div>
          {showHist ? (
            <div style={{ marginTop: 5, paddingLeft: 6, borderLeft: "2px solid #2f363d", fontSize: 12 }}>
              {histLoading ? <div>…</div> : (hist && hist.length ? hist.map((item, idx) => {
                const dt = new Date(item.at).toLocaleString("en-GB", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
                const col = item.direction < 0 ? DOWN : item.direction > 0 ? UP : "#99a0a8";
                return (
                  <div key={idx} style={{ marginBottom: 4 }}>
                    <span style={{ color: col, fontWeight: 600 }}>{item.label[l]}</span>{" "}
                    <span style={{ opacity: 0.75 }}>({dt} · {item.detail[l]})</span>
                    {item.after?.length ? (
                      <span style={{ marginLeft: 4 }}>
                        {item.after.map((a, k) => (
                          <span key={k} style={{ color: a.excess < 0 ? DOWN : a.excess > 0 ? UP : undefined }}>
                            {k ? " · " : ""}{a.h}d {a.excess > 0 ? "+" : ""}{a.excess.toFixed(1)}%{a.right == null ? "" : a.right ? "✓" : "✗"}
                          </span>
                        ))}
                      </span>
                    ) : null}
                    <div style={{ color: "#adb3b9" }}>{item.summary[l]}</div>
                  </div>
                );
              }) : <div>{t("no_history", "No history matching filters.")}</div>)}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

export default NewsHint;
