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
import type { Dictionary } from "../i18n";
import { BrandMark, Button, LanguageSwitcher } from "../components/ui";

const ROUTING_SCENARIOS = [
  {
    channelId: "whatsapp",
    channelName: "WhatsApp",
    sender: "Henrique Almeida",
    preview: "Cotacao para 3 filas comerciais",
    time: "09:14",
    department: "Comercial",
    agent: "Camila Rocha",
    sla: "SLA 15m",
  },
  {
    channelId: "instagram",
    channelName: "Instagram",
    sender: "@leticia.bastos",
    preview: "Duvida sobre 2 times de venda",
    time: "09:15",
    department: "Venda",
    agent: "Bruno Tavares",
    sla: "SLA 10m",
  },
  {
    channelId: "messenger",
    channelName: "Messenger",
    sender: "Diego Vasconcelos",
    preview: "Exportacao mensal CSV e JSON",
    time: "09:16",
    department: "Comercial",
    agent: "Rafael Nogueira",
    sla: "SLA 15m",
  },
  {
    channelId: "webchat",
    channelName: "Chat web",
    sender: "Fernanda Melo",
    preview: "Ajuste de horario de SLA",
    time: "09:17",
    department: "Suporte",
    agent: "Camila Rocha",
    sla: "SLA 20m",
  },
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

  const activeRoute = ROUTING_SCENARIOS[activeIndex];
  const deptCards = [
    {
      name: "Comercial",
      strategy: "Round-robin",
      agents: "Camila Rocha, Rafael Nogueira",
      sla: "15 min",
    },
    {
      name: "Venda",
      strategy: "Menor carga",
      agents: "Bruno Tavares, Marina Duarte",
      sla: "10 min",
    },
    { name: "Suporte", strategy: "Round-robin", agents: "Camila Rocha", sla: "20 min" },
  ];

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
                  {activeRoute.channelName} → {activeRoute.department} ({activeRoute.agent})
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
                          <span>{item.channelName}</span>
                        </span>
                        <span className="mono" style={{ color: "var(--ink-muted)" }}>
                          {item.time}
                        </span>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{item.sender}</div>
                      <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>{item.preview}</div>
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
                  {activeRoute.channelId} → {activeRoute.department}
                </div>
              </div>

              <div className="routing-col">
                <span className="routing-col-title">{dict.landing.departmentsTitle}</span>
                {deptCards.map((dept) => {
                  const isTarget = dept.name === activeRoute.department;
                  return (
                    <div
                      key={dept.name}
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
                          <span>{dept.name}</span>
                        </span>
                        <span className="badge badge-ok">
                          <CheckCircle2 size={12} />
                          <span>SLA {dept.sla}</span>
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>{dept.agents}</div>
                      <div className="mono" style={{ fontSize: 11, color: "var(--accent)" }}>
                        {isTarget ? `Atribuido: ${activeRoute.agent}` : dept.strategy}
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
                <span className="routing-col-title">Qualificacao</span>
                <div className="deal-card">
                  <strong style={{ fontSize: 13 }}>Atlas — 3 filas</strong>
                  <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    WhatsApp · Comercial
                  </span>
                  <span className="mono">R$ 14.800 · 70%</span>
                </div>
              </div>
              <div className="sample-stage">
                <span className="routing-col-title">Proposta</span>
                <div className="deal-card">
                  <strong style={{ fontSize: 13 }}>Expansao 2 times</strong>
                  <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>Instagram · Venda</span>
                  <span className="mono">R$ 8.900 · 85%</span>
                </div>
              </div>
              <div className="sample-stage">
                <span className="routing-col-title">Fechamento</span>
                <div className="deal-card">
                  <strong style={{ fontSize: 13 }}>Norte Logistica</strong>
                  <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>Chat web · Venda</span>
                  <span className="badge badge-ok">
                    <CheckCircle2 size={12} />
                    <span>Ganho</span>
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
                  96,4%
                </div>
              </div>
              <div className="metric-box">
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  {dict.landing.metricFirstResp}
                </span>
                <div className="metric-val">4,2 min</div>
              </div>
              <div className="metric-box">
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  {dict.landing.metricConversion}
                </span>
                <div
                  className="metric-val"
                  style={{ display: "flex", alignItems: "center", gap: 6 }}
                >
                  <span>38,5%</span>
                  <TrendingUp size={18} style={{ color: "var(--primary)" }} />
                </div>
              </div>
              <div className="metric-box">
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  {dict.landing.metricDeals}
                </span>
                <div className="metric-val">R$ 64.200</div>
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
