import React from "react";
import { saveTransaction } from "../../../api/markets";
import type { BuyOrderLot, Holding, LotAllocationInput, LotExitPlan, PortfolioState, SellOrderRecord } from "../../../api/markets";
import { DOWN, UP, cell, color, ghostButton, muted, pct, qty, right, signed, sub, th, usd } from "../format";
import { StatusBadge, chipBtn, exactQtyStr, getSyncCashPref, inputStyle, newRequestId, setSyncCashPref, todayLocal, useL } from "./shared";

interface SellLotTabProps {
  symbol: string;
  holding: Holding;
  state: PortfolioState;
  buyOrders: BuyOrderLot[];
  sellOrders: SellOrderRecord[];
  editSellId: number | null;
  preselectBuy: BuyOrderLot | null;
  targetSellPrice: number | null;
  livePrice: number | null;
  exitPlanByBuyId: Record<number, LotExitPlan>;
  onCancel: () => void;
  onSaved: (state: PortfolioState, msg: string) => void;
  onError: (msg: string | null) => void;
}

const SellLotTab: React.FC<SellLotTabProps> = ({
  symbol,
  holding,
  state,
  buyOrders,
  sellOrders,
  editSellId,
  preselectBuy,
  targetSellPrice,
  livePrice,
  exitPlanByBuyId,
  onCancel,
  onSaved,
  onError,
}) => {
  const L = useL();
  const editingSellObj = editSellId != null ? sellOrders.find((s) => s.id === editSellId) || null : null;
  const editTx = editSellId != null ? state.transactions.find((t) => t.id === editSellId) : undefined;
  const txTimeById = React.useMemo(
    () => Object.fromEntries(state.transactions.map((t) => [t.id, (t.trade_time || "").trim()])),
    [state.transactions],
  );

  const [busy, setBusy] = React.useState(false);
  const [sellDate, setSellDate] = React.useState(() => editingSellObj?.trade_date || todayLocal());
  const [sellTime, setSellTime] = React.useState(() => (editTx?.trade_time ? editTx.trade_time.slice(0, 5) : ""));
  const [sellPrice, setSellPrice] = React.useState(() => {
    if (editingSellObj) return String(editingSellObj.price);
    if (targetSellPrice != null && targetSellPrice > 0) return String(targetSellPrice);
    return livePrice != null ? String(livePrice) : preselectBuy ? String(preselectBuy.price) : "";
  });
  const [sellFee, setSellFee] = React.useState(() => (editingSellObj && editingSellObj.fee ? String(editingSellObj.fee) : ""));
  const [sellFx, setSellFx] = React.useState(() => (editTx?.fx_rate_eur != null ? String(editTx.fx_rate_eur) : ""));
  const [sellNote, setSellNote] = React.useState(() => editingSellObj?.note || "");
  const [quickQty, setQuickQty] = React.useState(() => (editingSellObj ? exactQtyStr(editingSellObj.quantity) : ""));
  const [syncCash, setSyncCash] = React.useState(() => (editingSellObj ? false : getSyncCashPref()));
  const [allocMap, setAllocMap] = React.useState<Record<number, string>>(() => {
    if (editingSellObj) {
      const m: Record<number, string> = {};
      for (const x of editingSellObj.matched_lots) m[x.buy_id] = exactQtyStr(x.quantity);
      return m;
    }
    if (preselectBuy && preselectBuy.open_qty > 1e-8) {
      return { [preselectBuy.id]: exactQtyStr(preselectBuy.open_qty) };
    }
    return {};
  });
  const sellReqId = React.useRef(newRequestId());

  React.useEffect(() => {
    if (editingSellObj) {
      setSellDate(editingSellObj.trade_date);
      setSellTime(editTx?.trade_time ? editTx.trade_time.slice(0, 5) : "");
      setSellPrice(String(editingSellObj.price));
      setSellFee(editingSellObj.fee ? String(editingSellObj.fee) : "");
      setSellFx(editTx?.fx_rate_eur != null ? String(editTx.fx_rate_eur) : "");
      setSellNote(editingSellObj.note || "");
      setQuickQty(exactQtyStr(editingSellObj.quantity));
      setSyncCash(false);
      const nextMap: Record<number, string> = {};
      for (const m of editingSellObj.matched_lots) {
        nextMap[m.buy_id] = exactQtyStr(m.quantity);
      }
      setAllocMap(nextMap);
    } else {
      setSellDate(todayLocal());
      setSellTime("");
      setSellPrice(
        targetSellPrice != null && targetSellPrice > 0
          ? String(targetSellPrice)
          : livePrice != null
            ? String(livePrice)
            : preselectBuy
              ? String(preselectBuy.price)
              : "",
      );
      setSellFee("");
      setSellFx("");
      setSellNote("");
      setQuickQty("");
      setSyncCash(getSyncCashPref());
      setAllocMap(preselectBuy && preselectBuy.open_qty > 1e-8 ? { [preselectBuy.id]: exactQtyStr(preselectBuy.open_qty) } : {});
      sellReqId.current = newRequestId();
    }
  }, [editSellId, preselectBuy?.id, targetSellPrice]);

  const editingTakenByBuyId: Record<number, number> = {};
  if (editingSellObj) {
    for (const m of editingSellObj.matched_lots) {
      editingTakenByBuyId[m.buy_id] = (editingTakenByBuyId[m.buy_id] || 0) + m.quantity;
    }
  }

  const normalizedSellTime = sellTime.trim() ? (sellTime.trim().length === 5 ? `${sellTime.trim()}:00` : sellTime.trim()) : "";
  const selectableLots = buyOrders
    .map((b) => {
      const restored = editingTakenByBuyId[b.id] || 0;
      const avail = Number((b.open_qty + restored).toFixed(8));
      let dateOk: boolean;
      if (b.trade_date < sellDate) {
        dateOk = true;
      } else if (b.trade_date > sellDate) {
        dateOk = false;
      } else {
        const bt = txTimeById[b.id] || "";
        if (normalizedSellTime && bt) {
          dateOk = bt <= normalizedSellTime;
        } else if (bt && !normalizedSellTime) {
          // Timed buy sorts before untimed sell
          dateOk = true;
        } else if (!bt && normalizedSellTime) {
          dateOk = false;
        } else {
          dateOk = editSellId != null ? b.id < editSellId : true;
        }
      }
      return { lot: b, avail, dateOk };
    })
    .filter((x) => x.avail > 1e-8 && x.dateOk);

  const sPriceNum = parseFloat(sellPrice);
  const sFeeNum = parseFloat(sellFee) || 0;

  const selectedEntries: { lot: BuyOrderLot; avail: number; take: number }[] = [];
  for (const item of selectableLots) {
    const raw = allocMap[item.lot.id];
    const v = raw != null && raw !== "" ? parseFloat(raw) : 0;
    if (v > 1e-8) {
      selectedEntries.push({ ...item, take: v });
    }
  }

  const totalSelectedQty = Number(selectedEntries.reduce((s, x) => s + x.take, 0).toFixed(8));
  const selectedMatchedCost = selectedEntries.reduce((s, x) => s + x.take * x.lot.unit_cost, 0);
  const weightedSelectedCost = totalSelectedQty > 1e-8 ? selectedMatchedCost / totalSelectedQty : null;
  const estSwingProfit =
    totalSelectedQty > 1e-8 && sPriceNum > 0
      ? totalSelectedQty * sPriceNum - sFeeNum - selectedMatchedCost
      : null;
  const estSwingPct =
    estSwingProfit != null && selectedMatchedCost > 1e-8 ? (estSwingProfit / selectedMatchedCost) * 100 : null;
  const estAvgProfit =
    totalSelectedQty > 1e-8 && sPriceNum > 0 && holding.avg_cost
      ? totalSelectedQty * (sPriceNum - holding.avg_cost) - sFeeNum
      : null;

  let nextBreakeven: number | null = null;
  let remSharesAfterSell = holding.quantity;
  if (editSellId == null && totalSelectedQty > 1e-8 && sPriceNum > 0) {
    remSharesAfterSell = Math.max(0, holding.quantity - totalSelectedQty);
    const curNetCash = (holding.raw_breakeven_price ?? holding.avg_cost ?? 0) * holding.quantity;
    const afterNetCash = curNetCash - (totalSelectedQty * sPriceNum - sFeeNum);
    nextBreakeven = remSharesAfterSell > 1e-8 ? Math.max(0, afterNetCash / remSharesAfterSell) : null;
  }

  const toggleLotCheck = (buyId: number, avail: number, checked: boolean) => {
    setAllocMap((prev) => {
      const next = { ...prev };
      if (checked) next[buyId] = exactQtyStr(avail);
      else delete next[buyId];
      return next;
    });
  };

  const setLotShareInput = (buyId: number, val: string) => {
    setAllocMap((prev) => ({ ...prev, [buyId]: val }));
  };

  const applyStrategy = (mode: "profitable" | "lowest" | "lifo" | "fifo") => {
    if (!selectableLots.length) return;
    if (mode === "profitable") {
      if (!(sPriceNum > 0)) {
        onError(L("Enter the sale price first, to pick the lots in profit at that price", "请先填写卖出价格，以便筛选在该卖价下盈利的批次"));
        return;
      }
      const next: Record<number, string> = {};
      for (const x of selectableLots) {
        if (sPriceNum > x.lot.unit_cost + 1e-6) {
          next[x.lot.id] = exactQtyStr(x.avail);
        }
      }
      setAllocMap(next);
      return;
    }

    const ordered = [...selectableLots];
    if (mode === "lowest") {
      ordered.sort((a, b) => a.lot.unit_cost - b.lot.unit_cost || b.lot.id - a.lot.id);
    } else if (mode === "lifo") {
      ordered.sort((a, b) =>
        a.lot.trade_date === b.lot.trade_date ? b.lot.id - a.lot.id : b.lot.trade_date.localeCompare(a.lot.trade_date),
      );
    } else {
      ordered.sort((a, b) =>
        a.lot.trade_date === b.lot.trade_date ? a.lot.id - b.lot.id : a.lot.trade_date.localeCompare(b.lot.trade_date),
      );
    }

    const qCustom = parseFloat(quickQty);
    let target = qCustom > 0 ? qCustom : totalSelectedQty > 0 ? totalSelectedQty : ordered[0].avail;
    const next: Record<number, string> = {};
    for (const x of ordered) {
      if (target <= 1e-8) break;
      const take = Math.min(x.avail, target);
      next[x.lot.id] = exactQtyStr(take);
      target -= take;
    }
    setAllocMap(next);
  };

  const submitSell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (selectedEntries.length === 0 || totalSelectedQty <= 1e-8) {
      onError(L("Tick at least one buy lot below and give it more than 0 shares to sell", "请在下方勾选至少一笔要平仓的买入订单，并确认平仓股数大于 0"));
      return;
    }
    for (const x of selectedEntries) {
      if (x.take > x.avail + 1e-6) {
        onError(L(`Lot #${x.lot.id}: ${qty(x.take)} shares to sell is more than the ${qty(x.avail)} left`, `批次 #${x.lot.id} 平仓股数 (${qty(x.take)}) 超过了该笔剩余可卖股数 (${qty(x.avail)})`));
        return;
      }
    }
    setBusy(true);
    onError(null);
    try {
      if (editSellId == null) setSyncCashPref(syncCash);
      const allocations: LotAllocationInput[] = selectedEntries.map((x) => ({
        buy_id: x.lot.id,
        quantity: Number(x.take.toFixed(8)),
      }));
      const r = await saveTransaction({
        id: editSellId ? String(editSellId) : "",
        request_id: editSellId ? "" : sellReqId.current,
        trade_date: sellDate,
        trade_time: sellTime.trim() || undefined,
        symbol,
        side: "sell",
        entry_mode: "lots",
        quantity: exactQtyStr(totalSelectedQty),
        price: sellPrice,
        fee: sellFee,
        fx_rate_eur: sellFx.trim() || undefined,
        note: sellNote,
        lot_allocations: allocations,
        sync_cash: syncCash,
      });
      sellReqId.current = newRequestId();
      const msg = editSellId
        ? L(`Updated the lots of sale #${editSellId}`, `已更新卖出 #${editSellId} 的批次配对`)
        : L(`Sold ${qty(totalSelectedQty)} ${symbol} (${allocations.length} lots)`, `已卖出 ${qty(totalSelectedQty)} 股 ${symbol} (平掉 ${allocations.length} 笔批次)`);
      onSaved(r.state, msg);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={submitSell}
      style={{
        background: "#24292e",
        border: "1px solid #6c3037",
        borderRadius: 12,
        padding: "14px 16px",
        marginBottom: 12,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
          marginBottom: 10,
        }}
      >
        <div>
          <b style={{ fontSize: 15, color: "#d9829d" }}>
            {editSellId
              ? L(`🎯 Change the buy lots of sale #${editSellId} (${symbol})`, `🎯 修改卖出单 #${editSellId} 对应的买入批次 (${symbol})`)
              : L(`💰 Choose the ${symbol} buy lots to sell (several, or part of one)`, `💰 选择要平仓的 ${symbol} 买入批次 (可勾选多笔、可填部分股数)`)}
          </b>
          <div style={{ fontSize: 12, color: "#99a0a8", marginTop: 2 }}>
            {L("You can change the sale price above (e.g. 85) first to see what selling certain lots would make, then submit.", "你也可以先修改上方「卖出单价」(例如填 85) 来实时测算平掉某几笔波段仓能赚多少，确认后再提交。")}
          </div>
        </div>
        <button type="button" style={chipBtn(false)} onClick={onCancel}>
          {L("Back to the list", "返回列表")}
        </button>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: 10,
          marginBottom: 12,
        }}
      >
        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
          {L("Sale date", "卖出日期")}
          <input style={inputStyle} type="date" required value={sellDate} onChange={(e) => setSellDate(e.target.value)} />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
          {L("Time (optional)", "成交时间 (可选)")}
          <input style={inputStyle} type="time" value={sellTime} onChange={(e) => setSellTime(e.target.value)} />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
          <span style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <span>{L("Sale price (USD/share)", "卖出单价 (USD/股)")}</span>
            {livePrice != null ? (
              <>
                <button
                  type="button"
                  onClick={() => setSellPrice(String(livePrice))}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "#81dad3",
                    fontSize: 11,
                    cursor: "pointer",
                    padding: 0,
                    textDecoration: "underline",
                  }}
                >
                  {L("Current", "现价")} {usd(livePrice)}
                </button>
                <button
                  type="button"
                  onClick={() => setSellPrice((livePrice * 1.1).toFixed(2))}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "#918cce",
                    fontSize: 11,
                    cursor: "pointer",
                    padding: 0,
                    textDecoration: "underline",
                  }}
                >
                  {L("+10% test", "+10%测算")}
                </button>
              </>
            ) : null}
          </span>
          <input
            style={inputStyle}
            type="number"
            step="any"
            min="0"
            required
            placeholder={L("e.g. 85.00", "例如 85.00")}
            value={sellPrice}
            onChange={(e) => setSellPrice(e.target.value)}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
          {L("Fee (USD, optional)", "手续费 (USD, 可选)")}
          <input style={inputStyle} type="number" step="any" min="0" placeholder="0" value={sellFee} onChange={(e) => setSellFee(e.target.value)} />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
          {L("FX USD→EUR (optional)", "当日 USD→EUR 汇率 (可选)")}
          <input
            style={inputStyle}
            type="number"
            step="any"
            min="0"
            placeholder={L("auto ECB if blank", "留空按 ECB")}
            value={sellFx}
            onChange={(e) => setSellFx(e.target.value)}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, color: "#bbc0c5" }}>
          {L("Note (optional)", "备注 (可选)")}
          <input style={inputStyle} placeholder={L("e.g. swing take-profit", "如：波段止盈平仓")} value={sellNote} onChange={(e) => setSellNote(e.target.value)} />
        </label>
      </div>

      <div
        style={{
          display: "flex",
          gap: 6,
          alignItems: "center",
          flexWrap: "wrap",
          background: "#23272c",
          border: "1px solid #434b56",
          borderRadius: 10,
          padding: "8px 10px",
          marginBottom: 10,
        }}
      >
        <span style={{ fontSize: 12, color: "#aeb4ba", fontWeight: 600 }}>{L("Quick pick:", "快捷选批：")}</span>
        <button type="button" style={chipBtn(false)} onClick={() => applyStrategy("profitable")}>
          {L("✨ Every lot in profit at this price", "✨ 全选该卖价下盈利批次")}
        </button>
        <span style={{ color: "#6c757f" }}>|</span>
        <input
          type="number"
          step="any"
          min="0"
          placeholder={L("Shares to allocate (optional)", "按股数自动分配 (可选)")}
          value={quickQty}
          onChange={(e) => setQuickQty(e.target.value)}
          style={{ ...inputStyle, width: 150, padding: "4px 8px", fontSize: 12 }}
        />
        <button type="button" style={chipBtn(false)} onClick={() => applyStrategy("lowest")}>
          {L("⚡ Lowest cost first", "⚡ 最低成本优先")}
        </button>
        <button type="button" style={chipBtn(false)} onClick={() => applyStrategy("lifo")}>
          {L("⚡ Newest first (LIFO)", "⚡ 最近买入 (LIFO)")}
        </button>
        <button type="button" style={chipBtn(false)} onClick={() => applyStrategy("fifo")}>
          {L("⚡ Oldest first (FIFO)", "⚡ 最早买入 (FIFO)")}
        </button>
        <button type="button" style={{ ...chipBtn(false), marginLeft: "auto" }} onClick={() => setAllocMap({})}>
          {L("🧹 Clear", "🧹 清空重选")}
        </button>
      </div>

      <div style={{ overflowX: "auto", background: "#23272c", borderRadius: 10, border: "1px solid #434b56" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>
              <th style={th}>{L("Pick", "选择")}</th>
              <th style={th}>{L("Lot / bought", "批次 / 买入日")}</th>
              <th style={th}>{L("Status", "当前状态")}</th>
              <th style={{ ...th, ...right }}>{L("Buy price", "买入成本价")}</th>
              <th style={{ ...th, ...right }}>{L("Shares left", "可平股数")}</th>
              <th style={{ ...th, ...right }}>
                {L("P/L at", "按卖价")} {sPriceNum > 0 ? usd(sPriceNum) : "—"} {L("", "测算盈亏")}
              </th>
              <th style={{ ...th, ...right }}>{L("Shares to sell", "本次平仓股数")}</th>
            </tr>
          </thead>
          <tbody>
            {selectableLots.map(({ lot, avail }) => {
              const rawVal = allocMap[lot.id] ?? "";
              const takeVal = rawVal !== "" ? parseFloat(rawVal) : 0;
              const checked = takeVal > 1e-8;
              const diffPerShare = sPriceNum > 0 ? sPriceNum - lot.unit_cost : null;
              const diffPct = diffPerShare != null && lot.unit_cost > 0 ? (diffPerShare / lot.unit_cost) * 100 : null;
              const rowPnl = diffPerShare != null ? (checked ? takeVal : avail) * diffPerShare : null;
              const remAfter = Math.max(0, avail - (checked ? takeVal : 0));

              return (
                <tr
                  key={lot.id}
                  style={{
                    background: checked ? "#3b1c1f" : diffPerShare != null && diffPerShare > 0 ? "#21392855" : undefined,
                  }}
                >
                  <td style={cell}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => toggleLotCheck(lot.id, avail, e.target.checked)}
                      style={{ width: 16, height: 16, cursor: "pointer" }}
                    />
                  </td>
                  <td style={cell}>
                    <b>#{lot.id}</b> · {lot.trade_date}
                    {txTimeById[lot.id] ? <span style={{ ...muted, fontSize: 11 }}> {txTimeById[lot.id].slice(0, 5)}</span> : null}
                    {lot.note ? <span style={sub}>{lot.note}</span> : null}
                  </td>
                  <td style={cell}>
                    <StatusBadge
                      status={
                        lot.open_qty + (editingTakenByBuyId[lot.id] || 0) < lot.quantity * (lot.split_factor ?? 1) - 1e-7
                          ? "partial"
                          : "open"
                      }
                    />
                  </td>
                  <td style={{ ...cell, ...right }}>
                    <b>{usd(lot.unit_cost)}</b>
                    {exitPlanByBuyId[lot.id]?.tp1_price != null ? (
                      <span style={sub}>
                        TP1 {usd(exitPlanByBuyId[lot.id].tp1_price!)}{" "}
                        <button
                          type="button"
                          onClick={() => setSellPrice(String(exitPlanByBuyId[lot.id].tp1_price!))}
                          style={{
                            border: "none",
                            background: "none",
                            color: "#81dad3",
                            cursor: "pointer",
                            padding: 0,
                            fontSize: 11,
                            textDecoration: "underline",
                          }}
                          title={L("Put this lot's +1.5×ATR swing target into the sale price above", "将该笔 +1.5×ATR 波段目标价填入上方卖出单价")}
                        >
                          {L("Use", "填入")}
                        </button>
                      </span>
                    ) : null}
                  </td>
                  <td style={{ ...cell, ...right }}>
                    <b>{qty(avail)}</b>
                    <span style={sub}>{L("bought", "原买")} {qty(lot.quantity * (lot.split_factor ?? 1))}</span>
                  </td>
                  <td style={{ ...cell, ...right, color: color(rowPnl) }}>
                    {rowPnl != null ? (
                      <>
                        <b>{checked ? signed(rowPnl) : `${L("all", "全平")} ${signed(rowPnl)}`}</b>
                        <span style={{ ...sub, color: color(diffPct) }}>
                          {pct(diffPct)} ({signed(diffPerShare)}/{L("sh", "股")})
                        </span>
                      </>
                    ) : (
                      <span style={muted}>{L("enter a sale price", "填卖价后显示")}</span>
                    )}
                  </td>
                  <td style={{ ...cell, ...right, whiteSpace: "nowrap" }}>
                    <div style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        max={avail}
                        placeholder="0"
                        value={rawVal}
                        onChange={(e) => setLotShareInput(lot.id, e.target.value)}
                        style={{ ...inputStyle, width: 96, textAlign: "right", padding: "4px 7px" }}
                      />
                      <button
                        type="button"
                        style={{ ...chipBtn(false), padding: "3px 7px", fontSize: 11 }}
                        onClick={() => setLotShareInput(lot.id, exactQtyStr(avail))}
                      >
                        {L("All", "全平")}
                      </button>
                      <button
                        type="button"
                        style={{ ...chipBtn(false), padding: "3px 7px", fontSize: 11 }}
                        onClick={() => setLotShareInput(lot.id, exactQtyStr(avail / 2))}
                      >
                        {L("Half", "半仓")}
                      </button>
                    </div>
                    {checked ? (
                      <span style={sub}>
                        {remAfter <= 1e-7
                          ? L("after → ⚪ closed", "卖后 → ⚪ 已结清")
                          : L(`after → 🟡 ${qty(remAfter)} left`, `卖后 → 🟡 剩 ${qty(remAfter)} 股`)}
                      </span>
                    ) : null}
                  </td>
                </tr>
              );
            })}
            {selectableLots.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ ...cell, textAlign: "center", color: "#99a0a8", padding: 20 }}>
                  {L(`No buy lot to sell before the sale date (${sellDate}).`, `该卖出日期 (${sellDate}) 之前没有可平仓的买入批次。`)}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div
        style={{
          background: "#23272c",
          border: "1px solid #79363e",
          borderRadius: 10,
          padding: "10px 14px",
          marginTop: 10,
          marginBottom: 10,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div style={{ fontSize: 13, lineHeight: 1.65 }}>
          <div>
            {L("Picked", "已勾选")} <b>{selectedEntries.length}</b> {L("lots · selling", "笔批次 · 合计卖出")}{" "}
            <b>{qty(totalSelectedQty)} {L("shares", "股")}</b>
            {weightedSelectedCost != null ? (
              <> · {L("weighted buy cost of the picked lots", "所选批次加权买入成本")} <b>{usd(weightedSelectedCost)}</b></>
            ) : null}
            {sPriceNum > 0 && totalSelectedQty > 0 ? (
              <> · {L("net proceeds", "净回笼资金")} <b>{usd(totalSelectedQty * sPriceNum - sFeeNum)}</b></>
            ) : null}
          </div>
          {estSwingProfit != null ? (
            <div>
              🎯 <b>{L("Swing P/L on these lots:", "本单对应批次波段盈亏：")}</b>
              <span style={{ fontSize: 15.5, fontWeight: 800, color: estSwingProfit >= 0 ? UP : DOWN }}>
                {signed(estSwingProfit)} ({pct(estSwingPct)})
              </span>
              {estAvgProfit != null ? (
                <span style={{ color: "#99a0a8", fontSize: 12, marginLeft: 10 }}>
                  [{L("For reference: at the main-table average", "参考：主表总均价")} {usd(holding.avg_cost)} {L("it would book", "口径记账")} {signed(estAvgProfit)}{L("; the average stays unchanged", "，主表总成本维持不变")}]
                </span>
              ) : null}
            </div>
          ) : (
            <div style={muted}>{L("Pick lots above and enter a sale price to see the swing P/L and the new break-even here.", "勾选上方批次并填写卖出单价后，这里会实时显示波段盈亏与新回本价。")}</div>
          )}
          {nextBreakeven !== null || (editSellId == null && totalSelectedQty > 0 && remSharesAfterSell <= 1e-8) ? (
            <div style={{ fontSize: 12, color: "#aeb4ba" }}>
              {L("Left after the sale", "卖后剩余")} <b>{qty(remSharesAfterSell)} {L("shares", "股")}</b>
              {remSharesAfterSell > 1e-8 && nextBreakeven != null ? (
                <> · {L("net break-even", "真实净回本价变化")}: {usd(holding.breakeven_price)} → <b>{usd(nextBreakeven)}</b></>
              ) : (
                L(" · position closed", " · 全部清仓结清")
              )}
            </div>
          ) : null}
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "#bbc0c5", marginTop: 4, cursor: "pointer" }}>
            <input type="checkbox" checked={syncCash} onChange={(e) => setSyncCash(e.target.checked)} />
            {L("Also add net proceeds to available cash", "同时将卖出回笼资金加入可用现金")}
          </label>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" style={ghostButton} onClick={onCancel}>
            {L("Cancel", "取消")}
          </button>
          <button
            type="submit"
            disabled={busy || totalSelectedQty <= 1e-8 || !(sPriceNum > 0)}
            style={{
              background: totalSelectedQty > 1e-8 && sPriceNum > 0 ? "#793d3d" : "#7a838e",
              color: "#e4e5e7",
              border: "none",
              borderRadius: 8,
              padding: "8px 16px",
              fontWeight: 700,
              cursor: totalSelectedQty > 1e-8 && sPriceNum > 0 ? "pointer" : "not-allowed",
            }}
          >
            {busy
              ? L("Submitting…", "提交中…")
              : editSellId
                ? L(`Save the lots (${qty(totalSelectedQty)} shares)`, `保存批次配对 (${qty(totalSelectedQty)} 股)`)
                : L(`Sell ${qty(totalSelectedQty)} shares`, `确认卖出 ${qty(totalSelectedQty)} 股`)}
          </button>
        </div>
      </div>
    </form>
  );
};

export default SellLotTab;
