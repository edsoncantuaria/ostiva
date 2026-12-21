import { useEffect, useState } from "react";
import { Download, FileJson } from "lucide-react";
import type { Locale, ReportSummary, User } from "@shared/types";
import { apiFetch, ApiError } from "../api";
import { formatCurrency, type Dictionary } from "../i18n";
import { Button } from "../components/ui";
import { ChannelBadge } from "./InboxView";

export function ReportsView({
  locale,
  dict,
  currentUser,
}: {
  locale: Locale;
  dict: Dictionary;
  currentUser: User;
}) {
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<ReportSummary>("/api/reports/summary")
      .then(setSummary)
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : dict.reports.noPermission);
      });
  }, [dict.reports.noPermission]);

  if (currentUser.role === "agent" || error) {
    return (
      <div className="card" style={{ color: "var(--ink-muted)" }}>
        {error || dict.reports.noPermission}
      </div>
    );
  }

  if (!summary) {
    return <div className="card">{dict.common.loading}</div>;
  }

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
        <h1 style={{ fontSize: 20 }}>{dict.reports.title}</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              window.location.href = "/api/reports/export.csv";
            }}
          >
            <Download size={14} />
            <span>{dict.reports.exportCsv}</span>
          </Button>
          {currentUser.role === "admin" && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                window.location.href = "/api/backup.json";
              }}
            >
              <FileJson size={14} />
              <span>{dict.reports.exportBackup}</span>
            </Button>
          )}
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 12,
        }}
      >
        <div className="card">
          <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
            {dict.reports.conversionRate}
          </div>
          <div className="metric-val">{summary.pipeline.conversionRate}%</div>
        </div>
        <div className="card">
          <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>{dict.reports.wonValue}</div>
          <div className="metric-val">{formatCurrency(summary.pipeline.wonValueCents, locale)}</div>
        </div>
        <div className="card">
          <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
            {dict.reports.avgFirstResponse}
          </div>
          <div className="metric-val">
            {summary.service.avgFirstResponseMinutes} {dict.reports.minutes}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
            {dict.reports.slaCompliance}
          </div>
          <div className="metric-val" style={{ color: "var(--ok)" }}>
            {summary.service.slaRate}%
          </div>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
          gap: 14,
        }}
      >
        <div className="table-wrap">
          <div
            style={{
              padding: "12px 14px",
              borderBottom: "1px solid var(--border)",
              fontWeight: 600,
            }}
          >
            {dict.reports.byChannel}
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>{dict.inbox.channelFilter}</th>
                <th>{dict.reports.conversations}</th>
                <th>{dict.reports.slaMet}</th>
                <th>{dict.reports.slaBreached}</th>
              </tr>
            </thead>
            <tbody>
              {summary.byChannel.map((row) => (
                <tr key={row.channelType}>
                  <td>
                    <ChannelBadge type={row.channelType} />
                  </td>
                  <td className="mono">{row.conversations}</td>
                  <td className="mono">{row.slaMet}</td>
                  <td className="mono">{row.slaBreached}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="table-wrap">
          <div
            style={{
              padding: "12px 14px",
              borderBottom: "1px solid var(--border)",
              fontWeight: 600,
            }}
          >
            {dict.reports.byDepartment}
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>{dict.inbox.department}</th>
                <th>{dict.reports.conversations}</th>
                <th>{dict.reports.slaMet}</th>
                <th>{dict.reports.avgFirstResponse}</th>
              </tr>
            </thead>
            <tbody>
              {summary.byDepartment.map((row) => (
                <tr key={row.departmentId}>
                  <td>{row.departmentName}</td>
                  <td className="mono">{row.conversations}</td>
                  <td className="mono">{row.slaMet}</td>
                  <td className="mono">
                    {row.avgFirstResponseMinutes} {dict.reports.minutes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
