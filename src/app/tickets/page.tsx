import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, requireHelpdeskAccess } from "@/lib/auth";
import { logoutAction } from "@/lib/auth-actions";
import AmbientNetwork from "@/components/ambient-network";
import ThemeToggle from "@/components/theme-toggle";
import { OrbitLogoMark } from "@/components/orbitdesk-logo";
import HelpdeskDashboard from "@/components/helpdesk-dashboard";

export const metadata = {
  title: "OrbitDesk | Helpdesk Tickets",
};

const helpdeskRoleLabels: Record<string, string> = {
  MANAGER: "Helpdesk Manager",
  TECHNICIAN: "Helpdesk Technician",
};

export default function TicketsPage() {
  return (
    <Suspense
      fallback={
        <main className="app-root inventory-shell">
          <div className="inventory-content">
            <div className="empty-search">Loading helpdesk tickets...</div>
          </div>
        </main>
      }
    >
      <TicketsContent />
    </Suspense>
  );
}

async function TicketsContent() {
  // The public can submit tickets without an account. Send signed-out
  // visitors straight to the public intake form instead of the login page.
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/request");
  }

  const user = await requireHelpdeskAccess();

  const isSuperAdmin = user.systemRole === "SUPER_ADMIN";
  const roleName = isSuperAdmin
    ? "System Administrator"
    : user.helpdeskRole
      ? helpdeskRoleLabels[user.helpdeskRole]
      : "Helpdesk";

  return (
    <main className="app-root inventory-shell">
      <AmbientNetwork />
      <header className="inventory-topbar">
        <Link href={isSuperAdmin ? "/" : "/tickets"} className="inventory-brand">
          <span className="inventory-brand-mark"><OrbitLogoMark /></span>
          <span>
            Orbit<strong>Desk</strong>
          </span>
        </Link>

        <div className="inventory-topbar-right">
          <ThemeToggle className="inventory-theme-toggle" />
          {(isSuperAdmin || user.assetRole) && (
            <Link href="/assets" className="inventory-secondary-button">
              Asset Inventory
            </Link>
          )}

          <Link href="/account" className="inventory-secondary-button">
            Account
          </Link>

          <div className="inventory-user">
            <span className="inventory-user-dot" />
            <span>
              <strong>{user.fullName}</strong>
              <small>{roleName}</small>
            </span>
          </div>

          <form action={logoutAction}>
            <button className="inventory-logout" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </header>

      <div className="inventory-content">
        <HelpdeskDashboard />
      </div>
    </main>
  );
}
