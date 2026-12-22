import React, { useEffect, useId, useRef, useState } from "react";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Search,
  Upload,
  Waypoints,
  X,
} from "lucide-react";
import type { Locale } from "@shared/types";
import brFlag from "flag-icons/flags/4x3/br.svg";
import usFlag from "flag-icons/flags/4x3/us.svg";
import esFlag from "flag-icons/flags/4x3/es.svg";
import { LOCALES } from "../i18n";

const FLAG_SRC: Record<string, string> = {
  br: brFlag,
  us: usFlag,
  es: esFlag,
};

export function Tooltip({
  label,
  children,
  side = "right",
}: {
  label: string;
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
  side?: "right" | "top";
}) {
  const [open, setOpen] = useState(false);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const child = React.Children.only(children);
  const trigger = React.cloneElement(child, {
    "aria-describedby": open ? id : undefined,
    onMouseEnter: (e) => {
      child.props.onMouseEnter?.(e);
      setOpen(true);
    },
    onMouseLeave: (e) => {
      child.props.onMouseLeave?.(e);
      setOpen(false);
    },
    onFocus: (e) => {
      child.props.onFocus?.(e);
      setOpen(true);
    },
    onBlur: (e) => {
      child.props.onBlur?.(e);
      setOpen(false);
    },
    onClick: (e) => {
      child.props.onClick?.(e);
      setOpen(false);
    },
  });

  return (
    <span className="tooltip-wrap">
      {trigger}
      {open && (
        <span id={id} role="tooltip" className={`tooltip-bubble tooltip-bubble--${side}`}>
          {label}
        </span>
      )}
    </span>
  );
}

export function BrandMark({ large = false }: { large?: boolean }) {
  return (
    <span className={`ostiva-mark${large ? " ostiva-mark--lg" : ""}`} aria-hidden="true">
      <span className="ostiva-mark-bg" />
      <Waypoints size={large ? 22 : 16} strokeWidth={2.2} />
    </span>
  );
}

export function LanguageSwitcher({
  locale,
  onChange,
}: {
  locale: Locale;
  onChange: (l: Locale) => void;
}) {
  return (
    <div className="lang-switcher" role="group" aria-label="Idioma">
      {LOCALES.map((item) => (
        <button
          key={item.code}
          type="button"
          className={`lang-btn${locale === item.code ? " lang-btn--active" : ""}`}
          onClick={() => onChange(item.code)}
          aria-pressed={locale === item.code}
          data-testid={`lang-${item.code}`}
        >
          <img
            src={FLAG_SRC[item.flag]}
            alt=""
            aria-hidden="true"
            style={{ width: 16, height: 12, borderRadius: 2, objectFit: "cover", display: "block" }}
          />
          <span>{item.short}</span>
        </button>
      ))}
    </div>
  );
}

export function Avatar({
  name,
  url,
  size = 32,
}: {
  name: string;
  url?: string | null;
  size?: number;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
  return (
    <span className="avatar" style={{ width: size, height: size }}>
      {url ? <img src={url} alt={name} /> : initials || "?"}
    </span>
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "md" | "sm";
}

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`btn btn-${variant}${size === "sm" ? " btn-sm" : ""}${className ? ` ${className}` : ""}`}
      {...rest}
    />
  );
}

export function InlineConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  variant = "secondary",
  size = "sm",
  icon,
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
  variant?: "secondary" | "ghost" | "danger";
  size?: "md" | "sm";
  icon?: React.ReactNode;
}) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3200);
    return () => clearTimeout(t);
  }, [armed]);

  return (
    <Button
      variant={armed ? "primary" : variant}
      size={size}
      onClick={() => {
        if (!armed) {
          setArmed(true);
          return;
        }
        setArmed(false);
        void onConfirm();
      }}
    >
      {armed ? <Check size={14} /> : icon}
      <span>{armed ? confirmLabel : label}</span>
    </Button>
  );
}

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      {children}
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  meta?: string;
}

