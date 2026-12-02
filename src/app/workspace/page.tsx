import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import AuthWireframe from "@/components/auth-wireframe";
import ThemeToggle from "@/components/theme-toggle";
import { OrbitLogoMark } from "@/components/orbitdesk-logo";
import { logoutAction } from "@/lib/auth-actions";

export const metadata = {
  title: "OrbitDesk | My Workspace",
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

type Props = {
  searchParams: Promise<{ error?: string }>;
};

const errorMessages: Record<string, string> = {
  forbidden:
    "You do not have access to that module. Ask an administrator to assign the required role.",
  "admin-required":
    "That area is restricted to the system administrator.",
};

export default function WorkspacePage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <main className="workspace-landing">
      <AuthWireframe className="workspace-wireframe" />
          <section className="workspace-panel">
            Loading your OrbitDesk workspace...
          </section>
        </main>
      }
    >
      <WorkspaceContent searchParams={searchParams} />
    </Suspense>
  );
}

async function WorkspaceContent({ searchParams }: Props) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (user.systemRole === "SUPER_ADMIN") {
    redirect("/");
  }

  const hasAccess = Boolean(user.assetRole || user.helpdeskRole);
  const params = await searchParams;
  const accessError = params.error ? errorMessages[params.error] : null;

  return (
    <main className="workspace-landing">
      <AuthWireframe className="workspace-wireframe" />
      <div className="workspace-ambient" />

      <section className="workspace-panel">
        <header className="workspace-header">
          <Link href="/workspace" className="workspace-brand">
            <span className="workspace-brand-mark"><OrbitLogoMark /></span>
            <span>Orbit<strong>Desk</strong></span>
          </Link>

          <ThemeToggle className="public-theme-toggle" />
          <Link href="/account" className="workspace-logout">
            My account
          </Link>
          <form action={logoutAction}>
            <button className="workspace-logout" type="submit">
              Sign out
            </button>
          </form>
        </header>

        <div className="workspace-content">
          <div className="workspace-eyebrow">
            <span /> PERSONAL WORKSPACE
          </div>

          <h1>
            Welcome, <span>{user.fullName}</span>
          </h1>

          <p className="workspace-description">
            Your OrbitDesk account is active. Your available modules
            depend on the access assigned by your system administrator.
          </p>

          {accessError && (
            <div className="hd-alert hd-alert-error" role="alert">
              <span>!</span>
              <span>{accessError}</span>
            </div>
          )}

          <div className="workspace-access-heading">
            YOUR ASSIGNED ACCESS
          </div>

          {hasAccess ? (
            <div className="workspace-access-list">
              {user.assetRole && (
                <div className="workspace-access-item">
                  <span className="workspace-access-icon">▦</span>
                  <span>
                    <strong>Asset Inventory</strong>
                    <small>{assetLabels[user.assetRole]}</small>
                  </span>
                  <span className="workspace-access-status">ASSIGNED</span>
                </div>
              )}

              {user.helpdeskRole && (
                <Link href="/tickets" className="workspace-access-item">
                  <span className="workspace-access-icon">⌘</span>
                  <span>
                    <strong>Helpdesk</strong>
                    <small>{helpdeskLabels[user.helpdeskRole]}</small>
                  </span>
                  <span className="workspace-access-status">OPEN ↗</span>
                </Link>
              )}
            </div>
          ) : (
            <div className="workspace-no-access">
              <span>◇</span>
              <strong>No module access assigned yet.</strong>
              <p>
                Please contact your system administrator to request
                access to Asset Inventory or Helpdesk.
              </p>
            </div>
          )}

          <p className="workspace-notice">
            Your account permissions are managed centrally by OrbitDesk.
          </p>
        </div>

        <footer className="workspace-footer">
          <span>© ORBITDESK</span>
          <span>SECURE WORKSPACE</span>
        </footer>
      </section>
    </main>
  );
}
