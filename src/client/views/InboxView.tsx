import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  Briefcase,
  CheckCircle2,
  Clock,
  Globe,
  Instagram,
  MessageCircle,
  MessageSquare,
  PanelRight,
  Plus,
  Send,
  Sparkles,
  StickyNote,
  UserCheck,
  UserMinus,
  X,
  Zap,
} from "lucide-react";
import type {
  CannedResponse,
  ChannelType,
  Company,
  Contact,
  Conversation,
  Deal,
  Department,
  Locale,
  Message,
  OnboardingState,
  PipelineStage,
  TaskItem,
  User,
} from "@shared/types";
import { apiFetch, ApiError } from "../api";
import { formatCurrency, formatDateOnly, formatDateTime, type Dictionary } from "../i18n";
import {
  ActionMenu,
  Avatar,
  Button,
  CustomDatePicker,
  CustomSelect,
  Field,
  InlineConfirmButton,
  Modal,
  Tabs,
} from "../components/ui";

export function ChannelBadge({ type }: { type: ChannelType }) {
  const icon =
    type === "whatsapp" ? (
      <MessageCircle size={12} />
    ) : type === "instagram" ? (
      <Instagram size={12} />
    ) : type === "messenger" ? (
      <MessageSquare size={12} />
    ) : (
      <Globe size={12} />
    );
  const label =
    type === "whatsapp"
      ? "WhatsApp"
      : type === "instagram"
        ? "Instagram"
        : type === "messenger"
          ? "Messenger"
          : "Chat web";
  return (
    <span className="badge badge-info">
      {icon}
      <span>{label}</span>
    </span>
  );
}

export function StatusBadge({ status, dict }: { status: string; dict: Dictionary }) {
  if (status === "resolved") {
    return (
      <span className="badge badge-ok">
        <CheckCircle2 size={12} />
        <span>{dict.common.resolved}</span>
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span className="badge badge-warn">
        <Clock size={12} />
        <span>{dict.common.pending}</span>
      </span>
    );
  }
  return (
    <span className="badge badge-info">
      <MessageSquare size={12} />
      <span>{dict.common.open}</span>
    </span>
  );
}

/**
 * SLA discreto: cumprido (respondido dentro do prazo), estourado
 * (vencido sem resposta ou respondido tarde) ou no prazo.
 */
export function SlaBadge({
  conv,
  dict,
}: {
  conv: Pick<Conversation, "slaDueAt" | "firstResponseAt">;
  dict: Dictionary;
}) {
  if (!conv.slaDueAt) return null;
  const dueAt = new Date(conv.slaDueAt).getTime();
  if (Number.isNaN(dueAt)) return null;
  const respondedAt = conv.firstResponseAt ? new Date(conv.firstResponseAt).getTime() : null;
  let tone: "ok" | "warn" | "danger";
  let label: string;
  if (respondedAt !== null && !Number.isNaN(respondedAt)) {
    if (respondedAt <= dueAt) {
      tone = "ok";
      label = dict.reports.slaMet;
    } else {
      tone = "danger";
      label = dict.reports.slaBreached;
    }
  } else if (Date.now() > dueAt) {
    tone = "danger";
    label = dict.reports.slaBreached;
  } else {
    tone = "warn";
    label = dict.inbox.slaOnTrack;
  }
  return (
    <span className={`badge badge-${tone}`}>
      <Clock size={12} />
      <span>{label}</span>
    </span>
  );
}

