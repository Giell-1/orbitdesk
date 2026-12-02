import { Suspense } from "react";
import { requireAssetManagement } from "@/lib/auth";
import { logoutAction } from "@/lib/auth-actions";
import AmbientNetwork from "@/components/ambient-network";
import ThemeToggle from "@/components/theme-toggle";
import { OrbitLogoMark } from "@/components/orbitdesk-logo";
import {
  getEmployeeDirectoryData,
  getAvailableEmployeeAccounts,
} from "@/lib/employee-actions";
import EmployeeDirectory from "@/components/employee-directory";

export const instant = false;

export const metadata = {
  title: "OrbitDesk | Employee Directory",
};

export default function EmployeesPage() {
  return (
    <Suspense
      fallback={
        <main className="app-root inventory-shell">
          <div className="inventory-content">
            <div className="inventory-empty">
              <span>♙</span>
              <h3>Loading Employee Directory</h3>
              <p>Retrieving authorized employee records.</p>
            </div>
          </div>
        </main>
      }
    >
      <EmployeesContent />
    </Suspense>
  );
}

async function EmployeesContent() {
  const user = await requireAssetManagement();
  const { employees, departments } = await getEmployeeDirectoryData();

  const isSuperAdmin = user.systemRole === "SUPER_ADMIN";
  const availableAccounts = isSuperAdmin
    ? await getAvailableEmployeeAccounts()
    : [];

  return (
    <main className="app-root inventory-shell">
      <AmbientNetwork />
      <header className="inventory-topbar">
        <a href="/assets" className="inventory-brand">
          <span className="inventory-brand-mark"><OrbitLogoMark /></span>
          <span>Orbit<strong>Desk</strong></span>
        </a>

        <div className="inventory-topbar-right">
          <ThemeToggle className="inventory-theme-toggle" />
          <div className="inventory-user">
            <span className="inventory-user-dot" />
            <span>
              <strong>{user.fullName}</strong>
              <small>
                {isSuperAdmin
                  ? "System Administrator"
                  : user.assetRole === "ADMINISTRATOR"
                    ? "Asset Inventory Administrator"
                    : "Asset Manager"}
              </small>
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
        <EmployeeDirectory
          employees={employees}
          departments={departments}
          availableAccounts={availableAccounts}
          isSuperAdmin={isSuperAdmin}
        />
      </div>
    </main>
  );
}
