import { Suspense } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import AssetRegisterDialog from "@/components/asset-register-dialog";
import AssetEditDialog from "@/components/asset-edit-dialog";
import { ASSET_BRANCHES } from "@/lib/asset-constants";
import { requireAssetAccess } from "@/lib/auth";
import { logoutAction } from "@/lib/auth-actions";
import {
  createAssetCategoryAction,
} from "@/lib/asset-actions";

type Props = {
  searchParams: Promise<{
    success?: string;
    error?: string;
  }>;
};

const conditions = ["NEW", "GOOD", "FAIR", "POOR"] as const;

function pretty(value: string) {
  return value.replaceAll("_", " ");
}

function formatDate(value: Date | null) {
  return value
    ? new Intl.DateTimeFormat("en-PH", {
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(value)
    : "—";
}

function money(value: { toString(): string } | null) {
  return value
    ? new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: "PHP",
        maximumFractionDigits: 2,
      }).format(Number(value.toString()))
    : "—";
}

export const metadata = {
  title: "OrbitDesk | Asset Inventory",
};

export default function AssetInventoryPage(props: Props) {
  return (
    <Suspense
      fallback={
        <main className="inventory-shell">
          <div className="inventory-content">
            <div className="inventory-empty">
              <span>▦</span>
              <h3>Loading Asset Inventory</h3>
              <p>Checking your access and retrieving equipment records.</p>
            </div>
          </div>
        </main>
      }
    >
      <AssetInventoryContent {...props} />
    </Suspense>
  );
}

