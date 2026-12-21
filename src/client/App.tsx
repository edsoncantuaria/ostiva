import { Fragment, useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Bell,
  Briefcase,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Contact as ContactIcon,
  Inbox,
  LogOut,
  MoreHorizontal,
  PlugZap,
  Radio,
  Search,
  Settings,
  Users,
} from "lucide-react";
import type {
  Company,
  Department,
  Locale,
  NotificationItem,
  OnboardingState,
  PipelineStage,
  User,
} from "@shared/types";
import { apiFetch } from "./api";
import { dictionaries, formatDateTime } from "./i18n";
import { Avatar, BrandMark, Button, LanguageSwitcher, Modal, Tooltip } from "./components/ui";
import { LandingPage } from "./pages/LandingPage";
import { AuthPage } from "./pages/AuthPage";
import { WebchatPage } from "./pages/WebchatPage";
import { InboxView } from "./views/InboxView";
import { PipelineView } from "./views/PipelineView";
import { ContactsView } from "./views/ContactsView";
import { TasksView } from "./views/TasksView";
import { ReportsView } from "./views/ReportsView";
import { ChannelsView, SettingsView, TeamView } from "./views/TeamChannelsSettingsViews";
import { IntegrationsView } from "./views/IntegrationsView";

type NavKey =
  | "inbox"
  | "pipeline"
  | "contacts"
  | "tasks"
  | "reports"
  | "team"
  | "channels"
  | "integrations"
  | "settings";

