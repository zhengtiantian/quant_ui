import React from "react";
import type { BuyOrderLot, Holding, LotExitPlan, PortfolioState, SellOrderRecord } from "../../../api/markets";
import { cell, color, iconButton, muted, pct, pill, qty, right, signed, sub, th, usd } from "../format";
import { StatusBadge, chipBtn, useL } from "./shared";

interface LotListTabProps {
  symbol: string;
  holding: Holding;
  state: PortfolioState;
  buyOrders: BuyOrderLot[];
  sellOrders: SellOrderRecord[];
  activeOrders: BuyOrderLot[];
  profitableOrders: BuyOrderLot[];
  closedCount: number;
  livePrice: number | null;
  exitPlanByBuyId: Record<number, LotExitPlan>;
  onEditBuy: (b: BuyOrderLot) => void;
  onDeleteOrder: (id: number, desc: string) => void;
  onSellLot: (b: BuyOrderLot, targetPrice?: number | null) => void;
  onEditSell: (s: SellOrderRecord) => void;
}

const LotListTab: React.FC<LotListTabProps> = ({
  symbol,
  holding,
  state,
  buyOrders,
  sellOrders,
  activeOrders,
  profitableOrders,
  closedCount,
  livePrice,
  exitPlanByBuyId,
  onEditBuy,
  onDeleteOrder,
  onSellLot,
  onEditSell,
}) => {
  const L = useL();
  const [statusFilter, setStatusFilter] = React.useState<"all" | "active" | "profitable" | "closed">("all");
  const [sortBy, setSortBy] = React.useState<"date_desc" | "cost_asc">("date_desc");
  const [basisView, setBasisView] = React.useState<"swing" | "fifo">("swing");

  // What-If Subset Simulator state
  const [simMode, setSimMode] = React.useState(false);
  const [simChecked, setSimChecked] = React.useState<Record<number, boolean>>({});

  const txTimeById = React.useMemo(
    () => Object.fromEntries(state.transactions.map((t) => [t.id, (t.trade_time || "").trim()])),
    [state.transactions],
  );

  const resetSimDefaults = React.useCallback(() => {
    const next: Record<number, boolean> = {};
    for (const b of buyOrders) {
      const oq = basisView === "swing" ? b.open_qty : b.fifo_open_qty;
      if (oq > 1e-8) next[b.id] = true;
    }
    setSimChecked(next);
  }, [buyOrders, basisView]);

  const toggleSimMode = () => {
    if (!simMode) {
      resetSimDefaults();
    }
    setSimMode((v) => !v);
  };

  const displayedBuyOrders = buyOrders
    .filter((b) => {
      const st = basisView === "swing" ? b.status : b.fifo_status;
      const oq = basisView === "swing" ? b.open_qty : b.fifo_open_qty;
      if (statusFilter === "active") return st !== "closed";
      if (statusFilter === "closed") return st === "closed";
      if (statusFilter === "profitable") {
        return oq > 1e-8 && livePrice != null && livePrice > b.unit_cost + 1e-6;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "cost_asc") {
        return a.unit_cost - b.unit_cost || b.id - a.id;
      }
      return a.trade_date === b.trade_date ? b.id - a.id : a.trade_date.localeCompare(b.trade_date);
    });

  // Compute What-If subset metrics
  let simQty = 0;
  let simCost = 0;
  let simCount = 0;
  if (simMode) {
    for (const b of buyOrders) {
      const oq = basisView === "swing" ? b.open_qty : b.fifo_open_qty;
      if (oq > 1e-8 && simChecked[b.id]) {
        simQty += oq;
        simCost += oq * b.unit_cost;
        simCount += 1;
      }
    }
  }
  const simAvg = simQty > 1e-8 ? simCost / simQty : null;
  const fullRefAvg = basisView === "swing" ? (holding.open_lots_avg ?? holding.avg_cost) : holding.fifo_avg_cost;
  const simUnrealized = simQty > 1e-8 && livePrice != null ? simQty * livePrice - simCost : null;
  const simUnrealizedPct = simUnrealized != null && simCost > 1e-8 ? (simUnrealized / simCost) * 100 : null;

  return (
    <div>
      {/* Filter & View Bar */}
      <div
        style={{
          display: "flex",
          gap: 6,
          alignItems: "center",
          flexWrap: "wrap",
          marginBottom: 10,
        }}
      >
        <button type="button" style={chipBtn(statusFilter === "all")} onClick={() => setStatusFilter("all")}>
          {L("All buys", "全部买入")} ({buyOrders.length})
        </button>
        <button type="button" style={chipBtn(statusFilter === "active")} onClick={() => setStatusFilter("active")}>
          🟢 {L("Open", "未结清")} ({activeOrders.length})
        </button>
        <button type="button" style={chipBtn(statusFilter === "profitable")} onClick={() => setStatusFilter("profitable")}>
          ✨ {L("In profit", "当前浮盈")} ({profitableOrders.length})
        </button>
        <button type="button" style={chipBtn(statusFilter === "closed")} onClick={() => setStatusFilter("closed")}>
          ⚪ {L("Closed", "已结清")} ({closedCount})
        </button>

        <span style={{ width: 6 }} />
        <button
          type="button"
          style={chipBtn(sortBy === "date_desc")}
          onClick={() => setSortBy(sortBy === "date_desc" ? "cost_asc" : "date_desc")}
          title={L("Click to change the order", "点击切换排序方式")}
        >
          {sortBy === "date_desc" ? L("Order: newest first ⇅", "排序: 最新买入优先 ⇅") : L("Order: lowest cost first ⇅", "排序: 最低成本优先 ⇅")}
        </button>

        <button
          type="button"
          style={chipBtn(simMode)}
          onClick={toggleSimMode}
          title={L("Pick any subset of open lots to check combined average cost and P/L without changing the ledger", "自由勾选/剔除部分买入批次，实时试算假定剔除后的均价与总盈亏（只读试算）")}
        >
          {L("🧮 Simulate subset", "🧮 批次剔除试算")}
        </button>

        <div style={{ marginLeft: "auto", display: "inline-flex", gap: 4 }}>
          <button
            type="button"
            style={chipBtn(basisView === "swing")}
            onClick={() => setBasisView("swing")}
            title={L("Each lot's status by the lots you chose for each sale", "按你手动指定的波段平仓配对显示每笔状态")}
          >
            {L("🎯 By chosen lots", "🎯 波段配对状态")}
          </button>
          <button
            type="button"
            style={chipBtn(basisView === "fifo")}
            onClick={() => setBasisView("fifo")}
            title={L("Each lot's status when sales are matched strictly first in, first out (FIFO)", "查看严格按爱尔兰税法 FIFO (先进先出) 抵消时每笔订单的状态")}
          >
            {L("🧾 FIFO status", "🧾 税法 FIFO 状态")}
          </button>
        </div>
      </div>

      {/* What-If Simulator Bar */}
      {simMode ? (
        <div
          style={{
            background: "#1c2633",
            border: "1px solid #41688a",
            borderRadius: 10,
            padding: "9px 12px",
            marginBottom: 10,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
            fontSize: 12.6,
          }}
        >
          <div>
            <b>{L("🧮 Subset What-If (read-only):", "🧮 批次子集试算（只读）：")}</b>{" "}
            {simCount > 0 ? (
              <>
                <b>{simCount}</b> {L("lots ·", "笔 ·")} <b>{qty(simQty)} {L("sh", "股")}</b> · {L("Cost", "总投入")} <b>{usd(simCost)}</b> ·{" "}
                {L("Subset avg", "试算均价")} <b style={{ color: "#81dad3" }}>{usd(simAvg)}</b>
                {simAvg != null && fullRefAvg != null ? (
                  <span style={{ color: color(fullRefAvg - simAvg), marginLeft: 5 }}>
                    ({L("vs full", "对比全持仓")} {signed(simAvg - fullRefAvg)})
                  </span>
                ) : null}
                {simUnrealized != null ? (
                  <>
                    {" "}· {L("Unrealized", "试算浮盈亏")}{" "}
                    <b style={{ color: color(simUnrealized) }}>
                      {signed(simUnrealized)} ({pct(simUnrealizedPct)})
                    </b>
                  </>
                ) : null}
              </>
            ) : (
              <span style={muted}>{L("Tick open lots below to simulate their average cost.", "在下方勾选任意未结清批次即可实时算出组合均价。")}</span>
            )}
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" style={chipBtn(false)} onClick={resetSimDefaults}>
              {L("Check all open", "全选未结清")}
            </button>
            <button type="button" style={chipBtn(false)} onClick={() => setSimChecked({})}>
              {L("Uncheck all", "全不选")}
            </button>
          </div>
        </div>
      ) : null}

      {/* Buy Orders Table */}
      <div style={{ overflowX: "auto", border: "1px solid #434b56", borderRadius: 10 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.2 }}>
          <thead>
            <tr>
              {simMode ? <th style={th}>{L("Sim", "试算")}</th> : null}
              <th style={th}>{L("Order / bought", "订单 / 买入日期")}</th>
              <th style={th}>{L("Status", "状态")}</th>
              <th style={{ ...th, ...right }}>{L("Buy price", "买入成本价")}</th>
              <th style={{ ...th, ...right }}>{L("Left / bought", "剩余 / 买入股数")}</th>
              <th style={{ ...th, ...right }}>{L("Open P/L (at current price)", "单笔独立浮盈亏 (按现价)")}</th>
              <th style={{ ...th, ...right }}>{L("Swing target (ATR)", "波段目标 (ATR)")}</th>
              <th style={{ ...th, ...right }}>{L("Realised swing P/L", "已结清波段盈亏")}</th>
              <th style={{ ...th, ...right }}>{L("Actions", "操作")}</th>
            </tr>
          </thead>
          <tbody>
            {displayedBuyOrders.map((b) => {
              const st = basisView === "swing" ? b.status : b.fifo_status;
              const oq = basisView === "swing" ? b.open_qty : b.fifo_open_qty;
              const cq = basisView === "swing" ? b.closed_qty : b.fifo_closed_qty;
              const rpnl = basisView === "swing" ? b.realized_pnl : b.fifo_realized_pnl;
              const openPnl = oq > 1e-8 && livePrice != null ? oq * (livePrice - b.unit_cost) : null;
              const openPct = openPnl != null && b.unit_cost > 0 ? ((livePrice! - b.unit_cost) / b.unit_cost) * 100 : null;
              const isProf = openPnl != null && openPnl > 0.01;
              const origAdjustedQty = b.quantity * (b.split_factor ?? 1);

              return (
                <tr
                  key={b.id}
                  style={{
                    opacity: st === "closed" ? 0.68 : 1,
                    background: isProf ? "#21392866" : undefined,
                  }}
                >
                  {simMode ? (
                    <td style={cell}>
                      {oq > 1e-8 ? (
                        <input
                          type="checkbox"
                          checked={Boolean(simChecked[b.id])}
                          onChange={(e) => setSimChecked((prev) => ({ ...prev, [b.id]: e.target.checked }))}
                          style={{ width: 15, height: 15, cursor: "pointer" }}
                        />
                      ) : (
                        <span style={muted}>—</span>
                      )}
                    </td>
                  ) : null}
                  <td style={cell}>
                    <b>#{b.id}</b> · {b.trade_date}
                    {txTimeById[b.id] ? <span style={{ ...muted, fontSize: 11 }}> {txTimeById[b.id].slice(0, 5)}</span> : null}
                    {(b.split_factor ?? 1) !== 1 ? (
                      <span style={{ ...pill("#b59bf0"), marginLeft: 5, fontSize: 10.5 }}>×{b.split_factor} split</span>
                    ) : null}
                    {b.note ? <span style={sub}>{b.note}</span> : null}
                  </td>
                  <td style={cell}>
                    <StatusBadge status={st} />
                    {st === "partial" ? <span style={sub}>{L("sold", "已平")} {qty(cq)} {L("sh", "股")}</span> : null}
                  </td>
                  <td style={{ ...cell, ...right }}>
                    <b>{usd(b.unit_cost)}</b>
                    {b.fee > 0 ? <span style={sub}>{L("fee", "含费")} {usd(b.fee)}</span> : null}
                  </td>
                  <td style={{ ...cell, ...right }}>
                    <b>{qty(oq)}</b> <span style={{ color: "#99a0a8" }}>/ {qty(origAdjustedQty)}</span>
                    {oq > 1e-8 ? <span style={sub}>{L("cost", "成本")} {usd(oq * b.unit_cost)}</span> : null}
                  </td>
                  <td style={{ ...cell, ...right, color: color(openPnl) }}>
                    {openPnl != null ? (
                      <>
                        <b>{signed(openPnl)}</b>
                        <span style={{ ...sub, color: color(openPct) }}>
                          {pct(openPct)} {isProf ? L("· ✨ can take profit", "· ✨ 可止盈") : ""}
                        </span>
                      </>
                    ) : (
                      <span style={muted}>—</span>
                    )}
                  </td>
                  <td style={{ ...cell, ...right }}>
                    {(() => {
                      const pl = oq > 1e-8 ? exitPlanByBuyId[b.id] : undefined;
                      if (!pl || pl.tp1_price == null) return <span style={muted}>—</span>;
                      const hit = pl.status_code === "hit_tp1" || pl.status_code === "hit_tp2";
                      return (
                        <div title={pl.advice_zh}>
                          <span
                            style={{
                              fontWeight: 700,
                              color: hit ? "#84d6a3" : "#81dad3",
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            TP1 {usd(pl.tp1_price)}
                          </span>
                          {pl.tp1_gain_usd != null ? (
                            <span style={{ fontSize: 11.5, color: "#84d6a3", marginLeft: 4 }}>
                              (+{usd(pl.tp1_gain_usd)})
                            </span>
                          ) : null}
                          <span style={sub}>
                            TP2 {pl.tp2_price != null ? usd(pl.tp2_price) : "—"}
                            {pl.trail_stop_price != null ? ` · 🛡 ${L("stop", "保护")} ${usd(pl.trail_stop_price)}` : ""}
                          </span>
                        </div>
                      );
                    })()}
                  </td>
                  <td style={{ ...cell, ...right, color: cq > 1e-8 ? color(rpnl) : undefined }}>
                    {cq > 1e-8 ? (
                      <>
                        <b>{signed(rpnl)}</b>
                        {basisView === "swing" && b.matches.length > 0 ? (
                          <span style={sub}>
                            {b.matches
                              .map((m) => `${m.trade_date.slice(5)} @${usd(m.sell_price)}×${qty(m.quantity)}`)
                              .join(" · ")}
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <span style={muted}>—</span>
                    )}
                  </td>
                  <td style={{ ...cell, ...right, whiteSpace: "nowrap" }}>
                    {b.open_qty > 1e-8 && exitPlanByBuyId[b.id]?.recommended_price != null ? (
                      <button
                        type="button"
                        onClick={() => onSellLot(b, exitPlanByBuyId[b.id].recommended_price)}
                        style={{
                          background: "#213933",
                          color: "#81dad3",
                          border: "1px solid #3d7a6e",
                          borderRadius: 7,
                          padding: "2px 7px",
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: "pointer",
                          marginRight: 4,
                        }}
                        title={L(`P/L of selling this lot at its swing target ${usd(exitPlanByBuyId[b.id].recommended_price!)}`, `按本批波段目标价 ${usd(exitPlanByBuyId[b.id].recommended_price!)} 测算独立平仓盈亏`)}
                      >
                        {L("🎯 Test target", "🎯 目标测算")}
                      </button>
                    ) : null}
                    {b.open_qty > 1e-8 ? (
                      <button
                        type="button"
                        onClick={() => onSellLot(b)}
                        style={{
                          background: isProf ? "#317249" : "#3b1c1f",
                          color: isProf ? "#e4e5e7" : "#dd7e95",
                          border: `1px solid ${isProf ? "#84d6a3" : "#492429"}`,
                          borderRadius: 7,
                          padding: "2px 8px",
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: "pointer",
                          marginRight: 4,
                        }}
                        title={L("Go to the sale with this lot picked (at the current price)", "直接进入卖出页并默认勾选此笔批次（按现价）")}
                      >
                        {L("Sell this", "平这笔")}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      style={iconButton}
                      title={L("Edit this buy", "编辑这笔买入")}
                      onClick={() => onEditBuy(b)}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      style={iconButton}
                      title={L("Delete this buy", "删除这笔买入")}
                      onClick={() =>
                        void onDeleteOrder(
                          b.id,
                          L(`#${b.id} ${b.trade_date} buy ${qty(b.quantity)} ${symbol} @ ${usd(b.price)}`, `#${b.id} ${b.trade_date} 买入 ${qty(b.quantity)} 股 ${symbol} @ ${usd(b.price)}`),
                        )
                      }
                    >
                      🗑
                    </button>
                  </td>
                </tr>
              );
            })}
            {displayedBuyOrders.length === 0 ? (
              <tr>
                <td colSpan={simMode ? 9 : 8} style={{ ...cell, textAlign: "center", color: "#99a0a8", padding: 20 }}>
                  {L("No buy order matches this filter.", "当前筛选条件下没有匹配的买入订单。")}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {/* Sell History & Matched Lots Section */}
      {sellOrders.length > 0 ? (
        <div style={{ marginTop: 14 }}>
          <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 6, color: "#bbc0c5" }}>
            {L("📤 Sales and the lots they closed", "📤 已卖出记录与平仓配对明细")} ({sellOrders.length})
          </div>
          <div style={{ overflowX: "auto", border: "1px solid #434b56", borderRadius: 10 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.8 }}>
              <thead>
                <tr>
                  <th style={th}>{L("Sale / date", "卖出单 / 日期")}</th>
                  <th style={{ ...th, ...right }}>{L("Shares / price", "卖出股数 / 成交价")}</th>
                  <th style={th}>{L("Buy lots closed", "平掉的买入批次")}</th>
                  <th style={{ ...th, ...right }}>{L("Swing P/L", "波段盈亏")}</th>
                  <th style={{ ...th, ...right }}>{L("At the average", "总均价口径")}</th>
                  <th style={{ ...th, ...right }}>{L("Actions", "操作")}</th>
                </tr>
              </thead>
              <tbody>
                {sellOrders.map((s) => (
                  <tr key={s.id}>
                    <td style={cell}>
                      <b>#{s.id}</b> · {s.trade_date}
                      {txTimeById[s.id] ? <span style={{ ...muted, fontSize: 11 }}> {txTimeById[s.id].slice(0, 5)}</span> : null}
                      {s.note ? <span style={sub}>{s.note}</span> : null}
                    </td>
                    <td style={{ ...cell, ...right }}>
                      <b>{qty(s.quantity)}</b> @ {usd(s.price)}
                      <span style={sub}>{L("proceeds", "回笼")} {usd(s.quantity * s.price - s.fee)}</span>
                    </td>
                    <td style={cell}>
                      <span style={{ ...pill(s.lot_allocations ? "#a17edd" : "#99a0a8"), marginRight: 6 }}>
                        {s.lot_allocations ? L("🎯 Chosen lots", "🎯 手动选批") : L("⚙️ FIFO (default)", "⚙️ 默认FIFO")}
                      </span>
                      <span style={{ fontSize: 12, color: "#bbc0c5" }}>
                        {s.matched_lots
                          .map((m) => `#${m.buy_id} (${usd(m.unit_cost)}×${qty(m.quantity)}${L("", "股")})`)
                          .join(" + ")}
                      </span>
                    </td>
                    <td style={{ ...cell, ...right, color: color(s.swing_profit) }}>
                      <b>{signed(s.swing_profit)}</b>
                      <span style={sub}>{L("lot cost", "对应成本")} {usd(s.swing_unit_cost)}</span>
                    </td>
                    <td style={{ ...cell, ...right, color: color(s.profit) }}>
                      {signed(s.profit)}
                      <span style={sub}>{L("average", "均价")} {usd(s.avg_cost)}</span>
                    </td>
                    <td style={{ ...cell, ...right, whiteSpace: "nowrap" }}>
                      <button
                        type="button"
                        onClick={() => onEditSell(s)}
                        style={{ ...chipBtn(false), padding: "2px 8px", fontSize: 11.5, marginRight: 4 }}
                        title={L("Choose again which buy lots this sale closed", "重新指定这笔卖出平掉哪几笔买入订单")}
                      >
                        {L("🎯 Re-pair lots", "🎯 改配批次")}
                      </button>
                      <button
                        type="button"
                        style={iconButton}
                        title={L("Delete this sale (its lots open again)", "删除这笔卖出 (释放已平仓批次)")}
                        onClick={() =>
                          void onDeleteOrder(
                            s.id,
                            L(`#${s.id} ${s.trade_date} sell ${qty(s.quantity)} ${symbol} @ ${usd(s.price)}`, `#${s.id} ${s.trade_date} 卖出 ${qty(s.quantity)} 股 ${symbol} @ ${usd(s.price)}`),
                          )
                        }
                      >
                        🗑
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default LotListTab;
