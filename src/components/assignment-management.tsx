"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  assignAssetToEmployeeAction,
  transferAssetToEmployeeAction,
  returnAssetToInventoryAction,
  replaceAssignedAssetAction,
} from "@/lib/assignment-actions";

type EmployeeOption = {
  id: string;
  fullName: string;
  employeeId: string | null;
  branch: string | null;
  departmentName: string | null;
};

type AssetOption = {
  id: string;
  assetTag: string;
  name: string;
  branch: string | null;
  categoryName: string;
};

type AssignmentItem = {
  id: string;
  assignedAt: string;
  notes: string | null;
  asset: {
    id: string;
    assetTag: string;
    name: string;
    branch: string | null;
    status: string;
  };
  employee: EmployeeOption | null;
  legacyCustodianName: string | null;
  assignedByName: string;
};

type TransferItem = {
  id: string;
  assetTag: string;
  assetName: string;
  fromName: string;
  toName: string;
  transferredByName: string;
  reason: string | null;
  transferredAt: string;
};

type ReturnedItem = {
  id: string;
  assetTag: string;
  assetName: string;
  employeeName: string;
  assignedAt: string;
  returnedAt: string | null;
  assignedByName: string;
  notes: string | null;
};

type Props = {
  activeAssignments: AssignmentItem[];
  availableAssets: AssetOption[];
  activeEmployees: EmployeeOption[];
  transfers: TransferItem[];
  returnedAssignments: ReturnedItem[];
  canManageTransfers?: boolean;
};

type ActionResponse =
  | { success: true; message: string; recordId: string }
  | { success: false; code: string; field: string; message: string };

type ActionFunction = (formData: FormData) => Promise<ActionResponse>;
type ModalState =
  | { kind: "assign"; assetId?: string }
  | { kind: "transfer"; assetId?: string }
  | { kind: "return"; assetId?: string }
  | { kind: "replace"; assetId?: string }
  | null;

type Tab = "current" | "assign" | "transfers" | "history";

