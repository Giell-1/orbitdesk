"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  cancelMaintenanceAction,
  completeMaintenanceAction,
  getMaintenanceDashboardData,
  scheduleMaintenanceAction,
  startMaintenanceAction,
} from "@/lib/maintenance-actions";

type MaintenanceData = Awaited<ReturnType<typeof getMaintenanceDashboardData>>;
type MaintenanceRecord = MaintenanceData["records"][number];

type Feedback = {
  type: "success" | "error";
  message: string;
};

type DialogState =
  | { mode: "schedule" }
  | { mode: "complete"; record: MaintenanceRecord }
  | { mode: "cancel"; record: MaintenanceRecord }
  | { mode: "view"; record: MaintenanceRecord }
  | null;

const maintenanceStatusLabels: Record<string, string> = {
  SCHEDULED: "Scheduled",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const maintenanceTypeLabels: Record<string, string> = {
  PREVENTIVE: "Preventive",
  CORRECTIVE: "Corrective",
};

const technicianRoleLabels: Record<string, string> = {
  MANAGER: "Helpdesk Manager",
  TECHNICIAN: "Helpdesk Technician",
  ASSET_MANAGER: "Asset Manager",
  ADMINISTRATOR: "Administrator",
};

function pretty(value: string) {
  return value.replaceAll("_", " ");
}

function dateTimeLabel(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function money(value: string | null) {
  if (!value) return "—";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 2,
  }).format(amount);
}

function toLocalDateTimeInput(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultScheduleValue() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(9, 0, 0, 0);
  return toLocalDateTimeInput(date);
}

function isOverdue(record: MaintenanceRecord) {
  return (
    record.status === "SCHEDULED" &&
    record.scheduledAt !== null &&
    new Date(record.scheduledAt).getTime() < Date.now()
  );
}

