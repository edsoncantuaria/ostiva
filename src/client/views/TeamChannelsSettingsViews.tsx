import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";
import type {
  CannedResponse,
  Channel,
  ChannelType,
  Company,
  Department,
  PlanUsage,
  User,
  UserRole,
} from "@shared/types";
import { apiFetch, ApiError } from "../api";
import type { Dictionary } from "../i18n";
import {
  Avatar,
  Button,
  CustomCheckbox,
  CustomRadioGroup,
  CustomSelect,
  CustomSwitch,
  Field,
  FileUploadButton,
  InlineConfirmButton,
  Modal,
  Tabs,
} from "../components/ui";
import { ChannelBadge } from "./InboxView";

export function TeamView({
  dict,
  currentUser,
  users,
  departments,
  onRefresh,
  onToast,
}: {
  dict: Dictionary;
  currentUser: User;
  users: User[];
  departments: Department[];
  onRefresh: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [tab, setTab] = useState("departments");
  const [canned, setCanned] = useState<CannedResponse[]>([]);
  const isAdmin = currentUser.role === "admin";

  // New user modal
  const [userModal, setUserModal] = useState(false);
  const [uName, setUName] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uPass, setUPass] = useState("");
  const [uRole, setURole] = useState<UserRole>("agent");
  const [uAvatar, setUAvatar] = useState<string | null>(null);

  // Department modal
  const [deptModal, setDeptModal] = useState(false);
  const [dName, setDName] = useState("");
  const [dStrategy, setDStrategy] = useState<"round_robin" | "least_load">("round_robin");
  const [dCap, setDCap] = useState("10");
  const [dSla, setDSla] = useState("15");
  const [dHours, setDHours] = useState("08:00-18:00");
  const [dMembers, setDMembers] = useState<string[]>([]);

  // Canned response modal
  const [canModal, setCanModal] = useState(false);
  const [cShortcut, setCShortcut] = useState("");
  const [cTitle, setCTitle] = useState("");
  const [cBody, setCBody] = useState("");

  const loadCanned = useCallback(async () => {
    const res = await apiFetch<{ cannedResponses: CannedResponse[] }>("/api/canned-responses");
    setCanned(res.cannedResponses);
  }, []);

  useEffect(() => {
    void loadCanned();
  }, [loadCanned]);

  const handleCreateUser = async () => {
    try {
      await apiFetch("/api/users", {
        method: "POST",
        body: { name: uName, email: uEmail, password: uPass, role: uRole, avatarUrl: uAvatar },
      });
      setUserModal(false);
      setUName("");
      setUEmail("");
      setUPass("");
      setUAvatar(null);
      onRefresh();
      onToast(dict.team.newUser);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  const handleCreateDept = async () => {
    try {
      await apiFetch("/api/departments", {
        method: "POST",
        body: {
          name: dName,
          routingStrategy: dStrategy,
          maxCapacityPerAgent: Number(dCap || 10),
          slaFirstResponseMinutes: Number(dSla || 15),
          businessHours: dHours,
          memberIds: dMembers,
        },
      });
      setDeptModal(false);
      setDName("");
      setDMembers([]);
      onRefresh();
      onToast(dict.team.newDepartment);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  const handleCreateCanned = async () => {
    try {
      await apiFetch("/api/canned-responses", {
        method: "POST",
        body: { shortcut: cShortcut, title: cTitle, body: cBody },
      });
      setCanModal(false);
      setCShortcut("");
      setCTitle("");
      setCBody("");
      await loadCanned();
      onToast(dict.team.newCanned);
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
        <h1 style={{ fontSize: 20 }}>{dict.team.title}</h1>
        {tab === "departments" && isAdmin && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setDMembers([currentUser.id]);
              setDeptModal(true);
            }}
            data-testid="team-new-dept-btn"
          >
            <Plus size={14} />
            <span>{dict.team.newDepartment}</span>
          </Button>
        )}
        {tab === "users" && isAdmin && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => setUserModal(true)}
            data-testid="team-new-user-btn"
          >
            <Plus size={14} />
            <span>{dict.team.newUser}</span>
          </Button>
        )}
        {tab === "canned" && (
          <Button variant="primary" size="sm" onClick={() => setCanModal(true)}>
            <Plus size={14} />
            <span>{dict.team.newCanned}</span>
          </Button>
        )}
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "departments", label: dict.team.departmentsTab },
          { id: "users", label: dict.team.usersTab },
          { id: "canned", label: dict.team.cannedTab },
        ]}
      />

      {tab === "departments" && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{dict.inbox.department}</th>
                <th>Distribuicao</th>
                <th>{dict.team.slaMinutes}</th>
                <th>{dict.team.members}</th>
              </tr>
            </thead>
            <tbody>
              {departments.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ color: "var(--ink-muted)" }}>
                    {dict.common.empty}
                  </td>
                </tr>
              ) : (
                departments.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.name}</strong>
                    </td>
                    <td>
                      {d.routingStrategy === "least_load"
                        ? dict.team.strategyLeastLoad
                        : dict.team.strategyRoundRobin}
                    </td>
                    <td className="mono">{d.slaFirstResponseMinutes} min</td>
                    <td className="mono">{d.memberIds.length}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "users" && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{dict.auth.fullName}</th>
                <th>{dict.auth.email}</th>
                <th>Papel</th>
                <th>{dict.common.status}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Avatar name={u.name} url={u.avatarUrl} size={28} />
                      <strong>{u.name}</strong>
                    </div>
                  </td>
                  <td className="mono">{u.email}</td>
                  <td>
                    {u.role === "admin"
                      ? dict.team.roleAdmin
                      : u.role === "supervisor"
                        ? dict.team.roleSupervisor
                        : dict.team.roleAgent}
                  </td>
                  <td>
                    {u.active ? (
                      <span className="badge badge-ok">
                        <CheckCircle2 size={12} />
                        <span>{dict.common.active}</span>
                      </span>
                    ) : (
                      <span className="badge badge-danger">
                        <XCircle size={12} />
                        <span>{dict.common.inactive}</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "canned" && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{dict.team.shortcut}</th>
                <th>Titulo</th>
                <th>{dict.team.responseBody}</th>
                <th>{dict.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {canned.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ color: "var(--ink-muted)" }}>
                    {dict.common.empty}
                  </td>
                </tr>
              ) : (
                canned.map((c) => (
                  <tr key={c.id}>
                    <td className="mono">/{c.shortcut}</td>
                    <td>{c.title}</td>
                    <td>{c.body}</td>
                    <td>
                      <InlineConfirmButton
                        label={dict.common.delete}
                        confirmLabel={dict.common.confirm}
                        variant="ghost"
                        icon={<Trash2 size={13} />}
                        onConfirm={async () => {
                          await apiFetch(`/api/canned-responses/${c.id}`, { method: "DELETE" });
                          await loadCanned();
                        }}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={userModal}
        title={dict.team.newUser}
        onClose={() => setUserModal(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setUserModal(false)}>
              {dict.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleCreateUser}>
              {dict.common.create}
            </Button>
          </>
        }
      >
        <FileUploadButton
          label={dict.common.uploadPhoto}
          currentUrl={uAvatar}
          onUploaded={setUAvatar}
        />
        <Field label={dict.auth.fullName}>
          <input className="input" value={uName} onChange={(e) => setUName(e.target.value)} />
        </Field>
        <Field label={dict.auth.email}>
          <input className="input" value={uEmail} onChange={(e) => setUEmail(e.target.value)} />
        </Field>
        <Field label={dict.auth.password}>
          <input
            type="password"
            className="input"
            value={uPass}
            onChange={(e) => setUPass(e.target.value)}
          />
        </Field>
        <Field label="Papel">
          <CustomSelect
            value={uRole}
            onChange={(v) => setURole(v as UserRole)}
            options={[
              { value: "agent", label: dict.team.roleAgent },
              { value: "supervisor", label: dict.team.roleSupervisor },
              { value: "admin", label: dict.team.roleAdmin },
            ]}
          />
        </Field>
      </Modal>

      <Modal
        open={deptModal}
        title={dict.team.newDepartment}
        onClose={() => setDeptModal(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeptModal(false)}>
              {dict.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleCreateDept} data-testid="dept-save-btn">
              {dict.common.create}
            </Button>
          </>
        }
      >
        <Field label={dict.inbox.department}>
          <input
            className="input"
            value={dName}
            onChange={(e) => setDName(e.target.value)}
            data-testid="dept-name-input"
          />
        </Field>
        <Field label="Estrategia de distribuicao">
          <CustomRadioGroup
            value={dStrategy}
            onChange={(v) => setDStrategy(v as "round_robin" | "least_load")}
            options={[
              { value: "round_robin", label: dict.team.strategyRoundRobin },
              { value: "least_load", label: dict.team.strategyLeastLoad },
            ]}
          />
        </Field>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <Field label={dict.team.maxCapacity}>
            <input className="input" value={dCap} onChange={(e) => setDCap(e.target.value)} />
          </Field>
          <Field label={dict.team.slaMinutes}>
            <input className="input" value={dSla} onChange={(e) => setDSla(e.target.value)} />
          </Field>
        </div>
        <Field label={dict.team.businessHours}>
          <input className="input" value={dHours} onChange={(e) => setDHours(e.target.value)} />
        </Field>
        <Field label={dict.team.members}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {users.map((u) => (
              <CustomCheckbox
                key={u.id}
                checked={dMembers.includes(u.id)}
                label={`${u.name} (${u.role})`}
                onChange={(checked) =>
                  setDMembers((prev) =>
                    checked ? [...prev, u.id] : prev.filter((id) => id !== u.id),
                  )
                }
              />
            ))}
          </div>
        </Field>
      </Modal>

      <Modal
        open={canModal}
        title={dict.team.newCanned}
        onClose={() => setCanModal(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCanModal(false)}>
              {dict.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleCreateCanned}>
              {dict.common.create}
            </Button>
          </>
        }
      >
        <Field label={dict.team.shortcut}>
          <input
            className="input"
            value={cShortcut}
            onChange={(e) => setCShortcut(e.target.value)}
          />
        </Field>
        <Field label="Titulo">
          <input className="input" value={cTitle} onChange={(e) => setCTitle(e.target.value)} />
        </Field>
        <Field label={dict.team.responseBody}>
          <textarea className="textarea" value={cBody} onChange={(e) => setCBody(e.target.value)} />
        </Field>
      </Modal>
    </div>
  );
}

export function ChannelsView({
  dict,
  company,
  currentUser,
  departments,
  metaConfigured,
  onToast,
  onRefreshOnboarding,
}: {
  dict: Dictionary;
  company: Company;
  currentUser: User;
  departments: Department[];
  metaConfigured: boolean;
  onToast: (msg: string, isError?: boolean) => void;
  onRefreshOnboarding: () => void;
}) {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [type, setType] = useState<ChannelType>("webchat");
  const [name, setName] = useState("");
  const [externalId, setExternalId] = useState(company.slug);
  const [deptId, setDeptId] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  const isAdmin = currentUser.role === "admin";

  const load = useCallback(async () => {
    const res = await apiFetch<{ channels: Channel[] }>("/api/channels");
    setChannels(res.channels);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async () => {
    try {
      await apiFetch("/api/channels", {
        method: "POST",
        body: {
          type,
          name: name.trim(),
          externalId: externalId.trim() || company.slug,
          defaultDepartmentId: deptId || null,
          verifyToken: verifyToken.trim() || null,
        },
      });
      setModalOpen(false);
      setName("");
      await load();
      onRefreshOnboarding();
      onToast(dict.channels.newChannel);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  const origin = window.location.origin;
  const webchatUrl = `${origin}/chat/${company.slug}`;
  const embedSnippet = `<iframe src="${webchatUrl}" style="width:380px;height:560px;border:1px solid #d8dee3;border-radius:8px" title="Ostiva Chat"></iframe>`;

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
        <h1 style={{ fontSize: 20 }}>{dict.channels.title}</h1>
        {isAdmin && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setType("webchat");
              setExternalId(company.slug);
              setDeptId(departments[0]?.id || "");
              setModalOpen(true);
            }}
            data-testid="channels-new-btn"
          >
            <Plus size={14} />
            <span>{dict.channels.newChannel}</span>
          </Button>
        )}
      </div>

      {!metaConfigured && (
        <div
          className="card"
          style={{
            background: "var(--warn-soft)",
            borderColor: "#e7cf9d",
            display: "flex",
            alignItems: "center",
            gap: 10,
            color: "var(--warn)",
          }}
        >
          <AlertTriangle size={18} style={{ flexShrink: 0 }} />
          <span style={{ fontSize: 13 }}>{dict.channels.metaWarning}</span>
        </div>
      )}

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>{dict.channels.type}</th>
              <th>Nome</th>
              <th>{dict.channels.externalId}</th>
              <th>{dict.channels.defaultDepartment}</th>
              <th>{dict.common.status}</th>
            </tr>
          </thead>
          <tbody>
            {channels.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ color: "var(--ink-muted)" }}>
                  {dict.channels.emptyChannels}
                </td>
              </tr>
            ) : (
              channels.map((ch) => (
                <tr key={ch.id}>
                  <td>
                    <ChannelBadge type={ch.type} />
                  </td>
                  <td>
                    <strong>{ch.name}</strong>
                  </td>
                  <td className="mono">{ch.externalId}</td>
                  <td>{departments.find((d) => d.id === ch.defaultDepartmentId)?.name || "—"}</td>
                  <td>
                    <span className={`badge ${ch.active ? "badge-ok" : "badge-neutral"}`}>
                      <CheckCircle2 size={12} />
                      <span>{ch.active ? dict.common.active : dict.common.inactive}</span>
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 14,
        }}
      >
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <strong style={{ fontSize: 14 }}>{dict.channels.webhookEndpoint}</strong>
          <div
            className="mono"
            style={{ background: "var(--surface-subtle)", padding: 10, borderRadius: 6 }}
          >
            {origin}/webhooks/meta
          </div>
        </div>
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: 14 }}>{dict.channels.webchatLink}</strong>
            <Button variant="ghost" size="sm" onClick={() => window.open(webchatUrl, "_blank")}>
              <ExternalLink size={14} />
              <span>Abrir</span>
            </Button>
          </div>
          <div
            className="mono"
            style={{
              background: "var(--surface-subtle)",
              padding: 10,
              borderRadius: 6,
              wordBreak: "break-all",
            }}
          >
            {webchatUrl}
          </div>
          <strong style={{ fontSize: 13 }}>{dict.channels.embedSnippet}</strong>
          <div style={{ display: "flex", gap: 8 }}>
            <input className="input mono" readOnly value={embedSnippet} />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(embedSnippet);
                onToast(dict.common.copied);
              }}
            >
              <Copy size={14} />
            </Button>
          </div>
        </div>
      </div>

      <Modal
        open={modalOpen}
        title={dict.channels.newChannel}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              {dict.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleCreate} data-testid="channel-save-btn">
              {dict.common.create}
            </Button>
          </>
        }
      >
        <Field label={dict.channels.type}>
          <CustomSelect
            value={type}
            onChange={(v) => {
              const next = v as ChannelType;
              setType(next);
              if (next === "webchat") setExternalId(company.slug);
            }}
            options={[
              { value: "webchat", label: "Chat web" },
              { value: "whatsapp", label: "WhatsApp (Meta)" },
              { value: "instagram", label: "Instagram (Meta)" },
              { value: "messenger", label: "Messenger (Meta)" },
            ]}
            testId="channel-type-select"
          />
        </Field>
        <Field label="Nome do canal">
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            data-testid="channel-name-input"
          />
        </Field>
        <Field label={dict.channels.externalId}>
          <input
            className="input mono"
            value={externalId}
            onChange={(e) => setExternalId(e.target.value)}
          />
        </Field>
        <Field label={dict.channels.defaultDepartment}>
          <CustomSelect
            value={deptId}
            onChange={setDeptId}
            options={[
              { value: "", label: "—" },
              ...departments.map((d) => ({ value: d.id, label: d.name })),
            ]}
          />
        </Field>
        {type !== "webchat" && (
          <Field label={dict.channels.verifyToken}>
            <input
              className="input mono"
              value={verifyToken}
              onChange={(e) => setVerifyToken(e.target.value)}
            />
          </Field>
        )}
      </Modal>
    </div>
  );
}

