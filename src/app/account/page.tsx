import { Suspense } from "react";
import Link from "next/link";
import { requireAuthenticatedUser } from "@/lib/auth";
import { logoutAction } from "@/lib/auth-actions";
import { changePasswordAction } from "@/lib/account-actions";
import { prisma } from "@/lib/prisma";
import AmbientNetwork from "@/components/ambient-network";
import ThemeToggle from "@/components/theme-toggle";
import { OrbitLogoMark } from "@/components/orbitdesk-logo";

export const metadata = {
  title: "OrbitDesk | My Account",
};

type Props = {
  searchParams: Promise<{ error?: string; success?: string }>;
};

const assetLabels: Record<string, string> = {
  ASSET_MANAGER: "Asset Manager",
  ASSIGNED_ASSET_VIEWER: "Assigned Asset Viewer",
  ADMINISTRATOR: "Asset Inventory Administrator",
};

const helpdeskLabels: Record<string, string> = {
  MANAGER: "Helpdesk Manager",
  TECHNICIAN: "Helpdesk Technician",
};

const errors: Record<string, string> = {
  invalid: "Enter your current password and a new password of at least 12 characters.",
  mismatch: "The new passwords do not match.",
  current: "Your current password is incorrect.",
  same: "The new password must be different from your current password.",
  "rate-limit": "Too many password changes. Wait a few minutes and try again.",
};

export default function AccountPage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <main className="app-root inventory-shell">
          <div className="inventory-content">
            <div className="empty-search">Loading your account...</div>
          </div>
        </main>
      }
    >
      <AccountContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AccountContent({ searchParams }: Props) {
  const currentUser = await requireAuthenticatedUser();
  const params = await searchParams;

  const user = await prisma.user.findUnique({
    where: { id: currentUser.id },
    select: {
      fullName: true,
      email: true,
      employeeId: true,
      phone: true,
      department: { select: { name: true } },
      systemRole: true,
      assetRole: true,
      helpdeskRole: true,
      lastLoginAt: true,
      createdAt: true,
    },
  });

  if (!user) {
    return null;
  }

  const isSuperAdmin = user.systemRole === "SUPER_ADMIN";
  const error = params.error ? errors[params.error] : null;

  return (
    <main className="app-root inventory-shell">
      <AmbientNetwork />

      <header className="inventory-topbar">
        <Link
          href={isSuperAdmin ? "/" : "/workspace"}
          className="inventory-brand"
        >
          <span className="inventory-brand-mark"><OrbitLogoMark /></span>
          <span>
            Orbit<strong>Desk</strong>
          </span>
        </Link>

        <div className="inventory-topbar-right">
          <ThemeToggle className="inventory-theme-toggle" />
          <Link href={isSuperAdmin ? "/" : "/workspace"} className="inventory-secondary-button">
            Back to workspace
          </Link>
          <form action={logoutAction}>
            <button className="inventory-logout" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </header>

      <div className="inventory-content">
        <section className="hd-page">
          <div className="page-heading-row">
            <div>
              <div className="eyebrow">MY ACCOUNT / SECURITY</div>
              <h1 className="page-title">Account Settings</h1>
              <p className="page-subtitle">
                Review your profile and keep your sign-in credentials current.
              </p>
            </div>
          </div>

          {params.success === "1" && (
            <div className="hd-alert hd-alert-success">
              <span>✓</span>
              <span>Your password has been updated.</span>
            </div>
          )}

          {error && (
            <div className="hd-alert hd-alert-error">
              <span>!</span>
              <span>{error}</span>
            </div>
          )}

          <div className="account-grid">
            <div className="glass-card glass-card-inner">
              <div className="card-heading">
                <div>
                  <h2 className="card-title">Profile</h2>
                  <div className="card-caption">
                    Managed by your system administrator.
                  </div>
                </div>
              </div>

              <dl className="account-details">
                <div>
                  <dt>Full name</dt>
                  <dd>{user.fullName}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{user.email}</dd>
                </div>
                <div>
                  <dt>Employee ID</dt>
                  <dd>{user.employeeId ?? "—"}</dd>
                </div>
                <div>
                  <dt>Phone</dt>
                  <dd>{user.phone ?? "—"}</dd>
                </div>
                <div>
                  <dt>Department</dt>
                  <dd>{user.department?.name ?? "—"}</dd>
                </div>
                <div>
                  <dt>System role</dt>
                  <dd>{isSuperAdmin ? "System Administrator" : "Staff"}</dd>
                </div>
                <div>
                  <dt>Asset access</dt>
                  <dd>
                    {isSuperAdmin
                      ? "Full access"
                      : user.assetRole
                        ? assetLabels[user.assetRole]
                        : "Not assigned"}
                  </dd>
                </div>
                <div>
                  <dt>Helpdesk access</dt>
                  <dd>
                    {isSuperAdmin
                      ? "Full access"
                      : user.helpdeskRole
                        ? helpdeskLabels[user.helpdeskRole]
                        : "Not assigned"}
                  </dd>
                </div>
                <div>
                  <dt>Last sign-in</dt>
                  <dd>
                    {user.lastLoginAt
                      ? user.lastLoginAt.toLocaleString()
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt>Member since</dt>
                  <dd>{user.createdAt.toLocaleDateString()}</dd>
                </div>
              </dl>
            </div>

            <div className="glass-card glass-card-inner">
              <div className="card-heading">
                <div>
                  <h2 className="card-title">Change password</h2>
                  <div className="card-caption">
                    Use at least 12 characters. You will stay signed in on this
                    device.
                  </div>
                </div>
              </div>

              <form action={changePasswordAction} className="account-form">
                <div className="um-field">
                  <label htmlFor="account-current">Current password</label>
                  <input
                    id="account-current"
                    name="currentPassword"
                    type="password"
                    autoComplete="current-password"
                    required
                    maxLength={72}
                  />
                </div>

                <div className="um-field">
                  <label htmlFor="account-new">New password</label>
                  <input
                    id="account-new"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="At least 12 characters"
                    required
                    minLength={12}
                    maxLength={72}
                  />
                </div>

                <div className="um-field">
                  <label htmlFor="account-confirm">Confirm new password</label>
                  <input
                    id="account-confirm"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={12}
                    maxLength={72}
                  />
                </div>

                <button type="submit" className="primary-button">
                  Update password
                </button>
              </form>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