export function InboxView({
  locale,
  dict,
  company,
  users,
  departments,
  stages,
  onboarding,
  globalSearch,
  initialConversationId,
  onNavigateTab,
  onToast,
  onRefreshOnboarding,
}: {
  locale: Locale;
  dict: Dictionary;
  company: Company;
  users: User[];
  departments: Department[];
  stages: PipelineStage[];
  onboarding: OnboardingState | null;
  globalSearch: string;
  initialConversationId: string | null;
  onNavigateTab: (tab: string) => void;
  onToast: (msg: string, isError?: boolean) => void;
  onRefreshOnboarding: () => void;
}) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId);
  const [detail, setDetail] = useState<{
    conversation: Conversation;
    messages: Message[];
    contact: Contact;
    deals: Deal[];
    tasks: TaskItem[];
  } | null>(null);
  const [showContext, setShowContext] = useState(true);
  const [canned, setCanned] = useState<CannedResponse[]>([]);

  // Filters
  const [search, setSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Composer
  const [composerMode, setComposerMode] = useState<"reply" | "note">("reply");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  // Modals
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferDept, setTransferDept] = useState("");
  const [transferUser, setTransferUser] = useState("");
  const [transferReason, setTransferReason] = useState("");

  const [dealModalOpen, setDealModalOpen] = useState(false);
  const [dealTitle, setDealTitle] = useState("");
  const [dealValue, setDealValue] = useState("0");
  const [dealStage, setDealStage] = useState("");

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    if (initialConversationId) setSelectedId(initialConversationId);
  }, [initialConversationId]);

  const loadList = useCallback(async () => {
    const params = new URLSearchParams();
    const effectiveQ = (search || globalSearch).trim();
    if (effectiveQ) params.set("q", effectiveQ);
    if (channelFilter) params.set("channelType", channelFilter);
    if (deptFilter) params.set("departmentId", deptFilter);
    if (statusFilter) params.set("status", statusFilter);
    try {
      const res = await apiFetch<{ conversations: Conversation[] }>(
        `/api/conversations?${params.toString()}`,
      );
      setConversations(res.conversations);
    } finally {
      setLoadingList(false);
    }
  }, [search, globalSearch, channelFilter, deptFilter, statusFilter]);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const res = await apiFetch<{
        conversation: Conversation;
        messages: Message[];
        contact: Contact;
        deals: Deal[];
        tasks: TaskItem[];
      }>(`/api/conversations/${id}`);
      setDetail(res);
    } catch {
      setDetail(null);
    }
  }, []);

  useEffect(() => {
    void loadList();
    const t = window.setInterval(() => void loadList(), 3500);
    return () => window.clearInterval(t);
  }, [loadList]);

  useEffect(() => {
    apiFetch<{ cannedResponses: CannedResponse[] }>("/api/canned-responses")
      .then((r) => setCanned(r.cannedResponses))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    void loadDetail(selectedId);
    const t = window.setInterval(() => void loadDetail(selectedId), 3000);
    return () => window.clearInterval(t);
  }, [selectedId, loadDetail]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !draft.trim()) return;
    setSending(true);
    try {
      const res = await apiFetch<{
        message: Message;
        delivery?: { ok: boolean; error?: string };
      }>(`/api/conversations/${selectedId}/messages`, {
        method: "POST",
        body: { body: draft.trim(), internal: composerMode === "note" },
      });
      setDraft("");
      if (res.delivery && !res.delivery.ok) {
        onToast(`${dict.inbox.deliveryFailed}: ${res.delivery.error || ""}`, true);
      }
      await Promise.all([loadDetail(selectedId), loadList()]);
      onRefreshOnboarding();
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    } finally {
      setSending(false);
    }
  };

  const handleAiSuggest = async () => {
    if (!selectedId) return;
    try {
      const res = await apiFetch<{ configured: boolean; suggestion?: string; message?: string }>(
        `/api/conversations/${selectedId}/ai-suggest`,
        { method: "POST" },
      );
      if (!res.configured) {
        onToast(dict.inbox.aiNotConfigured);
        return;
      }
      if (res.suggestion) {
        setComposerMode("reply");
        setDraft(res.suggestion);
      }
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  const handleTransfer = async () => {
    if (!selectedId) return;
    try {
      await apiFetch(`/api/conversations/${selectedId}/transfer`, {
        method: "POST",
        body: {
          departmentId: transferDept || null,
          assignedUserId: transferUser === "__auto__" ? undefined : transferUser || null,
          reason: transferReason.trim() || undefined,
        },
      });
      setTransferOpen(false);
      setTransferReason("");
      await Promise.all([loadDetail(selectedId), loadList()]);
      onToast(dict.inbox.transfer);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  const handleStatusToggle = async () => {
    if (!detail) return;
    const next = detail.conversation.status === "resolved" ? "open" : "resolved";
    await apiFetch(`/api/conversations/${detail.conversation.id}`, {
      method: "PATCH",
      body: { status: next },
    });
    await Promise.all([loadDetail(detail.conversation.id), loadList()]);
  };

  const handleCreateDeal = async () => {
    if (!detail) return;
    await apiFetch("/api/deals", {
      method: "POST",
      body: {
        conversationId: detail.conversation.id,
        contactId: detail.contact.id,
        stageId: dealStage || stages[0]?.id,
        title: dealTitle.trim() || `Negócio — ${detail.contact.name}`,
        valueCents: Math.round(Number(dealValue.replace(",", ".") || 0) * 100),
      },
    });
    setDealModalOpen(false);
    setDealTitle("");
    setDealValue("0");
    await loadDetail(detail.conversation.id);
    onToast(dict.inbox.newDeal);
  };

  const handleCreateTask = async () => {
    if (!detail || !taskTitle.trim()) return;
    await apiFetch("/api/tasks", {
      method: "POST",
      body: {
        conversationId: detail.conversation.id,
        contactId: detail.contact.id,
        title: taskTitle.trim(),
        dueAt: `${taskDue}T12:00:00.000Z`,
      },
    });
    setTaskModalOpen(false);
    setTaskTitle("");
    await loadDetail(detail.conversation.id);
    onToast(dict.inbox.newTask);
  };

  const activeChips: Array<{ key: string; label: string; clear: () => void }> = [];
  if (channelFilter) {
    activeChips.push({
      key: "ch",
      label: `${dict.inbox.channelFilter}: ${channelFilter}`,
      clear: () => setChannelFilter(""),
    });
  }
  if (deptFilter) {
    const depName = departments.find((d) => d.id === deptFilter)?.name || deptFilter;
    activeChips.push({
      key: "dep",
      label: `${dict.inbox.departmentFilter}: ${depName}`,
      clear: () => setDeptFilter(""),
    });
  }
  if (statusFilter) {
    activeChips.push({
      key: "st",
      label: `${dict.inbox.statusFilter}: ${statusFilter}`,
      clear: () => setStatusFilter(""),
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {onboarding && !onboarding.completed && (
        <div
          style={{
            background: "var(--surface)",
            borderBottom: "1px solid var(--border)",
            padding: "10px 16px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
          data-testid="onboarding-banner"
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <strong style={{ fontSize: 13 }}>{dict.onboarding.title}:</strong>
            <span className={`badge ${onboarding.hasChannel ? "badge-ok" : "badge-warn"}`}>
              <CheckCircle2 size={12} />
              <span>1. {dict.onboarding.stepChannel}</span>
            </span>
            <span
              className={`badge ${onboarding.hasDepartmentWithMembers ? "badge-ok" : "badge-warn"}`}
            >
              <CheckCircle2 size={12} />
              <span>2. {dict.onboarding.stepTeam}</span>
            </span>
            <span className={`badge ${onboarding.hasConversation ? "badge-ok" : "badge-warn"}`}>
              <CheckCircle2 size={12} />
              <span>3. {dict.onboarding.stepConversation}</span>
            </span>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {!onboarding.hasChannel && (
              <Button size="sm" variant="primary" onClick={() => onNavigateTab("channels")}>
                {dict.onboarding.goToChannels}
              </Button>
            )}
            {onboarding.hasChannel && !onboarding.hasDepartmentWithMembers && (
              <Button size="sm" variant="primary" onClick={() => onNavigateTab("team")}>
                {dict.onboarding.goToTeam}
              </Button>
            )}
            {onboarding.hasChannel &&
              onboarding.hasDepartmentWithMembers &&
              !onboarding.hasConversation && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => window.open(`/chat/${company.slug}`, "_blank")}
                >
                  {dict.onboarding.openWebchat}
                </Button>
              )}
          </div>
        </div>
      )}

      <div className={`inbox-layout${showContext && detail ? " inbox-layout--with-context" : ""}`}>
        {/* Zone 1: Conversation List */}
        <section
          className={`inbox-list-pane${selectedId ? " inbox-list-pane--mobile-hidden" : ""}`}
          aria-label={dict.inbox.title}
        >
          <div className="inbox-filters">
            <input
              className="input"
              style={{ height: 32, fontSize: 13 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={dict.inbox.searchPlaceholder}
              data-testid="inbox-search"
            />
            <div className="inbox-filter-row">
              <CustomSelect
                size="sm"
                searchable
                value={channelFilter}
                onChange={setChannelFilter}
                placeholder={`${dict.inbox.channelFilter}: ${dict.common.all}`}
                options={[
                  { value: "", label: `${dict.inbox.channelFilter}: ${dict.common.all}` },
                  { value: "whatsapp", label: "WhatsApp" },
                  { value: "instagram", label: "Instagram" },
                  { value: "messenger", label: "Messenger" },
                  { value: "webchat", label: dict.landing.sample.webchat },
                ]}
              />
              <CustomSelect
                size="sm"
                searchable
                value={deptFilter}
                onChange={setDeptFilter}
                placeholder={`${dict.inbox.departmentFilter}: ${dict.common.all}`}
                options={[
                  { value: "", label: `${dict.inbox.departmentFilter}: ${dict.common.all}` },
                  ...departments.map((d) => ({ value: d.id, label: d.name })),
                ]}
              />
              <CustomSelect
                size="sm"
                value={statusFilter}
                onChange={setStatusFilter}
                placeholder={`${dict.inbox.statusFilter}: ${dict.common.all}`}
                options={[
                  { value: "", label: `${dict.inbox.statusFilter}: ${dict.common.all}` },
                  { value: "open", label: dict.common.open },
                  { value: "pending", label: dict.common.pending },
                  { value: "resolved", label: dict.common.resolved },
                ]}
              />
            </div>
            {activeChips.length > 0 && (
              <div className="inbox-chips">
                {activeChips.map((chip) => (
                  <span key={chip.key} className="chip">
                    <span>{chip.label}</span>
                    <button
                      type="button"
                      className="chip-remove"
                      onClick={chip.clear}
                      aria-label={dict.common.clearFilters}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="inbox-list">
            {loadingList ? (
              <div style={{ padding: 20, color: "var(--ink-muted)" }}>{dict.common.loading}</div>
            ) : conversations.length === 0 ? (
              <div
                style={{
                  padding: 24,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  alignItems: "flex-start",
                }}
              >
                <strong style={{ fontSize: 15 }}>{dict.inbox.emptyTitle}</strong>
                <span style={{ fontSize: 13, color: "var(--ink-muted)" }}>
                  {dict.inbox.emptyBody}
                </span>
                <Button variant="primary" size="sm" onClick={() => onNavigateTab("channels")}>
                  {dict.inbox.emptyCta}
                </Button>
              </div>
            ) : (
              conversations.map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  className={`conv-row${conv.id === selectedId ? " conv-row--selected" : ""}`}
                  onClick={() => setSelectedId(conv.id)}
                  data-testid={`conv-item-${conv.id}`}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                      <Avatar name={conv.contactName} url={conv.contactAvatarUrl} size={28} />
                      <strong
                        style={{
                          fontSize: 13,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {conv.contactName}
                      </strong>
                    </div>
                    <span className="num" style={{ color: "var(--ink-muted)", flexShrink: 0 }}>
                      {formatDateTime(conv.lastMessageAt, locale)}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 13,
                      color: "var(--ink-muted)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {conv.lastMessagePreview || "—"}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <ChannelBadge type={conv.channelType} />
                    {conv.departmentName && (
                      <span className="badge badge-neutral">{conv.departmentName}</span>
                    )}
                    <StatusBadge status={conv.status} dict={dict} />
                    <SlaBadge conv={conv} dict={dict} />
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        {/* Zone 2: Conversation Thread */}
        <section
          className={`inbox-thread-pane${!selectedId ? " inbox-thread-pane--mobile-hidden" : ""}`}
        >
          {!detail ? (
            <div
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--ink-muted)",
                padding: 24,
                textAlign: "center",
              }}
            >
              {dict.inbox.selectConversation}
            </div>
          ) : (
            <>
              <header className="thread-header">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mobile-only"
                    onClick={() => setSelectedId(null)}
                    aria-label={dict.common.back}
                  >
                    <ArrowLeft size={16} />
                  </Button>
                  <Avatar name={detail.contact.name} url={detail.contact.avatarUrl} size={34} />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>{detail.contact.name}</div>
                    <div
                      style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}
                    >
                      <ChannelBadge type={detail.conversation.channelType} />
                      <SlaBadge conv={detail.conversation} dict={dict} />
                      <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                        {detail.conversation.departmentName || "—"} ·{" "}
                        {detail.conversation.assignedUserName || dict.inbox.unassigned}
                      </span>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setTransferDept(detail.conversation.departmentId || "");
                      setTransferUser("__auto__");
                      setTransferOpen(true);
                    }}
                    data-testid="inbox-transfer-btn"
                  >
                    <ArrowRightLeft size={14} />
                    <span>{dict.inbox.transfer}</span>
                  </Button>
                  <InlineConfirmButton
                    label={
                      detail.conversation.status === "resolved"
                        ? dict.inbox.reopen
                        : dict.inbox.resolve
                    }
                    confirmLabel={dict.common.confirm}
                    onConfirm={handleStatusToggle}
                    icon={<CheckCircle2 size={14} />}
                  />
                  <ActionMenu
                    items={[
                      {
                        label: dict.inbox.claim,
                        icon: <UserCheck size={14} />,
                        onClick: async () => {
                          await apiFetch(`/api/conversations/${detail.conversation.id}/claim`, {
                            method: "POST",
                          });
                          await Promise.all([loadDetail(detail.conversation.id), loadList()]);
                        },
                      },
                      {
                        label: dict.inbox.returnQueue,
                        icon: <UserMinus size={14} />,
                        onClick: async () => {
                          await apiFetch(`/api/conversations/${detail.conversation.id}/unassign`, {
                            method: "POST",
                          });
                          await Promise.all([loadDetail(detail.conversation.id), loadList()]);
                        },
                      },
                    ]}
                  />
                  <Button
                    variant={showContext ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setShowContext((v) => !v)}
                    aria-label={dict.inbox.contextToggle}
                  >
                    <PanelRight size={15} />
                  </Button>
                </div>
              </header>

              <div className="thread-messages">
                {detail.messages.map((m) => {
                  const cls =
                    m.direction === "inbound"
                      ? "bubble bubble-in"
                      : m.direction === "outbound"
                        ? "bubble bubble-out"
                        : m.direction === "internal"
                          ? "bubble bubble-internal"
                          : "bubble bubble-system";
                  return (
                    <div key={m.id} className={cls}>
                      {m.direction === "internal" && (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 5,
                            fontSize: 11,
                            fontWeight: 600,
                            marginBottom: 3,
                            color: "var(--warn)",
                          }}
                        >
                          <StickyNote size={12} />
                          <span>
                            {dict.inbox.modeNote} · {m.senderName || "—"}
                          </span>
                        </div>
                      )}
                      <div>{m.body}</div>
                      <div
                        className="num"
                        style={{
                          fontSize: 11,
                          marginTop: 4,
                          opacity: m.direction === "outbound" ? 0.78 : 0.65,
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        {m.senderName && m.direction === "outbound" && (
                          <span>{m.senderName} ·</span>
                        )}
                        <span>{formatDateTime(m.createdAt, locale)}</span>
                        {m.deliveryStatus === "failed" && (
                          <span
                            style={{
                              color: m.direction === "outbound" ? "#ffb4a9" : "var(--danger)",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            <AlertCircle size={12} />
                            <span>{m.deliveryError || dict.inbox.deliveryFailed}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form className="thread-composer" onSubmit={handleSend}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <Tabs
                    value={composerMode}
                    onChange={(v) => setComposerMode(v as "reply" | "note")}
                    tabs={[
                      { id: "reply", label: dict.inbox.modeReply },
                      { id: "note", label: dict.inbox.modeNote },
                    ]}
                  />
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    {canned.length > 0 && (
                      <div style={{ width: 170 }}>
                        <CustomSelect
                          size="sm"
                          searchable
                          value=""
                          placeholder={dict.inbox.cannedResponses}
                          options={canned.map((c) => ({
                            value: c.id,
                            label: `/${c.shortcut} — ${c.title}`,
                          }))}
                          onChange={(cid) => {
                            const found = canned.find((c) => c.id === cid);
                            if (found)
                              setDraft((prev) => (prev ? `${prev} ${found.body}` : found.body));
                          }}
                        />
                      </div>
                    )}
                    <Button variant="ghost" size="sm" onClick={handleAiSuggest}>
                      <Sparkles size={14} />
                      <span>{dict.inbox.aiSuggest}</span>
                    </Button>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                  <textarea
                    className="textarea"
                    style={{ minHeight: 58 }}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={
                      composerMode === "note"
                        ? dict.inbox.notePlaceholder
                        : dict.inbox.replyPlaceholder
                    }
                    data-testid="inbox-composer"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={sending || !draft.trim()}
                    data-testid="inbox-send-btn"
                  >
                    {composerMode === "note" ? <StickyNote size={15} /> : <Send size={15} />}
                    <span>
                      {composerMode === "note" ? dict.inbox.saveNote : dict.inbox.sendReply}
                    </span>
                  </Button>
                </div>
              </form>
            </>
          )}
        </section>

        {/* Zone 3: Contact Context Panel (on-demand) */}
        {showContext && detail && (
          <aside className="inbox-context-pane" aria-label={dict.inbox.contextToggle}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Avatar name={detail.contact.name} url={detail.contact.avatarUrl} size={42} />
              <div>
                <div style={{ fontWeight: 600 }}>{detail.contact.name}</div>
                <div className="mono" style={{ color: "var(--ink-muted)" }}>
                  {detail.contact.phone || detail.contact.email || "—"}
                </div>
              </div>
            </div>

            <div>
              <div className="routing-col-title" style={{ marginBottom: 6 }}>
                {dict.inbox.identities}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {detail.contact.identities.map((idn) => (
                  <div
                    key={idn.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 6,
                      padding: "6px 8px",
                      background: "var(--surface-subtle)",
                      borderRadius: 6,
                      border: "1px solid var(--border)",
                    }}
                  >
                    <ChannelBadge type={idn.channelType} />
                    <span className="mono">{idn.handle || idn.externalId}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 6,
                }}
              >
                <span className="routing-col-title">{dict.inbox.linkedDeals}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDealStage(stages[0]?.id || "");
                    setDealTitle(`Negócio — ${detail.contact.name}`);
                    setDealModalOpen(true);
                  }}
                >
                  <Plus size={13} />
                  <span>{dict.inbox.newDeal}</span>
                </Button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {detail.deals.length === 0 ? (
                  <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>—</span>
                ) : (
                  detail.deals.map((dl) => (
                    <div key={dl.id} className="deal-card">
                      <div
                        style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}
                      >
                        <Briefcase size={13} />
                        <span>{dl.title}</span>
                      </div>
                      <div className="num" style={{ color: "var(--ink-muted)" }}>
                        {dl.stageName} · {formatCurrency(dl.valueCents, locale)} · {dl.probability}%
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 6,
                }}
              >
                <span className="routing-col-title">{dict.inbox.linkedTasks}</span>
                <Button variant="ghost" size="sm" onClick={() => setTaskModalOpen(true)}>
                  <Plus size={13} />
                  <span>{dict.inbox.newTask}</span>
                </Button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {detail.tasks.length === 0 ? (
                  <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>—</span>
                ) : (
                  detail.tasks.map((tk) => (
                    <div key={tk.id} className="deal-card">
                      <div
                        style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 500 }}
                      >
                        <Zap size={13} />
                        <span>{tk.title}</span>
                      </div>
                      <div className="num" style={{ color: "var(--ink-muted)" }}>
                        {formatDateOnly(tk.dueAt, locale)} · {tk.status}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Transfer modal */}
      <Modal
        open={transferOpen}
        title={dict.inbox.transferTitle}
        onClose={() => setTransferOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTransferOpen(false)}>
              {dict.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleTransfer} data-testid="transfer-confirm-btn">
              {dict.inbox.transfer}
            </Button>
          </>
        }
      >
        <Field label={dict.inbox.department}>
          <CustomSelect
            value={transferDept}
            onChange={setTransferDept}
            options={departments.map((d) => ({ value: d.id, label: d.name }))}
            testId="transfer-dept-select"
          />
        </Field>
        <Field label={dict.inbox.assignee}>
          <CustomSelect
            value={transferUser}
            onChange={setTransferUser}
            options={[
              { value: "__auto__", label: "Distribuição automática" },
              { value: "", label: dict.inbox.unassigned },
              ...users.filter((u) => u.active).map((u) => ({ value: u.id, label: u.name })),
            ]}
          />
        </Field>
        <Field label={dict.inbox.transferReason}>
          <input
            className="input"
            value={transferReason}
            onChange={(e) => setTransferReason(e.target.value)}
            data-testid="transfer-reason-input"
          />
        </Field>
      </Modal>

      {/* Quick Deal modal */}
      <Modal
        open={dealModalOpen}
        title={dict.inbox.newDeal}
        onClose={() => setDealModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDealModalOpen(false)}>
              {dict.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleCreateDeal}>
              {dict.common.create}
            </Button>
          </>
        }
      >
        <Field label={dict.pipeline.dealTitle}>
          <input
            className="input"
            value={dealTitle}
            onChange={(e) => setDealTitle(e.target.value)}
          />
        </Field>
        <Field label={dict.pipeline.value}>
          <input
            className="input"
            value={dealValue}
            onChange={(e) => setDealValue(e.target.value)}
          />
        </Field>
        <Field label={dict.pipeline.stageName}>
          <CustomSelect
            value={dealStage}
            onChange={setDealStage}
            options={stages.map((s) => ({ value: s.id, label: s.name }))}
          />
        </Field>
      </Modal>

      {/* Quick Task modal */}
      <Modal
        open={taskModalOpen}
        title={dict.inbox.newTask}
        onClose={() => setTaskModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTaskModalOpen(false)}>
              {dict.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleCreateTask}>
              {dict.common.create}
            </Button>
          </>
        }
      >
        <Field label={dict.tasks.newTask}>
          <input
            className="input"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
          />
        </Field>
        <Field label={dict.tasks.dueDate}>
          <CustomDatePicker value={taskDue} onChange={setTaskDue} locale={locale} />
        </Field>
      </Modal>
    </div>
  );
}
