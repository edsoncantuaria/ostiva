import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  CheckCircle2,
  CheckSquare,
  Clock,
  Globe,
  Inbox,
  Instagram,
  MessageCircle,
  MessageSquare,
  Timer,
  TrendingUp,
  Users,
  Waypoints,
  Webhook,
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

/** Etapa do pipeline de exemplo correspondente a cada canal da rota ativa. */
const STAGE_BY_CHANNEL: Record<string, number> = {
  whatsapp: 0,
  instagram: 1,
  messenger: 0,
  webchat: 2,
};

/** Valores de exemplo já exibidos na landing; nenhum número novo é criado. */
const METRIC_SLA = 96.4;
const METRIC_FIRST_RESPONSE = 4.2;
const METRIC_CONVERSION = 38.5;
const METRIC_DEALS_VALUE = 64200;

const BENTO_ICONS = [Inbox, Waypoints, Users, Timer, Briefcase, CheckSquare, BarChart3, Webhook];
const BENTO_WIDE = new Set([0, 4, 6, 7]);
const HOW_ICONS = [MessageCircle, Waypoints, Briefcase];

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

/** Marca a seção como revelada quando entra na tela (uma única vez). */
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setRevealed(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.16, rootMargin: "0px 0px -6% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, revealed };
}

/** Contagem suave até o valor final; sem animação, devolve o valor direto. */
function useCountUp(target: number, run: boolean, duration = 1300) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!run) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(target * eased);
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run, target, duration]);
  return run ? value : target;
}

function ChannelIcon({ id }: { id: string }) {
  if (id === "whatsapp") return <MessageCircle size={15} />;
  if (id === "instagram") return <Instagram size={15} />;
  if (id === "messenger") return <MessageSquare size={15} />;
  return <Globe size={15} />;
}

function MarqueeGroup({
  items,
  duplicate = false,
}: {
  items: Array<{ icon: typeof MessageCircle; label: string }>;
  duplicate?: boolean;
}) {
  return (
    <div className="landing-marquee-group" aria-hidden={duplicate || undefined}>
      {items.map((item, idx) => (
        <span key={idx} className="marquee-chip">
          <item.icon size={15} />
          <span>{item.label}</span>
        </span>
      ))}
    </div>
  );
}

/**
 * Diagrama de roteamento com fios SVG reais: canais → núcleo → departamentos.
 * Os caminhos são medidos do layout (ResizeObserver) e recebem um pulso
 * (dash animado via stroke-dashoffset) na rota ativa.
 */
