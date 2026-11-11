"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { updateAssetAction } from "@/lib/asset-actions";
import { ASSET_BRANCHES, ASSET_CONDITIONS } from "@/lib/asset-constants";

type AssetRecord = {
  id: string;
  assetTag: string;
  name: string;
  categoryId: string;
  brand: string | null;
  model: string | null;
  branch: string | null;
  departmentId: string | null;
  location: string | null;
  serialNumber: string | null;
  propertyNumber: string | null;
  purchaseDate: string | null;
  purchaseCost: string | null;
  warrantyExpiresAt: string | null;
  supplier: string | null;
  condition: "NEW" | "GOOD" | "FAIR" | "POOR";
  status: string;
  notes: string | null;
  custodianName: string;
  custodianEmployeeStatus: boolean | null;
};

type Props = {
  asset: AssetRecord;
  categories: { id: string; name: string; isActive?: boolean }[];
  departments: { id: string; name: string; code: string | null }[];
  onSaved?: () => void;
};

type Draft = {
  name: string;
  categoryId: string;
  brand: string;
  model: string;
  branch: string;
  departmentId: string;
  location: string;
  serialNumber: string;
  propertyNumber: string;
  purchaseDate: string;
  purchaseCost: string;
  warrantyExpiresAt: string;
  supplier: string;
  condition: AssetRecord["condition"];
  notes: string;
};

type SaveError = {
  title: string;
  message: string;
  field?: string;
};

function pretty(value: string) {
  return value.replaceAll("_", " ");
}

function dateInput(value: string | null) {
  return value ? value.slice(0, 10) : "";
}

function draftFromAsset(asset: AssetRecord): Draft {
  return {
    name: asset.name,
    categoryId: asset.categoryId,
    brand: asset.brand ?? "",
    model: asset.model ?? "",
    branch: asset.branch ?? "",
    departmentId: asset.departmentId ?? "",
    location: asset.location ?? "",
    serialNumber: asset.serialNumber ?? "",
    propertyNumber: asset.propertyNumber ?? "",
    purchaseDate: dateInput(asset.purchaseDate),
    purchaseCost: asset.purchaseCost ?? "",
    warrantyExpiresAt: dateInput(asset.warrantyExpiresAt),
    supplier: asset.supplier ?? "",
    condition: asset.condition,
    notes: asset.notes ?? "",
  };
}

