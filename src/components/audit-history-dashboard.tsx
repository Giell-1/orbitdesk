"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { getAuditHistory } from "@/lib/audit-actions";

type AuditResult = Awaited<ReturnType<typeof getAuditHistory>>;
type AuditData = Extract<AuditResult, { success: true }>;
type AuditLog = AuditData["logs"][number];
type AuditRange = AuditData["filters"]["range"];

type FilterState = {
  search: string;
  module: string;
  action: string;
  range: AuditRange;
};

const defaultFilters: FilterState = {
  search: "",
  module: "ALL",
  action: "ALL",
  range: "30D",
};

const rangeLabels: Record<AuditRange, string> = {
  TODAY: "Today",
  "7D": "Last 7 days",
  "30D": "Last 30 days",
  "90D": "Last 90 days",
  ALL: "All time",
};

const moduleTones: Record<string, string> = {
  HELPDESK: "is-helpdesk",
  ASSET_INVENTORY: "is-assets",
  MAINTENANCE: "is-maintenance",
  USER_MANAGEMENT: "is-users",
  EMPLOYEE_DIRECTORY: "is-employees",
  AUTH: "is-auth",
  SYSTEM: "is-system",
};

function dateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function initials(name: string | null | undefined) {
  if (!name) return "SY";

  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? "")
    .join("");
}

function entityLabel(log: AuditLog) {
  if (!log.entityType && !log.entityId) return "—";
  if (!log.entityId) return log.entityType ?? "—";
  return `${log.entityType ?? "ENTITY"} · ${log.entityId}`;
}