function RoutingBoard({
  dict,
  locale,
  activeIndex,
  onSelect,
}: {
  dict: Dictionary;
  locale: Locale;
  activeIndex: number;
  onSelect: (idx: number) => void;
}) {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const channelRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const deptRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [wires, setWires] = useState<{
    w: number;
    h: number;
    channelPaths: string[];
    deptPaths: string[];
  } | null>(null);

  const sample = dict.landing.sample;
  const channelName = (item: (typeof ROUTING_SCENARIOS)[number]) =>
    item.channelName ?? sample.webchat;
  const activeRoute = ROUTING_SCENARIOS[activeIndex];
  const activeChannelName = channelName(activeRoute);
  const activeDepartment = sample.departments[activeRoute.department];
  const activeDeptIdx = DEPARTMENT_CARDS.findIndex((d) => d.id === activeRoute.department);

  const measure = useCallback(() => {
    const grid = gridRef.current;
    const node = nodeRef.current;
    if (!grid || !node) return;
    const gb = grid.getBoundingClientRect();
    if (gb.width === 0 || gb.height === 0) return;
    const nb = node.getBoundingClientRect();
    const leftPort = { x: nb.left - gb.left, y: nb.top - gb.top + nb.height / 2 };
    const rightPort = { x: nb.right - gb.left, y: nb.top - gb.top + nb.height / 2 };
    const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      const dx = (b.x - a.x) * 0.42;
      return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} C ${(a.x + dx).toFixed(1)} ${a.y.toFixed(1)}, ${(
        b.x - dx
      ).toFixed(1)} ${b.y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
    };
    const channelPaths = channelRefs.current.map((el) => {
      if (!el) return "";
      const b = el.getBoundingClientRect();
      return curve({ x: b.right - gb.left, y: b.top - gb.top + b.height / 2 }, leftPort);
    });
    const deptPaths = deptRefs.current.map((el) => {
      if (!el) return "";
      const b = el.getBoundingClientRect();
      return curve(rightPort, { x: b.left - gb.left, y: b.top - gb.top + b.height / 2 });
    });
    setWires((prev) => {
      const next = { w: gb.width, h: gb.height, channelPaths, deptPaths };
      const same =
        prev &&
        prev.w === next.w &&
        prev.h === next.h &&
        prev.channelPaths.every((d, i) => d === next.channelPaths[i]) &&
        prev.deptPaths.every((d, i) => d === next.deptPaths[i]);
      return same ? prev : next;
    });
  }, []);

  useLayoutEffect(() => {
    measure();
    const grid = gridRef.current;
    if (!grid) return;
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => measure());
      observer.observe(grid);
    }
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  return (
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

      <div className="routing-grid" ref={gridRef}>
        {wires && wires.w > 0 && (
          <svg
            className="routing-wires"
            viewBox={`0 0 ${wires.w.toFixed(1)} ${wires.h.toFixed(1)}`}
            aria-hidden="true"
            focusable="false"
          >
            {wires.channelPaths.map((d, i) =>
              d ? (
                <g
                  key={`wire-channel-${i}`}
                  className={i === activeIndex ? "wire wire--active" : "wire"}
                >
                  <path className="wire-base" d={d} />
                  <path className="wire-hot" d={d} />
                  <path
                    key={`wire-pulse-${activeIndex}-${i}`}
                    className={i === activeIndex ? "wire-pulse wire-pulse--on" : "wire-pulse"}
                    d={d}
                    pathLength={100}
                  />
                </g>
              ) : null,
            )}
            {wires.deptPaths.map((d, i) =>
              d ? (
                <g
                  key={`wire-dept-${i}`}
                  className={i === activeDeptIdx ? "wire wire--active" : "wire"}
                >
                  <path className="wire-base" d={d} />
                  <path className="wire-hot" d={d} />
                  <path
                    key={`wire-pulse-dept-${activeIndex}-${i}`}
                    className={i === activeDeptIdx ? "wire-pulse wire-pulse--on" : "wire-pulse"}
                    d={d}
                    pathLength={100}
                  />
                </g>
              ) : null,
            )}
          </svg>
        )}

        <div className="routing-col">
          <span className="routing-col-title">{dict.landing.channelsTitle}</span>
          {ROUTING_SCENARIOS.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={item.channelId}
                type="button"
                onClick={() => onSelect(idx)}
                ref={(el) => {
                  channelRefs.current[idx] = el;
                }}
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

        <div className="route-node" ref={nodeRef}>
          <span className="route-node-halo" aria-hidden="true" />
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
          {DEPARTMENT_CARDS.map((dept, idx) => {
            const isTarget = idx === activeDeptIdx;
            return (
              <div
                key={dept.id}
                ref={(el) => {
                  deptRefs.current[idx] = el;
                }}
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
  );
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
  const [activeStep, setActiveStep] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const heroRef = useRef<HTMLElement | null>(null);

  const howReveal = useReveal<HTMLElement>();
  const bentoReveal = useReveal<HTMLElement>();
  const pipelineReveal = useReveal<HTMLDivElement>();
  const metricsReveal = useReveal<HTMLDivElement>();
  const finalReveal = useReveal<HTMLDivElement>();

  const slaValue = useCountUp(METRIC_SLA, metricsReveal.revealed && !reducedMotion);
  const respValue = useCountUp(METRIC_FIRST_RESPONSE, metricsReveal.revealed && !reducedMotion);
  const convValue = useCountUp(METRIC_CONVERSION, metricsReveal.revealed && !reducedMotion);
  const dealsValue = useCountUp(METRIC_DEALS_VALUE, metricsReveal.revealed && !reducedMotion);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % ROUTING_SCENARIOS.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Spotlight + parallax do hero: CSS custom properties escritas via rAF,
  // desligados em ponteiro grosso/touch e sob prefers-reduced-motion.
  useEffect(() => {
    if (reducedMotion) return;
    if (window.matchMedia("(hover: none), (pointer: coarse)").matches) return;
    const el = heroRef.current;
    if (!el) return;
    let raf = 0;
    let queued = false;
    let mx = 0;
    let my = 0;
    let px = 0;
    let py = 0;
    const apply = () => {
      queued = false;
      el.style.setProperty("--mx", `${mx.toFixed(0)}px`);
      el.style.setProperty("--my", `${my.toFixed(0)}px`);
      el.style.setProperty("--px", px.toFixed(3));
      el.style.setProperty("--py", py.toFixed(3));
    };
    const onMove = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      mx = event.clientX - rect.left;
      my = event.clientY - rect.top;
      px = (mx / rect.width) * 2 - 1;
      py = (my / rect.height) * 2 - 1;
      if (!queued) {
        queued = true;
        raf = requestAnimationFrame(apply);
      }
    };
    el.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      el.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [reducedMotion]);

  const handleBentoMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (window.matchMedia("(hover: none), (pointer: coarse)").matches) return;
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--bx", `${(event.clientX - rect.left).toFixed(0)}px`);
    el.style.setProperty("--by", `${(event.clientY - rect.top).toFixed(0)}px`);
  };

  const sample = dict.landing.sample;
  const headlineLines = dict.landing.headline.includes(". ")
    ? dict.landing.headline.split(". ")
    : [dict.landing.headline];
  const activeStage = STAGE_BY_CHANNEL[ROUTING_SCENARIOS[activeIndex].channelId] ?? 0;

  const marqueeItems: Array<{ icon: typeof MessageCircle; label: string }> = [
    { icon: MessageCircle, label: "WhatsApp" },
    { icon: Instagram, label: "Instagram" },
    { icon: MessageSquare, label: "Messenger" },
    { icon: Globe, label: sample.webchat },
    { icon: Waypoints, label: dict.landing.marquee.items[0] },
    { icon: Users, label: dict.landing.marquee.items[1] },
    { icon: Timer, label: dict.landing.marquee.items[2] },
    { icon: Briefcase, label: dict.landing.marquee.items[3] },
    { icon: CheckSquare, label: dict.landing.marquee.items[4] },
    { icon: BarChart3, label: dict.landing.marquee.items[5] },
    { icon: Webhook, label: dict.landing.marquee.items[6] },
  ];

  return (
    <div className="landing-shell">
      <header className={`landing-nav${scrolled ? " landing-nav--scrolled" : ""}`}>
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
        <section className="landing-hero" ref={heroRef}>
          <div className="landing-hero-bg" aria-hidden="true">
            <div className="hero-grid-layer" />
            <div className="hero-spot hero-spot--glow" />
            <div className="hero-spot hero-spot--cursor" />
          </div>

          <div className="landing-hero-copy">
            <span className="landing-eyebrow">{dict.landing.eyebrow}</span>
            <h1 className="landing-h1">
              {headlineLines.map((line, idx) => (
                <span key={idx} className="landing-h1-line">
                  <span
                    className="landing-h1-line-inner"
                    style={{ animationDelay: `${160 + idx * 130}ms` }}
                  >
                    {line}
                  </span>
                </span>
              ))}
            </h1>
            <p className="landing-sub">{dict.landing.subheadline}</p>
            <div className="landing-cta-row">
              <Button
                variant="primary"
                onClick={() => onNavigate("/register")}
                className="btn-shine"
              >
                <span>{dict.landing.primaryCta}</span>
                <ArrowRight size={15} className="landing-cta-arrow" />
              </Button>
              <Button variant="secondary" onClick={() => onNavigate("/login")}>
                {dict.landing.secondaryCta}
              </Button>
            </div>
          </div>

          <RoutingBoard
            dict={dict}
            locale={locale}
            activeIndex={activeIndex}
            onSelect={setActiveIndex}
          />
        </section>

        <section className="landing-marquee" aria-label={dict.landing.channelsTitle}>
          <div className="landing-marquee-track">
            <MarqueeGroup items={marqueeItems} />
            <MarqueeGroup items={marqueeItems} duplicate />
          </div>
        </section>

        <section
          data-reveal
          ref={howReveal.ref}
          className={`landing-how${howReveal.revealed ? " is-revealed" : ""}`}
        >
          <div className="landing-section-head">
            <span className="landing-kicker">{dict.landing.how.kicker}</span>
            <h2>{dict.landing.how.title}</h2>
            <p>{dict.landing.how.subtitle}</p>
          </div>
          <div className="how-steps">
            {dict.landing.how.steps.map((step, idx) => {
              const StepIcon = HOW_ICONS[idx] ?? Waypoints;
              const isActive = idx === activeStep;
              return (
                <button
                  key={idx}
                  type="button"
                  className={`how-step reveal-item${isActive ? " how-step--active" : ""}`}
                  onPointerEnter={() => setActiveStep(idx)}
                  onFocus={() => setActiveStep(idx)}
                  onClick={() => setActiveStep(idx)}
                >
                  <span className="how-step-num" aria-hidden="true">
                    <span>{idx + 1}</span>
                  </span>
                  <strong>
                    <StepIcon size={15} />
                    <span>{step.title}</span>
                  </strong>
                  <span className="how-step-body">{step.body}</span>
                </button>
              );
            })}
          </div>
          <div className="how-progress" aria-hidden="true">
            <span
              className="how-progress-fill"
              style={{ transform: `scaleX(${(activeStep + 1) / dict.landing.how.steps.length})` }}
            />
          </div>
        </section>

        <section
          data-reveal
          ref={bentoReveal.ref}
          className={`landing-bento${bentoReveal.revealed ? " is-revealed" : ""}`}
        >
          <div className="landing-section-head">
            <span className="landing-kicker">{dict.landing.bento.kicker}</span>
            <h2>{dict.landing.bento.title}</h2>
            <p>{dict.landing.bento.subtitle}</p>
          </div>
          <div className="bento-grid">
            {dict.landing.bento.items.map((item, idx) => {
              const BentoIcon = BENTO_ICONS[idx] ?? CheckCircle2;
              return (
                <div
                  key={idx}
                  className={`bento-card reveal-item${BENTO_WIDE.has(idx) ? " bento-card--wide" : ""}`}
                  onPointerMove={handleBentoMove}
                >
                  <span className="bento-icon" aria-hidden="true">
                    <BentoIcon size={17} />
                  </span>
                  <strong>{item.title}</strong>
                  <p>{item.body}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="landing-split">
          <div
            data-reveal
            ref={pipelineReveal.ref}
            className={`card${pipelineReveal.revealed ? " is-revealed" : ""}`}
          >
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
              {[
                {
                  stage: sample.stages.qualification,
                  deal: sample.deals.atlas,
                  origin: `WhatsApp · ${sample.departments.commercial}`,
                  amount: `${formatSampleBrl(14800, locale)} · ${formatPercent(70, locale)}`,
                  fill: 0.7,
                  won: false,
                },
                {
                  stage: sample.stages.proposal,
                  deal: sample.deals.expansion,
                  origin: `Instagram · ${sample.departments.sales}`,
                  amount: `${formatSampleBrl(8900, locale)} · ${formatPercent(85, locale)}`,
                  fill: 0.85,
                  won: false,
                },
                {
                  stage: sample.stages.closing,
                  deal: "Norte Logística",
                  origin: `${sample.webchat} · ${sample.departments.sales}`,
                  amount: "",
                  fill: 1,
                  won: true,
                },
              ].map((cardData, idx) => (
                <div
                  key={idx}
                  className={`sample-stage reveal-item${idx === activeStage ? " sample-stage--active" : ""}`}
                >
                  <span className="routing-col-title">{cardData.stage}</span>
                  <div className="deal-card">
                    <strong style={{ fontSize: 13 }}>{cardData.deal}</strong>
                    <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                      {cardData.origin}
                    </span>
                    {cardData.won ? (
                      <span className="badge badge-ok">
                        <CheckCircle2 size={12} />
                        <span>{sample.won}</span>
                      </span>
                    ) : (
                      <span className="num">{cardData.amount}</span>
                    )}
                    <span
                      className={`fillbar${cardData.won ? " fillbar--ok" : ""}`}
                      aria-hidden="true"
                    >
                      <span
                        className="fillbar-fill reveal-fill"
                        style={{ "--fill": cardData.fill } as CSSProperties}
                      />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            data-reveal
            ref={metricsReveal.ref}
            className={`card${metricsReveal.revealed ? " is-revealed" : ""}`}
          >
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
              <div className="metric-box reveal-item">
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  {dict.landing.metricSla}
                </span>
                <div
                  className="metric-val"
                  style={{ color: "var(--ok)", display: "flex", alignItems: "center", gap: 8 }}
                >
                  <svg
                    className="metric-ring"
                    viewBox="0 0 36 36"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <circle className="metric-ring-track" cx="18" cy="18" r="15" pathLength={100} />
                    <circle
                      className="metric-ring-val"
                      cx="18"
                      cy="18"
                      r="15"
                      pathLength={100}
                      style={{ "--ring-target": (100 - METRIC_SLA).toFixed(1) } as CSSProperties}
                    />
                  </svg>
                  <span>{formatPercent(slaValue, locale, 1)}</span>
                </div>
              </div>
              <div className="metric-box reveal-item">
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  {dict.landing.metricFirstResp}
                </span>
                <div className="metric-val">{formatMinutes(respValue, locale)}</div>
              </div>
              <div className="metric-box reveal-item">
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  {dict.landing.metricConversion}
                </span>
                <div
                  className="metric-val"
                  style={{ display: "flex", alignItems: "center", gap: 6 }}
                >
                  <span>{formatPercent(convValue, locale, 1)}</span>
                  <TrendingUp size={18} style={{ color: "var(--primary)" }} />
                </div>
                <span className="fillbar" aria-hidden="true">
                  <span
                    className="fillbar-fill reveal-fill"
                    style={{ "--fill": METRIC_CONVERSION / 100 } as CSSProperties}
                  />
                </span>
              </div>
              <div className="metric-box reveal-item">
                <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  {dict.landing.metricDeals}
                </span>
                <div className="metric-val">{formatSampleBrl(Math.round(dealsValue), locale)}</div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <section className="landing-final">
        <div
          data-reveal
          ref={finalReveal.ref}
          className={`landing-final-inner${finalReveal.revealed ? " is-revealed" : ""}`}
        >
          <div className="landing-final-bg" aria-hidden="true">
            <div className="hero-grid-layer hero-grid-layer--dark" />
          </div>
          <span className="landing-kicker landing-kicker--dark">
            {dict.landing.finalCta.kicker}
          </span>
          <h2>{dict.landing.finalCta.title}</h2>
          <p>{dict.landing.finalCta.body}</p>
          <Button variant="primary" onClick={() => onNavigate("/register")} className="btn-shine">
            <span>{dict.landing.finalCta.cta}</span>
            <ArrowRight size={16} className="landing-cta-arrow" />
          </Button>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <span>{dict.landing.footerNote}</span>
          <span className="mono">WhatsApp · Instagram · Messenger · Webchat</span>
        </div>
      </footer>
    </div>
  );
}
