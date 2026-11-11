"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import AssetRegisterDialog from "@/components/asset-register-dialog";
import AssetEditDialog from "@/components/asset-edit-dialog";
import {
  createAssetCategoryDashboardAction,
  getAssetInventoryDashboardData,
} from "@/lib/asset-actions";

type InventoryData = Awaited<ReturnType<typeof getAssetInventoryDashboardData>>;

type CategoryFeedback = {
  type: "success" | "error";
  message: string;
};

const assetStatuses = [
  "AVAILABLE",
  "ASSIGNED",
  "UNDER_MAINTENANCE",
  "DEFECTIVE",
  "RETIRED",
  "DISPOSED",
] as const;

function pretty(value: string) {
  return value.replaceAll("_", " ");
}

function dateLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export default function AssetInventoryDashboard() {
  const [data, setData] = useState<InventoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [categoryFeedback, setCategoryFeedback] = useState<CategoryFeedback | null>(null);
  const [categorySaving, setCategorySaving] = useState(false);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await getAssetInventoryDashboardData();
      setData(result);
    } catch (cause) {
      console.error("Embedded asset inventory load failed:", cause);
      setError("Unable to load Asset Inventory. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  const branches = useMemo(() => {
    if (!data) return [];
    return [...new Set(data.assets.map(asset => asset.branch).filter((value): value is string => Boolean(value)))].sort();
  }, [data]);

  const filteredAssets = useMemo(() => {
    if (!data) return [];
    const query = search.trim().toLowerCase();

    return data.assets.filter(asset => {
      const matchesSearch = !query || [
        asset.assetTag,
        asset.name,
        asset.categoryName,
        asset.brand ?? "",
        asset.model ?? "",
        asset.serialNumber ?? "",
        asset.custodianName,
      ].some(value => value.toLowerCase().includes(query));
      const matchesStatus = statusFilter === "ALL" || asset.status === statusFilter;
      const matchesBranch = branchFilter === "ALL" || asset.branch === branchFilter;
      return matchesSearch && matchesStatus && matchesBranch;
    });
  }, [data, search, statusFilter, branchFilter]);

  async function createCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (categorySaving) return;

    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    setCategorySaving(true);
    setCategoryFeedback(null);

    try {
      const result = await createAssetCategoryDashboardAction(new FormData(form));
      if (!result.success) {
        setCategoryFeedback({ type: "error", message: result.message });
        return;
      }

      form.reset();
      setCategoryFeedback({ type: "success", message: result.message });
      await loadInventory();
    } catch (cause) {
      console.error("Dashboard asset category creation failed:", cause);
      setCategoryFeedback({ type: "error", message: "The category could not be created. Please try again." });
    } finally {
      setCategorySaving(false);
    }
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
        <button type="button" className="inventory-primary-button" onClick={() => void loadInventory()}>
          Try Again
        </button>
      </div>
    );
  }

  if (!data) return null;

  return (
    <section className="embedded-asset-inventory" aria-label="Asset Inventory">
      <div className="inventory-heading embedded-inventory-heading">
        <div>
          <div className="inventory-eyebrow">ORBITDESK / OPERATIONS / ASSETS</div>
          <h1>Asset <span>Inventory</span></h1>
          <p>Register, monitor, and manage organizational equipment from your command center.</p>
        </div>
        <div className="embedded-inventory-heading-actions">
          <button
            type="button"
            className="inventory-secondary-button"
            onClick={() => void loadInventory()}
            disabled={loading}
          >
            {loading ? "Refreshing…" : "↻ Refresh"}
          </button>
          <AssetRegisterDialog
            categories={data.categories}
            employees={data.employees}
            onSuccess={() => void loadInventory()}
          />
        </div>
      </div>

      {error && <div className="inventory-alert inventory-error" role="alert">{error}</div>}

      <section className="inventory-stats embedded-inventory-stats">
        <article className="inventory-stat">
          <span className="inventory-stat-icon">▦</span>
          <small>Total Assets</small>
          <strong>{data.total.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Registered equipment</span>
        </article>
        <article className="inventory-stat">
          <span className="inventory-stat-icon">✓</span>
          <small>Available</small>
          <strong>{data.available.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Ready for assignment</span>
        </article>
        <article className="inventory-stat">
          <span className="inventory-stat-icon">↗</span>
          <small>Assigned</small>
          <strong>{data.assigned.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Currently allocated</span>
        </article>
        <article className="inventory-stat">
          <span className="inventory-stat-icon">⚙</span>
          <small>Maintenance</small>
          <strong>{data.underMaintenance.toLocaleString("en-PH")}</strong>
          <span className="inventory-stat-note">Under maintenance</span>
        </article>
      </section>

      <section className="inventory-tools embedded-inventory-tools">
        <div className="inventory-section-heading">
          <div>
            <h2>Inventory Controls</h2>
            <p>Search equipment, filter records, or maintain asset categories.</p>
          </div>
          <span className="inventory-record-count">{data.total.toLocaleString("en-PH")} RECORDS</span>
        </div>

        <div className="embedded-inventory-filters">
          <label className="embedded-inventory-search">
            <span>Search inventory</span>
            <input
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Asset tag, name, serial, custodian…"
            />
          </label>
          <label>
            <span>Asset status</span>
            <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
              <option value="ALL">All statuses</option>
              {assetStatuses.map(status => <option key={status} value={status}>{pretty(status)}</option>)}
            </select>
          </label>
          <label>
            <span>Branch</span>
            <select value={branchFilter} onChange={event => setBranchFilter(event.target.value)}>
              <option value="ALL">All branches</option>
              {branches.map(branch => <option key={branch} value={branch}>{branch}</option>)}
            </select>
          </label>
        </div>

        <details className="inventory-form-details embedded-category-details">
          <summary>+ Add asset category</summary>
          <form className="inventory-category-form" onSubmit={createCategory}>
            <label>
              Category Name *
              <input name="name" required minLength={2} maxLength={80} placeholder="e.g. Computers and Laptops" />
            </label>
            <label>
              Description
              <input name="description" maxLength={500} placeholder="Optional description" />
            </label>
            <button className="inventory-secondary-button" type="submit" disabled={categorySaving}>
              {categorySaving ? "Saving…" : "Create Category"}
            </button>
          </form>
          {categoryFeedback && (
            <p className={categoryFeedback.type === "success" ? "embedded-feedback-success" : "embedded-feedback-error"} role="status">
              {categoryFeedback.message}
            </p>
          )}
        </details>
      </section>

      <section className="inventory-table-section embedded-inventory-table-section">
        <div className="inventory-section-heading">
          <div>
            <h2>Registered Equipment</h2>
            <p>Showing {filteredAssets.length} of {data.total} total records.</p>
          </div>
          <span className="inventory-record-count">{filteredAssets.length} MATCHES</span>
        </div>

        {filteredAssets.length === 0 ? (
          <div className="inventory-empty">
            <span>▦</span>
            <h3>{data.total === 0 ? "No assets registered" : "No matching assets"}</h3>
            <p>{data.total === 0 ? "Register your first asset to start building the inventory." : "Try another search term or change the filters."}</p>
          </div>
        ) : (
          <div className="inventory-table-wrap">
            <table className="inventory-table embedded-inventory-table">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Category</th>
                  <th>Branch</th>
                  <th>Condition</th>
                  <th>Status</th>
                  <th>Assigned To</th>
                  <th>Employee Status</th>
                  <th>Last Updated</th>
                  <th>Manage</th>
                </tr>
              </thead>
              <tbody>
                {filteredAssets.map(asset => {
                  const employeeStatusLabel = !asset.custodianName
                    ? "No custodian"
                    : asset.custodianEmployeeStatus === null
                      ? "Not linked"
                      : asset.custodianEmployeeStatus
                        ? "ACTIVE"
                        : "INACTIVE";
                  const employeeStatusClass = !asset.custodianName || asset.custodianEmployeeStatus === null
                    ? "unavailable"
                    : asset.custodianEmployeeStatus ? "active" : "inactive";

                  return (
                    <tr key={asset.id}>
                      <td>
                        <strong>{asset.name}</strong>
                        <small>{asset.assetTag}</small>
                        {asset.serialNumber && <small>SN: {asset.serialNumber}</small>}
                      </td>
                      <td>{asset.categoryName}</td>
                      <td>{asset.branch || "Not specified"}</td>
                      <td><span className="inventory-condition">{pretty(asset.condition)}</span></td>
                      <td><span className={`inventory-status status-${asset.status.toLowerCase()}`}>{pretty(asset.status)}</span></td>
                      <td>{asset.custodianName || "—"}</td>
                      <td><span className={`inventory-custodian-status is-${employeeStatusClass}`}>{employeeStatusLabel}</span></td>
                      <td>{dateLabel(asset.updatedAt)}</td>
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
                            custodianName: asset.custodianName,
                            custodianEmployeeStatus: asset.custodianEmployeeStatus,
                          }}
                          categories={data.categories}
                          onSaved={() => void loadInventory()}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {data.total > data.assets.length && (
          <p className="embedded-inventory-limit-note">
            Showing the {data.assets.length} most recently updated assets. Use the dedicated inventory page for the complete record set.
          </p>
        )}
      </section>

      <section className="inventory-supporting-info">
        <div><strong>Asset Categories</strong><span>{data.categories.length} active categories</span></div>
        <div><strong>Active Employees</strong><span>{data.activeEmployees.toLocaleString("en-PH")} employee profiles</span></div>
        <div><strong>Inventory Source</strong><span>Live PostgreSQL records</span></div>
      </section>
    </section>
  );
}
