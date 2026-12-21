import React, { useState } from "react";
import { ArrowLeft } from "lucide-react";
import type { Locale } from "@shared/types";
import type { Dictionary } from "../i18n";
import { apiFetch, ApiError } from "../api";
import { BrandMark, Button, Field, LanguageSwitcher } from "../components/ui";

export function AuthPage({
  mode,
  locale,
  dict,
  onLocaleChange,
  onNavigate,
  onAuthenticated,
}: {
  mode: "login" | "register";
  locale: Locale;
  dict: Dictionary;
  onLocaleChange: (l: Locale) => void;
  onNavigate: (path: string) => void;
  onAuthenticated: () => void;
}) {
  const [companyName, setCompanyName] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "register") {
        await apiFetch("/api/auth/register", {
          method: "POST",
          body: { companyName, name, email, password },
        });
      } else {
        await apiFetch("/api/auth/login", {
          method: "POST",
          body: { email, password },
        });
      }
      onAuthenticated();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.status === 401 ? dict.auth.errorInvalid : err.message);
      } else {
        setError(dict.auth.errorGeneric);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--bg)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header className="landing-nav" style={{ width: "100%" }}>
        <Button variant="ghost" size="sm" onClick={() => onNavigate("/")}>
          <ArrowLeft size={15} />
          <span>{dict.auth.backToHome}</span>
        </Button>
        <LanguageSwitcher locale={locale} onChange={onLocaleChange} />
      </header>

      <main
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 16,
        }}
      >
        <form
          onSubmit={handleSubmit}
          className="card"
          style={{
            width: "100%",
            maxWidth: 420,
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <BrandMark />
            <div>
              <h1 style={{ fontSize: 20 }}>
                {mode === "register" ? dict.auth.registerTitle : dict.auth.loginTitle}
              </h1>
              <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--ink-muted)" }}>
                {mode === "register" ? dict.auth.registerSubtitle : dict.auth.loginSubtitle}
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              style={{
                background: "var(--danger-soft)",
                color: "var(--danger)",
                padding: "8px 10px",
                borderRadius: 6,
                fontSize: 13,
              }}
            >
              {error}
            </div>
          )}

          {mode === "register" && (
            <>
              <Field label={dict.auth.companyName}>
                <input
                  className="input"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  required
                  data-testid="auth-company"
                />
              </Field>
              <Field label={dict.auth.fullName}>
                <input
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  data-testid="auth-name"
                />
              </Field>
            </>
          )}

          <Field label={dict.auth.email}>
            <input
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              data-testid="auth-email"
            />
          </Field>

          <Field label={dict.auth.password}>
            <input
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              data-testid="auth-password"
            />
          </Field>

          <Button type="submit" variant="primary" disabled={submitting} data-testid="auth-submit">
            {mode === "register" ? dict.auth.signUp : dict.auth.signIn}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigate(mode === "register" ? "/login" : "/register")}
          >
            {mode === "register" ? dict.auth.switchToLogin : dict.auth.switchToRegister}
          </Button>
        </form>
      </main>
    </div>
  );
}
