import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  MessageSquare,
  PauseCircle,
  PlugZap,
  Plus,
  RefreshCw,
  XCircle,
} from "lucide-react";
import type {
  Contact,
  Deal,
  IntegrationCallbackItem,
  IntegrationPublicationItem,
  Locale,
  PipelineStage,
  User,
} from "@shared/types";
import { apiFetch, ApiError } from "../api";
import { formatCurrency, formatDateTime, type Dictionary } from "../i18n";
import { ActionMenu, Button, CustomSelect, Field, FillBar, Modal } from "../components/ui";

export function PipelineView({
  locale,
  dict,
  currentUser,
  stages,
  onStagesChanged,
  onOpenConversation,
  onToast,
}: {
  locale: Locale;
  dict: Dictionary;
  currentUser: User;
  stages: PipelineStage[];
  onStagesChanged: () => void;
  onOpenConversation: (conversationId: string) => void;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [dragDealId, setDragDealId] = useState<string | null>(null);

  const [newDealOpen, setNewDealOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [contactId, setContactId] = useState("");
  const [stageId, setStageId] = useState("");
  const [valueInput, setValueInput] = useState("1500");
  const [probInput, setProbInput] = useState("60");

  const [newStageOpen, setNewStageOpen] = useState(false);
  const [stageName, setStageName] = useState("");

  const [lossDeal, setLossDeal] = useState<Deal | null>(null);
  const [lossReason, setLossReason] = useState("");

  const [threadDeal, setThreadDeal] = useState<Deal | null>(null);
  const [threadPubs, setThreadPubs] = useState<IntegrationPublicationItem[]>([]);
  const [threadCbs, setThreadCbs] = useState<IntegrationCallbackItem[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [resendingPubId, setResendingPubId] = useState<string | null>(null);
  const isAdmin = currentUser.role === "admin";

  const openDeals = deals.filter((d) => d.status === "open");
  const openValueCents = openDeals.reduce((acc, d) => acc + d.valueCents, 0);
  const wonValueCents = deals
    .filter((d) => d.status === "won")
    .reduce((acc, d) => acc + d.valueCents, 0);

  const load = useCallback(async () => {
    const [dRes, cRes] = await Promise.all([
      apiFetch<{ deals: Deal[] }>("/api/deals"),
      apiFetch<{ contacts: Contact[] }>("/api/contacts"),
    ]);
    setDeals(dRes.deals);
    setContacts(cRes.contacts);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const moveDeal = async (dealId: string, nextStageId: string) => {
    try {
      await apiFetch(`/api/deals/${dealId}`, {
        method: "PATCH",
        body: { stageId: nextStageId },
      });
      await load();
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  const markStatus = async (dealId: string, status: "won" | "lost", reason?: string) => {
    try {
      const res = await apiFetch<{
        deal: Deal;
        integrationPublication?: {
          status: "published" | "failed" | "paused" | "none";
          lastError?: string | null;
        };
      }>(`/api/deals/${dealId}`, {
        method: "PATCH",
        body: { status, probability: status === "won" ? 100 : 0, lossReason: reason || null },
      });
      setLossDeal(null);
      setLossReason("");
      await load();
      if (status === "won" && res.integrationPublication) {
        if (res.integrationPublication.status === "published") {
          onToast(dict.pipeline.integrationToastPublished);
        } else if (res.integrationPublication.status === "failed") {
          onToast(dict.pipeline.integrationToastFailed, true);
        } else if (res.integrationPublication.status === "paused") {
          onToast(dict.pipeline.integrationToastPaused);
        } else {
          onToast(dict.common.won);
        }
      } else {
        onToast(status === "won" ? dict.common.won : dict.common.lost);
      }
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  const openIntegrationThread = async (deal: Deal) => {
    setThreadDeal(deal);
    setThreadLoading(true);
    try {
      const res = await apiFetch<{
        publications: IntegrationPublicationItem[];
        callbacks: IntegrationCallbackItem[];
      }>(`/api/deals/${deal.id}/integration-events`);
      setThreadPubs(res.publications);
      setThreadCbs(res.callbacks);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    } finally {
      setThreadLoading(false);
    }
  };

  const handleResendDealPub = async (pubId: string) => {
    setResendingPubId(pubId);
    try {
      const res = await apiFetch<{
        publication: IntegrationPublicationItem;
        alreadyPublished: boolean;
      }>(`/api/integrations/publications/${pubId}/resend`, { method: "POST" });
      if (threadDeal) {
        await openIntegrationThread(threadDeal);
      }
      await load();
      if (res.alreadyPublished) {
        onToast(dict.integrations.toastAlreadyPublished);
      } else if (res.publication.status === "published") {
        onToast(dict.integrations.toastResentOk);
      } else {
        onToast(dict.integrations.toastResentFailed, true);
      }
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    } finally {
      setResendingPubId(null);
    }
  };

  const handleCreateDeal = async () => {
    if (!title.trim() || !contactId) return;
    try {
      await apiFetch("/api/deals", {
        method: "POST",
        body: {
          title: title.trim(),
          contactId,
          stageId: stageId || stages[0]?.id,
          valueCents: Math.round(Number(valueInput.replace(",", ".") || 0) * 100),
          probability: Number(probInput || 50),
        },
      });
      setNewDealOpen(false);
      setTitle("");
      await load();
      onToast(dict.pipeline.newDeal);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  const handleCreateStage = async () => {
    if (!stageName.trim()) return;
    try {
      await apiFetch("/api/pipeline/stages", {
        method: "POST",
        body: { name: stageName.trim() },
      });
      setNewStageOpen(false);
      setStageName("");
      onStagesChanged();
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <h1 style={{ fontSize: 20 }}>{dict.pipeline.title}</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <Button variant="secondary" size="sm" onClick={() => setNewStageOpen(true)}>
            {dict.pipeline.newStage}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setStageId(stages[0]?.id || "");
              setContactId(contacts[0]?.id || "");
              setNewDealOpen(true);
            }}
            data-testid="pipeline-new-deal-btn"
          >
            <Plus size={14} />
            <span>{dict.pipeline.newDeal}</span>
          </Button>
        </div>
      </div>

      {/* Faixa compacta de resumo acima do quadro */}
      <div className="pipeline-summary" data-testid="pipeline-summary">
        <div className="pipeline-summary-item">
          <span className="pipeline-summary-label">{dict.pipeline.summaryOpenDeals}</span>
          <span className="pipeline-summary-value">{openDeals.length}</span>
        </div>
        <div className="pipeline-summary-item">
          <span className="pipeline-summary-label">{dict.pipeline.summaryOpenValue}</span>
          <span className="pipeline-summary-value">{formatCurrency(openValueCents, locale)}</span>
        </div>
        <div className="pipeline-summary-item">
          <span className="pipeline-summary-label">{dict.pipeline.summaryWonValue}</span>
          <span className="pipeline-summary-value">{formatCurrency(wonValueCents, locale)}</span>
        </div>
      </div>

      <div className="pipeline-board">
        {stages.map((st) => {
          const stageDeals = deals.filter((d) => d.stageId === st.id);
          const stageValueCents = stageDeals.reduce((acc, d) => acc + d.valueCents, 0);
          return (
            <div
              key={st.id}
              className="pipeline-col"
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragDealId) {
                  void moveDeal(dragDealId, st.id);
                  setDragDealId(null);
                }
              }}
            >
              <div
                style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
              >
                <strong style={{ fontSize: 13 }}>{st.name}</strong>
                <span className="num" style={{ color: "var(--ink-muted)" }}>
                  {stageDeals.length} · {formatCurrency(stageValueCents, locale)}
                </span>
              </div>

              {stageDeals.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--ink-muted)", padding: "8px 2px" }}>
                  {dict.pipeline.emptyDeals}
                </div>
              ) : (
                stageDeals.map((deal) => (
                  <div
                    key={deal.id}
                    className="deal-card"
                    draggable
                    onDragStart={() => setDragDealId(deal.id)}
                    data-testid={`deal-card-${deal.id}`}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                      <strong style={{ fontSize: 13 }}>{deal.title}</strong>
                      <ActionMenu
                        items={[
                          ...stages
                            .filter((s) => s.id !== deal.stageId)
                            .map((s) => ({
                              label: `${dict.pipeline.moveTo}: ${s.name}`,
                              icon: <ArrowRight size={13} />,
                              onClick: () => void moveDeal(deal.id, s.id),
                            })),
                          {
                            label: dict.pipeline.markWon,
                            icon: <CheckCircle2 size={13} />,
                            onClick: () => void markStatus(deal.id, "won"),
                          },
                          {
                            label: dict.pipeline.markLost,
                            icon: <XCircle size={13} />,
                            danger: true,
                            onClick: () => setLossDeal(deal),
                          },
                        ]}
                      />
                    </div>
                    <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                      {deal.contactName}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span className="num" style={{ fontWeight: 600 }}>
                        {formatCurrency(deal.valueCents, locale)} · {deal.probability}%
                      </span>
                      {deal.status === "won" && (
                        <span className="badge badge-ok">
                          <CheckCircle2 size={11} />
                          <span>{dict.common.won}</span>
                        </span>
                      )}
                      {deal.status === "lost" && (
                        <span className="badge badge-danger">
                          <XCircle size={11} />
                          <span>{dict.common.lost}</span>
                        </span>
                      )}
                    </div>
                    <FillBar fraction={deal.probability / 100} />
                    {deal.integrationSummary && deal.integrationSummary.status !== "none" && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 6,
                          flexWrap: "wrap",
                        }}
                      >
                        {deal.integrationSummary.status === "published" && (
                          <span
                            className="badge badge-ok"
                            data-testid={`deal-int-badge-${deal.id}`}
                          >
                            <PlugZap size={11} />
                            <span>{dict.pipeline.integrationPublished}</span>
                          </span>
                        )}
                        {deal.integrationSummary.status === "failed" && (
                          <span
                            className="badge badge-danger"
                            data-testid={`deal-int-badge-${deal.id}`}
                          >
                            <XCircle size={11} />
                            <span>{dict.pipeline.integrationFailed}</span>
                          </span>
                        )}
                        {deal.integrationSummary.status === "paused" && (
                          <span
                            className="badge badge-warn"
                            data-testid={`deal-int-badge-${deal.id}`}
                          >
                            <PauseCircle size={11} />
                            <span>{dict.pipeline.integrationPaused}</span>
                          </span>
                        )}
                        {deal.integrationSummary.status === "queued" && (
                          <span className="badge" data-testid={`deal-int-badge-${deal.id}`}>
                            <Clock size={11} />
                            <span>{dict.pipeline.integrationQueued}</span>
                          </span>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          style={{ padding: "0 6px", height: 24, fontSize: 12 }}
                          onClick={() => void openIntegrationThread(deal)}
                          data-testid={`deal-int-thread-btn-${deal.id}`}
                        >
                          <span>{dict.pipeline.integrationThread}</span>
                        </Button>
                      </div>
                    )}
                    {deal.conversationId && (
                      <Button
                        variant="ghost"
                        size="sm"
                        style={{ justifyContent: "flex-start", paddingLeft: 4 }}
                        onClick={() => onOpenConversation(deal.conversationId!)}
                      >
                        <MessageSquare size={13} />
                        <span>{dict.pipeline.openConversation}</span>
                      </Button>
                    )}
                  </div>
                ))
              )}
            </div>
          );
        })}
      </div>

      <Modal
        open={newDealOpen}
        title={dict.pipeline.newDeal}
        onClose={() => setNewDealOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setNewDealOpen(false)}>
              {dict.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleCreateDeal} data-testid="deal-save-btn">
              {dict.common.create}
            </Button>
          </>
        }
      >
        <Field label={dict.pipeline.dealTitle}>
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            data-testid="deal-title-input"
          />
        </Field>
        <Field label={dict.pipeline.contact}>
          <CustomSelect
            searchable
            value={contactId}
            onChange={setContactId}
            options={contacts.map((c) => ({ value: c.id, label: c.name }))}
            testId="deal-contact-select"
          />
        </Field>
        <Field label={dict.pipeline.stageName}>
          <CustomSelect
            value={stageId}
            onChange={setStageId}
            options={stages.map((s) => ({ value: s.id, label: s.name }))}
          />
        </Field>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <Field label={dict.pipeline.value}>
            <input
              className="input"
              value={valueInput}
              onChange={(e) => setValueInput(e.target.value)}
            />
          </Field>
          <Field label={dict.pipeline.probability}>
            <input
              className="input"
              value={probInput}
              onChange={(e) => setProbInput(e.target.value)}
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={newStageOpen}
        title={dict.pipeline.newStage}
        onClose={() => setNewStageOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setNewStageOpen(false)}>
              {dict.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleCreateStage}>
              {dict.common.create}
            </Button>
          </>
        }
      >
        <Field label={dict.pipeline.stageName}>
          <input
            className="input"
            value={stageName}
            onChange={(e) => setStageName(e.target.value)}
          />
        </Field>
      </Modal>

      <Modal
        open={Boolean(lossDeal)}
        title={dict.pipeline.markLost}
        onClose={() => setLossDeal(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setLossDeal(null)}>
              {dict.common.cancel}
            </Button>
            <Button
              variant="danger"
              onClick={() => lossDeal && void markStatus(lossDeal.id, "lost", lossReason)}
            >
              {dict.common.confirm}
            </Button>
          </>
        }
      >
        <Field label={dict.pipeline.lossReason}>
          <input
            className="input"
            value={lossReason}
            onChange={(e) => setLossReason(e.target.value)}
          />
        </Field>
      </Modal>

      <Modal
        open={Boolean(threadDeal)}
        title={
          threadDeal
            ? `${dict.pipeline.integrationThread} · ${threadDeal.title}`
            : dict.pipeline.integrationThread
        }
        onClose={() => setThreadDeal(null)}
        footer={
          <Button variant="secondary" onClick={() => setThreadDeal(null)}>
            {dict.common.close}
          </Button>
        }
      >
        {threadLoading ? (
          <div style={{ color: "var(--ink-muted)" }}>{dict.common.loading}</div>
        ) : threadPubs.length === 0 && threadCbs.length === 0 ? (
          <div style={{ color: "var(--ink-muted)", fontSize: 13 }}>
            {dict.pipeline.integrationEmptyThread}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {threadPubs.map((pub) => (
              <div
                key={pub.id}
                style={{
                  padding: 10,
                  borderRadius: 6,
                  border: "1px solid var(--border)",
                  background: "var(--surface-subtle)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <strong className="mono">{pub.eventType}</strong>
                  <span
                    className={`badge${pub.status === "published" ? " badge-ok" : pub.status === "failed" ? " badge-danger" : pub.status === "paused" ? " badge-warn" : ""}`}
                  >
                    {pub.status === "published"
                      ? dict.integrations.statusPublished
                      : pub.status === "failed"
                        ? dict.integrations.statusFailed
                        : pub.status === "paused"
                          ? dict.integrations.statusPausedPub
                          : dict.integrations.statusQueued}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                  {pub.environment === "sandbox"
                    ? dict.integrations.envSandbox
                    : dict.integrations.envProduction}{" "}
                  · {dict.integrations.colAttempts}: {pub.attempts} ·{" "}
                  <span className="num">{formatDateTime(pub.createdAt, locale)}</span>
                </div>
                {pub.lastError && (
                  <div style={{ fontSize: 12, color: "var(--danger)" }}>{pub.lastError}</div>
                )}
                {isAdmin && (pub.status === "failed" || pub.status === "paused") && (
                  <div>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={resendingPubId === pub.id}
                      onClick={() => void handleResendDealPub(pub.id)}
                    >
                      <RefreshCw size={12} />
                      <span>{dict.integrations.resend}</span>
                    </Button>
                  </div>
                )}
              </div>
            ))}
            {threadCbs.map((cb) => (
              <div
                key={cb.id}
                style={{
                  padding: 10,
                  borderRadius: 6,
                  border: "1px solid var(--border)",
                  background: "var(--surface)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <strong className="mono">{cb.eventType}</strong>
                  <span className="num" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    {formatDateTime(cb.receivedAt, locale)}
                  </span>
                </div>
                {cb.summary && (
                  <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>{cb.summary}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
