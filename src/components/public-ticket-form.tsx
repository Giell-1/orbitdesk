"use client";

import { useState } from "react";
import Link from "next/link";
import { submitPublicTicket } from "@/lib/public-ticket-actions";
import {
  ATTACHMENT_ACCEPT,
  MAX_ATTACHMENTS_PER_UPLOAD,
  formatFileSize,
} from "@/lib/attachment-constants";

type Department = { id: string; name: string };

type Draft = {
  requesterName: string;
  requesterEmail: string;
  requesterPhone: string;
  departmentId: string;
  branch: string;
  anydeskAddress: string;
  description: string;
};

const emptyDraft: Draft = {
  requesterName: "",
  requesterEmail: "",
  requesterPhone: "",
  departmentId: "",
  branch: "",
  anydeskAddress: "",
  description: "",
};

export default function PublicTicketForm({
  departments,
  branches,
}: {
  departments: Department[];
  branches: readonly string[];
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    ticketNumber: string;
    submittedAt: string;
    attachmentCount: number;
  } | null>(null);

  function updateDraft<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft(current => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (busy) return;

    setBusy(true);
    setError(null);

    try {
      const formData = new FormData();
      for (const [key, value] of Object.entries(draft)) {
        formData.set(key, value);
      }
      for (const file of files) {
        formData.append("attachments", file);
      }

      const result = await submitPublicTicket(formData);

      if (!result.success) {
        setError(result.message);
        return;
      }

      // Close the popup and show the confirmation with the captured date/time.
      setOpen(false);
      setDraft(emptyDraft);
      setFiles([]);
      setReceipt({
        ticketNumber: result.ticketNumber,
        submittedAt: result.submittedAt,
        attachmentCount: result.attachmentCount,
      });
    } catch {
      setError("The ticket could not be submitted. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="public-request-actions">
        <button
          type="button"
          className="primary-button"
          onClick={() => {
            setError(null);
            setReceipt(null);
            setOpen(true);
          }}
        >
          Submit a support request
        </button>
      </div>

      {receipt && (
        <div
          className="hd-alert hd-alert-success public-ticket-receipt"
          role="status"
        >
          <span>✓</span>
          <span>
            <strong>Ticket submitted</strong>
            <small>
              Reference {receipt.ticketNumber} · Submitted{" "}
              {new Date(receipt.submittedAt).toLocaleString()}
              {receipt.attachmentCount > 0
                ? ` · ${receipt.attachmentCount} attachment${
                    receipt.attachmentCount === 1 ? "" : "s"
                  }`
                : ""}
            </small>
            <Link href="/track" className="public-track-link">
              Track this ticket →
            </Link>
          </span>
          <button
            type="button"
            aria-label="Dismiss confirmation"
            onClick={() => setReceipt(null)}
          >
            ×
          </button>
        </div>
      )}

      {open && (
        <div
          className="um-overlay"
          onMouseDown={event => {
            if (event.target === event.currentTarget && !busy) {
              setOpen(false);
            }
          }}
        >
          <section
            className="um-dialog hd-create-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="public-ticket-title"
          >
            <div className="um-dialog-header">
              <div>
                <span className="eyebrow">HELPDESK / NEW REQUEST</span>
                <h2 id="public-ticket-title">Submit a Support Ticket</h2>
                <p>
                  No account needed. All fields are required except AnyDesk
                  address.
                </p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close"
                onClick={() => setOpen(false)}
                disabled={busy}
              >
                ×
              </button>
            </div>

            {error && (
              <div className="hd-alert hd-alert-error" role="alert">
                <span>!</span>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="um-form-grid">
                <div className="um-field">
                  <label htmlFor="public-name">Full Name *</label>
                  <input
                    id="public-name"
                    required
                    minLength={2}
                    maxLength={120}
                    placeholder="Your full name"
                    value={draft.requesterName}
                    onChange={event =>
                      updateDraft("requesterName", event.target.value)
                    }
                  />
                </div>

                <div className="um-field">
                  <label htmlFor="public-email">Email *</label>
                  <input
                    id="public-email"
                    type="email"
                    required
                    maxLength={190}
                    placeholder="you@bugemco.com"
                    value={draft.requesterEmail}
                    onChange={event =>
                      updateDraft("requesterEmail", event.target.value)
                    }
                  />
                </div>

                <div className="um-field">
                  <label htmlFor="public-phone">Phone *</label>
                  <input
                    id="public-phone"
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
                  <label htmlFor="public-department">Department *</label>
                  <select
                    id="public-department"
                    required
                    value={draft.departmentId}
                    onChange={event =>
                      updateDraft("departmentId", event.target.value)
                    }
                  >
                    <option value="">Select your department</option>
                    {departments.map(department => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="um-field">
                  <label htmlFor="public-branch">Branch *</label>
                  <select
                    id="public-branch"
                    required
                    value={draft.branch}
                    onChange={event =>
                      updateDraft("branch", event.target.value)
                    }
                  >
                    <option value="">Select your branch</option>
                    {branches.map(branch => (
                      <option key={branch} value={branch}>
                        {branch}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="um-field">
                  <label htmlFor="public-anydesk">AnyDesk Address</label>
                  <input
                    id="public-anydesk"
                    maxLength={120}
                    placeholder="Optional, for remote support"
                    value={draft.anydeskAddress}
                    onChange={event =>
                      updateDraft("anydeskAddress", event.target.value)
                    }
                  />
                </div>

                <div className="um-field um-field-wide">
                  <label htmlFor="public-attachments">
                    Attachments (optional)
                  </label>
                  <input
                    id="public-attachments"
                    type="file"
                    multiple
                    accept={ATTACHMENT_ACCEPT}
                    className="attachment-input"
                    onChange={event => {
                      const selected = Array.from(event.target.files ?? []);
                      setFiles(selected.slice(0, MAX_ATTACHMENTS_PER_UPLOAD));
                    }}
                  />
                  <small className="attachment-hint">
                    Up to {MAX_ATTACHMENTS_PER_UPLOAD} files, 5 MB each —
                    screenshots, PDFs, logs or documents.
                  </small>
                  {files.length > 0 && (
                    <ul className="attachment-selected">
                      {files.map(file => (
                        <li key={`${file.name}-${file.size}`}>
                          <span>{file.name}</span>
                          <small>{formatFileSize(file.size)}</small>
                          <button
                            type="button"
                            aria-label={`Remove ${file.name}`}
                            onClick={() =>
                              setFiles(current =>
                                current.filter(item => item !== file)
                              )
                            }
                          >
                            ×
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="um-field um-field-wide">
                  <label htmlFor="public-description">Describe the Issue *</label>
                  <textarea
                    id="public-description"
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

              <p className="hd-report-note">
                Category and priority are set by ICT after the request is
                reviewed.
              </p>

              <div className="um-dialog-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setOpen(false)}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={busy}
                >
                  {busy ? "Submitting..." : "Submit Ticket"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