function dateLabel(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function employeeLabel(employee: EmployeeOption | null, legacyName: string | null) {
  return employee?.fullName ?? legacyName ?? "Unknown custodian";
}

function filterText(value: string, query: string) {
  return value.toLowerCase().includes(query.trim().toLowerCase());
}

export default function AssignmentManagement({
  activeAssignments,
  availableAssets,
  activeEmployees,
  transfers,
  returnedAssignments,
  canManageTransfers = true,
}: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("current");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<ModalState>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<{ field: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reviewValues, setReviewValues] = useState<Record<string, string> | null>(null);

  const filteredAssignments = useMemo(
    () => activeAssignments.filter(item =>
      filterText(
        `${item.asset.assetTag} ${item.asset.name} ${employeeLabel(item.employee, item.legacyCustodianName)} ${item.asset.branch ?? ""}`,
        query
      )
    ),
    [activeAssignments, query]
  );

  const filteredAvailable = useMemo(
    () => availableAssets.filter(item =>
      filterText(`${item.assetTag} ${item.name} ${item.branch ?? ""} ${item.categoryName}`, query)
    ),
    [availableAssets, query]
  );

  const filteredTransfers = useMemo(
    () => transfers.filter(item =>
      filterText(`${item.assetTag} ${item.assetName} ${item.fromName} ${item.toName} ${item.reason ?? ""}`, query)
    ),
    [transfers, query]
  );

  const filteredReturns = useMemo(
    () => returnedAssignments.filter(item =>
      filterText(`${item.assetTag} ${item.assetName} ${item.employeeName} ${item.notes ?? ""}`, query)
    ),
    [returnedAssignments, query]
  );

  function openModal(next: Exclude<ModalState, null>) {
    setNotice(null);
    setFormError(null);
    setReviewValues(null);
    setModal(next);
  }

  function closeModal() {
    if (busy) return;
    setModal(null);
    setFormError(null);
    setReviewValues(null);
  }

  function prepareReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    const values: Record<string, string> = {};
    new FormData(form).forEach((value, key) => {
      if (typeof value === "string") values[key] = value;
    });
    setReviewValues(values);
    setFormError(null);
  }

  async function confirmSubmission() {
    if (!modal || !reviewValues) return;

    const formData = new FormData();
    Object.entries(reviewValues).forEach(([key, value]) => formData.set(key, value));
    const action: ActionFunction = modal.kind === "assign"
      ? assignAssetToEmployeeAction
      : modal.kind === "transfer"
        ? transferAssetToEmployeeAction
        : modal.kind === "return"
          ? returnAssetToInventoryAction
          : replaceAssignedAssetAction;

    setBusy(true);
    setFormError(null);
    setNotice(null);

    try {
      const result = await action(formData);
      if (!result.success) {
        setFormError({ field: result.field, message: result.message });
        return;
      }

      setModal(null);
      setReviewValues(null);
      setNotice(result.message);
      setQuery("");
      router.refresh();
    } catch (error) {
      console.error("OrbitDesk assignment request failed:", error);
      setFormError({
        field: "Request",
        message: "The request could not be completed. No success was reported. Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  function reviewValue(key: string) {
    return reviewValues?.[key] ?? "";
  }

  const tabItems: { id: Tab; label: string; count: number }[] = [
    { id: "current", label: "Current Assignments", count: activeAssignments.length },
    { id: "assign", label: "Assign Asset", count: availableAssets.length },
    { id: "transfers", label: "Transfers", count: transfers.length },
    { id: "history", label: "History", count: returnedAssignments.length },
  ];

  return (
    <div className="assignment-page">
      <div className="inventory-heading assignment-page-heading">
        <div>
          <div className="inventory-eyebrow">ORBITDESK / OPERATIONS / ACCOUNTABILITY</div>
          <h1>Assignments <span>&amp; Transfers</span></h1>
          <p>Manage equipment custody, employee transfers, and returns with a traceable history.</p>
        </div>
        <div className="assignment-heading-actions">
          <a href="/workspace" className="inventory-secondary-button assignment-back-button">
            <span aria-hidden="true">←</span> Back to Dashboard
          </a>
        </div>
      </div>

      <section className="assignment-summary-grid">
        <article className="inventory-stat">
          <span className="inventory-stat-icon">↗</span>
          <small>Active Assignments</small>
          <strong>{activeAssignments.length.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Assets currently issued</span>
        </article>
        <article className="inventory-stat">
          <span className="inventory-stat-icon">▦</span>
          <small>Available Assets</small>
          <strong>{availableAssets.length.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Ready to assign</span>
        </article>
        <article className="inventory-stat">
          <span className="inventory-stat-icon">⇄</span>
          <small>Recorded Transfers</small>
          <strong>{transfers.length.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Transfer transactions</span>
        </article>
        <article className="inventory-stat">
          <span className="inventory-stat-icon">↩</span>
          <small>Returned Assignments</small>
          <strong>{returnedAssignments.length.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Closed custody records</span>
        </article>
      </section>

      {notice && <div className="inventory-alert inventory-success" role="status">{notice}</div>}

      <section className="assignment-workspace">
        <div className="assignment-tabs" role="tablist" aria-label="Assignment sections">
          {tabItems.map(item => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`assignment-tab ${tab === item.id ? "is-active" : ""}`}
              onClick={() => { setTab(item.id); setQuery(""); setNotice(null); }}
            >
              <span>{item.label}</span>
              <small>{item.count}</small>
            </button>
          ))}
        </div>

        <div className="assignment-toolbar">
          <label className="assignment-search">
            <span aria-hidden="true">⌕</span>
            <input
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder={tab === "assign" ? "Search available assets..." : "Search assets or employees..."}
              aria-label="Search assignments"
            />
          </label>
          {tab === "assign" && (
            <span className="assignment-toolbar-note">Only available assets and active employees can be selected.</span>
          )}
          {tab === "transfers" && activeAssignments.length > 0 && canManageTransfers && (
            <button type="button" className="inventory-primary-button" onClick={() => openModal({ kind: "transfer" })}>
              + Transfer Asset
            </button>
          )}
        </div>

        {tab === "current" && (
          <div className="inventory-table-wrap">
            {filteredAssignments.length === 0 ? (
              <div className="inventory-empty">
                <span>↗</span>
                <h3>{query ? "No matching assignments" : "No current assignments"}</h3>
                <p>{query ? "Try another asset tag, asset name, branch, or employee." : "Assets assigned to employees will appear here."}</p>
                {!query && availableAssets.length > 0 && (
                  <button type="button" className="inventory-primary-button" onClick={() => setTab("assign")}>Assign an Asset</button>
                )}
              </div>
            ) : (
              <table className="inventory-table assignment-table">
                <thead><tr><th>Asset</th><th>Current Custodian</th><th>Department / Branch</th><th>Assigned Date</th><th>Assigned By</th><th>Actions</th></tr></thead>
                <tbody>
                  {filteredAssignments.map(item => (
                    <tr key={item.id}>
                      <td><strong>{item.asset.name}</strong><small>{item.asset.assetTag}</small></td>
                      <td><strong>{employeeLabel(item.employee, item.legacyCustodianName)}</strong>{!item.employee && <small>Legacy account record</small>}</td>
                      <td>{item.employee?.departmentName ?? "—"}<small>{item.employee?.branch ?? item.asset.branch ?? "—"}</small></td>
                      <td>{dateLabel(item.assignedAt)}</td>
                      <td>{item.assignedByName}</td>
                      <td><div className="assignment-row-actions">
                        {canManageTransfers && (
                          <>
                            <button type="button" className="inventory-secondary-button" onClick={() => openModal({ kind: "transfer", assetId: item.asset.id })}>Transfer</button>
                            <button type="button" className="assignment-replace-button" onClick={() => openModal({ kind: "replace", assetId: item.asset.id })}>Replace</button>
                          </>
                        )}
                        <button type="button" className="assignment-return-button" onClick={() => openModal({ kind: "return", assetId: item.asset.id })}>Return</button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === "assign" && (
          <div className="inventory-table-wrap">
            {filteredAvailable.length === 0 ? (
              <div className="inventory-empty"><span>▦</span><h3>{query ? "No matching available assets" : "No assets ready for assignment"}</h3><p>{query ? "Try a different search." : "Register an asset or return an assigned unit to make it available."}</p><a className="inventory-secondary-button" href="/assets">Open Asset Inventory</a></div>
            ) : (
              <table className="inventory-table assignment-table">
                <thead><tr><th>Asset</th><th>Category</th><th>Branch</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {filteredAvailable.map(asset => (
                    <tr key={asset.id}>
                      <td><strong>{asset.name}</strong><small>{asset.assetTag}</small></td>
                      <td>{asset.categoryName}</td>
                      <td>{asset.branch ?? "—"}</td>
                      <td><span className="inventory-status status-available">AVAILABLE</span></td>
                      <td><button type="button" className="inventory-primary-button" onClick={() => openModal({ kind: "assign", assetId: asset.id })}>Assign to Employee</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === "transfers" && (
          <div className="inventory-table-wrap">
            {filteredTransfers.length === 0 ? (
              <div className="inventory-empty"><span>⇄</span><h3>{query ? "No matching transfers" : "No transfers recorded yet"}</h3><p>Completed employee-to-employee transfers will be listed here.</p></div>
            ) : (
              <table className="inventory-table assignment-table">
                <thead><tr><th>Asset</th><th>Previous Custodian</th><th>New Custodian</th><th>Reason</th><th>Transferred Date</th><th>Processed By</th></tr></thead>
                <tbody>
                  {filteredTransfers.map(item => (
                    <tr key={item.id}>
                      <td><strong>{item.assetName}</strong><small>{item.assetTag}</small></td>
                      <td>{item.fromName}</td>
                      <td>{item.toName}</td>
                      <td>{item.reason || "—"}</td>
                      <td>{dateLabel(item.transferredAt)}</td>
                      <td>{item.transferredByName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === "history" && (
          <div className="assignment-history-stack">
            <section>
              <div className="assignment-subheading"><div><h3>Returned Assets</h3><p>Previous assignments that have been closed.</p></div><span>{returnedAssignments.length} records</span></div>
              <div className="inventory-table-wrap">
                {filteredReturns.length === 0 ? (
                  <div className="inventory-empty assignment-empty-compact"><h3>{query ? "No matching return records" : "No returned assignments yet"}</h3><p>Returned assets will appear here after a return is processed.</p></div>
                ) : (
                  <table className="inventory-table assignment-table">
                    <thead><tr><th>Asset</th><th>Previous Custodian</th><th>Assigned</th><th>Returned</th><th>Originally Assigned By</th><th>Return Notes</th></tr></thead>
                    <tbody>{filteredReturns.map(item => <tr key={item.id}><td><strong>{item.assetName}</strong><small>{item.assetTag}</small></td><td>{item.employeeName}</td><td>{dateLabel(item.assignedAt)}</td><td>{dateLabel(item.returnedAt)}</td><td>{item.assignedByName}</td><td>{item.notes || "—"}</td></tr>)}</tbody>
                  </table>
                )}
              </div>
            </section>
            <section>
              <div className="assignment-subheading"><div><h3>Transfer History</h3><p>Custody changes recorded for each asset.</p></div><span>{transfers.length} records</span></div>
              <div className="inventory-table-wrap">
                {filteredTransfers.length === 0 ? (
                  <div className="inventory-empty assignment-empty-compact"><h3>{query ? "No matching transfer records" : "No transfers recorded yet"}</h3><p>Completed transfers will appear here.</p></div>
                ) : (
                  <table className="inventory-table assignment-table">
                    <thead><tr><th>Asset</th><th>Previous Custodian</th><th>New Custodian</th><th>Transfer Date</th><th>Processed By</th></tr></thead>
                    <tbody>{filteredTransfers.map(item => <tr key={item.id}><td><strong>{item.assetName}</strong><small>{item.assetTag}</small></td><td>{item.fromName}</td><td>{item.toName}</td><td>{dateLabel(item.transferredAt)}</td><td>{item.transferredByName}</td></tr>)}</tbody>
                  </table>
                )}
              </div>
            </section>
          </div>
        )}
      </section>

      {modal && (
        <div className="inventory-modal-backdrop assignment-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closeModal(); }}>
          <section className="inventory-modal assignment-modal" role="dialog" aria-modal="true" aria-labelledby="assignment-modal-title">
            <header className="inventory-modal-header">
              <div>
                <div className="inventory-eyebrow">ORBITDESK / ASSET ACCOUNTABILITY</div>
                <h2 id="assignment-modal-title">{modal.kind === "assign" ? "Assign Asset" : modal.kind === "transfer" ? "Transfer Asset" : modal.kind === "return" ? "Return Asset" : "Replace Asset"}</h2>
                <p>{modal.kind === "assign" ? "Issue an available asset to an active employee." : modal.kind === "transfer" ? "Record the new custodian and preserve the previous assignment." : modal.kind === "return" ? "Close the active assignment and record the asset's next status." : "Issue a replacement unit to the current employee and close the old unit's assignment."}</p>
              </div>
              <button type="button" className="inventory-modal-close" onClick={closeModal} disabled={busy} aria-label="Close dialog">×</button>
            </header>

            {reviewValues ? (
              <div className="inventory-modal-form assignment-review-panel">
                <div className="inventory-modal-section-title">02 — REVIEW BEFORE SAVING</div>
                {modal.kind === "assign" && (
                  <div className="assignment-review-grid">
                    <div><small>Asset</small><strong>{availableAssets.find(item => item.id === reviewValue("assetId"))?.assetTag ?? "Selected asset"}</strong></div>
                    <div><small>Employee</small><strong>{activeEmployees.find(item => item.id === reviewValue("employeeId"))?.fullName ?? "Selected employee"}</strong></div>
                    <div className="assignment-review-wide"><small>Notes</small><strong>{reviewValue("notes") || "Not provided"}</strong></div>
                  </div>
                )}
                {modal.kind === "transfer" && (
                  <div className="assignment-review-grid">
                    <div><small>Asset</small><strong>{activeAssignments.find(item => item.asset.id === reviewValue("assetId"))?.asset.assetTag ?? "Selected asset"}</strong></div>
                    <div><small>Previous Custodian</small><strong>{(() => { const item = activeAssignments.find(row => row.asset.id === reviewValue("assetId")); return item ? employeeLabel(item.employee, item.legacyCustodianName) : "Current custodian"; })()}</strong></div>
                    <div><small>Receiving Employee</small><strong>{activeEmployees.find(item => item.id === reviewValue("employeeId"))?.fullName ?? "Selected employee"}</strong></div>
                    <div className="assignment-review-wide"><small>Transfer Reason</small><strong>{reviewValue("reason")}</strong></div>
                  </div>
                )}
                {modal.kind === "return" && (
                  <div className="assignment-review-grid">
                    <div><small>Asset</small><strong>{activeAssignments.find(item => item.asset.id === reviewValue("assetId"))?.asset.assetTag ?? "Selected asset"}</strong></div>
                    <div><small>Current Custodian</small><strong>{(() => { const item = activeAssignments.find(row => row.asset.id === reviewValue("assetId")); return item ? employeeLabel(item.employee, item.legacyCustodianName) : "Current custodian"; })()}</strong></div>
                    <div><small>New Asset Status</small><strong>{reviewValue("returnStatus").replaceAll("_", " ")}</strong></div>
                    <div className="assignment-review-wide"><small>Return Notes</small><strong>{reviewValue("notes") || "Not provided"}</strong></div>
                  </div>
                )}
                {modal.kind === "replace" && (
                  <div className="assignment-review-grid">
                    <div><small>Employee</small><strong>{(() => { const item = activeAssignments.find(row => row.asset.id === reviewValue("assetId")); return item ? employeeLabel(item.employee, item.legacyCustodianName) : "Current employee"; })()}</strong></div>
                    <div><small>Old Unit</small><strong>{activeAssignments.find(item => item.asset.id === reviewValue("assetId"))?.asset.assetTag ?? "Selected asset"}</strong></div>
                    <div><small>Replacement Unit</small><strong>{availableAssets.find(item => item.id === reviewValue("replacementAssetId"))?.assetTag ?? "Selected replacement"}</strong></div>
                    <div><small>Old Unit Status</small><strong>{reviewValue("oldAssetStatus").replaceAll("_", " ")}</strong></div>
                    <div className="assignment-review-wide"><small>Replacement Reason</small><strong>{reviewValue("reason")}</strong></div>
                  </div>
                )}
                <p className="assignment-form-hint">Please verify these details. The transaction and audit record will be saved together.</p>
                {formError && <div className="inventory-alert inventory-error"><strong>{formError.field}</strong> — {formError.message}</div>}
                <footer className="inventory-modal-actions">
                  <button type="button" className="inventory-secondary-button" onClick={() => { setReviewValues(null); setFormError(null); }} disabled={busy}>Back to Edit</button>
                  <button type="button" className="inventory-primary-button" onClick={confirmSubmission} disabled={busy}>{busy ? "Saving..." : modal.kind === "assign" ? "Confirm Assignment" : modal.kind === "transfer" ? "Confirm Transfer" : modal.kind === "return" ? "Confirm Return" : "Confirm Replacement"}</button>
                </footer>
              </div>
            ) : (
              <>
            {modal.kind === "assign" && (
              <form className="inventory-modal-form" onSubmit={prepareReview}>
                <div className="inventory-modal-section-title">01 — ASSET AND EMPLOYEE</div>
                <label>Available Asset *
                  <select name="assetId" required defaultValue={modal.assetId ?? ""}>
                    <option value="" disabled>Select an available asset</option>
                    {availableAssets.map(asset => <option key={asset.id} value={asset.id}>{asset.assetTag} — {asset.name}</option>)}
                  </select>
                </label>
                <label>Active Employee Custodian *
                  <select name="employeeId" required defaultValue="">
                    <option value="" disabled>Select an active employee</option>
                    {activeEmployees.map(employee => <option key={employee.id} value={employee.id}>{employee.fullName}{employee.employeeId ? ` · ${employee.employeeId}` : ""}</option>)}
                  </select>
                </label>
                <label>Assignment Notes
                  <textarea name="notes" rows={3} maxLength={1000} placeholder="Optional issuance details" />
                </label>
                <p className="assignment-form-hint">Only active Employee Directory records are eligible. A login account is not required.</p>
                {formError && <div className="inventory-alert inventory-error"><strong>{formError.field}</strong> — {formError.message}</div>}
                <footer className="inventory-modal-actions"><button type="button" className="inventory-secondary-button" onClick={closeModal} disabled={busy}>Cancel</button><button type="submit" className="inventory-primary-button" disabled={busy || activeEmployees.length === 0 || availableAssets.length === 0}>{busy ? "Saving..." : "Review Assignment"}</button></footer>
              </form>
            )}

            {modal.kind === "transfer" && (
              <form className="inventory-modal-form" onSubmit={prepareReview}>
                <div className="inventory-modal-section-title">01 — TRANSFER DETAILS</div>
                <label>Currently Assigned Asset *
                  <select name="assetId" required defaultValue={modal.assetId ?? ""}>
                    <option value="" disabled>Select an assigned asset</option>
                    {activeAssignments.map(item => <option key={item.asset.id} value={item.asset.id}>{item.asset.assetTag} — {item.asset.name} · {employeeLabel(item.employee, item.legacyCustodianName)}</option>)}
                  </select>
                </label>
                <label>Receiving Employee *
                  <select name="employeeId" required defaultValue="">
                    <option value="" disabled>Select an active employee</option>
                    {activeEmployees.map(employee => <option key={employee.id} value={employee.id}>{employee.fullName}{employee.employeeId ? ` · ${employee.employeeId}` : ""}</option>)}
                  </select>
                </label>
                <label>Transfer Reason *
                  <textarea name="reason" rows={3} required minLength={3} maxLength={1000} placeholder="e.g. Employee reassignment, branch transfer, role change" />
                </label>
                <p className="assignment-form-hint">The previous assignment will be closed, a new assignment will be created, and a transfer record will be retained.</p>
                {formError && <div className="inventory-alert inventory-error"><strong>{formError.field}</strong> — {formError.message}</div>}
                <footer className="inventory-modal-actions"><button type="button" className="inventory-secondary-button" onClick={closeModal} disabled={busy}>Cancel</button><button type="submit" className="inventory-primary-button" disabled={busy || activeAssignments.length === 0 || activeEmployees.length === 0}>{busy ? "Saving..." : "Review Transfer"}</button></footer>
              </form>
            )}

            {modal.kind === "replace" && (
              <form className="inventory-modal-form" onSubmit={prepareReview}>
                <div className="inventory-modal-section-title">01 — REPLACEMENT DETAILS</div>
                <label>Old Unit *
                  <select name="assetId" required defaultValue={modal.assetId ?? ""}>
                    <option value="" disabled>Select the assigned unit to replace</option>
                    {activeAssignments.map(item => <option key={item.asset.id} value={item.asset.id}>{item.asset.assetTag} — {item.asset.name} · {employeeLabel(item.employee, item.legacyCustodianName)}</option>)}
                  </select>
                </label>
                <label>New Replacement Unit *
                  <select name="replacementAssetId" required defaultValue="">
                    <option value="" disabled>Select an available replacement unit</option>
                    {availableAssets.map(asset => <option key={asset.id} value={asset.id}>{asset.assetTag} — {asset.name}{asset.branch ? ` · ${asset.branch}` : ""}</option>)}
                  </select>
                </label>
                <label>Old Unit Status After Replacement *
                  <select name="oldAssetStatus" required defaultValue="">
                    <option value="" disabled>Select the old unit&apos;s next status</option>
                    <option value="AVAILABLE">Available — inspected and ready for reassignment</option>
                    <option value="UNDER_MAINTENANCE">Under Maintenance</option>
                    <option value="DEFECTIVE">Defective</option>
                    <option value="RETIRED">Retired</option>
                    <option value="DISPOSED">Disposed</option>
                  </select>
                </label>
                <label>Replacement Reason *
                  <textarea name="reason" rows={3} required minLength={3} maxLength={1000} placeholder="e.g. Hardware failure, upgrade, warranty replacement" />
                </label>
                <p className="assignment-form-hint">The employee remains the custodian. The old assignment will close, the old unit will receive the selected status, and the new unit will be assigned to the same employee. Both changes and the audit record are saved together.</p>
                {formError && <div className="inventory-alert inventory-error"><strong>{formError.field}</strong> — {formError.message}</div>}
                <footer className="inventory-modal-actions"><button type="button" className="inventory-secondary-button" onClick={closeModal} disabled={busy}>Cancel</button><button type="submit" className="inventory-primary-button" disabled={busy || activeAssignments.length === 0 || availableAssets.length === 0}>{busy ? "Saving..." : "Review Replacement"}</button></footer>
              </form>
            )}

            {modal.kind === "return" && (
              <form className="inventory-modal-form" onSubmit={prepareReview}>
                <div className="inventory-modal-section-title">01 — RETURN DETAILS</div>
                <label>Assigned Asset *
                  <select name="assetId" required defaultValue={modal.assetId ?? ""}>
                    <option value="" disabled>Select an assigned asset</option>
                    {activeAssignments.map(item => <option key={item.asset.id} value={item.asset.id}>{item.asset.assetTag} — {item.asset.name} · {employeeLabel(item.employee, item.legacyCustodianName)}</option>)}
                  </select>
                </label>
                <label>Asset Status After Return *
                  <select name="returnStatus" defaultValue="AVAILABLE" required>
                    <option value="AVAILABLE">Available — ready for reassignment</option>
                    <option value="UNDER_MAINTENANCE">Under Maintenance</option>
                    <option value="DEFECTIVE">Defective</option>
                    <option value="RETIRED">Retired</option>
                    <option value="DISPOSED">Disposed</option>
                  </select>
                </label>
                <label>Return Notes
                  <textarea name="notes" rows={3} maxLength={1000} placeholder="Condition on return, accessories received, or remarks" />
                </label>
                <p className="assignment-form-hint">Returning closes the active assignment. The selected asset status is recorded separately.</p>
                {formError && <div className="inventory-alert inventory-error"><strong>{formError.field}</strong> — {formError.message}</div>}
                <footer className="inventory-modal-actions"><button type="button" className="inventory-secondary-button" onClick={closeModal} disabled={busy}>Cancel</button><button type="submit" className="inventory-primary-button" disabled={busy || activeAssignments.length === 0}>{busy ? "Saving..." : "Review Return"}</button></footer>
              </form>
            )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