export function SettingsView({
  dict,
  company,
  currentUser,
  aiConfigured,
  onCompanyUpdated,
  onToast,
}: {
  dict: Dictionary;
  company: Company;
  currentUser: User;
  aiConfigured: boolean;
  onCompanyUpdated: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [tab, setTab] = useState("company");
  const [plan, setPlan] = useState<PlanUsage | null>(null);
  const [name, setName] = useState(company.name);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(company.avatarUrl);
  const [aiEnabled, setAiEnabled] = useState(company.aiEnabled);
  const [keywords, setKeywords] = useState(company.aiHandoffKeywords.join(", "));
  const isAdmin = currentUser.role === "admin";

  useEffect(() => {
    apiFetch<PlanUsage>("/api/plan")
      .then(setPlan)
      .catch(() => undefined);
  }, []);

  const handleSave = async () => {
    try {
      await apiFetch("/api/company", {
        method: "PATCH",
        body: {
          name,
          avatarUrl,
          aiEnabled,
          aiHandoffKeywords: keywords
            .split(",")
            .map((k) => k.trim())
            .filter(Boolean),
        },
      });
      onCompanyUpdated();
      onToast(dict.common.save);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <h1 style={{ fontSize: 20 }}>{dict.settings.title}</h1>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "company", label: dict.settings.companyTab },
          { id: "plan", label: dict.settings.planTab },
          { id: "ai", label: dict.settings.aiTab },
        ]}
      />

      {tab === "company" && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <FileUploadButton
            label={dict.common.uploadPhoto}
            currentUrl={avatarUrl}
            onUploaded={setAvatarUrl}
          />
          <Field label={dict.settings.companyName}>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!isAdmin}
            />
          </Field>
          <Field label={dict.settings.companySlug}>
            <input className="input mono" value={company.slug} readOnly disabled />
          </Field>
          {isAdmin && (
            <div>
              <Button variant="primary" onClick={handleSave}>
                {dict.common.save}
              </Button>
            </div>
          )}
        </div>
      )}

      {tab === "plan" && plan && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <h2 style={{ fontSize: 16 }}>
              {dict.settings.planLimitsTitle} — {plan.planName}
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--ink-muted)" }}>
              {dict.settings.planNoPriceNote}
            </p>
          </div>
          {[
            { label: dict.settings.usersUsage, used: plan.usage.users, max: plan.limits.users },
            {
              label: dict.settings.channelsUsage,
              used: plan.usage.channels,
              max: plan.limits.channels,
            },
            {
              label: dict.settings.conversationsUsage,
              used: plan.usage.conversationsMonth,
              max: plan.limits.conversationsMonth,
            },
          ].map((row) => {
            const pct = Math.min(100, Math.round((row.used / Math.max(1, row.max)) * 100));
            return (
              <div key={row.label} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                  <span>{row.label}</span>
                  <span className="mono">
                    {row.used} / {row.max}
                  </span>
                </div>
                <div
                  style={{
                    height: 6,
                    background: "var(--bg)",
                    borderRadius: 4,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${pct}%`,
                      height: "100%",
                      background: pct >= 90 ? "var(--danger)" : "var(--primary)",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "ai" && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            className={`badge ${aiConfigured ? "badge-ok" : "badge-warn"}`}
            style={{ alignSelf: "flex-start" }}
          >
            <CheckCircle2 size={13} />
            <span>
              {aiConfigured ? dict.settings.aiStatusConfigured : dict.settings.aiStatusMissing}
            </span>
          </div>
          <CustomSwitch
            checked={aiEnabled}
            onChange={setAiEnabled}
            label={dict.settings.aiEnabledLabel}
          />
          <Field label={dict.settings.aiKeywordsLabel}>
            <input
              className="input"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              disabled={!isAdmin}
            />
          </Field>
          {isAdmin && (
            <div>
              <Button variant="primary" onClick={handleSave}>
                {dict.common.save}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