export default function AuditHistoryDashboard() {
  const [data, setData] = useState<AuditData | null>(null);
  const [draft, setDraft] = useState<FilterState>(defaultFilters);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<AuditLog | null>(null);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const result = await getAuditHistory({ ...defaultFilters, page: 1 });
        if (!active) return;

        if (!result.success) {
          setError(result.message);
          return;
        }

        setData(result);
        setError("");
      } catch (cause) {
        if (!active) return;
        console.error("Audit history load failed:", cause);
        setError("Unable to load audit history. Please try again.");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  async function loadAudit(filters: FilterState, page: number) {
    setLoading(true);
    setError("");

    try {
      const result = await getAuditHistory({ ...filters, page });

      if (!result.success) {
        setError(result.message);
        return;
      }

      setData(result);
      setSelected(null);
    } catch (cause) {
      console.error("Audit history reload failed:", cause);
      setError("Unable to refresh audit history. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadAudit({ ...draft, search: draft.search.trim() }, 1);
  }

  function resetFilters() {
    setDraft(defaultFilters);
    void loadAudit(defaultFilters, 1);
  }

  const appliedFilters = useMemo<FilterState>(() => {
    if (!data) return defaultFilters;

    return {
      search: data.filters.search,
      module: data.filters.module,
      action: data.filters.action,
      range: data.filters.range,
    };
  }, [data]);

  const pagination = data?.pagination;
  const showingFrom =
    pagination && pagination.total > 0
      ? (pagination.page - 1) * pagination.pageSize + 1
      : 0;
  const showingTo = pagination
    ? Math.min(pagination.page * pagination.pageSize, pagination.total)
    : 0;

  if (loading && !data) {
    return (
      <div className="inventory-empty embedded-inventory-state">
        <span>◷</span>
        <h3>Loading Audit History</h3>
        <p>Retrieving recorded system activity.</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="inventory-empty embedded-inventory-state">
        <span>!</span>
        <h3>Unable to load audit history</h3>
        <p>{error}</p>
        <button
          type="button"
          className="inventory-primary-button"
          onClick={() => void loadAudit(defaultFilters, 1)}
        >
          Try Again
        </button>
      </div>
    );
  }

  if (!data || !pagination) return null;

  return (
    <section className="audit-page" aria-label="Audit History">
      <div className="inventory-heading embedded-inventory-heading">
        <div>
          <div className="inventory-eyebrow">
            ORBITDESK / GOVERNANCE / AUDIT HISTORY
          </div>
          <h1>
            Audit <span>History</span>
          </h1>
          <p>
            A chronological record of helpdesk, inventory, maintenance, and
            account activity. Open an event to inspect its structured metadata.
          </p>
        </div>

        <div className="embedded-inventory-heading-actions">
          <button
            type="button"
            className="inventory-secondary-button"
            onClick={() => void loadAudit(appliedFilters, pagination.page)}
            disabled={loading}
          >
            {loading ? "Refreshing…" : "↻ Refresh"}
          </button>
        </div>
      </div>

      {error && (
        <div className="inventory-alert inventory-error" role="alert">
          {error}
        </div>
      )}

      <section className="inventory-stats embedded-inventory-stats audit-stats">
        <article className="inventory-stat">
          <span className="inventory-stat-icon">◷</span>
          <small>Matching Events</small>
          <strong>{data.stats.total.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Current filter results</span>
        </article>

        <article className="inventory-stat">
          <span className="inventory-stat-icon">☀</span>
          <small>Today</small>
          <strong>{data.stats.today.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Events recorded today</span>
        </article>

        <article className="inventory-stat">
          <span className="inventory-stat-icon">♙</span>
          <small>Actors</small>
          <strong>{data.stats.actors.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">People behind these events</span>
        </article>

        <article className="inventory-stat">
          <span className="inventory-stat-icon">▥</span>
          <small>Modules</small>
          <strong>{data.stats.modules.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Modules represented</span>
        </article>
      </section>

      <section className="inventory-tools embedded-inventory-tools audit-tools">
        <div className="inventory-section-heading">
          <div>
            <h2>Activity Filters</h2>
            <p>Narrow the history by actor, module, action, or date range.</p>
          </div>
          <span className="inventory-record-count">
            {rangeLabels[draft.range].toUpperCase()}
          </span>
        </div>

        <form className="audit-filter-grid" onSubmit={applyFilters}>
          <label className="audit-search-field">
            <span>Search activity</span>
            <input
              type="search"
              value={draft.search}
              onChange={event =>
                setDraft(current => ({ ...current, search: event.target.value }))
              }
              placeholder="Actor, action, description, entity…"
            />
          </label>

          <label>
            <span>Module</span>
            <select
              value={draft.module}
              onChange={event =>
                setDraft(current => ({ ...current, module: event.target.value }))
              }
            >
              <option value="ALL">All modules</option>
              {data.modules.map(module => (
                <option key={module.value} value={module.value}>
                  {module.label} ({module.count})
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>Action</span>
            <select
              value={draft.action}
              onChange={event =>
                setDraft(current => ({ ...current, action: event.target.value }))
              }
            >
              <option value="ALL">All actions</option>
              {data.actions.map(action => (
                <option key={action.value} value={action.value}>
                  {action.label} ({action.count})
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>Date range</span>
            <select
              value={draft.range}
              onChange={event =>
                setDraft(current => ({
                  ...current,
                  range: event.target.value as AuditRange,
                }))
              }
            >
              <option value="TODAY">Today</option>
              <option value="7D">Last 7 days</option>
              <option value="30D">Last 30 days</option>
              <option value="90D">Last 90 days</option>
              <option value="ALL">All time</option>
            </select>
          </label>

          <div className="audit-filter-actions">
            <button
              type="button"
              className="inventory-secondary-button"
              onClick={resetFilters}
              disabled={loading}
            >
              Reset
            </button>
            <button
              type="submit"
              className="inventory-primary-button"
              disabled={loading}
            >
              {loading ? "Applying…" : "Apply Filters"}
            </button>
          </div>
        </form>
      </section>

      <section className="inventory-table-section embedded-inventory-table-section audit-table-section">
        <div className="inventory-section-heading">
          <div>
            <h2>Activity Log</h2>
            <p>
              Showing {showingFrom}–{showingTo} of{" "}
              {pagination.total.toLocaleString("en-PH")} events.
            </p>
          </div>
          <span className="inventory-record-count">
            PAGE {pagination.page} / {pagination.totalPages}
          </span>
        </div>

        {data.logs.length === 0 ? (
          <div className="inventory-empty">
            <span>◷</span>
            <h3>No audit events match</h3>
            <p>Try a broader date range or clear the filters.</p>
          </div>
        ) : (
          <div className="inventory-table-wrap">
            <table className="inventory-table audit-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Actor</th>
                  <th>Module</th>
                  <th>Action</th>
                  <th>Description</th>
                  <th>Entity</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data.logs.map(log => (
                  <tr
                    key={log.id}
                    onClick={() => setSelected(log)}
                    onKeyDown={event => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelected(log);
                      }
                    }}
                    tabIndex={0}
                    className="audit-row"
                  >
                    <td>
                      <strong>{dateTime(log.createdAt)}</strong>
                    </td>
                    <td>
                      <div className="audit-actor">
                        <span className="audit-avatar">
                          {initials(log.actor?.fullName)}
                        </span>
                        <div>
                          <strong>{log.actor?.fullName ?? "System"}</strong>
                          <small>{log.actor?.email ?? "Automated event"}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`audit-module ${
                          moduleTones[log.module] ?? "is-system"
                        }`}
                      >
                        {log.moduleLabel}
                      </span>
                    </td>
                    <td>
                      <span className="audit-action">{log.actionLabel}</span>
                    </td>
                    <td>
                      <div
                        className="audit-description"
                        title={log.description ?? ""}
                      >
                        {log.description || "No description recorded."}
                      </div>
                    </td>
                    <td>
                      <span className="audit-entity">{entityLabel(log)}</span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="audit-view-button"
                        onClick={event => {
                          event.stopPropagation();
                          setSelected(log);
                        }}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <footer className="audit-pagination">
          <span>
            {pagination.total === 0
              ? "No events"
              : `${showingFrom}–${showingTo} of ${pagination.total.toLocaleString(
                  "en-PH"
                )}`}
          </span>
          <div>
            <button
              type="button"
              className="inventory-secondary-button"
              onClick={() =>
                void loadAudit(appliedFilters, pagination.page - 1)
              }
              disabled={loading || pagination.page <= 1}
            >
              ← Previous
            </button>
            <span>
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              className="inventory-secondary-button"
              onClick={() =>
                void loadAudit(appliedFilters, pagination.page + 1)
              }
              disabled={loading || pagination.page >= pagination.totalPages}
            >
              Next →
            </button>
          </div>
        </footer>
      </section>

      {selected && (
        <div
          className="inventory-modal-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setSelected(null);
          }}
        >
          <section
            className="inventory-modal audit-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-detail-title"
          >
            <header className="inventory-modal-header">
              <div>
                <div className="inventory-eyebrow">AUDIT / EVENT DETAILS</div>
                <h2 id="audit-detail-title">{selected.actionLabel}</h2>
                <p>
                  {selected.moduleLabel} · {dateTime(selected.createdAt)}
                </p>
              </div>
              <button
                type="button"
                className="inventory-modal-close"
                onClick={() => setSelected(null)}
                aria-label="Close audit event details"
              >
                ×
              </button>
            </header>

            <div className="audit-detail-body">
              <div className="audit-detail-grid">
                <div>
                  <small>Actor</small>
                  <strong>{selected.actor?.fullName ?? "System"}</strong>
                  <span>{selected.actor?.email ?? "Automated event"}</span>
                </div>
                <div>
                  <small>Module</small>
                  <strong>{selected.moduleLabel}</strong>
                  <span>{selected.module}</span>
                </div>
                <div>
                  <small>Action</small>
                  <strong>{selected.actionLabel}</strong>
                  <span>{selected.action}</span>
                </div>
                <div>
                  <small>Entity</small>
                  <strong>{selected.entityType ?? "—"}</strong>
                  <span>{selected.entityId ?? "No entity ID"}</span>
                </div>
                <div>
                  <small>Recorded</small>
                  <strong>{dateTime(selected.createdAt)}</strong>
                  <span>{selected.createdAt}</span>
                </div>
                <div>
                  <small>IP Address</small>
                  <strong>{selected.ipAddress ?? "Not recorded"}</strong>
                  <span>Request source</span>
                </div>
              </div>

              <section className="audit-detail-section">
                <h3>Description</h3>
                <p>
                  {selected.description || "No description was recorded for this event."}
                </p>
              </section>

              <section className="audit-detail-section">
                <h3>Structured Metadata</h3>
                {selected.metadata ? (
                  <pre>
                    {JSON.stringify(selected.metadata, null, 2)}
                  </pre>
                ) : (
                  <p>No structured metadata was recorded for this event.</p>
                )}
              </section>

              <footer className="inventory-modal-actions">
                <button
                  type="button"
                  className="inventory-secondary-button"
                  onClick={() => setSelected(null)}
                >
                  Close
                </button>
              </footer>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
