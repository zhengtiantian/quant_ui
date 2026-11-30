import React from "react";
import LangSwitch from "../LangSwitch";
import { useLang, tr } from "../lang";
import Holdings from "./Holdings";
import Briefs from "./Briefs";
import Keywords from "./Keywords";
import SmartMoney from "./SmartMoney";
import QuantModelPanel from "../components/QuantModelPanel";
import PositionsPanel from "../components/PositionsPanel";
import TaskMonitorPanel from "../components/TaskMonitorPanel";
import NewsRagPanel from "../components/NewsRagPanel";
import { ResearchDrawer } from "../components/markets/ResearchDrawer";
import { PortfolioReviewDrawer } from "../components/markets/PortfolioReviewDrawer";
import { hostUrl, signOut, useSession } from "../auth";
import { fetchKeywordSummary } from "../api/markets";
import type { KeywordSummary } from "../api/markets";

// The Jobs / Budget / Time dashboard (job_agent, kept running by launchd on :5050) shown inside this
// one: its own page in embed mode, which drops its module switch and uses this palette.
const AGENT_URL = (import.meta.env.VITE_JOB_AGENT_URL as string | undefined) ?? hostUrl(5050);
type AgentModule = "jobs" | "budget" | "time";
const AGENT_TABS: { id: AgentModule; label: string }[] = [
    { id: "jobs", label: "🎯 Jobs" },
    { id: "budget", label: "💰 Budget" },
    { id: "time", label: "⏱ Time" },
];

const tabStyle = (active: boolean): React.CSSProperties =>
    active ? {} : { background: "#262b31", borderColor: "#434b56", color: "#aeb4ba", fontWeight: 600 };

// The Keywords tab's badge: suggestions waiting for a decision and coverage alerts (quant_ai
// /keywords/summary), refreshed every 10 minutes, so neither needs the tab open to be seen.
const useKeywordSummary = (): KeywordSummary | null => {
    const [s, setS] = React.useState<KeywordSummary | null>(null);
    React.useEffect(() => {
        const load = () => fetchKeywordSummary().then(setS).catch(() => setS(null));
        load();
        const t = window.setInterval(load, 10 * 60 * 1000);
        return () => window.clearInterval(t);
    }, []);
    return s;
};

const Badge: React.FC<{ n: number; color: string; title: string }> = ({ n, color, title }) =>
    n > 0 ? (
        <span title={title} style={{ marginLeft: 6, padding: "0 6px", borderRadius: 9, fontSize: 11.5, fontWeight: 700,
                                     background: color, color: "#16191d" }}>{n}</span>
    ) : null;

