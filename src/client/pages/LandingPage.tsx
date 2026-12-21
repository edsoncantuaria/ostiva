import { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Globe,
  Instagram,
  MessageCircle,
  MessageSquare,
  TrendingUp,
  Users,
} from "lucide-react";
import type { Locale } from "@shared/types";
import { formatMinutes, formatPercent, formatSampleBrl, type Dictionary } from "../i18n";
import { BrandMark, Button, LanguageSwitcher } from "../components/ui";

type DepartmentId = "commercial" | "sales" | "support";

const ROUTING_SCENARIOS: Array<{
  channelId: string;
  channelName: string | null;
  sender: string;
  time: string;
  department: DepartmentId;
  agent: string;
}> = [
  {
    channelId: "whatsapp",
    channelName: "WhatsApp",
    sender: "Henrique Almeida",
    time: "09:14",
    department: "commercial",
    agent: "Camila Rocha",
  },
  {
    channelId: "instagram",
    channelName: "Instagram",
    sender: "@leticia.bastos",
    time: "09:15",
    department: "sales",
    agent: "Bruno Tavares",
  },
  {
    channelId: "messenger",
    channelName: "Messenger",
    sender: "Diego Vasconcelos",
    time: "09:16",
    department: "commercial",
    agent: "Rafael Nogueira",
  },
  {
    channelId: "webchat",
    channelName: null,
    sender: "Fernanda Melo",
    time: "09:17",
    department: "support",
    agent: "Camila Rocha",
  },
];

const DEPARTMENT_CARDS: Array<{
  id: DepartmentId;
  strategy: "roundRobin" | "leastLoad";
  agents: string;
  slaMinutes: number;
}> = [
  {
    id: "commercial",
    strategy: "roundRobin",
    agents: "Camila Rocha, Rafael Nogueira",
    slaMinutes: 15,
  },
  { id: "sales", strategy: "leastLoad", agents: "Bruno Tavares, Marina Duarte", slaMinutes: 10 },
  { id: "support", strategy: "roundRobin", agents: "Camila Rocha", slaMinutes: 20 },
];

function ChannelIcon({ id }: { id: string }) {
  if (id === "whatsapp") return <MessageCircle size={15} />;
  if (id === "instagram") return <Instagram size={15} />;
  if (id === "messenger") return <MessageSquare size={15} />;
  return <Globe size={15} />;
}

