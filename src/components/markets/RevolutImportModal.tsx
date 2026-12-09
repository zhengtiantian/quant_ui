import React from "react";
import { commitRevolutImport, previewRevolutImport } from "../../api/markets";
import type { PortfolioState, RevolutPreviewResult } from "../../api/markets";
import { tr, useLang } from "../../lang";
import { DOWN, UP, cell, ghostButton, iconButton, muted, panel, pill, qty, right, th, usd } from "./format";

interface RevolutImportModalProps {
  onClose: () => void;
  onSaved: (state: PortfolioState, msg: string) => void;
}

const RevolutImportModal: React.FC<RevolutImportModalProps> = ({ onClose, onSaved }) => {
  const [lang] = useLang();
  const L = (en: string, zh: string) => tr(lang, en, zh);

  const [csvText, setCsvText] = React.useState("");
  const [invertFx, setInvertFx] = React.useState(true);
  const [syncCash, setSyncCash] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [preview, setPreview] = React.useState<RevolutPreviewResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setPreview(null);
    setError(null);
  };

  const runPreview = async () => {
    if (!csvText.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await previewRevolutImport(csvText, invertFx);
      setPreview(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const runCommit = async () => {
    if (!preview || preview.to_import.length === 0 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await commitRevolutImport(csvText, invertFx, syncCash);
      onSaved(
        res.state,
        L(
          `Imported ${res.imported} Revolut rows (${res.duplicates} duplicates skipped)`,
          `已导入 ${res.imported} 笔 Revolut 交易（跳过重复 ${res.duplicates} 笔）`,
        ),
      );
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const hasBlockers = Boolean(
    preview && (preview.errors.length > 0 || preview.validation_problems.length > 0),
  );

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
          width: "min(860px, 96vw)",
          maxHeight: "92vh",
          overflowY: "auto",
          marginBottom: 0,
          background: "#23272c",
          padding: "16px 18px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #434b56", paddingBottom: 10, marginBottom: 12 }}>
          <b style={{ fontSize: 17 }}>📥 {L("Import Revolut Statement CSV", "导入 Revolut 股票对账单 CSV")}</b>
          <button type="button" style={iconButton} onClick={onClose}>
            ✕
          </button>
        </div>

        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
          <input type="file" accept=".csv,text/csv" onChange={handleFile} style={{ fontSize: 13 }} />
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "#bbc0c5", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={invertFx}
              onChange={(e) => {
                setInvertFx(e.target.checked);
                setPreview(null);
              }}
            />
            {L("Invert Revolut FX (EUR→USD to USD→EUR)", "转换 Revolut 汇率口径 (EUR/USD → USD/EUR)")}
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "#bbc0c5", cursor: "pointer" }}>
            <input type="checkbox" checked={syncCash} onChange={(e) => setSyncCash(e.target.checked)} />
            {L("Also update available cash balance", "同时按净现金流更新可用现金")}
          </label>
        </div>

        <textarea
          rows={6}
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            setPreview(null);
          }}
          placeholder={L(
            "Or paste Revolut Stock Statement CSV here (Date, Ticker, Type, Quantity, Price per share, Total Amount, Currency, FX Rate)...",
            "或者直接粘贴 Revolut 导出的 CSV 内容（含 Date, Ticker, Type, Quantity, Price per share, Total Amount, Currency, FX Rate）...",
          )}
          style={{
            width: "100%",
            padding: 10,
            borderRadius: 8,
            border: "1px solid #4b545f",
            background: "#1c2024",
            color: "#d6d9dc",
            fontSize: 12,
            fontFamily: "monospace",
            boxSizing: "border-box",
            marginBottom: 10,
          }}
        />

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginBottom: 12 }}>
          <button type="button" style={ghostButton} onClick={onClose}>
            {L("Cancel", "取消")}
          </button>
          <button type="button" onClick={() => void runPreview()} disabled={busy || !csvText.trim()}>
            {busy && !preview ? L("Checking…", "解析预览中…") : L("Preview import", "预览差分与校验")}
          </button>
          {preview && preview.to_import.length > 0 && !hasBlockers ? (
            <button
              type="button"
              onClick={() => void runCommit()}
              disabled={busy}
              style={{ background: "#317249", color: "#e4e5e7", border: "none", borderRadius: 8, padding: "6px 14px", fontWeight: 700, cursor: "pointer" }}
            >
              {busy ? L("Importing…", "写入中…") : L(`Import ${preview.to_import.length} rows`, `确认导入 ${preview.to_import.length} 笔交易`)}
            </button>
          ) : null}
        </div>

        {error ? (
          <div style={{ background: "#391f1f", border: "1px solid #6d3030", color: DOWN, borderRadius: 8, padding: "8px 12px", marginBottom: 10 }}>
            ⚠️ {error}
          </div>
        ) : null}

        {preview ? (
          <div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              <span style={pill("#84d6a3")}>{L("New", "将导入")}: {preview.to_import.length}</span>
              <span style={pill("#99a0a8")}>{L("Duplicates skipped", "重复跳过")}: {preview.duplicates.length}</span>
              <span style={pill("#79cde2")}>{L("Ignored (cash/other)", "忽略流水")}: {preview.ignored.length}</span>
              {preview.errors.length > 0 ? <span style={pill(DOWN)}>{L("Parse errors", "格式错误")}: {preview.errors.length}</span> : null}
              {preview.validation_problems.length > 0 ? (
                <span style={pill(DOWN)}>{L("Ledger conflicts", "持仓校验冲突")}: {preview.validation_problems.length}</span>
              ) : null}
            </div>

            {preview.errors.length > 0 || preview.validation_problems.length > 0 ? (
              <div style={{ background: "#391f1f", border: "1px solid #6d3030", color: DOWN, borderRadius: 8, padding: "8px 12px", marginBottom: 10, fontSize: 12.5 }}>
                {[...preview.errors, ...preview.validation_problems].map((msg, i) => (
                  <div key={i}>• {msg}</div>
                ))}
              </div>
            ) : null}

            {preview.to_import.length > 0 ? (
              <div style={{ overflowX: "auto", border: "1px solid #434b56", borderRadius: 10 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                  <thead>
                    <tr>
                      <th style={th}>{L("Date / Time", "日期 / 时间")}</th>
                      <th style={th}>{L("Symbol", "股票")}</th>
                      <th style={th}>{L("Type", "类型")}</th>
                      <th style={{ ...th, ...right }}>{L("Qty", "股数")}</th>
                      <th style={{ ...th, ...right }}>{L("Price / Amt", "单价 / 金额")}</th>
                      <th style={{ ...th, ...right }}>{L("Fee", "手续费")}</th>
                      <th style={{ ...th, ...right }}>FX (USD→EUR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.to_import.map((r) => (
                      <tr key={r.request_id}>
                        <td style={cell}>
                          {r.trade_date} {r.trade_time || ""}
                        </td>
                        <td style={cell}><b>{r.symbol}</b></td>
                        <td style={cell}><span style={pill(r.side === "buy" ? UP : r.side === "sell" ? DOWN : "#79cde2")}>{r.side}</span></td>
                        <td style={{ ...cell, ...right }}>{r.quantity ? qty(r.quantity) : "—"}</td>
                        <td style={{ ...cell, ...right }}>{usd(r.price)}</td>
                        <td style={{ ...cell, ...right }}>{r.fee ? usd(r.fee) : "—"}</td>
                        <td style={{ ...cell, ...right }}>{r.fx_rate_eur != null ? r.fx_rate_eur.toFixed(6) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={muted}>{L("No new rows to import (all rows already exist or were ignored).", "没有需要新增导入的记录（均已存在或被忽略）。")}</div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default RevolutImportModal;
