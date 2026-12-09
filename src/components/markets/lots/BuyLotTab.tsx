import React from "react";
import { saveTransaction } from "../../../api/markets";
import type { BuyOrderLot, Holding, LotAdviceResponse, PortfolioState } from "../../../api/markets";
import { color, ghostButton, pct, qty, signed, usd } from "../format";
import { chipBtn, exactQtyStr, getSyncCashPref, inputStyle, newRequestId, setSyncCashPref, todayLocal, useL } from "./shared";

interface BuyLotTabProps {
  symbol: string;
  holding: Holding;
  state: PortfolioState;
  livePrice: number | null;
  editBuyLot: BuyOrderLot | null;
  lotAdvice: LotAdviceResponse | null;
  lotAdviceLoading: boolean;
  onEvalBuyPriceChange: (priceStr: string) => void;
  onCancel: () => void;
  onSaved: (state: PortfolioState, msg: string) => void;
  onError: (msg: string | null) => void;
}

const BuyLotTab: React.FC<BuyLotTabProps> = ({
  symbol,
  holding,
  state,
  livePrice,
  editBuyLot,
  lotAdvice,
  lotAdviceLoading,
  onEvalBuyPriceChange,
  onCancel,
  onSaved,
  onError,
}) => {
  const L = useL();
  const editTx = editBuyLot ? state.transactions.find((t) => t.id === editBuyLot.id) : undefined;

  const [busy, setBusy] = React.useState(false);
  const [buyDate, setBuyDate] = React.useState(() => editBuyLot?.trade_date || todayLocal());
  const [buyTime, setBuyTime] = React.useState(() => (editTx?.trade_time ? editTx.trade_time.slice(0, 5) : ""));
  const [buyPrice, setBuyPrice] = React.useState(() =>
    editBuyLot ? String(editBuyLot.price) : livePrice != null ? String(livePrice) : "",
  );
  const [buyMode, setBuyMode] = React.useState<"quantity" | "amount">("quantity");
  const [buyQty, setBuyQty] = React.useState(() => (editBuyLot ? exactQtyStr(editBuyLot.quantity) : ""));
  const [buyAmount, setBuyAmount] = React.useState("");
  const [buyFee, setBuyFee] = React.useState(() => (editBuyLot && editBuyLot.fee ? String(editBuyLot.fee) : ""));
  const [buyFx, setBuyFx] = React.useState(() => (editTx?.fx_rate_eur != null ? String(editTx.fx_rate_eur) : ""));
  const [buyNote, setBuyNote] = React.useState(() => editBuyLot?.note || "");
  const [syncCash, setSyncCash] = React.useState(() => (editBuyLot ? false : getSyncCashPref()));
  const buyReqId = React.useRef(newRequestId());

  React.useEffect(() => {
    setBuyDate(editBuyLot?.trade_date || todayLocal());
    setBuyTime(editTx?.trade_time ? editTx.trade_time.slice(0, 5) : "");
    const p = editBuyLot ? String(editBuyLot.price) : livePrice != null ? String(livePrice) : "";
    setBuyPrice(p);
    setBuyMode("quantity");
    setBuyQty(editBuyLot ? exactQtyStr(editBuyLot.quantity) : "");
    setBuyAmount("");
    setBuyFee(editBuyLot && editBuyLot.fee ? String(editBuyLot.fee) : "");
    setBuyFx(editTx?.fx_rate_eur != null ? String(editTx.fx_rate_eur) : "");
    setBuyNote(editBuyLot?.note || "");
    setSyncCash(editBuyLot ? false : getSyncCashPref());
    if (!editBuyLot) buyReqId.current = newRequestId();
  }, [editBuyLot?.id]);

  React.useEffect(() => {
    onEvalBuyPriceChange(editBuyLot ? "" : buyPrice);
  }, [buyPrice, editBuyLot, onEvalBuyPriceChange]);

  const bPriceNum = parseFloat(buyPrice);
  const bFeeNum = parseFloat(buyFee) || 0;
  const bSharesNum =
    buyMode === "amount"
      ? bPriceNum > 0
        ? (parseFloat(buyAmount) || 0) / bPriceNum
        : 0
      : parseFloat(buyQty) || 0;
  const bOutlay = bSharesNum > 0 && bPriceNum > 0 ? bSharesNum * bPriceNum + bFeeNum : 0;

  const isNewBuy = editBuyLot == null;
  const newMineAvgAfterBuy =
    isNewBuy && bSharesNum > 0 && bPriceNum > 0 ? (holding.cost + bOutlay) / (holding.quantity + bSharesNum) : null;
  const curNetCash = (holding.raw_breakeven_price ?? holding.avg_cost ?? 0) * holding.quantity;
  const newBreakevenAfterBuy =
    isNewBuy && bSharesNum > 0 && bPriceNum > 0
      ? Math.max(0, (curNetCash + bOutlay) / (holding.quantity + bSharesNum))
      : null;
  const addedValue = bSharesNum > 0 && bPriceNum > 0 ? bSharesNum * (livePrice ?? bPriceNum) : 0;
  const totalPortfolioAfter = (state.totals.market_value || 0) + addedValue;
  const newWeightPct =
    isNewBuy && totalPortfolioAfter > 0 && bSharesNum > 0 && bPriceNum > 0
      ? (((holding.market_value || 0) + addedValue) / totalPortfolioAfter) * 100
      : null;
  const remCashAfter = isNewBuy && bOutlay > 0 ? (state.cash ?? 0) - bOutlay : null;

  const submitBuy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    onError(null);
    try {
      if (isNewBuy) setSyncCashPref(syncCash);
      const r = await saveTransaction({
        id: editBuyLot ? String(editBuyLot.id) : "",
        request_id: editBuyLot ? "" : buyReqId.current,
        trade_date: buyDate,
        trade_time: buyTime.trim() || undefined,
        symbol,
        side: "buy",
        price: buyPrice,
        quantity: buyQty,
        amount: buyAmount,
        entry_mode: buyMode,
        fee: buyFee,
        fx_rate_eur: buyFx.trim() || undefined,
        note: buyNote,
        sync_cash: syncCash,
      });
      buyReqId.current = newRequestId();
      const msg = editBuyLot
        ? L(`Updated buy lot #${editBuyLot.id}`, `已更新买入批次 #${editBuyLot.id}`)
        : L(`Added a ${symbol} buy lot`, `已新增 ${symbol} 买入批次`);
      onSaved(r.state, msg);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submitBuy}
      style={{
        background: "#213928",
        border: "1px solid #396e4b",
        borderRadius: 12,
        padding: "14px 16px",
        marginBottom: 12,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <b style={{ fontSize: 15, color: "#8ad0a6" }}>
          {editBuyLot
            ? L(`✎ Edit buy lot #${editBuyLot.id} (${symbol})`, `✎ 修改买入批次 #${editBuyLot.id} (${symbol})`)
            : L(`➕ New ${symbol} buy lot (starts as 🟢 Open)`, `➕ 新增 ${symbol} 买入批次 (创建后状态为 🟢 持仓中)`)}
        </b>
        <button type="button" style={chipBtn(false)} onClick={onCancel}>
          {L("Back to the list", "返回列表")}
        </button>
      </div>

      {isNewBuy && lotAdvice ? (() => {
        const dg = lotAdvice.dip_guardrail;
        const palette =
          dg.verdict === "green"
            ? { bg: "#213b2f", border: "#3e8e6e", fg: "#7be0c3" }
            : dg.verdict === "amber"
              ? { bg: "#3d371e", border: "#9c8330", fg: "#dda27e" }
              : { bg: "#391f1f", border: "#783737", fg: "#d58585" };
        return (
          <div
            style={{
              background: palette.bg,
              border: `1px solid ${palette.border}`,
              borderRadius: 10,
              padding: "10px 12px",
              marginBottom: 12,
              fontSize: 12.6,
              color: "#cbcfd3",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 8,
                marginBottom: dg.reasons_zh.length > 0 ? 6 : 0,
              }}
            >
              <b style={{ color: palette.fg, fontSize: 13.5 }}>
                {dg.headline_zh}
                {lotAdviceLoading ? L(" (recalculating…)", " (重算中…)") : ""}
              </b>
              {dg.suggested_buy_limit != null ? (
                <button
                  type="button"
                  onClick={() => setBuyPrice(String(dg.suggested_buy_limit))}
                  style={{
                    background: "#343a42",
                    color: "#e4e5e7",
                    border: "none",
                    borderRadius: 7,
                    padding: "4px 10px",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {L("🎯 Use the suggested limit", "🎯 填入建议挂单价")} {usd(dg.suggested_buy_limit)}
                </button>
              ) : null}
            </div>
            {dg.reasons_zh.length > 0 ? (
              <ul style={{ margin: "4px 0 6px 18px", padding: 0, lineHeight: 1.55 }}>
                {dg.reasons_zh.map((r, idx) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>
            ) : null}
            <div style={{ fontSize: 11.5, color: "#99a0a8" }}>
              📊 {L("Out-of-sample baseline (", "样本外基准（")}{lotAdvice.empirical_oos.universe_stocks}{L(" stocks, ", "股 ")}{lotAdvice.empirical_oos.oos_years}{L(", ", " 共")}{" "}
              {lotAdvice.empirical_oos.oos_2atr_drop_events}{L(" drops of ≥2×ATR): buying the next day averaged", " 次 ≥2×ATR 急跌）：隔日直接抄底均值")}{" "}
              <b>+{lotAdvice.empirical_oos.immediate_tp15_mean_pct}%</b> vs {L("a limit 1.5×ATR lower averaged", "拉开 1.5×ATR 挂单波段均值")}{" "}
              <b style={{ color: "#84d6a3" }}>+{lotAdvice.empirical_oos.spaced_15atr_mean_pct}%</b>
            </div>
          </div>
        );
      })() : null}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))",
          gap: 10,
          marginBottom: 10,
        }}
      >
        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
          {L("Trade date", "交易日期")}
          <input style={inputStyle} type="date" required value={buyDate} onChange={(e) => setBuyDate(e.target.value)} />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
          {L("Time (optional, same-day order)", "成交时间 (可选，同日排序用)")}
          <input style={inputStyle} type="time" value={buyTime} onChange={(e) => setBuyTime(e.target.value)} />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
          <span>
            {L("Buy price (USD/share)", "买入单价 (USD/股)")}{" "}
            {livePrice != null ? (
              <button
                type="button"
                onClick={() => setBuyPrice(String(livePrice))}
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#81dad3",
                  fontSize: 11.5,
                  cursor: "pointer",
                  padding: 0,
                  textDecoration: "underline",
                }}
              >
                {L("Use current", "填入现价")} {usd(livePrice)}
              </button>
            ) : null}
          </span>
          <input
            style={inputStyle}
            type="number"
            step="any"
            min="0"
            required
            placeholder={L("e.g. 65.75", "例如 65.75")}
            value={buyPrice}
            onChange={(e) => setBuyPrice(e.target.value)}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
          {L("Enter by", "录入方式")}
          <select
            style={inputStyle}
            value={buyMode}
            onChange={(e) => setBuyMode(e.target.value === "amount" ? "amount" : "quantity")}
          >
            <option value="quantity">{L("Shares", "按股数 (Shares)")}</option>
            <option value="amount">{L("Amount (USD)", "按投入金额 (USD Amount)")}</option>
          </select>
        </label>

        {buyMode === "quantity" ? (
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
            {L("Shares (fractions allowed)", "买入股数 (支持碎股)")}
            <input
              style={inputStyle}
              type="number"
              step="any"
              min="0"
              required
              placeholder={L("e.g. 20", "例如 20")}
              value={buyQty}
              onChange={(e) => setBuyQty(e.target.value)}
            />
          </label>
        ) : (
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
            {L("Amount (USD, before fees)", "投入金额 (USD, 不含手续费)")}
            <input
              style={inputStyle}
              type="number"
              step="any"
              min="0"
              required
              placeholder={L("e.g. 1000", "例如 1000")}
              value={buyAmount}
              onChange={(e) => setBuyAmount(e.target.value)}
            />
          </label>
        )}

        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
          {L("Fee (USD, optional)", "手续费 (USD, 可选)")}
          <input
            style={inputStyle}
            type="number"
            step="any"
            min="0"
            placeholder="0"
            value={buyFee}
            onChange={(e) => setBuyFee(e.target.value)}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
          {L("FX USD→EUR (optional)", "当日 USD→EUR 汇率 (可选)")}
          <input
            style={inputStyle}
            type="number"
            step="any"
            min="0"
            placeholder={L("auto ECB if blank", "留空则按 ECB 日汇率")}
            value={buyFx}
            onChange={(e) => setBuyFx(e.target.value)}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
          {L("Note (optional)", "备注 (可选)")}
          <input
            style={inputStyle}
            placeholder={L("e.g. staged add / swing position", "如：大选前分批加仓 / 波段仓")}
            value={buyNote}
            onChange={(e) => setBuyNote(e.target.value)}
          />
        </label>
      </div>

      {/* Upgraded What-If Preview */}
      {bSharesNum > 0 && bPriceNum > 0 ? (
        <div
          style={{
            background: "#23272c",
            border: "1px solid #396e4b",
            borderRadius: 8,
            padding: "9px 12px",
            fontSize: 12.8,
            marginBottom: 10,
            lineHeight: 1.65,
          }}
        >
          <div>
            {L("About", "本次买入约")} <b>{qty(bSharesNum)} {L("shares", "股")}</b> · {L("outlay", "合计投入")} <b>{usd(bOutlay)}</b>
            {newMineAvgAfterBuy != null ? (
              <>
                {" "}· {L("Mine avg", "总账面均价")}: {usd(holding.avg_cost)} → <b>{usd(newMineAvgAfterBuy)}</b>{" "}
                <span style={{ color: color(holding.avg_cost - newMineAvgAfterBuy) }}>
                  ({signed(newMineAvgAfterBuy - holding.avg_cost)})
                </span>
              </>
            ) : null}
          </div>
          {isNewBuy ? (
            <div style={{ fontSize: 12, color: "#aeb4ba" }}>
              {newBreakevenAfterBuy != null ? (
                <>
                  {L("Net break-even", "净回本价")}: {usd(holding.breakeven_price)} → <b>{usd(newBreakevenAfterBuy)}</b>
                </>
              ) : null}
              {newWeightPct != null ? (
                <>
                  {" "}· {L("Est. weight", "预计仓位占比")}: {holding.weight != null ? pct(holding.weight).replace(/^[+-]/, "") : "—"} → <b>{newWeightPct.toFixed(1)}%</b>
                </>
              ) : null}
              {remCashAfter != null ? (
                <>
                  {" "}· {L("Cash left", "买后剩余现金")}:{" "}
                  <b style={{ color: remCashAfter < 0 ? "#e1a67a" : "#84d6a3" }}>{usd(remCashAfter)}</b>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "#bbc0c5", cursor: "pointer" }}>
          <input type="checkbox" checked={syncCash} onChange={(e) => setSyncCash(e.target.checked)} />
          {L("Also deduct outlay from available cash", "同时从可用现金中扣减本次买入支出")}
        </label>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" style={ghostButton} onClick={onCancel}>
            {L("Cancel", "取消")}
          </button>
          <button
            type="submit"
            disabled={busy}
            style={{
              background: "#317249",
              color: "#e4e5e7",
              border: "none",
              borderRadius: 8,
              padding: "7px 16px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {busy ? L("Saving…", "保存中…") : editBuyLot ? L("Save the buy", "保存买入修改") : L("Record the buy lot", "确认记录买入批次")}
          </button>
        </div>
      </div>
    </form>
  );
};

export default BuyLotTab;