export function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [locale, setLocale] = useState<Locale>(() => {
    const saved = localStorage.getItem("ostiva_locale");
    return saved === "en" || saved === "es" ? saved : "pt-BR";
  });
  const [railCollapsed, setRailCollapsed] = useState(
    () => localStorage.getItem("ostiva_rail_collapsed") === "1",
  );
  const [activeNav, setActiveNav] = useState<NavKey>("inbox");
  const [focusConversationId, setFocusConversationId] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const [sessionLoading, setSessionLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [metaConfigured, setMetaConfigured] = useState(false);

  const [users, setUsers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [onboarding, setOnboarding] = useState<OnboardingState | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [toasts, setToasts] = useState<Array<{ id: number; text: string; isError?: boolean }>>([]);

  const dict = dictionaries[locale];

  const pushToast = useCallback((text: string, isError = false) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, text, isError }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath);
    }
    setPathname(nextPath);
  }, []);

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const handleLocaleChange = (next: Locale) => {
    setLocale(next);
    localStorage.setItem("ostiva_locale", next);
    document.documentElement.lang = next;
  };

  const toggleRail = () => {
    setRailCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("ostiva_rail_collapsed", next ? "1" : "0");
      return next;
    });
  };

  const loadWorkspaceData = useCallback(async () => {
    const [uRes, dRes, sRes, obRes, nRes] = await Promise.all([
      apiFetch<{ users: User[] }>("/api/users"),
      apiFetch<{ departments: Department[] }>("/api/departments"),
      apiFetch<{ stages: PipelineStage[] }>("/api/pipeline/stages"),
      apiFetch<OnboardingState>("/api/onboarding"),
      apiFetch<{ notifications: NotificationItem[] }>("/api/notifications"),
    ]);
    setUsers(uRes.users);
    setDepartments(dRes.departments);
    setStages(sRes.stages);
    setOnboarding(obRes);
    setNotifications(nRes.notifications);
  }, []);

  const loadSession = useCallback(async () => {
    setSessionLoading(true);
    try {
      const me = await apiFetch<{
        user: User;
        company: Company;
        aiConfigured: boolean;
        metaConfigured: boolean;
      }>("/api/auth/me");
      setUser(me.user);
      setCompany(me.company);
      setAiConfigured(me.aiConfigured);
      setMetaConfigured(me.metaConfigured);
      await loadWorkspaceData();
    } catch {
      setUser(null);
      setCompany(null);
    } finally {
      setSessionLoading(false);
    }
  }, [loadWorkspaceData]);

  useEffect(() => {
    if (pathname.startsWith("/chat/")) {
      setSessionLoading(false);
      return;
    }
    void loadSession();
  }, [pathname, loadSession]);

  // Public Webchat route: /chat/:slug
  if (pathname.startsWith("/chat/")) {
    const slug = decodeURIComponent(pathname.slice("/chat/".length).split("/")[0] || "");
    return (
      <WebchatPage slug={slug} locale={locale} dict={dict} onLocaleChange={handleLocaleChange} />
    );
  }

  if (sessionLoading) {
    return <div style={{ padding: 32, color: "var(--ink-muted)" }}>{dict.common.loading}</div>;
  }

  // Unauthenticated routes
  if (!user || !company) {
    if (pathname === "/login") {
      return (
        <AuthPage
          mode="login"
          locale={locale}
          dict={dict}
          onLocaleChange={handleLocaleChange}
          onNavigate={navigate}
          onAuthenticated={() => {
            navigate("/app");
            void loadSession();
          }}
        />
      );
    }
    if (pathname === "/register") {
      return (
        <AuthPage
          mode="register"
          locale={locale}
          dict={dict}
          onLocaleChange={handleLocaleChange}
          onNavigate={navigate}
          onAuthenticated={() => {
            navigate("/app");
            void loadSession();
          }}
        />
      );
    }
    return (
      <LandingPage
        locale={locale}
        dict={dict}
        onLocaleChange={handleLocaleChange}
        onNavigate={navigate}
      />
    );
  }

  // Authenticated landing preview if user explicitly visits "/"
  if (pathname === "/") {
    return (
      <LandingPage
        locale={locale}
        dict={dict}
        onLocaleChange={handleLocaleChange}
        onNavigate={(target) => {
          if (target === "/login" || target === "/register") {
            navigate("/app");
          } else {
            navigate(target);
          }
        }}
      />
    );
  }

  const canViewIntegrations = user.role === "admin" || user.role === "supervisor";
  const navItems: Array<{ key: NavKey; label: string; icon: React.ReactNode }> = [
    { key: "inbox", label: dict.nav.inbox, icon: <Inbox size={18} /> },
    { key: "pipeline", label: dict.nav.pipeline, icon: <Briefcase size={18} /> },
    { key: "contacts", label: dict.nav.contacts, icon: <ContactIcon size={18} /> },
    { key: "tasks", label: dict.nav.tasks, icon: <CheckSquare size={18} /> },
    { key: "reports", label: dict.nav.reports, icon: <BarChart3 size={18} /> },
    { key: "team", label: dict.nav.team, icon: <Users size={18} /> },
    { key: "channels", label: dict.nav.channels, icon: <Radio size={18} /> },
    ...(canViewIntegrations
      ? [
          {
            key: "integrations" as NavKey,
            label: dict.nav.integrations,
            icon: <PlugZap size={18} />,
          },
        ]
      : []),
    { key: "settings", label: dict.nav.settings, icon: <Settings size={18} /> },
  ];

  const handleLogout = async () => {
    await apiFetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setCompany(null);
    navigate("/login");
  };

  return (
    <div className="app-shell">
      {/* Collapsible dark slate rail — NO numeric counters */}
      <aside className={`rail${railCollapsed ? " rail--collapsed" : ""}`} aria-label="Navegação">
        <div className="rail-brand">
          <BrandMark />
          {!railCollapsed && <span>Ostiva</span>}
        </div>
        <nav className="rail-nav">
          {navItems.map((item) => {
            const button = (
              <button
                type="button"
                className={`rail-item${activeNav === item.key ? " rail-item--active" : ""}`}
                onClick={() => setActiveNav(item.key)}
                data-testid={`nav-${item.key}`}
              >
                {item.icon}
                {!railCollapsed && <span>{item.label}</span>}
              </button>
            );
            return railCollapsed ? (
              <Tooltip key={item.key} label={item.label}>
                {button}
              </Tooltip>
            ) : (
              <Fragment key={item.key}>{button}</Fragment>
            );
          })}
        </nav>
        <div className="rail-footer">
          <button
            type="button"
            className="rail-item"
            onClick={toggleRail}
            aria-label={railCollapsed ? dict.nav.expandRail : dict.nav.collapseRail}
            data-testid="rail-toggle"
          >
            {railCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
            {!railCollapsed && <span>{dict.nav.collapseRail}</span>}
          </button>
          <button type="button" className="rail-item" onClick={handleLogout}>
            <LogOut size={18} />
            {!railCollapsed && <span>{dict.nav.logout}</span>}
          </button>
        </div>
      </aside>

      <div className="app-main">
        {/* Thin topbar */}
        <header className="topbar">
          <div className="topbar-search">
            <Search size={14} className="topbar-search-icon" />
            <input
              className="input"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder={dict.common.searchGlobal}
            />
          </div>

          <div className="topbar-actions">
            <LanguageSwitcher locale={locale} onChange={handleLocaleChange} />
            <Button
              variant="ghost"
              size="sm"
              aria-label="Notificações"
              onClick={() => setNotifOpen(true)}
            >
              <Bell size={16} />
            </Button>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Avatar name={user.name} url={user.avatarUrl} size={28} />
              <span style={{ fontSize: 13, fontWeight: 500 }}>{company.name}</span>
            </div>
          </div>
        </header>

        <main className={`page-content${activeNav === "inbox" ? " page-content--flush" : ""}`}>
          {activeNav === "inbox" && (
            <InboxView
              locale={locale}
              dict={dict}
              company={company}
              users={users}
              departments={departments}
              stages={stages}
              onboarding={onboarding}
              globalSearch={globalSearch}
              initialConversationId={focusConversationId}
              onNavigateTab={(t) => setActiveNav(t as NavKey)}
              onToast={pushToast}
              onRefreshOnboarding={() => void loadWorkspaceData()}
            />
          )}
          {activeNav === "pipeline" && (
            <PipelineView
              locale={locale}
              dict={dict}
              currentUser={user}
              stages={stages}
              onStagesChanged={() => void loadWorkspaceData()}
              onOpenConversation={(cid) => {
                setFocusConversationId(cid);
                setActiveNav("inbox");
              }}
              onToast={pushToast}
            />
          )}
          {activeNav === "contacts" && (
            <ContactsView dict={dict} globalSearch={globalSearch} onToast={pushToast} />
          )}
          {activeNav === "tasks" && (
            <TasksView locale={locale} dict={dict} users={users} onToast={pushToast} />
          )}
          {activeNav === "reports" && (
            <ReportsView locale={locale} dict={dict} currentUser={user} />
          )}
          {activeNav === "team" && (
            <TeamView
              dict={dict}
              currentUser={user}
              users={users}
              departments={departments}
              onRefresh={() => void loadWorkspaceData()}
              onToast={pushToast}
            />
          )}
          {activeNav === "channels" && (
            <ChannelsView
              dict={dict}
              company={company}
              currentUser={user}
              departments={departments}
              metaConfigured={metaConfigured}
              onToast={pushToast}
              onRefreshOnboarding={() => void loadWorkspaceData()}
            />
          )}
          {activeNav === "integrations" && (
            <IntegrationsView locale={locale} dict={dict} currentUser={user} onToast={pushToast} />
          )}
          {activeNav === "settings" && (
            <SettingsView
              dict={dict}
              company={company}
              currentUser={user}
              aiConfigured={aiConfigured}
              onCompanyUpdated={() => void loadSession()}
              onToast={pushToast}
            />
          )}
        </main>
      </div>

      {/* Mobile 390 bottom nav + More */}
      <nav className="mobile-nav" aria-label="Navegação móvel">
        {(["inbox", "pipeline", "contacts", "tasks"] as NavKey[]).map((key) => {
          const item = navItems.find((n) => n.key === key)!;
          return (
            <button
              key={key}
              type="button"
              className={`mobile-nav-btn${activeNav === key ? " mobile-nav-btn--active" : ""}`}
              onClick={() => setActiveNav(key)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          className={`mobile-nav-btn${["reports", "team", "channels", "integrations", "settings"].includes(activeNav) ? " mobile-nav-btn--active" : ""}`}
          onClick={() => setMoreOpen(true)}
        >
          <MoreHorizontal size={18} />
          <span>{dict.nav.more}</span>
        </button>
      </nav>

      {/* Mobile More modal */}
      <Modal open={moreOpen} title={dict.nav.more} onClose={() => setMoreOpen(false)}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {(
            [
              "reports",
              "team",
              "channels",
              ...(canViewIntegrations ? (["integrations"] as NavKey[]) : []),
              "settings",
            ] as NavKey[]
          ).map((key) => {
            const item = navItems.find((n) => n.key === key)!;
            return (
              <Button
                key={key}
                variant={activeNav === key ? "primary" : "secondary"}
                style={{ justifyContent: "flex-start" }}
                onClick={() => {
                  setActiveNav(key);
                  setMoreOpen(false);
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </Button>
            );
          })}
          <Button variant="ghost" style={{ justifyContent: "flex-start" }} onClick={handleLogout}>
            <LogOut size={16} />
            <span>{dict.nav.logout}</span>
          </Button>
        </div>
      </Modal>

      {/* Notifications modal */}
      <Modal open={notifOpen} title="Notificações" onClose={() => setNotifOpen(false)}>
        {notifications.length === 0 ? (
          <div style={{ color: "var(--ink-muted)" }}>{dict.common.empty}</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {notifications.map((n) => (
              <div
                key={n.id}
                style={{
                  padding: 10,
                  borderRadius: 6,
                  border: "1px solid var(--border)",
                  background: n.readAt ? "var(--surface)" : "var(--primary-soft)",
                }}
              >
                <div style={{ fontSize: 13 }}>{n.message}</div>
                <div className="num" style={{ color: "var(--ink-muted)", marginTop: 4 }}>
                  {formatDateTime(n.createdAt, locale)}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Toast stack */}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast${t.isError ? " toast--error" : ""}`}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
