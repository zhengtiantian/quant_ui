import React from "react";
import { tr, useLang } from "../../lang";
import type { Holding } from "../../api/markets";
import { DOWN, SESSION_COLOR, SESSION_LABEL, color, muted, pct, pill, sub, usd } from "./format";

export const Tag: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ fontSize: 10.5, color: "#aeb4ba", background: "#272e34", borderRadius: 4, padding: "0 4px", marginRight: 4 }}>
    {children}
  </span>
);

export const refTitle = (q?: Holding["quote"]): string =>
  q?.ref_basis === "post_close"
    ? `vs after-hours close ${q.ref_date ?? ""} ${usd(q.ref_price)}`
    : q?.ref_basis === "prev_close"
      ? `vs prev close ${usd(q.ref_price)} (after-hours close not available)`
      : "";

export const weekTitle = (h: Holding): string =>
  h.week_ref_price
    ? `Week: vs after-hours close ${h.week_ref_date ?? ""} ${usd(h.week_ref_price)} (on today's shares)`
    : "";

export const PriceCell: React.FC<{ q: Holding["quote"] }> = ({ q }) => {
  const [lang] = useLang();
  if (q.price == null && q.pending) return <span style={muted}>⏳ Loading quote…</span>;
  if (q.price == null && /not found/i.test(q.error || ""))
    return <span style={{ color: DOWN }}>Symbol not found, check the spelling</span>;
  if (q.price == null)
    return (
      <span style={{ color: DOWN }} title={q.error}>
        No quote
      </span>
    );
  const ext = q.session === "overnight" || q.session === "pre" || q.session === "post";
  const postClose = q.session === "closed" && q.price_basis === "post_close";
  const extMove = (ext || postClose) && q.regular_price && q.session_change_pct != null;
  const details = [
    (ext || postClose) && q.regular_price ? `Close ${usd(q.regular_price)}` : "",
    extMove ? `${postClose ? "After hours" : SESSION_LABEL[q.session!]} ${pct(q.session_change_pct!)}` : "",
    q.ref_basis === "post_close" && q.ref_price
      ? `Prev after-hours close ${usd(q.ref_price)} (${q.ref_date ?? ""}, last trade by 19:59 ET)`
      : "",
    q.source === "cnbc" && q.session === "regular" ? "Nasdaq did not answer; quote from CNBC" : "",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <div style={{ whiteSpace: "nowrap" }} title={details || undefined}>
      <b>{usd(q.price)}</b>{" "}
      {q.session ? (
        <span style={{ ...pill(SESSION_COLOR[q.session] || "#99a0a8"), fontSize: 10.5, padding: "0 6px" }}>
          {SESSION_LABEL[q.session] || q.session}
        </span>
      ) : null}
      {q.stale ? (
        <span style={{ ...pill("#dd7e95"), fontSize: 10.5, padding: "0 6px", marginLeft: 4 }}>Stale</span>
      ) : null}
      {q.source === "cnbc" && q.session === "regular" ? (
        <span style={{ ...pill("#99a0a8"), fontSize: 10.5, padding: "0 6px", marginLeft: 4 }}>CNBC</span>
      ) : null}
      {extMove ? (
        <>
          <span style={sub}>
            {tr(lang, "Close", "收盘")} {usd(q.regular_price)}
          </span>
          <span style={sub}>
            {postClose ? tr(lang, "AH", "盘后") : SESSION_LABEL[q.session!]}{" "}
            <span style={{ color: color(q.session_change) }}>{pct(q.session_change_pct!)}</span>
          </span>
        </>
      ) : null}
    </div>
  );
};
