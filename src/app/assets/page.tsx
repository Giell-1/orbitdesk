import { Suspense } from "react";
import { getAssetInventoryPageData } from "@/lib/asset-actions";
import {
  ASSET_ATTENTION_FILTERS,
  ASSET_BRANCHES,
  ASSET_CONDITIONS,
  ASSET_SORTS,
  ASSET_STATUSES,
  prettyAssetValue,
  type AssetAttentionFilter,
  type AssetSort,
} from "@/lib/asset-constants";
import {
  parseAssetInventoryFilters,
  type AssetInventoryFilters,
} from "@/lib/asset-inventory";
import { logoutAction } from "@/lib/auth-actions";
import AmbientNetwork from "@/components/ambient-network";
import ThemeToggle from "@/components/theme-toggle";
import { OrbitLogoMark } from "@/components/orbitdesk-logo";
import {
  AssetInventoryCategoryPanel,
  AssetInventoryHeadingActions,
  AssetInventoryTableClient,
} from "@/components/asset-inventory-client";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata = {
  title: "OrbitDesk | Asset Inventory",
};

const sortLabels: Record<AssetSort, string> = {
  "updated-desc": "Recently updated",
  "updated-asc": "Oldest updated",
  "tag-asc": "Asset tag A–Z",
  "tag-desc": "Asset tag Z–A",
  "name-asc": "Asset name A–Z",
  "name-desc": "Asset name Z–A",
  "purchase-desc": "Newest purchase date",
  "purchase-asc": "Oldest purchase date",
  "warranty-asc": "Warranty ending soonest",
  "warranty-desc": "Warranty ending latest",
};