export function LandingPage({
  locale,
  dict,
  onLocaleChange,
  onNavigate,
}: {
  locale: Locale;
  dict: Dictionary;
  onLocaleChange: (l: Locale) => void;
  onNavigate: (path: string) => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % ROUTING_SCENARIOS.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, []);

  const sample = dict.landing.sample;
  const channelName = (item: (typeof ROUTING_SCENARIOS)[number]) =>
    item.channelName ?? sample.webchat;
  const activeRoute = ROUTING_SCENARIOS[activeIndex];
  const activeChannelName = channelName(activeRoute);
  const activeDepartment = sample.departments[activeRoute.department];

  return (
    <div className="landing-shell">
      <header className="landing-nav">
        <div className="landing-brand">
          <BrandMark />
          <span>Ostiva</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <LanguageSwitcher locale={locale} onChange={onLocaleChange} />
          <Button variant="ghost" size="sm" onClick={() => onNavigate("/login")}>
            {dict.landing.login}
          </Button>
          <Button variant="primary" size="sm" onClick={() => onNavigate("/register")}>
            {dict.landing.createAccount}
          </Button>
        </div>
      </header>

      <main className="landing-main">
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <span className="landing-eyebrow">{dict.landing.eyebrow}</span>
            <h1 className="landing-h1">{dict.landing.headline}</h1>
            <p className="landing-sub">{dict.landing.subheadline}</p>
            <div className="landing-cta-row">
              <Button variant="primary" onClick={() => onNavigate("/register")}>
                <span>{dict.landing.primaryCta}</span>
                <ArrowRight size={15} />
              </Button>
              <Button variant="secondary" onClick={() => onNavigate("/login")}>
                {dict.landing.secondaryCta}
              </Button>
            </div>
          </div>

          {/* Central proof: live routing diagram */}
          <div className="routing-board" aria-label={dict.landing.routingLabel}>
            <div className="routing-board-head">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                  minWidth: 0,
                }}
              >
                <span className="badge badge-info">
                  <Clock size={12} />
                  <span>{dict.landing.routingLabel}</span>
                </span>
                <span className="mono" style={{ color: "var(--ink-muted)" }}>
                  {activeChannelName} → {activeDepartment} ({activeRoute.agent})
                </span>
              </div>
              <span className="badge badge-neutral">{dict.landing.sampleBadge}</span>
            </div>

            <div className="routing-grid">
              <div className="routing-col">
                <span className="routing-col-title">{dict.landing.channelsTitle}</span>
                {ROUTING_SCENARIOS.map((item, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={item.channelId}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className={`route-card stagger-item${isActive ? " route-card--active" : ""}`}
                      style={{ textAlign: "left", cursor: "pointer" }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            fontWeight: 600,
                          }}
                        >
                          <ChannelIcon id={item.channelId} />
                          <span>{channelName(item)}</span>
                        </span>
                        <span className="mono" style={{ color: "var(--ink-muted)" }}>
                          {item.time}
                        </span>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{item.sender}</div>
                      <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                        {sample.previews[idx]}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="route-node">
                <BrandMark large />
                <div className="route-node-title">{dict.landing.nodeTitle}</div>
                <div className="route-node-sub">{dict.landing.nodeSubtitle}</div>
                <div
                  className="mono"
                  style={{
                    background: "rgba(255,255,255,0.08)",
                    padding: "6px 10px",
                    borderRadius: 6,
                    fontSize: 11,
                    color: "#ffffff",
                  }}
                >
                  {activeRoute.channelId} → {activeDepartment}
                </div>
              </div>

              <div className="routing-col">
                <span className="routing-col-title">{dict.landing.departmentsTitle}</span>
                {DEPARTMENT_CARDS.map((dept) => {
                  const isTarget = dept.id === activeRoute.department;
                  return (
                    <div
                      key={dept.id}
                      className={`route-card stagger-item${isTarget ? " route-card--dept-active" : ""}`}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            fontWeight: 600,
                          }}
                        >
                          <Users size={14} />
                          <span>{sample.departments[dept.id]}</span>
                        </span>
                        <span className="badge badge-ok">
                          <CheckCircle2 size={12} />
                          <span>SLA {formatMinutes(dept.slaMinutes, locale)}</span>
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>{dept.agents}</div>
                      <div className="mono" style={{ fontSize: 11, color: "var(--accent)" }}>
                        {isTarget
                          ? `${sample.assigned}: ${activeRoute.agent}`
                          : sample.strategies[dept.strategy]}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Pipeline + SLA proof strip */}
        <section className="landing-split">
          <div className="card">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
              }}
            >
              <h2 style={{ fontSize: 20 }}>{dict.landing.pipelineTitle}</h2>
              <span className="badge badge-neutral">{dict.landing.sampleBadge}</span>
            </div>
            <p style={{ margin: "6px 0 0", color: "var(--ink-muted)" }}>
              {dict.landing.pipelineSubtitle}
            </p>
            <div className="sample-pipeline">
              <div className="sample-stage">
                <span className="routing-col-title">{sample.stages.qualification}</span>
                <div className="deal-card">
                  <strong style={{ fontSize: 13 }}>{sample.deals.atlas}</strong>
                  <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    WhatsApp · {sample.departments.commercial}
                  </span>
                  <span className="num">
                    {formatSampleBrl(14800, locale)} · {formatPercent(70, locale)}
                  </span>
                </div>
              </div>
              <div className="sample-stage">
                <span className="routing-col-title">{sample.stages.proposal}</span>
                <div className="deal-card">
                  <strong style={{ fontSize: 13 }}>{sample.deals.expansion}</strong>
                  <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    Instagram · {sample.departments.sales}
                  </span>
                  <span className="num">
                    {formatSampleBrl(8900, locale)} · {formatPercent(85, locale)}
                  </span>
                </div>
              </div>
              <div className="sample-stage">
                <span className="routing-col-title">{sample.stages.closing}</span>
                <div className="deal-card">
                  <strong style={{ fontSize: 13 }}>Norte Logística</strong>
                  <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    {sample.webchat} · {sample.departments.sales}
                  </span>
                  <span className="badge badge-ok">
                    <CheckCircle2 size={12} />
                    <span>{sample.won}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
              }}
            >
              <h2 style={{ fontSize: 20 }}>{dict.landing.reportsTitle}</h2>
              <span className="badge badge-neutral">{dict.landing.sampleBadge}</span>
            </div>
            <p style={{ margin: "6px 0 0", color: "var(--ink-muted)" }}>
              {dict.landing.reportsSubtitle}
            </p>
            <div className="sample-metrics">
              <div className="metric-box">
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  {dict.landing.metricSla}
                </span>
                <div className="metric-val" style={{ color: "var(--ok)" }}>
                  {formatPercent(96.4, locale, 1)}
                </div>
              </div>
              <div className="metric-box">
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  {dict.landing.metricFirstResp}
                </span>
                <div className="metric-val">{formatMinutes(4.2, locale)}</div>
              </div>
              <div className="metric-box">
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  {dict.landing.metricConversion}
                </span>
                <div
                  className="metric-val"
                  style={{ display: "flex", alignItems: "center", gap: 6 }}
                >
                  <span>{formatPercent(38.5, locale, 1)}</span>
                  <TrendingUp size={18} style={{ color: "var(--primary)" }} />
                </div>
              </div>
              <div className="metric-box">
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  {dict.landing.metricDeals}
                </span>
                <div className="metric-val">{formatSampleBrl(64200, locale)}</div>
              </div>
            </div>
          </div>
        </section>

        <footer
          style={{
            borderTop: "1px solid var(--border)",
            paddingTop: 18,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            color: "var(--ink-muted)",
            fontSize: 13,
          }}
        >
          <span>{dict.landing.footerNote}</span>
          <span className="mono">WhatsApp · Instagram · Messenger · Webchat</span>
        </footer>
      </main>
    </div>
  );
}
