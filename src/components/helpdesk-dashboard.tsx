"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  addTicketComment,
  createTicket,
  generateTicketReport,
  getTicketDetail,
  getTicketWorkspaceData,
  updateTicket,
} from "@/lib/ticket-actions";
import { TICKET_BRANCHES } from "@/lib/ticket-constants";
import {
  ATTACHMENT_ACCEPT,
  MAX_ATTACHMENTS_PER_UPLOAD,
  formatFileSize,
} from "@/lib/attachment-constants";
import { isPastSla } from "@/lib/ticket-sla";
import { useNow } from "@/lib/use-now";

type WorkspaceData = Awaited<ReturnType<typeof getTicketWorkspaceData>>;
type TicketDetail = NonNullable<Awaited<ReturnType<typeof getTicketDetail>>>;

const categoryLabels: Record<string, string> = {
  HARDWARE: "Hardware",
  SOFTWARE: "Software",
  NETWORK: "Network",
  PRINTER: "Printer",
  MICROSOFT_365: "Microsoft 365",
  ACCOUNT_ACCESS: "Account & Access",
  OTHER: "Other",
};

const statusLabels: Record<string, string> = {
  OPEN: "Pending",
  ASSIGNED: "In Progress",
  IN_PROGRESS: "In Progress",
  PENDING: "Pending",
  RESOLVED: "Resolved / Closed",
  CLOSED: "Resolved / Closed",
};

const statusClasses: Record<string, string> = {
  OPEN: "status-pending",
  ASSIGNED: "status-progress",
  IN_PROGRESS: "status-progress",
  PENDING: "status-pending",
  RESOLVED: "status-resolved",
  CLOSED: "status-resolved",
};

const priorityClasses: Record<string, string> = {
  LOW: "priority-low",
  MEDIUM: "priority-medium",
  HIGH: "priority-high",
  URGENT: "priority-high",
};

const priorityLabels: Record<string, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

const categories = [
  "HARDWARE",
  "SOFTWARE",
  "NETWORK",
  "PRINTER",
  "MICROSOFT_365",
  "ACCOUNT_ACCESS",
  "OTHER",
];

const priorities = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const statusOptions = [
  { value: "PENDING", label: "Pending" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "RESOLVED", label: "Resolved / Closed" },
] as const;

type CreateDraft = {
  requesterName: string;
  requesterEmail: string;
  requesterPhone: string;
  departmentId: string;
  branch: string;
  anydeskAddress: string;
  description: string;
};

const emptyDraft: CreateDraft = {
  requesterName: "",
  requesterEmail: "",
  requesterPhone: "",
  departmentId: "",
  branch: "",
  anydeskAddress: "",
  description: "",
};

function formatDate(value: Date | string | null | undefined) {
  return value ? new Date(value).toLocaleString() : "—";
}

const HOUR_MS = 60 * 60 * 1000;

function hoursBetween(from: Date | string, to: Date | string | number) {
  return Math.max(
    0,
    (new Date(to).getTime() - new Date(from).getTime()) / HOUR_MS
  );
}

function formatHours(hours: number) {
  if (hours < 1) return "<1h";
  if (hours < 10) return `${Math.round(hours * 10) / 10}h`;
  return `${Math.round(hours)}h`;
}

function ticketSummary(
  title: string | null,
  description: string,
  maxLength = 72
) {
  const text = title?.trim() || description.trim();
  return text.length > maxLength
    ? `${text.slice(0, maxLength).trimEnd()}…`
    : text;
}

