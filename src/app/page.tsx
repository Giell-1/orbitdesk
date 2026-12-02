import { Suspense } from "react";
import { requireAdministrator } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getTicketSummary } from "@/lib/ticket-actions";
import { getSettings } from "@/lib/settings-actions";
import AdminDashboard from "@/components/admin-dashboard";
import { pageForView, type AdminPage } from "@/lib/admin-views";

export const metadata = {
  title: "OrbitDesk | Administrator Dashboard",
};

type Props = {
  searchParams: Promise<{ view?: string }>;
};

export default function Home({ searchParams }: Props) {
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
      <ViewResolver searchParams={searchParams} />
    </Suspense>
  );
}

async function ViewResolver({ searchParams }: Props) {
  const params = await searchParams;
  return <AdminHomeContent initialPage={pageForView(params.view)} />;
}

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

async function AdminHomeContent({ initialPage }: { initialPage: AdminPage }) {
  const administrator = await requireAdministrator();

  const activeAssets = { archivedAt: null };
  const activityStart = new Date();
  activityStart.setHours(0, 0, 0, 0);
  activityStart.setDate(activityStart.getDate() - 29);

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
    auditLogs,
    createdTickets,
    resolvedTickets,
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
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        action: true,
        module: true,
        description: true,
        createdAt: true,
        actor: { select: { fullName: true } },
      },
    }),
    prisma.ticket.findMany({
      where: { createdAt: { gte: activityStart } },
      select: { createdAt: true },
    }),
    prisma.ticket.findMany({
      where: { resolvedAt: { gte: activityStart } },
      select: { resolvedAt: true },
    }),
  ]);

  const bucket = new Map<string, { created: number; resolved: number }>();
  for (let index = 0; index < 30; index += 1) {
    const date = new Date(activityStart);
    date.setDate(activityStart.getDate() + index);
    bucket.set(dayKey(date), { created: 0, resolved: 0 });
  }
  for (const ticket of createdTickets) {
    const entry = bucket.get(dayKey(ticket.createdAt));
    if (entry) entry.created += 1;
  }
  for (const ticket of resolvedTickets) {
    if (!ticket.resolvedAt) continue;
    const entry = bucket.get(dayKey(ticket.resolvedAt));
    if (entry) entry.resolved += 1;
  }

  const ticketActivity = [...bucket.entries()].map(([key, value]) => {
    const date = new Date(`${key}T00:00:00`);
    return {
      date: key,
      label: date.toLocaleDateString("en-PH", { month: "short", day: "numeric" }),
      shortLabel: date.toLocaleDateString("en-PH", { weekday: "short" }),
      created: value.created,
      resolved: value.resolved,
    };
  });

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

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <AdminDashboard
      adminName={administrator.fullName}
      initialPage={initialPage}
      defaultTheme={settings.defaultTheme}
      greeting={greeting}
      assetStats={assetStats}
      helpdeskStats={{
        total: helpdesk.total,
        active: helpdesk.active,
        urgent: helpdesk.urgent,
        overdue: helpdesk.overdue,
        resolved: helpdesk.byStatus.RESOLVED + helpdesk.byStatus.CLOSED,
        slaHours: helpdesk.slaHours,
        avgResponseHours: helpdesk.avgResponseHours,
        slaMetPercent: helpdesk.slaMetPercent,
      }}
      maintenanceStats={{ active: activeMaintenance }}
      recentTickets={helpdesk.recent}
      recentActivity={auditLogs.map(log => ({
        id: log.id,
        action: log.action,
        module: log.module,
        description: log.description,
        actorName: log.actor?.fullName ?? "System",
        createdAt: log.createdAt.toISOString(),
      }))}
      ticketActivity={ticketActivity}
    />
  );
}
