import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requireAssetManagement } from "@/lib/auth";
import { logoutAction } from "@/lib/auth-actions";
import AmbientNetwork from "@/components/ambient-network";
import ThemeToggle from "@/components/theme-toggle";
import { OrbitLogoMark } from "@/components/orbitdesk-logo";
import AssignmentManagement from "@/components/assignment-management";

export const instant = false;

export const metadata = {
  title: "OrbitDesk | Assignments & Transfers",
};

export default function AssignmentsPage() {
  return (
    <Suspense
      fallback={
        <main className="app-root inventory-shell">
          <div className="inventory-content">
            <div className="inventory-empty">
              <span>⇄</span>
              <h3>Loading Assignments &amp; Transfers</h3>
              <p>Checking access and retrieving asset accountability records.</p>
            </div>
          </div>
        </main>
      }
    >
      <AssignmentsContent />
    </Suspense>
  );
}

async function AssignmentsContent() {
  const user = await requireAssetManagement();

  const [assignmentRows, assetRows, employeeRows, transferRows, returnedRows] =
    await Promise.all([
      prisma.assetAssignment.findMany({
        where: {
          status: "ACTIVE",
          asset: { archivedAt: null },
        },
        orderBy: { assignedAt: "desc" },
        take: 250,
        include: {
          asset: {
            select: {
              id: true,
              assetTag: true,
              name: true,
              branch: true,
              status: true,
            },
          },
          assignedToEmployee: {
            select: {
              id: true,
              fullName: true,
              employeeId: true,
              branch: true,
              department: { select: { name: true } },
            },
          },
          assignedTo: { select: { fullName: true } },
          assignedBy: { select: { fullName: true } },
        },
      }),
      prisma.asset.findMany({
        where: { archivedAt: null, status: "AVAILABLE" },
        orderBy: { updatedAt: "desc" },
        take: 250,
        select: {
          id: true,
          assetTag: true,
          name: true,
          branch: true,
          category: { select: { name: true } },
        },
      }),
      prisma.employee.findMany({
        where: { isActive: true },
        orderBy: { fullName: "asc" },
        select: {
          id: true,
          fullName: true,
          employeeId: true,
          branch: true,
          department: { select: { name: true } },
        },
      }),
      prisma.assetTransfer.findMany({
        orderBy: { transferredAt: "desc" },
        take: 250,
        include: {
          asset: { select: { assetTag: true, name: true } },
          fromEmployee: { select: { fullName: true } },
          toEmployee: { select: { fullName: true } },
          fromUser: { select: { fullName: true } },
          toUser: { select: { fullName: true } },
          transferredBy: { select: { fullName: true } },
        },
      }),
      prisma.assetAssignment.findMany({
        where: {
          status: "RETURNED",
          returnedAt: { not: null },
          asset: { archivedAt: null },
        },
        orderBy: { returnedAt: "desc" },
        take: 250,
        include: {
          asset: { select: { assetTag: true, name: true } },
          assignedToEmployee: { select: { fullName: true } },
          assignedTo: { select: { fullName: true } },
          assignedBy: { select: { fullName: true } },
        },
      }),
    ]);

  const activeAssignments = assignmentRows.map(item => ({
    id: item.id,
    assignedAt: item.assignedAt.toISOString(),
    notes: item.notes,
    asset: item.asset,
    employee: item.assignedToEmployee
      ? {
          id: item.assignedToEmployee.id,
          fullName: item.assignedToEmployee.fullName,
          employeeId: item.assignedToEmployee.employeeId,
          branch: item.assignedToEmployee.branch,
          departmentName: item.assignedToEmployee.department?.name ?? null,
        }
      : null,
    legacyCustodianName: item.assignedTo?.fullName ?? null,
    assignedByName: item.assignedBy.fullName,
  }));

  const availableAssets = assetRows.map(item => ({
    id: item.id,
    assetTag: item.assetTag,
    name: item.name,
    branch: item.branch,
    categoryName: item.category.name,
  }));

  const activeEmployees = employeeRows.map(item => ({
    id: item.id,
    fullName: item.fullName,
    employeeId: item.employeeId,
    branch: item.branch,
    departmentName: item.department?.name ?? null,
  }));

  const transfers = transferRows.map(item => ({
    id: item.id,
    assetTag: item.asset.assetTag,
    assetName: item.asset.name,
    fromName:
      item.fromEmployee?.fullName ?? item.fromUser?.fullName ?? "Previous custodian",
    toName: item.toEmployee?.fullName ?? item.toUser?.fullName ?? "Unknown recipient",
    transferredByName: item.transferredBy.fullName,
    reason: item.reason,
    transferredAt: item.transferredAt.toISOString(),
  }));

  const returnedAssignments = returnedRows.map(item => ({
    id: item.id,
    assetTag: item.asset.assetTag,
    assetName: item.asset.name,
    employeeName:
      item.assignedToEmployee?.fullName ?? item.assignedTo?.fullName ?? "Previous custodian",
    assignedAt: item.assignedAt.toISOString(),
    returnedAt: item.returnedAt?.toISOString() ?? null,
    assignedByName: item.assignedBy.fullName,
    notes: item.notes,
  }));

  const roleName =
    user.systemRole === "SUPER_ADMIN"
      ? "System Administrator"
      : user.assetRole === "ADMINISTRATOR"
        ? "Asset Inventory Administrator"
        : "Asset Manager";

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
            <span><strong>{user.fullName}</strong><small>{roleName}</small></span>
          </div>
          <form action={logoutAction}>
            <button className="inventory-logout" type="submit">Sign out</button>
          </form>
        </div>
      </header>
      <div className="inventory-content">
        <AssignmentManagement
          activeAssignments={activeAssignments}
          availableAssets={availableAssets}
          activeEmployees={activeEmployees}
          transfers={transfers}
          returnedAssignments={returnedAssignments}
          canManageTransfers={
            user.systemRole === "SUPER_ADMIN" || user.assetRole === "ADMINISTRATOR"
          }
        />
      </div>
    </main>
  );
}
