import React from "react";
import { downloadIrishCgtCsv, fetchIrishCgt } from "../../api/markets";
import type { IrishCgtPeriodSummary, IrishCgtReport } from "../../api/markets";
import { tr, useLang } from "../../lang";
import { DOWN, cell, color, ghostButton, iconButton, muted, panel, pill, qty, right, signed, sub, th, usd } from "./format";

const eur = (n: number | null | undefined) =>
  n == null ? "—" : `${n < 0 ? "-" : ""}€${Math.abs(n).toLocaleString("en-IE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const signedEur = (n: number | null | undefined) =>
  n == null ? "—" : `${n > 0 ? "+" : n < 0 ? "-" : ""}€${Math.abs(n).toLocaleString("en-IE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface CgtReportModalProps {
  onClose: () => void;
}

const PeriodCard: React.FC<{
  title: string;
  subtitle: string;
  p: IrishCgtPeriodSummary | Omit<IrishCgtPeriodSummary, "period" | "due_date">;
  ratePct: number;
  L: (en: string, zh: string) => string;
}> = ({ title, subtitle, p, ratePct, L }) => (
  <div style={{ background: "#252a30", border: "1px solid #434b56", borderRadius: 10, padding: "10px 12px" }}>
    <div style={{ fontSize: 12.5, fontWeight: 700, color: "#d6d9dc" }}>{title}</div>
    <div style={{ fontSize: 11.2, color: "#99a0a8", marginBottom: 6 }}>{subtitle}</div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "3px 8px", fontSize: 12.5 }}>
      <span style={muted}>{L("Disposals", "卖出笔数")}</span>
      <b>{p.disposal_count}</b>
      <span style={muted}>{L("Gross gains (EUR)", "累计盈利 (EUR)")}</span>
      <span style={{ color: p.gross_gains_eur > 0 ? color(p.gross_gains_eur) : undefined }}>{eur(p.gross_gains_eur)}</span>
      <span style={muted}>{L("Allowable losses", "可抵扣亏损")}</span>
      <span>{eur(p.allowable_losses_eur)}</span>
      {p.restricted_losses_eur > 0 ? (
        <>
          <span style={{ color: "#e1a67a" }}>{L("4w restricted loss", "28天限制亏损")}</span>
          <span style={{ color: "#e1a67a" }}>{eur(p.restricted_losses_eur)}</span>
        </>
      ) : null}
      <span style={muted}>{L("Net gain (EUR)", "净盈亏 (EUR)")}</span>
      <b style={{ color: color(p.net_gain_eur) }}>{signedEur(p.net_gain_eur)}</b>
      <span style={muted}>{L("Exemption used", "已用 €1,270 免税额")}</span>
      <span>{eur(p.exemption_eur)}</span>
      <span style={muted}>{L("Taxable gain", "应税收益")}</span>
      <b>{eur(p.taxable_gain_eur)}</b>
      <span style={{ color: "#bbc0c5", fontWeight: 700 }}>{L(`Est. CGT (${ratePct}%)`, `预计应缴 (${ratePct}%)`)}</span>
      <b style={{ fontSize: 14.5, color: p.estimated_tax_eur > 0 ? "#e1a67a" : "#84d6a3" }}>{eur(p.estimated_tax_eur)}</b>
    </div>
    <div style={{ fontSize: 11, color: "#8c939b", marginTop: 6, borderTop: "1px solid #353b42", paddingTop: 4 }}>
      USD {L("net", "参考净盈亏")}: {signed(p.net_gain_usd)}
    </div>
  </div>
);