const attentionLabels: Record<AssetAttentionFilter, string> = {
  INCOMPLETE: "Incomplete records",
  WARRANTY_EXPIRING: "Warranty expiring",
  WARRANTY_EXPIRED: "Warranty expired",
  INACTIVE_CUSTODIAN: "Inactive custodian",
  UNASSIGNED_DEFECTIVE: "Defective, unassigned",
  STATUS_MISMATCH: "Status mismatch",
  MAINTENANCE_WITHOUT_RECORD: "Maintenance without a record",
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function dateLabel(value: string | null | undefined) {
  if (!value) return "No records yet";
  return new Intl.DateTimeFormat("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

function hrefFor(
  filters: AssetInventoryFilters,
  overrides: Partial<AssetInventoryFilters> = {}
) {
  const merged = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (merged.q) params.set("q", merged.q);
  if (merged.status !== "ALL") params.set("status", merged.status);
  if (merged.condition !== "ALL") params.set("condition", merged.condition);
  if (merged.categoryId !== "ALL") params.set("categoryId", merged.categoryId);
  if (merged.branch !== "ALL") params.set("branch", merged.branch);
  if (merged.departmentId !== "ALL") params.set("departmentId", merged.departmentId);
  if (merged.warranty !== "ALL") params.set("warranty", merged.warranty);
  if (merged.attention !== "ALL") params.set("attention", merged.attention);
  if (merged.archived !== "ACTIVE") params.set("archived", merged.archived);
  if (merged.sort !== "updated-desc") params.set("sort", merged.sort);
  if (merged.page > 1) params.set("page", String(merged.page));
  const query = params.toString();
  return query ? `/assets?${query}` : "/assets";
}

function pageRange(page: number, pageCount: number) {
  const start = Math.max(1, Math.min(page - 2, pageCount - 4));
  const end = Math.min(pageCount, start + 4);
  return Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => start + index);
}

export default function AssetInventoryPage(props: Props) {
  return (
    <Suspense
      fallback={
        <main className="app-root inventory-shell">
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
  const params = await searchParams;
  const { data, canManage, user } = await getAssetInventoryPageData(params);
  const filters = parseAssetInventoryFilters(params);
  const isViewer = !canManage;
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
    "duplicate-or-invalid":
      "The asset could not be saved. Check duplicate tags, serial numbers, property numbers, and category.",
    "asset-not-found": "The requested asset could not be found.",
    "invalid-custodian":
      "The selected employee is inactive or unavailable. Choose an active employee.",
  };

  const attentionCards: Array<{
    key: AssetAttentionFilter;
    label: string;
    count: number;
    tone: string;
  }> = ASSET_ATTENTION_FILTERS.map(key => ({
    key,
    label: attentionLabels[key],
    count:
      key === "INCOMPLETE"
        ? data.attention.incomplete
        : key === "WARRANTY_EXPIRING"
          ? data.attention.warrantyExpiring
          : key === "WARRANTY_EXPIRED"
            ? data.attention.warrantyExpired
            : key === "INACTIVE_CUSTODIAN"
              ? data.attention.inactiveCustodian
              : key === "UNASSIGNED_DEFECTIVE"
                ? data.attention.unassignedDefective
                : key === "STATUS_MISMATCH"
                  ? data.attention.statusMismatch
                  : data.attention.maintenanceWithoutRecord,
    tone:
      key === "WARRANTY_EXPIRED" || key === "STATUS_MISMATCH"
        ? "is-critical"
        : key === "INCOMPLETE" || key === "INACTIVE_CUSTODIAN"
          ? "is-warning"
          : "is-info",
  })).filter(card => canManage || card.count > 0);

  const from = data.filteredTotal === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const to = Math.min(data.page * data.pageSize, data.filteredTotal);
  const activeFilterCount = [
    filters.q,
    filters.status !== "ALL",
    filters.condition !== "ALL",
    filters.categoryId !== "ALL",
    filters.branch !== "ALL",
    filters.departmentId !== "ALL",
    filters.warranty !== "ALL",
    filters.attention !== "ALL",
    filters.archived !== "ACTIVE",
  ].filter(Boolean).length;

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

      <div className="inventory-content asset-inventory-content">
        <div className="inventory-heading">
          <div>
            <div className="inventory-eyebrow">
              ORBITDESK / OPERATIONS / ASSETS
            </div>
            <h1>Asset <span>Inventory</span></h1>
            <p>
              {isViewer
                ? "Review the equipment currently assigned to your account."
                : "Search, reconcile, value, and manage organizational equipment from one place."}
            </p>
          </div>

          {canManage && (
            <AssetInventoryHeadingActions
              categories={data.options.categories}
              departments={data.options.departments}
              employees={data.options.employees}
              filters={filters}
            />
          )}
        </div>

        {params.success && successMessages[first(params.success)] && (
          <div className="inventory-alert inventory-success">
            {successMessages[first(params.success)]}
          </div>
        )}
        {params.error && errorMessages[first(params.error)] && (
          <div className="inventory-alert inventory-error">
            {errorMessages[first(params.error)]}
          </div>
        )}

        <section className="inventory-stats asset-stats">
          <article className="inventory-stat">
            <span className="inventory-stat-icon">▦</span>
            <small>{isViewer ? "Assigned to Me" : "Active Assets"}</small>
            <strong>{data.stats.total.toLocaleString("en-PH")}</strong>
            <span className="inventory-stat-note">
              {data.stats.archived.toLocaleString("en-PH")} archived
            </span>
          </article>
          {!isViewer && (
            <article className="inventory-stat">
              <span className="inventory-stat-icon">✓</span>
              <small>Available</small>
              <strong>{data.stats.available.toLocaleString("en-PH")}</strong>
              <span className="inventory-stat-note">Ready for assignment</span>
            </article>
          )}
          <article className="inventory-stat">
            <span className="inventory-stat-icon">↗</span>
            <small>Assigned</small>
            <strong>{data.stats.assigned.toLocaleString("en-PH")}</strong>
            <span className="inventory-stat-note">With an active custodian</span>
          </article>
          <article className="inventory-stat">
            <span className="inventory-stat-icon">⚙</span>
            <small>Under Maintenance</small>
            <strong>{data.stats.underMaintenance.toLocaleString("en-PH")}</strong>
            <span className="inventory-stat-note">Active service workflow</span>
          </article>
          <article className="inventory-stat">
            <span className="inventory-stat-icon">!</span>
            <small>Needs Attention</small>
            <strong>
              {(
                data.attention.incomplete +
                data.attention.inactiveCustodian +
                data.attention.statusMismatch +
                data.attention.maintenanceWithoutRecord
              ).toLocaleString("en-PH")}
            </strong>
            <span className="inventory-stat-note">Integrity and accountability</span>
          </article>
        </section>

        <section className="asset-attention-panel">
          <div className="inventory-section-heading">
            <div>
              <h2>Attention Queue</h2>
              <p>
                {canManage
                  ? "Reconciliation checks that keep inventory trustworthy."
                  : "Checks affecting your assigned equipment."}
              </p>
            </div>
            {data.attention.incomplete +
              data.attention.warrantyExpiring +
              data.attention.warrantyExpired +
              data.attention.inactiveCustodian +
              data.attention.unassignedDefective +
              data.attention.statusMismatch +
              data.attention.maintenanceWithoutRecord ===
              0 && <span className="asset-clear-state">✓ All checks clear</span>}
          </div>
          <div className="asset-attention-grid">
            {attentionCards.map(card => (
              <a
                key={card.key}
                href={hrefFor(filters, {
                  attention: card.key,
                  archived: "ACTIVE",
                  page: 1,
                })}
                className={`asset-attention-card ${card.tone} ${
                  first(params.attention) === card.key ? "is-selected" : ""
                }`}
              >
                <span>{card.label}</span>
                <strong>{card.count}</strong>
                <small>View queue →</small>
              </a>
            ))}
          </div>
        </section>

        {canManage && (
          <section className="inventory-tools asset-tools" id="inventory-tools">
            <div className="inventory-section-heading">
              <div>
                <h2>Inventory Tools</h2>
                <p>Categories, CSV import, exports, and bulk updates live here.</p>
              </div>
            </div>
            <AssetInventoryCategoryPanel categories={data.options.categories} />
          </section>
        )}

        <section className="inventory-table-section">
          <div className="inventory-section-heading">
            <div>
              <h2>Registered Equipment</h2>
              <p>
                Showing {from}–{to} of {data.filteredTotal} filtered records
                {activeFilterCount > 0 ? ` · ${activeFilterCount} filter${activeFilterCount === 1 ? "" : "s"} active` : ""}.
                {isViewer ? " Only assets assigned to your account are visible." : ""}
              </p>
            </div>
            <span className="inventory-record-count">
              {data.stats.total} ACTIVE RECORDS
            </span>
          </div>

          <form className="asset-filter-bar" method="get" action="/assets">
            <div className="asset-filter-search">
              <label htmlFor="asset-search">Search inventory</label>
              <input
                id="asset-search"
                name="q"
                type="search"
                defaultValue={first(params.q)}
                placeholder="Tag, name, serial, custodian, location..."
              />
            </div>
            <label>
              Status
              <select name="status" defaultValue={first(params.status) || "ALL"}>
                <option value="ALL">All statuses</option>
                {ASSET_STATUSES.map(status => (
                  <option key={status} value={status}>{prettyAssetValue(status)}</option>
                ))}
              </select>
            </label>
            <label>
              Category
              <select name="categoryId" defaultValue={first(params.categoryId) || "ALL"}>
                <option value="ALL">All categories</option>
                {data.options.categories.map(category => (
                  <option key={category.id} value={category.id}>
                    {category.name}{category.isActive ? "" : " (inactive)"}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Branch
              <select name="branch" defaultValue={first(params.branch) || "ALL"}>
                <option value="ALL">All branches</option>
                {ASSET_BRANCHES.map(branch => (
                  <option key={branch} value={branch}>{branch}</option>
                ))}
              </select>
            </label>
            <label>
              Department
              <select name="departmentId" defaultValue={first(params.departmentId) || "ALL"}>
                <option value="ALL">All departments</option>
                {data.options.departments.map(department => (
                  <option key={department.id} value={department.id}>{department.name}</option>
                ))}
              </select>
            </label>
            <label>
              Condition
              <select name="condition" defaultValue={first(params.condition) || "ALL"}>
                <option value="ALL">All conditions</option>
                {ASSET_CONDITIONS.map(condition => (
                  <option key={condition} value={condition}>{prettyAssetValue(condition)}</option>
                ))}
              </select>
            </label>
            <label>
              Warranty
              <select name="warranty" defaultValue={first(params.warranty) || "ALL"}>
                <option value="ALL">Any warranty</option>
                <option value="EXPIRING_90">Expiring in {data.warrantyWindowDays} days</option>
                <option value="EXPIRED">Already expired</option>
              </select>
            </label>
            <label>
              Records
              <select name="archived" defaultValue={first(params.archived) || "ACTIVE"}>
                <option value="ACTIVE">Active inventory</option>
                <option value="ARCHIVED">Archived only</option>
                <option value="ALL">Active + archived</option>
              </select>
            </label>
            <label>
              Sort
              <select name="sort" defaultValue={first(params.sort) || "updated-desc"}>
                {ASSET_SORTS.map(sort => (
                  <option key={sort} value={sort}>{sortLabels[sort]}</option>
                ))}
              </select>
            </label>
            {first(params.attention) && first(params.attention) !== "ALL" && (
              <input type="hidden" name="attention" value={first(params.attention)} />
            )}
            <div className="asset-filter-actions">
              <button type="submit" className="inventory-primary-button">Apply filters</button>
              <a href="/assets" className="inventory-secondary-button">Reset</a>
            </div>
          </form>

          <AssetInventoryTableClient
            assets={data.rows}
            categories={data.options.categories}
            departments={data.options.departments}
            canManage={canManage}
            emptyTitle={
              first(params.attention)
                ? attentionLabels[first(params.attention) as AssetAttentionFilter] ?? "No assets found"
                : isViewer
                  ? "No assigned assets found"
                  : "No assets match these filters"
            }
            emptyCopy={
              isViewer
                ? "You do not currently have active asset assignments matching this view."
                : data.stats.total === 0
                  ? "Register or import your first asset to begin building the inventory."
                  : "Adjust the search or filters, or clear the attention queue filter."
            }
          />

          {data.pageCount > 1 && (
            <nav className="asset-pagination" aria-label="Asset inventory pagination">
              <a
                className={data.page <= 1 ? "is-disabled" : ""}
                href={hrefFor(filters, { page: Math.max(1, data.page - 1) })}
                aria-disabled={data.page <= 1}
              >
                ← Previous
              </a>
              <div className="asset-page-numbers">
                {pageRange(data.page, data.pageCount).map(page => (
                  <a
                    key={page}
                    href={hrefFor(filters, { page })}
                    className={page === data.page ? "is-current" : ""}
                    aria-current={page === data.page ? "page" : undefined}
                  >
                    {page}
                  </a>
                ))}
              </div>
              <a
                className={data.page >= data.pageCount ? "is-disabled" : ""}
                href={hrefFor(filters, { page: Math.min(data.pageCount, data.page + 1) })}
                aria-disabled={data.page >= data.pageCount}
              >
                Next →
              </a>
            </nav>
          )}
        </section>

        <section className="inventory-supporting-info">
          <div>
            <strong>Asset Categories</strong>
            <span>{data.options.categories.filter(category => category.isActive).length} active categories</span>
          </div>
          <div>
            <strong>Last Updated</strong>
            <span>{dateLabel(data.rows[0]?.updatedAt)}</span>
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