export default function HelpdeskDashboard({
  canCreate = true,
}: {
  canCreate?: boolean;
}) {
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const now = useNow();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ACTIVE");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [assigneeFilter, setAssigneeFilter] = useState("ALL");

  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [draft, setDraft] = useState<CreateDraft>(emptyDraft);
  const [creating, setCreating] = useState(false);
  const [createFeedback, setCreateFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailFeedback, setDetailFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);
  const [detailStatus, setDetailStatus] = useState("PENDING");
  const [detailPriority, setDetailPriority] = useState("MEDIUM");
  const [detailCategory, setDetailCategory] = useState("");
  const [detailAssignee, setDetailAssignee] = useState("");
  const [savingDetail, setSavingDetail] = useState(false);

  const [comment, setComment] = useState("");
  const [commentFiles, setCommentFiles] = useState<File[]>([]);
  const [commentInternal, setCommentInternal] = useState(true);
  const [postingComment, setPostingComment] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportScope, setReportScope] = useState("ALL");
  const [reportPriority, setReportPriority] = useState("ALL");
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");
  const [generatingReport, setGeneratingReport] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const refresh = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);

    try {
      const result = await getTicketWorkspaceData();
      setData(result);
    } catch {
      setFeedback({
        type: "error",
        message: "Unable to load helpdesk tickets. Please refresh and try again.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      void refresh(false);
    }, 0);

    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh(false);
    }, 30000);

    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(timer);
    };
  }, [refresh]);

  const tickets = data?.tickets ?? [];
  const stats = data?.stats;
  const slaHours = data?.slaHours ?? 24;

  const filteredTickets = useMemo(() => {
    const query = search.trim().toLowerCase();

    return (data?.tickets ?? []).filter(ticket => {
      const matchesQuery =
        !query ||
        `${ticket.ticketNumber} ${ticket.title ?? ""} ${
          ticket.description
        } ${ticket.requesterName} ${ticket.branch ?? ""} ${
          ticket.requesterEmail ?? ""
        } ${ticket.assignedTo?.fullName ?? ""}`
          .toLowerCase()
          .includes(query);

      const isDone =
        ticket.status === "RESOLVED" || ticket.status === "CLOSED";
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE"
          ? !isDone
          : statusFilter === "RESOLVED"
            ? isDone
            : ticket.status === statusFilter);

      const matchesPriority =
        priorityFilter === "ALL" || ticket.priority === priorityFilter;

      const matchesAssignee =
        assigneeFilter === "ALL" ||
        (assigneeFilter === "UNASSIGNED"
          ? !ticket.assignedTo
          : ticket.assignedTo?.id === assigneeFilter);

      return (
        matchesQuery && matchesStatus && matchesPriority && matchesAssignee
      );
    });
  }, [data, search, statusFilter, priorityFilter, assigneeFilter]);

  function updateDraft<K extends keyof CreateDraft>(key: K, value: CreateDraft[K]) {
    setDraft(current => ({ ...current, [key]: value }));
  }

  async function submitCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (creating) return;

    setCreating(true);
    setCreateFeedback(null);

    try {
      const result = await createTicket({
        ...draft,
        anydeskAddress: draft.anydeskAddress || undefined,
      });

      if (!result.success) {
        setCreateFeedback({ type: "error", message: result.message });
        return;
      }

      setCreateOpen(false);
      setDraft(emptyDraft);
      setFeedback({ type: "success", message: result.message });
      await refresh(false);

      if (result.ticketId) {
        await openTicket(result.ticketId);
      }
    } catch {
      setCreateFeedback({
        type: "error",
        message: "The ticket could not be created. Please try again.",
      });
    } finally {
      setCreating(false);
    }
  }

  async function openTicket(ticketId: string) {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    setDetailFeedback(null);
    setComment("");
    setCommentFiles([]);
    setCommentInternal(true);

    try {
      const record = await getTicketDetail(ticketId);

      if (!record) {
        setFeedback({
          type: "error",
          message: "That ticket no longer exists. Refresh the helpdesk.",
        });
        setDetailOpen(false);
        return;
      }

      setDetail(record);
      setDetailStatus(record.status);
      setDetailPriority(record.priority);
      setDetailCategory(record.category ?? "");
      setDetailAssignee(record.assignedTo?.id ?? "");
    } catch {
      setFeedback({
        type: "error",
        message: "Unable to load that ticket. Please try again.",
      });
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  function closeDetail() {
    if (savingDetail || postingComment) return;
    setDetailOpen(false);
    setDetail(null);
    setDetailFeedback(null);
    setComment("");
    setCommentFiles([]);
  }

  async function reloadDetail(ticketId: string) {
    const record = await getTicketDetail(ticketId);

    if (record) {
      setDetail(record);
      setDetailStatus(record.status);
      setDetailPriority(record.priority);
      setDetailCategory(record.category ?? "");
      setDetailAssignee(record.assignedTo?.id ?? "");
    }
  }

  async function saveDetail() {
    if (!detail || savingDetail) return;

    setSavingDetail(true);
    setDetailFeedback(null);

    try {
      const result = await updateTicket({
        ticketId: detail.id,
        status: detailStatus,
        priority: detailPriority,
        category: detailCategory || null,
        assignedToId: detailAssignee || null,
      });

      if (!result.success) {
        setDetailFeedback({ type: "error", message: result.message });
        return;
      }

      // Close the popup on a successful save; surface the result on the page.
      setFeedback({ type: "success", message: result.message });
      setDetailOpen(false);
      setDetail(null);
      setDetailFeedback(null);
      setComment("");
      await refresh(false);
    } catch {
      setDetailFeedback({
        type: "error",
        message: "Unable to save the ticket changes. Please try again.",
      });
    } finally {
      setSavingDetail(false);
    }
  }

  async function downloadReport(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (generatingReport) return;

    setGeneratingReport(true);
    setReportFeedback(null);

    try {
      const result = await generateTicketReport({
        scope: reportScope,
        priority: reportPriority,
        from: reportFrom,
        to: reportTo,
      });

      if (!result.success) {
        setReportFeedback({ type: "error", message: result.message });
        return;
      }

      const blob = new Blob([result.csv], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = result.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      setReportOpen(false);
      setFeedback({
        type: "success",
        message: `Report downloaded with ${result.count} ticket${
          result.count === 1 ? "" : "s"
        }.`,
      });
    } catch {
      setReportFeedback({
        type: "error",
        message: "The report could not be generated. Please try again.",
      });
    } finally {
      setGeneratingReport(false);
    }
  }

  async function submitComment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!detail || postingComment) return;

    setPostingComment(true);
    setDetailFeedback(null);

    try {
      const formData = new FormData();
      formData.set("ticketId", detail.id);
      formData.set("body", comment);
      formData.set("isInternal", String(commentInternal));
      for (const file of commentFiles) {
        formData.append("attachments", file);
      }

      const result = await addTicketComment(formData);

      if (!result.success) {
        setDetailFeedback({ type: "error", message: result.message });
        return;
      }

      setComment("");
      setCommentFiles([]);
      setDetailFeedback({ type: "success", message: result.message });
      await reloadDetail(detail.id);
      await refresh(false);
    } catch {
      setDetailFeedback({
        type: "error",
        message: "The comment could not be saved. Please try again.",
      });
    } finally {
      setPostingComment(false);
    }
  }

  return (
    <section className="hd-page">
      <div className="page-heading-row">
        <div>
          <div className="eyebrow">OPERATIONS / HELPDESK</div>
          <h1 className="page-title">Helpdesk Tickets</h1>
          <p className="page-subtitle">
            {canCreate
              ? "Create, assign, track and resolve employee IT support requests."
              : "Review, assign and update the status of employee IT support requests."}
          </p>
        </div>

        <div className="hd-heading-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() => void refresh()}
            disabled={loading}
          >
            ↻ Refresh
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              setFeedback(null);
              setReportFeedback(null);
              setReportOpen(true);
            }}
          >
            ⤓ Generate Report
          </button>

          {canCreate && (
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                setFeedback(null);
                setCreateFeedback(null);
                setCreateOpen(true);
              }}
            >
              + New Ticket
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`hd-alert hd-alert-${feedback.type}`}
          role={feedback.type === "error" ? "alert" : "status"}
        >
          <span>{feedback.type === "success" ? "✓" : "!"}</span>
          <span>{feedback.message}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setFeedback(null)}
          >
            ×
          </button>
        </div>
      )}

      {stats && (
        <div className="stats-grid">
          <div className="glass-card stat-card">
            <div className="stat-label">Total Tickets</div>
            <div className="stat-value">{stats.total}</div>
            <div className="stat-foot">All recorded requests</div>
          </div>

          <div className="glass-card stat-card">
            <div className="stat-label">Active Queue</div>
            <div className="stat-value warning">{stats.active}</div>
            <div className="stat-foot">
              {stats.overdue > 0 ? (
                <span className="negative">● {stats.overdue} past SLA</span>
              ) : (
                "Pending or in progress"
              )}
            </div>
          </div>

          <div className="glass-card stat-card">
            <div className="stat-label">Urgent</div>
            <div className="stat-value negative">{stats.urgent}</div>
            <div className="stat-foot">Unresolved urgent tickets</div>
          </div>

          <div className="glass-card stat-card">
            <div className="stat-label">Resolved</div>
            <div className="stat-value positive">
              {stats.RESOLVED + stats.CLOSED}
            </div>
            <div className="stat-foot">Resolved or closed</div>
          </div>
        </div>
      )}

      <div className="glass-card glass-card-inner">
        <div className="card-heading">
          <div>
            <h2 className="card-title">Ticket Queue</h2>
            <div className="card-caption">
              {filteredTickets.length} of {stats?.total ?? tickets.length} tickets
              shown{stats && stats.total > stats.loaded
                ? ` (latest ${stats.loaded} loaded)`
                : ""}
              .
            </div>
          </div>
        </div>

        <div className="user-toolbar">
          <input
            className="user-search"
            aria-label="Search tickets"
            placeholder="Search ticket number, requester, issue, branch or assignee..."
            value={search}
            onChange={event => setSearch(event.target.value)}
          />

          <select
            className="user-filter"
            aria-label="Filter by status"
            value={statusFilter}
            onChange={event => setStatusFilter(event.target.value)}
          >
            <option value="ACTIVE">Active tickets</option>
            <option value="ALL">All statuses</option>
            {statusOptions.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            className="user-filter"
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={event => setPriorityFilter(event.target.value)}
          >
            <option value="ALL">All priorities</option>
            {priorities.map(priority => (
              <option key={priority} value={priority}>
                {priorityLabels[priority]}
              </option>
            ))}
          </select>

          <select
            className="user-filter"
            aria-label="Filter by assignee"
            value={assigneeFilter}
            onChange={event => setAssigneeFilter(event.target.value)}
          >
            <option value="ALL">All assignees</option>
            <option value="UNASSIGNED">Unassigned</option>
            {(data?.technicians ?? []).map(technician => (
              <option key={technician.id} value={technician.id}>
                {technician.fullName} (
                {technician._count.assignedTickets} active)
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="empty-search">Loading tickets...</div>
        ) : filteredTickets.length === 0 ? (
          <div className="empty-search">
            {tickets.length === 0
              ? canCreate
                ? "No tickets yet. Create the first support request."
                : "No tickets have been recorded yet."
              : "No tickets match these filters."}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="ticket-table hd-table">
              <thead>
                <tr>
                  <th>TICKET</th>
                  <th>REQUESTER</th>
                  <th>CATEGORY</th>
                  <th>PRIORITY</th>
                  <th>STATUS</th>
                  <th>FIRST RESPONSE</th>
                  <th>ASSIGNEE</th>
                  <th>UPDATED</th>
                  <th />
                </tr>
              </thead>

              <tbody>
                {filteredTickets.map(ticket => {
                  const firstReply = ticket.comments[0]?.createdAt;
                  const isDone =
                    ticket.status === "RESOLVED" || ticket.status === "CLOSED";

                  return (
                  <tr
                    key={ticket.id}
                    className="hd-ticket-row"
                    tabIndex={0}
                    aria-label={`Open ticket ${ticket.ticketNumber}`}
                    onClick={() => void openTicket(ticket.id)}
                    onKeyDown={event => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        void openTicket(ticket.id);
                      }
                    }}
                  >
                    <td>
                      <div className="ticket-title">
                        {ticketSummary(ticket.title, ticket.description)}
                      </div>
                      <div className="ticket-id">
                        {ticket.ticketNumber} ·{" "}
                        {ticket._count.comments} comment
                        {ticket._count.comments === 1 ? "" : "s"}
                        {ticket._count.attachments > 0 &&
                          ` · 📎 ${ticket._count.attachments}`}
                      </div>
                    </td>
                    <td>
                      <span className="hd-requester">
                        {ticket.requesterName}
                        {ticket.branch && <small>{ticket.branch}</small>}
                      </span>
                    </td>
                    <td>
                      {ticket.category
                        ? (categoryLabels[ticket.category] ?? ticket.category)
                        : "Uncategorized"}
                    </td>
                    <td>
                      <span
                        className={`priority ${
                          priorityClasses[ticket.priority] ?? ""
                        }`}
                      >
                        {priorityLabels[ticket.priority] ?? ticket.priority}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`status-pill ${
                          statusClasses[ticket.status] ?? ""
                        }`}
                      >
                        {statusLabels[ticket.status] ?? ticket.status}
                      </span>
                      {ticket.status === "RESOLVED" && ticket.resolvedAt && (
                        <div className="ticket-id">
                          {formatDate(ticket.resolvedAt)}
                        </div>
                      )}
                      {ticket.status === "CLOSED" && ticket.closedAt && (
                        <div className="ticket-id">
                          {formatDate(ticket.closedAt)}
                        </div>
                      )}
                      {isPastSla(ticket, slaHours, now ?? 0) && (
                        <div className="ticket-id ticket-overdue">
                          ● Past {slaHours}h SLA
                        </div>
                      )}
                    </td>
                    <td>
                      {firstReply ? (
                        <span title={formatDate(firstReply)}>
                          {formatHours(hoursBetween(ticket.createdAt, firstReply))}
                        </span>
                      ) : isDone ? (
                        <span className="hd-unassigned">—</span>
                      ) : now === null ? (
                        <span className="hd-unassigned">Awaiting</span>
                      ) : (
                        <span
                          className="hd-unassigned"
                          title="No staff reply yet"
                        >
                          Awaiting · {formatHours(hoursBetween(ticket.createdAt, now))}
                        </span>
                      )}
                    </td>
                    <td>
                      {ticket.assignedTo?.fullName ?? (
                        <span className="hd-unassigned">Unassigned</span>
                      )}
                    </td>
                    <td>{formatDate(ticket.updatedAt)}</td>
                    <td>
                      <button
                        type="button"
                        className="secondary-button hd-manage-button"
                        onClick={event => {
                          event.stopPropagation();
                          void openTicket(ticket.id);
                        }}
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* REPORT MODAL */}
      {reportOpen && (
        <div
          className="um-overlay"
          onMouseDown={event => {
            if (event.target === event.currentTarget && !generatingReport) {
              setReportOpen(false);
            }
          }}
        >
          <section
            className="um-dialog hd-report-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="hd-report-title"
          >
            <div className="um-dialog-header">
              <div>
                <span className="eyebrow">HELPDESK REPORT</span>
                <h2 id="hd-report-title">Generate Report</h2>
                <p>Download a CSV of tickets for the selected period.</p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close"
                onClick={() => setReportOpen(false)}
                disabled={generatingReport}
              >
                ×
              </button>
            </div>

            {reportFeedback && (
              <div
                className={`hd-alert hd-alert-${reportFeedback.type}`}
                role={reportFeedback.type === "error" ? "alert" : "status"}
              >
                <span>{reportFeedback.type === "success" ? "✓" : "!"}</span>
                <span>{reportFeedback.message}</span>
                <button
                  type="button"
                  aria-label="Dismiss message"
                  onClick={() => setReportFeedback(null)}
                >
                  ×
                </button>
              </div>
            )}

            <form onSubmit={downloadReport}>
              <div className="um-form-grid">
                <div className="um-field">
                  <label htmlFor="hd-report-scope">Tickets</label>
                  <select
                    id="hd-report-scope"
                    value={reportScope}
                    onChange={event => setReportScope(event.target.value)}
                  >
                    <option value="ALL">All tickets</option>
                    <option value="ACTIVE">Active only</option>
                    <option value="RESOLVED">Resolved &amp; closed</option>
                  </select>
                </div>

                <div className="um-field">
                  <label htmlFor="hd-report-priority">Priority</label>
                  <select
                    id="hd-report-priority"
                    value={reportPriority}
                    onChange={event => setReportPriority(event.target.value)}
                  >
                    <option value="ALL">All priorities</option>
                    {priorities.map(priority => (
                      <option key={priority} value={priority}>
                        {priorityLabels[priority]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="um-field">
                  <label htmlFor="hd-report-from">Created from</label>
                  <input
                    id="hd-report-from"
                    type="date"
                    value={reportFrom}
                    onChange={event => setReportFrom(event.target.value)}
                  />
                </div>

                <div className="um-field">
                  <label htmlFor="hd-report-to">Created to</label>
                  <input
                    id="hd-report-to"
                    type="date"
                    value={reportTo}
                    onChange={event => setReportTo(event.target.value)}
                  />
                </div>
              </div>

              <p className="hd-report-note">
                Includes requester details, department, category, priority,
                status, assignee, and the creation, resolution and closure
                timestamps.
              </p>

              <div className="um-dialog-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setReportOpen(false)}
                  disabled={generatingReport}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={generatingReport}
                >
                  {generatingReport ? "Generating..." : "Download CSV"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* CREATE TICKET MODAL */}
      {createOpen && (
        <div
          className="um-overlay"
          onMouseDown={event => {
            if (event.target === event.currentTarget && !creating) {
              setCreateOpen(false);
            }
          }}
        >
          <section
            className="um-dialog hd-create-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="hd-create-title"
          >
            <div className="um-dialog-header">
              <div>
                <span className="eyebrow">NEW SUPPORT REQUEST</span>
                <h2 id="hd-create-title">Create Ticket</h2>
                <p>Record an employee IT support request.</p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close"
                onClick={() => setCreateOpen(false)}
                disabled={creating}
              >
                ×
              </button>
            </div>

            {createFeedback && (
              <div
                className={`hd-alert hd-alert-${createFeedback.type}`}
                role={createFeedback.type === "error" ? "alert" : "status"}
              >
                <span>{createFeedback.type === "success" ? "✓" : "!"}</span>
                <span>{createFeedback.message}</span>
                <button
                  type="button"
                  aria-label="Dismiss message"
                  onClick={() => setCreateFeedback(null)}
                >
                  ×
                </button>
              </div>
            )}

            <form onSubmit={submitCreate}>
              <div className="um-form-grid">
                <div className="um-field">
                  <label htmlFor="hd-requester">Requester Name *</label>
                  <input
                    id="hd-requester"
                    required
                    minLength={2}
                    maxLength={120}
                    placeholder="Employee full name"
                    value={draft.requesterName}
                    onChange={event =>
                      updateDraft("requesterName", event.target.value)
                    }
                  />
                </div>

                <div className="um-field">
                  <label htmlFor="hd-email">Email *</label>
                  <input
                    id="hd-email"
                    type="email"
                    required
                    maxLength={190}
                    placeholder="employee@company.com"
                    value={draft.requesterEmail}
                    onChange={event =>
                      updateDraft("requesterEmail", event.target.value)
                    }
                  />
                </div>

                <div className="um-field">
                  <label htmlFor="hd-phone">Phone *</label>
                  <input
                    id="hd-phone"
                    required
                    minLength={5}
                    maxLength={40}
                    placeholder="Contact number"
                    value={draft.requesterPhone}
                    onChange={event =>
                      updateDraft("requesterPhone", event.target.value)
                    }
                  />
                </div>

                <div className="um-field">
                  <label htmlFor="hd-department">Department *</label>
                  <select
                    id="hd-department"
                    required
                    value={draft.departmentId}
                    onChange={event =>
                      updateDraft("departmentId", event.target.value)
                    }
                  >
                    <option value="">Select a department</option>
                    {(data?.departments ?? []).map(department => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="um-field">
                  <label htmlFor="hd-branch">Branch *</label>
                  <select
                    id="hd-branch"
                    required
                    value={draft.branch}
                    onChange={event => updateDraft("branch", event.target.value)}
                  >
                    <option value="">Select a branch</option>
                    {TICKET_BRANCHES.map(branch => (
                      <option key={branch} value={branch}>
                        {branch}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="um-field">
                  <label htmlFor="hd-anydesk">AnyDesk Address</label>
                  <input
                    id="hd-anydesk"
                    maxLength={120}
                    placeholder="Optional, for remote support"
                    value={draft.anydeskAddress}
                    onChange={event =>
                      updateDraft("anydeskAddress", event.target.value)
                    }
                  />
                </div>

                <div className="um-field um-field-wide">
                  <label htmlFor="hd-description">Description *</label>
                  <textarea
                    id="hd-description"
                    className="hd-textarea"
                    required
                    minLength={5}
                    maxLength={4000}
                    rows={5}
                    placeholder="Describe the problem, affected system and any error messages."
                    value={draft.description}
                    onChange={event =>
                      updateDraft("description", event.target.value)
                    }
                  />
                </div>
              </div>

              <div className="um-dialog-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setCreateOpen(false)}
                  disabled={creating}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={creating}
                >
                  {creating ? "Creating..." : "Create Ticket"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* TICKET DETAIL MODAL */}
      {detailOpen && (
        <div
          className="um-overlay"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeDetail();
          }}
        >
          <section
            className="um-dialog hd-detail-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="hd-detail-title"
          >
            {detailLoading || !detail ? (
              <div className="empty-search">Loading ticket details...</div>
            ) : (
              <>
                <div className="um-dialog-header">
                  <div>
                    <span className="eyebrow">{detail.ticketNumber}</span>
                    <h2 id="hd-detail-title">
                      {ticketSummary(detail.title, detail.description, 110)}
                    </h2>
                    <p>
                      {detail.category
                        ? (categoryLabels[detail.category] ?? detail.category)
                        : "Uncategorized"}{" "}
                      · Opened {formatDate(detail.createdAt)}
                      {detail.comments[0]
                        ? ` · First response ${formatHours(
                            hoursBetween(
                              detail.createdAt,
                              detail.comments[0].createdAt
                            )
                          )}`
                        : detail.status === "RESOLVED" ||
                            detail.status === "CLOSED"
                          ? ""
                          : " · Awaiting first response"}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Close"
                    onClick={closeDetail}
                  >
                    ×
                  </button>
                </div>

                {detailFeedback && (
                  <div
                    className={`hd-alert hd-alert-${detailFeedback.type}`}
                    role={detailFeedback.type === "error" ? "alert" : "status"}
                  >
                    <span>{detailFeedback.type === "success" ? "✓" : "!"}</span>
                    <span>{detailFeedback.message}</span>
                    <button
                      type="button"
                      aria-label="Dismiss message"
                      onClick={() => setDetailFeedback(null)}
                    >
                      ×
                    </button>
                  </div>
                )}

                <div className="hd-detail-summary">
                  <div>
                    <span>Requester</span>
                    <strong>{detail.requesterName}</strong>
                  </div>
                  <div>
                    <span>Branch</span>
                    <strong>{detail.branch ?? "—"}</strong>
                  </div>
                  <div>
                    <span>Email</span>
                    <strong>{detail.requesterEmail ?? "—"}</strong>
                  </div>
                  <div>
                    <span>Phone</span>
                    <strong>{detail.requesterPhone ?? "—"}</strong>
                  </div>
                  <div>
                    <span>Department</span>
                    <strong>{detail.department?.name ?? "—"}</strong>
                  </div>
                  <div>
                    <span>AnyDesk Address</span>
                    <strong>{detail.anydeskAddress ?? "—"}</strong>
                  </div>
                  <div>
                    <span>Status</span>
                    <strong>
                      <span
                        className={`status-pill ${
                          statusClasses[detail.status] ?? ""
                        }`}
                      >
                        {statusLabels[detail.status] ?? detail.status}
                      </span>
                    </strong>
                  </div>
                  <div>
                    <span>Resolved At</span>
                    <strong>{formatDate(detail.resolvedAt)}</strong>
                  </div>
                  <div>
                    <span>Closed At</span>
                    <strong>{formatDate(detail.closedAt)}</strong>
                  </div>
                </div>

                <div className="hd-description">
                  <span className="hd-section-label">DESCRIPTION</span>
                  <p>{detail.description}</p>
                </div>

                {detail.attachments.length > 0 && (
                  <div className="hd-attachments">
                    <span className="hd-section-label">ATTACHMENTS</span>
                    <ul className="attachment-list">
                      {detail.attachments.map(file => (
                        <li key={file.id}>
                          <a
                            href={`/api/ticket-attachments/${file.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="attachment-link"
                          >
                            {file.mimeType.startsWith("image/") ? (
                              // Cookies authenticate this request, so the
                              // thumbnail can use the protected route directly.
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={`/api/ticket-attachments/${file.id}`}
                                alt={file.fileName}
                                loading="lazy"
                                className="attachment-thumb"
                              />
                            ) : (
                              <span className="attachment-icon">▤</span>
                            )}
                            <span>
                              <strong>{file.fileName}</strong>
                              <small>
                                {formatFileSize(file.sizeBytes)}
                                {file.uploadedBy
                                  ? ` · ${file.uploadedBy.fullName}`
                                  : ""}
                              </small>
                            </span>
                            <span className="attachment-download">↧</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="um-form-grid hd-controls">
                  <div className="um-field">
                    <label htmlFor="hd-detail-status">Status</label>
                    <select
                      id="hd-detail-status"
                      value={detailStatus}
                      onChange={event => setDetailStatus(event.target.value)}
                    >
                      {!statusOptions.some(
                        option => option.value === detailStatus
                      ) && (
                        <option value={detailStatus}>
                          {statusLabels[detailStatus] ?? detailStatus}
                        </option>
                      )}
                      {statusOptions.map(option => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="um-field">
                    <label htmlFor="hd-detail-category">Category</label>
                    <select
                      id="hd-detail-category"
                      value={detailCategory}
                      onChange={event => setDetailCategory(event.target.value)}
                    >
                      <option value="">Uncategorized</option>
                      {categories.map(category => (
                        <option key={category} value={category}>
                          {categoryLabels[category]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="um-field">
                    <label htmlFor="hd-detail-priority">Priority</label>
                    <select
                      id="hd-detail-priority"
                      value={detailPriority}
                      onChange={event => setDetailPriority(event.target.value)}
                    >
                      {priorities.map(priority => (
                        <option key={priority} value={priority}>
                          {priorityLabels[priority]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="um-field">
                    <label htmlFor="hd-detail-assignee">Assigned Technician</label>
                    <select
                      id="hd-detail-assignee"
                      value={detailAssignee}
                      onChange={event => setDetailAssignee(event.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {(data?.technicians ?? []).map(technician => (
                        <option key={technician.id} value={technician.id}>
                          {technician.fullName}
                          {technician.helpdeskRole === "MANAGER"
                            ? " (Manager)"
                            : ""}{" "}
                          — {technician._count.assignedTickets} active
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="um-dialog-actions hd-detail-actions">
                  <span className="hd-updated">
                    Last updated {formatDate(detail.updatedAt)}
                  </span>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => void saveDetail()}
                    disabled={savingDetail}
                  >
                    {savingDetail ? "Saving..." : "Save Changes"}
                  </button>
                </div>

                <div className="hd-comments">
                  <div className="hd-comments-heading">
                    <h3>Comments &amp; Activity</h3>
                    <span>{detail.comments.length}</span>
                  </div>

                  {detail.comments.length === 0 ? (
                    <div className="empty-search hd-comments-empty">
                      No comments yet.
                    </div>
                  ) : (
                    <div className="hd-comment-list">
                      {detail.comments.map(entry => (
                        <article className="hd-comment" key={entry.id}>
                          <div className="hd-comment-top">
                            <strong>{entry.authorName}</strong>
                            <span>
                              {entry.isInternal ? "Internal" : "Public"} ·{" "}
                              {formatDate(entry.createdAt)}
                            </span>
                          </div>
                          <p>{entry.body}</p>
                        </article>
                      ))}
                    </div>
                  )}

                  <form className="hd-comment-form" onSubmit={submitComment}>
                    <textarea
                      className="hd-textarea"
                      aria-label="New comment"
                      required
                      maxLength={4000}
                      rows={3}
                      placeholder="Add an update, troubleshooting note or resolution..."
                      value={comment}
                      onChange={event => setComment(event.target.value)}
                    />

                    <div className="hd-comment-files">
                      <label className="secondary-button attachment-picker">
                        <span>📎 Attach files</span>
                        <input
                          type="file"
                          multiple
                          accept={ATTACHMENT_ACCEPT}
                          onChange={event => {
                            const selected = Array.from(
                              event.target.files ?? []
                            );
                            setCommentFiles(
                              selected.slice(0, MAX_ATTACHMENTS_PER_UPLOAD)
                            );
                          }}
                        />
                      </label>
                      {commentFiles.map(file => (
                        <span
                          className="attachment-chip"
                          key={`${file.name}-${file.size}`}
                        >
                          {file.name} ({formatFileSize(file.size)})
                          <button
                            type="button"
                            aria-label={`Remove ${file.name}`}
                            onClick={() =>
                              setCommentFiles(current =>
                                current.filter(item => item !== file)
                              )
                            }
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>

                    <div className="hd-comment-actions">
                      <label className="hd-checkbox">
                        <input
                          type="checkbox"
                          checked={commentInternal}
                          onChange={event =>
                            setCommentInternal(event.target.checked)
                          }
                        />
                        <span>Internal note</span>
                      </label>

                      <button
                        type="submit"
                        className="secondary-button"
                        disabled={postingComment || !comment.trim()}
                      >
                        {postingComment ? "Posting..." : "Add Comment"}
                      </button>
                    </div>
                  </form>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
