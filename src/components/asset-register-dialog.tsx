 "use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createAssetAction } from "@/lib/asset-actions";
import {
  ASSET_BRANCHES,
  ASSET_CONDITIONS,
  ASSET_LIFECYCLE_STATUSES,
  prettyAssetValue,
} from "@/lib/asset-constants";

type Props = {
  categories: { id: string; name: string }[];
  departments: { id: string; name: string; code: string | null }[];
  employees: {
    id: string;
    fullName: string;
    employeeId: string | null;
    departmentName: string | null;
  }[];
  onSuccess?: () => void;
};

type ReviewRow = { section: string; label: string; value: string };

const conditions = ASSET_CONDITIONS;
const statuses = ASSET_LIFECYCLE_STATUSES;

function pretty(value: string) {
  return prettyAssetValue(value);
}

function dateLabel(value: string) {
  if (!value) return "Not provided";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-PH", {
        day: "numeric", month: "long", year: "numeric",
      }).format(date);
}

function costLabel(value: string) {
  if (!value) return "Not provided";
  return new Intl.NumberFormat("en-PH", {
    style: "currency", currency: "PHP",
  }).format(Number(value));
}

export default function AssetRegisterDialog({ categories, departments, employees, onSuccess }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"edit" | "review">("edit");
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<{
    title: string;
    message: string;
    field?: string;
  } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const pendingRef = useRef<FormData | null>(null);

  function close() {
    setOpen(false);
    setStep("edit");
    setRows([]);
    setSaveError(null);
    pendingRef.current = null;
    formRef.current?.reset();
  }

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function keyHandler(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }

    window.addEventListener("keydown", keyHandler);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", keyHandler);
    };
  }, [open, saving]);

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    const data = new FormData(form);
    pendingRef.current = data;
    setSaveError(null);
    const val = (key: string) => {
      const value = data.get(key);
      return typeof value === "string" ? value.trim() : "";
    };

    const category = categories.find(item => item.id === val("categoryId"));
    const person = employees.find(item => item.id === val("assignedToEmployeeId"));

    setRows([
      { section: "Asset Identification", label: "Asset Tag", value: val("assetTag") },
      { section: "Asset Identification", label: "Asset Name", value: val("name") },
      { section: "Asset Identification", label: "Category", value: category?.name || "Not selected" },
      { section: "Asset Identification", label: "Branch", value: val("branch") },
      { section: "Asset Identification", label: "Brand", value: val("brand") || "Not provided" },
      { section: "Asset Identification", label: "Model", value: val("model") || "Not provided" },
      { section: "Asset Identification", label: "Serial Number", value: val("serialNumber") || "Not provided" },
      { section: "Asset Identification", label: "Property Number", value: val("propertyNumber") || "Not provided" },
      { section: "Asset Identification", label: "Location", value: val("location") || "Not provided" },
      { section: "Asset Identification", label: "Department", value: departments.find(item => item.id === val("departmentId"))?.name || person?.departmentName || "Not provided" },

      { section: "Custodian Information", label: "Item Custodian", value: person?.fullName || "Not assigned" },
      { section: "Custodian Information", label: "Employee ID", value: person?.employeeId || "Not provided" },
      { section: "Custodian Information", label: "Department", value: person?.departmentName || "Not provided" },
      { section: "Custodian Information", label: "Assignment", value: person ? "Active assignment will be created" : "No initial assignment" },

      { section: "Purchase & Warranty", label: "Purchase Date", value: dateLabel(val("purchaseDate")) },
      { section: "Purchase & Warranty", label: "Purchase Cost", value: costLabel(val("purchaseCost")) },
      { section: "Purchase & Warranty", label: "Warranty Expiration", value: dateLabel(val("warrantyExpiresAt")) },
      { section: "Purchase & Warranty", label: "Supplier", value: val("supplier") || "Not provided" },

      { section: "Condition & Status", label: "Condition", value: pretty(val("condition")) },
      { section: "Condition & Status", label: "Resulting Status", value: person ? "ASSIGNED" : pretty(val("status")) },
      { section: "Condition & Status", label: "Notes", value: val("notes") || "Not provided" },
    ]);
    setStep("review");
  }

  async function confirmSave() {
    const submittedData = pendingRef.current;

    if (!submittedData || saving) return;

    setSaving(true);
    setSaveError(null);

    try {
      const result = await createAssetAction(submittedData);

      // Ignore a response if the user has already closed the form.
      if (pendingRef.current !== submittedData) return;

      if (!result.success) {
        setSaveError({
          title:
            result.code === "duplicate"
              ? "Duplicate Asset Information"
              : result.code === "custodian"
                ? "Employee Selection Needs Attention"
                : result.code === "category"
                  ? "Category Unavailable"
                  : result.code === "validation"
                    ? "Please Check Asset Details"
                    : "Unable to Save Asset",
          message: result.message,
          field: result.field,
        });
        return;
      }

      if (onSuccess) {
        close();
        onSuccess();
      } else {
        router.push("/assets?success=asset-created");
      }
    } catch (error) {
      console.error("Asset registration request failed:", error);

      if (pendingRef.current !== submittedData) return;

      setSaveError({
        title: "Registration Request Failed",
        message:
          "The request could not be completed. Your entered information has been retained. Return to the form and try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button type="button" className="inventory-primary-button" onClick={() => {
        setSaveError(null);
        setOpen(true);
      }}>
        + Register Asset
      </button>

      {open && (
        <div
          className="inventory-modal-backdrop"
          onMouseDown={event => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <section className="inventory-modal" role="dialog" aria-modal="true" aria-labelledby="inventory-modal-title">
            <header className="inventory-modal-header">
              <div>
                <div className="inventory-eyebrow">ASSET INVENTORY / NEW RECORD</div>
                <h2 id="inventory-modal-title">
                  {step === "edit" ? "Register New Asset" : "Review Asset Details"}
                </h2>
                <p>
                  {step === "edit"
                    ? "Enter equipment, branch, and custodian information."
                    : "Check all details carefully before saving."}
                </p>
              </div>
              <button type="button" className="inventory-modal-close" onClick={close} aria-label="Close popup">×</button>
            </header>

            <form ref={formRef} className="inventory-modal-form" onSubmit={review}>
              <div hidden={step !== "edit"}>
                <div className="inventory-modal-section-title">01 — ASSET IDENTIFICATION</div>
                <div className="inventory-form-grid">
                  <label>Asset Tag *
                    <input name="assetTag" required maxLength={50} placeholder="e.g. BUG-ICT-001" />
                  </label>
                  <label>Asset Name *
                    <input name="name" required maxLength={150} placeholder="e.g. Laptop, Printer, Desktop" />
                  </label>
                  <label>Category *
                    <select name="categoryId" required defaultValue="">
                      <option value="" disabled>Select category</option>
                      {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </label>
                  <label>Branch *
                    <select name="branch" required defaultValue="">
                      <option value="" disabled>Select branch or office</option>
                      {ASSET_BRANCHES.map(branch => <option key={branch} value={branch}>{branch}</option>)}
                    </select>
                  </label>
                  <label>Brand
                    <input name="brand" maxLength={100} placeholder="e.g. Dell" />
                  </label>
                  <label>Model
                    <input name="model" maxLength={100} />
                  </label>
                  <label>Serial Number
                    <input name="serialNumber" maxLength={150} />
                  </label>
                  <label>Property Number
                    <input name="propertyNumber" maxLength={100} />
                  </label>
                  <label>Department
                    <select name="departmentId" defaultValue="">
                      <option value="">No department</option>
                      {departments.map(department => (
                        <option key={department.id} value={department.id}>
                          {department.name}{department.code ? ` · ${department.code}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>Specific Location
                    <input name="location" maxLength={150} placeholder="e.g. 2nd Floor, Finance Office" />
                  </label>
                </div>

                <div className="inventory-modal-section-title">02 — CUSTODIAN INFORMATION</div>
                <div className="inventory-form-grid">
                  <label className="inventory-full-field">
                    Employee Custodian (Optional)
                    <select name="assignedToEmployeeId" defaultValue="">
                      <option value="">No custodian — keep unassigned</option>
                      {employees.map(person => (
                        <option key={person.id} value={person.id}>
                          {person.fullName}
                          {person.employeeId ? ` · ${person.employeeId}` : ""}
                          {person.departmentName ? ` · ${person.departmentName}` : ""}
                        </option>
                      ))}
                    </select>
                    <small className="inventory-custodian-hint">
                      Only active employees in the Employee Directory are listed. Selecting an employee
                      automatically marks this asset as ASSIGNED and synchronizes its department to the
                      employee&apos;s department.
                    </small>
                  </label>
                </div>

                <div className="inventory-modal-section-title">03 — PURCHASE AND WARRANTY</div>
                <div className="inventory-form-grid">
                  <label>Purchase Date<input name="purchaseDate" type="date" /></label>
                  <label>Purchase Cost (PHP)<input name="purchaseCost" type="number" min="0" step="0.01" placeholder="0.00" /></label>
                  <label>Warranty Expiration<input name="warrantyExpiresAt" type="date" /></label>
                  <label>Supplier<input name="supplier" maxLength={150} /></label>
                </div>

                <div className="inventory-modal-section-title">04 — CONDITION AND STATUS</div>
                <div className="inventory-form-grid">
                  <label>Condition
                    <select name="condition" defaultValue="GOOD">
                      {conditions.map(v => <option key={v} value={v}>{pretty(v)}</option>)}
                    </select>
                  </label>
                  <label>Initial Status
                    <select name="status" defaultValue="AVAILABLE">
                      {statuses.map(v => <option key={v} value={v}>{pretty(v)}</option>)}
                    </select>
                  </label>
                  <label className="inventory-full-field">
                    Notes<textarea name="notes" rows={3} maxLength={2000} placeholder="Additional equipment details..." />
                  </label>
                </div>

                {categories.length === 0 && (
                  <div className="inventory-modal-warning">Create an asset category before registering an asset.</div>
                )}

                <footer className="inventory-modal-actions">
                  <button type="button" className="inventory-secondary-button" onClick={close}>Cancel</button>
                  <button type="submit" className="inventory-primary-button" disabled={categories.length === 0}>Review Details →</button>
                </footer>
              </div>

              {step === "review" && (
                <div className="inventory-review">
                  <div className="inventory-review-notice">
                    <span>✓</span> Review your information. Nothing has been saved yet.
                  </div>
                  {["Asset Identification", "Custodian Information", "Purchase & Warranty", "Condition & Status"].map(section => (
                    <section className="inventory-review-section" key={section}>
                      <h3>{section}</h3>
                      <div className="inventory-review-grid">
                        {rows.filter(row => row.section === section).map(row => (
                          <div className="inventory-review-item" key={row.label}>
                            <small>{row.label}</small>
                            <strong>{row.value}</strong>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                  <footer className="inventory-modal-actions inventory-review-actions">
                    <button type="button" className="inventory-secondary-button" onClick={() => setStep("edit")} disabled={saving}>← Back to Edit</button>
                    <button type="button" className="inventory-primary-button" onClick={confirmSave} disabled={saving}>
                      {saving ? "Saving Asset..." : "Confirm & Save Asset"}
                    </button>
                  </footer>
                </div>
              )}
            </form>
          </section>

          {saveError && (
            <div className="inventory-modal-backdrop inventory-save-error-backdrop">
              <section
                className="inventory-save-error-panel"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="asset-save-error-title"
              >
                <div className="inventory-save-error-icon">!</div>

                <div className="inventory-eyebrow">
                  ASSET REGISTRATION / ACTION REQUIRED
                </div>

                <h2 id="asset-save-error-title">{saveError.title}</h2>
                <p>{saveError.message}</p>

                {saveError.field && (
                  <div className="inventory-save-error-field">
                    <small>FIELD TO CHECK</small>
                    <strong>{saveError.field}</strong>
                  </div>
                )}

                <div className="inventory-save-error-actions">
                  <button
                    type="button"
                    className="inventory-secondary-button"
                    onClick={() => {
                      setSaveError(null);
                      setStep("edit");
                    }}
                    disabled={saving}
                  >
                    ← Back to Edit
                  </button>

                  <button
                    type="button"
                    className="inventory-primary-button"
                    onClick={close}
                  >
                    Close Registration
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </>
  );
}
