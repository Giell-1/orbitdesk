"use client";

import { useEffect, useState } from "react";
import type {
  AssetCategoryOption,
  AssetDepartmentOption,
  AssetInventoryRow,
} from "@/lib/asset-inventory";
import {
  ASSET_BRANCHES,
  ASSET_LIFECYCLE_STATUSES,
  prettyAssetValue,
} from "@/lib/asset-constants";
import { bulkUpdateAssetsAction, type BulkAssetResult } from "@/lib/asset-lifecycle-actions";
import AssetDetailDialog from "@/components/asset-detail-dialog";
import AssetEditDialog from "@/components/asset-edit-dialog";

type Props = {
  assets: AssetInventoryRow[];
  categories: AssetCategoryOption[];
  departments: AssetDepartmentOption[];
  canManage: boolean;
  onChanged: () => void;
  emptyTitle?: string;
  emptyCopy?: string;
};

type BulkAction = "ARCHIVE" | "STATUS" | "CATEGORY" | "DEPARTMENT" | "BRANCH";

function shortDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function warrantyMeta(value: string | null) {
  if (!value) {
    return { label: "No warranty date", tone: "is-none" };
  }
  const date = new Date(value);
  const now = Date.now();
  const days = Math.ceil((date.getTime() - now) / (24 * 60 * 60 * 1000));
  if (days < 0) return { label: `Expired ${shortDate(value)}`, tone: "is-expired" };
  if (days <= 90) return { label: `${days}d left`, tone: "is-expiring" };
  return { label: shortDate(value), tone: "is-active" };
}

