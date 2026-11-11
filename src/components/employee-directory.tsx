"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  createEmployeeAction,
  updateEmployeeAction,
  setEmployeeActiveAction,
  createEmployeeDepartmentAction,
  linkEmployeeAccountAction,
  unlinkEmployeeAccountAction,
} from "@/lib/employee-actions";
import { ASSET_BRANCHES } from "@/lib/asset-constants";

type EmployeeRecord = {
  id: string;
  employeeId: string | null;
  fullName: string;
  email: string | null;
  phone: string | null;
  branch: string | null;
  departmentId: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  department: { name: string } | null;
  activeAssetCount: number;
  hasLinkedAccount: boolean;
};

type Department = { id: string; name: string };

type AccountOption = {
  id: string;
  fullName: string;
  email: string;
  assetRole: string | null;
  helpdeskRole: string | null;
};

type EmployeeForm = {
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  branch: string;
  departmentId: string;
};

type Props = {
  employees: EmployeeRecord[];
  departments: Department[];
  availableAccounts: AccountOption[];
  isSuperAdmin: boolean;
  onDataChanged?: () => void;
};

const emptyForm: EmployeeForm = {
  employeeId: "",
  fullName: "",
  email: "",
  phone: "",
  branch: "",
  departmentId: "",
};

function dateLabel(value: Date) {
  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export default function EmployeeDirectory({
  employees,
  departments,
  availableAccounts,
  isSuperAdmin,
  onDataChanged,
}: Props) {
  const router = useRouter();

  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ACTIVE");

  const [modalOpen, setModalOpen] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeRecord | null>(null);
  const [form, setForm] = useState<EmployeeForm>(emptyForm);

  const [departmentName, setDepartmentName] = useState("");
  const [departmentSaving, setDepartmentSaving] = useState(false);

  const [statusTarget, setStatusTarget] = useState<EmployeeRecord | null>(null);
  const [linkTarget, setLinkTarget] = useState<EmployeeRecord | null>(null);
  const [unlinkTarget, setUnlinkTarget] = useState<EmployeeRecord | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [linkReview, setLinkReview] = useState(false);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const filteredEmployees = useMemo(() => {
    const query = search.trim().toLowerCase();

    return employees.filter((employee) => {
      const matchesSearch =
        !query ||
        [
          employee.fullName,
          employee.employeeId ?? "",
          employee.email ?? "",
          employee.phone ?? "",
        ].join(" ").toLowerCase().includes(query);

      const matchesBranch =
        branchFilter === "ALL" || employee.branch === branchFilter;

      const matchesDepartment =
        departmentFilter === "ALL" ||
        employee.departmentId === departmentFilter;

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && employee.isActive) ||
        (statusFilter === "INACTIVE" && !employee.isActive);

      return matchesSearch && matchesBranch && matchesDepartment && matchesStatus;
    });
  }, [employees, search, branchFilter, departmentFilter, statusFilter]);

  const activeCount = employees.filter((item) => item.isActive).length;
  const inactiveCount = employees.length - activeCount;
  const assignedAssetCount = employees.reduce(
    (total, item) => total + item.activeAssetCount,
    0
  );

  function showResult(message: string) {
    setNotice(message);
    setError("");

    if (onDataChanged) {
      onDataChanged();
    } else {
      router.refresh();
    }
  }

  function showError(message: string) {
    setError(message);
    setNotice("");
  }

  function openCreate() {
    setError("");
    setEditingEmployee(null);
    setForm(emptyForm);
    setReviewMode(false);
    setModalOpen(true);
  }

  function openEdit(employee: EmployeeRecord) {
    setError("");
    setEditingEmployee(employee);
    setForm({
      employeeId: employee.employeeId ?? "",
      fullName: employee.fullName,
      email: employee.email ?? "",
      phone: employee.phone ?? "",
      branch: employee.branch ?? "",
      departmentId: employee.departmentId ?? "",
    });
    setReviewMode(false);
    setModalOpen(true);
  }

  function closeEditor() {
    if (saving) return;
    setModalOpen(false);
    setReviewMode(false);
    setEditingEmployee(null);
  }

  function updateField<K extends keyof EmployeeForm>(
    key: K,
    value: EmployeeForm[K]
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function reviewEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    setReviewMode(true);
    setError("");
  }

  async function saveEmployee() {
    if (saving) return;
    setSaving(true);
    setError("");

    try {
      const result = editingEmployee
        ? await updateEmployeeAction({
            ...form,
            id: editingEmployee.id,
          })
        : await createEmployeeAction(form);

      if (!result.success) {
        showError(result.message);
        setSaving(false);
        return;
      }

      setModalOpen(false);
      setReviewMode(false);
      setEditingEmployee(null);
      setForm(emptyForm);
      showResult(result.message);
    } catch {
      showError("Unable to save the employee record. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function saveDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (departmentSaving || !departmentName.trim()) return;

    setDepartmentSaving(true);
    setError("");

    try {
      const result = await createEmployeeDepartmentAction({
        name: departmentName,
      });

      if (!result.success) {
        showError(result.message);
        return;
      }

      setDepartmentName("");
      showResult(result.message);
    } catch {
      showError("Unable to create department.");
    } finally {
      setDepartmentSaving(false);
    }
  }

  async function confirmStatusChange() {
    if (!statusTarget || saving) return;
    setSaving(true);
    setError("");

    try {
      const result = await setEmployeeActiveAction({
        id: statusTarget.id,
        isActive: !statusTarget.isActive,
      });

      if (!result.success) {
        showError(result.message);
        return;
      }

      setStatusTarget(null);
      showResult(result.message);
    } catch {
      showError("Unable to update employee status.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmLinkAccount() {
    if (!linkTarget || !selectedAccountId || saving) return;
    setSaving(true);
    setError("");

    try {
      const result = await linkEmployeeAccountAction({
        employeeId: linkTarget.id,
        userId: selectedAccountId,
      });

      if (!result.success) {
        showError(result.message);
        return;
      }

      setLinkTarget(null);
      setSelectedAccountId("");
      setLinkReview(false);
      showResult(result.message);
    } catch {
      showError("Unable to link the account.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmUnlinkAccount() {
    if (!unlinkTarget || saving) return;
    setSaving(true);
    setError("");

    try {
      const result = await unlinkEmployeeAccountAction({
        employeeId: unlinkTarget.id,
      });

      if (!result.success) {
        showError(result.message);
        return;
      }

      setUnlinkTarget(null);
      showResult(result.message);
    } catch {
      showError("Unable to unlink the account.");
    } finally {
      setSaving(false);
    }
  }

  const selectedAccount = availableAccounts.find(
    (account) => account.id === selectedAccountId
  );

  return (
    <>
      <div className="employee-heading">
        <div>
          <div className="inventory-eyebrow">
            ORBITDESK / ASSET MANAGEMENT / PEOPLE
          </div>
          <h1>Employee <span>Directory</span></h1>
          <p>
            Manage employee records independently of OrbitDesk login accounts.
          </p>
        </div>

        <button
          type="button"
          className="inventory-primary-button"
          onClick={openCreate}
        >
          + Add Employee
        </button>
      </div>

      {notice && (
        <div className="inventory-alert inventory-success">
          {notice}
          <button type="button" onClick={() => setNotice("")} aria-label="Dismiss">×</button>
        </div>
      )}

      {error && (
        <div className="inventory-alert inventory-error">
          {error}
          <button type="button" onClick={() => setError("")} aria-label="Dismiss">×</button>
        </div>
      )}

      <section className="inventory-stats employee-stats">
        <article className="inventory-stat">
          <span className="inventory-stat-icon">♙</span>
          <small>Total Employees</small>
          <strong>{employees.length.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Directory records</span>
        </article>
        <article className="inventory-stat">
          <span className="inventory-stat-icon">✓</span>
          <small>Active Employees</small>
          <strong>{activeCount.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Active directory status</span>
        </article>
        <article className="inventory-stat">
          <span className="inventory-stat-icon">○</span>
          <small>Inactive Employees</small>
          <strong>{inactiveCount.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Records retained</span>
        </article>
        <article className="inventory-stat">
          <span className="inventory-stat-icon">◈</span>
          <small>Active Assignments</small>
          <strong>{assignedAssetCount.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Assigned equipment</span>
        </article>
      </section>

      <section className="employee-management-panel">
        <div className="inventory-section-heading">
          <div>
            <h2>Employee Records</h2>
            <p>Search and manage organizational employee profiles.</p>
          </div>
          <span className="inventory-record-count">
            {filteredEmployees.length} DISPLAYED
          </span>
        </div>

        <div className="employee-toolbar">
          <input
            className="employee-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, employee ID, email or phone..."
          />

          <select
            value={branchFilter}
            onChange={(event) => setBranchFilter(event.target.value)}
            aria-label="Filter by branch"
          >
            <option value="ALL">All branches</option>
            {ASSET_BRANCHES.map((branch) => (
              <option key={branch} value={branch}>{branch}</option>
            ))}
          </select>

          <select
            value={departmentFilter}
            onChange={(event) => setDepartmentFilter(event.target.value)}
            aria-label="Filter by department"
          >
            <option value="ALL">All departments</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter by employee status"
          >
            <option value="ACTIVE">Active employees</option>
            <option value="INACTIVE">Inactive employees</option>
            <option value="ALL">All statuses</option>
          </select>
        </div>

        {filteredEmployees.length === 0 ? (
          <div className="inventory-empty">
            <span>♙</span>
            <h3>No employee records found</h3>
            <p>Try changing your search or filters, or add a new employee.</p>
          </div>
        ) : (
          <div className="inventory-table-wrap">
            <table className="inventory-table employee-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Branch</th>
                  <th>Active Assets</th>
                  <th>Login Account</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map((employee) => (
                  <tr key={employee.id}>
                    <td>
                      <strong>{employee.fullName}</strong>
                      <small>{employee.employeeId || "No employee ID"}</small>
                      {employee.email && <small>{employee.email}</small>}
                    </td>
                    <td>{employee.department?.name || "—"}</td>
                    <td>{employee.branch || "—"}</td>
                    <td>
                      <span className="employee-asset-count">
                        {employee.activeAssetCount}
                      </span>
                    </td>
                    <td>
                      {employee.hasLinkedAccount ? (
                        <span className="employee-account-linked">Linked</span>
                      ) : (
                        <span className="employee-account-none">No account</span>
                      )}
                    </td>
                    <td>
                      <span className={`employee-status ${employee.isActive ? "is-active" : "is-inactive"}`}>
                        {employee.isActive ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td>
                      <div className="employee-row-actions">
                        <button type="button" onClick={() => openEdit(employee)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setStatusTarget(employee)}
                        >
                          {employee.isActive ? "Deactivate" : "Activate"}
                        </button>
                        {isSuperAdmin && (
                          employee.hasLinkedAccount ? (
                            <button
                              type="button"
                              className="employee-link-action"
                              onClick={() => setUnlinkTarget(employee)}
                            >
                              Unlink account
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="employee-link-action"
                              disabled={availableAccounts.length === 0}
                              onClick={() => {
                                setSelectedAccountId("");
                                setLinkReview(false);
                                setLinkTarget(employee);
                              }}
                            >
                              Link account
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <details className="inventory-form-details employee-department-details">
        <summary>+ Add department</summary>
        <form className="employee-department-form" onSubmit={saveDepartment}>
          <label>
            Department Name
            <input
              value={departmentName}
              onChange={(event) => setDepartmentName(event.target.value)}
              required
              minLength={2}
              maxLength={100}
              placeholder="e.g. Information Technology"
            />
          </label>
          <button
            className="inventory-secondary-button"
            type="submit"
            disabled={departmentSaving}
          >
            {departmentSaving ? "Creating..." : "Create Department"}
          </button>
        </form>
      </details>

      <section className="inventory-supporting-info">
        <div>
          <strong>Employee Directory</strong>
          <span>Separate from login accounts</span>
        </div>
        <div>
          <strong>Asset Accountability</strong>
          <span>Active asset assignments are tracked</span>
        </div>
        <div>
          <strong>Record Retention</strong>
          <span>Deactivation does not delete history</span>
        </div>
      </section>

      {modalOpen && (
        <div
          className="inventory-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeEditor();
          }}
        >
          <section
            className="inventory-modal employee-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="employee-modal-title"
          >
            <header className="inventory-modal-header">
              <div>
                <div className="inventory-eyebrow">
                  EMPLOYEE DIRECTORY / {editingEmployee ? "UPDATE RECORD" : "NEW RECORD"}
                </div>
                <h2 id="employee-modal-title">
                  {reviewMode ? "Review Employee Details" : editingEmployee ? "Edit Employee" : "Add Employee"}
                </h2>
                <p>
                  {reviewMode
                    ? "Verify the information before saving."
                    : "Employee records do not automatically create login accounts."}
                </p>
              </div>
              <button
                type="button"
                className="inventory-modal-close"
                onClick={closeEditor}
                disabled={saving}
                aria-label="Close popup"
              >
                ×
              </button>
            </header>

            {!reviewMode ? (
              <form className="inventory-modal-form" onSubmit={reviewEmployee}>
                <div className="inventory-modal-section-title">
                  01 — EMPLOYEE INFORMATION
                </div>

                <div className="inventory-form-grid">
                  <label>
                    Full Name *
                    <input
                      value={form.fullName}
                      onChange={(event) => updateField("fullName", event.target.value)}
                      required
                      minLength={2}
                      maxLength={120}
                      placeholder="Employee full name"
                    />
                  </label>

                  <label>
                    Employee ID
                    <input
                      value={form.employeeId}
                      onChange={(event) => updateField("employeeId", event.target.value)}
                      maxLength={50}
                      placeholder="Company employee ID"
                    />
                  </label>

                  <label>
                    Email Address
                    <input
                      type="email"
                      value={form.email}
                      onChange={(event) => updateField("email", event.target.value)}
                      maxLength={190}
                      placeholder="employee@company.com"
                    />
                  </label>

                  <label>
                    Contact Number
                    <input
                      value={form.phone}
                      onChange={(event) => updateField("phone", event.target.value)}
                      maxLength={40}
                      placeholder="Contact number"
                    />
                  </label>
                </div>

                <div className="inventory-modal-section-title">
                  02 — ORGANIZATIONAL ASSIGNMENT
                </div>

                <div className="inventory-form-grid">
                  <label>
                    Branch / Office
                    <select
                      value={form.branch}
                      onChange={(event) => updateField("branch", event.target.value)}
                    >
                      <option value="">Select branch or office</option>
                      {ASSET_BRANCHES.map((branch) => (
                        <option key={branch} value={branch}>{branch}</option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Department
                    <select
                      value={form.departmentId}
                      onChange={(event) => updateField("departmentId", event.target.value)}
                    >
                      <option value="">No department selected</option>
                      {departments.map((department) => (
                        <option key={department.id} value={department.id}>
                          {department.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="employee-directory-note">
                  <strong>No login account required.</strong>
                  <span>
                    This record can be selected as an asset custodian even when
                    the employee has no OrbitDesk account.
                  </span>
                </div>

                <footer className="inventory-modal-actions">
                  <button
                    type="button"
                    className="inventory-secondary-button"
                    onClick={closeEditor}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="inventory-primary-button">
                    Review Details →
                  </button>
                </footer>
              </form>
            ) : (
              <div className="inventory-review">
                <div className="inventory-review-notice">
                  <span>✓</span> No information has been saved yet.
                </div>

                <section className="inventory-review-section">
                  <h3>Employee Information</h3>
                  <div className="inventory-review-grid">
                    <div className="inventory-review-item">
                      <small>Full Name</small>
                      <strong>{form.fullName}</strong>
                    </div>
                    <div className="inventory-review-item">
                      <small>Employee ID</small>
                      <strong>{form.employeeId || "Not provided"}</strong>
                    </div>
                    <div className="inventory-review-item">
                      <small>Email Address</small>
                      <strong>{form.email || "Not provided"}</strong>
                    </div>
                    <div className="inventory-review-item">
                      <small>Contact Number</small>
                      <strong>{form.phone || "Not provided"}</strong>
                    </div>
                    <div className="inventory-review-item">
                      <small>Branch / Office</small>
                      <strong>{form.branch || "Not selected"}</strong>
                    </div>
                    <div className="inventory-review-item">
                      <small>Department</small>
                      <strong>
                        {departments.find((item) => item.id === form.departmentId)?.name || "Not selected"}
                      </strong>
                    </div>
                  </div>
                </section>

                <div className="employee-directory-note">
                  <strong>Login account: Not created</strong>
                  <span>
                    Only the Super Admin can link this record to an existing
                    approved account.
                  </span>
                </div>

                {error && <div className="inventory-alert inventory-error">{error}</div>}

                <footer className="inventory-modal-actions inventory-review-actions">
                  <button
                    type="button"
                    className="inventory-secondary-button"
                    onClick={() => setReviewMode(false)}
                    disabled={saving}
                  >
                    ← Back to Edit
                  </button>
                  <button
                    type="button"
                    className="inventory-primary-button"
                    onClick={saveEmployee}
                    disabled={saving}
                  >
                    {saving ? "Saving..." : "Confirm & Save Employee"}
                  </button>
                </footer>
              </div>
            )}
          </section>
        </div>
      )}

      {statusTarget && (
        <div className="inventory-modal-backdrop">
          <section className="inventory-confirm-panel" role="alertdialog" aria-modal="true">
            <span className="inventory-eyebrow">EMPLOYEE STATUS</span>
            <h2>{statusTarget.isActive ? "Deactivate employee?" : "Activate employee?"}</h2>
            <p>
              {statusTarget.isActive
                ? `Deactivate ${statusTarget.fullName}? Their directory record and assignment history will be retained.`
                : `Reactivate ${statusTarget.fullName} in the Employee Directory?`}
            </p>
            {statusTarget.activeAssetCount > 0 && statusTarget.isActive && (
              <p className="employee-warning">
                This employee currently has {statusTarget.activeAssetCount} active asset assignment(s).
                Transfer or return those assets before deactivation.
              </p>
            )}
            <div className="inventory-modal-actions">
              <button
                type="button"
                className="inventory-secondary-button"
                onClick={() => setStatusTarget(null)}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="inventory-primary-button"
                onClick={confirmStatusChange}
                disabled={saving || (statusTarget.isActive && statusTarget.activeAssetCount > 0)}
              >
                {saving ? "Saving..." : "Confirm"}
              </button>
            </div>
          </section>
        </div>
      )}

      {isSuperAdmin && linkTarget && (
        <div className="inventory-modal-backdrop">
          <section className="inventory-confirm-panel" role="dialog" aria-modal="true">
            <span className="inventory-eyebrow">ACCOUNT LINKING / SUPER ADMIN</span>
            <h2>{linkReview ? "Review Account Link" : "Link Existing Account"}</h2>
            <p>Employee: <strong>{linkTarget.fullName}</strong></p>

            {!linkReview ? (
              <>
                {availableAccounts.length === 0 ? (
                  <p>No approved unlinked login accounts are currently available.</p>
                ) : (
                  <label className="employee-link-select">
                    Approved Login Account
                    <select
                      value={selectedAccountId}
                      onChange={(event) => setSelectedAccountId(event.target.value)}
                    >
                      <option value="">Select an account</option>
                      {availableAccounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.fullName} · {account.email}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="inventory-modal-actions">
                  <button
                    type="button"
                    className="inventory-secondary-button"
                    onClick={() => setLinkTarget(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="inventory-primary-button"
                    disabled={!selectedAccount}
                    onClick={() => setLinkReview(true)}
                  >
                    Review Link →
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="inventory-review-item">
                  <small>Selected account</small>
                  <strong>{selectedAccount?.fullName}</strong>
                  <small>{selectedAccount?.email}</small>
                </div>
                <p className="employee-directory-note">
                  Linking does not change the account's role or approval status.
                </p>
                <div className="inventory-modal-actions">
                  <button
                    type="button"
                    className="inventory-secondary-button"
                    onClick={() => setLinkReview(false)}
                    disabled={saving}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    className="inventory-primary-button"
                    onClick={confirmLinkAccount}
                    disabled={saving}
                  >
                    {saving ? "Linking..." : "Confirm Link"}
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {isSuperAdmin && unlinkTarget && (
        <div className="inventory-modal-backdrop">
          <section className="inventory-confirm-panel" role="alertdialog" aria-modal="true">
            <span className="inventory-eyebrow">ACCOUNT LINKING</span>
            <h2>Unlink login account?</h2>
            <p>
              Remove the account association from <strong>{unlinkTarget.fullName}</strong>?
              The actual login account, password, roles, and sessions will not be deleted.
            </p>
            <div className="inventory-modal-actions">
              <button
                type="button"
                className="inventory-secondary-button"
                onClick={() => setUnlinkTarget(null)}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="inventory-primary-button"
                onClick={confirmUnlinkAccount}
                disabled={saving}
              >
                {saving ? "Unlinking..." : "Confirm Unlink"}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