async function AssetInventoryContent({ searchParams }: Props) {
  const user = await requireAssetAccess();
  const params = await searchParams;

  if (user.systemRole !== "SUPER_ADMIN" && !user.assetRole) {
    redirect("/workspace");
  }

  const isViewer = user.assetRole === "ASSIGNED_ASSET_VIEWER";
  const canManage =
    user.systemRole === "SUPER_ADMIN" ||
    user.assetRole === "ASSET_MANAGER" ||
    user.assetRole === "ADMINISTRATOR";

  const viewerEmployee = isViewer
    ? await prisma.employee.findUnique({
        where: { linkedUserId: user.id },
        select: { id: true },
      })
    : null;

  const visibleWhere = {
    archivedAt: null,
    ...(isViewer
      ? {
          assignments: {
            some: {
              assignedToEmployeeId: viewerEmployee?.id ?? "__no_employee_link__",
              status: "ACTIVE" as const,
            },
          },
        }
      : {}),
  };

  const [assets, totalAssets, availableAssets, assignedAssets, maintenanceAssets, categories, custodians] =
    await Promise.all([
      prisma.asset.findMany({
        where: visibleWhere,
        orderBy: { updatedAt: "desc" },
        take: 100,
        include: {
          category: { select: { name: true } },
          assignments: {
            where: { status: "ACTIVE" },
            take: 1,
            include: {
              assignedToEmployee: {
                select: {
                  fullName: true,
                  employeeId: true,
                  isActive: true,
                  department: { select: { name: true } },
                },
              },
              assignedTo: {
                select: { fullName: true, employeeId: true },
              },
            },
          },
        },
      }),
      prisma.asset.count({ where: visibleWhere }),
      prisma.asset.count({
        where: { ...visibleWhere, status: "AVAILABLE" },
      }),
      prisma.asset.count({
        where: { ...visibleWhere, status: "ASSIGNED" },
      }),
      prisma.asset.count({
        where: { ...visibleWhere, status: "UNDER_MAINTENANCE" },
      }),
      prisma.assetCategory.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      canManage
        ? prisma.employee.findMany({
            where: { isActive: true },
            orderBy: { fullName: "asc" },
            select: {
              id: true,
              fullName: true,
              employeeId: true,
              department: { select: { name: true } },
            },
          })
        : Promise.resolve([]),
    ]);

  const roleName =
    user.systemRole === "SUPER_ADMIN"
      ? "System Administrator"
      : user.assetRole === "ADMINISTRATOR"
        ? "Asset Inventory Administrator"
        : user.assetRole === "ASSET_MANAGER"
          ? "Asset Manager"
          : "Assigned Asset Viewer";

  const successMessages: Record<string, string> = {
    "asset-created": "Asset successfully registered.",
    "asset-updated": "Asset changes successfully saved.",
    "category-created": "Asset category successfully created.",
  };

  const errorMessages: Record<string, string> = {
    "invalid-category": "Please provide a valid category name.",
    "category-exists": "That asset category already exists.",
    "invalid-asset": "Please check the asset information and try again.",
    "duplicate-or-invalid": "The asset could not be saved. Check duplicate tags, serial numbers, property numbers, and category.",
    "asset-not-found": "The requested asset could not be found.",
    "invalid-custodian": "The selected employee is inactive or unavailable. Choose an active employee.",
  };

  return (
    <main className="inventory-shell">
      <header className="inventory-topbar">
        <a href="/assets" className="inventory-brand">
          <span className="inventory-brand-mark">O</span>
          <span>Orbit<strong>Desk</strong></span>
        </a>

        <div className="inventory-topbar-right">
          {user.helpdeskRole && (
            <a href="/tickets" className="inventory-secondary-button">
              Helpdesk Tickets
            </a>
          )}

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
        <div className="inventory-heading">
          <div>
            <div className="inventory-eyebrow">
              ORBITDESK / OPERATIONS / ASSETS
            </div>
            <h1>Asset <span>Inventory</span></h1>
            <p>
              Register, monitor, and manage organizational equipment
              from one place.
            </p>
          </div>

          {canManage && (
            <div className="assignment-heading-actions">
              <a href="/assignments" className="inventory-secondary-button">
                Assignments &amp; Transfers
              </a>
              <AssetRegisterDialog
                categories={categories}
                employees={custodians.map(person => ({
                  id: person.id,
                  fullName: person.fullName,
                  employeeId: person.employeeId,
                  departmentName: person.department?.name ?? null,
                }))}
              />
            </div>
          )}
        </div>

        {params.success && successMessages[params.success] && (
          <div className="inventory-alert inventory-success">
            {successMessages[params.success]}
          </div>
        )}

        {params.error && errorMessages[params.error] && (
          <div className="inventory-alert inventory-error">
            {errorMessages[params.error]}
          </div>
        )}

        <section className="inventory-stats">
          <article className="inventory-stat">
            <span className="inventory-stat-icon">▦</span>
            <small>{isViewer ? "Assigned Assets" : "Total Assets"}</small>
            <strong>{totalAssets.toLocaleString("en-PH")}</strong>
            <span className="inventory-stat-note">Visible inventory</span>
          </article>

          <article className="inventory-stat">
            <span className="inventory-stat-icon">✓</span>
            <small>Available</small>
            <strong>{availableAssets.toLocaleString("en-PH")}</strong>
            <span className="inventory-stat-note">Ready for use</span>
          </article>

          <article className="inventory-stat">
            <span className="inventory-stat-icon">↗</span>
            <small>Assigned</small>
            <strong>{assignedAssets.toLocaleString("en-PH")}</strong>
            <span className="inventory-stat-note">Currently allocated</span>
          </article>

          <article className="inventory-stat">
            <span className="inventory-stat-icon">⚙</span>
            <small>Maintenance</small>
            <strong>{maintenanceAssets.toLocaleString("en-PH")}</strong>
            <span className="inventory-stat-note">Under maintenance</span>
          </article>
        </section>

        {canManage && (
          <section className="inventory-tools" id="register-asset">
            <div className="inventory-section-heading">
              <div>
                <h2>Asset Management</h2>
                <p>Register equipment or organize your categories.</p>
              </div>
            </div>

            <details className="inventory-form-details">
              <summary>+ Add asset category</summary>
              <form action={createAssetCategoryAction} className="inventory-category-form">
                <label>
                  Category Name *
                  <input name="name" required maxLength={80} placeholder="e.g. Computers and Laptops" />
                </label>
                <label>
                  Description
                  <input name="description" maxLength={500} placeholder="Optional description" />
                </label>
                <button className="inventory-secondary-button" type="submit">
                  Create Category
                </button>
              </form>
            </details>
          </section>
        )}

        <section className="inventory-table-section">
          <div className="inventory-section-heading">
            <div>
              <h2>Registered Equipment</h2>
              <p>
                Showing {assets.length} of {totalAssets} visible records.
                {isViewer ? " Only assets assigned to your account are shown." : ""}
              </p>
            </div>

            <span className="inventory-record-count">
              {totalAssets} RECORDS
            </span>
          </div>

          {assets.length === 0 ? (
            <div className="inventory-empty">
              <span>▦</span>
              <h3>No assets found</h3>
              <p>
                {isViewer
                  ? "You do not currently have any active asset assignments."
                  : "Register your first asset to begin building the inventory."}
              </p>
            </div>
          ) : (
            <div className="inventory-table-wrap">
              <table className="inventory-table">
                <thead>
                  <tr>
                    <th>Asset</th>
                    <th>Category</th>
                    <th>Branch</th>
                    <th>Condition</th>
                    <th>Status</th>
                    <th>Assigned To</th>
                    {canManage && <th>Manage</th>}
                  </tr>
                </thead>

                <tbody>
                  {assets.map(asset => (
                    <tr key={asset.id}>
                      <td>
                        <strong>{asset.name}</strong>
                        <small>{asset.assetTag}</small>
                        {asset.serialNumber && (
                          <small>SN: {asset.serialNumber}</small>
                        )}
                      </td>
                      <td>{asset.category.name}</td>
                      <td>{asset.branch || "Not specified"}</td>
                      <td>
                        <span className="inventory-condition">
                          {pretty(asset.condition)}
                        </span>
                      </td>
                      <td>
                        <span className={`inventory-status status-${asset.status.toLowerCase()}`}>
                          {pretty(asset.status)}
                        </span>
                      </td>
                      <td>
                        {asset.assignments[0]
                          ? asset.assignments[0].assignedToEmployee?.fullName ??
                            asset.assignments[0].assignedTo?.fullName ??
                            "—"
                          : "—"}
                      </td>
                      {canManage && (
                        <td>
                          <AssetEditDialog
                            asset={{
                              id: asset.id,
                              assetTag: asset.assetTag,
                              name: asset.name,
                              categoryId: asset.categoryId,
                              brand: asset.brand,
                              model: asset.model,
                              branch: asset.branch,
                              condition: asset.condition,
                              status: asset.status,
                              notes: asset.notes,
                              custodianName:
                                asset.assignments[0]?.assignedToEmployee?.fullName ??
                                asset.assignments[0]?.assignedTo?.fullName ??
                                "",
                              custodianEmployeeStatus:
                                asset.assignments[0]?.assignedToEmployee?.isActive ?? null,
                            }}
                            categories={categories}
                          />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="inventory-supporting-info">
          <div>
            <strong>Asset Categories</strong>
            <span>{categories.length} active categories</span>
          </div>
          <div>
            <strong>Last Updated</strong>
            <span>{assets[0] ? formatDate(assets[0].updatedAt) : "No records yet"}</span>
          </div>
          <div>
            <strong>Access Control</strong>
            <span>{roleName}</span>
          </div>
        </section>
      </div>
    </main>
  );
}
