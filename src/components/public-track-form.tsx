"use client";

import { useState } from "react";
import Link from "next/link";
import { trackPublicTicket } from "@/lib/public-ticket-actions";
import { formatFileSize } from "@/lib/attachment-constants";

type TrackedTicket = Extract<
  Awaited<ReturnType<typeof trackPublicTicket>>,
  { success: true }
>["ticket"];

const statusDisplay: Record<
  string,
  { label: string; className: string }
> = {
  PENDING: { label: "Pending", className: "status-pending" },
  OPEN: { label: "Pending", className: "status-pending" },
  IN_PROGRESS: { label: "In Progress", className: "status-progress" },
  ASSIGNED: { label: "In Progress", className: "status-progress" },
  RESOLVED: { label: "Resolved / Closed", className: "status-resolved" },
  CLOSED: { label: "Resolved / Closed", className: "status-resolved" },
};

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : "—";
}

function stepIndex(status: string) {
  if (status === "RESOLVED" || status === "CLOSED") return 2;
  if (status === "IN_PROGRESS" || status === "ASSIGNED") return 1;
  return 0;
}

export default function PublicTrackForm() {
  const [ticketNumber, setTicketNumber] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<TrackedTicket | null>(null);
  const [trackedEmail, setTrackedEmail] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (busy) return;

    setBusy(true);
    setError(null);
    setTicket(null);

    try {
      const result = await trackPublicTicket({ ticketNumber, email });

      if (!result.success) {
        setError(result.message);
        return;
      }

      setTrackedEmail(email);
      setTicket(result.ticket);
    } catch {
      setError("The ticket could not be looked up. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const status = ticket
    ? statusDisplay[ticket.status] ?? {
        label: ticket.status,
        className: "",
      }
    : null;
  const currentStep = ticket ? stepIndex(ticket.status) : 0;

  return (
    <>
      <form className="public-track-form" onSubmit={handleSubmit}>
        <label>
          <span>Ticket reference</span>
          <input
            required
            minLength={3}
            maxLength={40}
            placeholder="TKT-2026-0001"
            value={ticketNumber}
            onChange={event => setTicketNumber(event.target.value)}
          />
        </label>

        <label>
          <span>Email used on the request</span>
          <input
            type="email"
            required
            maxLength={190}
            placeholder="you@bugemco.com"
            value={email}
            onChange={event => setEmail(event.target.value)}
          />
        </label>

        <button
          type="submit"
          className="primary-button"
          disabled={busy || !ticketNumber.trim() || !email.trim()}
        >
          {busy ? "Checking..." : "Track Ticket"}
        </button>
      </form>

      {error && (
        <div className="hd-alert hd-alert-error public-track-alert">
          <span>!</span>
          <span>{error}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setError(null)}
          >
            ×
          </button>
        </div>
      )}

      {ticket && status && (
        <article className="public-track-result">
          <header className="public-track-result-head">
            <div>
              <span className="eyebrow">TRACKING / {ticket.ticketNumber}</span>
              <h2>{status.label}</h2>
              <p>
                {ticket.department?.name ?? "ICT Support"} · Submitted{" "}
                {formatDate(ticket.createdAt)}
              </p>
            </div>
            <span className={`status-pill ${status.className}`}>
              {status.label}
            </span>
          </header>

          <div className="public-track-progress">
            {["Received", "In Progress", "Resolved"].map((step, index) => (
              <div
                key={step}
                className={`public-track-step ${
                  index <= currentStep ? "is-done" : ""
                }`}
              >
                <span className="public-track-dot" />
                <span>{step}</span>
              </div>
            ))}
          </div>

          <dl className="public-track-details">
            <div>
              <dt>Branch</dt>
              <dd>{ticket.branch ?? "—"}</dd>
            </div>
            <div>
              <dt>Department</dt>
              <dd>{ticket.department?.name ?? "—"}</dd>
            </div>
            <div>
              <dt>Assigned technician</dt>
              <dd>{ticket.assignedTo?.fullName ?? "Not assigned yet"}</dd>
            </div>
            <div>
              <dt>Last updated</dt>
              <dd>{formatDate(ticket.updatedAt)}</dd>
            </div>
            {ticket.resolvedAt && (
              <div>
                <dt>Resolved</dt>
                <dd>{formatDate(ticket.resolvedAt)}</dd>
              </div>
            )}
          </dl>

          <div className="public-track-description">
            <span className="hd-section-label">YOUR REQUEST</span>
            <p>{ticket.description}</p>
          </div>

          {ticket.attachments.length > 0 && (
            <div className="public-track-updates">
              <span className="hd-section-label">ATTACHMENTS</span>
              <ul className="attachment-list">
                {ticket.attachments.map(file => (
                  <li key={file.id}>
                    <a
                      className="attachment-link"
                      href={`/api/ticket-attachments/${file.id}?ticket=${encodeURIComponent(
                        ticket.ticketNumber
                      )}&email=${encodeURIComponent(trackedEmail)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <span className="attachment-icon">
                        {file.mimeType.startsWith("image/") ? "▣" : "▤"}
                      </span>
                      <span>
                        <strong>{file.fileName}</strong>
                        <small>{formatFileSize(file.sizeBytes)}</small>
                      </span>
                      <span className="attachment-download">↧</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {ticket.comments.length > 0 && (
            <div className="public-track-updates">
              <span className="hd-section-label">UPDATES FROM ICT</span>
              {ticket.comments.map((comment, index) => (
                <div className="public-track-update" key={index}>
                  <strong>{comment.authorName}</strong>
                  <small>{formatDate(comment.createdAt)}</small>
                  <p>{comment.body}</p>
                </div>
              ))}
            </div>
          )}

          <p className="public-track-foot">
            Need to report another issue?{" "}
            <Link href="/request">Submit a new request</Link>
          </p>
        </article>
      )}
    </>
  );
}