export default function MaintenanceDashboard() {
  const [data, setData] = useState<MaintenanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [dialog, setDialog] = useState<DialogState>(null);
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);

  const loadMaintenance = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await getMaintenanceDashboardData();
      setData(result);
    } catch (cause) {
      console.error("Embedded maintenance load failed:", cause);
      setError("Unable to load maintenance records. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const result = await getMaintenanceDashboardData();
        if (!active) return;
        setData(result);
        setError("");
      } catch (cause) {
        if (!active) return;
        console.error("Embedded maintenance load failed:", cause);
        setError("Unable to load maintenance records. Please try again.");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const branches = useMemo(() => {
    if (!data) return [];
    return [
      ...new Set(
        data.records
          .map(record => record.asset.branch)
          .filter((value): value is string => Boolean(value))
      ),
    ].sort();
  }, [data]);

  const activeAssetIds = useMemo(() => {
    if (!data) return new Set<string>();
    return new Set(
      data.records
        .filter(
          record =>
            record.status === "SCHEDULED" || record.status === "IN_PROGRESS"
        )
        .map(record => record.asset.id)
    );
  }, [data]);

  const filteredRecords = useMemo(() => {
    if (!data) return [];
    const query = search.trim().toLowerCase();

    return data.records.filter(record => {
      const matchesSearch =
        !query ||
        [
          record.asset.assetTag,
          record.asset.name,
          record.asset.categoryName,
          record.description,
          record.notes ?? "",
          record.technician?.fullName ?? "",
        ].some(value => value.toLowerCase().includes(query));

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE"
          ? record.status === "SCHEDULED" || record.status === "IN_PROGRESS"
          : record.status === statusFilter);

      const matchesType =
        typeFilter === "ALL" || record.type === typeFilter;
      const matchesBranch =
        branchFilter === "ALL" || record.asset.branch === branchFilter;

      return matchesSearch && matchesStatus && matchesType && matchesBranch;
    });
  }, [data, search, statusFilter, typeFilter, branchFilter]);

  function closeDialog() {
    if (saving) return;
    setDialog(null);
    setDialogError("");
  }

  async function handleStart(record: MaintenanceRecord) {
    if (rowBusyId) return;

    setRowBusyId(record.id);
    setFeedback(null);

    const formData = new FormData();
    formData.set("maintenanceId", record.id);

    try {
      const result = await startMaintenanceAction(formData);
      if (!result.success) {
        setFeedback({ type: "error", message: result.message });
        return;
      }

      setFeedback({ type: "success", message: result.message });
      await loadMaintenance();
    } catch (cause) {
      console.error("Maintenance start failed:", cause);
      setFeedback({
        type: "error",
        message: "The maintenance could not be started. Please try again.",
      });
    } finally {
      setRowBusyId(null);
    }
  }

  async function handleSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    setSaving(true);
    setDialogError("");

    try {
      const result = await scheduleMaintenanceAction(new FormData(form));
      if (!result.success) {
        setDialogError(result.message);
        return;
      }

      setDialog(null);
      setFeedback({ type: "success", message: result.message });
      await loadMaintenance();
    } catch (cause) {
      console.error("Maintenance scheduling failed:", cause);
      setDialogError("The maintenance schedule could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleComplete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    setSaving(true);
    setDialogError("");

    try {
      const result = await completeMaintenanceAction(new FormData(form));
      if (!result.success) {
        setDialogError(result.message);
        return;
      }

      setDialog(null);
      setFeedback({ type: "success", message: result.message });
      await loadMaintenance();
    } catch (cause) {
      console.error("Maintenance completion failed:", cause);
      setDialogError("The maintenance could not be completed. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setDialogError("");

    try {
      const result = await cancelMaintenanceAction(
        new FormData(event.currentTarget)
      );
      if (!result.success) {
        setDialogError(result.message);
        return;
      }

      setDialog(null);
      setFeedback({ type: "success", message: result.message });
      await loadMaintenance();
    } catch (cause) {
      console.error("Maintenance cancellation failed:", cause);
      setDialogError("The maintenance could not be cancelled. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="inventory-empty embedded-inventory-state">
        <span>⚙</span>
        <h3>Loading Maintenance</h3>
        <p>Retrieving schedules, work orders, and service history.</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="inventory-empty embedded-inventory-state">
        <span>!</span>
        <h3>Unable to load maintenance</h3>
        <p>{error}</p>
        <button
          type="button"
          className="inventory-primary-button"
          onClick={() => void loadMaintenance()}
        >
          Try Again
        </button>
      </div>
    );
  }

  if (!data) return null;

  return (
    <section className="maintenance-page" aria-label="Asset Maintenance">
      <div className="inventory-heading embedded-inventory-heading">
        <div>
          <div className="inventory-eyebrow">
            ORBITDESK / OPERATIONS / MAINTENANCE
          </div>
          <h1>
            Asset <span>Maintenance</span>
          </h1>
          <p>
            Schedule preventive servicing, track repairs, and keep a complete
            service history for every asset.
          </p>
        </div>

        <div className="embedded-inventory-heading-actions">
          <button
            type="button"
            className="inventory-secondary-button"
            onClick={() => void loadMaintenance()}
            disabled={loading}
          >
            {loading ? "Refreshing…" : "↻ Refresh"}
          </button>
          <button
            type="button"
            className="inventory-primary-button"
            onClick={() => {
              setDialogError("");
              setDialog({ mode: "schedule" });
            }}
          >
            + Schedule Maintenance
          </button>
        </div>
      </div>

      {error && (
        <div className="inventory-alert inventory-error" role="alert">
          {error}
        </div>
      )}

      {feedback && (
        <div
          className={`inventory-alert ${
            feedback.type === "success" ? "inventory-success" : "inventory-error"
          }`}
          role="status"
          aria-live="polite"
        >
          {feedback.message}
        </div>
      )}

      <section className="inventory-stats embedded-inventory-stats">
        <article className="inventory-stat">
          <span className="inventory-stat-icon">◷</span>
          <small>Scheduled</small>
          <strong>{data.stats.scheduled.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">
            {data.stats.overdue > 0
              ? `${data.stats.overdue} overdue`
              : "Upcoming service"}
          </span>
        </article>

        <article className="inventory-stat">
          <span className="inventory-stat-icon">⚙</span>
          <small>In Progress</small>
          <strong>{data.stats.inProgress.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Currently being serviced</span>
        </article>

        <article className="inventory-stat">
          <span className="inventory-stat-icon">✓</span>
          <small>Completed</small>
          <strong>{data.stats.completed.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Finished work orders</span>
        </article>

        <article className="inventory-stat">
          <span className="inventory-stat-icon">₱</span>
          <small>Service Spend</small>
          <strong>{money(data.stats.completedCost)}</strong>
          <span className="inventory-stat-note">
            Recorded on completed work
          </span>
        </article>
      </section>

      <section className="inventory-tools embedded-inventory-tools">
        <div className="inventory-section-heading">
          <div>
            <h2>Maintenance Controls</h2>
            <p>Search work orders and narrow the schedule by status or branch.</p>
          </div>
          <span className="inventory-record-count">
            {data.stats.total.toLocaleString("en-PH")} WORK ORDERS
          </span>
        </div>

        <div className="embedded-inventory-filters maintenance-filters">
          <label className="embedded-inventory-search">
            <span>Search maintenance</span>
            <input
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Asset, tag, technician, work description…"
            />
          </label>

          <label>
            <span>Status</span>
            <select
              value={statusFilter}
              onChange={event => setStatusFilter(event.target.value)}
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active (scheduled + in progress)</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </label>

          <label>
            <span>Type</span>
            <select
              value={typeFilter}
              onChange={event => setTypeFilter(event.target.value)}
            >
              <option value="ALL">All types</option>
              <option value="PREVENTIVE">Preventive</option>
              <option value="CORRECTIVE">Corrective</option>
            </select>
          </label>

          <label>
            <span>Branch</span>
            <select
              value={branchFilter}
              onChange={event => setBranchFilter(event.target.value)}
            >
              <option value="ALL">All branches</option>
              {branches.map(branch => (
                <option key={branch} value={branch}>
                  {branch}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="inventory-table-section embedded-inventory-table-section">
        <div className="inventory-section-heading">
          <div>
            <h2>Work Orders</h2>
            <p>
              Showing {filteredRecords.length} of {data.records.length} loaded
              records.
            </p>
          </div>
          <span className="inventory-record-count">
            {filteredRecords.length} MATCHES
          </span>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="inventory-empty">
            <span>⚙</span>
            <h3>
              {data.records.length === 0
                ? "No maintenance records yet"
                : "No matching maintenance"}
            </h3>
            <p>
              {data.records.length === 0
                ? "Schedule preventive servicing or log a repair to begin the service history."
                : "Try another search term or change the filters."}
            </p>
          </div>
        ) : (
          <div className="inventory-table-wrap">
            <table className="inventory-table maintenance-table">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Type</th>
                  <th>Scheduled</th>
                  <th>Technician</th>
                  <th>Status</th>
                  <th>Cost</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map(record => {
                  const overdue = isOverdue(record);
                  const busy = rowBusyId === record.id;

                  return (
                    <tr key={record.id}>
                      <td>
                        <strong>{record.asset.name}</strong>
                        <small>
                          {record.asset.assetTag} · {record.asset.categoryName}
                        </small>
                        <small>
                          {record.asset.branch || "No branch"} ·{" "}
                          {pretty(record.asset.status)}
                        </small>
                      </td>
                      <td>
                        <span
                          className={`maintenance-type type-${record.type.toLowerCase()}`}
                        >
                          {maintenanceTypeLabels[record.type] ?? record.type}
                        </span>
                      </td>
                      <td>
                        <span>{dateTimeLabel(record.scheduledAt)}</span>
                        {overdue && (
                          <small className="maintenance-overdue">Overdue</small>
                        )}
                      </td>
                      <td>
                        {record.technician?.fullName ?? (
                          <span className="maintenance-unassigned">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td>
                        <span
                          className={`maintenance-status status-${record.status.toLowerCase()}`}
                        >
                          {maintenanceStatusLabels[record.status] ??
                            pretty(record.status)}
                        </span>
                      </td>
                      <td>{money(record.cost)}</td>
                      <td>
                        <div className="maintenance-row-actions">
                          <button
                            type="button"
                            className="maintenance-action-button"
                            onClick={() => {
                              setDialogError("");
                              setDialog({ mode: "view", record });
                            }}
                          >
                            View
                          </button>

                          {record.status === "SCHEDULED" && (
                            <button
                              type="button"
                              className="maintenance-action-button is-primary"
                              onClick={() => void handleStart(record)}
                              disabled={busy}
                            >
                              {busy ? "Starting…" : "Start"}
                            </button>
                          )}

                          {record.status === "IN_PROGRESS" && (
                            <button
                              type="button"
                              className="maintenance-action-button is-primary"
                              onClick={() => {
                                setDialogError("");
                                setDialog({ mode: "complete", record });
                              }}
                            >
                              Complete
                            </button>
                          )}

                          {(record.status === "SCHEDULED" ||
                            record.status === "IN_PROGRESS") && (
                            <button
                              type="button"
                              className="maintenance-action-button is-danger"
                              onClick={() => {
                                setDialogError("");
                                setDialog({ mode: "cancel", record });
                              }}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {data.records.length >= 400 && (
          <p className="embedded-inventory-limit-note">
            Showing the 400 most recent work orders. Older service history
            remains stored in the database.
          </p>
        )}
      </section>

      <section className="inventory-supporting-info">
        <div>
          <strong>Active Work Orders</strong>
          <span>
            {(data.stats.scheduled + data.stats.inProgress).toLocaleString(
              "en-PH"
            )}{" "}
            scheduled or in progress
          </span>
        </div>
        <div>
          <strong>Technicians</strong>
          <span>{data.technicians.length} available staff</span>
        </div>
        <div>
          <strong>Maintainable Assets</strong>
          <span>{data.assets.length.toLocaleString("en-PH")} active assets</span>
        </div>
      </section>

      {dialog?.mode === "schedule" && (
        <div
          className="inventory-modal-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeDialog();
          }}
        >
          <section
            className="inventory-modal maintenance-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="schedule-maintenance-title"
          >
            <header className="inventory-modal-header">
              <div>
                <div className="inventory-eyebrow">
                  MAINTENANCE / NEW WORK ORDER
                </div>
                <h2 id="schedule-maintenance-title">Schedule Maintenance</h2>
                <p>Plan servicing or log a repair request for an asset.</p>
              </div>
              <button
                type="button"
                className="inventory-modal-close"
                onClick={closeDialog}
                disabled={saving}
                aria-label="Close maintenance form"
              >
                ×
              </button>
            </header>

            <form className="inventory-modal-form" onSubmit={handleSchedule}>
              <div className="inventory-modal-section-title">
                01 — ASSET AND SCOPE
              </div>

              <div className="inventory-form-grid">
                <label className="inventory-full-field">
                  Asset *
                  <select name="assetId" required defaultValue="">
                    <option value="" disabled>
                      Select an asset
                    </option>
                    {data.assets.map(asset => (
                      <option
                        key={asset.id}
                        value={asset.id}
                        disabled={activeAssetIds.has(asset.id)}
                      >
                        {asset.name} · {asset.assetTag} ·{" "}
                        {pretty(asset.status)}
                        {activeAssetIds.has(asset.id)
                          ? " (active maintenance)"
                          : ""}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Maintenance Type *
                  <select name="type" required defaultValue="PREVENTIVE">
                    <option value="PREVENTIVE">Preventive</option>
                    <option value="CORRECTIVE">Corrective</option>
                  </select>
                </label>

                <label>
                  Technician
                  <select name="technicianId" defaultValue="">
                    <option value="">Unassigned</option>
                    {data.technicians.map(technician => (
                      <option key={technician.id} value={technician.id}>
                        {technician.fullName}
                        {technician.role
                          ? ` · ${
                              technicianRoleLabels[technician.role] ??
                              pretty(technician.role)
                            }`
                          : ""}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Scheduled Date &amp; Time *
                  <input
                    type="datetime-local"
                    name="scheduledAt"
                    required
                    defaultValue={defaultScheduleValue()}
                  />
                </label>

                <label>
                  Estimated Cost (PHP)
                  <input
                    name="cost"
                    inputMode="decimal"
                    maxLength={13}
                    pattern="\d{1,10}(\.\d{1,2})?"
                    placeholder="0.00"
                  />
                </label>

                <label className="inventory-full-field">
                  Work Description *
                  <textarea
                    name="description"
                    required
                    minLength={3}
                    maxLength={2000}
                    rows={4}
                    placeholder="Describe the servicing or repair to be performed."
                  />
                </label>

                <label className="inventory-full-field">
                  Planning Notes
                  <textarea
                    name="notes"
                    maxLength={2000}
                    rows={2}
                    placeholder="Optional parts, access instructions, or preparation notes."
                  />
                </label>
              </div>

              <p className="inventory-edit-hint">
                Scheduling does not change the asset status. The asset becomes
                Under Maintenance when the work is started.
              </p>

              {dialogError && (
                <p className="maintenance-dialog-error" role="alert">
                  {dialogError}
                </p>
              )}

              <footer className="inventory-modal-actions">
                <button
                  type="button"
                  className="inventory-secondary-button"
                  onClick={closeDialog}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inventory-primary-button"
                  disabled={saving}
                >
                  {saving ? "Scheduling…" : "Schedule Maintenance"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {dialog?.mode === "complete" && (
        <div
          className="inventory-modal-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeDialog();
          }}
        >
          <section
            className="inventory-modal maintenance-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="complete-maintenance-title"
          >
            <header className="inventory-modal-header">
              <div>
                <div className="inventory-eyebrow">
                  MAINTENANCE / {dialog.record.asset.assetTag}
                </div>
                <h2 id="complete-maintenance-title">Complete Maintenance</h2>
                <p>Record the work performed and the final service cost.</p>
              </div>
              <button
                type="button"
                className="inventory-modal-close"
                onClick={closeDialog}
                disabled={saving}
                aria-label="Close completion form"
              >
                ×
              </button>
            </header>

            <form className="inventory-modal-form" onSubmit={handleComplete}>
              <div className="maintenance-dialog-summary">
                <div>
                  <small>Asset</small>
                  <strong>{dialog.record.asset.name}</strong>
                  <span>{dialog.record.asset.assetTag}</span>
                </div>
                <div>
                  <small>Type</small>
                  <strong>
                    {maintenanceTypeLabels[dialog.record.type] ??
                      dialog.record.type}
                  </strong>
                  <span>{dateTimeLabel(dialog.record.scheduledAt)}</span>
                </div>
                <div>
                  <small>Technician</small>
                  <strong>
                    {dialog.record.technician?.fullName ?? "Unassigned"}
                  </strong>
                  <span>{dialog.record.asset.categoryName}</span>
                </div>
              </div>

              <div className="inventory-modal-section-title">
                01 — WORK COMPLETED
              </div>

              <div className="inventory-form-grid">
                <input
                  type="hidden"
                  name="maintenanceId"
                  value={dialog.record.id}
                />

                <label className="inventory-full-field">
                  Work Performed *
                  <textarea
                    name="notes"
                    required
                    minLength={3}
                    maxLength={2000}
                    rows={4}
                    placeholder="Summarize the repair, parts replaced, and testing performed."
                  />
                </label>

                <label>
                  Final Cost (PHP)
                  <input
                    name="cost"
                    inputMode="decimal"
                    maxLength={13}
                    pattern="\d{1,10}(\.\d{1,2})?"
                    defaultValue={dialog.record.cost ?? ""}
                    placeholder="0.00"
                  />
                </label>
              </div>

              <p className="inventory-edit-hint">
                The asset returns to Assigned when it has an active custodian,
                otherwise to Available. Adjust the asset condition separately if
                the repair did not restore it.
              </p>

              {dialogError && (
                <p className="maintenance-dialog-error" role="alert">
                  {dialogError}
                </p>
              )}

              <footer className="inventory-modal-actions">
                <button
                  type="button"
                  className="inventory-secondary-button"
                  onClick={closeDialog}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inventory-primary-button"
                  disabled={saving}
                >
                  {saving ? "Completing…" : "Mark as Completed"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {dialog?.mode === "cancel" && (
        <div
          className="inventory-modal-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeDialog();
          }}
        >
          <section
            className="inventory-modal maintenance-modal maintenance-cancel-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-maintenance-title"
          >
            <header className="inventory-modal-header">
              <div>
                <div className="inventory-eyebrow">
                  MAINTENANCE / {dialog.record.asset.assetTag}
                </div>
                <h2 id="cancel-maintenance-title">Cancel Maintenance</h2>
                <p>
                  This keeps the record in the service history as cancelled.
                </p>
              </div>
              <button
                type="button"
                className="inventory-modal-close"
                onClick={closeDialog}
                disabled={saving}
                aria-label="Close cancellation form"
              >
                ×
              </button>
            </header>

            <form className="inventory-modal-form" onSubmit={handleCancel}>
              <div className="maintenance-dialog-summary">
                <div>
                  <small>Asset</small>
                  <strong>{dialog.record.asset.name}</strong>
                  <span>{dialog.record.asset.assetTag}</span>
                </div>
                <div>
                  <small>Status</small>
                  <strong>
                    {maintenanceStatusLabels[dialog.record.status] ??
                      dialog.record.status}
                  </strong>
                  <span>{dateTimeLabel(dialog.record.scheduledAt)}</span>
                </div>
              </div>

              <div className="inventory-form-grid">
                <input
                  type="hidden"
                  name="maintenanceId"
                  value={dialog.record.id}
                />

                <label className="inventory-full-field">
                  Reason for Cancellation
                  <textarea
                    name="reason"
                    maxLength={1000}
                    rows={3}
                    placeholder="Optional — e.g. asset replaced, work no longer required."
                  />
                </label>
              </div>

              {dialog.record.status === "IN_PROGRESS" && (
                <p className="inventory-edit-hint">
                  This asset is currently Under Maintenance. Cancelling restores
                  it to Assigned or Available based on its active custodian.
                </p>
              )}

              {dialogError && (
                <p className="maintenance-dialog-error" role="alert">
                  {dialogError}
                </p>
              )}

              <footer className="inventory-modal-actions">
                <button
                  type="button"
                  className="inventory-secondary-button"
                  onClick={closeDialog}
                  disabled={saving}
                >
                  Keep Maintenance
                </button>
                <button
                  type="submit"
                  className="inventory-primary-button maintenance-danger-button"
                  disabled={saving}
                >
                  {saving ? "Cancelling…" : "Cancel Maintenance"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {dialog?.mode === "view" && (
        <div
          className="inventory-modal-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeDialog();
          }}
        >
          <section
            className="inventory-modal maintenance-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="view-maintenance-title"
          >
            <header className="inventory-modal-header">
              <div>
                <div className="inventory-eyebrow">
                  MAINTENANCE / WORK ORDER
                </div>
                <h2 id="view-maintenance-title">
                  {dialog.record.asset.name}
                </h2>
                <p>
                  {dialog.record.asset.assetTag} ·{" "}
                  {dialog.record.asset.categoryName}
                </p>
              </div>
              <button
                type="button"
                className="inventory-modal-close"
                onClick={closeDialog}
                aria-label="Close maintenance details"
              >
                ×
              </button>
            </header>

            <div className="inventory-review maintenance-review">
              <section className="inventory-review-section">
                <h3>Work Order</h3>
                <div className="inventory-review-grid">
                  <div className="inventory-review-item">
                    <small>Type</small>
                    <strong>
                      {maintenanceTypeLabels[dialog.record.type] ??
                        dialog.record.type}
                    </strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Status</small>
                    <span
                      className={`maintenance-status status-${dialog.record.status.toLowerCase()}`}
                    >
                      {maintenanceStatusLabels[dialog.record.status] ??
                        dialog.record.status}
                    </span>
                  </div>
                  <div className="inventory-review-item">
                    <small>Technician</small>
                    <strong>
                      {dialog.record.technician?.fullName ?? "Unassigned"}
                    </strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Cost</small>
                    <strong>{money(dialog.record.cost)}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Scheduled</small>
                    <strong>{dateTimeLabel(dialog.record.scheduledAt)}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Started</small>
                    <strong>{dateTimeLabel(dialog.record.startedAt)}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Completed</small>
                    <strong>{dateTimeLabel(dialog.record.completedAt)}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Asset Status</small>
                    <strong>{pretty(dialog.record.asset.status)}</strong>
                  </div>
                </div>
              </section>

              <section className="inventory-review-section">
                <h3>Work Description</h3>
                <p className="maintenance-review-copy">
                  {dialog.record.description}
                </p>
              </section>

              <section className="inventory-review-section">
                <h3>Notes</h3>
                <p className="maintenance-review-copy">
                  {dialog.record.notes ||
                    "No additional notes were recorded for this work order."}
                </p>
              </section>

              <footer className="inventory-modal-actions inventory-review-actions">
                <button
                  type="button"
                  className="inventory-secondary-button"
                  onClick={closeDialog}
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
