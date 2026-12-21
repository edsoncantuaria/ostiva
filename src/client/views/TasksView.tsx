import { useCallback, useEffect, useState } from "react";
import { Calendar, CheckCircle2, Clock, Plus, XCircle } from "lucide-react";
import type { Locale, TaskItem, User } from "@shared/types";
import { apiFetch, ApiError } from "../api";
import { formatDateOnly, type Dictionary } from "../i18n";
import {
  Button,
  CustomDatePicker,
  CustomSelect,
  Field,
  InlineConfirmButton,
  Modal,
  Tabs,
} from "../components/ui";

export function TasksView({
  locale,
  dict,
  users,
  onToast,
}: {
  locale: Locale;
  dict: Dictionary;
  users: User[];
  onToast: (msg: string, isError?: boolean) => void;
}) {
  const [bucket, setBucket] = useState("all");
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [assignee, setAssignee] = useState("");

  const [rescheduleTask, setRescheduleTask] = useState<TaskItem | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");

  const load = useCallback(async () => {
    const res = await apiFetch<{ tasks: TaskItem[] }>(`/api/tasks?bucket=${bucket}`);
    setTasks(res.tasks);
  }, [bucket]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async () => {
    if (!title.trim()) return;
    try {
      await apiFetch("/api/tasks", {
        method: "POST",
        body: {
          title: title.trim(),
          notes,
          dueAt: `${dueDate}T12:00:00.000Z`,
          assignedUserId: assignee || undefined,
        },
      });
      setModalOpen(false);
      setTitle("");
      setNotes("");
      await load();
      onToast(dict.tasks.newTask);
    } catch (err) {
      onToast(err instanceof ApiError ? err.message : dict.auth.errorGeneric, true);
    }
  };

  const updateTask = async (id: string, body: Record<string, unknown>) => {
    try {
      await apiFetch(`/api/tasks/${id}`, { method: "PATCH", body });
      setRescheduleTask(null);
      await load();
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
        <h1 style={{ fontSize: 20 }}>{dict.tasks.title}</h1>
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setAssignee(users[0]?.id || "");
            setModalOpen(true);
          }}
          data-testid="tasks-new-btn"
        >
          <Plus size={14} />
          <span>{dict.tasks.newTask}</span>
        </Button>
      </div>

      <Tabs
        value={bucket}
        onChange={setBucket}
        tabs={[
          { id: "all", label: dict.tasks.bucketAll },
          { id: "today", label: dict.tasks.bucketToday },
          { id: "overdue", label: dict.tasks.bucketOverdue },
          { id: "upcoming", label: dict.tasks.bucketUpcoming },
        ]}
      />

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>{dict.tasks.title}</th>
              <th>{dict.tasks.assignee}</th>
              <th>{dict.tasks.dueDate}</th>
              <th>{dict.common.status}</th>
              <th>{dict.common.actions}</th>
            </tr>
          </thead>
          <tbody>
            {tasks.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ color: "var(--ink-muted)" }}>
                  {dict.tasks.emptyTasks}
                </td>
              </tr>
            ) : (
              tasks.map((t) => (
                <tr key={t.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{t.title}</div>
                    {t.contactName && (
                      <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>{t.contactName}</div>
                    )}
                  </td>
                  <td>{t.assignedUserName || "—"}</td>
                  <td className="mono">{formatDateOnly(t.dueAt, locale)}</td>
                  <td>
                    {t.status === "done" ? (
                      <span className="badge badge-ok">
                        <CheckCircle2 size={12} />
                        <span>{dict.common.done}</span>
                      </span>
                    ) : t.status === "canceled" ? (
                      <span className="badge badge-danger">
                        <XCircle size={12} />
                        <span>{dict.common.canceled}</span>
                      </span>
                    ) : (
                      <span className="badge badge-warn">
                        <Clock size={12} />
                        <span>{dict.common.open}</span>
                      </span>
                    )}
                  </td>
                  <td>
                    {t.status === "open" && (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <InlineConfirmButton
                          label={dict.tasks.complete}
                          confirmLabel={dict.common.confirm}
                          onConfirm={() => updateTask(t.id, { status: "done" })}
                          icon={<CheckCircle2 size={13} />}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setRescheduleTask(t);
                            setRescheduleDate(t.dueAt.slice(0, 10));
                          }}
                        >
                          <Calendar size={13} />
                          <span>{dict.tasks.reschedule}</span>
                        </Button>
                        <InlineConfirmButton
                          label={dict.tasks.cancelTask}
                          confirmLabel={dict.common.confirm}
                          variant="ghost"
                          onConfirm={() => updateTask(t.id, { status: "canceled" })}
                          icon={<XCircle size={13} />}
                        />
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        title={dict.tasks.newTask}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              {dict.common.cancel}
            </Button>
            <Button variant="primary" onClick={handleCreate} data-testid="task-save-btn">
              {dict.common.create}
            </Button>
          </>
        }
      >
        <Field label={dict.tasks.title}>
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            data-testid="task-title-input"
          />
        </Field>
        <Field label={dict.tasks.dueDate}>
          <CustomDatePicker value={dueDate} onChange={setDueDate} locale={locale} />
        </Field>
        <Field label={dict.tasks.assignee}>
          <CustomSelect
            value={assignee}
            onChange={setAssignee}
            options={users.filter((u) => u.active).map((u) => ({ value: u.id, label: u.name }))}
          />
        </Field>
        <Field label={dict.contacts.notes}>
          <textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </Modal>

      <Modal
        open={Boolean(rescheduleTask)}
        title={dict.tasks.reschedule}
        onClose={() => setRescheduleTask(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRescheduleTask(null)}>
              {dict.common.cancel}
            </Button>
            <Button
              variant="primary"
              onClick={() =>
                rescheduleTask &&
                void updateTask(rescheduleTask.id, { dueAt: `${rescheduleDate}T12:00:00.000Z` })
              }
            >
              {dict.common.save}
            </Button>
          </>
        }
      >
        <Field label={dict.tasks.dueDate}>
          <CustomDatePicker value={rescheduleDate} onChange={setRescheduleDate} locale={locale} />
        </Field>
      </Modal>
    </div>
  );
}
