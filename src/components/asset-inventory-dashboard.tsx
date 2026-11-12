"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AssetInventoryFilters } from "@/lib/asset-inventory";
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
import { getAssetInventoryDashboardData } from "@/lib/asset-actions";
import AssetRegisterDialog from "@/components/asset-register-dialog";
import AssetCategoryManager from "@/components/asset-category-manager";
import AssetImportDialog from "@/components/asset-import-dialog";
import AssetExportButton from "@/components/asset-export-button";
import AssetInventoryTable from "@/components/asset-inventory-table";

type InventoryData = Awaited<ReturnType<typeof getAssetInventoryDashboardData>>;

const initialFilters: AssetInventoryFilters = {
  q: "",
  status: "ALL",
  condition: "ALL",
  categoryId: "ALL",
  branch: "ALL",
  departmentId: "ALL",
  warranty: "ALL",
  attention: "ALL",
  archived: "ACTIVE",
  sort: "updated-desc",
  page: 1,
};

const sortLabels: Record<AssetSort, string> = {
  "updated-desc": "Recently updated",
  "updated-asc": "Oldest updated",
  "tag-asc": "Asset tag A–Z",
  "tag-desc": "Asset tag Z–A",
  "name-asc": "Asset name A–Z",
  "name-desc": "Asset name Z–A",
  "purchase-desc": "Newest purchase",
  "purchase-asc": "Oldest purchase",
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
  MAINTENANCE_WITHOUT_RECORD: "Maintenance without record",
};

function attentionCount(data: InventoryData, key: AssetAttentionFilter) {
  switch (key) {
    case "INCOMPLETE": return data.attention.incomplete;
    case "WARRANTY_EXPIRING": return data.attention.warrantyExpiring;
    case "WARRANTY_EXPIRED": return data.attention.warrantyExpired;
    case "INACTIVE_CUSTODIAN": return data.attention.inactiveCustodian;
    case "UNASSIGNED_DEFECTIVE": return data.attention.unassignedDefective;
    case "STATUS_MISMATCH": return data.attention.statusMismatch;
    case "MAINTENANCE_WITHOUT_RECORD": return data.attention.maintenanceWithoutRecord;
  }
}

