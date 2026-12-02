"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getManagedUsers,
  updateManagedUser,
  resetManagedUserPassword,
} from "@/lib/user-management-actions";

type UserRecord = Awaited<ReturnType<typeof getManagedUsers>>[number];

type Draft = {
  accountStatus: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  assetRole: "ASSET_MANAGER" | "ASSIGNED_ASSET_VIEWER" | "ADMINISTRATOR" | null;
  helpdeskRole: "MANAGER" | "TECHNICIAN" | null;
};

const assetLabels: Record<string, string> = {
  ASSET_MANAGER: "Asset Manager",
  ASSIGNED_ASSET_VIEWER: "Assigned Asset Viewer",
  ADMINISTRATOR: "Asset Administrator",
};

const helpdeskLabels: Record<string, string> = {
  MANAGER: "Helpdesk Manager",
  TECHNICIAN: "Helpdesk Technician",
};

const statusLabels: Record<string, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SUSPENDED: "Suspended",
};

export default function UserManagement() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmingEdit, setConfirmingEdit] = useState(false);

  const [resettingUser, setResettingUser] = useState<UserRecord | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [confirmingReset, setConfirmingReset] = useState(false);

  const [errorPopup, setErrorPopup] = useState("");
  const [successPopup, setSuccessPopup] = useState("");

  const refreshUsers = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);

    try {
      const result = await getManagedUsers();
      setUsers(result);
    } catch {
      setErrorPopup("Unable to load accounts. Please refresh and try again.");
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const run = async () => {
      await refreshUsers();
    };
    void run();

    const timer = window.setInterval(() => {
      if (!document.hidden) void refreshUsers(false);
    }, 30000);

    return () => window.clearInterval(timer);
  }, [refreshUsers]);

  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      const searchText =
        `${user.fullName} ${user.email} ${user.employeeId ?? ""}`.toLowerCase();

      return searchText.includes(search.toLowerCase()) &&
        (filter === "ALL" || user.accountStatus === filter);
    });
  }, [users, search, filter]);

  const onlineCount = users.filter((user) => user.isOnline).length;
  const pendingCount = users.filter((user) => user.accountStatus === "PENDING").length;
  const approvedCount = users.filter((user) => user.accountStatus === "APPROVED").length;

  function openEdit(user: UserRecord) {
    setErrorPopup("");
    setEditingUser(user);
    setDraft({
      accountStatus: user.accountStatus,
      assetRole: user.assetRole,
      helpdeskRole: user.helpdeskRole,
    });
  }

  function closeEdit() {
    if (saving) return;
    setEditingUser(null);
    setDraft(null);
    setConfirmingEdit(false);
  }

  function openReset(user: UserRecord) {
    setErrorPopup("");
    setResettingUser(user);
    setNewPassword("");
    setConfirmPassword("");
    setConfirmingReset(false);
  }

  function closeReset() {
    if (saving) return;
    setResettingUser(null);
    setNewPassword("");
    setConfirmPassword("");
    setConfirmingReset(false);
  }

  function reviewEdit() {
    if (!draft) return;

    const needsRole =
      draft.accountStatus !== "REJECTED" &&
      draft.accountStatus !== "SUSPENDED";

    if (needsRole && !draft.assetRole && !draft.helpdeskRole) {
      setErrorPopup(
        "No role assigned. Please select at least one Asset Inventory or Helpdesk role before saving."
      );
      return;
    }

    if (
      draft.accountStatus === "PENDING" &&
      (draft.assetRole || draft.helpdeskRole)
    ) {
      setErrorPopup(
        "This account is still marked Pending. Set Account Status to Approved before saving so the user can sign in."
      );
      return;
    }

    setErrorPopup("");
    setConfirmingEdit(true);
  }

  async function saveEdit() {
    if (!editingUser || !draft) return;

    setSaving(true);
    setConfirmingEdit(false);

    try {
      const result = await updateManagedUser({
        userId: editingUser.id,
        ...draft,
      });

      if (!result.success) {
        setErrorPopup(result.message);
        return;
      }

      setEditingUser(null);
      setDraft(null);
      await refreshUsers(false);
      setSuccessPopup(result.message);
    } catch {
      setErrorPopup("Unable to save account changes. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function reviewPasswordReset() {
    if (newPassword.length < 12) {
      setErrorPopup("The new password must contain at least 12 characters.");
      return;
    }

    if (new TextEncoder().encode(newPassword).length > 72) {
      setErrorPopup("The password exceeds the 72-byte security limit.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorPopup("The new password and confirmation do not match.");
      return;
    }

    setErrorPopup("");
    setConfirmingReset(true);
  }

  async function savePasswordReset() {
    if (!resettingUser) return;

    setSaving(true);
    setConfirmingReset(false);

    try {
      const result = await resetManagedUserPassword({
        userId: resettingUser.id,
        newPassword,
        confirmPassword,
      });

      if (!result.success) {
        setErrorPopup(result.message);
        return;
      }

      setResettingUser(null);
      setNewPassword("");
      setConfirmPassword("");
      await refreshUsers(false);
      setSuccessPopup(result.message);
    } catch {
      setErrorPopup("Unable to reset the password. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="um-page">
      <div className="page-heading-row">
        <div>
          <div className="eyebrow">ADMINISTRATION / ACCESS CONTROL</div>
          <h1 className="page-title">User Management</h1>
          <p className="page-subtitle">
            Manage registered accounts, roles, passwords and user activity.
          </p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => void refreshUsers()}
        >
          ↻ Refresh
        </button>
      </div>

      <div className="demo-notice">
        <span>ⓘ</span>
        <span>
          <strong>Administrator control:</strong> Asset and Helpdesk
          permissions are independent. Password resets are handled separately.
        </span>
      </div>

      <div className="stats-grid">
        <div className="glass-card stat-card">
          <div className="stat-label">Total Accounts</div>
          <div className="stat-value">{users.length}</div>
          <div className="stat-foot">Registered users</div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-label">Pending Approval</div>
          <div className="stat-value warning">{pendingCount}</div>
          <div className="stat-foot">Awaiting review</div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-label">Approved Accounts</div>
          <div className="stat-value positive">{approvedCount}</div>
          <div className="stat-foot">Approved users</div>
        </div>

        <div className="glass-card stat-card">
          <div className="stat-label">Currently Online</div>
          <div className="stat-value positive">{onlineCount}</div>
          <div className="stat-foot">Recently active sessions</div>
        </div>
      </div>

      <div className="glass-card glass-card-inner">
        <div className="card-heading">
          <div>
            <h2 className="card-title">Registered Accounts</h2>
            <div className="card-caption">
              Select an action for each registered user.
            </div>
          </div>
        </div>

        <div className="user-toolbar">
          <input
            className="user-search"
            placeholder="Search name, email or employee ID..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <select
            className="user-filter"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="ALL">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </div>

        {loading ? (
          <div className="empty-search">Loading accounts...</div>
        ) : filteredUsers.length === 0 ? (
          <div className="empty-search">No matching accounts found.</div>
        ) : (
          <div className="um-user-list">
            {filteredUsers.map((user) => (
              <article className="um-user-card" key={user.id}>
                <div className="um-user-main">
                  <div className="user-avatar">
                    {user.fullName.slice(0, 1).toUpperCase()}
                  </div>

                  <div className="um-user-identity">
                    <strong>{user.fullName}</strong>
                    <span>{user.email}</span>
                    <small>
                      {user.employeeId || "No employee ID"} · Registered{" "}
                      {new Date(user.createdAt).toLocaleDateString()}
                    </small>
                  </div>

                  <div className="um-user-status">
                    <span className={`presence-badge ${user.isOnline ? "online" : "offline"}`}>
                      <i />
                      {user.isOnline ? "Online" : "Offline"}
                    </span>

                    <span className={`user-status status-${user.accountStatus.toLowerCase()}`}>
                      {statusLabels[user.accountStatus]}
                    </span>
                  </div>
                </div>

                <div className="um-access-grid">
                  <div className="um-access-box">
                    <span className="um-access-label">ASSET INVENTORY</span>
                    <strong>
                      {user.assetRole ? assetLabels[user.assetRole] : "No access"}
                    </strong>
                  </div>

                  <div className="um-access-box">
                    <span className="um-access-label">HELPDESK</span>
                    <strong>
                      {user.helpdeskRole
                        ? helpdeskLabels[user.helpdeskRole]
                        : "No access"}
                    </strong>
                  </div>
                </div>

                {user.systemRole === "SUPER_ADMIN" ? (
                  <div className="protected-user-note">
                    ♜ Protected System Administrator account
                  </div>
                ) : (
                  <div className="um-user-actions">
                    <span className="user-last-login">
                      Last login:{" "}
                      {user.lastLoginAt
                        ? new Date(user.lastLoginAt).toLocaleString()
                        : "Never"}
                    </span>

                    <div className="um-button-group">
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => openReset(user)}
                      >
                        <span>♙</span> Reset Password
                      </button>

                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => openEdit(user)}
                      >
                        <span>✎</span> Edit User
                      </button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      {/* EDIT USER DIALOG */}
      {editingUser && draft && (
        <div
          className="um-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeEdit();
          }}
        >
          <section className="um-dialog" role="dialog" aria-modal="true">
            <div className="um-dialog-header">
              <div>
                <span className="eyebrow">ACCOUNT MANAGEMENT</span>
                <h2>Edit User Access</h2>
                <p>{editingUser.fullName} · {editingUser.email}</p>
              </div>
              <button type="button" className="icon-button" onClick={closeEdit}>×</button>
            </div>

            <div className="um-form-grid">
              <div className="um-field um-field-wide">
                <label htmlFor="um-status">Account Status</label>
                <select
                  id="um-status"
                  value={draft.accountStatus}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      accountStatus: event.target.value as Draft["accountStatus"],
                    })
                  }
                >
                  <option value="PENDING">Pending Approval</option>
                  <option value="APPROVED">Approved</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="SUSPENDED">Suspended</option>
                </select>

                {draft.accountStatus === "PENDING" &&
                  (draft.assetRole || draft.helpdeskRole) && (
                    <div className="um-status-warning" role="status">
                      <strong>Still pending approval</strong>
                      <span>
                        Roles are assigned, but this user cannot sign in until
                        Account Status is set to Approved.
                      </span>
                    </div>
                  )}
              </div>

              <div className="um-permission-panel">
                <div className="um-permission-title">
                  <span className="um-permission-symbol">◈</span>
                  <div>
                    <strong>Asset Inventory</strong>
                    <small>Equipment access permissions</small>
                  </div>
                </div>

                <div className="um-field">
                  <label htmlFor="um-asset-role">Select Asset Role</label>
                  <select
                    id="um-asset-role"
                    value={draft.assetRole ?? ""}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        assetRole: (event.target.value || null) as Draft["assetRole"],
                      })
                    }
                  >
                    <option value="">No Asset Access</option>
                    <option value="ASSET_MANAGER">Asset Manager</option>
                    <option value="ASSIGNED_ASSET_VIEWER">Assigned Asset Viewer</option>
                    <option value="ADMINISTRATOR">Asset Administrator</option>
                  </select>
                </div>

                <small className="um-permission-help">
                  Controls access to asset records only.
                </small>
              </div>

              <div className="um-permission-panel">
                <div className="um-permission-title">
                  <span className="um-permission-symbol">▤</span>
                  <div>
                    <strong>Helpdesk</strong>
                    <small>Ticket management permissions</small>
                  </div>
                </div>

                <div className="um-field">
                  <label htmlFor="um-helpdesk-role">Select Helpdesk Role</label>
                  <select
                    id="um-helpdesk-role"
                    value={draft.helpdeskRole ?? ""}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        helpdeskRole: (event.target.value || null) as Draft["helpdeskRole"],
                      })
                    }
                  >
                    <option value="">No Helpdesk Access</option>
                    <option value="MANAGER">Helpdesk Manager</option>
                    <option value="TECHNICIAN">Helpdesk Technician</option>
                  </select>
                </div>

                <small className="um-permission-help">
                  Controls access to helpdesk tickets only.
                </small>
              </div>
            </div>

            <div className="um-dialog-actions">
              <button type="button" className="secondary-button" onClick={closeEdit}>
                Cancel
              </button>
              <button type="button" className="primary-button" onClick={reviewEdit}>
                Review Changes →
              </button>
            </div>
          </section>
        </div>
      )}

      {/* SEPARATE PASSWORD RESET DIALOG */}
      {resettingUser && (
        <div
          className="um-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeReset();
          }}
        >
          <section className="um-dialog um-password-dialog" role="dialog" aria-modal="true">
            <div className="um-dialog-header">
              <div>
                <span className="eyebrow">ACCOUNT SECURITY</span>
                <h2>Reset User Password</h2>
                <p>{resettingUser.fullName} · {resettingUser.email}</p>
              </div>
              <button type="button" className="icon-button" onClick={closeReset}>×</button>
            </div>

            <div className="um-reset-warning">
              <strong>Administrator password reset</strong>
              <span>
                Set a new password for this user. Their current password
                cannot be viewed. All existing sessions will be revoked.
              </span>
            </div>

            <div className="um-password-fields">
              <div className="um-field">
                <label htmlFor="um-new-password">New Password</label>
                <input
                  id="um-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={72}
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </div>

              <div className="um-field">
                <label htmlFor="um-confirm-password">Confirm New Password</label>
                <input
                  id="um-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={72}
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </div>
            </div>

            <small className="um-password-hint">
              Use at least 12 characters. The password will be securely hashed.
            </small>

            <div className="um-dialog-actions">
              <button type="button" className="secondary-button" onClick={closeReset}>
                Cancel
              </button>
              <button type="button" className="primary-button" onClick={reviewPasswordReset}>
                Continue to Confirmation →
              </button>
            </div>
          </section>
        </div>
      )}

      {/* EDIT CONFIRMATION */}
      {confirmingEdit && editingUser && draft && (
        <div className="um-overlay um-overlay-top">
          <section className="um-dialog um-confirm-dialog" role="alertdialog" aria-modal="true">
            <div className="user-popup-icon confirm">?</div>
            <span className="eyebrow">CONFIRM PERMISSIONS</span>
            <h2>Save these changes?</h2>
            <p>Update access for <strong>{editingUser.fullName}</strong>?</p>

            <div className="um-confirm-summary">
              <div><span>Status</span><strong>{statusLabels[draft.accountStatus]}</strong></div>
              <div><span>Asset Inventory</span><strong>{draft.assetRole ? assetLabels[draft.assetRole] : "No access"}</strong></div>
              <div><span>Helpdesk</span><strong>{draft.helpdeskRole ? helpdeskLabels[draft.helpdeskRole] : "No access"}</strong></div>
            </div>

            <p className="um-confirm-note">
              Existing sessions will be revoked. The user must sign in again.
            </p>

            <div className="um-dialog-actions">
              <button type="button" className="secondary-button" onClick={() => setConfirmingEdit(false)} disabled={saving}>
                Go Back
              </button>
              <button type="button" className="primary-button" onClick={saveEdit} disabled={saving}>
                {saving ? "Saving..." : "Confirm & Save"}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* PASSWORD RESET CONFIRMATION */}
      {confirmingReset && resettingUser && (
        <div className="um-overlay um-overlay-top">
          <section className="um-dialog um-confirm-dialog" role="alertdialog" aria-modal="true">
            <div className="user-popup-icon confirm">!</div>
            <span className="eyebrow">SECURITY CONFIRMATION</span>
            <h2>Reset this password?</h2>
            <p>
              You are changing the password for <strong>{resettingUser.fullName}</strong>.
            </p>
            <div className="um-confirm-note">
              The old password will stop working. All current sessions will be revoked.
            </div>

            <div className="um-dialog-actions">
              <button type="button" className="secondary-button" onClick={() => setConfirmingReset(false)} disabled={saving}>
                Go Back
              </button>
              <button type="button" className="primary-button" onClick={savePasswordReset} disabled={saving}>
                {saving ? "Resetting..." : "Confirm Reset"}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ERROR DIALOG */}
      {errorPopup && (
        <div className="um-overlay um-overlay-top">
          <section className="um-dialog um-confirm-dialog" role="alertdialog" aria-modal="true">
            <div className="user-popup-icon error">!</div>
            <span className="eyebrow">ACTION REQUIRED</span>
            <h2>Unable to Complete Action</h2>
            <p>{errorPopup}</p>
            <button type="button" className="primary-button um-full-button" onClick={() => setErrorPopup("")}>
              Okay
            </button>
          </section>
        </div>
      )}

      {/* SUCCESS DIALOG */}
      {successPopup && (
        <div className="um-overlay um-overlay-top">
          <section className="um-dialog um-confirm-dialog" role="dialog" aria-modal="true">
            <div className="user-popup-icon success">✓</div>
            <span className="eyebrow">SUCCESS</span>
            <h2>Changes Completed</h2>
            <p>{successPopup}</p>
            <button type="button" className="primary-button um-full-button" onClick={() => setSuccessPopup("")}>
              Done
            </button>
          </section>
        </div>
      )}
    </section>
  );
}
