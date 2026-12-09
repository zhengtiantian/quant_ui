import React from "react";
import { tr, useLang } from "../../../lang";
import type { LotOrderStatus } from "../../../api/markets";
import { ghostButton } from "../format";

export const newRequestId = () =>
  crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export const todayLocal = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const exactQtyStr = (n: number) => String(Number(n.toFixed(8)));

export const getSyncCashPref = (): boolean => {
  try {
    return localStorage.getItem("pfSyncCash") === "1";
  } catch {
    return false;
  }
};

export const setSyncCashPref = (v: boolean) => {
  try {
    localStorage.setItem("pfSyncCash", v ? "1" : "0");
  } catch {
    // ignore storage errors
  }
};

export const STATUS_META: Record<LotOrderStatus, { label: [string, string]; color: string; bg: string; border: string }> = {
  open: { label: ["🟢 Open", "🟢 持仓中"], color: "#84d6a3", bg: "#213928", border: "#396e4b" },
  partial: { label: ["🟡 Partly sold", "🟡 部分平仓"], color: "#e1a67a", bg: "#3d371e", border: "#817339" },
  closed: { label: ["⚪ Closed", "⚪ 已结清"], color: "#99a0a8", bg: "#252a30", border: "#4b545f" },
};

export const StatusBadge: React.FC<{ status: LotOrderStatus }> = ({ status }) => {
  const [lang] = useLang();
  const m = STATUS_META[status] || STATUS_META.open;
  return (
    <span
      style={{
        display: "inline-block",
        fontSize: 11.5,
        fontWeight: 700,
        color: m.color,
        background: m.bg,
        border: `1px solid ${m.border}`,
        borderRadius: 999,
        padding: "1px 8px",
        whiteSpace: "nowrap",
      }}
    >
      {m.label[lang === "zh" ? 1 : 0]}
    </span>
  );
};

export const useL = () => {
  const [lang] = useLang();
  return (en: string, zh: string) => tr(lang, en, zh);
};

export const tabBtn = (active: boolean, accent = "#81dad3"): React.CSSProperties => ({
  ...ghostButton,
  padding: "6px 13px",
  borderRadius: 9,
  fontWeight: 700,
  fontSize: 13,
  background: active ? accent : "#e4e5e7",
  color: active ? "#e4e5e7" : accent,
  border: `1px solid ${active ? accent : "#6c757f"}`,
  cursor: "pointer",
});

export const chipBtn = (active = false): React.CSSProperties => ({
  background: active ? "#343a42" : "#252a30",
  color: active ? "#e4e5e7" : "#bbc0c5",
  border: `1px solid ${active ? "#d6d9dc" : "#424549"}`,
  borderRadius: 999,
  padding: "3px 10px",
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
});

export const inputStyle: React.CSSProperties = {
  padding: "6px 9px",
  borderRadius: 8,
  border: "1px solid #4b545f",
  fontSize: 13.5,
  background: "#23272c",
  color: "#d6d9dc",
};
