import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  PauseCircle,
  PlayCircle,
  PlugZap,
  RefreshCw,
  ShieldAlert,
  Wrench,
  XCircle,
} from "lucide-react";
import type {
  IntegrationCallbackItem,
  IntegrationEnvironment,
  IntegrationItem,
  IntegrationPublicationItem,
  Locale,
  ModuleApiKeyItem,
  User,
} from "@shared/types";
import { apiFetch, ApiError } from "../api";
import { formatDateTime, type Dictionary } from "../i18n";
import {
  Button,
  CustomSelect,
  Field,
  InlineConfirmButton,
  Modal,
  Tabs,
  Tooltip,
} from "../components/ui";

export function IntegrationsView({
  locale,
  dict,
  currentUser,
  onToast,
}: {
  locale: Locale;
  dict: Dictionary;
  currentUser: User;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const isAdmin = currentUser.role === "admin";
  const canRead = currentUser.role === "admin" || currentUser.role === "supervisor";

  const [loading, setLoading] = useState(true);
  const [encryptionConfigured, setEncryptionConfigured] = useState(true);
  const [publicBaseUrlConfigured, setPublicBaseUrlConfigured] = useState(true);
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);
  const [publications, setPublications] = useState<IntegrationPublicationItem[]>([]);
  const [callbacks, setCallbacks] = useState<IntegrationCallbackItem[]>([]);
  const [logTab, setLogTab] = useState("publications");

  // Configure / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<IntegrationItem | null>(null);
  const [environment, setEnvironment] = useState<IntegrationEnvironment>("sandbox");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [callbackSecret, setCallbackSecret] = useState("");
  const [saving, setSaving] = useState(false);

  // One-time generated callback secret modal
  const [generatedSecret, setGeneratedSecret] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);

  // Module API keys (for external shell)
  const [moduleKeys, setModuleKeys] = useState<ModuleApiKeyItem[]>([]);
  const [moduleKeyFormOpen, setModuleKeyFormOpen] = useState(false);
  const [moduleKeyName, setModuleKeyName] = useState("");
  const [moduleKeyEnv, setModuleKeyEnv] = useState<IntegrationEnvironment>("sandbox");
  const [savingModuleKey, setSavingModuleKey] = useState(false);
  const [generatedModuleKey, setGeneratedModuleKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    try {
      const [res, keysRes] = await Promise.all([
        apiFetch<{
          encryptionConfigured: boolean;
          publicBaseUrlConfigured: boolean;
          integrations: IntegrationItem[];
        }>("/api/integrations"),
        apiFetch<{ keys: ModuleApiKeyItem[] }>("/api/module-keys"),
      ]);
      setEncryptionConfigured(res.encryptionConfigured);
      setPublicBaseUrlConfigured(res.publicBaseUrlConfigured);
      setIntegrations(res.integrations);
      setModuleKeys(keysRes.keys);

      if (res.integrations.length > 0) {
        const logs = await Promise.all(
          res.integrations.map((integ) =>
            apiFetch<{
              publications: IntegrationPublicationItem[];
              callbacks: IntegrationCallbackItem[];
            }>(`/api/integrations/${integ.id}/publications`),
          ),
        );
        const allPubs = logs
          .flatMap((l) => l.publications)
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        const allCbs = logs
          .flatMap((l) => l.callbacks)
          .sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
        setPublications(allPubs);
        setCallbacks(allCbs);
      } else {
        setPublications([]);
        setCallbacks([]);
      }
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    } finally {
      setLoading(false);
    }
  }, [canRead, dict.auth.errorGeneric, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!canRead) {
    return (
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--ink-muted)" }}>
          <ShieldAlert size={16} />
          <span>{dict.integrations.noPermission}</span>
        </div>
      </div>
    );
  }

  const sandboxInteg = integrations.find((i) => i.environment === "sandbox") || null;
  const prodInteg = integrations.find((i) => i.environment === "production") || null;

  const openCreateModal = (env: IntegrationEnvironment) => {
    setEditing(null);
    setEnvironment(env);
    setBaseUrl("");
    setApiKey("");
    setCallbackSecret("");
    setFormOpen(true);
  };

  const openEditModal = (integ: IntegrationItem) => {
    setEditing(integ);
    setEnvironment(integ.environment);
    setBaseUrl(integ.baseUrl);
    setApiKey("");
    setCallbackSecret("");
    setFormOpen(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/integrations/${editing.id}`, {
          method: "PATCH",
          body: {
            baseUrl: baseUrl.trim(),
            ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
            ...(callbackSecret.trim() ? { callbackSecret: callbackSecret.trim() } : {}),
          },
        });
        setFormOpen(false);
        onToast(dict.integrations.toastSaved);
      } else {
        const res = await apiFetch<{
          integration: IntegrationItem;
          callbackSecret: string | null;
        }>("/api/integrations", {
          method: "POST",
          body: {
            provider: "nuncia",
            environment,
            baseUrl: baseUrl.trim(),
            apiKey: apiKey.trim(),
            ...(callbackSecret.trim() ? { callbackSecret: callbackSecret.trim() } : {}),
          },
        });
        setFormOpen(false);
        if (res.callbackSecret) {
          setGeneratedSecret(res.callbackSecret);
        }
        onToast(dict.integrations.toastSaved);
      }
      await load();
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (integ: IntegrationItem) => {
    setTestingId(integ.id);
    try {
      const res = await apiFetch<{
        ok: boolean;
        discoveredName: string | null;
        error: string | null;
      }>(`/api/integrations/${integ.id}/test`, { method: "POST" });
      await load();
      if (res.ok) {
        onToast(dict.integrations.toastTestOk);
      } else {
        onToast(`${dict.integrations.toastTestFailed}${res.error ? ` (${res.error})` : ""}`, true);
      }
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    } finally {
      setTestingId(null);
    }
  };

  const handlePause = async (integ: IntegrationItem) => {
    try {
      await apiFetch(`/api/integrations/${integ.id}/pause`, { method: "POST" });
      await load();
      onToast(dict.integrations.toastPaused);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  const handleResume = async (integ: IntegrationItem) => {
    try {
      await apiFetch(`/api/integrations/${integ.id}/resume`, { method: "POST" });
      await load();
      onToast(dict.integrations.toastResumed);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  const handleResend = async (pub: IntegrationPublicationItem) => {
    setResendingId(pub.id);
    try {
      const res = await apiFetch<{
        publication: IntegrationPublicationItem;
        alreadyPublished: boolean;
      }>(`/api/integrations/publications/${pub.id}/resend`, { method: "POST" });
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
      setResendingId(null);
    }
  };

  const copyText = (text: string) => {
    void navigator.clipboard?.writeText(text);
    onToast(dict.common.copied);
  };

  const openCreateModuleKeyModal = () => {
    setModuleKeyName("");
    setModuleKeyEnv("sandbox");
    setModuleKeyFormOpen(true);
  };

  const handleCreateModuleKey = async () => {
    setSavingModuleKey(true);
    try {
      const res = await apiFetch<{ key: ModuleApiKeyItem; apiKey: string }>("/api/module-keys", {
        method: "POST",
        body: {
          name: moduleKeyName.trim(),
          environment: moduleKeyEnv,
        },
      });
      setModuleKeyFormOpen(false);
      setGeneratedModuleKey(res.apiKey);
      onToast(dict.integrations.moduleKeyToastCreated);
      await load();
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    } finally {
      setSavingModuleKey(false);
    }
  };

  const handleRevokeModuleKey = async (keyItem: ModuleApiKeyItem) => {
    try {
      await apiFetch(`/api/module-keys/${keyItem.id}/revoke`, { method: "POST" });
      onToast(dict.integrations.moduleKeyToastRevoked);
      await load();
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  const renderPubStatus = (status: IntegrationPublicationItem["status"]) => {
    if (status === "published") {
      return (
        <span className="badge badge-ok">
          <CheckCircle2 size={11} />
          <span>{dict.integrations.statusPublished}</span>
        </span>
      );
    }
    if (status === "failed") {
      return (
        <span className="badge badge-danger">
          <XCircle size={11} />
          <span>{dict.integrations.statusFailed}</span>
        </span>
      );
    }
    if (status === "paused") {
      return (
        <span className="badge badge-warn">
          <PauseCircle size={11} />
          <span>{dict.integrations.statusPausedPub}</span>
        </span>
      );
    }
    return (
      <span className="badge">
        <Clock size={11} />
        <span>{dict.integrations.statusQueued}</span>
      </span>
    );
  };

  const renderCard = (env: IntegrationEnvironment, integ: IntegrationItem | null) => {
    const envLabel =
      env === "sandbox" ? dict.integrations.envSandbox : dict.integrations.envProduction;

    return (
      <div
        key={env}
        className="card"
        style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}
        data-testid={`integration-card-${env}`}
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
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <PlugZap size={17} style={{ color: "var(--primary)", flexShrink: 0 }} />
            <strong style={{ fontSize: 15 }}>Nuncia · {envLabel}</strong>
          </div>
          {!integ ? (
            <span className="badge">
              <Clock size={11} />
              <span>{dict.integrations.statusNotConfigured}</span>
            </span>
          ) : integ.status === "active" ? (
            <span className="badge badge-ok" data-testid={`integration-status-${env}`}>
              <CheckCircle2 size={11} />
              <span>{dict.integrations.statusActive}</span>
            </span>
          ) : (
            <span className="badge badge-warn" data-testid={`integration-status-${env}`}>
              <PauseCircle size={11} />
              <span>{dict.integrations.statusPaused}</span>
            </span>
          )}
        </div>

        {!integ ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 13, color: "var(--ink-muted)" }}>
              {dict.integrations.emptyIntegrationsBody}
            </div>
            {isAdmin && (
              <div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!encryptionConfigured}
                  onClick={() => openCreateModal(env)}
                  data-testid={`integration-connect-${env}`}
                >
                  <PlugZap size={14} />
                  <span>{dict.integrations.connectCta}</span>
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <span style={{ color: "var(--ink-muted)" }}>{dict.integrations.baseUrlLabel}</span>
                <span className="mono" style={{ wordBreak: "break-all" }}>
                  {integ.baseUrl}
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <span style={{ color: "var(--ink-muted)" }}>{dict.integrations.apiKeyLabel}</span>
                <span className="mono" data-testid={`integration-key-mask-${env}`}>
                  {dict.integrations.apiKeyConfiguredMask} ••••{integ.apiKeyLast4}
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <span style={{ color: "var(--ink-muted)" }}>{dict.integrations.scopeLabel}</span>
                <span className="mono">{integ.scope}</span>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "6px 8px",
                  borderRadius: 6,
                  background: "var(--surface-subtle)",
                  border: "1px solid var(--border)",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                    {dict.integrations.callbackUrlLabel}
                  </div>
                  <Tooltip label={integ.callbackUrl} side="top">
                    <div
                      className="mono"
                      style={{
                        fontSize: 12,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {integ.callbackUrl}
                    </div>
                  </Tooltip>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={dict.common.copy}
                  onClick={() => copyText(integ.callbackUrl)}
                >
                  <Copy size={13} />
                </Button>
              </div>
            </div>

            <div
              style={{
                padding: "8px 10px",
                borderRadius: 6,
                background:
                  integ.lastTestStatus === "ok"
                    ? "var(--ok-soft)"
                    : integ.lastTestStatus === "failed"
                      ? "var(--danger-soft)"
                      : "var(--surface-subtle)",
                fontSize: 12,
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
              data-testid={`integration-test-result-${env}`}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                {integ.lastTestStatus === "ok" && (
                  <>
                    <CheckCircle2 size={13} style={{ color: "var(--ok)" }} />
                    <span style={{ color: "var(--ok)" }}>{dict.integrations.lastTestOk}</span>
                  </>
                )}
                {integ.lastTestStatus === "failed" && (
                  <>
                    <XCircle size={13} style={{ color: "var(--danger)" }} />
                    <span style={{ color: "var(--danger)" }}>
                      {dict.integrations.lastTestFailed}
                    </span>
                  </>
                )}
                {!integ.lastTestStatus && (
                  <span style={{ color: "var(--ink-muted)" }}>
                    {dict.integrations.lastTestNever}
                  </span>
                )}
                {integ.lastTestAt && (
                  <span className="num" style={{ color: "var(--ink-muted)", fontWeight: 400 }}>
                    · {formatDateTime(integ.lastTestAt, locale)}
                  </span>
                )}
              </div>
              {integ.lastTestError && (
                <div style={{ color: "var(--danger)", wordBreak: "break-word" }}>
                  {integ.lastTestError}
                </div>
              )}
              <div style={{ color: "var(--ink-muted)" }}>{dict.integrations.testDisclaimer}</div>
            </div>

            {isAdmin && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 2 }}>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={testingId === integ.id}
                  onClick={() => void handleTest(integ)}
                  data-testid={`integration-test-btn-${env}`}
                >
                  <RefreshCw size={13} />
                  <span>{dict.integrations.testConnection}</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => openEditModal(integ)}
                  data-testid={`integration-edit-btn-${env}`}
                >
                  <Wrench size={13} />
                  <span>{dict.integrations.editCta}</span>
                </Button>
                {integ.status === "active" ? (
                  <InlineConfirmButton
                    label={dict.integrations.pause}
                    confirmLabel={dict.integrations.pauseConfirm}
                    onConfirm={() => handlePause(integ)}
                    icon={<PauseCircle size={13} />}
                  />
                ) : (
                  <InlineConfirmButton
                    label={dict.integrations.resume}
                    confirmLabel={dict.integrations.resumeConfirm}
                    onConfirm={() => handleResume(integ)}
                    icon={<PlayCircle size={13} />}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h1 style={{ fontSize: 20 }}>{dict.integrations.title}</h1>
          <div style={{ fontSize: 13, color: "var(--ink-muted)", marginTop: 2 }}>
            {dict.integrations.subtitle}
          </div>
        </div>
        {isAdmin && (!sandboxInteg || !prodInteg) && (
          <Button
            variant="primary"
            size="sm"
            disabled={!encryptionConfigured}
            onClick={() => openCreateModal(sandboxInteg ? "production" : "sandbox")}
            data-testid="integrations-primary-cta"
          >
            <PlugZap size={14} />
            <span>{dict.integrations.connectCta}</span>
          </Button>
        )}
      </div>

      {!isAdmin && (
        <div
          className="card"
          style={{
            padding: "10px 12px",
            background: "var(--accent-soft)",
            color: "var(--accent)",
            fontSize: 13,
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <ShieldAlert size={15} />
          <span>{dict.integrations.supervisorReadOnly}</span>
        </div>
      )}

      {!encryptionConfigured && (
        <div
          className="card"
          style={{
            padding: "10px 12px",
            background: "var(--danger-soft)",
            color: "var(--danger)",
            fontSize: 13,
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
          data-testid="integrations-encryption-warning"
        >
          <AlertTriangle size={15} />
          <span>{dict.integrations.encryptionWarning}</span>
        </div>
      )}

      {!publicBaseUrlConfigured && (
        <div
          className="card"
          style={{
            padding: "10px 12px",
            background: "var(--warn-soft)",
            color: "var(--warn)",
            fontSize: 13,
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <AlertTriangle size={15} />
          <span>{dict.integrations.publicBaseUrlNote}</span>
        </div>
      )}

      {loading ? (
        <div style={{ color: "var(--ink-muted)" }}>{dict.common.loading}</div>
      ) : (
        <>
          <div className="integrations-grid">
            {renderCard("sandbox", sandboxInteg)}
            {renderCard("production", prodInteg)}
          </div>

          <div
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
            data-testid="module-keys-section"
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <div>
                <h2 style={{ fontSize: 16, display: "flex", alignItems: "center", gap: 7 }}>
                  <KeyRound size={15} style={{ color: "var(--primary)", flexShrink: 0 }} />
                  <span>{dict.integrations.moduleKeysTitle}</span>
                </h2>
                <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 2 }}>
                  {dict.integrations.moduleKeysSubtitle}
                </div>
              </div>
              {isAdmin && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={openCreateModuleKeyModal}
                  data-testid="module-key-create-btn"
                >
                  <KeyRound size={13} />
                  <span>{dict.integrations.moduleKeysCreateCta}</span>
                </Button>
              )}
            </div>

            {moduleKeys.length === 0 ? (
              <div
                className="card"
                style={{ padding: 18, fontSize: 13, color: "var(--ink-muted)" }}
                data-testid="module-keys-empty"
              >
                {dict.integrations.moduleKeysEmpty}
              </div>
            ) : (
              <div className="table-wrap" data-testid="module-keys-table">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{dict.integrations.moduleKeyColName}</th>
                      <th>{dict.integrations.colEnvironment}</th>
                      <th>{dict.integrations.moduleKeyColKey}</th>
                      <th>{dict.integrations.moduleKeyColScope}</th>
                      <th>{dict.integrations.colStatus}</th>
                      <th>{dict.integrations.moduleKeyColLastUsed}</th>
                      {isAdmin && <th>{dict.common.actions}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {moduleKeys.map((k) => (
                      <tr key={k.id} data-testid={`module-key-row-${k.id}`}>
                        <td>{k.name}</td>
                        <td>
                          {k.environment === "sandbox"
                            ? dict.integrations.envSandbox
                            : dict.integrations.envProduction}
                        </td>
                        <td className="mono">ostmod_••••{k.keyLast4}</td>
                        <td className="mono">{k.scope}</td>
                        <td>
                          {k.revokedAt ? (
                            <span className="badge badge-danger">
                              <Ban size={11} />
                              <span>{dict.integrations.moduleKeyStatusRevoked}</span>
                            </span>
                          ) : (
                            <span className="badge badge-ok">
                              <CheckCircle2 size={11} />
                              <span>{dict.integrations.moduleKeyStatusActive}</span>
                            </span>
                          )}
                        </td>
                        <td className="num" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                          {k.lastUsedAt
                            ? formatDateTime(k.lastUsedAt, locale)
                            : dict.integrations.moduleKeyNeverUsed}
                        </td>
                        {isAdmin && (
                          <td>
                            {!k.revokedAt && (
                              <InlineConfirmButton
                                label={dict.integrations.moduleKeyRevoke}
                                confirmLabel={dict.integrations.moduleKeyRevokeConfirm}
                                onConfirm={() => handleRevokeModuleKey(k)}
                                icon={<Ban size={12} />}
                              />
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <h2 style={{ fontSize: 16 }}>{dict.integrations.logTitle}</h2>
              <Tabs
                value={logTab}
                onChange={setLogTab}
                tabs={[
                  { id: "publications", label: dict.integrations.publicationsTab },
                  { id: "callbacks", label: dict.integrations.callbacksTab },
                ]}
              />
            </div>

            {logTab === "publications" ? (
              publications.length === 0 ? (
                <div
                  className="card"
                  style={{ padding: 18, fontSize: 13, color: "var(--ink-muted)" }}
                  data-testid="integrations-publications-log"
                >
                  {dict.integrations.emptyPublications}
                </div>
              ) : (
                <div className="table-wrap" data-testid="integrations-publications-log">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{dict.integrations.colEvent}</th>
                        <th>{dict.integrations.colDeal}</th>
                        <th>{dict.integrations.colEnvironment}</th>
                        <th>{dict.integrations.colStatus}</th>
                        <th>{dict.integrations.colAttempts}</th>
                        <th>{dict.integrations.colDetail}</th>
                        <th>{dict.integrations.colTime}</th>
                        {isAdmin && <th>{dict.common.actions}</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {publications.map((pub) => (
                        <tr key={pub.id}>
                          <td className="mono">{pub.eventType}</td>
                          <td>{pub.dealTitle || pub.dealId}</td>
                          <td>
                            {pub.environment === "sandbox"
                              ? dict.integrations.envSandbox
                              : dict.integrations.envProduction}
                          </td>
                          <td>{renderPubStatus(pub.status)}</td>
                          <td className="num">{pub.attempts}</td>
                          <td style={{ maxWidth: 260, wordBreak: "break-word", fontSize: 12 }}>
                            {pub.lastError ? (
                              <span style={{ color: "var(--danger)" }}>{pub.lastError}</span>
                            ) : pub.remoteRef ? (
                              <span className="mono" style={{ color: "var(--ink-muted)" }}>
                                {pub.remoteRef}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="num">{formatDateTime(pub.createdAt, locale)}</td>
                          {isAdmin && (
                            <td>
                              {(pub.status === "failed" || pub.status === "paused") && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  disabled={resendingId === pub.id}
                                  onClick={() => void handleResend(pub)}
                                  data-testid={`pub-resend-${pub.id}`}
                                >
                                  <RefreshCw size={12} />
                                  <span>{dict.integrations.resend}</span>
                                </Button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : callbacks.length === 0 ? (
              <div
                className="card"
                style={{ padding: 18, fontSize: 13, color: "var(--ink-muted)" }}
                data-testid="integrations-callbacks-log"
              >
                {dict.integrations.emptyCallbacks}
              </div>
            ) : (
              <div className="table-wrap" data-testid="integrations-callbacks-log">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{dict.integrations.colEvent}</th>
                      <th>{dict.integrations.colDeal}</th>
                      <th>{dict.integrations.colDetail}</th>
                      <th>{dict.integrations.colTime}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {callbacks.map((cb) => (
                      <tr key={cb.id}>
                        <td className="mono">{cb.eventType}</td>
                        <td>{cb.dealTitle || cb.dealId || dict.integrations.orphanDeal}</td>
                        <td style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                          {cb.summary || cb.webhookId}
                        </td>
                        <td className="num">{formatDateTime(cb.receivedAt, locale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Configure / Edit Modal */}
      <Modal
        open={formOpen}
        title={
          editing
            ? `${dict.integrations.editCta} · Nuncia (${editing.environment})`
            : dict.integrations.connectCta
        }
        onClose={() => setFormOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              {dict.common.cancel}
            </Button>
            <Button
              variant="primary"
              disabled={saving || !baseUrl.trim() || (!editing && !apiKey.trim())}
              onClick={() => void handleSave()}
              data-testid="integration-save-btn"
            >
              {dict.common.save}
            </Button>
          </>
        }
      >
        <Field label={dict.integrations.environmentLabel}>
          <CustomSelect
            value={environment}
            disabled={Boolean(editing)}
            onChange={(val) => setEnvironment(val as IntegrationEnvironment)}
            options={[
              { value: "sandbox", label: dict.integrations.envSandbox },
              { value: "production", label: dict.integrations.envProduction },
            ]}
            testId="integration-env-select"
          />
        </Field>
        <Field label={dict.integrations.baseUrlLabel}>
          <input
            className="input"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder={
              environment === "production"
                ? dict.integrations.baseUrlPlaceholderProd
                : dict.integrations.baseUrlPlaceholderSandbox
            }
            data-testid="integration-baseurl-input"
          />
        </Field>
        <Field label={dict.integrations.apiKeyLabel}>
          <input
            className="input"
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={editing ? `••••${editing.apiKeyLast4}` : "nun_..."}
            data-testid="integration-apikey-input"
          />
          <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
            {dict.integrations.apiKeyWriteOnlyHint}
          </span>
        </Field>
        <Field label={dict.integrations.callbackSecretLabel}>
          <input
            className="input"
            type="password"
            autoComplete="off"
            value={callbackSecret}
            onChange={(e) => setCallbackSecret(e.target.value)}
            placeholder="whsec_..."
            data-testid="integration-secret-input"
          />
          <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
            {dict.integrations.callbackSecretHint}
          </span>
        </Field>
      </Modal>

      {/* One-time Callback Secret Modal */}
      <Modal
        open={Boolean(generatedSecret)}
        title={dict.integrations.callbackSecretModalTitle}
        onClose={() => setGeneratedSecret(null)}
        footer={
          <Button
            variant="primary"
            onClick={() => setGeneratedSecret(null)}
            data-testid="integration-secret-close-btn"
          >
            {dict.common.close}
          </Button>
        }
      >
        <div
          style={{
            padding: 10,
            borderRadius: 6,
            background: "var(--warn-soft)",
            color: "var(--warn)",
            fontSize: 13,
          }}
        >
          {dict.integrations.callbackSecretModalWarning}
        </div>
        {generatedSecret && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              padding: 10,
              borderRadius: 6,
              background: "var(--surface-subtle)",
              border: "1px solid var(--border)",
            }}
          >
            <code
              className="mono"
              style={{ wordBreak: "break-all" }}
              data-testid="integration-generated-secret"
            >
              {generatedSecret}
            </code>
            <Button variant="secondary" size="sm" onClick={() => copyText(generatedSecret)}>
              <Copy size={13} />
              <span>{dict.common.copy}</span>
            </Button>
          </div>
        )}
      </Modal>
      {/* Create Module API Key Modal */}
      <Modal
        open={moduleKeyFormOpen}
        title={dict.integrations.moduleKeyModalTitle}
        onClose={() => setModuleKeyFormOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModuleKeyFormOpen(false)}>
              {dict.common.cancel}
            </Button>
            <Button
              variant="primary"
              disabled={savingModuleKey || !moduleKeyName.trim()}
              onClick={() => void handleCreateModuleKey()}
              data-testid="module-key-save-btn"
            >
              {dict.common.save}
            </Button>
          </>
        }
      >
        <Field label={dict.integrations.moduleKeyNameLabel}>
          <input
            className="input"
            value={moduleKeyName}
            onChange={(e) => setModuleKeyName(e.target.value)}
            placeholder={dict.integrations.moduleKeyNamePlaceholder}
            maxLength={80}
            data-testid="module-key-name-input"
          />
        </Field>
        <Field label={dict.integrations.environmentLabel}>
          <CustomSelect
            value={moduleKeyEnv}
            onChange={(val) => setModuleKeyEnv(val as IntegrationEnvironment)}
            options={[
              { value: "sandbox", label: dict.integrations.envSandbox },
              { value: "production", label: dict.integrations.envProduction },
            ]}
            testId="module-key-env-select"
          />
        </Field>
        <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
          {dict.integrations.scopeLabel}: <code className="mono">module:read</code>
        </div>
      </Modal>

      {/* One-time Module API Key Modal */}
      <Modal
        open={Boolean(generatedModuleKey)}
        title={dict.integrations.moduleKeyOnceModalTitle}
        onClose={() => setGeneratedModuleKey(null)}
        footer={
          <Button
            variant="primary"
            onClick={() => setGeneratedModuleKey(null)}
            data-testid="module-key-once-close-btn"
          >
            {dict.common.close}
          </Button>
        }
      >
        <div
          style={{
            padding: 10,
            borderRadius: 6,
            background: "var(--warn-soft)",
            color: "var(--warn)",
            fontSize: 13,
          }}
        >
          {dict.integrations.moduleKeyOnceModalWarning}
        </div>
        {generatedModuleKey && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              padding: 10,
              borderRadius: 6,
              background: "var(--surface-subtle)",
              border: "1px solid var(--border)",
            }}
          >
            <code
              className="mono"
              style={{ wordBreak: "break-all" }}
              data-testid="module-key-generated-value"
            >
              {generatedModuleKey}
            </code>
            <Button variant="secondary" size="sm" onClick={() => copyText(generatedModuleKey)}>
              <Copy size={13} />
              <span>{dict.common.copy}</span>
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
