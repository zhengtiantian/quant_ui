import React, { Suspense, lazy } from "react";
import LangSwitch from "../LangSwitch";
import { useLang, tr } from "../lang";
import Holdings from "./Holdings";
import { ResearchDrawer } from "../components/markets/ResearchDrawer";
import { PortfolioReviewDrawer } from "../components/markets/PortfolioReviewDrawer";
import { hostUrl, signOut, useSession } from "../auth";
import { fetchKeywordSummary } from "../api/markets";
import type { KeywordSummary } from "../api/markets";
import { fetchStockWatch } from "../api/stockWatch";

const SmartMoney = lazy(() => import("./SmartMoney"));
const Briefs = lazy(() => import("./Briefs"));
const Keywords = lazy(() => import("./Keywords"));
const StockWatch = lazy(() => import("./StockWatch"));
const TaskMonitorPanel = lazy(() => import("../components/TaskMonitorPanel"));
const NewsRagPanel = lazy(() => import("../components/NewsRagPanel"));

// The Jobs / PhD·MSc·RA / Upcoming Interviews / Budget / Time dashboard (job_agent, kept running by launchd on :5050) shown inside this
// one: its own page in embed mode, which drops its module switch and uses this palette.
const AGENT_URL = (import.meta.env.VITE_JOB_AGENT_URL as string | undefined) ?? hostUrl(5050);
type AgentModule = "jobs" | "phd" | "interviews" | "papers" | "budget" | "time";
const AGENT_TABS: { id: AgentModule; en: string; zh: string }[] = [
    { id: "jobs", en: "🎯 Jobs", zh: "🎯 Jobs" },
    { id: "phd", en: "🎓 PhD · MSc · RA", zh: "🎓 硕博 & RA" },
    { id: "interviews", en: "📅 Interviews", zh: "📅 面试日程" },
    { id: "papers", en: "📚 Paper Reading", zh: "📚 Paper Reading" },
    { id: "budget", en: "💰 Budget", zh: "💰 Budget" },
    { id: "time", en: "⏱ Time", zh: "⏱ Time" },
];

const usePaperReadingSummary = (): { unread: number; skimmed: number; deep_read: number; total: number } => {
    const [counts, setCounts] = React.useState({ unread: 0, skimmed: 0, deep_read: 0, total: 0 });
    React.useEffect(() => {
        const load = () =>
            fetch(`${AGENT_URL}/api/paper-reading/tree`)
                .then((r) => (r.ok ? r.json() : null))
                .then((d) =>
                    setCounts({
                        unread: Number(d?.stats?.unread ?? 0),
                        skimmed: Number(d?.stats?.skimmed ?? 0),
                        deep_read: Number(d?.stats?.deep_read ?? 0),
                        total: Number(d?.stats?.total ?? 0),
                    })
                )
                .catch(() => setCounts({ unread: 0, skimmed: 0, deep_read: 0, total: 0 }));
        load();
        const t = window.setInterval(load, 5 * 60 * 1000);
        return () => window.clearInterval(t);
    }, []);
    return counts;
};

const useUpcomingInterviewCount = (): { confirmed: number; expected: number } => {
    const [counts, setCounts] = React.useState({ confirmed: 0, expected: 0 });
    React.useEffect(() => {
        const load = () =>
            fetch(`${AGENT_URL}/api/upcoming-interviews`)
                .then((r) => (r.ok ? r.json() : null))
                .then((d) =>
                    setCounts({
                        confirmed: Number(d?.confirmed_count ?? 0),
                        expected: Number(d?.expected_count ?? 0),
                    })
                )
                .catch(() => setCounts({ confirmed: 0, expected: 0 }));
        load();
        const t = window.setInterval(load, 5 * 60 * 1000);
        return () => window.clearInterval(t);
    }, []);
    return counts;
};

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