export default function AssetInventoryTable({
  assets,
  categories,
  departments,
  canManage,
  onChanged,
  emptyTitle = "No assets match these filters",
  emptyCopy = "Adjust the search or filters to broaden the inventory view.",
}: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [detailId, setDetailId] = useState<string | null>(null);
  const [bulkAction, setBulkAction] = useState<BulkAction>("ARCHIVE");
  const [bulkValue, setBulkValue] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkResult, setBulkResult] = useState<BulkAssetResult | null>(null);

  useEffect(() => {
    const reset = async () => {
      setSelected(new Set());
      setBulkResult(null);
    };
    void reset();
  }, [assets]);

  const allSelected = assets.length > 0 && assets.every(asset => selected.has(asset.id));
  const selectedRows = assets.filter(asset => selected.has(asset.id));

  function toggleAll() {
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(assets.map(asset => asset.id)));
    }
  }

  function toggleOne(id: string) {
    setSelected(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function printLabels() {
    if (selected.size === 0) return;
    window.open(
      `/assets/labels?ids=${Array.from(selected).map(encodeURIComponent).join(",")}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function applyBulk() {
    if (bulkBusy || selectedRows.length === 0) return;
    if (bulkAction === "ARCHIVE" && !window.confirm(`Archive ${selectedRows.length} selected asset(s)?`)) {
      return;
    }
    if (bulkAction !== "ARCHIVE" && bulkAction !== "DEPARTMENT" && !bulkValue) {
      setBulkResult({
        success: false,
        message: "Select a value for this bulk action.",
        updated: 0,
        skipped: 0,
        failures: [],
      });
      return;
    }

    setBulkBusy(true);
    setBulkResult(null);
    try {
      const result = await bulkUpdateAssetsAction({
        ids: selectedRows.map(asset => asset.id),
        action: bulkAction,
        value: bulkValue || undefined,
      });
      setBulkResult(result);
      if (result.updated > 0) {
        setSelected(new Set());
        onChanged();
      }
    } catch (cause) {
      console.error("Bulk asset action failed:", cause);
      setBulkResult({
        success: false,
        message: "The bulk action could not be completed. Please try again.",
        updated: 0,
        skipped: 0,
        failures: [],
      });
    } finally {
      setBulkBusy(false);
    }
  }

  const valueOptions: Array<{ value: string; label: string }> =
    bulkAction === "STATUS"
      ? ASSET_LIFECYCLE_STATUSES.map(value => ({ value, label: prettyAssetValue(value) }))
      : bulkAction === "CATEGORY"
        ? categories
            .filter(category => category.isActive)
            .map(category => ({ value: category.id, label: category.name }))
        : bulkAction === "DEPARTMENT"
          ? [
              { value: "", label: "Clear department" },
              ...departments.map(department => ({
                value: department.id,
                label: department.name,
              })),
            ]
          : bulkAction === "BRANCH"
            ? ASSET_BRANCHES.map(branch => ({ value: branch, label: branch }))
            : [];

  return (
    <>
      {canManage && selectedRows.length > 0 && (
        <div className="asset-bulk-bar">
          <div className="asset-bulk-count">
            <strong>{selectedRows.length}</strong>
            <span>selected</span>
          </div>
          <div className="asset-bulk-controls">
            <select
              value={bulkAction}
              onChange={event => {
                setBulkAction(event.target.value as BulkAction);
                setBulkValue("");
                setBulkResult(null);
              }}
              aria-label="Bulk action"
            >
              <option value="ARCHIVE">Archive assets</option>
              <option value="STATUS">Change lifecycle status</option>
              <option value="CATEGORY">Change category</option>
              <option value="DEPARTMENT">Change department</option>
              <option value="BRANCH">Change branch</option>
            </select>
            {bulkAction !== "ARCHIVE" && (
              <select
                value={bulkValue}
                onChange={event => setBulkValue(event.target.value)}
                aria-label="Bulk action value"
              >
                <option value="">{bulkAction === "DEPARTMENT" ? "Choose department" : "Choose value"}</option>
                {valueOptions.map(option => (
                  <option key={option.value || "empty"} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="inventory-primary-button"
              onClick={() => void applyBulk()}
              disabled={bulkBusy}
            >
              {bulkBusy ? "Applying..." : "Apply"}
            </button>
            <button type="button" className="inventory-secondary-button" onClick={printLabels}>
              Print QR labels
            </button>
            <button
              type="button"
              className="asset-bulk-clear"
              onClick={() => setSelected(new Set())}
            >
              Clear
            </button>
          </div>
          {bulkResult && (
            <div className={`asset-bulk-result ${bulkResult.success ? "is-success" : "is-error"}`}>
              <span>{bulkResult.message}</span>
              {bulkResult.failures.length > 0 && (
                <details>
                  <summary>Review skipped assets</summary>
                  <ul>
                    {bulkResult.failures.map((failure, index) => (
                      <li key={`${failure.assetTag}-${index}`}>
                        <strong>{failure.assetTag}</strong>: {failure.message}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
        </div>
      )}

      {assets.length === 0 ? (
        <div className="inventory-empty">
          <span>▦</span>
          <h3>{emptyTitle}</h3>
          <p>{emptyCopy}</p>
        </div>
      ) : (
        <div className="inventory-table-wrap asset-inventory-table-wrap">
          <table className="inventory-table asset-inventory-table">
            <thead>
              <tr>
                {canManage && (
                  <th className="asset-select-cell">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      aria-label="Select all assets on this page"
                    />
                  </th>
                )}
                <th>Asset</th>
                <th>Category</th>
                <th>Location</th>
                <th>Custodian</th>
                <th>Status</th>
                <th>Condition</th>
                <th>Warranty</th>
                <th>Updated</th>
                <th className="asset-row-actions-heading">Actions</th>
              </tr>
            </thead>
            <tbody>
              {assets.map(asset => {
                const warranty = warrantyMeta(asset.warrantyExpiresAt);
                return (
                  <tr key={asset.id} className={asset.archivedAt ? "is-archived" : ""}>
                    {canManage && (
                      <td className="asset-select-cell">
                        <input
                          type="checkbox"
                          checked={selected.has(asset.id)}
                          onChange={() => toggleOne(asset.id)}
                          aria-label={`Select ${asset.assetTag}`}
                        />
                      </td>
                    )}
                    <td className="asset-main-cell">
                      <button
                        type="button"
                        className="asset-name-button"
                        onClick={() => setDetailId(asset.id)}
                      >
                        <strong>{asset.assetTag}</strong>
                        <span>{asset.name}</span>
                        <small>
                          {[asset.brand, asset.model].filter(Boolean).join(" · ") || asset.serialNumber || "No model / serial"}
                        </small>
                      </button>
                      {asset.archivedAt && <span className="asset-archived-badge">ARCHIVED</span>}
                    </td>
                    <td>
                      <span className="asset-table-primary">{asset.categoryName}</span>
                      <small className="asset-table-secondary">{asset.propertyNumber ?? "No property no."}</small>
                    </td>
                    <td>
                      <span className="asset-table-primary">{asset.branch ?? "—"}</span>
                      <small className="asset-table-secondary">{asset.location ?? asset.departmentName ?? "No location"}</small>
                    </td>
                    <td>
                      {asset.custodianName ? (
                        <>
                          <span className="asset-table-primary">{asset.custodianName}</span>
                          <small className="asset-table-secondary">
                            {asset.custodianEmployeeId ?? "Legacy account"}
                            {asset.custodianEmployeeStatus === false && (
                              <span className="asset-inline-warning"> · inactive employee</span>
                            )}
                          </small>
                        </>
                      ) : (
                        <span className="asset-table-muted">Unassigned</span>
                      )}
                    </td>
                    <td>
                      <span className={`asset-status is-${asset.status.toLowerCase()}`}>
                        {prettyAssetValue(asset.status)}
                      </span>
                      {asset.activeMaintenanceStatus && (
                        <small className="asset-table-secondary">
                          {prettyAssetValue(asset.activeMaintenanceStatus)} maintenance
                        </small>
                      )}
                    </td>
                    <td><span className="asset-condition-pill">{prettyAssetValue(asset.condition)}</span></td>
                    <td><span className={`asset-warranty-pill ${warranty.tone}`}>{warranty.label}</span></td>
                    <td><span className="asset-table-secondary">{shortDate(asset.updatedAt)}</span></td>
                    <td>
                      <div className="asset-row-actions">
                        <button
                          type="button"
                          className="inventory-edit-trigger"
                          onClick={() => setDetailId(asset.id)}
                        >
                          View
                        </button>
                        {canManage && !asset.archivedAt && (
                          <AssetEditDialog
                            asset={asset}
                            categories={categories}
                            departments={departments}
                            onSaved={onChanged}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {detailId && (
        <AssetDetailDialog
          assetId={detailId}
          initialTag={assets.find(asset => asset.id === detailId)?.assetTag ?? "Asset"}
          onClose={() => setDetailId(null)}
          onChanged={onChanged}
        />
      )}
    </>
  );
}