export default function AssetInventoryDashboard() {
  const [data, setData] = useState<InventoryData | null>(null);
  const [filters, setFilters] = useState<AssetInventoryFilters>(initialFilters);
  const [searchDraft, setSearchDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadInventory = useCallback(async (nextFilters: AssetInventoryFilters) => {
    setLoading(true);
    setError("");
    try {
      const result = await getAssetInventoryDashboardData(nextFilters);
      setData(result);
      if (result.page !== nextFilters.page) {
        setFilters(current => ({ ...current, page: result.page }));
      }
    } catch (cause) {
      console.error("Embedded asset inventory load failed:", cause);
      setError("Unable to load Asset Inventory. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const run = async () => {
      await loadInventory(filters);
    };
    void run();
  }, [filters, loadInventory]);

  function updateFilter<K extends keyof AssetInventoryFilters>(
    key: K,
    value: AssetInventoryFilters[K]
  ) {
    setFilters(current => ({ ...current, [key]: value, page: 1 }));
  }

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateFilter("q", searchDraft.trim());
  }

  function goToPage(page: number) {
    setFilters(current => ({ ...current, page }));
  }

  function refresh() {
    void loadInventory(filters);
  }

  if (loading && !data) {
    return (
      <div className="inventory-empty embedded-inventory-state">
        <span>◈</span>
        <h3>Loading Asset Inventory</h3>
        <p>Retrieving equipment records from the database.</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="inventory-empty embedded-inventory-state">
        <span>!</span>
        <h3>Unable to load assets</h3>
        <p>{error}</p>
        <button type="button" className="inventory-primary-button" onClick={refresh}>
          Try Again
        </button>
      </div>
    );
  }

  if (!data) return null;

  const from = data.filteredTotal === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const to = Math.min(data.page * data.pageSize, data.filteredTotal);
  const needsAttention =
    data.attention.incomplete +
    data.attention.inactiveCustodian +
    data.attention.statusMismatch +
    data.attention.maintenanceWithoutRecord;
  const managerRefresh = () => void loadInventory(filters);

  return (
    <section className="embedded-asset-inventory" aria-label="Asset Inventory">
      <div className="inventory-heading embedded-inventory-heading">
        <div>
          <div className="inventory-eyebrow">ORBITDESK / OPERATIONS / ASSETS</div>
          <h1>Asset <span>Inventory</span></h1>
          <p>Search, reconcile, value, and manage organizational equipment from your command center.</p>
        </div>
        <div className="embedded-inventory-heading-actions">
          <AssetExportButton filters={filters} />
          <AssetImportDialog onImported={managerRefresh} />
          <button
            type="button"
            className="inventory-secondary-button"
            onClick={refresh}
            disabled={loading}
          >
            {loading ? "Refreshing…" : "↻ Refresh"}
          </button>
          <AssetRegisterDialog
            categories={data.options.categories.filter(category => category.isActive)}
            departments={data.options.departments}
            employees={data.options.employees}
            onSuccess={managerRefresh}
          />
        </div>
      </div>

      {error && <div className="inventory-alert inventory-error" role="alert">{error}</div>}

      <section className="inventory-stats embedded-inventory-stats">
        <article className="inventory-stat">
          <span className="inventory-stat-icon">▦</span>
          <small>Active Assets</small>
          <strong>{data.stats.total.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">{data.stats.archived} archived</span>
        </article>
        <article className="inventory-stat">
          <span className="inventory-stat-icon">✓</span>
          <small>Available</small>
          <strong>{data.stats.available.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Ready for assignment</span>
        </article>
        <article className="inventory-stat">
          <span className="inventory-stat-icon">↗</span>
          <small>Assigned</small>
          <strong>{data.stats.assigned.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">With a custodian</span>
        </article>
        <article className="inventory-stat">
          <span className="inventory-stat-icon">⚙</span>
          <small>Maintenance</small>
          <strong>{data.stats.underMaintenance.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Active service workflow</span>
        </article>
        <article className="inventory-stat">
          <span className="inventory-stat-icon">!</span>
          <small>Needs Attention</small>
          <strong>{needsAttention.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Integrity checks</span>
        </article>
      </section>

      <section className="asset-attention-panel embedded-attention-panel">
        <div className="inventory-section-heading">
          <div>
            <h2>Attention Queue</h2>
            <p>Click a check to filter the inventory to the records that need work.</p>
          </div>
          {filters.attention !== "ALL" && (
            <button
              type="button"
              className="inventory-secondary-button"
              onClick={() => updateFilter("attention", "ALL")}
            >
              Clear queue filter
            </button>
          )}
        </div>
        <div className="asset-attention-grid">
          {ASSET_ATTENTION_FILTERS.map(key => (
            <button
              key={key}
              type="button"
              className={`asset-attention-card ${
                key === "WARRANTY_EXPIRED" || key === "STATUS_MISMATCH"
                  ? "is-critical"
                  : key === "INCOMPLETE" || key === "INACTIVE_CUSTODIAN"
                    ? "is-warning"
                    : "is-info"
              } ${filters.attention === key ? "is-selected" : ""}`}
              onClick={() => updateFilter("attention", filters.attention === key ? "ALL" : key)}
            >
              <span>{attentionLabels[key]}</span>
              <strong>{attentionCount(data, key)}</strong>
              <small>{filters.attention === key ? "Filter active" : "Filter queue →"}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="inventory-tools embedded-inventory-tools">
        <div className="inventory-section-heading">
          <div>
            <h2>Inventory Controls</h2>
            <p>Server-filtered records, category management, CSV import/export, and bulk actions.</p>
          </div>
          <span className="inventory-record-count">{data.stats.total.toLocaleString("en-PH")} ACTIVE RECORDS</span>
        </div>

        <form className="embedded-inventory-filters asset-filter-bar" onSubmit={applySearch}>
          <label className="embedded-inventory-search">
            <span>Search inventory</span>
            <input
              type="search"
              value={searchDraft}
              onChange={event => setSearchDraft(event.target.value)}
              placeholder="Asset tag, name, serial, custodian, location…"
            />
          </label>
          <label>
            <span>Status</span>
            <select value={filters.status} onChange={event => updateFilter("status", event.target.value as AssetInventoryFilters["status"])}>
              <option value="ALL">All statuses</option>
              {ASSET_STATUSES.map(status => <option key={status} value={status}>{prettyAssetValue(status)}</option>)}
            </select>
          </label>
          <label>
            <span>Category</span>
            <select value={filters.categoryId} onChange={event => updateFilter("categoryId", event.target.value)}>
              <option value="ALL">All categories</option>
              {data.options.categories.map(category => (
                <option key={category.id} value={category.id}>
                  {category.name}{category.isActive ? "" : " (inactive)"}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Branch</span>
            <select value={filters.branch} onChange={event => updateFilter("branch", event.target.value)}>
              <option value="ALL">All branches</option>
              {ASSET_BRANCHES.map(branch => <option key={branch} value={branch}>{branch}</option>)}
            </select>
          </label>
          <label>
            <span>Department</span>
            <select value={filters.departmentId} onChange={event => updateFilter("departmentId", event.target.value)}>
              <option value="ALL">All departments</option>
              {data.options.departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
          </label>
          <label>
            <span>Condition</span>
            <select value={filters.condition} onChange={event => updateFilter("condition", event.target.value as AssetInventoryFilters["condition"])}>
              <option value="ALL">All conditions</option>
              {ASSET_CONDITIONS.map(condition => <option key={condition} value={condition}>{prettyAssetValue(condition)}</option>)}
            </select>
          </label>
          <label>
            <span>Warranty</span>
            <select value={filters.warranty} onChange={event => updateFilter("warranty", event.target.value as AssetInventoryFilters["warranty"])}>
              <option value="ALL">Any warranty</option>
              <option value="EXPIRING_90">Expiring in {data.warrantyWindowDays} days</option>
              <option value="EXPIRED">Already expired</option>
            </select>
          </label>
          <label>
            <span>Records</span>
            <select value={filters.archived} onChange={event => updateFilter("archived", event.target.value as AssetInventoryFilters["archived"])}>
              <option value="ACTIVE">Active inventory</option>
              <option value="ARCHIVED">Archived only</option>
              <option value="ALL">Active + archived</option>
            </select>
          </label>
          <label>
            <span>Sort</span>
            <select value={filters.sort} onChange={event => updateFilter("sort", event.target.value as AssetSort)}>
              {ASSET_SORTS.map(sort => <option key={sort} value={sort}>{sortLabels[sort]}</option>)}
            </select>
          </label>
          <div className="asset-filter-actions">
            <button type="submit" className="inventory-primary-button" disabled={loading}>Search</button>
            <button
              type="button"
              className="inventory-secondary-button"
              onClick={() => {
                setSearchDraft("");
                setFilters(initialFilters);
              }}
            >
              Reset
            </button>
          </div>
        </form>

        <AssetCategoryManager categories={data.options.categories} onChanged={managerRefresh} />
      </section>

      <section className="inventory-table-section embedded-inventory-table-section">
        <div className="inventory-section-heading">
          <div>
            <h2>Registered Equipment</h2>
            <p>
              Showing {from}–{to} of {data.filteredTotal} filtered records.
              {filters.attention !== "ALL" ? ` Queue: ${attentionLabels[filters.attention]}.` : ""}
            </p>
          </div>
          <span className="inventory-record-count">{data.filteredTotal} MATCHES</span>
        </div>

        <AssetInventoryTable
          assets={data.rows}
          categories={data.options.categories}
          departments={data.options.departments}
          canManage
          onChanged={managerRefresh}
          emptyTitle={
            filters.attention !== "ALL"
              ? attentionLabels[filters.attention]
              : data.stats.total === 0
                ? "No assets registered"
                : "No matching assets"
          }
          emptyCopy={
            data.stats.total === 0
              ? "Register or import your first asset to start building the inventory."
              : "Try another search term, clear the attention filter, or change the filters."
          }
        />

        {data.pageCount > 1 && (
          <nav className="asset-pagination" aria-label="Embedded asset pagination">
            <button
              type="button"
              className={data.page <= 1 ? "is-disabled" : ""}
              onClick={() => goToPage(Math.max(1, data.page - 1))}
              disabled={data.page <= 1 || loading}
            >
              ← Previous
            </button>
            <div className="asset-page-numbers">
              <span>Page {data.page} of {data.pageCount}</span>
            </div>
            <button
              type="button"
              className={data.page >= data.pageCount ? "is-disabled" : ""}
              onClick={() => goToPage(Math.min(data.pageCount, data.page + 1))}
              disabled={data.page >= data.pageCount || loading}
            >
              Next →
            </button>
          </nav>
        )}
      </section>

      <section className="inventory-supporting-info">
        <div><strong>Asset Categories</strong><span>{data.options.categories.filter(category => category.isActive).length} active categories</span></div>
        <div><strong>Active Employees</strong><span>{data.options.employees.length.toLocaleString("en-PH")} employee profiles</span></div>
        <div><strong>Inventory Source</strong><span>Live PostgreSQL records · server-filtered</span></div>
      </section>
    </section>
  );
}
