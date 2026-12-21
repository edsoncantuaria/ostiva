import React, { useEffect, useState } from "react";
import { Send } from "lucide-react";
import type { Locale } from "@shared/types";
import { formatDateTime, type Dictionary } from "../i18n";
import { apiFetch } from "../api";
import { Avatar, BrandMark, Button, Field, LanguageSwitcher } from "../components/ui";

interface WebchatMessage {
  id: string;
  direction: "inbound" | "outbound";
  senderType: string;
  senderName: string | null;
  body: string;
  createdAt: string;
}

export function WebchatPage({
  slug,
  locale,
  dict,
  onLocaleChange,
}: {
  slug: string;
  locale: Locale;
  dict: Dictionary;
  onLocaleChange: (l: Locale) => void;
}) {
  const storageKey = `ostiva_webchat_visitor_${slug}`;
  const [visitorId] = useState(() => {
    const existing = localStorage.getItem(storageKey);
    if (existing) return existing;
    const created = `vis_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(storageKey, created);
    return created;
  });

  const [company, setCompany] = useState<{
    name: string;
    slug: string;
    avatarUrl: string | null;
  } | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [started, setStarted] = useState(false);
  const [visitorName, setVisitorName] = useState("");
  const [visitorEmail, setVisitorEmail] = useState("");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<WebchatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<{
      company: { name: string; slug: string; avatarUrl: string | null };
      webchatEnabled: boolean;
    }>(`/api/public/webchat/${encodeURIComponent(slug)}`)
      .then((res) => {
        setCompany(res.company);
        setEnabled(res.webchatEnabled);
      })
      .catch(() => {
        setEnabled(false);
      });
  }, [slug]);

  useEffect(() => {
    if (!enabled) return;
    const poll = () => {
      apiFetch<{ messages: WebchatMessage[] }>(
        `/api/public/webchat/${encodeURIComponent(slug)}/messages?visitorId=${encodeURIComponent(visitorId)}`,
      )
        .then((res) => {
          setMessages(res.messages);
          if (res.messages.length > 0) setStarted(true);
        })
        .catch(() => undefined);
    };
    poll();
    const t = window.setInterval(poll, 2500);
    return () => window.clearInterval(t);
  }, [enabled, slug, visitorId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setSending(true);
    setError("");
    try {
      await apiFetch(`/api/public/webchat/${encodeURIComponent(slug)}/messages`, {
        method: "POST",
        body: {
          visitorId,
          name: visitorName.trim() || undefined,
          email: visitorEmail.trim() || undefined,
          body: draft.trim(),
        },
      });
      setDraft("");
      setStarted(true);
      const res = await apiFetch<{ messages: WebchatMessage[] }>(
        `/api/public/webchat/${encodeURIComponent(slug)}/messages?visitorId=${encodeURIComponent(visitorId)}`,
      );
      setMessages(res.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.auth.errorGeneric);
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--bg)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: 16,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 520,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <BrandMark />
          <span style={{ fontFamily: "var(--font-display)", fontWeight: 600 }}>Ostiva</span>
        </div>
        <LanguageSwitcher locale={locale} onChange={onLocaleChange} />
      </div>

      <div
        className="card"
        style={{
          width: "100%",
          maxWidth: 520,
          padding: 0,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          minHeight: 520,
        }}
      >
        <div
          style={{
            background: "var(--rail-bg)",
            color: "#ffffff",
            padding: "14px 16px",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <Avatar name={company?.name || slug} url={company?.avatarUrl} size={36} />
          <div>
            <div style={{ fontWeight: 600 }}>{company?.name || dict.webchat.title}</div>
            <div style={{ fontSize: 12, color: "var(--rail-text)" }}>{dict.webchat.subtitle}</div>
          </div>
        </div>

        {enabled === false ? (
          <div style={{ padding: 24, color: "var(--ink-muted)" }}>{dict.webchat.unavailable}</div>
        ) : !started && messages.length === 0 ? (
          <form
            onSubmit={handleSend}
            style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12, flex: 1 }}
          >
            <Field label={dict.webchat.nameLabel}>
              <input
                className="input"
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                required
                data-testid="webchat-name"
              />
            </Field>
            <Field label={dict.webchat.emailLabel}>
              <input
                type="email"
                className="input"
                value={visitorEmail}
                onChange={(e) => setVisitorEmail(e.target.value)}
                data-testid="webchat-email"
              />
            </Field>
            <Field label={dict.webchat.messagePlaceholder}>
              <textarea
                className="textarea"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                required
                data-testid="webchat-message"
              />
            </Field>
            {error && <div className="field-error">{error}</div>}
            <Button type="submit" variant="primary" disabled={sending} data-testid="webchat-send">
              <Send size={14} />
              <span>{dict.webchat.startChat}</span>
            </Button>
          </form>
        ) : (
          <>
            <div className="thread-messages" style={{ flex: 1, minHeight: 340 }}>
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`bubble ${m.direction === "inbound" ? "bubble-out" : "bubble-in"}`}
                >
                  <div>{m.body}</div>
                  <div
                    className="mono"
                    style={{
                      fontSize: 11,
                      marginTop: 4,
                      opacity: 0.72,
                    }}
                  >
                    {m.senderName ? `${m.senderName} · ` : ""}
                    {formatDateTime(m.createdAt, locale)}
                  </div>
                </div>
              ))}
            </div>
            <form
              onSubmit={handleSend}
              style={{
                borderTop: "1px solid var(--border)",
                padding: 12,
                display: "flex",
                gap: 8,
              }}
            >
              <input
                className="input"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={dict.webchat.messagePlaceholder}
                data-testid="webchat-message"
              />
              <Button type="submit" variant="primary" disabled={sending} data-testid="webchat-send">
                <Send size={14} />
                <span>{dict.webchat.send}</span>
              </Button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