// The Stock Watch tab's badge: how many watched products are for sale in a wanted condition
const useStockCount = (): number => {
    const [n, setN] = React.useState(0);
    React.useEffect(() => {
        const load = () => fetchStockWatch().then((d) => setN(d.targets.filter((t) => t.status === "in_stock").length)).catch(() => setN(0));
        load();
        const t = window.setInterval(load, 10 * 60 * 1000);
        return () => window.clearInterval(t);
    }, []);
    return n;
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
    const inStock = useStockCount();
    const upcomingInterviews = useUpcomingInterviewCount();
    const paperReading = usePaperReadingSummary();
    type Tab = "holdings" | "smart" | "briefs" | "news_rag" | "tasks" | "keywords" | "stock" | AgentModule;
    const TABS: Tab[] = ["holdings", "smart", "briefs", "news_rag", "tasks", "keywords", "jobs", "phd", "interviews", "papers", "budget", "time", "stock"];
    // ?tab=briefs opens straight on a tab
    const [tab, setTab] = React.useState<Tab>(() => {
        const raw = (new URLSearchParams(window.location.search).get("tab") ?? "") as Tab;
        return TABS.includes(raw) ? raw : "holdings";
    });
    // An agent tab's frame is loaded on first visit and kept, so switching back does not reload it.
    const [visited, setVisited] = React.useState<Set<AgentModule>>(() => new Set());
    React.useEffect(() => {
        if (AGENT_TABS.some((t) => t.id === tab)) setVisited((v) => (v.has(tab as AgentModule) ? v : new Set(v).add(tab as AgentModule)));
        const u = new URL(window.location.href);
        if (tab === "holdings") u.searchParams.delete("tab");
        else u.searchParams.set("tab", tab);
        window.history.replaceState(null, "", u);
    }, [tab]);
    const isAgent = AGENT_TABS.some((t) => t.id === tab);

    const ready = useSession();

    const handleLogout = () => {
        signOut();
        window.location.href = "/";
    };

    const tabFallback = <div style={{ color: "#99a0a8", padding: "20px 0" }}>⏳ {tr(lang, "Loading module…", "正在加载模块…")}</div>;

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
                <button onClick={() => setTab("holdings")} style={tabStyle(tab === "holdings")}>My Holdings</button>
                <button onClick={() => setTab("smart")} style={tabStyle(tab === "smart")}>🐋 {tr(lang, "Smart Money", "机构动向")}</button>
                <button onClick={() => setTab("briefs")} style={tabStyle(tab === "briefs")}>Market Briefs</button>
                <button onClick={() => setTab("news_rag")} style={tabStyle(tab === "news_rag")}>🔎 News Q&amp;A</button>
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
                    <button key={t.id} onClick={() => setTab(t.id)} style={tabStyle(tab === t.id)}>
                        {tr(lang, t.en, t.zh)}
                        {t.id === "interviews" ? (
                            <>
                                <Badge
                                    n={upcomingInterviews.confirmed}
                                    color="#10b981"
                                    title={tr(lang, "Confirmed interviews (Irish time)", "已确定面试（爱尔兰时间）")}
                                />
                                <Badge
                                    n={upcomingInterviews.expected}
                                    color="#f59e0b"
                                    title={tr(lang, "Expected / tentative interviews", "预计 / 待约面试")}
                                />
                            </>
                        ) : t.id === "papers" ? (
                            <>
                                <Badge
                                    n={paperReading.skimmed + paperReading.deep_read}
                                    color="#10b981"
                                    title={`Read: ${paperReading.skimmed} skimmed · ${paperReading.deep_read} deep read`}
                                />
                                <Badge
                                    n={paperReading.unread}
                                    color="#60a5fa"
                                    title={`Unread papers: ${paperReading.unread}`}
                                />
                            </>
                        ) : null}
                    </button>
                ))}
                <button onClick={() => setTab("stock")} style={tabStyle(tab === "stock")}>
                    🛒 {tr(lang, "Stock Watch", "供货监控")}
                    <Badge n={inStock} color="#10b981" title={tr(lang, "Watched products in stock", "有货的监控商品数")} />
                </button>
            </div>

            {/* Main */}
            <main>
                {!ready ? <div style={{ color: "#99a0a8" }}>Signing in…</div> : null}
                {ready && AGENT_TABS.filter((t) => visited.has(t.id)).map((t) => (
                    <iframe
                        key={t.id}
                        title={tr(lang, t.en, t.zh)}
                        src={`${AGENT_URL}/?embed=1&module=${t.id}`}
                        style={{ display: tab === t.id ? "block" : "none", width: "100%",
                                 height: t.id === "papers" ? "max(calc(100vh - 76px), 1080px)" : "calc(100vh - 150px)",
                                 border: "1px solid #434b56", borderRadius: 12, background: "#16191d" }}
                    />
                ))}
                {!ready || isAgent ? null : tab === "holdings" ? (
                    <Holdings />
                ) : (
                    <Suspense fallback={tabFallback}>
                        {tab === "smart" ? (
                            <SmartMoney />
                        ) : tab === "briefs" ? (
                            <Briefs />
                        ) : tab === "news_rag" ? (
                            <NewsRagPanel />
                        ) : tab === "keywords" ? (
                            <Keywords />
                        ) : tab === "stock" ? (
                            <StockWatch />
                        ) : (
                            <TaskMonitorPanel />
                        )}
                    </Suspense>
                )}
            </main>
            <ResearchDrawer open={researchOpen} symbol={null} onClose={() => setResearchOpen(false)} />
            <PortfolioReviewDrawer open={reviewOpen} onClose={() => setReviewOpen(false)} />
        </div>
    );
};

export default Dashboard;