export default function AssetEditDialog({
  asset,
  categories,
  departments,
  onSaved,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"edit" | "review">("edit");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);
  const [draft, setDraft] = useState<Draft>(draftFromAsset(asset));

  const custodianEmployeeStatusLabel = !asset.custodianName
    ? "No custodian"
    : asset.custodianEmployeeStatus === null
      ? "Not linked to Employee record"
      : asset.custodianEmployeeStatus
        ? "ACTIVE"
        : "INACTIVE";

  const custodianEmployeeStatusClass =
    !asset.custodianName || asset.custodianEmployeeStatus === null
      ? "unavailable"
      : asset.custodianEmployeeStatus
        ? "active"
        : "inactive";

  function openEditor() {
    setDraft(draftFromAsset(asset));
    setError(null);
    setStep("edit");
    setOpen(true);
  }

  function closeEditor() {
    if (saving) return;
    setOpen(false);
    setError(null);
    setStep("edit");
  }

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft(current => ({ ...current, [key]: value }));
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    setError(null);
    setStep("review");
  }

  async function saveChanges() {
    if (saving) return;
    setSaving(true);
    setError(null);

    const formData = new FormData();
    formData.set("assetId", asset.id);
    Object.entries(draft).forEach(([key, value]) => formData.set(key, value));

    try {
      const result = await updateAssetAction(formData);
      if (!result.success) {
        setError({
          title: "Unable to Update Asset",
          message: result.message,
          field: result.field,
        });
        return;
      }

      setOpen(false);
      setStep("edit");
      if (onSaved) onSaved();
      else router.refresh();
    } catch (cause) {
      console.error("Asset edit request failed:", cause);
      setError({
        title: "Update Request Failed",
        message:
          "The update could not be completed. Your edited details are still available. Please try again.",
        field: "Update Request",
      });
    } finally {
      setSaving(false);
    }
  }

  const selectedCategory = categories.find(
    category => category.id === draft.categoryId
  );
  const selectedDepartment = departments.find(
    department => department.id === draft.departmentId
  );

  if (!open) {
    return (
      <button type="button" className="inventory-edit-trigger" onClick={openEditor}>
        Edit
      </button>
    );
  }

  return (
    <>
      <button type="button" className="inventory-edit-trigger" onClick={openEditor}>
        Edit
      </button>

      <div
        className="inventory-modal-backdrop"
        onMouseDown={event => {
          if (event.target === event.currentTarget) closeEditor();
        }}
      >
        <section
          className="inventory-modal inventory-edit-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`edit-asset-title-${asset.id}`}
        >
          <header className="inventory-modal-header">
            <div>
              <div className="inventory-eyebrow">
                ASSET INVENTORY / {asset.assetTag}
              </div>
              <h2 id={`edit-asset-title-${asset.id}`}>
                {step === "edit" ? "Edit Asset Details" : "Review Changes"}
              </h2>
              <p>
                {step === "edit"
                  ? "Update equipment, financial, location, and accountability context."
                  : "Confirm these changes before saving."}
              </p>
            </div>
            <button
              type="button"
              className="inventory-modal-close"
              onClick={closeEditor}
              disabled={saving}
              aria-label="Close edit popup"
            >
              ×
            </button>
          </header>

          {step === "edit" ? (
            <form className="inventory-modal-form" onSubmit={review}>
              <div className="inventory-modal-section-title">
                01 — ASSET IDENTIFICATION
              </div>
              <div className="inventory-form-grid">
                <label>
                  Asset Tag
                  <input value={asset.assetTag} readOnly />
                </label>
                <label>
                  Asset Name *
                  <input
                    value={draft.name}
                    onChange={event => update("name", event.target.value)}
                    required
                    minLength={2}
                    maxLength={150}
                  />
                </label>
                <label>
                  Category *
                  <select
                    value={draft.categoryId}
                    onChange={event => update("categoryId", event.target.value)}
                    required
                  >
                    <option value="" disabled>Select category</option>
                    {categories.map(category => (
                      <option
                        key={category.id}
                        value={category.id}
                        disabled={
                          category.isActive === false &&
                          category.id !== asset.categoryId
                        }
                      >
                        {category.name}
                        {category.isActive === false ? " (inactive)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Branch / Office *
                  <select
                    value={draft.branch}
                    onChange={event => update("branch", event.target.value)}
                    required
                  >
                    <option value="" disabled>Select branch or office</option>
                    {ASSET_BRANCHES.map(branch => (
                      <option key={branch} value={branch}>{branch}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Brand
                  <input
                    value={draft.brand}
                    onChange={event => update("brand", event.target.value)}
                    maxLength={100}
                  />
                </label>
                <label>
                  Model
                  <input
                    value={draft.model}
                    onChange={event => update("model", event.target.value)}
                    maxLength={100}
                  />
                </label>
                <label>
                  Serial Number
                  <input
                    value={draft.serialNumber}
                    onChange={event => update("serialNumber", event.target.value)}
                    maxLength={150}
                  />
                </label>
                <label>
                  Property Number
                  <input
                    value={draft.propertyNumber}
                    onChange={event => update("propertyNumber", event.target.value)}
                    maxLength={100}
                  />
                </label>
              </div>

              <div className="inventory-modal-section-title">
                02 — LOCATION AND DEPARTMENT
              </div>
              <div className="inventory-form-grid">
                <label>
                  Department
                  <select
                    value={draft.departmentId}
                    onChange={event => update("departmentId", event.target.value)}
                  >
                    <option value="">No department</option>
                    {departments.map(department => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                        {department.code ? ` · ${department.code}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Specific Location
                  <input
                    value={draft.location}
                    onChange={event => update("location", event.target.value)}
                    maxLength={150}
                    placeholder="e.g. 2nd Floor, Finance Office"
                  />
                </label>
              </div>

              <div className="inventory-modal-section-title">
                03 — PURCHASE AND WARRANTY
              </div>
              <div className="inventory-form-grid">
                <label>
                  Purchase Date
                  <input
                    type="date"
                    value={draft.purchaseDate}
                    onChange={event => update("purchaseDate", event.target.value)}
                  />
                </label>
                <label>
                  Purchase Cost (PHP)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={draft.purchaseCost}
                    onChange={event => update("purchaseCost", event.target.value)}
                  />
                </label>
                <label>
                  Warranty Expiration
                  <input
                    type="date"
                    value={draft.warrantyExpiresAt}
                    onChange={event => update("warrantyExpiresAt", event.target.value)}
                  />
                </label>
                <label>
                  Supplier
                  <input
                    value={draft.supplier}
                    onChange={event => update("supplier", event.target.value)}
                    maxLength={150}
                  />
                </label>
              </div>

              <div className="inventory-modal-section-title">
                04 — CONDITION AND NOTES
              </div>
              <div className="inventory-form-grid">
                <label>
                  Condition
                  <select
                    value={draft.condition}
                    onChange={event =>
                      update("condition", event.target.value as Draft["condition"])
                    }
                  >
                    {ASSET_CONDITIONS.map(value => (
                      <option key={value} value={value}>{pretty(value)}</option>
                    ))}
                  </select>
                </label>
                <label className="inventory-full-field">
                  Notes
                  <textarea
                    value={draft.notes}
                    onChange={event => update("notes", event.target.value)}
                    rows={3}
                    maxLength={2000}
                  />
                </label>
              </div>

              <div className="inventory-modal-section-title">
                05 — ACCOUNTABILITY (READ ONLY)
              </div>
              <div className="inventory-edit-readonly-grid">
                <div>
                  <small>Current Custodian</small>
                  <strong>{asset.custodianName || "Not assigned"}</strong>
                </div>
                <div>
                  <small>Employee Status</small>
                  <span className={`inventory-custodian-status is-${custodianEmployeeStatusClass}`}>
                    {custodianEmployeeStatusLabel}
                  </span>
                </div>
                <div>
                  <small>Asset Status</small>
                  <strong>{pretty(asset.status)}</strong>
                </div>
              </div>
              <p className="inventory-edit-hint">
                Custodian and lifecycle status are managed through Assignments,
                Maintenance, and the asset history panel.
              </p>

              <footer className="inventory-modal-actions">
                <button type="button" className="inventory-secondary-button" onClick={closeEditor}>
                  Cancel
                </button>
                <button type="submit" className="inventory-primary-button">
                  Review Changes →
                </button>
              </footer>
            </form>
          ) : (
            <div className="inventory-review">
              <div className="inventory-review-notice">
                <span>✓</span> Review the changes before saving.
              </div>

              <section className="inventory-review-section">
                <h3>Asset Details</h3>
                <div className="inventory-review-grid">
                  <div className="inventory-review-item">
                    <small>Asset Tag</small>
                    <strong>{asset.assetTag}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Asset Name</small>
                    <strong>{draft.name}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Category</small>
                    <strong>{selectedCategory?.name ?? "Not selected"}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Branch</small>
                    <strong>{draft.branch}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Department</small>
                    <strong>{selectedDepartment?.name ?? "No department"}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Location</small>
                    <strong>{draft.location || "Not provided"}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Serial Number</small>
                    <strong>{draft.serialNumber || "Not provided"}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Property Number</small>
                    <strong>{draft.propertyNumber || "Not provided"}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Purchase Date</small>
                    <strong>{draft.purchaseDate || "Not provided"}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Purchase Cost</small>
                    <strong>{draft.purchaseCost ? `₱${draft.purchaseCost}` : "Not provided"}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Warranty Expiration</small>
                    <strong>{draft.warrantyExpiresAt || "Not provided"}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Supplier</small>
                    <strong>{draft.supplier || "Not provided"}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Condition</small>
                    <strong>{pretty(draft.condition)}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Notes</small>
                    <strong>{draft.notes || "Not provided"}</strong>
                  </div>
                </div>
              </section>

              <section className="inventory-review-section">
                <h3>Unchanged Accountability</h3>
                <div className="inventory-review-grid">
                  <div className="inventory-review-item">
                    <small>Custodian</small>
                    <strong>{asset.custodianName || "Not assigned"}</strong>
                  </div>
                  <div className="inventory-review-item">
                    <small>Asset Status</small>
                    <strong>{pretty(asset.status)}</strong>
                  </div>
                </div>
              </section>

              <footer className="inventory-modal-actions inventory-review-actions">
                <button
                  type="button"
                  className="inventory-secondary-button"
                  onClick={() => setStep("edit")}
                  disabled={saving}
                >
                  ← Back to Edit
                </button>
                <button
                  type="button"
                  className="inventory-primary-button"
                  onClick={() => void saveChanges()}
                  disabled={saving}
                >
                  {saving ? "Saving Changes..." : "Confirm & Save"}
                </button>
              </footer>
            </div>
          )}

          {error && (
            <div className="inventory-modal-backdrop inventory-save-error-backdrop">
              <section className="inventory-save-error-panel" role="alertdialog" aria-modal="true">
                <div className="inventory-save-error-icon">!</div>
                <div className="inventory-eyebrow">ASSET UPDATE / ACTION REQUIRED</div>
                <h2>{error.title}</h2>
                <p>{error.message}</p>
                {error.field && (
                  <div className="inventory-save-error-field">
                    <small>FIELD TO CHECK</small>
                    <strong>{error.field}</strong>
                  </div>
                )}
                <div className="inventory-save-error-actions">
                  <button
                    type="button"
                    className="inventory-secondary-button"
                    onClick={() => setError(null)}
                    disabled={saving}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    className="inventory-primary-button"
                    onClick={() => {
                      setError(null);
                      setStep("edit");
                    }}
                    disabled={saving}
                  >
                    Edit Details
                  </button>
                </div>
              </section>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
