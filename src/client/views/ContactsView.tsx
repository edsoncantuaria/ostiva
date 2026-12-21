import { useCallback, useEffect, useState } from "react";
import { GitMerge, Plus } from "lucide-react";
import type { Contact } from "@shared/types";
import { apiFetch, ApiError } from "../api";
import type { Dictionary } from "../i18n";
import { Avatar, Button, CustomSelect, Field, FileUploadButton, Modal } from "../components/ui";
import { ChannelBadge } from "./InboxView";

export function ContactsView({
  dict,
  globalSearch,
  onToast,
}: {
  dict: Dictionary;
  globalSearch: string;
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [tags, setTags] = useState("");
  const [notes, setNotes] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const [mergeOpen, setMergeOpen] = useState(false);
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");

  const load = useCallback(async () => {
    const q = globalSearch.trim();
    const res = await apiFetch<{ contacts: Contact[] }>(
      `/api/contacts${q ? `?q=${encodeURIComponent(q)}` : ""}`,
    );
    setContacts(res.contacts);
  }, [globalSearch]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setName("");
    setPhone("");
    setEmail("");
    setTags("");
    setNotes("");
    setAvatarUrl(null);
    setModalOpen(true);
  };

  const openEdit = (c: Contact) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone || "");
    setEmail(c.email || "");
    setTags(c.tags.join(", "));
    setNotes(c.notes);
    setAvatarUrl(c.avatarUrl);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    const payload = {
      name: name.trim(),
      phone: phone.trim() || null,
      email: email.trim() || null,
      avatarUrl,
      tags: tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      notes,
    };
    try {
      if (editing) {
        await apiFetch(`/api/contacts/${editing.id}`, { method: "PATCH", body: payload });
      } else {
        await apiFetch("/api/contacts", { method: "POST", body: payload });
      }
      setModalOpen(false);
      await load();
      onToast(dict.common.save);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  const handleMerge = async () => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    try {
      await apiFetch("/api/contacts/merge", {
        method: "POST",
        body: { sourceContactId: sourceId, targetContactId: targetId },
      });
      setMergeOpen(false);
      await load();
      onToast(dict.contacts.mergeContacts);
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
        <h1 style={{ fontSize: 20 }}>{dict.contacts.title}</h1>
        <div style={{ display: "flex", gap: 8 }}>
          {contacts.length >= 2 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSourceId(contacts[1]?.id || "");
                setTargetId(contacts[0]?.id || "");
                setMergeOpen(true);
              }}
            >
              <GitMerge size={14} />
              <span>{dict.contacts.mergeContacts}</span>
            </Button>
          )}
          <Button variant="primary" size="sm" onClick={openNew}>
            <Plus size={14} />
            <span>{dict.contacts.newContact}</span>
          </Button>
        </div>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>{dict.pipeline.contact}</th>
              <th>{dict.contacts.phone}</th>
              <th>{dict.contacts.email}</th>
              <th>{dict.contacts.identities}</th>
              <th>{dict.common.actions}</th>
            </tr>
          </thead>
          <tbody>
            {contacts.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ color: "var(--ink-muted)" }}>
                  {dict.contacts.emptyContacts}
                </td>
              </tr>
            ) : (
              contacts.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Avatar name={c.name} url={c.avatarUrl} size={28} />
                      <strong>{c.name}</strong>
                    </div>
                  </td>
                  <td className="mono">{c.phone || "—"}</td>
                  <td>{c.email || "—"}</td>
                  <td>
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      {c.identities.length === 0
                        ? "—"
                        : c.identities.map((i) => <ChannelBadge key={i.id} type={i.channelType} />)}
                    </div>
                  </td>
                  <td>
                    <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                      {dict.common.edit}
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        title={editing ? dict.common.edit : dict.contacts.newContact}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              {dict.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleSave}>
              {dict.common.save}
            </Button>
          </>
        }
      >
        <FileUploadButton
          label={dict.common.uploadPhoto}
          currentUrl={avatarUrl}
          onUploaded={setAvatarUrl}
        />
        <Field label={dict.auth.fullName}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={dict.contacts.phone}>
          <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label={dict.contacts.email}>
          <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label={dict.contacts.tags}>
          <input className="input" value={tags} onChange={(e) => setTags(e.target.value)} />
        </Field>
        <Field label={dict.contacts.notes}>
          <textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </Modal>

      <Modal
        open={mergeOpen}
        title={dict.contacts.mergeContacts}
        onClose={() => setMergeOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setMergeOpen(false)}>
              {dict.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleMerge}>
              {dict.common.confirm}
            </Button>
          </>
        }
      >
        <Field label={dict.contacts.mergeSource}>
          <CustomSelect
            searchable
            value={sourceId}
            onChange={setSourceId}
            options={contacts.map((c) => ({ value: c.id, label: c.name }))}
          />
        </Field>
        <Field label={dict.contacts.mergeTarget}>
          <CustomSelect
            searchable
            value={targetId}
            onChange={setTargetId}
            options={contacts.map((c) => ({ value: c.id, label: c.name }))}
          />
        </Field>
      </Modal>
    </div>
  );
}
