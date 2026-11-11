"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getAssetDetailAction,
} from "@/lib/asset-actions";
import {
  archiveAssetAction,
  restoreAssetAction,
  updateAssetLifecycleAction,
} from "@/lib/asset-lifecycle-actions";
import { ASSET_LIFECYCLE_STATUSES, prettyAssetValue } from "@/lib/asset-constants";
import { formatMoney } from "@/lib/asset-valuation";

type Detail = Awaited<ReturnType<typeof getAssetDetailAction>>;

type Props = {
  assetId: string;
  initialTag: string;
  onClose: () => void;
  onChanged: () => void;
};

type Tab = "overview" | "history" | "maintenance" | "activity";

function shortDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function dateTime(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function warrantyClass(state: string) {
  return state === "EXPIRED"
    ? "is-expired"
    : state === "EXPIRING"
      ? "is-expiring"
      : state === "ACTIVE"
        ? "is-active"
        : "is-none";
}

export default function AssetDetailDialog({
  assetId,
  initialTag,
  onClose,
  onChanged,
}: Props) {
  const [detail, setDetail] = useState<Detail>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("overview");
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getAssetDetailAction(assetId);
      setDetail(result);
      if (!result) setError("This asset is unavailable or outside your inventory access.");
      if (result) {
        setStatus(
          (ASSET_LIFECYCLE_STATUSES as readonly string[]).includes(result.asset.status)
            ? result.asset.status
            : ""
        );
      }
    } catch (cause) {
      console.error("Asset detail load failed:", cause);
      setError("The asset history could not be loaded. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [assetId]);

  useEffect(() => {
    const run = async () => {
      await load();
    };
    void run();
  }, [load]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !saving) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, saving]);

  async function runAction(action: "status" | "archive" | "restore") {
    if (!detail || saving) return;
    if (action !== "restore" && reason.trim().length < 3) {
      setActionError("Enter a reason of at least 3 characters.");
      return;
    }
    if (action === "archive" && !window.confirm("Archive this asset and remove it from active inventory?")) {
      return;
    }

    setSaving(true);
    setActionError("");
    setActionMessage("");
    try {
      const formData = new FormData();
      formData.set("assetId", detail.asset.id);
      formData.set("reason", reason);
      if (action === "status") formData.set("status", status);

      const result =
        action === "status"
          ? await updateAssetLifecycleAction(formData)
          : action === "archive"
            ? await archiveAssetAction(formData)
            : await restoreAssetAction(formData);

      if (!result.success) {
        setActionError(result.message);
        return;
      }

      setActionMessage(result.message);
      setReason("");
      onChanged();
      await load();
    } catch (cause) {
      console.error("Asset lifecycle action failed:", cause);
      setActionError("The lifecycle action could not be completed. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const asset = detail?.asset;
  const hasCustodian = Boolean(asset?.custodian);
  const canChangeStatus = Boolean(
    asset && detail?.canManage && !asset.archivedAt && !hasCustodian
  );

  return (
    <div
      className="inventory-modal-backdrop asset-detail-backdrop"
      onMouseDown={event => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        className="asset-detail-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="asset-detail-title"
      >
        <header className="asset-detail-header">
          <div>
            <div className="inventory-eyebrow">ASSET RECORD / {initialTag}</div>
            <h2 id="asset-detail-title">{asset?.name ?? "Asset details"}</h2>
            <div className="asset-detail-subtitle">
              {asset ? (
                <>
                  <span className={`asset-status is-${asset.status.toLowerCase()}`}>
                    {prettyAssetValue(asset.status)}
                  </span>
                  <span className="asset-detail-dot">·</span>
                  {asset.categoryName}
                  {asset.branch ? (
                    <>
                      <span className="asset-detail-dot">·</span>
                      {asset.branch}
                    </>
                  ) : null}
                </>
              ) : (
                "Loading complete asset record..."
              )}
            </div>
          </div>
          <div className="asset-detail-header-actions">
            {asset && (
              <button
                type="button"
                className="inventory-secondary-button"
                onClick={() =>
                  window.open(
                    `/assets/labels?ids=${encodeURIComponent(asset.id)}`,
                    "_blank",
                    "noopener,noreferrer"
                  )
                }
              >
                Print QR label
              </button>
            )}
            <button
              type="button"
              className="inventory-modal-close"
              onClick={onClose}
              disabled={saving}
              aria-label="Close asset details"
            >
              ×
            </button>
          </div>
        </header>

        {loading ? (
          <div className="asset-detail-loading">
            <span className="asset-detail-spinner" />
            <p>Loading asset history and valuation...</p>
          </div>
        ) : error || !detail || !asset ? (
          <div className="asset-detail-loading">
            <span>!</span>
            <h3>Unable to open this asset</h3>
            <p>{error || "The asset was not found."}</p>
            <button type="button" className="inventory-secondary-button" onClick={() => void load()}>
              Try Again
            </button>
          </div>
        ) : (
          <>
            <div className="asset-detail-tabs" role="tablist" aria-label="Asset record sections">
              {([
                ["overview", "Overview"],
                ["history", `History (${detail.assignments.length + detail.transfers.length})`],
                ["maintenance", `Maintenance (${detail.maintenance.length})`],
                ["activity", `Activity (${detail.activity.length})`],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  className={tab === value ? "is-active" : ""}
                  onClick={() => setTab(value)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="asset-detail-body">
              {tab === "overview" && (
                <>
                  {asset.archivedAt && (
                    <div className="asset-detail-notice is-archived">
                      <strong>Archived asset</strong>
                      <span>
                        Archived {shortDate(asset.archivedAt)}. It is excluded from active inventory and reports.
                      </span>
                    </div>
                  )}

                  <section className="asset-detail-section">
                    <div className="asset-detail-section-heading">
                      <h3>Asset information</h3>
                      <span className={`asset-warranty-pill ${warrantyClass(asset.warrantyState)}`}>
                        {asset.warrantyState === "EXPIRED"
                          ? "Warranty expired"
                          : asset.warrantyState === "EXPIRING"
                            ? "Warranty expiring soon"
                            : asset.warrantyState === "ACTIVE"
                              ? "Under warranty"
                              : "No warranty date"}
                      </span>
                    </div>
                    <div className="asset-detail-grid">
                      <div><small>Asset tag</small><strong>{asset.assetTag}</strong></div>
                      <div><small>Property number</small><strong>{asset.propertyNumber ?? "—"}</strong></div>
                      <div><small>Serial number</small><strong>{asset.serialNumber ?? "—"}</strong></div>
                      <div><small>Brand / model</small><strong>{[asset.brand, asset.model].filter(Boolean).join(" · ") || "—"}</strong></div>
                      <div><small>Category</small><strong>{asset.categoryName}</strong></div>
                      <div><small>Condition</small><strong>{prettyAssetValue(asset.condition)}</strong></div>
                      <div><small>Branch</small><strong>{asset.branch ?? "—"}</strong></div>
                      <div><small>Specific location</small><strong>{asset.location ?? "—"}</strong></div>
                      <div><small>Department</small><strong>{asset.departmentName ?? "—"}</strong></div>
                      <div><small>Warranty expiration</small><strong>{shortDate(asset.warrantyExpiresAt)}</strong></div>
                      <div><small>Supplier</small><strong>{asset.supplier ?? "—"}</strong></div>
                      <div><small>Registered</small><strong>{shortDate(asset.createdAt)}</strong></div>
                    </div>
                    {asset.notes && <p className="asset-detail-notes">{asset.notes}</p>}
                  </section>

                  <section className="asset-detail-section">
                    <div className="asset-detail-section-heading">
                      <h3>Custodian</h3>
                      {asset.custodian?.employeeActive === false && (
                        <span className="asset-warranty-pill is-expired">Inactive employee</span>
                      )}
                    </div>
                    {asset.custodian ? (
                      <div className="asset-detail-grid">
                        <div><small>Custodian</small><strong>{asset.custodian.name}</strong></div>
                        <div><small>Employee ID</small><strong>{asset.custodian.employeeId ?? "Legacy account"}</strong></div>
                        <div><small>Department</small><strong>{asset.custodian.departmentName ?? "—"}</strong></div>
                        <div><small>Assigned since</small><strong>{shortDate(asset.custodian.assignedAt)}</strong></div>
                      </div>
                    ) : (
                      <p className="asset-detail-empty-copy">No active custodian. Use Assignments to check out this asset.</p>
                    )}
                  </section>

                  <section className="asset-detail-section">
                    <div className="asset-detail-section-heading">
                      <h3>Cost, depreciation, and TCO</h3>
                      <span className="asset-detail-estimate">5-year straight-line estimate</span>
                    </div>
                    <div className="asset-value-strip">
                      <div>
                        <small>Purchase cost</small>
                        <strong>{formatMoney(asset.purchaseCost ? Number(asset.purchaseCost) : null)}</strong>
                      </div>
                      <div>
                        <small>Estimated book value</small>
                        <strong>{formatMoney(detail.valuation.bookValue)}</strong>
                      </div>
                      <div>
                        <small>Maintenance spend</small>
                        <strong>{formatMoney(detail.maintenanceCost)}</strong>
                      </div>
                      <div>
                        <small>Total cost of ownership</small>
                        <strong>{formatMoney(detail.valuation.totalCostOfOwnership)}</strong>
                      </div>
                      <div>
                        <small>Estimated age</small>
                        <strong>
                          {detail.valuation.ageYears === null
                            ? "—"
                            : `${detail.valuation.ageYears.toFixed(1)} years`}
                        </strong>
                      </div>
                    </div>
                    <p className="asset-detail-footnote">
                      Book value is an estimate: purchase cost depreciated straight-line over five years with no residual value. TCO combines purchase cost and recorded maintenance cost.
                    </p>
                  </section>

                  {detail.canManage && (
                    <section className="asset-detail-section asset-lifecycle-panel">
                      <div className="asset-detail-section-heading">
                        <h3>Lifecycle and archive</h3>
                        <span className="asset-detail-estimate">Manager action</span>
                      </div>
                      {asset.archivedAt ? (
                        <>
                          <p className="asset-detail-empty-copy">
                            Restore this asset to make it available in active inventory, filters, reports, and assignments.
                          </p>
                          <div className="asset-lifecycle-controls">
                            <input
                              value={reason}
                              onChange={event => setReason(event.target.value)}
                              placeholder="Reason (optional)"
                              maxLength={500}
                            />
                            <button
                              type="button"
                              className="inventory-primary-button"
                              onClick={() => void runAction("restore")}
                              disabled={saving}
                            >
                              {saving ? "Restoring..." : "Restore asset"}
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="asset-lifecycle-controls">
                            <select
                              value={status}
                              onChange={event => setStatus(event.target.value)}
                              disabled={!canChangeStatus || saving}
                              aria-label="Lifecycle status"
                            >
                              <option value="" disabled>Select status</option>
                              {ASSET_LIFECYCLE_STATUSES.map(value => (
                                <option key={value} value={value}>{prettyAssetValue(value)}</option>
                              ))}
                            </select>
                            <input
                              value={reason}
                              onChange={event => setReason(event.target.value)}
                              placeholder="Reason for status change / archive"
                              maxLength={500}
                            />
                            <button
                              type="button"
                              className="inventory-primary-button"
                              onClick={() => void runAction("status")}
                              disabled={!canChangeStatus || !status || saving}
                            >
                              Change status
                            </button>
                            <button
                              type="button"
                              className="inventory-danger-button"
                              onClick={() => void runAction("archive")}
                              disabled={hasCustodian || saving}
                            >
                              Archive
                            </button>
                          </div>
                          {!canChangeStatus && (
                            <p className="asset-detail-footnote">
                              {hasCustodian
                                ? "Return or transfer the asset from Assignments before changing lifecycle status or archiving."
                                : "Scheduled or in-progress maintenance must be completed or cancelled first."}
                            </p>
                          )}
                        </>
                      )}
                      {actionError && <div className="asset-detail-action-error">{actionError}</div>}
                      {actionMessage && <div className="asset-detail-action-success">{actionMessage}</div>}
                    </section>
                  )}
                </>
              )}

              {tab === "history" && (
                <>
                  <section className="asset-detail-section">
                    <div className="asset-detail-section-heading"><h3>Custody timeline</h3></div>
                    {detail.assignments.length === 0 ? (
                      <p className="asset-detail-empty-copy">No custody records yet.</p>
                    ) : (
                      <div className="asset-timeline">
                        {detail.assignments.map(record => (
                          <article key={record.id} className="asset-timeline-item">
                            <span className={`asset-timeline-dot is-${record.status.toLowerCase()}`} />
                            <div>
                              <div className="asset-timeline-heading">
                                <strong>{record.custodianName}</strong>
                                <span className={`asset-status is-${record.status.toLowerCase()}`}>
                                  {prettyAssetValue(record.status)}
                                </span>
                              </div>
                              <p>
                                {record.employeeId ? `Employee ${record.employeeId}` : "Legacy account"}
                                {record.departmentName ? ` · ${record.departmentName}` : ""}
                              </p>
                              <small>
                                Assigned {dateTime(record.assignedAt)}
                                {record.returnedAt ? ` · Returned ${dateTime(record.returnedAt)}` : ""}
                                {record.assignedByName ? ` · Recorded by ${record.assignedByName}` : ""}
                              </small>
                              {record.notes && <p className="asset-timeline-notes">{record.notes}</p>}
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="asset-detail-section">
                    <div className="asset-detail-section-heading"><h3>Transfer history</h3></div>
                    {detail.transfers.length === 0 ? (
                      <p className="asset-detail-empty-copy">No transfer records yet.</p>
                    ) : (
                      <div className="asset-timeline">
                        {detail.transfers.map(record => (
                          <article key={record.id} className="asset-timeline-item">
                            <span className="asset-timeline-dot is-transferred" />
                            <div>
                              <div className="asset-timeline-heading">
                                <strong>{record.fromName} → {record.toName}</strong>
                              </div>
                              <p>
                                {record.fromDepartment ?? "No department"} → {record.toDepartment ?? "No department"}
                              </p>
                              <small>
                                {dateTime(record.createdAt)}
                                {record.transferredByName ? ` · Recorded by ${record.transferredByName}` : ""}
                              </small>
                              <p className="asset-timeline-notes">{record.reason}</p>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}

              {tab === "maintenance" && (
                <section className="asset-detail-section">
                  <div className="asset-detail-section-heading">
                    <h3>Maintenance records</h3>
                    <strong>{formatMoney(detail.maintenanceCost)} recorded</strong>
                  </div>
                  {detail.maintenance.length === 0 ? (
                    <p className="asset-detail-empty-copy">No maintenance records for this asset.</p>
                  ) : (
                    <div className="asset-maintenance-list">
                      {detail.maintenance.map(record => (
                        <article key={record.id} className="asset-maintenance-card">
                          <div className="asset-maintenance-heading">
                            <div>
                              <strong>{prettyAssetValue(record.type)}</strong>
                              <span className={`asset-status is-${record.status.toLowerCase()}`}>
                                {prettyAssetValue(record.status)}
                              </span>
                            </div>
                            <strong>{record.cost ? formatMoney(Number(record.cost)) : "No cost"}</strong>
                          </div>
                          <p>{record.description}</p>
                          <small>
                            {record.technicianName ? `Technician: ${record.technicianName} · ` : ""}
                            {record.completedAt
                              ? `Completed ${shortDate(record.completedAt)}`
                              : record.startedAt
                                ? `Started ${shortDate(record.startedAt)}`
                                : record.scheduledAt
                                  ? `Scheduled ${shortDate(record.scheduledAt)}`
                                  : `Created ${shortDate(record.createdAt)}`}
                          </small>
                          {record.notes && <p className="asset-timeline-notes">{record.notes}</p>}
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {tab === "activity" && (
                <section className="asset-detail-section">
                  <div className="asset-detail-section-heading">
                    <h3>Audit activity</h3>
                    <span className="asset-detail-estimate">Latest 100 events</span>
                  </div>
                  {detail.activity.length === 0 ? (
                    <p className="asset-detail-empty-copy">No audit activity recorded yet.</p>
                  ) : (
                    <div className="asset-audit-list">
                      {detail.activity.map(event => (
                        <article key={event.id}>
                          <span>{event.action.replaceAll("_", " ")}</span>
                          <p>{event.description ?? event.module}</p>
                          <small>{event.actorName} · {dateTime(event.createdAt)}</small>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>

            <footer className="asset-detail-footer">
              <div>
                <small>Last updated</small>
                <strong>{dateTime(asset.updatedAt)}</strong>
              </div>
              <div>
                <small>Registered by</small>
                <strong>{asset.createdByName ?? "System"}</strong>
              </div>
              <button type="button" className="inventory-secondary-button" onClick={onClose}>
                Close
              </button>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
