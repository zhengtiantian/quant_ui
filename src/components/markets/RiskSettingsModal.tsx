import React from "react";
import { fetchRiskSettings, saveRiskSettings } from "../../api/markets";
import { tr, useLang } from "../../lang";
import { DOWN, ghostButton, iconButton, muted, panel } from "./format";

interface RiskSettingsModalProps {
  onClose: () => void;
  onSaved: () => void;
}

const RiskSettingsModal: React.FC<RiskSettingsModalProps> = ({ onClose, onSaved }) => {
  const [lang] = useLang();
  const L = (en: string, zh: string) => tr(lang, en, zh);

  const [maxSymbolPct, setMaxSymbolPct] = React.useState("30");
  const [maxClusterPct, setMaxClusterPct] = React.useState("70");
  const [minCashPct, setMinCashPct] = React.useState("10");
  const [budgetPct, setBudgetPct] = React.useState("5");
  const [clusterText, setClusterText] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let live = true;
    fetchRiskSettings()
      .then((s) => {
        if (!live) return;
        setMaxSymbolPct(String(s.max_symbol_pct));
        setMaxClusterPct(String(s.max_cluster_pct));
        setMinCashPct(String(s.min_cash_pct));
        setBudgetPct(String(s.budget_pct));
        setClusterText((s.cluster_symbols || []).join(", "));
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
  }, []);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const syms = clusterText
        .split(",")
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean);
      await saveRiskSettings({
        max_symbol_pct: Number(maxSymbolPct),
        max_cluster_pct: Number(maxClusterPct),
        min_cash_pct: Number(minCashPct),
        budget_pct: Number(budgetPct),
        cluster_symbols: syms,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const field: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5", marginBottom: 10 };
  const input: React.CSSProperties = { padding: "7px 9px", borderRadius: 8, border: "1px solid #4b545f", fontSize: 13.5, background: "#1b1f24", color: "#d6d9dc" };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", display: "grid", placeItems: "center", zIndex: 55, padding: 12 }}
    >
      <form onSubmit={submit} style={{ ...panel, width: "min(520px, 95vw)", marginBottom: 0, background: "#23272c", padding: "16px 18px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #434b56", paddingBottom: 10, marginBottom: 12 }}>
          <b style={{ fontSize: 16 }}>⚙️ {L("Portfolio Risk Caps & Budget Rules", "组合风控阈值与预算配置")}</b>
          <button type="button" style={iconButton} onClick={onClose}>✕</button>
        </div>

        {loading ? (
          <div style={muted}>{L("Loading settings…", "加载配置中…")}</div>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <label style={field}>
                {L("Single-stock cap (%)", "单只股票仓位上限 (%)")}
                <input style={input} type="number" step="0.5" min="5" max="100" required value={maxSymbolPct} onChange={(e) => setMaxSymbolPct(e.target.value)} />
              </label>
              <label style={field}>
                {L("Cluster cap (%)", "板块/芯片集群仓位上限 (%)")}
                <input style={input} type="number" step="0.5" min="10" max="100" required value={maxClusterPct} onChange={(e) => setMaxClusterPct(e.target.value)} />
              </label>
              <label style={field}>
                {L("Min cash floor (%)", "最低保留现金比例 (%)")}
                <input style={input} type="number" step="0.5" min="0" max="80" required value={minCashPct} onChange={(e) => setMinCashPct(e.target.value)} />
              </label>
              <label style={field}>
                {L("Daily / report loss budget (%)", "单日/财报夜亏损预算 (%)")}
                <input style={input} type="number" step="0.5" min="0.5" max="30" required value={budgetPct} onChange={(e) => setBudgetPct(e.target.value)} />
              </label>
            </div>
            <label style={field}>
              {L("Cluster tickers (comma-separated)", "集群股票代码列表（英文逗号分隔）")}
              <textarea
                rows={3}
                value={clusterText}
                onChange={(e) => setClusterText(e.target.value)}
                style={{ ...input, fontFamily: "monospace", fontSize: 12.5 }}
              />
            </label>
            <div style={{ ...muted, fontSize: 11.5, marginBottom: 10 }}>
              {L("Saved in SQLite and triggers immediate daily-action recalculation.", "保存至 SQLite 并立即重算 F25 每日风控建议，无需重启服务。")}
            </div>
          </>
        )}

        {error ? <div style={{ color: DOWN, fontSize: 13, marginBottom: 8 }}>⚠️ {error}</div> : null}

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" style={ghostButton} onClick={onClose}>{L("Cancel", "取消")}</button>
          <button type="submit" disabled={loading || busy}>{busy ? L("Saving…", "保存中…") : L("Save & Recalculate", "保存并重算")}</button>
        </div>
      </form>
    </div>
  );
};

export default RiskSettingsModal;
