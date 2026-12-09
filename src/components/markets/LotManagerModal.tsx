import React from "react";
import { deleteTransaction, fetchLotAdvice } from "../../api/markets";
import type {
  BuyOrderLot,
  Holding,
  LotAdviceResponse,
  LotExitPlan,
  PortfolioState,
  SellOrderRecord,
} from "../../api/markets";
import {
  DOWN,
  SESSION_COLOR,
  SESSION_LABEL,
  UP,
  color,
  ghostButton,
  iconButton,
  muted,
  panel,
  pct,
  pill,
  qty,
  shortName,
  signed,
  usd,
} from "./format";
import BuyLotTab from "./lots/BuyLotTab";
import LotListTab from "./lots/LotListTab";
import SellLotTab from "./lots/SellLotTab";
import { tabBtn, useL } from "./lots/shared";

/** Button rendered on every row in the Holdings table to open that stock's order/lot manager modal. */
export const StockLotButton: React.FC<{
  holding: Holding;
  onOpen: (symbol: string) => void;
}> = ({ holding, onOpen }) => {
  const L = useL();
  const orders = holding.buy_orders || [];
  const active = orders.filter((b) => b.status !== "closed");
  const profitable = active.filter((b) => (b.open_pnl ?? 0) > 0.01);
  const profSum = profitable.reduce((acc, b) => acc + (b.open_pnl ?? 0), 0);
  const lowest = active.length
    ? active.reduce((minB, b) => (b.unit_cost < minB.unit_cost ? b : minB), active[0])
    : null;

  const hasProf = profitable.length > 0;
  const label =
    orders.length > active.length
      ? L(`📦 Lots (${active.length}/${orders.length})`, `📦 批次 (${active.length}/${orders.length})`)
      : L(`📦 Lots (${active.length})`, `📦 批次 (${active.length}笔)`);

  let hint = "";
  let hintPct: number | null = null;
  if (hasProf) {
    hint = L(`🟢 ${profitable.length} in profit ${signed(profSum)}`, `🟢 ${profitable.length}笔浮盈 ${signed(profSum)}`);
  } else if (lowest) {
    hint = `${L("Lowest", "最低")} ${usd(lowest.unit_cost)}`;
    hintPct = lowest.open_pnl_pct ?? null;
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      style={{ display: "inline-flex", flexDirection: "column", alignItems: "flex-start", gap: 2 }}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpen(holding.symbol);
        }}
        title={L(`Open ${holding.symbol}'s lots: order status and choosing lots to sell`, `打开 ${holding.symbol} 的订单状态与波段选批平仓窗口`)}
        style={{
          background: hasProf ? "#213928" : "#1d243c",
          color: hasProf ? "#84d6a3" : "#918cce",
          border: `1px solid ${hasProf ? "#62d08a" : "#02186f"}`,
          borderRadius: 8,
          padding: "3px 9px",
          fontSize: 12,
          fontWeight: 700,
          cursor: "pointer",
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </button>
      {hint ? (
        <span
          onClick={(e) => {
            e.stopPropagation();
            onOpen(holding.symbol);
          }}
          style={{
            fontSize: 11,
            color: hasProf ? "#84d6a3" : "#99a0a8",
            fontWeight: hasProf ? 600 : 400,
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          {hint}
        </span>
      ) : null}
      {hintPct != null ? (
        <span style={{ fontSize: 11, color: hintPct >= 0 ? UP : DOWN, whiteSpace: "nowrap" }}>{pct(hintPct)}</span>
      ) : null}
    </div>
  );
};

export interface LotManagerModalProps {
  symbol: string;
  state: PortfolioState;
  initialEditSellId?: number | null;
  onClose: () => void;
  onSaved: (state: PortfolioState, msg: string) => void;
  onOpenChart?: (symbol: string) => void;
}

const LotManagerModal: React.FC<LotManagerModalProps> = ({
  symbol,
  state,
  initialEditSellId = null,
  onClose,
  onSaved,
  onOpenChart,
}) => {
  const L = useL();
  const holding: Holding | undefined =
    state.holdings.find((h) => h.symbol === symbol) || state.closed.find((c) => c.symbol === symbol);
  const livePrice = holding?.quote?.price ?? null;

  const [tab, setTab] = React.useState<"list" | "buy" | "sell">(() => (initialEditSellId != null ? "sell" : "list"));
  const [errMsg, setErrMsg] = React.useState<string | null>(null);
  const [okMsg, setOkMsg] = React.useState<string | null>(null);

  const [editBuyLot, setEditBuyLot] = React.useState<BuyOrderLot | null>(null);
  const [editSellId, setEditSellId] = React.useState<number | null>(initialEditSellId);
  const [preselectBuy, setPreselectBuy] = React.useState<BuyOrderLot | null>(null);
  const [targetSellPrice, setTargetSellPrice] = React.useState<number | null>(null);
  const [evalBuyPrice, setEvalBuyPrice] = React.useState<string>("");

  const [lotAdvice, setLotAdvice] = React.useState<LotAdviceResponse | null>(null);
  const [lotAdviceLoading, setLotAdviceLoading] = React.useState(false);

  const evalBuyParam = tab === "buy" && editBuyLot == null && evalBuyPrice ? evalBuyPrice : undefined;

  React.useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(
      () => {
        setLotAdviceLoading(true);
        fetchLotAdvice(symbol, evalBuyParam)
          .then((res) => {
            if (!cancelled) setLotAdvice(res);
          })
          .catch(() => {
            // non-blocking advisory
          })
          .finally(() => {
            if (!cancelled) setLotAdviceLoading(false);
          });
      },
      tab === "buy" ? 200 : 0,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [symbol, evalBuyParam, tab, state.holdings]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const flashOk = (m: string) => {
    setOkMsg(m);
    window.setTimeout(() => setOkMsg((cur) => (cur === m ? null : cur)), 3500);
  };

  if (!holding) {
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
        }}
      >
        <div style={{ ...panel, width: "min(480px, 94vw)", marginBottom: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <b>{symbol}</b>
            <button type="button" style={iconButton} onClick={onClose}>
              ✕
            </button>
          </div>
          <div style={{ ...muted, marginTop: 12 }}>{L("No holding or past trades found for this stock.", "未找到该股票的持仓或历史交易记录。")}</div>
        </div>
      </div>
    );
  }

  const buyOrders: BuyOrderLot[] = holding.buy_orders || [];
  const sellOrders: SellOrderRecord[] = [...(holding.sell_orders || [])].sort((a, b) =>
    a.trade_date === b.trade_date ? b.id - a.id : b.trade_date.localeCompare(a.trade_date),
  );

  const openCount = buyOrders.filter((b) => b.status === "open").length;
  const partialCount = buyOrders.filter((b) => b.status === "partial").length;
  const closedCount = buyOrders.filter((b) => b.status === "closed").length;
  const activeOrders = buyOrders.filter((b) => b.status !== "closed");
  const profitableOrders = activeOrders.filter((b) => (b.open_pnl ?? 0) > 0.01);
  const profitableSum = profitableOrders.reduce((acc, b) => acc + (b.open_pnl ?? 0), 0);

  const exitPlanByBuyId: Record<number, LotExitPlan> = {};
  for (const pl of lotAdvice?.lot_exit_plans || []) {
    exitPlanByBuyId[pl.buy_id] = pl;
  }

  const openNewBuyTab = () => {
    setErrMsg(null);
    setEditBuyLot(null);
    setTab("buy");
  };

  const openEditBuyTab = (b: BuyOrderLot) => {
    setErrMsg(null);
    setEditBuyLot(b);
    setTab("buy");
  };

  const openNewSellTab = (preselect?: BuyOrderLot, targetPrice?: number | null) => {
    setErrMsg(null);
    setEditSellId(null);
    setPreselectBuy(preselect || null);
    setTargetSellPrice(targetPrice ?? null);
    setTab("sell");
  };

  const openEditSellTab = (s: SellOrderRecord) => {
    setErrMsg(null);
    setPreselectBuy(null);
    setTargetSellPrice(null);
    setEditSellId(s.id);
    setTab("sell");
  };

  const handleDeleteOrder = async (id: number, desc: string) => {
    if (!window.confirm(`${L("Delete this record?", "确认删除这笔记录吗？")}\n${desc}`)) return;
    setErrMsg(null);
    try {
      const r = await deleteTransaction(id);
      onSaved(r.state, L(`Deleted record #${id}`, `已删除记录 #${id}`));
      flashOk(L(`Deleted record #${id}`, `已删除记录 #${id}`));
    } catch (e) {
      setErrMsg((e as Error).message);
    }
  };

  const q = holding.quote || {};
  const ref = q.ref_price ?? q.prev_close;
  const chg = q.price != null && ref ? q.price - ref : null;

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
        padding: "12px",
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
        {/* Top Modal Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
            borderBottom: "1px solid #434b56",
            paddingBottom: 10,
            marginBottom: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 20, fontWeight: 800, color: "#d6d9dc" }}>📦 {symbol} {L("lots and swing orders", "批次与波段订单簿")}</span>
            <span style={muted}>{shortName(q.name)}</span>
            {q.price != null ? <b style={{ fontSize: 17 }}>{usd(q.price)}</b> : null}
            {chg != null && ref ? (
              <span style={{ color: color(chg), fontSize: 13, fontWeight: 600 }}>
                {signed(chg)} ({pct((chg / ref) * 100)})
              </span>
            ) : null}
            {q.session ? <span style={pill(SESSION_COLOR[q.session] || "#99a0a8")}>{SESSION_LABEL[q.session]}</span> : null}
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {onOpenChart ? (
              <button
                type="button"
                style={{ ...ghostButton, padding: "4px 10px", fontSize: 12.5, borderRadius: 8 }}
                onClick={() => {
                  onClose();
                  onOpenChart(symbol);
                }}
              >
                {L("📈 Chart", "📈 K线图")}
              </button>
            ) : null}
            <button
              type="button"
              style={{ ...iconButton, fontSize: 14, padding: "4px 10px" }}
              onClick={onClose}
              title={L("Close (Esc)", "关闭 (Esc)")}
            >
              {L("✕ Close", "✕ 关闭")}
            </button>
          </div>
        </div>

        {/* 4 Summary Mini KPIs */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(205px, 1fr))",
            gap: 10,
            marginBottom: 12,
          }}
        >
          <div style={{ background: "#252a30", border: "1px solid #434b56", borderRadius: 10, padding: "9px 12px" }}>
            <div style={{ fontSize: 11.5, color: "#99a0a8" }}>{L("Shares held / lot status", "当前总持仓 / 批次状态")}</div>
            <div style={{ fontSize: 17, fontWeight: 800, margin: "2px 0", fontVariantNumeric: "tabular-nums" }}>
              {qty(holding.quantity)} {L("shares", "股")}
            </div>
            <div style={{ fontSize: 11.5, color: "#aeb4ba" }}>
              🟢 {openCount} {L("open", "持仓")} · 🟡 {partialCount} {L("partly sold", "部分平")} · ⚪ {closedCount} {L("closed", "结清")}
            </div>
          </div>

          <div style={{ background: "#252a30", border: "1px solid #434b56", borderRadius: 10, padding: "9px 12px" }}>
            <div
              style={{ fontSize: 11.5, color: "#99a0a8" }}
              title={L("Open-lot average = weighted buy price of the lots still open; net break-even = (total bought - total sold - dividends) ÷ shares left", "未平批次均价 = 当前未结清批次的加权买入价；净回本价 = (累计买入总额 - 累计卖出回笼 - 分红) ÷ 当前剩余股数")}
            >
              {L("Open-lot average / net break-even", "未平批次均价 / 真实净回本价")}
            </div>
            <div style={{ fontSize: 17, fontWeight: 800, margin: "2px 0", fontVariantNumeric: "tabular-nums" }}>
              {usd(holding.open_lots_avg)}
              <span style={{ fontSize: 12.5, fontWeight: 600, color: "#99a0a8" }}>
                {" "}
                / {L("break-even", "回本")}{" "}
                {holding.raw_breakeven_price != null && holding.raw_breakeven_price <= 0
                  ? L("$0 (all profit)", "$0 (纯利润仓)")
                  : usd(holding.breakeven_price)}
              </span>
            </div>
            <div style={{ fontSize: 11.5, color: "#aeb4ba" }}>{L("Every profitable swing lowers the net break-even", "每做一笔盈利波段都会拉低真实净回本价")}</div>
          </div>

          <div style={{ background: "#252a30", border: "1px solid #434b56", borderRadius: 10, padding: "9px 12px" }}>
            <div style={{ fontSize: 11.5, color: "#99a0a8" }}>{L("Realised swing P/L (chosen lots)", "波段已结清盈亏 (按选定批次)")}</div>
            <div
              style={{
                fontSize: 17,
                fontWeight: 800,
                margin: "2px 0",
                color: color(holding.swing_realized ?? 0),
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {signed(holding.swing_realized ?? 0)}
            </div>
            <div style={{ fontSize: 11.5, color: profitableOrders.length > 0 ? UP : "#99a0a8" }}>
              {profitableOrders.length > 0
                ? L(`🟢 ${profitableOrders.length} lots in profit (${signed(profitableSum)})`, `🟢 当前有 ${profitableOrders.length} 笔浮盈 (${signed(profitableSum)})`)
                : L("No lot is in profit now", "当前暂无单笔浮盈批次")}
            </div>
          </div>

          <div style={{ background: "#252a30", border: "1px solid #434b56", borderRadius: 10, padding: "9px 12px" }}>
            <div style={{ fontSize: 11.5, color: "#99a0a8" }}>{L("Average cost on the main table (unchanged)", "主表总成本 (保持不变)")}</div>
            <div style={{ fontSize: 17, fontWeight: 800, margin: "2px 0", fontVariantNumeric: "tabular-nums" }}>
              Mine {usd(holding.avg_cost)}
            </div>
            <div style={{ fontSize: 11.5, color: "#aeb4ba" }}>
              FIFO {usd(holding.fifo_avg_cost)} · {L("selling chosen lots leaves the average unchanged", "选批卖出不影响总成本")}
            </div>
          </div>
        </div>

        {/* Action Mode Tabs */}
        <div
          style={{
            display: "flex",
            gap: 8,
            alignItems: "center",
            flexWrap: "wrap",
            marginBottom: 12,
          }}
        >
          <button
            type="button"
            style={tabBtn(tab === "list", "#d6d9dc")}
            onClick={() => {
              setErrMsg(null);
              setTab("list");
            }}
          >
            {L("📋 Orders and status", "📋 订单与状态明细")} ({buyOrders.length})
          </button>
          <button type="button" style={tabBtn(tab === "buy", "#84d6a3")} onClick={openNewBuyTab}>
            {tab === "buy" && editBuyLot ? L(`✎ Edit buy #${editBuyLot.id}`, `✎ 编辑买入 #${editBuyLot.id}`) : L("➕ Record a buy", "➕ 记一笔买入 (Buy)")}
          </button>
          <button
            type="button"
            style={tabBtn(tab === "sell", "#d88383")}
            onClick={() => openNewSellTab()}
            disabled={activeOrders.length === 0 && editSellId == null}
          >
            {tab === "sell" && editSellId ? L(`🎯 Re-pair sale #${editSellId}`, `🎯 改配卖出 #${editSellId}`) : L("💰 Sell chosen lots", "💰 选批次卖出 (Sell)")}
          </button>

          {okMsg ? (
            <span
              style={{
                marginLeft: "auto",
                fontSize: 12.5,
                fontWeight: 700,
                color: "#84d6a3",
                background: "#213928",
                border: "1px solid #437f59",
                borderRadius: 8,
                padding: "4px 10px",
              }}
            >
              ✓ {okMsg}
            </span>
          ) : null}
        </div>

        {/* Risk engine summary strip */}
        {lotAdvice && lotAdvice.stats.atr14 != null ? (
          <div
            style={{
              background: "#252a30",
              border: "1px solid #434b56",
              borderRadius: 10,
              padding: "7px 12px",
              marginBottom: 12,
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
              fontSize: 12.2,
              color: "#bbc0c5",
            }}
          >
            <span style={{ fontWeight: 700, color: "#d6d9dc" }}>{L("⚡ Swing risk check", "⚡ 波段风控引擎")}</span>
            <span style={pill("#81dad3")}>
              ATR(14) {usd(lotAdvice.stats.atr14)}{" "}
              {lotAdvice.stats.atr14_pct != null ? `(${lotAdvice.stats.atr14_pct.toFixed(1)}%)` : ""}
            </span>
            {lotAdvice.stats.rsi14 != null ? (
              <span
                style={pill(
                  lotAdvice.stats.rsi14 < 30 ? "#e1a67a" : lotAdvice.stats.rsi14 > 70 ? "#dd7e95" : "#aeb4ba",
                )}
              >
                RSI(14) {lotAdvice.stats.rsi14.toFixed(1)}
                {lotAdvice.stats.rsi14 < 30 ? L(" · oversold", " · 超卖") : lotAdvice.stats.rsi14 > 70 ? L(" · overbought", " · 超买") : ""}
              </span>
            ) : null}
            <span style={pill(lotAdvice.stats.stabilized ? "#84d6a3" : "#d88383")}>
              {lotAdvice.stats.stabilized ? L("🟢 Daily chart has steadied", "🟢 日线已企稳") : L("🟠 Still falling fast", "🟠 急跌未企稳")}
              {lotAdvice.stats.drop_3d_pct != null ? ` (${L("3d", "3日")} ${pct(lotAdvice.stats.drop_3d_pct)})` : ""}
            </span>
            {lotAdvice.catalysts_7d.length > 0 ? (
              <span
                style={pill(lotAdvice.has_binary_7d ? "#a17edd" : "#76bde4")}
                title={lotAdvice.catalysts_7d.map((c) => `${c.date.slice(5)} ${c.title}`).join(" | ")}
              >
                🔭 {L(`${lotAdvice.catalysts_7d.length} events within 7 days:`, `7日内 ${lotAdvice.catalysts_7d.length} 个事件：`)}
                {lotAdvice.catalysts_7d
                  .slice(0, 2)
                  .map((c) => `${c.date.slice(5)} ${c.title.slice(0, 14)}`)
                  .join(" · ")}
              </span>
            ) : null}
            {lotAdvice.is_semi_cluster ? (
              <span style={{ marginLeft: "auto", fontSize: 11.5, color: "#99a0a8" }}>
                {L("Chips / storage weight", "芯片/存储总仓位")} <b>{lotAdvice.semi_cluster_weight_pct.toFixed(1)}%</b> ({symbol}{" "}
                {lotAdvice.symbol_weight_pct.toFixed(1)}%)
              </span>
            ) : null}
          </div>
        ) : null}

        {errMsg ? (
          <div
            style={{
              background: "#391f1f",
              border: "1px solid #6d3030",
              color: DOWN,
              borderRadius: 10,
              padding: "8px 12px",
              fontSize: 13,
              marginBottom: 12,
            }}
          >
            ⚠️ {errMsg}
          </div>
        ) : null}

        {tab === "buy" ? (
          <BuyLotTab
            symbol={symbol}
            holding={holding}
            state={state}
            livePrice={livePrice}
            editBuyLot={editBuyLot}
            lotAdvice={lotAdvice}
            lotAdviceLoading={lotAdviceLoading}
            onEvalBuyPriceChange={setEvalBuyPrice}
            onCancel={() => {
              setEditBuyLot(null);
              setTab("list");
            }}
            onSaved={(st, msg) => {
              onSaved(st, msg);
              flashOk(msg);
              setEditBuyLot(null);
              setTab("list");
            }}
            onError={setErrMsg}
          />
        ) : null}

        {tab === "sell" ? (
          <SellLotTab
            symbol={symbol}
            holding={holding}
            state={state}
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            editSellId={editSellId}
            preselectBuy={preselectBuy}
            targetSellPrice={targetSellPrice}
            livePrice={livePrice}
            exitPlanByBuyId={exitPlanByBuyId}
            onCancel={() => {
              setEditSellId(null);
              setTab("list");
            }}
            onSaved={(st, msg) => {
              onSaved(st, msg);
              flashOk(msg);
              setEditSellId(null);
              setPreselectBuy(null);
              setTargetSellPrice(null);
              setTab("list");
            }}
            onError={setErrMsg}
          />
        ) : null}

        {tab === "list" ? (
          <LotListTab
            symbol={symbol}
            holding={holding}
            state={state}
            buyOrders={buyOrders}
            sellOrders={sellOrders}
            activeOrders={activeOrders}
            profitableOrders={profitableOrders}
            closedCount={closedCount}
            livePrice={livePrice}
            exitPlanByBuyId={exitPlanByBuyId}
            onEditBuy={openEditBuyTab}
            onDeleteOrder={handleDeleteOrder}
            onSellLot={(b, tp) => openNewSellTab(b, tp)}
            onEditSell={openEditSellTab}
          />
        ) : null}
      </div>
    </div>
  );
};

export default LotManagerModal;
