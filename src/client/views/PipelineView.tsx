import { useCallback, useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, MessageSquare, Plus, XCircle } from "lucide-react";
import type { Contact, Deal, Locale, PipelineStage } from "@shared/types";
import { apiFetch, ApiError } from "../api";
import { formatCurrency, type Dictionary } from "../i18n";
import { ActionMenu, Button, CustomSelect, Field, Modal } from "../components/ui";

export function PipelineView({
  locale,
  dict,
  stages,
  onStagesChanged,
  onOpenConversation,
  onToast,
}: {
  locale: Locale;
  dict: Dictionary;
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
      await apiFetch(`/api/deals/${dealId}`, {
        method: "PATCH",
        body: { status, probability: status === "won" ? 100 : 0, lossReason: reason || null },
      });
      setLossDeal(null);
      setLossReason("");
      await load();
      onToast(status === "won" ? dict.common.won : dict.common.lost);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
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

      <div className="pipeline-board">
        {stages.map((st) => {
          const stageDeals = deals.filter((d) => d.stageId === st.id);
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
                <span className="mono" style={{ color: "var(--ink-muted)" }}>
                  {stageDeals.length}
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
                      <span className="mono" style={{ fontWeight: 600 }}>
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
    </div>
  );
}
