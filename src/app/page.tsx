import { Suspense } from "react";
import { requireAdministrator } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getTicketSummary } from "@/lib/ticket-actions";
import { getSettings } from "@/lib/settings-actions";
import AdminDashboard from "@/components/admin-dashboard";

export const metadata = {
  title: "OrbitDesk | Administrator Dashboard",
};

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="workspace-landing">
          <section className="workspace-panel">
            Loading administrator dashboard...
          </section>
        </main>
      }
    >
      <AdminHomeContent />
    </Suspense>
  );
}

async function AdminHomeContent() {
  const administrator = await requireAdministrator();

  const activeAssets = { archivedAt: null };

  const [
    total,
    available,
    assigned,
    underMaintenance,
    defective,
    retired,
    disposed,
    activeEmployees,
    activeMaintenance,
  ] = await Promise.all([
    prisma.asset.count({ where: activeAssets }),
    prisma.asset.count({ where: { ...activeAssets, status: "AVAILABLE" } }),
    prisma.asset.count({ where: { ...activeAssets, status: "ASSIGNED" } }),
    prisma.asset.count({ where: { ...activeAssets, status: "UNDER_MAINTENANCE" } }),
    prisma.asset.count({ where: { ...activeAssets, status: "DEFECTIVE" } }),
    prisma.asset.count({ where: { ...activeAssets, status: "RETIRED" } }),
    prisma.asset.count({ where: { ...activeAssets, status: "DISPOSED" } }),
    prisma.employee.count({ where: { isActive: true } }),
    prisma.maintenance.count({
      where: { status: { in: ["SCHEDULED", "IN_PROGRESS"] } },
    }),
  ]);

  const assetStats = {
    total,
    available,
    assigned,
    underMaintenance,
    defective,
    retired,
    disposed,
    activeEmployees,
  };

  const [helpdesk, settings] = await Promise.all([
    getTicketSummary(),
    getSettings(),
  ]);

  return (
    <AdminDashboard
      adminName={administrator.fullName}
      defaultTheme={settings.defaultTheme}
      assetStats={assetStats}
      helpdeskStats={{
        total: helpdesk.total,
        active: helpdesk.active,
        urgent: helpdesk.urgent,
        overdue: helpdesk.overdue,
      }}
      maintenanceStats={{ active: activeMaintenance }}
      recentTickets={helpdesk.recent}
    />
  );
}