const Dashboard: React.FC = () => {
    const [lang] = useLang();
    const [researchOpen, setResearchOpen] = React.useState(false);
    const [reviewOpen, setReviewOpen] = React.useState(false);
    const username = localStorage.getItem("username");
    const kw = useKeywordSummary();
    type Tab = "quant" | "holdings" | "smart" | "briefs" | "news_rag" | "positions" | "tasks" | "keywords" | AgentModule;
    const TABS: Tab[] = ["quant", "holdings", "smart", "briefs", "news_rag", "positions", "tasks", "keywords", "jobs", "budget", "time"];
    // Tabs merged into Quant Model (2026-11-08); old ?tab= links still land there.
    const LEGACY: Record<string, Tab> = { signals: "quant", performance: "quant", strategy: "quant" };
    // ?tab=briefs opens straight on a tab
    const [tab, setTab] = React.useState<Tab>(() => {
        const raw = new URLSearchParams(window.location.search).get("tab") ?? "";
        const wanted = (LEGACY[raw] ?? raw) as Tab;
        return TABS.includes(wanted) ? wanted : "quant";
    });
    // An agent tab's frame is loaded on first visit and kept, so switching back does not reload it.
    const [visited, setVisited] = React.useState<Set<AgentModule>>(() => new Set());
    React.useEffect(() => {
        if (AGENT_TABS.some((t) => t.id === tab)) setVisited((v) => (v.has(tab as AgentModule) ? v : new Set(v).add(tab as AgentModule)));
    }, [tab]);
    const isAgent = AGENT_TABS.some((t) => t.id === tab);

    const ready = useSession();

    const handleLogout = () => {
        signOut();
        window.location.href = "/";
    };

    return (
        <div style={{ padding: "20px" }}>
            {/* Header */}
            <header
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    borderBottom: "1px solid #4f5864",
                    paddingBottom: "10px",
                    marginBottom: "20px",
                }}
            >
                <h2>Quant Dashboard</h2>
                <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
                    <button
                        type="button"
                        onClick={() => setReviewOpen(true)}
                        style={{
                            background: "#1b2e26",
                            color: "#84d6a3",
                            border: "1px solid #3c6e56",
                            borderRadius: 8,
                            padding: "5px 11px",
                            fontSize: 12.5,
                            fontWeight: 600,
                            cursor: "pointer",
                        }}
                    >
                        🛡️ {tr(lang, "Review", "组合复核")}
                    </button>
                    <button
                        type="button"
                        onClick={() => setResearchOpen(true)}
                        style={{
                            background: "#1c2a36",
                            color: "#79cde2",
                            border: "1px solid #35586d",
                            borderRadius: 8,
                            padding: "5px 11px",
                            fontSize: 12.5,
                            fontWeight: 600,
                            cursor: "pointer",
                        }}
                    >
                        🧠 {tr(lang, "AI Research", "AI 投研")}
                    </button>
                    <LangSwitch size={12} />
                    <span>👋 Welcome, {username || "User"}</span>
                    <button onClick={handleLogout}>Logout</button>
                </div>
            </header>

            <div style={{ display: "flex", gap: "10px", marginBottom: "16px", flexWrap: "wrap" }}>
                <button onClick={() => setTab("quant")} style={tabStyle(tab === "quant")}>Quant Model</button>
                <button onClick={() => setTab("holdings")} style={tabStyle(tab === "holdings")}>My Holdings</button>
                <button onClick={() => setTab("smart")} style={tabStyle(tab === "smart")}>🐋 {tr(lang, "Smart Money", "机构动向")}</button>
                <button onClick={() => setTab("briefs")} style={tabStyle(tab === "briefs")}>Market Briefs</button>
                <button onClick={() => setTab("news_rag")} style={tabStyle(tab === "news_rag")}>🔎 News Q&amp;A</button>
                <button onClick={() => setTab("positions")} style={tabStyle(tab === "positions")}>Positions</button>
                <button onClick={() => setTab("tasks")} style={tabStyle(tab === "tasks")}>⏱️ Task Monitor</button>
                <button onClick={() => setTab("keywords")} style={tabStyle(tab === "keywords")}>
                    🔤 Keywords
                    <Badge n={kw?.coverage_alerts ?? 0} color="#d88383" title="Coverage alerts: companies whose news fell below half their usual week, or a rule fault" />
                    <Badge n={kw?.pending ?? 0} color="#e3b177" title="Keyword suggestions waiting for a decision" />
                    {kw?.screen_health?.degraded ? (
                        <span title={`Claude ambiguity screening answered ${kw.screen_health.claude_answered}/${kw.screen_health.total} on ${kw.screen_health.week ?? "latest run"}; auto-add is paused`}
                              style={{ marginLeft: 6, padding: "0 6px", borderRadius: 9, fontSize: 11.5, fontWeight: 700,
                                       background: "#e3b177", color: "#16191d" }}>
                            Claude 0%
                        </span>
                    ) : null}
                </button>
                <span style={{ width: 1, background: "#434b56", margin: "0 4px" }} />
                {AGENT_TABS.map((t) => (
                    <button key={t.id} onClick={() => setTab(t.id)} style={tabStyle(tab === t.id)}>{t.label}</button>
                ))}
            </div>

            {/* Main */}
            <main>
                {!ready ? <div style={{ color: "#99a0a8" }}>Signing in…</div> : null}
                {ready && AGENT_TABS.filter((t) => visited.has(t.id)).map((t) => (
                    <iframe
                        key={t.id}
                        title={t.label}
                        src={`${AGENT_URL}/?embed=1&module=${t.id}`}
                        style={{ display: tab === t.id ? "block" : "none", width: "100%", height: "calc(100vh - 150px)",
                                 border: "1px solid #434b56", borderRadius: 12, background: "#16191d" }}
                    />
                ))}
                {!ready || isAgent ? null : tab === "quant" ? (
                    <QuantModelPanel />
                ) : tab === "holdings" ? (
                    <Holdings />
                ) : tab === "smart" ? (
                    <SmartMoney />
                ) : tab === "briefs" ? (
                    <Briefs />
                ) : tab === "news_rag" ? (
                    <NewsRagPanel />
                ) : tab === "positions" ? (
                    <PositionsPanel />
                ) : tab === "keywords" ? (
                    <Keywords />
                ) : (
                    <TaskMonitorPanel />
                )}
            </main>
            <ResearchDrawer open={researchOpen} symbol={null} onClose={() => setResearchOpen(false)} />
            <PortfolioReviewDrawer open={reviewOpen} onClose={() => setReviewOpen(false)} />
        </div>
    );
};

export default Dashboard;