export function CustomSelect({
  value,
  options,
  onChange,
  placeholder = "Selecionar...",
  searchable = false,
  size = "md",
  disabled = false,
  ariaLabel,
  testId,
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchable?: boolean;
  size?: "md" | "sm";
  disabled?: boolean;
  ariaLabel?: string;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const selected = options.find((o) => o.value === value);
  const filtered = query.trim()
    ? options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase()))
    : options;

  return (
    <div className="popover-wrap popover-wrap--block" ref={wrapRef}>
      <button
        type="button"
        className={`select-trigger${size === "sm" ? " select-trigger--sm" : ""}`}
        onClick={() => {
          if (!disabled) {
            setOpen((v) => !v);
            setQuery("");
          }
        }}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel || placeholder}
        data-testid={testId}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown size={14} style={{ flexShrink: 0, color: "var(--ink-muted)" }} />
      </button>

      {open && (
        <div className="popover-panel" role="listbox">
          {searchable && (
            <div style={{ padding: "4px 4px 6px", position: "relative" }}>
              <Search
                size={13}
                style={{
                  position: "absolute",
                  left: 11,
                  top: 13,
                  color: "var(--ink-muted)",
                  pointerEvents: "none",
                }}
              />
              <input
                className="input"
                style={{ height: 30, paddingLeft: 26, fontSize: 13 }}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={placeholder}
                autoFocus
              />
            </div>
          )}
          {filtered.length === 0 ? (
            <div style={{ padding: "8px 10px", fontSize: 12, color: "var(--ink-muted)" }}>—</div>
          ) : (
            filtered.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={opt.value === value}
                className={`popover-option${opt.value === value ? " popover-option--selected" : ""}`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <span>{opt.label}</span>
                {opt.value === value && <Check size={14} />}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function CustomCheckbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      className="check-row"
      style={{ border: "none", background: "transparent", padding: "3px 0", textAlign: "left" }}
      onClick={() => onChange(!checked)}
    >
      <span className={`check-box${checked ? " check-box--checked" : ""}`}>
        {checked && <Check size={12} strokeWidth={2.6} />}
      </span>
      <span style={{ fontSize: 13, color: "var(--ink)" }}>{label}</span>
    </button>
  );
}

export function CustomRadioGroup({
  value,
  options,
  onChange,
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (v: string) => void;
}) {
  return (
    <div role="radiogroup" style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
      {options.map((opt) => {
        const checked = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={checked}
            className="check-row"
            style={{ border: "none", background: "transparent", padding: "3px 0" }}
            onClick={() => onChange(opt.value)}
          >
            <span className={`radio-dot${checked ? " radio-dot--checked" : ""}`} />
            <span style={{ fontSize: 13, color: "var(--ink)" }}>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function CustomSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`switch-track${checked ? " switch-track--on" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-thumb" />
      </button>
      <span style={{ fontSize: 13, color: "var(--ink)" }}>{label}</span>
    </div>
  );
}

export function CustomDatePicker({
  value,
  onChange,
  locale,
}: {
  value: string; // YYYY-MM-DD
  onChange: (nextDate: string) => void;
  locale: Locale;
}) {
  const [open, setOpen] = useState(false);
  const parsed = value ? new Date(`${value}T12:00:00`) : new Date();
  const [viewYear, setViewYear] = useState(parsed.getFullYear());
  const [viewMonth, setViewMonth] = useState(parsed.getMonth());
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const monthLabel = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(
    new Date(viewYear, viewMonth, 1),
  );
  const dows = ["D", "S", "T", "Q", "Q", "S", "S"];

  const display = value
    ? new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(new Date(`${value}T12:00:00`))
    : "—";

  return (
    <div className="popover-wrap popover-wrap--block" ref={wrapRef}>
      <button
        type="button"
        className="select-trigger"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Calendar size={14} style={{ color: "var(--ink-muted)" }} />
          <span>{display}</span>
        </span>
        <ChevronDown size={14} style={{ color: "var(--ink-muted)" }} />
      </button>
      {open && (
        <div className="popover-panel calendar-panel" role="dialog">
          <div className="calendar-header">
            <Button
              variant="ghost"
              size="sm"
              aria-label="Mês anterior"
              onClick={() => {
                if (viewMonth === 0) {
                  setViewMonth(11);
                  setViewYear((y) => y - 1);
                } else {
                  setViewMonth((m) => m - 1);
                }
              }}
            >
              <ChevronLeft size={14} />
            </Button>
            <span style={{ fontSize: 13, textTransform: "capitalize" }}>{monthLabel}</span>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Próximo mês"
              onClick={() => {
                if (viewMonth === 11) {
                  setViewMonth(0);
                  setViewYear((y) => y + 1);
                } else {
                  setViewMonth((m) => m + 1);
                }
              }}
            >
              <ChevronRight size={14} />
            </Button>
          </div>
          <div className="calendar-grid">
            {dows.map((d, i) => (
              <span key={i} className="calendar-dow">
                {d}
              </span>
            ))}
            {Array.from({ length: firstDayOfMonth }).map((_, idx) => (
              <span key={`pad-${idx}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
              const isSelected = iso === value;
              return (
                <button
                  key={iso}
                  type="button"
                  className={`calendar-day${isSelected ? " calendar-day--selected" : ""}`}
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function FileUploadButton({
  label,
  currentUrl,
  onUploaded,
}: {
  label: string;
  currentUrl?: string | null;
  onUploaded: (url: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (file: File) => {
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/uploads", {
        method: "POST",
        body: form,
        credentials: "include",
      });
      if (res.ok) {
        const data = (await res.json()) as { url: string };
        onUploaded(data.url);
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <Avatar name={label} url={currentUrl} size={40} />
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFile(file);
        }}
      />
      <Button
        variant="secondary"
        size="sm"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
      >
        <Upload size={14} />
        <span>{label}</span>
      </Button>
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <h3 style={{ fontSize: 16 }}>{title}</h3>
          <Button variant="ghost" size="sm" aria-label="Fechar" onClick={onClose}>
            <X size={16} />
          </Button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function ActionMenu({
  items,
  ariaLabel = "Mais ações",
}: {
  items: Array<{ label: string; icon?: React.ReactNode; onClick: () => void; danger?: boolean }>;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div className="popover-wrap" ref={ref}>
      <Button
        variant="ghost"
        size="sm"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <MoreHorizontal size={16} />
      </Button>
      {open && (
        <div className="popover-panel popover-panel--right" role="menu">
          {items.map((item, idx) => (
            <button
              key={idx}
              type="button"
              role="menuitem"
              className="popover-option"
              style={item.danger ? { color: "var(--danger)" } : undefined}
              onClick={() => {
                setOpen(false);
                item.onClick();
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                {item.icon}
                <span>{item.label}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Tabs({
  value,
  tabs,
  onChange,
}: {
  value: string;
  tabs: Array<{ id: string; label: string }>;
  onChange: (id: string) => void;
}) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === value}
          className={`tab-btn${tab.id === value ? " tab-btn--active" : ""}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

/** Barra fina de progresso: preenche via transform: scaleX ao montar. */
export function FillBar({
  fraction,
  tone = "primary",
}: {
  fraction: number;
  tone?: "primary" | "ok" | "warn" | "danger";
}) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  const clamped = Math.min(1, Math.max(0, fraction));
  return (
    <span className={`fillbar${tone === "primary" ? "" : ` fillbar--${tone}`}`} aria-hidden="true">
      <span className="fillbar-fill" style={{ transform: `scaleX(${on ? clamped : 0})` }} />
    </span>
  );
}