const CgtReportModal: React.FC<CgtReportModalProps> = ({ onClose }) => {
  const [lang] = useLang();
  const L = (en: string, zh: string) => tr(lang, en, zh);

  const [year, setYear] = React.useState<number | undefined>(undefined);
  const [report, setReport] = React.useState<IrishCgtReport | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [exporting, setExporting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    fetchIrishCgt(year)
      .then((r) => {
        if (live) {
          setReport(r);
          if (year == null) setYear(r.year);
        }
      })
      .catch((e) => {
        if (live) setError((e as Error).message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [year]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleExport = async () => {
    if (!report || exporting) return;
    setExporting(true);
    setError(null);
    try {
      await downloadIrishCgtCsv(report.year);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const ratePct = report ? Math.round(report.cgt_rate * 100) : 33;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.55)",
        display: "grid",
        placeItems: "center",
        zIndex: 55,
        padding: 12,
      }}
    >
      <div
        style={{
          ...panel,
          width: "min(980px, 97vw)",
          maxHeight: "92vh",
          overflowY: "auto",
          marginBottom: 0,
          background: "#23272c",
          padding: "16px 18px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            borderBottom: "1px solid #434b56",
            paddingBottom: 10,
            marginBottom: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <b style={{ fontSize: 18 }}>🧾 {L("Irish CGT FIFO Report", "爱尔兰 CGT 年度报税核算（FIFO + 交易日汇率）")}</b>
            {report?.available_years?.length ? (
              <select
                value={year ?? report.year}
                onChange={(e) => setYear(Number(e.target.value))}
                style={{ padding: "4px 8px", borderRadius: 8, border: "1px solid #4b545f", background: "#252a30", color: "#d6d9dc" }}
              >
                {report.available_years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button
              type="button"
              style={{ ...ghostButton, padding: "5px 12px", borderRadius: 8 }}
              onClick={() => void handleExport()}
              disabled={!report || exporting}
            >
              {exporting ? L("Exporting…", "导出中…") : L("⬇️ Export CSV", "⬇️ 导出 CGT CSV")}
            </button>
            <button type="button" style={iconButton} onClick={onClose}>
              ✕
            </button>
          </div>
        </div>

        {error ? (
          <div style={{ background: "#391f1f", border: "1px solid #6d3030", color: DOWN, borderRadius: 8, padding: "8px 12px", marginBottom: 10 }}>
            ⚠️ {error}
          </div>
        ) : null}

        {loading && !report ? <div style={muted}>{L("Loading CGT report…", "⏳ 正在拉取 ECB 日汇率并核算 FIFO…")}</div> : null}

        {report ? (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10, marginBottom: 12 }}>
              <PeriodCard
                title={L("Initial Period (Jan–Nov)", "前段窗口 (1/1–11/30)")}
                subtitle={L(`Payment due ${report.initial_period.due_date}`, `缴税截止 ${report.initial_period.due_date}`)}
                p={report.initial_period}
                ratePct={ratePct}
                L={L}
              />
              <PeriodCard
                title={L("Later Period (Dec)", "后段窗口 (12/1–12/31)")}
                subtitle={L(`Payment due ${report.later_period.due_date}`, `缴税截止 ${report.later_period.due_date}`)}
                p={report.later_period}
                ratePct={ratePct}
                L={L}
              />
              <PeriodCard
                title={L(`Full Year (${report.year})`, `${report.year} 全年汇总`)}
                subtitle={L(`€${report.exemption_limit_eur.toLocaleString()} annual personal exemption`, `含每年 €${report.exemption_limit_eur.toLocaleString()} 个人免税额`)}
                p={report.full_year}
                ratePct={ratePct}
                L={L}
              />
            </div>

            {report.bed_and_breakfast_warnings.length > 0 ? (
              <div style={{ background: "#3d2f1d", border: "1px solid #7d6235", color: "#e6b877", borderRadius: 8, padding: "8px 12px", marginBottom: 10, fontSize: 12.5 }}>
                <b>⚠️ {L("4-Week Bed & Breakfast Rule (TCA 1997 s.581):", "触发 28 天 Bed & Breakfast 亏损限制（TCA 1997 s.581）：")}</b>
                <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                  {report.bed_and_breakfast_warnings.map((w) => (
                    <li key={w.sell_id}>
                      {w.sell_date} {w.symbol} (Sell #{w.sell_id}): {L("repurchased within 28 days (Buy", "28 天内买回同股 (买入")}{" "}
                      {w.repurchase_buy_ids.map((id) => `#${id}`).join(", ")}), {L("restricted loss", "受限不可抵扣亏损")}{" "}
                      <b>{w.restricted_loss_eur != null ? eur(w.restricted_loss_eur) : usd(w.restricted_loss_usd)}</b>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {report.missing_fx_dates.length > 0 ? (
              <div style={{ background: "#391f1f", border: "1px solid #6d3030", color: "#e5a0a0", borderRadius: 8, padding: "8px 12px", marginBottom: 10, fontSize: 12.5 }}>
                ⚠️ {L("Missing USD→EUR FX rate for dates:", "以下日期缺少 USD→EUR 汇率，EUR 汇总暂不完整（可在交易编辑中手动填入汇率）：")}{" "}
                {report.missing_fx_dates.join(", ")}
              </div>
            ) : null}

            <div style={{ overflowX: "auto", border: "1px solid #434b56", borderRadius: 10 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead>
                  <tr>
                    <th style={th}>{L("Period", "窗口")}</th>
                    <th style={th}>{L("Sell date", "卖出日")}</th>
                    <th style={th}>{L("Symbol", "股票")}</th>
                    <th style={th}>{L("Matched buy", "匹配买入 (FIFO)")}</th>
                    <th style={{ ...th, ...right }}>{L("Qty", "股数")}</th>
                    <th style={{ ...th, ...right }}>{L("Cost (EUR)", "买入成本 (EUR)")}</th>
                    <th style={{ ...th, ...right }}>{L("Proceeds (EUR)", "卖出净额 (EUR)")}</th>
                    <th style={{ ...th, ...right }}>{L("Gain/Loss (EUR)", "盈亏 (EUR)")}</th>
                    <th style={{ ...th, ...right }}>{L("USD P/L", "USD 盈亏")}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.disposals.map((d, idx) => (
                    <tr key={`${d.sell_id}-${d.buy_id}-${idx}`}>
                      <td style={cell}>
                        <span style={pill(d.period === "initial" ? "#81dad3" : "#b59bf0")}>
                          {d.period === "initial" ? "Jan-Nov" : "Dec"}
                        </span>
                      </td>
                      <td style={cell}>
                        {d.sell_date}
                        <span style={sub}>#{d.sell_id}{d.sell_fx != null ? ` · FX ${d.sell_fx.toFixed(4)}` : ""}</span>
                      </td>
                      <td style={cell}>
                        <b>{d.symbol}</b>
                        {d.bed_and_breakfast ? (
                          <span style={{ ...sub, color: "#e1a67a" }}>⚠ 28d rule</span>
                        ) : null}
                      </td>
                      <td style={cell}>
                        #{d.buy_id} · {d.buy_date}
                        {d.buy_fx != null ? <span style={sub}>FX {d.buy_fx.toFixed(4)}</span> : null}
                      </td>
                      <td style={{ ...cell, ...right }}>{qty(d.quantity)}</td>
                      <td style={{ ...cell, ...right }}>
                        {eur(d.buy_cost_eur)}
                        <span style={sub}>{usd(d.buy_cost_usd)}</span>
                      </td>
                      <td style={{ ...cell, ...right }}>
                        {eur(d.sell_proceeds_eur)}
                        <span style={sub}>{usd(d.sell_proceeds_usd)}</span>
                      </td>
                      <td style={{ ...cell, ...right, color: color(d.gain_eur) }}>
                        <b>{signedEur(d.gain_eur)}</b>
                      </td>
                      <td style={{ ...cell, ...right, color: color(d.gain_usd) }}>{signed(d.gain_usd)}</td>
                    </tr>
                  ))}
                  {report.disposals.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ ...cell, textAlign: "center", color: "#99a0a8", padding: 20 }}>
                        {L(`No FIFO disposals in ${report.year}.`, `${report.year} 年暂无卖出平仓记录。`)}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};

export default CgtReportModal;
